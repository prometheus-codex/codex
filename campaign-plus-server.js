// CODEX — Campanha Plus (levas A/B/C de campanhas): painel "Hoje na mesa",
// diário de sessões (prep secreto + recap publicado + rascunho do feed),
// missões/relógios/facções/segredos-pistas, inventário e fundo do grupo
// (dividir butim, transferir item entre fichas), sessão recorrente +
// presença histórica, busca única com permissão, cena pronta (presets),
// pastas/duplicar cena/cena de pouso, co-mestre/espectador/ver-como-jogador,
// biblioteca de assets, snapshot pré-sessão + restaurar, modelos de campanha
// /regras da casa/sessão zero, calendário do mundo + linha do tempo,
// @menções/backlinks/grafo, permissão por jogador + segredo dentro da
// página, convite por link/token (QR textual) + espectador sem conta,
// Web Push (subscriptions + VAPID + envio best-effort) e campanha unificada
// (fichas D&D/Tormenta 20/Ordem lado a lado).
//
// Contrato (quem integra chama e persiste o estado como já faz):
//   ensure(camp)                       -> camp.plus saneado (cria se faltar)
//   view(camp, user, ctx)              -> objeto da tela ou {error, code}
//   action(camp, user, body, ctx)      -> {ok:true, ...} ou {error, code}
//   roleOf(camp, user)                 -> 'owner'|'admin'|'co-gm'|'player'|'spectator'|null
//   isManager(camp, user)              -> dono/admin/co-mestre
//   guestView(camp, token, ctx, opts)  -> view de espectador sem conta ou {error, code}
//   search(camp, user, query, ctx)     -> {results:[...]} respeitando permissão
//   exportData(camp, user, ctx)        -> backup JSON (só gestão) ou {error, code}
//   importData(camp, user, data, ctx)  -> restaura export (só dono/admin)
//   sendPush(camp, ctx, payload, opts) -> Promise<{sent, failed, results}>
// ctx = { users, characters, t20Characters, ordemCharacters, rolls, state }
//   (state = estado global; usado só p/ guardar as chaves VAPID geradas.
//    Opcionais aceitos: worldTopics, notes, handouts, secretRolls.)
//
// Segurança: gestão = dono, admin (discreto: na view ele aparece como
// 'owner', sem marca) e co-mestre. Espectador só lê o publicado sem
// restrição; jogador lê o publicado e o que tiver o id dele em visibleTo.
// Prep de sessão, secretText e entidade não publicada NUNCA saem pra quem
// não é gestão — nem título, nem snippet de busca, nem menção no grafo.
// Nota privada de jogador (camp.playerNotes) só o próprio dono lê, nem
// gestão nem admin (mesma regra do /api/campaign-notes). Rolagem sussurrada
// só as duas pontas veem (mesma regra do feed). Token de convite é guardado
// só como hash SHA-256; o token em claro só volta na criação. Chave privada
// VAPID nunca sai em view/export. Tudo é saneado com limites sãos.
'use strict';
const crypto = require('crypto');
const https = require('https');

const LIMITS = {
  journal: 300, quests: 200, clocks: 100, factions: 100, secrets: 200,
  clues: 50, partyItems: 300, partyLog: 200, activity: 150,
  presets: 100, folders: 50, assets: 500, snapshots: 10,
  snapshotBytes: 3000000, calendarEvents: 500, invites: 50,
  pushSubs: 300, attendance: 300, houseRules: 60,
  title: 140, text: 20000, shortText: 2000, name: 100,
  searchResults: 50, graphNodes: 300, graphEdges: 800
};

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max) => String(v == null ? '' : v).replace(/\0/g, '').slice(0, max);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const newId = p => p + crypto.randomBytes(6).toString('hex');
const isoOrNull = v => {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};
const nowIso = () => new Date().toISOString();
const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
const imageIdOk = v => /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(v || ''));
const httpsUrl = v => {
  const s = str(v, 600).trim();
  if (!/^https:\/\/[^\s"'<>]+$/.test(s)) return '';
  try { const u = new URL(s); return u.username || u.password ? '' : s; }
  catch (e) { return ''; }
};
const idList = (v, max) => {
  const out = [];
  for (const x of (Array.isArray(v) ? v : [])) {
    const n = int(x, 0, 0, 1e9);
    if (n && !out.includes(n)) out.push(n);
    if (out.length >= (max || 100)) break;
  }
  return out;
};
const tagList = v => {
  const out = [];
  for (const x of (Array.isArray(v) ? v : String(v || '').split(','))) {
    const t = str(x, 40).trim().toLowerCase();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 12) break;
  }
  return out;
};
const normText = s => String(s || '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

// ---------- limpeza de entidades (ensure e CRUD usam as mesmas) ----------
function cleanCommon(e, defaults) {
  return {
    published: e.published !== undefined ? !!e.published : !!(defaults && defaults.published),
    visibleTo: idList(e.visibleTo),
    secretText: str(e.secretText, LIMITS.text),
    createdAt: isoOrNull(e.createdAt),
    updatedAt: isoOrNull(e.updatedAt)
  };
}
function cleanJournal(e) {
  if (!isObj(e)) return null;
  const title = str(e.title, LIMITS.title).trim();
  const number = int(e.number, 0, 0, 100000);
  if (!title && !number) return null;
  return Object.assign({
    id: str(e.id, 60) || newId('sj'),
    number,
    title: title || ('Sessão ' + number),
    startsAt: isoOrNull(e.startsAt),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) ? e.date : null,
    prep: str(e.prep, LIMITS.text),            // secreto: só gestão
    recap: str(e.recap, LIMITS.text),
    recapPublished: !!e.recapPublished,
    presentIds: idList(e.presentIds, 200),
    absentIds: idList(e.absentIds, 200),
    xp: int(e.xp, 0, 0, 10000000),
    lootNote: str(e.lootNote, LIMITS.shortText),
    closedAt: isoOrNull(e.closedAt)
  }, cleanCommon(e, { published: false }));
}
const QUEST_STATUS = ['open', 'done', 'failed', 'paused'];
function cleanQuest(e) {
  if (!isObj(e) || !str(e.title, LIMITS.title).trim()) return null;
  return Object.assign({
    id: str(e.id, 60) || newId('q'),
    title: str(e.title, LIMITS.title).trim(),
    text: str(e.text, LIMITS.text),
    status: QUEST_STATUS.includes(e.status) ? e.status : 'open',
    giver: str(e.giver, LIMITS.name).trim(),
    reward: str(e.reward, 300).trim()
  }, cleanCommon(e, { published: true }));
}
function cleanClock(e) {
  if (!isObj(e) || !str(e.title, LIMITS.title).trim()) return null;
  const segments = int(e.segments, 6, 2, 24);
  return Object.assign({
    id: str(e.id, 60) || newId('ck'),
    title: str(e.title, LIMITS.title).trim(),
    text: str(e.text, LIMITS.text),
    segments,
    filled: int(e.filled, 0, 0, segments),
    color: /^#[0-9a-fA-F]{6}$/.test(String(e.color || '')) ? String(e.color).toLowerCase() : '#b03a2e'
  }, cleanCommon(e, { published: true }));
}
function cleanFaction(e) {
  if (!isObj(e) || !str(e.name, LIMITS.title).trim()) return null;
  return Object.assign({
    id: str(e.id, 60) || newId('fc'),
    name: str(e.name, LIMITS.title).trim(),
    text: str(e.text, LIMITS.text),
    reputation: int(e.reputation, 0, -10, 10),
    standing: str(e.standing, 80).trim()
  }, cleanCommon(e, { published: true }));
}
function cleanSecret(e) {
  if (!isObj(e) || !str(e.title, LIMITS.title).trim()) return null;
  const clues = (Array.isArray(e.clues) ? e.clues : []).slice(0, LIMITS.clues)
    .filter(c => isObj(c) && str(c.text, 1000).trim())
    .map(c => ({ id: str(c.id, 60) || newId('cl'),
      text: str(c.text, 1000).trim(), revealed: !!c.revealed }));
  return Object.assign({
    id: str(e.id, 60) || newId('sc'),
    title: str(e.title, LIMITS.title).trim(),
    text: str(e.text, LIMITS.text), // parte pública do cartão (mistério)
    clues
  }, cleanCommon(e, { published: false }));
}
function cleanPartyItem(e) {
  if (!isObj(e) || !str(e.name, LIMITS.name).trim()) return null;
  return {
    id: str(e.id, 60) || newId('pi'),
    name: str(e.name, LIMITS.name).trim(),
    qty: int(e.qty, 1, 0, 100000),
    description: str(e.description, 1000),
    weightKg: Math.round(num(e.weightKg, 0, 0, 10000) * 100) / 100,
    source: str(e.source, LIMITS.name)
  };
}
function cleanPreset(e) {
  if (!isObj(e) || !str(e.name, LIMITS.title).trim()) return null;
  return {
    id: str(e.id, 60) || newId('pr'),
    name: str(e.name, LIMITS.title).trim(),
    channelId: str(e.channelId, 64).replace(/[^a-zA-Z0-9_-]/g, ''),
    musicPresetId: str(e.musicPresetId, 40).replace(/[^a-zA-Z0-9_-]/g, ''),
    musicUrl: httpsUrl(e.musicUrl),
    musicTitle: str(e.musicTitle, LIMITS.name).trim(),
    imageId: imageIdOk(e.imageId) ? e.imageId : '',
    encounterId: str(e.encounterId, 64),
    encounterName: str(e.encounterName, LIMITS.title).trim(),
    note: str(e.note, LIMITS.shortText),
    createdAt: isoOrNull(e.createdAt), updatedAt: isoOrNull(e.updatedAt)
  };
}
const ASSET_KINDS = ['map', 'token', 'sound', 'image', 'handout', 'other'];
function cleanAsset(e) {
  if (!isObj(e) || !str(e.name, LIMITS.title).trim()) return null;
  return Object.assign({
    id: str(e.id, 60) || newId('as'),
    name: str(e.name, LIMITS.title).trim(),
    kind: ASSET_KINDS.includes(e.kind) ? e.kind : 'other',
    imageId: imageIdOk(e.imageId) ? e.imageId : '',
    url: httpsUrl(e.url),
    tags: tagList(e.tags),
    note: str(e.note, LIMITS.shortText)
  }, cleanCommon(e, { published: true }));
}
function cleanCalendarEvent(e) {
  if (!isObj(e) || !str(e.title, LIMITS.title).trim()) return null;
  return Object.assign({
    id: str(e.id, 60) || newId('ev'),
    title: str(e.title, LIMITS.title).trim(),
    text: str(e.text, LIMITS.text),
    year: int(e.year, 0, -100000, 100000),
    month: int(e.month, 1, 1, 36),
    day: int(e.day, 1, 1, 62),
    dateText: str(e.dateText, 80).trim()
  }, cleanCommon(e, { published: true }));
}
function cleanHouseRule(e) {
  if (!isObj(e) || !str(e.label, 120).trim()) return null;
  return {
    id: str(e.id, 60) || newId('hr'),
    key: str(e.key, 60).replace(/[^a-zA-Z0-9_-]/g, ''),
    label: str(e.label, 120).trim(),
    on: !!e.on,
    note: str(e.note, 500)
  };
}
function cleanInvite(e) {
  if (!isObj(e) || !/^[0-9a-f]{64}$/.test(String(e.tokenHash || ''))) return null;
  return {
    id: str(e.id, 60) || newId('inv'),
    tokenHash: e.tokenHash,
    label: str(e.label, 80).trim(),
    role: e.role === 'player' ? 'player' : 'spectator',
    createdAt: isoOrNull(e.createdAt),
    expiresAt: isoOrNull(e.expiresAt),
    revoked: !!e.revoked,
    uses: int(e.uses, 0, 0, 100000),
    maxUses: int(e.maxUses, 0, 0, 100000) // 0 = sem limite
  };
}
function cleanPushSub(e) {
  if (!isObj(e)) return null;
  const endpoint = httpsUrl(e.endpoint);
  const keys = isObj(e.keys) ? e.keys : {};
  const p256dh = str(keys.p256dh, 200), auth = str(keys.auth, 100);
  if (!endpoint || !/^[A-Za-z0-9_-]+$/.test(p256dh) || !/^[A-Za-z0-9_-]+$/.test(auth)) return null;
  return {
    id: str(e.id, 60) || newId('ps'),
    userId: int(e.userId, 0, 0, 1e9),
    endpoint, keys: { p256dh, auth },
    ua: str(e.ua, 200),
    createdAt: isoOrNull(e.createdAt)
  };
}
const listOf = (v, max, clean) =>
  (Array.isArray(v) ? v : []).slice(0, max).map(clean).filter(Boolean);

// Modelos de campanha: regras da casa ligáveis + sessão zero sugerida.
const TEMPLATES = {
  oneshot: {
    label: 'One-shot',
    houseRules: [
      { key: 'marco', label: 'Marco de nível (sem XP)', on: true },
      { key: 'inspiracao', label: 'Inspiração por cena marcante', on: true },
      { key: 'critico', label: 'Crítico: dano máximo + rolagem', on: false }
    ],
    sessionZero: 'Combinem antes: tom da história, duração estimada, ' +
      'personagens pré-prontos ou próprios e o que fica fora da mesa.',
    seedClock: { title: 'O tempo acaba', segments: 6 }
  },
  long: {
    label: 'Campanha longa',
    houseRules: [
      { key: 'marco', label: 'Marco de nível (sem XP)', on: false },
      { key: 'flanco', label: 'Flanco concede vantagem', on: false },
      { key: 'critico', label: 'Crítico: dano máximo + rolagem', on: false },
      { key: 'downtime', label: 'Downtime entre sessões', on: true }
    ],
    sessionZero: 'Combinem antes: frequência das sessões, faltas, tom, ' +
      'linhas e véus de cada um e o sinal de pausa.',
    seedClock: null
  },
  horror: {
    label: 'Horror',
    houseRules: [
      { key: 'marco', label: 'Marco de nível (sem XP)', on: true },
      { key: 'sanidade', label: 'Pressão/sanidade em cenas de terror', on: true },
      { key: 'morte', label: 'Morte é definitiva (sem ressurreição fácil)', on: true }
    ],
    sessionZero: 'Horror pede cuidado: linhas (nunca aparece), véus ' +
      '(acontece fora de cena) e sinal de pausa combinados antes de jogar.',
    seedClock: { title: 'A ameaça se aproxima', segments: 8 }
  }
};

// ---------- ensure: cria/saneia camp.plus sem tocar no resto ----------
function ensure(camp) {
  if (!isObj(camp)) return null;
  if (!isObj(camp.plus)) camp.plus = {};
  const P = camp.plus;
  P.version = 1;
  const cover = isObj(P.cover) ? P.cover : {};
  P.cover = {
    synopsis: str(cover.synopsis, 3000),
    announcement: str(cover.announcement, 1000),
    imageId: imageIdOk(cover.imageId) ? cover.imageId : '',
    updatedAt: isoOrNull(cover.updatedAt),
    byName: str(cover.byName, 60)
  };
  P.journal = listOf(P.journal, LIMITS.journal, cleanJournal)
    .sort((a, b) => (a.number - b.number) ||
      String(a.startsAt || a.date || '').localeCompare(String(b.startsAt || b.date || '')));
  P.quests = listOf(P.quests, LIMITS.quests, cleanQuest);
  P.clocks = listOf(P.clocks, LIMITS.clocks, cleanClock);
  P.factions = listOf(P.factions, LIMITS.factions, cleanFaction);
  P.secrets = listOf(P.secrets, LIMITS.secrets, cleanSecret);
  const party = isObj(P.party) ? P.party : {};
  P.party = {
    items: listOf(party.items, LIMITS.partyItems, cleanPartyItem)
      .filter(it => it.qty > 0),
    fundGold: int(party.fundGold, 0, 0, 100000000),
    fundNote: str(party.fundNote, 500),
    log: (Array.isArray(party.log) ? party.log : []).slice(-LIMITS.partyLog)
      .filter(x => isObj(x) && str(x.text, 500).trim())
      .map(x => ({ id: str(x.id, 60) || newId('pl'), at: isoOrNull(x.at),
        byName: str(x.byName, 60), text: str(x.text, 500) }))
  };
  const sch = isObj(P.schedule) ? P.schedule : {};
  const rec = isObj(sch.recurrence) ? sch.recurrence : {};
  const rsvps = {};
  if (isObj(sch.rsvps)) {
    for (const [date, per] of Object.entries(sch.rsvps).slice(-60)) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(date) || !isObj(per)) continue;
      rsvps[date] = {};
      for (const [uid, v] of Object.entries(per).slice(0, 200)) {
        if (isObj(v) && ['yes', 'no', 'maybe'].includes(v.status)) {
          rsvps[date][String(int(uid, 0, 0, 1e9))] =
            { status: v.status, name: str(v.name, 60), at: isoOrNull(v.at) };
        }
      }
    }
  }
  P.schedule = {
    recurrence: {
      enabled: !!rec.enabled,
      weekday: int(rec.weekday, 5, 0, 6), // 0=domingo … 6=sábado
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(rec.time || '')) ? rec.time : '19:30',
      durationMin: int(rec.durationMin, 180, 15, 24 * 60),
      title: str(rec.title, LIMITS.title).trim() || 'Sessão',
      place: str(rec.place, 200).trim(),
      timezone: str(rec.timezone, 60).trim(),
      reminderMin: int(rec.reminderMin, 60, 0, 7 * 24 * 60)
    },
    rsvps,
    attendance: (Array.isArray(sch.attendance) ? sch.attendance : [])
      .slice(-LIMITS.attendance)
      .filter(a => isObj(a) && (isoOrNull(a.date) || /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || ''))))
      .map(a => ({ id: str(a.id, 60) || newId('at'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || '')) ? a.date : isoOrNull(a.date),
        sessionId: str(a.sessionId, 60),
        presentIds: idList(a.presentIds, 200),
        absentIds: idList(a.absentIds, 200),
        note: str(a.note, 500) }))
  };
  P.scenePresets = listOf(P.scenePresets, LIMITS.presets, cleanPreset);
  const sm = isObj(P.sceneMeta) ? P.sceneMeta : {};
  const byChannel = {};
  if (isObj(sm.byChannel)) {
    for (const [cid, meta] of Object.entries(sm.byChannel).slice(0, 100)) {
      if (!isObj(meta)) continue;
      const key = str(cid, 64).replace(/[^a-zA-Z0-9_-]/g, '');
      if (!key) continue;
      byChannel[key] = {
        folderId: str(meta.folderId, 60),
        tags: tagList(meta.tags),
        landing: !!meta.landing,
        order: int(meta.order, 0, 0, 100000)
      };
    }
  }
  P.sceneMeta = {
    folders: (Array.isArray(sm.folders) ? sm.folders : []).slice(0, LIMITS.folders)
      .filter(f => isObj(f) && str(f.name, 80).trim())
      .map(f => ({ id: str(f.id, 60) || newId('fo'), name: str(f.name, 80).trim() })),
    byChannel,
    landingChannelId: str(sm.landingChannelId, 64).replace(/[^a-zA-Z0-9_-]/g, '')
  };
  const roles = isObj(P.roles) ? P.roles : {};
  P.roles = { coGmIds: idList(roles.coGmIds, 50), spectatorIds: idList(roles.spectatorIds, 200) };
  P.assets = listOf(P.assets, LIMITS.assets, cleanAsset);
  P.snapshots = (Array.isArray(P.snapshots) ? P.snapshots : [])
    .slice(-LIMITS.snapshots)
    .filter(s => isObj(s) && isObj(s.data))
    .map(s => ({ id: str(s.id, 60) || newId('sn'),
      label: str(s.label, 120).trim() || 'Snapshot',
      at: isoOrNull(s.at), byName: str(s.byName, 60),
      auto: !!s.auto, bytes: int(s.bytes, 0, 0, LIMITS.snapshotBytes * 2),
      data: s.data }));
  const tpl = isObj(P.template) ? P.template : {};
  const sz = isObj(tpl.sessionZero) ? tpl.sessionZero : {};
  P.template = {
    kind: TEMPLATES[tpl.kind] ? tpl.kind : (tpl.kind === 'custom' ? 'custom' : ''),
    houseRules: listOf(tpl.houseRules, LIMITS.houseRules, cleanHouseRule),
    sessionZero: {
      lines: str(sz.lines, 4000), veils: str(sz.veils, 4000),
      pauseSignal: str(sz.pauseSignal, 300),
      text: str(sz.text, 8000),
      gmNotes: str(sz.gmNotes, 8000), // só gestão
      published: !!sz.published
    }
  };
  const cal = isObj(P.calendar) ? P.calendar : {};
  const cur = isObj(cal.current) ? cal.current : {};
  P.calendar = {
    name: str(cal.name, 80).trim(),
    current: { year: int(cur.year, 1, -100000, 100000),
      month: int(cur.month, 1, 1, 36), day: int(cur.day, 1, 1, 62),
      season: str(cur.season, 60).trim(), note: str(cur.note, 1000) },
    months: (Array.isArray(cal.months) ? cal.months : []).slice(0, 36)
      .filter(m => isObj(m) && str(m.name, 60).trim())
      .map(m => ({ name: str(m.name, 60).trim(), days: int(m.days, 30, 1, 62) })),
    events: listOf(cal.events, LIMITS.calendarEvents, cleanCalendarEvent)
      .sort((a, b) => (a.year - b.year) || (a.month - b.month) || (a.day - b.day))
  };
  P.invites = listOf(P.invites, LIMITS.invites, cleanInvite);
  const push = isObj(P.push) ? P.push : {};
  P.push = { subscriptions: listOf(push.subscriptions, LIMITS.pushSubs, cleanPushSub) };
  P.activity = (Array.isArray(P.activity) ? P.activity : []).slice(-LIMITS.activity)
    .filter(a => isObj(a) && str(a.text, 500).trim())
    .map(a => ({ id: str(a.id, 60) || newId('ac'), at: isoOrNull(a.at),
      byName: str(a.byName, 60), kind: str(a.kind, 40),
      text: str(a.text, 500), public: !!a.public }));
  return P;
}

// ---------- papéis e permissão ----------
function isBanned(camp, user) {
  return !!user && (Array.isArray(camp.bannedMembers) ? camp.bannedMembers : [])
    .some(b => (isObj(b) ? b.userId : b) === user.id);
}
function roleOf(camp, user) {
  if (!isObj(camp) || !user || !user.id) return null;
  if (user.isAdmin) return 'admin';
  if (camp.ownerId === user.id) return 'owner';
  if (isBanned(camp, user)) return null;
  const P = ensure(camp);
  if (P.roles.coGmIds.includes(user.id)) return 'co-gm';
  if ((Array.isArray(camp.memberIds) ? camp.memberIds : []).includes(user.id)) return 'player';
  if (P.roles.spectatorIds.includes(user.id)) return 'spectator';
  return null;
}
const isManagerRole = role => role === 'owner' || role === 'admin' || role === 'co-gm';
function isManager(camp, user) { return isManagerRole(roleOf(camp, user)); }
const isOwnerRole = role => role === 'owner' || role === 'admin';

// Quem lê uma entidade publicada/restrita. Gestão lê tudo; espectador só o
// publicado sem restrição; jogador lê publicado (respeitando visibleTo) e
// também o não publicado endereçado a ele em visibleTo.
function canSee(e, role, user) {
  if (isManagerRole(role)) return true;
  const vt = Array.isArray(e.visibleTo) ? e.visibleTo : [];
  if (role === 'spectator') return !!e.published && vt.length === 0;
  if (role === 'player') {
    if (user && vt.includes(user.id)) return true;
    return !!e.published && vt.length === 0;
  }
  return false;
}
// Cópia segura pra quem não é gestão: sem segredo, sem prep, sem visibleTo.
function publicEntity(e, role, user) {
  const out = clone(e);
  if (!isManagerRole(role)) {
    delete out.secretText;
    delete out.visibleTo;
    delete out.prep;
    delete out.published;
    if (Array.isArray(out.clues)) out.clues = out.clues.filter(c => c.revealed);
  }
  return out;
}
function visibleList(list, role, user) {
  return list.filter(e => canSee(e, role, user)).map(e => publicEntity(e, role, user));
}
function userName(ctx, id) {
  const u = ((ctx && ctx.users) || []).find(x => x && x.id === id);
  return u ? str(u.username, 60) : '';
}
function logActivity(camp, user, kind, text, isPublic) {
  const P = ensure(camp);
  P.activity.push({ id: newId('ac'), at: nowIso(),
    byName: user ? str(user.username, 60) : '', kind: str(kind, 40),
    text: str(text, 500), public: !!isPublic });
  P.activity = P.activity.slice(-LIMITS.activity);
}
function logParty(camp, user, text) {
  const P = ensure(camp);
  P.party.log.push({ id: newId('pl'), at: nowIso(),
    byName: user ? str(user.username, 60) : '', text: str(text, 500) });
  P.party.log = P.party.log.slice(-LIMITS.partyLog);
}

// ---------- sessão recorrente: próxima ocorrência ----------
// Converte data/hora de parede num fuso IANA pra instante UTC (Intl).
function zonedToUtc(year, month, day, hh, mm, tz) {
  try {
    const guess = Date.UTC(year, month - 1, day, hh, mm);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      .formatToParts(new Date(guess));
    const get = t => Number((parts.find(p => p.type === t) || {}).value || 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'),
      get('hour') % 24, get('minute'), get('second'));
    return guess - (asUtc - guess);
  } catch (e) { return null; }
}
function nextOccurrence(rec, fromMs) {
  if (!rec || !rec.enabled) return null;
  const [hh, mm] = rec.time.split(':').map(Number);
  const tz = rec.timezone || '';
  for (let add = 0; add <= 8; add++) {
    const base = new Date(fromMs + add * 86400000);
    let y, mo, d, weekday;
    if (tz) {
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz,
          year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
          .formatToParts(base);
        const get = t => (parts.find(p => p.type === t) || {}).value;
        y = Number(get('year')); mo = Number(get('month')); d = Number(get('day'));
        weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
      } catch (e) { y = null; }
    }
    if (!tz || y == null) {
      y = base.getFullYear(); mo = base.getMonth() + 1; d = base.getDate();
      weekday = base.getDay();
    }
    if (weekday !== rec.weekday) continue;
    const utc = tz ? zonedToUtc(y, mo, d, hh, mm, tz)
      : new Date(y, mo - 1, d, hh, mm).getTime();
    if (utc != null && utc >= fromMs - rec.durationMin * 60000) {
      return { startsAt: new Date(utc).toISOString(),
        dateKey: y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') };
    }
  }
  return null;
}
function nextSession(camp, ctx, user) {
  const P = ensure(camp);
  const now = Date.now();
  const candidates = [];
  const occ = nextOccurrence(P.schedule.recurrence, now);
  if (occ) candidates.push({ source: 'recurrence', title: P.schedule.recurrence.title,
    startsAt: occ.startsAt, dateKey: occ.dateKey,
    durationMin: P.schedule.recurrence.durationMin,
    place: P.schedule.recurrence.place,
    reminderMin: P.schedule.recurrence.reminderMin });
  for (const s of ((camp.leva2 && camp.leva2.sessions) || [])) {
    if (isObj(s) && isoOrNull(s.startsAt) && Date.parse(s.startsAt) >= now - 6 * 3600000) {
      candidates.push({ source: 'scheduled', id: str(s.id, 60),
        title: str(s.title, LIMITS.title) || 'Sessão', startsAt: isoOrNull(s.startsAt),
        dateKey: String(s.startsAt).slice(0, 10),
        durationMin: int(s.durationMin, 180, 15, 1440), place: str(s.place, 200) });
    }
  }
  for (const j of P.journal) {
    if (j.startsAt && !j.closedAt && Date.parse(j.startsAt) >= now - 6 * 3600000) {
      candidates.push({ source: 'journal', id: j.id, number: j.number,
        title: j.title, startsAt: j.startsAt, dateKey: j.startsAt.slice(0, 10),
        durationMin: P.schedule.recurrence.durationMin, place: '' });
    }
  }
  candidates.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const next = candidates[0] || null;
  if (!next) return null;
  const per = P.schedule.rsvps[next.dateKey] || {};
  const counts = { yes: 0, no: 0, maybe: 0 };
  const rsvps = Object.entries(per).map(([uid, v]) => {
    counts[v.status] = (counts[v.status] || 0) + 1;
    return { userId: Number(uid), name: v.name || userName(ctx, Number(uid)), status: v.status };
  });
  next.rsvps = rsvps;
  next.rsvpCounts = counts;
  next.myRsvp = user && per[String(user.id)] ? per[String(user.id)].status : '';
  next.startsInMin = Math.round((Date.parse(next.startsAt) - now) / 60000);
  return next;
}

// ---------- campanha unificada: fichas dos três sistemas ----------
const SYSTEMS = [
  { key: 'dnd', label: 'D&D 2024', ctxKey: 'characters' },
  { key: 't20', label: 'Tormenta 20', ctxKey: 't20Characters' },
  { key: 'ordem', label: 'Ordem Paranormal', ctxKey: 'ordemCharacters' }
];
function charData(ch) { return isObj(ch) && isObj(ch.data) ? ch.data : ch; }
function charLinked(camp, ch) {
  const d = charData(ch);
  if (!isObj(ch)) return false;
  if (Array.isArray(ch.campaignIds) && ch.campaignIds.includes(camp.id)) return true;
  if (Array.isArray(d.campaignIds) && d.campaignIds.includes(camp.id)) return true;
  return ch.campaignId === camp.id || d.campaignId === camp.id;
}
function findCharacter(camp, ctx, system, characterId) {
  const sys = SYSTEMS.find(s => s.key === system) || SYSTEMS[0];
  const list = (ctx && ctx[sys.ctxKey]) || [];
  const ch = list.find(c => isObj(c) && String(c.id) === String(characterId));
  return ch ? { system: sys.key, character: ch, data: charData(ch) } : null;
}
function charSummary(camp, ctx, system, ch, role, user) {
  const d = charData(ch);
  const out = {
    system, id: ch.id, ownerId: ch.ownerId,
    ownerName: userName(ctx, ch.ownerId),
    name: str(d.name, 80) || 'Sem nome',
    className: str(d.className || d.classe || d.trilha, 60),
    level: int(d.level != null ? d.level : d.nivel, 1, 0, 100),
    species: str(d.species || d.race || d.origem, 60),
    hpCurrent: d.hpCurrent != null ? int(d.hpCurrent, 0, -999, 9999)
      : (d.hpCur != null ? int(d.hpCur, 0, -999, 9999) : null),
    hpMax: d.hpMax != null ? int(d.hpMax, 0, 0, 9999) : null,
    portraitId: imageIdOk(d.portraitId) ? d.portraitId : '',
    linked: charLinked(camp, ch),
    mine: !!user && ch.ownerId === user.id
  };
  if (role !== 'spectator' && typeof d.gold === 'number') out.gold = int(d.gold, 0, 0, 10000000);
  return out;
}
function unifiedCharacters(camp, ctx, role, user) {
  const memberIds = [camp.ownerId, ...(Array.isArray(camp.memberIds) ? camp.memberIds : [])];
  const bySystem = {};
  for (const sys of SYSTEMS) {
    const list = ((ctx && ctx[sys.ctxKey]) || []).filter(isObj);
    bySystem[sys.key] = list
      .filter(ch => {
        if (charLinked(camp, ch)) return true;
        // Ficha não vinculada só aparece como candidata pra gestão e pro
        // próprio dono — espectador e colega não veem ficha fora da mesa.
        if (!memberIds.includes(ch.ownerId)) return false;
        return isManagerRole(role) || (!!user && ch.ownerId === user.id);
      })
      .slice(0, 100)
      .map(ch => charSummary(camp, ctx, sys.key, ch, role, user))
      .sort((a, b) => (b.linked - a.linked) || a.name.localeCompare(b.name, 'pt-BR'));
  }
  return { systems: SYSTEMS.map(s => ({ key: s.key, label: s.label })),
    bySystem,
    total: SYSTEMS.reduce((n, s) => n + bySystem[s.key].filter(c => c.linked).length, 0) };
}

// ---------- @menções, backlinks e grafo ----------
// Registro de entidades citáveis visíveis pra quem pede; parse de @Nome nos
// textos visíveis (prep/segredo só entra quando quem pede é gestão).
function mentionGraph(camp, ctx, role, user) {
  const P = ensure(camp);
  const mgr = isManagerRole(role);
  const nodes = [], texts = [];
  const add = (kind, id, title, bodyTexts) => {
    if (!title || nodes.length >= LIMITS.graphNodes) return;
    nodes.push({ kind, id: String(id), title: str(title, LIMITS.title) });
    texts.push({ kind, id: String(id), title,
      body: (bodyTexts || []).filter(Boolean).join('\n') });
  };
  const worldTopics = (ctx && Array.isArray(ctx.worldTopics)) ? ctx.worldTopics
    : (Array.isArray(camp.worldTopics) ? camp.worldTopics : []);
  for (const t of worldTopics) {
    if (!isObj(t) || (!mgr && t.hidden)) continue;
    add('world', t.id, t.title, [t.text]);
  }
  for (const q of P.quests) if (canSee(q, role, user))
    add('quest', q.id, q.title, [q.text, mgr ? q.secretText : '']);
  for (const c of P.clocks) if (canSee(c, role, user))
    add('clock', c.id, c.title, [c.text, mgr ? c.secretText : '']);
  for (const f of P.factions) if (canSee(f, role, user))
    add('faction', f.id, f.name, [f.text, mgr ? f.secretText : '']);
  for (const s of P.secrets) if (canSee(s, role, user))
    add('secret', s.id, s.title, [s.text,
      s.clues.filter(c => mgr || c.revealed).map(c => c.text).join('\n'),
      mgr ? s.secretText : '']);
  for (const j of P.journal) {
    if (mgr) add('journal', j.id, j.title, [j.prep, j.recap, j.secretText]);
    else if (j.recapPublished && canSee(j, role, user)) add('journal', j.id, j.title, [j.recap]);
  }
  for (const e of P.calendar.events) if (canSee(e, role, user))
    add('event', e.id, e.title, [e.text, mgr ? e.secretText : '']);
  for (const a of P.assets) if (canSee(a, role, user))
    add('asset', a.id, a.name, [a.note, mgr ? a.secretText : '']);
  const uni = unifiedCharacters(camp, ctx, role, user);
  for (const sys of SYSTEMS) for (const c of uni.bySystem[sys.key]) {
    if (c.linked) add('character', sys.key + ':' + c.id, c.name, []);
  }
  // Nomes citáveis, do mais longo pro mais curto (match ganancioso certo).
  const names = nodes.map(n => ({ node: n, key: normText(n.title) }))
    .filter(x => x.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
  const edges = [], seenEdge = new Set(), backlinks = {};
  for (const src of texts) {
    const body = normText(src.body);
    let idx = 0;
    while (idx < body.length && edges.length < LIMITS.graphEdges) {
      const at = body.indexOf('@', idx);
      if (at < 0) break;
      const rest = body.slice(at + 1, at + 1 + 80);
      const hit = names.find(x => rest.startsWith(x.key) &&
        !/[a-z0-9]/.test(rest.charAt(x.key.length) || ' '));
      if (hit && !(hit.node.kind === src.kind && hit.node.id === src.id)) {
        const ek = src.kind + ':' + src.id + '>' + hit.node.kind + ':' + hit.node.id;
        if (!seenEdge.has(ek)) {
          seenEdge.add(ek);
          edges.push({ fromKind: src.kind, fromId: src.id, fromTitle: src.title,
            toKind: hit.node.kind, toId: hit.node.id, toTitle: hit.node.title });
          const bk = hit.node.kind + ':' + hit.node.id;
          (backlinks[bk] = backlinks[bk] || [])
            .push({ kind: src.kind, id: src.id, title: src.title });
        }
        idx = at + 1 + hit.key.length;
      } else idx = at + 1;
    }
  }
  return { nodes, edges, backlinks };
}

// ---------- presença histórica ----------
function attendanceStats(camp, ctx) {
  const P = ensure(camp);
  const records = P.schedule.attendance.slice();
  for (const j of P.journal) {
    if ((j.presentIds.length || j.absentIds.length) &&
        !records.some(r => r.sessionId === j.id)) {
      records.push({ id: 'j' + j.id, date: j.date || j.startsAt,
        sessionId: j.id, presentIds: j.presentIds, absentIds: j.absentIds, note: '' });
    }
  }
  records.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const per = {};
  for (const r of records) {
    for (const id of r.presentIds) {
      per[id] = per[id] || { userId: id, name: userName(ctx, id), present: 0, absent: 0 };
      per[id].present++;
    }
    for (const id of r.absentIds) {
      per[id] = per[id] || { userId: id, name: userName(ctx, id), present: 0, absent: 0 };
      per[id].absent++;
    }
  }
  const stats = Object.values(per).map(s => Object.assign(s, {
    total: s.present + s.absent,
    pct: s.present + s.absent ? Math.round(100 * s.present / (s.present + s.absent)) : null
  })).sort((a, b) => b.present - a.present);
  return { history: records.slice(-100), stats };
}

// ---------- view principal ----------
function membersView(camp, ctx, role, user) {
  const P = ensure(camp);
  const out = [];
  const push = (id, r) => {
    if (!id || out.some(m => m.userId === id)) return;
    out.push({ userId: id, username: userName(ctx, id), role: r,
      mine: !!user && user.id === id });
  };
  push(camp.ownerId, 'owner');
  for (const id of P.roles.coGmIds) push(id, 'co-gm');
  for (const id of (Array.isArray(camp.memberIds) ? camp.memberIds : [])) push(id, 'player');
  // Espectadores só aparecem pra gestão (e pra si mesmos).
  if (isManagerRole(role)) for (const id of P.roles.spectatorIds) push(id, 'spectator');
  else if (role === 'spectator' && user) push(user.id, 'spectator');
  return out;
}
function scenesView(camp, role) {
  const P = ensure(camp);
  const mgr = isManagerRole(role);
  const channels = (Array.isArray(camp.mapChannels) ? camp.mapChannels : [])
    .filter(isObj)
    .filter(ch => mgr || !ch.hidden)
    .map(ch => {
      const meta = P.sceneMeta.byChannel[ch.id] || {};
      return { id: ch.id, name: str(ch.name, 60), hidden: mgr ? !!ch.hidden : undefined,
        folderId: meta.folderId || '', tags: meta.tags || [],
        landing: P.sceneMeta.landingChannelId === ch.id || !!meta.landing,
        order: meta.order || 0,
        active: camp.activeChannelId === ch.id };
    })
    .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name, 'pt-BR'));
  return { folders: clone(P.sceneMeta.folders), channels,
    landingChannelId: P.sceneMeta.landingChannelId || '' };
}
function view(camp, user, ctx) {
  return viewAs(camp, user, ctx, null);
}
// forcedRole: prévia "ver como jogador/espectador" e guestView. O usuário
// sintético nunca é gestão, então nenhum segredo vaza na prévia.
function viewAs(camp, user, ctx, forcedRole) {
  if (!isObj(camp)) return { error: 'Campanha não encontrada.', code: 404 };
  ctx = isObj(ctx) ? ctx : {};
  const P = ensure(camp);
  const role = forcedRole || roleOf(camp, user);
  if (!role) return { error: 'Sem acesso a esta campanha.', code: 403 };
  const mgr = isManagerRole(role);
  const journal = P.journal
    .filter(j => mgr || (j.recapPublished && canSee(j, role, user)))
    .map(j => publicEntity(j, role, user));
  const lastRecap = journal.filter(j => j.recapPublished)
    .sort((a, b) => b.number - a.number)[0] || null;
  const quests = visibleList(P.quests, role, user);
  const clocks = visibleList(P.clocks, role, user);
  const pending = (Array.isArray(camp.joinRequests) ? camp.joinRequests : [])
    .filter(isObj)
    .map(r => ({ userId: r.userId, username: str(r.username, 60) || userName(ctx, r.userId),
      at: r.at || r.requestedAt || null }));
  const next = nextSession(camp, ctx, user);
  const att = attendanceStats(camp, ctx);
  const vapid = vapidKeys(ctx, false);
  return {
    campaignId: camp.id,
    campaignName: str(camp.name, 80),
    // Admin aparece como dono (discreto, sem marca) — igual ao isOwner atual.
    role: role === 'admin' ? 'owner' : role,
    isManager: mgr,
    isOwner: isOwnerRole(role),
    serverTime: Date.now(),
    cover: clone(P.cover),
    today: {
      nextSession: next,
      lastRecap: lastRecap ? { id: lastRecap.id, number: lastRecap.number,
        title: lastRecap.title, recap: lastRecap.recap,
        date: lastRecap.date, startsAt: lastRecap.startsAt } : null,
      openQuests: quests.filter(q => q.status === 'open').slice(0, 5),
      activeClocks: clocks.filter(c => c.filled < c.segments).slice(0, 5),
      pendingRequests: mgr ? pending : [],
      pendingCount: mgr ? pending.length : 0,
      recentActivity: P.activity.filter(a => mgr || a.public).slice(-15).reverse(),
      shortcuts: [
        { id: 'map', label: 'Mapa' }, { id: 'journal', label: 'Diário de sessões' },
        { id: 'quests', label: 'Missões' }, { id: 'party', label: 'Grupo' },
        { id: 'world', label: 'Mundo' }, { id: 'search', label: 'Buscar na campanha' }
      ]
    },
    journal,
    quests,
    clocks,
    factions: visibleList(P.factions, role, user),
    secrets: visibleList(P.secrets, role, user),
    party: {
      items: clone(P.party.items),
      fundGold: P.party.fundGold,
      fundNote: P.party.fundNote,
      log: role === 'spectator' ? [] : clone(P.party.log).slice(-50).reverse()
    },
    schedule: {
      recurrence: clone(P.schedule.recurrence),
      nextSession: next,
      attendance: role === 'spectator' ? { history: [], stats: [] } : att
    },
    scenePresets: mgr ? clone(P.scenePresets) : [],
    scenes: scenesView(camp, role),
    members: membersView(camp, ctx, role, user),
    roles: mgr ? clone(P.roles) : { coGmIds: clone(P.roles.coGmIds), spectatorIds: [] },
    assets: visibleList(P.assets, role, user),
    snapshots: mgr ? P.snapshots.map(s => ({ id: s.id, label: s.label,
      at: s.at, byName: s.byName, auto: s.auto, bytes: s.bytes })) : [],
    template: {
      kind: P.template.kind,
      label: P.template.kind && TEMPLATES[P.template.kind]
        ? TEMPLATES[P.template.kind].label : (P.template.kind === 'custom' ? 'Personalizado' : ''),
      options: Object.entries(TEMPLATES).map(([key, t]) => ({ key, label: t.label })),
      houseRules: clone(P.template.houseRules),
      sessionZero: P.template.sessionZero.published || mgr ? {
        lines: P.template.sessionZero.lines, veils: P.template.sessionZero.veils,
        pauseSignal: P.template.sessionZero.pauseSignal,
        text: P.template.sessionZero.text,
        published: P.template.sessionZero.published,
        gmNotes: mgr ? P.template.sessionZero.gmNotes : undefined
      } : null
    },
    calendar: {
      name: P.calendar.name,
      current: clone(P.calendar.current),
      months: clone(P.calendar.months),
      events: visibleList(P.calendar.events, role, user),
      timeline: visibleList(P.calendar.events, role, user)
    },
    invites: mgr ? P.invites.map(i => ({ id: i.id, label: i.label, role: i.role,
      createdAt: i.createdAt, expiresAt: i.expiresAt, revoked: i.revoked,
      uses: i.uses, maxUses: i.maxUses })) : [],
    push: {
      vapidPublicKey: vapid ? vapid.publicKey : '',
      subscribed: !!user && P.push.subscriptions.some(s => s.userId === user.id),
      subscriptionCount: mgr ? P.push.subscriptions.length : undefined
    },
    unified: unifiedCharacters(camp, ctx, role, user),
    mentions: mentionGraph(camp, ctx, role, user)
  };
}

// ---------- busca única da campanha (com permissão) ----------
function snippet(text, q) {
  const s = str(text, LIMITS.text);
  const i = normText(s).indexOf(q);
  if (i < 0) return s.slice(0, 160);
  const from = Math.max(0, i - 60);
  return (from ? '…' : '') + s.slice(from, i + q.length + 100) + '…';
}
function search(camp, user, query, ctx) {
  if (!isObj(camp)) return { error: 'Campanha não encontrada.', code: 404 };
  ctx = isObj(ctx) ? ctx : {};
  const role = roleOf(camp, user);
  if (!role) return { error: 'Sem acesso a esta campanha.', code: 403 };
  return searchAs(camp, user, query, ctx, role);
}
function searchAs(camp, user, query, ctx, role) {
  const P = ensure(camp);
  const mgr = isManagerRole(role);
  const q = normText(str(query, 120).trim());
  if (q.length < 2) return { results: [], query: str(query, 120) };
  const results = [];
  const add = (kind, id, title, text, ref) => {
    if (results.length >= LIMITS.searchResults) return;
    const hay = normText(title + '\n' + text);
    if (!hay.includes(q)) return;
    results.push({ kind, id: String(id), title: str(title, LIMITS.title),
      snippet: snippet(text || title, q), ref: ref || {} });
  };
  // Entidades do Plus: título/texto público; segredo só entra (e só aparece
  // no snippet) pra gestão, que já pode lê-lo.
  const scan = (kind, list, titleOf) => {
    for (const e of list) {
      if (!canSee(e, role, user)) continue;
      add(kind, e.id, titleOf(e),
        [e.text, e.recap, mgr ? e.secretText : '', mgr ? e.prep : '']
          .filter(Boolean).join('\n'));
    }
  };
  scan('quest', P.quests, e => e.title);
  scan('clock', P.clocks, e => e.title);
  scan('faction', P.factions, e => e.name);
  for (const s of P.secrets) {
    if (!canSee(s, role, user)) continue;
    add('secret', s.id, s.title, [s.text,
      s.clues.filter(c => mgr || c.revealed).map(c => c.text).join('\n'),
      mgr ? s.secretText : ''].filter(Boolean).join('\n'));
  }
  for (const j of P.journal) {
    if (mgr) add('journal', j.id, j.title, [j.prep, j.recap, j.secretText].filter(Boolean).join('\n'));
    else if (j.recapPublished && canSee(j, role, user)) add('journal', j.id, j.title, j.recap);
  }
  scan('event', P.calendar.events, e => e.title);
  scan('asset', P.assets, e => e.name);
  for (const it of P.party.items) add('partyItem', it.id, it.name, it.description);
  // World Building (ctx.worldTopics ou camp.worldTopics): oculto só gestão.
  const worldTopics = Array.isArray(ctx.worldTopics) ? ctx.worldTopics
    : (Array.isArray(camp.worldTopics) ? camp.worldTopics : []);
  for (const t of worldTopics) {
    if (!isObj(t) || (!mgr && t.hidden)) continue;
    add('world', t.id, t.title, t.text, { category: str(t.category, 40) });
  }
  // Notas: compartilhada pra membros (não espectador); privada só do dono,
  // nem gestão nem admin — mesma regra do /api/campaign-notes.
  if (role !== 'spectator' && isObj(camp.sharedNote)) {
    add('sharedNote', 'shared', 'Anotação em conjunto', camp.sharedNote.text);
  }
  if (user && isObj(camp.playerNotes) && isObj(camp.playerNotes[user.id])) {
    add('privateNote', 'mine', 'Minha anotação privada', camp.playerNotes[user.id].text);
  }
  for (const n of (Array.isArray(ctx.notes) ? ctx.notes : [])) {
    if (!isObj(n)) continue;
    const mine = !!user && n.ownerId === user.id;
    const visible = mine || (role !== 'spectator' &&
      canSee({ published: n.published !== false && !n.hidden, visibleTo: idList(n.visibleTo) }, role, user));
    if (visible) add('note', n.id, n.title || 'Nota', n.text);
  }
  for (const h of (Array.isArray(ctx.handouts) ? ctx.handouts : [])) {
    if (!isObj(h)) continue;
    if (mgr || (!!user && h.targetUserId === user.id)) {
      add('handout', h.id, h.title, h.text);
    }
  }
  // Rolagens da campanha: sussurro só as duas pontas (nem gestão/admin).
  for (const r of (Array.isArray(ctx.rolls) ? ctx.rolls : [])) {
    if (!isObj(r) || r.campaignId !== camp.id) continue;
    if (r.whisperToId && !(user && (r.ownerId === user.id || r.whisperToId === user.id))) continue;
    if (role === 'spectator' && r.whisperToId) continue;
    add('roll', r.id, [r.characterName, r.label].filter(Boolean).join(' — ') || 'Rolagem',
      [r.detail, r.total != null ? 'Total: ' + r.total : ''].filter(Boolean).join(' '),
      { at: r.at || null });
  }
  const uni = unifiedCharacters(camp, ctx, role, user);
  for (const sys of SYSTEMS) for (const c of uni.bySystem[sys.key]) {
    if (c.linked) add('character', sys.key + ':' + c.id, c.name,
      [c.className, c.species, 'Nível ' + c.level].filter(Boolean).join(' · '),
      { system: sys.key, ownerName: c.ownerName });
  }
  return { results, query: str(query, 120) };
}

// ---------- convite / espectador sem conta ----------
const tokenHash = token => crypto.createHash('sha256').update(String(token)).digest('hex');
function findInvite(camp, token) {
  const P = ensure(camp);
  if (!token || String(token).length < 16) return null;
  const hash = Buffer.from(tokenHash(token), 'hex');
  return P.invites.find(i => {
    const other = Buffer.from(i.tokenHash, 'hex');
    return other.length === hash.length && crypto.timingSafeEqual(other, hash);
  }) || null;
}
function inviteUsable(invite) {
  if (!invite) return { error: 'Convite inválido.', code: 401 };
  if (invite.revoked) return { error: 'Convite revogado pelo mestre.', code: 410 };
  if (invite.expiresAt && Date.parse(invite.expiresAt) < Date.now()) {
    return { error: 'Convite expirado.', code: 410 };
  }
  if (invite.maxUses && invite.uses >= invite.maxUses) {
    return { error: 'Convite já atingiu o limite de usos.', code: 410 };
  }
  return null;
}
// Espectador sem conta: só o publicado sem restrição, nunca prep/segredo.
// opts.consume=true conta um uso (chamar na abertura da página, não a cada
// polling). Convite de jogador também abre esta prévia; pra entrar de vez
// com conta, usar a ação invite.redeem.
function guestView(camp, token, ctx, opts) {
  if (!isObj(camp)) return { error: 'Campanha não encontrada.', code: 404 };
  ctx = isObj(ctx) ? ctx : {};
  const invite = findInvite(camp, token);
  const bad = inviteUsable(invite);
  if (bad) return bad;
  if (opts && opts.consume) invite.uses++;
  const v = viewAs(camp, null, ctx, 'spectator');
  if (v.error) return v;
  v.guest = true;
  v.invite = { label: invite.label, role: invite.role };
  return v;
}

// ---------- rascunho de recap a partir do feed ----------
// Só rascunha a partir do que rolou de verdade (rolagens públicas da
// campanha na janela); sussurro fica fora. Nada é inventado.
function draftRecap(camp, ctx, body, journalEntry) {
  const rolls = (Array.isArray(ctx.rolls) ? ctx.rolls : [])
    .filter(r => isObj(r) && r.campaignId === camp.id && !r.whisperToId);
  let from = isoOrNull(body && body.from), to = isoOrNull(body && body.to);
  if (!from && journalEntry) {
    from = journalEntry.startsAt ||
      (journalEntry.date ? journalEntry.date + 'T00:00:00.000Z' : null);
    if (from && !to) to = new Date(Date.parse(from) + 24 * 3600000).toISOString();
  }
  if (!from) from = new Date(Date.now() - 7 * 86400000).toISOString();
  if (!to) to = nowIso();
  const inWindow = rolls
    .filter(r => { const t = Date.parse(r.at || ''); return Number.isFinite(t) &&
      t >= Date.parse(from) && t <= Date.parse(to); })
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))
    .slice(0, 120);
  const lines = [];
  const title = journalEntry ? journalEntry.title : 'Sessão';
  lines.push('Recap — ' + title + ' (rascunho automático, edite antes de publicar)');
  lines.push('');
  if (journalEntry && journalEntry.presentIds.length) {
    lines.push('Presentes: ' + journalEntry.presentIds
      .map(id => userName(ctx, id) || ('jogador ' + id)).join(', '));
    lines.push('');
  }
  if (!inWindow.length) {
    lines.push('Nenhuma rolagem pública da campanha nesta janela (' +
      from.slice(0, 10) + ' a ' + to.slice(0, 10) + '). Escreva o recap à mão.');
  } else {
    const byChar = {};
    for (const r of inWindow) {
      const who = str(r.characterName, 80) || str(r.username, 60) || 'Alguém';
      (byChar[who] = byChar[who] || []).push(r);
    }
    lines.push('O que rolou (' + inWindow.length + ' rolagens):');
    for (const [who, list] of Object.entries(byChar)) {
      const labels = [...new Set(list.map(r => str(r.label, 80)).filter(Boolean))].slice(0, 8);
      lines.push('- ' + who + ': ' + list.length + ' rolagens' +
        (labels.length ? ' (' + labels.join(', ') + ')' : ''));
    }
    lines.push('');
    lines.push('Momentos (rolagens em ordem):');
    for (const r of inWindow.slice(0, 40)) {
      lines.push('- ' + [str(r.characterName, 80), str(r.label, 80)].filter(Boolean).join(' — ') +
        (r.total != null ? ': ' + r.total : '') +
        (r.detail ? ' (' + str(r.detail, 120) + ')' : ''));
    }
  }
  if (journalEntry && journalEntry.xp) lines.push('', 'XP da noite: ' + journalEntry.xp);
  if (journalEntry && journalEntry.lootNote) lines.push('Butim: ' + journalEntry.lootNote);
  return { draft: str(lines.join('\n'), LIMITS.text), from, to, rollCount: inWindow.length };
}

// ---------- grupo: inventário, fundo, butim, transferência ----------
// Item mora em party.items ou no inventory da ficha (ctx.characters e, se
// tiverem inventory, t20/ordem também). Ouro mora em party.fundGold ou no
// gold da ficha. Toda movimentação entra no log do grupo.
function charInventory(found) {
  if (!Array.isArray(found.data.inventory)) found.data.inventory = [];
  return found.data.inventory;
}
function charGold(found) { return int(found.data.gold, 0, 0, 10000000); }
function setCharGold(found, v) { found.data.gold = int(v, 0, 0, 10000000); }
function addItemTo(list, item, qty) {
  const existing = list.find(it => isObj(it) &&
    normText(it.name) === normText(item.name));
  if (existing) {
    existing.qty = int(existing.qty, 1, 0, 100000) + qty;
    return existing;
  }
  const copy = { id: newId('it'), name: str(item.name, 100),
    qty, weightKg: num(item.weightKg, 0, 0, 10000),
    description: str(item.description, 1000), source: str(item.source, 100) };
  list.push(copy);
  return copy;
}
function takeItemFrom(list, body) {
  const idx = list.findIndex(it => isObj(it) &&
    ((body.itemId && String(it.id) === String(body.itemId)) ||
     (!body.itemId && body.itemName &&
       normText(it.name) === normText(body.itemName))));
  if (idx < 0) return { error: 'Item não encontrado.', code: 404 };
  const item = list[idx];
  const have = int(item.qty, 1, 0, 100000);
  const qty = int(body.qty, have, 1, 100000);
  if (qty > have) return { error: 'Quantidade maior do que a disponível (' + have + ').', code: 400 };
  if (qty === have) list.splice(idx, 1);
  else item.qty = have - qty;
  return { item, qty };
}
// Resolve um lado da transferência: {type:'party'} ou
// {type:'character', system, characterId}.
function resolveSide(camp, ctx, side) {
  if (!isObj(side)) return null;
  if (side.type === 'party') return { type: 'party', label: 'inventário do grupo' };
  if (side.type === 'character') {
    const found = findCharacter(camp, ctx, side.system || 'dnd', side.characterId);
    if (!found) return null;
    return { type: 'character', found,
      label: str(found.data.name, 80) || 'ficha' };
  }
  return null;
}
function transferItem(camp, user, ctx, role, body) {
  const P = ensure(camp);
  const from = resolveSide(camp, ctx, body.from);
  const to = resolveSide(camp, ctx, body.to);
  if (!from || !to) return { error: 'Origem ou destino inválido (ficha não encontrada).', code: 400 };
  if (from.type === 'party' && to.type === 'party') {
    return { error: 'Origem e destino são o mesmo inventário.', code: 400 };
  }
  if (from.type === 'character' && to.type === 'character' &&
      from.found.system === to.found.system &&
      String(from.found.character.id) === String(to.found.character.id)) {
    return { error: 'Origem e destino são a mesma ficha.', code: 400 };
  }
  const mgr = isManagerRole(role);
  // Jogador mexe no que é dele: da própria ficha pra qualquer lugar (grupo
  // ou ficha de outro — dar item é dele), ou do grupo pra própria ficha.
  // Tirar do grupo pra ficha alheia, ou mexer na ficha alheia, é gestão.
  if (!mgr) {
    const fromMine = from.type === 'character' &&
      from.found.character.ownerId === user.id;
    const partyToMine = from.type === 'party' && to.type === 'character' &&
      to.found.character.ownerId === user.id;
    if (!fromMine && !partyToMine) {
      return { error: 'Você só transfere itens da sua ficha ou do grupo pra sua ficha.', code: 403 };
    }
  }
  const fromList = from.type === 'party' ? P.party.items : charInventory(from.found);
  const toList = to.type === 'party' ? P.party.items : charInventory(to.found);
  if (toList.length >= 300) return { error: 'Inventário de destino cheio.', code: 400 };
  const taken = takeItemFrom(fromList, body);
  if (taken.error) return taken;
  const added = addItemTo(toList, taken.item, taken.qty);
  logParty(camp, user, taken.qty + '× ' + taken.item.name + ': ' +
    from.label + ' → ' + to.label);
  logActivity(camp, user, 'party',
    taken.item.name + ' foi de ' + from.label + ' pra ' + to.label, true);
  return { ok: true, item: clone(added), qty: taken.qty,
    from: from.label, to: to.label, party: clone(P.party) };
}
function splitLoot(camp, user, ctx, body) {
  const P = ensure(camp);
  const gold = int(body.gold, 0, 0, 100000000);
  if (!gold) return { error: 'Informe quanto ouro dividir.', code: 400 };
  const recipients = (Array.isArray(body.recipients) ? body.recipients
    : (Array.isArray(body.characterIds)
      ? body.characterIds.map(id => ({ system: body.system || 'dnd', characterId: id }))
      : [])).slice(0, 50);
  if (!recipients.length) return { error: 'Escolha quem recebe o butim.', code: 400 };
  const found = [];
  for (const r of recipients) {
    const f = isObj(r) && findCharacter(camp, ctx, r.system || 'dnd', r.characterId);
    if (!f) return { error: 'Ficha de destino não encontrada.', code: 404 };
    if (typeof f.data.gold !== 'number' && f.system !== 'dnd') {
      return { error: 'A ficha de ' + (str(f.data.name, 80) || 'destino') +
        ' não tem campo de ouro neste sistema.', code: 400 };
    }
    found.push(f);
  }
  if (body.fromFund) {
    if (P.party.fundGold < gold) {
      return { error: 'O fundo do grupo tem só ' + P.party.fundGold + ' po.', code: 400 };
    }
    P.party.fundGold -= gold;
  }
  const each = Math.floor(gold / found.length);
  const remainder = gold - each * found.length;
  const shares = found.map(f => {
    setCharGold(f, charGold(f) + each);
    return { system: f.system, characterId: f.character.id,
      name: str(f.data.name, 80), gold: each, balance: charGold(f) };
  });
  if (remainder) P.party.fundGold += remainder; // resto fica no fundo
  logParty(camp, user, 'Butim de ' + gold + ' po dividido: ' + each +
    ' po pra cada um de ' + found.length +
    (remainder ? ' (resto de ' + remainder + ' po no fundo)' : ''));
  logActivity(camp, user, 'loot',
    'Butim dividido: ' + each + ' po pra cada personagem', true);
  return { ok: true, gold, each, remainderToFund: remainder, shares,
    fundGold: P.party.fundGold };
}

// ---------- CRUD genérico das entidades do Plus ----------
const COLLECTIONS = {
  journal: { list: P => P.journal, clean: cleanJournal, label: 'sessão do diário', max: LIMITS.journal },
  quest: { list: P => P.quests, clean: cleanQuest, label: 'missão', max: LIMITS.quests },
  clock: { list: P => P.clocks, clean: cleanClock, label: 'relógio', max: LIMITS.clocks },
  faction: { list: P => P.factions, clean: cleanFaction, label: 'facção', max: LIMITS.factions },
  secret: { list: P => P.secrets, clean: cleanSecret, label: 'segredo', max: LIMITS.secrets },
  asset: { list: P => P.assets, clean: cleanAsset, label: 'asset', max: LIMITS.assets },
  preset: { list: P => P.scenePresets, clean: cleanPreset, label: 'cena pronta', max: LIMITS.presets },
  event: { list: P => P.calendar.events, clean: cleanCalendarEvent, label: 'evento', max: LIMITS.calendarEvents }
};
function crud(camp, user, kind, op, body) {
  const P = ensure(camp);
  const col = COLLECTIONS[kind];
  const list = col.list(P);
  const now = nowIso();
  if (op === 'create') {
    if (list.length >= col.max) {
      return { error: 'Limite de ' + col.max + ' itens nesta coleção.', code: 400 };
    }
    const clean = col.clean(body);
    if (!clean) return { error: 'Dados inválidos pra criar ' + col.label + '.', code: 400 };
    clean.createdAt = clean.createdAt || now;
    if ('updatedAt' in clean) clean.updatedAt = now;
    if (kind === 'journal' && !clean.number) {
      clean.number = list.reduce((m, j) => Math.max(m, j.number), 0) + 1;
      if (!str(body.title, LIMITS.title).trim()) clean.title = 'Sessão ' + clean.number;
    }
    list.push(clean);
    if (kind === 'journal') list.sort((a, b) => a.number - b.number);
    if (kind === 'event') list.sort((a, b) =>
      (a.year - b.year) || (a.month - b.month) || (a.day - b.day));
    return { ok: true, item: clone(clean) };
  }
  const item = list.find(x => String(x.id) === String(body.id));
  if (!item) return { error: 'Item não encontrado.', code: 404 };
  if (op === 'update') {
    const merged = Object.assign({}, item, body, { id: item.id, createdAt: item.createdAt });
    const clean = col.clean(merged);
    if (!clean) return { error: 'Dados inválidos pra atualizar ' + col.label + '.', code: 400 };
    if ('updatedAt' in clean) clean.updatedAt = now;
    Object.assign(item, clean);
    return { ok: true, item: clone(item) };
  }
  if (op === 'delete') {
    const idx = list.indexOf(item);
    list.splice(idx, 1);
    return { ok: true, deleted: item.id };
  }
  return { error: 'Ação inválida.', code: 400 };
}

// ---------- snapshot pré-sessão + restaurar ----------
// Guarda os campos do Plus + mapChannels + worldTopics, com teto de tamanho
// e de quantidade. Não guarda snapshots dentro de snapshot, nem convites
// (token) nem subscriptions de push — restaurar não revive acesso revogado.
function snapshotData(camp) {
  const P = ensure(camp);
  const plus = clone(P);
  delete plus.snapshots;
  delete plus.invites;
  delete plus.push;
  let stripped = 0;
  const mapChannels = clone(Array.isArray(camp.mapChannels) ? camp.mapChannels : []);
  for (const ch of mapChannels) {
    if (isObj(ch) && ch.legacyImageDataUrl) { delete ch.legacyImageDataUrl; stripped++; }
  }
  return { plus, mapChannels,
    activeChannelId: str(camp.activeChannelId, 64),
    worldTopics: clone(Array.isArray(camp.worldTopics) ? camp.worldTopics : []),
    strippedLegacyImages: stripped };
}
function createSnapshot(camp, user, body) {
  const P = ensure(camp);
  const data = snapshotData(camp);
  const bytes = Buffer.byteLength(JSON.stringify(data), 'utf8');
  if (bytes > LIMITS.snapshotBytes) {
    return { error: 'Campanha grande demais pra snapshot (' +
      Math.round(bytes / 1024) + ' KB; limite ' +
      Math.round(LIMITS.snapshotBytes / 1024) + ' KB). Use o backup JSON.', code: 400 };
  }
  const snap = { id: newId('sn'),
    label: str(body && body.label, 120).trim() || ('Snapshot ' + nowIso().slice(0, 10)),
    at: nowIso(), byName: user ? str(user.username, 60) : '',
    auto: !!(body && body.auto), bytes, data };
  P.snapshots.push(snap);
  P.snapshots = P.snapshots.slice(-LIMITS.snapshots);
  return { ok: true, snapshot: { id: snap.id, label: snap.label, at: snap.at,
    byName: snap.byName, auto: snap.auto, bytes: snap.bytes } };
}
function cleanWorldTopics(list) {
  return (Array.isArray(list) ? list : []).slice(0, 500)
    .filter(t => isObj(t) && str(t.title, 120).trim())
    .map(t => ({ id: str(t.id, 40) || newId('wt'),
      title: str(t.title, 120).trim(),
      category: str(t.category, 40).trim() || 'Mundo',
      text: str(t.text, LIMITS.text),
      imageId: imageIdOk(t.imageId) ? t.imageId : '',
      hidden: !!t.hidden,
      createdAt: isoOrNull(t.createdAt), updatedAt: isoOrNull(t.updatedAt) }));
}
function cleanMapChannels(list) {
  return (Array.isArray(list) ? list : []).slice(0, 20)
    .filter(isObj)
    .map(ch => {
      const copy = clone(ch);
      delete copy.legacyImageDataUrl; // bytes de imagem não voltam por aqui
      copy.id = str(copy.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') || newId('ch');
      copy.name = str(copy.name, 60) || 'Mapa';
      copy.hidden = !!copy.hidden;
      for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings', 'templates', 'targets']) {
        if (!Array.isArray(copy[k])) copy[k] = [];
        copy[k] = copy[k].slice(0, 500);
      }
      return copy;
    });
}
function applySnapshotData(camp, data, opts) {
  const P = ensure(camp);
  const keep = { snapshots: P.snapshots, invites: P.invites, push: P.push };
  const temp = { plus: clone(data.plus) };
  camp.plus = ensure(temp);
  camp.plus.snapshots = keep.snapshots;
  camp.plus.invites = keep.invites;
  camp.plus.push = keep.push;
  if (!opts || opts.map !== false) {
    if (Array.isArray(data.mapChannels)) {
      camp.mapChannels = cleanMapChannels(data.mapChannels);
      if (camp.mapChannels.some(ch => ch.id === data.activeChannelId)) {
        camp.activeChannelId = data.activeChannelId;
      } else if (camp.mapChannels.length) {
        camp.activeChannelId = camp.mapChannels[0].id;
      }
      camp.channelsVersion = int(camp.channelsVersion, 1, 1, 1e9) + 1;
    }
  }
  if (!opts || opts.world !== false) {
    if (Array.isArray(data.worldTopics)) camp.worldTopics = cleanWorldTopics(data.worldTopics);
  }
  ensure(camp);
}
function restoreSnapshot(camp, user, body) {
  const P = ensure(camp);
  const snap = P.snapshots.find(s => String(s.id) === String(body.id));
  if (!snap) return { error: 'Snapshot não encontrado.', code: 404 };
  if (!isObj(snap.data) || !isObj(snap.data.plus)) {
    return { error: 'Snapshot corrompido.', code: 400 };
  }
  // Rede de segurança: snapshot do estado atual antes de restaurar.
  const safety = createSnapshot(camp, user,
    { label: 'Antes de restaurar "' + snap.label + '"', auto: true });
  applySnapshotData(camp, snap.data, body);
  logActivity(camp, user, 'snapshot', 'Snapshot "' + snap.label + '" restaurado', false);
  return { ok: true, restored: snap.id, label: snap.label,
    safetySnapshot: safety.ok ? safety.snapshot : null };
}

// ---------- exportar / importar (backup do Plus) ----------
function exportData(camp, user, ctx) {
  if (!isObj(camp)) return { error: 'Campanha não encontrada.', code: 404 };
  if (!isManager(camp, user)) {
    return { error: 'Só a gestão da campanha exporta o backup.', code: 403 };
  }
  const data = snapshotData(camp);
  return { kind: 'codex-campaign-plus', version: 1, exportedAt: nowIso(),
    campaign: { id: camp.id, name: str(camp.name, 80) },
    plus: data.plus, mapChannels: data.mapChannels,
    activeChannelId: data.activeChannelId, worldTopics: data.worldTopics };
}
function importData(camp, user, data, ctx) {
  if (!isObj(camp)) return { error: 'Campanha não encontrada.', code: 404 };
  const role = roleOf(camp, user);
  if (!isOwnerRole(role)) {
    return { error: 'Só o dono da campanha importa backup.', code: 403 };
  }
  if (!isObj(data) || data.kind !== 'codex-campaign-plus' || !isObj(data.plus)) {
    return { error: 'Arquivo de backup inválido.', code: 400 };
  }
  const bytes = Buffer.byteLength(JSON.stringify(data), 'utf8');
  if (bytes > LIMITS.snapshotBytes * 2) {
    return { error: 'Backup grande demais pra importar.', code: 400 };
  }
  const opts = isObj(data.options) ? data.options : {};
  createSnapshot(camp, user, { label: 'Antes de importar backup', auto: true });
  // Por padrão importa só o Plus; mapa/mundo só se options pedir.
  applySnapshotData(camp, data,
    { map: opts.map === true, world: opts.world === true });
  logActivity(camp, user, 'import', 'Backup do Plus importado', false);
  return { ok: true, imported: true,
    map: opts.map === true, world: opts.world === true };
}

// ---------- cenas: pastas, duplicar, pouso, cena pronta ----------
function duplicateScene(camp, user, body) {
  const P = ensure(camp);
  const channels = Array.isArray(camp.mapChannels) ? camp.mapChannels : [];
  const src = channels.find(ch => isObj(ch) && String(ch.id) === String(body.channelId));
  if (!src) return { error: 'Cena não encontrada.', code: 404 };
  const copy = clone(src);
  delete copy.legacyImageDataUrl;
  copy.id = newId('ch');
  copy.name = str(body.name, 60).trim() || (str(src.name, 50) + ' (cópia)');
  copy.hidden = true; // cópia nasce oculta: mestre prepara e libera
  copy.version = 1;
  copy.updatedAt = Date.now();
  if (body.returnOnly) return { ok: true, channel: copy, inserted: false };
  if (channels.length >= 20) {
    return { error: 'Limite de 20 cenas por campanha.', code: 400 };
  }
  if (!Array.isArray(camp.mapChannels)) camp.mapChannels = channels;
  camp.mapChannels.push(copy);
  camp.channelsVersion = int(camp.channelsVersion, 1, 1, 1e9) + 1;
  const meta = P.sceneMeta.byChannel[src.id];
  if (meta) P.sceneMeta.byChannel[copy.id] =
    { folderId: meta.folderId, tags: clone(meta.tags), landing: false, order: meta.order };
  return { ok: true, channel: { id: copy.id, name: copy.name, hidden: true },
    inserted: true, scenes: scenesView(camp, 'owner') };
}
function applyPreset(camp, user, body) {
  const P = ensure(camp);
  const preset = P.scenePresets.find(p => String(p.id) === String(body.id));
  if (!preset) return { error: 'Cena pronta não encontrada.', code: 404 };
  const channels = Array.isArray(camp.mapChannels) ? camp.mapChannels : [];
  const channel = channels.find(ch => isObj(ch) && ch.id === preset.channelId) || null;
  if (channel) {
    channel.hidden = false; // aplicar a cena libera pros jogadores
    camp.activeChannelId = channel.id;
    camp.channelsVersion = int(camp.channelsVersion, 1, 1, 1e9) + 1;
  }
  // Música: se a Leva 2 já existe na campanha, aplica direto; senão o
  // payload volta pra integração aplicar onde a música mora.
  let musicApplied = false;
  if (isObj(camp.leva2) && (preset.musicPresetId || preset.musicUrl)) {
    camp.leva2.music = { presetId: preset.musicUrl ? '' : preset.musicPresetId,
      customUrl: preset.musicUrl, title: preset.musicTitle || preset.name,
      playing: true, startedAt: Date.now(), updatedAt: nowIso(),
      byName: user ? str(user.username, 60) : '' };
    musicApplied = true;
  }
  logActivity(camp, user, 'scene', 'Cena pronta "' + preset.name + '" aplicada', true);
  return { ok: true, preset: clone(preset),
    apply: { channelId: channel ? channel.id : preset.channelId,
      channelFound: !!channel, activeChannelId: camp.activeChannelId || '',
      musicPresetId: preset.musicPresetId, musicUrl: preset.musicUrl,
      musicTitle: preset.musicTitle, musicApplied,
      imageId: preset.imageId, // apresentar imagem: integração exibe
      encounterId: preset.encounterId, encounterName: preset.encounterName } };
}

// ---------- Web Push (VAPID + RFC 8291, best-effort de verdade) ----------
// Chaves: env VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT se houver;
// senão gera um par EC P-256 e guarda em ctx.state.campaignPlusPush (estado
// global do servidor — a privada nunca sai em view/export). Sem env e sem
// ctx.state, não há chave e o push fica indisponível (dito, não fingido).
const b64url = buf => Buffer.from(buf).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = s => Buffer.from(
  String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
function vapidKeys(ctx, create) {
  const envPub = process.env.VAPID_PUBLIC_KEY || '';
  const envPriv = process.env.VAPID_PRIVATE_KEY || '';
  const subject = process.env.VAPID_SUBJECT || 'mailto:codex@localhost';
  if (envPub && envPriv) return { publicKey: envPub, privateKey: envPriv, subject };
  const state = ctx && isObj(ctx.state) ? ctx.state : null;
  if (state && isObj(state.campaignPlusPush) &&
      state.campaignPlusPush.vapidPublicKey &&
      state.campaignPlusPush.vapidPrivateKey) {
    return { publicKey: state.campaignPlusPush.vapidPublicKey,
      privateKey: state.campaignPlusPush.vapidPrivateKey,
      subject: state.campaignPlusPush.vapidSubject || subject };
  }
  if (!create || !state) return null;
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec',
    { namedCurve: 'prime256v1' });
  const jwkPub = publicKey.export({ format: 'jwk' });
  const jwkPriv = privateKey.export({ format: 'jwk' });
  const rawPub = Buffer.concat([Buffer.from([4]),
    fromB64url(jwkPub.x), fromB64url(jwkPub.y)]);
  state.campaignPlusPush = {
    vapidPublicKey: b64url(rawPub),
    vapidPrivateKey: jwkPriv.d, // escalar base64url, só no estado do servidor
    vapidSubject: subject
  };
  return { publicKey: state.campaignPlusPush.vapidPublicKey,
    privateKey: state.campaignPlusPush.vapidPrivateKey, subject };
}
function vapidJwt(keys, endpoint) {
  const aud = new URL(endpoint).origin;
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(JSON.stringify({ aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: keys.subject }));
  const unsigned = header + '.' + payload;
  const rawPub = fromB64url(keys.publicKey);
  const jwk = { kty: 'EC', crv: 'P-256',
    x: b64url(rawPub.slice(1, 33)), y: b64url(rawPub.slice(33, 65)),
    d: keys.privateKey };
  const keyObj = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(unsigned),
    { key: keyObj, dsaEncoding: 'ieee-p1363' });
  return unsigned + '.' + b64url(sig);
}
function hkdfExpand(prk, info, length) {
  const out = [];
  let prev = Buffer.alloc(0), counter = 1, total = 0;
  while (total < length) {
    prev = crypto.createHmac('sha256', prk)
      .update(Buffer.concat([prev, info, Buffer.from([counter++])])).digest();
    out.push(prev); total += prev.length;
  }
  return Buffer.concat(out).slice(0, length);
}
const hkdfExtract = (salt, ikm) =>
  crypto.createHmac('sha256', salt).update(ikm).digest();
// Corpo aes128gcm (RFC 8291 + RFC 8188): salt | rs | idlen | chave efêmera
// | AES-128-GCM(payload + delimitador 0x02).
function buildPushBody(subscription, payloadText) {
  const uaPublic = fromB64url(subscription.keys.p256dh);
  const authSecret = fromB64url(subscription.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) {
    throw new Error('p256dh inválido');
  }
  const ecdh = crypto.createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);
  const prk = hkdfExtract(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'),
    uaPublic, asPublic]);
  const ikm = hkdfExpand(prk, keyInfo, 32);
  const salt = crypto.randomBytes(16);
  const prk2 = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk2,
    Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExpand(prk2,
    Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const plain = Buffer.concat([Buffer.from(payloadText, 'utf8'), Buffer.from([2])]);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final(),
    cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]),
    asPublic, encrypted]);
}
function postPush(endpoint, headers, body) {
  return new Promise(resolve => {
    let url;
    try { url = new URL(endpoint); } catch (e) {
      return resolve({ status: 0, error: 'endpoint inválido' });
    }
    if (url.protocol !== 'https:') {
      return resolve({ status: 0, error: 'endpoint não é https' });
    }
    const req = https.request({ method: 'POST', hostname: url.hostname,
      port: url.port || 443, path: url.pathname + url.search,
      headers: Object.assign({}, headers,
        { 'Content-Length': body.length }), timeout: 10000 }, res => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode || 0 }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    req.on('error', err => resolve({ status: 0, error: String(err && err.message || err).slice(0, 200) }));
    req.end(body);
  });
}
// Envia de verdade (https nativo) e só conta como enviado quem respondeu
// 2xx. Subscription morta (404/410) é removida. opts: {userIds, ttl, urgency}
async function sendPush(camp, ctx, payload, opts) {
  ctx = isObj(ctx) ? ctx : {};
  opts = isObj(opts) ? opts : {};
  const P = ensure(camp);
  const keys = vapidKeys(ctx, true);
  if (!keys) {
    return { sent: 0, failed: 0, results: [],
      error: 'VAPID indisponível: defina VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ou passe ctx.state.' };
  }
  const text = JSON.stringify({
    title: str(payload && payload.title, 120) || 'CODEX',
    body: str(payload && payload.body, 500),
    url: str(payload && payload.url, 300),
    tag: str(payload && payload.tag, 60)
  }).slice(0, 3000);
  let subs = P.push.subscriptions;
  if (Array.isArray(opts.userIds)) {
    const wanted = idList(opts.userIds, 200);
    subs = subs.filter(s => wanted.includes(s.userId));
  }
  const results = [];
  let sent = 0, failed = 0;
  for (const sub of subs.slice(0, 200)) {
    try {
      const body = buildPushBody(sub, text);
      const jwt = vapidJwt(keys, sub.endpoint);
      const res = await postPush(sub.endpoint, {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        TTL: String(int(opts.ttl, 3600, 0, 28 * 86400)),
        Urgency: ['very-low', 'low', 'normal', 'high'].includes(opts.urgency)
          ? opts.urgency : 'normal',
        Authorization: 'vapid t=' + jwt + ', k=' + keys.publicKey
      }, body);
      const ok = res.status >= 200 && res.status < 300;
      if (ok) sent++; else failed++;
      results.push({ userId: sub.userId, status: res.status,
        ok, error: res.error || undefined });
      if (res.status === 404 || res.status === 410) {
        P.push.subscriptions = P.push.subscriptions.filter(s => s.id !== sub.id);
      }
    } catch (err) {
      failed++;
      results.push({ userId: sub.userId, status: 0, ok: false,
        error: String(err && err.message || err).slice(0, 200) });
    }
  }
  return { sent, failed, results };
}

// ---------- ações ----------
const err = (error, code) => ({ error, code: code || 400 });
function action(camp, user, body, ctx) {
  if (!isObj(camp)) return err('Campanha não encontrada.', 404);
  body = isObj(body) ? body : {};
  ctx = isObj(ctx) ? ctx : {};
  const P = ensure(camp);
  const act = str(body.action, 60);
  // Resgatar convite é a única ação de quem ainda não é da campanha.
  if (act === 'invite.redeem') {
    if (!user || !user.id) return err('Entre na sua conta pra resgatar o convite.', 401);
    if (isBanned(camp, user)) return err('Você foi banido desta campanha.', 403);
    // roleOf antes de findInvite: ensure() reconstrói as listas, então a
    // referência do convite precisa ser a última pra uses++ persistir.
    const current = roleOf(camp, user);
    const invite = findInvite(camp, body.token);
    const bad = inviteUsable(invite);
    if (bad) return bad;
    if (current && current !== 'spectator') return { ok: true, role: current, already: true };
    invite.uses++;
    if (invite.role === 'player') {
      if (!Array.isArray(camp.memberIds)) camp.memberIds = [];
      if (!camp.memberIds.includes(user.id)) camp.memberIds.push(user.id);
      P.roles.spectatorIds = P.roles.spectatorIds.filter(id => id !== user.id);
    } else if (!P.roles.spectatorIds.includes(user.id)) {
      P.roles.spectatorIds.push(user.id);
    }
    logActivity(camp, user, 'invite',
      str(user.username, 60) + ' entrou por convite (' +
      (invite.role === 'player' ? 'jogador' : 'espectador') + ')', false);
    return { ok: true, role: invite.role };
  }
  const role = roleOf(camp, user);
  if (!role) return err('Sem acesso a esta campanha.', 403);
  const mgr = isManagerRole(role);
  const owner = isOwnerRole(role);
  const needMgr = () => mgr ? null : err('Só a gestão da campanha (mestre/co-mestre) faz isso.', 403);
  const needOwner = () => owner ? null : err('Só o dono da campanha faz isso.', 403);
  const needPlayer = () => role !== 'spectator' ? null
    : err('Espectador só assiste: não altera a campanha.', 403);

  // CRUD genérico (gestão): journal/quest/clock/faction/secret/asset/preset/event
  const crudMatch = act.match(/^(journal|quest|clock|faction|secret|asset|preset|event)\.(create|update|delete)$/);
  if (crudMatch) {
    const denied = needMgr(); if (denied) return denied;
    const res = crud(camp, user, crudMatch[1], crudMatch[2], body);
    if (res.ok && crudMatch[1] === 'journal' && crudMatch[2] !== 'delete' &&
        res.item.recapPublished) {
      logActivity(camp, user, 'recap',
        'Recap publicado: ' + res.item.title, true);
    }
    if (res.ok && crudMatch[1] === 'quest' && res.item.status === 'done') {
      logActivity(camp, user, 'quest', 'Missão concluída: ' + res.item.title, true);
    }
    return res;
  }

  switch (act) {
    case 'cover.update': {
      const denied = needMgr(); if (denied) return denied;
      P.cover = { synopsis: str(body.synopsis != null ? body.synopsis : P.cover.synopsis, 3000),
        announcement: str(body.announcement != null ? body.announcement : P.cover.announcement, 1000),
        imageId: body.imageId !== undefined
          ? (imageIdOk(body.imageId) ? body.imageId : '') : P.cover.imageId,
        updatedAt: nowIso(), byName: str(user.username, 60) };
      if (P.cover.announcement) {
        logActivity(camp, user, 'announcement', P.cover.announcement, true);
      }
      return { ok: true, cover: clone(P.cover) };
    }
    case 'journal.draftRecap': {
      const denied = needMgr(); if (denied) return denied;
      const entry = body.id
        ? P.journal.find(j => String(j.id) === String(body.id)) : null;
      if (body.id && !entry) return err('Sessão do diário não encontrada.', 404);
      const draft = draftRecap(camp, ctx, body, entry);
      if (body.apply && entry) {
        entry.recap = draft.draft;
        entry.updatedAt = nowIso();
      }
      return Object.assign({ ok: true }, draft);
    }
    case 'journal.publish': {
      const denied = needMgr(); if (denied) return denied;
      const entry = P.journal.find(j => String(j.id) === String(body.id));
      if (!entry) return err('Sessão do diário não encontrada.', 404);
      entry.recapPublished = body.published !== undefined
        ? !!body.published : !entry.recapPublished;
      entry.published = entry.recapPublished;
      entry.updatedAt = nowIso();
      if (entry.recapPublished) {
        logActivity(camp, user, 'recap', 'Recap publicado: ' + entry.title, true);
      }
      return { ok: true, item: clone(entry) };
    }
    case 'journal.close': {
      const denied = needMgr(); if (denied) return denied;
      const entry = P.journal.find(j => String(j.id) === String(body.id));
      if (!entry) return err('Sessão do diário não encontrada.', 404);
      if (body.xp !== undefined) entry.xp = int(body.xp, 0, 0, 10000000);
      if (body.lootNote !== undefined) entry.lootNote = str(body.lootNote, LIMITS.shortText);
      if (body.recap !== undefined) entry.recap = str(body.recap, LIMITS.text);
      if (Array.isArray(body.presentIds)) entry.presentIds = idList(body.presentIds, 200);
      if (Array.isArray(body.absentIds)) entry.absentIds = idList(body.absentIds, 200);
      entry.closedAt = nowIso();
      entry.updatedAt = nowIso();
      if (body.publish) { entry.recapPublished = true; entry.published = true; }
      // Presença histórica: um registro por sessão do diário.
      const date = entry.date || (entry.startsAt || nowIso()).slice(0, 10);
      const existing = P.schedule.attendance.find(a => a.sessionId === entry.id);
      const record = { id: existing ? existing.id : newId('at'), date,
        sessionId: entry.id, presentIds: entry.presentIds,
        absentIds: entry.absentIds, note: str(body.attendanceNote, 500) };
      if (existing) Object.assign(existing, record);
      else P.schedule.attendance.push(record);
      let loot = null;
      if (int(body.lootGold, 0, 0, 100000000) > 0) {
        loot = splitLoot(camp, user, ctx, { gold: body.lootGold,
          recipients: body.recipients, characterIds: body.characterIds,
          system: body.system, fromFund: !!body.lootFromFund });
        if (loot.error) return loot;
      }
      logActivity(camp, user, 'session',
        entry.title + ' encerrada' + (entry.xp ? ' · ' + entry.xp + ' XP' : ''), true);
      return { ok: true, item: clone(entry), loot };
    }
    case 'clock.tick': {
      const denied = needMgr(); if (denied) return denied;
      const clock = P.clocks.find(c => String(c.id) === String(body.id));
      if (!clock) return err('Relógio não encontrado.', 404);
      clock.filled = body.filled !== undefined
        ? int(body.filled, 0, 0, clock.segments)
        : int(clock.filled + int(body.delta, 1, -24, 24), 0, 0, clock.segments);
      clock.updatedAt = nowIso();
      if (clock.published) {
        logActivity(camp, user, 'clock',
          clock.title + ': ' + clock.filled + '/' + clock.segments, true);
      }
      return { ok: true, item: clone(clock) };
    }
    case 'quest.status': {
      const denied = needMgr(); if (denied) return denied;
      if (!QUEST_STATUS.includes(body.status)) return err('Status de missão inválido.');
      return crud(camp, user, 'quest', 'update', { id: body.id, status: body.status });
    }
    case 'faction.reputation': {
      const denied = needMgr(); if (denied) return denied;
      const faction = P.factions.find(f => String(f.id) === String(body.id));
      if (!faction) return err('Facção não encontrada.', 404);
      faction.reputation = body.reputation !== undefined
        ? int(body.reputation, 0, -10, 10)
        : int(faction.reputation + int(body.delta, 0, -20, 20), 0, -10, 10);
      faction.updatedAt = nowIso();
      return { ok: true, item: clone(faction) };
    }
    case 'clue.add': case 'clue.toggle': case 'clue.delete': {
      const denied = needMgr(); if (denied) return denied;
      const secret = P.secrets.find(s => String(s.id) === String(body.secretId || body.id));
      if (!secret) return err('Segredo não encontrado.', 404);
      if (act === 'clue.add') {
        if (secret.clues.length >= LIMITS.clues) return err('Limite de pistas neste segredo.');
        const text = str(body.text, 1000).trim();
        if (!text) return err('Escreva a pista.');
        secret.clues.push({ id: newId('cl'), text, revealed: !!body.revealed });
      } else {
        const clue = secret.clues.find(c => String(c.id) === String(body.clueId));
        if (!clue) return err('Pista não encontrada.', 404);
        if (act === 'clue.toggle') {
          clue.revealed = body.revealed !== undefined ? !!body.revealed : !clue.revealed;
        } else secret.clues = secret.clues.filter(c => c.id !== clue.id);
      }
      secret.updatedAt = nowIso();
      if (act === 'clue.toggle' && secret.published &&
          secret.clues.some(c => c.revealed)) {
        logActivity(camp, user, 'clue', 'Nova pista revelada em "' + secret.title + '"', true);
      }
      return { ok: true, item: clone(secret) };
    }
    // ----- grupo -----
    case 'party.item.create': case 'party.item.update': case 'party.item.delete': {
      const denied = needMgr(); if (denied) return denied;
      if (act === 'party.item.create') {
        if (P.party.items.length >= LIMITS.partyItems) return err('Inventário do grupo cheio.');
        const item = cleanPartyItem(body);
        if (!item || item.qty < 1) return err('Item inválido.');
        P.party.items.push(item);
        logParty(camp, user, item.qty + '× ' + item.name + ' entrou no inventário do grupo');
        return { ok: true, item: clone(item), party: clone(P.party) };
      }
      const item = P.party.items.find(it => String(it.id) === String(body.id));
      if (!item) return err('Item não encontrado.', 404);
      if (act === 'party.item.delete') {
        P.party.items = P.party.items.filter(it => it.id !== item.id);
        logParty(camp, user, item.name + ' saiu do inventário do grupo');
        return { ok: true, deleted: item.id, party: clone(P.party) };
      }
      const clean = cleanPartyItem(Object.assign({}, item, body, { id: item.id }));
      if (!clean) return err('Item inválido.');
      if (clean.qty < 1) P.party.items = P.party.items.filter(it => it.id !== item.id);
      else Object.assign(item, clean);
      return { ok: true, item: clone(clean), party: clone(P.party) };
    }
    case 'party.fund': {
      const denied = needMgr(); if (denied) return denied;
      if (body.delta !== undefined) {
        P.party.fundGold = int(P.party.fundGold + int(body.delta, 0, -100000000, 100000000),
          0, 0, 100000000);
        logParty(camp, user, 'Fundo do grupo ajustado pra ' + P.party.fundGold + ' po');
      }
      if (body.fundNote !== undefined) P.party.fundNote = str(body.fundNote, 500);
      return { ok: true, party: clone(P.party) };
    }
    case 'party.deposit': case 'party.withdraw': {
      const denied = needPlayer(); if (denied) return denied;
      const found = findCharacter(camp, ctx, body.system || 'dnd', body.characterId);
      if (!found) return err('Ficha não encontrada.', 404);
      const gold = int(body.gold, 0, 1, 100000000);
      if (!gold) return err('Informe o valor em po.');
      if (act === 'party.deposit') {
        if (!mgr && found.character.ownerId !== user.id) {
          return err('Você só deposita ouro da sua ficha.', 403);
        }
        if (charGold(found) < gold) return err('A ficha não tem esse ouro todo.');
        setCharGold(found, charGold(found) - gold);
        P.party.fundGold = int(P.party.fundGold + gold, 0, 0, 100000000);
        logParty(camp, user, str(found.data.name, 80) + ' depositou ' + gold + ' po no fundo');
      } else {
        const deniedMgr = needMgr(); if (deniedMgr) return deniedMgr;
        if (P.party.fundGold < gold) return err('O fundo não tem esse ouro todo.');
        P.party.fundGold -= gold;
        setCharGold(found, charGold(found) + gold);
        logParty(camp, user, str(found.data.name, 80) + ' recebeu ' + gold + ' po do fundo');
      }
      return { ok: true, fundGold: P.party.fundGold,
        character: { id: found.character.id, name: str(found.data.name, 80),
          gold: charGold(found) } };
    }
    case 'party.splitLoot': {
      const denied = needMgr(); if (denied) return denied;
      return splitLoot(camp, user, ctx, body);
    }
    case 'party.transfer': {
      const denied = needPlayer(); if (denied) return denied;
      return transferItem(camp, user, ctx, role, body);
    }
    // ----- agenda e presença -----
    case 'schedule.update': {
      const denied = needMgr(); if (denied) return denied;
      const merged = Object.assign({}, P.schedule.recurrence,
        isObj(body.recurrence) ? body.recurrence : body);
      const temp = { plus: { schedule: { recurrence: merged,
        rsvps: P.schedule.rsvps, attendance: P.schedule.attendance } } };
      P.schedule.recurrence = ensure(temp).schedule.recurrence;
      return { ok: true, recurrence: clone(P.schedule.recurrence),
        nextSession: nextSession(camp, ctx, user) };
    }
    case 'schedule.rsvp': {
      const denied = needPlayer(); if (denied) return denied;
      if (!['yes', 'no', 'maybe'].includes(body.status)) {
        return err('Presença inválida (yes/no/maybe).');
      }
      let dateKey = str(body.dateKey, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        const next = nextSession(camp, ctx, user);
        if (!next) return err('Nenhuma sessão marcada pra confirmar presença.');
        dateKey = next.dateKey;
      }
      P.schedule.rsvps[dateKey] = P.schedule.rsvps[dateKey] || {};
      P.schedule.rsvps[dateKey][String(user.id)] =
        { status: body.status, name: str(user.username, 60), at: nowIso() };
      return { ok: true, dateKey, status: body.status,
        nextSession: nextSession(camp, ctx, user) };
    }
    case 'schedule.attendance': {
      const denied = needMgr(); if (denied) return denied;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))
        ? body.date : nowIso().slice(0, 10);
      const record = { id: newId('at'), date,
        sessionId: str(body.sessionId, 60),
        presentIds: idList(body.presentIds, 200),
        absentIds: idList(body.absentIds, 200),
        note: str(body.note, 500) };
      P.schedule.attendance.push(record);
      P.schedule.attendance = P.schedule.attendance.slice(-LIMITS.attendance);
      return { ok: true, record, attendance: attendanceStats(camp, ctx) };
    }
    case 'schedule.attendance.delete': {
      const denied = needMgr(); if (denied) return denied;
      P.schedule.attendance = P.schedule.attendance
        .filter(a => String(a.id) !== String(body.id));
      return { ok: true, attendance: attendanceStats(camp, ctx) };
    }
    // ----- cenas -----
    case 'scene.folder.create': {
      const denied = needMgr(); if (denied) return denied;
      const name = str(body.name, 80).trim();
      if (!name) return err('Dê um nome à pasta.');
      if (P.sceneMeta.folders.length >= LIMITS.folders) return err('Limite de pastas de cena.');
      const folder = { id: newId('fo'), name };
      P.sceneMeta.folders.push(folder);
      return { ok: true, folder, scenes: scenesView(camp, role) };
    }
    case 'scene.folder.delete': {
      const denied = needMgr(); if (denied) return denied;
      P.sceneMeta.folders = P.sceneMeta.folders
        .filter(f => String(f.id) !== String(body.id));
      for (const meta of Object.values(P.sceneMeta.byChannel)) {
        if (meta.folderId === body.id) meta.folderId = '';
      }
      return { ok: true, scenes: scenesView(camp, role) };
    }
    case 'scene.meta': {
      const denied = needMgr(); if (denied) return denied;
      const channelId = str(body.channelId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
      if (!channelId) return err('Informe a cena (channelId).');
      const meta = P.sceneMeta.byChannel[channelId] ||
        { folderId: '', tags: [], landing: false, order: 0 };
      if (body.folderId !== undefined) {
        meta.folderId = P.sceneMeta.folders.some(f => f.id === body.folderId)
          ? body.folderId : '';
      }
      if (body.tags !== undefined) meta.tags = tagList(body.tags);
      if (body.order !== undefined) meta.order = int(body.order, 0, 0, 100000);
      P.sceneMeta.byChannel[channelId] = meta;
      return { ok: true, scenes: scenesView(camp, role) };
    }
    case 'scene.landing': {
      const denied = needMgr(); if (denied) return denied;
      const channelId = str(body.channelId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
      const channels = Array.isArray(camp.mapChannels) ? camp.mapChannels : [];
      if (channelId && channels.length &&
          !channels.some(ch => isObj(ch) && ch.id === channelId)) {
        return err('Cena não encontrada.', 404);
      }
      P.sceneMeta.landingChannelId = channelId;
      for (const [cid, meta] of Object.entries(P.sceneMeta.byChannel)) {
        meta.landing = cid === channelId;
      }
      if (channelId) {
        P.sceneMeta.byChannel[channelId] = Object.assign(
          { folderId: '', tags: [], order: 0 },
          P.sceneMeta.byChannel[channelId], { landing: true });
      }
      return { ok: true, landingChannelId: channelId, scenes: scenesView(camp, role) };
    }
    case 'scene.duplicate': {
      const denied = needMgr(); if (denied) return denied;
      return duplicateScene(camp, user, body);
    }
    case 'preset.apply': {
      const denied = needMgr(); if (denied) return denied;
      return applyPreset(camp, user, body);
    }
    // ----- papéis e prévia -----
    case 'roles.set': {
      const denied = needOwner(); if (denied) return denied;
      const targetId = int(body.userId, 0, 0, 1e9);
      if (!targetId) return err('Informe o usuário.');
      if (targetId === camp.ownerId) return err('O dono da campanha não muda de papel.');
      if (Array.isArray(ctx.users) && ctx.users.length &&
          !ctx.users.some(u => u && u.id === targetId)) {
        return err('Usuário não encontrado.', 404);
      }
      const wanted = str(body.role, 20);
      P.roles.coGmIds = P.roles.coGmIds.filter(id => id !== targetId);
      P.roles.spectatorIds = P.roles.spectatorIds.filter(id => id !== targetId);
      if (wanted === 'co-gm') P.roles.coGmIds.push(targetId);
      else if (wanted === 'spectator') {
        P.roles.spectatorIds.push(targetId);
        if (Array.isArray(camp.memberIds)) {
          camp.memberIds = camp.memberIds.filter(id => id !== targetId);
        }
      } else if (wanted === 'player') {
        if (!Array.isArray(camp.memberIds)) camp.memberIds = [];
        if (!camp.memberIds.includes(targetId)) camp.memberIds.push(targetId);
      } else if (wanted !== 'none') return err('Papel inválido (co-gm/spectator/player/none).');
      logActivity(camp, user, 'role',
        (userName(ctx, targetId) || 'Usuário') + ' agora é ' + wanted, false);
      return { ok: true, roles: clone(P.roles), members: membersView(camp, ctx, role, user) };
    }
    case 'viewAs': {
      const denied = needMgr(); if (denied) return denied;
      const asRole = body.asRole === 'spectator' ? 'spectator' : 'player';
      let previewUser = { id: -1, username: '(prévia)', isAdmin: false };
      if (body.asUserId) {
        const target = (ctx.users || []).find(u => u && u.id === int(body.asUserId, 0, 0, 1e9));
        if (!target) return err('Usuário da prévia não encontrado.', 404);
        if (isManager(camp, target)) {
          return err('Esse usuário é gestão; escolha um jogador pra prévia.');
        }
        previewUser = { id: target.id, username: target.username, isAdmin: false };
      }
      return { ok: true, asRole, preview: viewAs(camp, previewUser, ctx, asRole) };
    }
    case 'search': {
      return Object.assign({ ok: true }, searchAs(camp, user, body.q || body.query, ctx, role));
    }
    case 'mentions': return { ok: true, mentions: mentionGraph(camp, ctx, role, user) };
    case 'unified': return { ok: true, unified: unifiedCharacters(camp, ctx, role, user) };
    case 'asset.search': {
      const q = normText(str(body.q, 80).trim());
      const tag = str(body.tag, 40).trim().toLowerCase();
      const kind = ASSET_KINDS.includes(body.kind) ? body.kind : '';
      const assets = visibleList(P.assets, role, user).filter(a =>
        (!kind || a.kind === kind) && (!tag || a.tags.includes(tag)) &&
        (!q || normText(a.name + ' ' + a.note + ' ' + a.tags.join(' ')).includes(q)));
      return { ok: true, assets };
    }
    // ----- snapshot / backup -----
    case 'snapshot.create': {
      const denied = needMgr(); if (denied) return denied;
      return createSnapshot(camp, user, body);
    }
    case 'snapshot.restore': {
      const denied = needOwner(); if (denied) return denied;
      return restoreSnapshot(camp, user, body);
    }
    case 'snapshot.delete': {
      const denied = needMgr(); if (denied) return denied;
      P.snapshots = P.snapshots.filter(s => String(s.id) !== String(body.id));
      return { ok: true, snapshots: P.snapshots.map(s => ({ id: s.id, label: s.label, at: s.at })) };
    }
    case 'export': {
      const denied = needMgr(); if (denied) return denied;
      return { ok: true, data: exportData(camp, user, ctx) };
    }
    case 'import': {
      const denied = needOwner(); if (denied) return denied;
      return importData(camp, user, body.data, ctx);
    }
    // ----- modelo, regras da casa, sessão zero -----
    case 'template.apply': {
      const denied = needMgr(); if (denied) return denied;
      const tpl = TEMPLATES[body.kind];
      if (!tpl && body.kind !== 'custom') return err('Modelo inválido (oneshot/long/horror/custom).');
      P.template.kind = body.kind;
      if (tpl) {
        const custom = P.template.houseRules
          .filter(r => !tpl.houseRules.some(t => t.key === r.key));
        P.template.houseRules = tpl.houseRules.map(r => {
          const existing = P.template.houseRules.find(x => x.key === r.key);
          return { id: existing ? existing.id : newId('hr'), key: r.key,
            label: r.label, on: existing ? existing.on : r.on,
            note: existing ? existing.note : '' };
        }).concat(custom).slice(0, LIMITS.houseRules);
        if (!P.template.sessionZero.text || body.overwrite) {
          P.template.sessionZero.text = tpl.sessionZero;
        }
        if (body.seed && tpl.seedClock &&
            !P.clocks.some(c => normText(c.title) === normText(tpl.seedClock.title))) {
          P.clocks.push(cleanClock({ title: tpl.seedClock.title,
            segments: tpl.seedClock.segments, filled: 0, published: true }));
        }
      }
      return { ok: true, template: viewAs(camp, user, ctx, null).template };
    }
    case 'houseRule.create': case 'houseRule.update': case 'houseRule.delete':
    case 'houseRule.toggle': {
      const denied = needMgr(); if (denied) return denied;
      const rules = P.template.houseRules;
      if (act === 'houseRule.create') {
        if (rules.length >= LIMITS.houseRules) return err('Limite de regras da casa.');
        const rule = cleanHouseRule(body);
        if (!rule) return err('Regra inválida.');
        rules.push(rule);
        return { ok: true, houseRules: clone(rules) };
      }
      const rule = rules.find(r => String(r.id) === String(body.id));
      if (!rule) return err('Regra não encontrada.', 404);
      if (act === 'houseRule.delete') {
        P.template.houseRules = rules.filter(r => r.id !== rule.id);
      } else if (act === 'houseRule.toggle') {
        rule.on = body.on !== undefined ? !!body.on : !rule.on;
      } else {
        const clean = cleanHouseRule(Object.assign({}, rule, body, { id: rule.id }));
        if (!clean) return err('Regra inválida.');
        Object.assign(rule, clean);
      }
      return { ok: true, houseRules: clone(P.template.houseRules) };
    }
    case 'sessionZero.update': {
      const denied = needMgr(); if (denied) return denied;
      const sz = P.template.sessionZero;
      for (const k of ['lines', 'veils', 'text', 'gmNotes']) {
        if (body[k] !== undefined) sz[k] = str(body[k], 8000);
      }
      if (body.pauseSignal !== undefined) sz.pauseSignal = str(body.pauseSignal, 300);
      if (body.published !== undefined) sz.published = !!body.published;
      return { ok: true, sessionZero: clone(sz) };
    }
    case 'calendar.update': {
      const denied = needMgr(); if (denied) return denied;
      const merged = { calendar: {
        name: body.name !== undefined ? body.name : P.calendar.name,
        current: Object.assign({}, P.calendar.current,
          isObj(body.current) ? body.current : {}),
        months: Array.isArray(body.months) ? body.months : P.calendar.months,
        events: P.calendar.events } };
      P.calendar = ensure({ plus: merged }).calendar;
      return { ok: true, calendar: { name: P.calendar.name,
        current: clone(P.calendar.current), months: clone(P.calendar.months) } };
    }
    // ----- convites -----
    case 'invite.create': {
      const denied = needOwner(); if (denied) return denied;
      if (P.invites.filter(i => !i.revoked).length >= LIMITS.invites) {
        return err('Limite de convites ativos.');
      }
      const token = crypto.randomBytes(32).toString('base64url');
      const days = int(body.expiresInDays, 0, 0, 3650);
      const invite = { id: newId('inv'), tokenHash: tokenHash(token),
        label: str(body.label, 80).trim(),
        role: body.role === 'player' ? 'player' : 'spectator',
        createdAt: nowIso(),
        expiresAt: days ? new Date(Date.now() + days * 86400000).toISOString() : null,
        revoked: false, uses: 0,
        maxUses: int(body.maxUses, 0, 0, 100000) };
      P.invites.push(invite);
      // Caminho sugerido pra integração; qrText é o texto que vira QR no cliente.
      const path = '/campanha/' + camp.id + '?convite=' + token;
      const base = httpsUrl(body.baseUrl);
      const url = base ? base.replace(/\/$/, '') + path : '';
      return { ok: true, token, path, url, qrText: url || token,
        invite: { id: invite.id, label: invite.label, role: invite.role,
          expiresAt: invite.expiresAt, maxUses: invite.maxUses } };
    }
    case 'invite.revoke': {
      const denied = needOwner(); if (denied) return denied;
      const invite = P.invites.find(i => String(i.id) === String(body.id));
      if (!invite) return err('Convite não encontrado.', 404);
      invite.revoked = true;
      return { ok: true, revoked: invite.id };
    }
    // ----- push -----
    case 'push.vapid': {
      const keys = vapidKeys(ctx, true);
      if (!keys) {
        return err('Push indisponível: servidor sem chaves VAPID nem ctx.state.', 501);
      }
      return { ok: true, vapidPublicKey: keys.publicKey };
    }
    case 'push.subscribe': {
      const sub = cleanPushSub(Object.assign({}, body.subscription || body,
        { userId: user.id, createdAt: nowIso() }));
      if (!sub) return err('Subscription de push inválida.');
      P.push.subscriptions = P.push.subscriptions
        .filter(s => s.endpoint !== sub.endpoint);
      if (P.push.subscriptions.length >= LIMITS.pushSubs) {
        return err('Limite de aparelhos inscritos nesta campanha.');
      }
      P.push.subscriptions.push(sub);
      return { ok: true, subscribed: true };
    }
    case 'push.unsubscribe': {
      const endpoint = str(body.endpoint, 600);
      P.push.subscriptions = P.push.subscriptions.filter(s =>
        !(s.userId === user.id && (!endpoint || s.endpoint === endpoint)));
      return { ok: true, subscribed: false };
    }
    case 'push.notify': {
      // Não finge envio: devolve o payload pra integração chamar sendPush
      // (assíncrono) e persistir depois — subscription morta é removida lá.
      const denied = needMgr(); if (denied) return denied;
      return { ok: true, sendWith: 'sendPush(camp, ctx, payload, opts)',
        payload: { title: str(body.title, 120) || str(camp.name, 80) || 'CODEX',
          body: str(body.body, 500), url: str(body.url, 300),
          tag: str(body.tag, 60) },
        userIds: Array.isArray(body.userIds) ? idList(body.userIds, 200) : null,
        subscriptions: P.push.subscriptions.length };
    }
    default:
      return err('Ação desconhecida: ' + (act || '(vazia)'));
  }
}

module.exports = { ensure, view, action, roleOf, isManager, guestView,
  search, exportData, importData, sendPush, LIMITS, TEMPLATES,
  _internals: { buildPushBody, vapidJwt, vapidKeys, nextOccurrence, draftRecap } };
