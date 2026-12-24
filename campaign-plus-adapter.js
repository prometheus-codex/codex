// CODEX — adaptador entre o painel (public/campaign-plus.js) e o
// núcleo (campaign-plus-server.js): traduz nomes de ação/campo do
// cliente pras ações do núcleo e completa a view com aliases que o
// painel lê. Nenhuma regra de permissão mora aqui — o núcleo decide.
'use strict';
const plus = require('./campaign-plus-server');

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const arr = v => Array.isArray(v) ? v : [];

function ctxOf(state) {
  return { users: state.users, characters: state.characters,
    t20Characters: state.tormentaSheets, ordemCharacters: state.ordemSheets,
    rolls: state.rolls, state };
}

// View do núcleo + aliases do painel.
function view(camp, user, state) {
  const v = plus.view(camp, user, ctxOf(state));
  if (v.error) return v;
  v.sessions = v.journal;
  v.recurring = v.schedule.recurrence;
  v.presets = v.scenePresets;
  v.sceneMeta = v.scenes;
  v.timeline = v.calendar.events;
  v.graph = v.mentions;
  v.houseRules = v.template.houseRules;
  v.sessionZero = v.template.sessionZero;
  v.isCoGm = v.role === 'co-gm';
  v.isSpectator = v.role === 'spectator';
  v.party.coins = v.party.fundGold;
  v.invite = { invites: v.invites, link: v.isManager ? (camp.plus.inviteLink || '') : '' };
  return v;
}

const COLLECTION = { sessions: 'journal', journal: 'journal', quests: 'quest',
  clocks: 'clock', factions: 'faction', secrets: 'secret', assets: 'asset',
  timeline: 'event', events: 'event', presets: 'preset' };
const LIST_KEY = { journal: 'journal', quest: 'quests', clock: 'clocks',
  faction: 'factions', secret: 'secrets', asset: 'assets', preset: 'scenePresets' };

function normalizeItem(kind, item) {
  const it = Object.assign({}, isObj(item) ? item : {});
  if (!it.title && it.name) it.title = it.name;
  if (kind === 'faction' && !it.name && it.title) it.name = it.title;
  if (kind === 'clock') {
    if (it.filled == null) it.filled = it.current != null ? it.current : it.progress;
    if (it.segments == null) it.segments = it.total != null ? it.total : it.max;
  }
  if (kind === 'journal') {
    if (it.recapPublished == null && it.published != null) it.recapPublished = !!it.published;
    if (!it.lootNote && it.loot) it.lootNote = String(it.loot);
    if (!it.date && it.startsAt) it.date = String(it.startsAt).slice(0, 10);
  }
  if (kind === 'secret' && Array.isArray(it.clues)) {
    it.clues = it.clues.map(c => isObj(c) ? c : { text: String(c), revealed: false });
  }
  if (kind === 'preset') {
    if (!it.channelId && it.channel) it.channelId = String(it.channel);
    if (!it.musicTitle && it.music) it.musicTitle = String(it.music);
    if (!it.encounterName && it.encounter) it.encounterName = String(it.encounter);
  }
  return it;
}

function memberCharacter(camp, state, userId) {
  const id = Number(userId);
  return state.characters.find(c => c.ownerId === id &&
    (c.campaignIds || []).includes(camp.id)) ||
    state.characters.find(c => c.ownerId === id) || null;
}

// Traduz e executa. Retorna o resultado do núcleo (ou {error,code}).
function action(camp, user, body, state) {
  const ctx = ctxOf(state);
  const act = String(body.action || '');
  const call = b => plus.action(camp, user, b, ctx);
  const P = plus.ensure(camp);

  if (act === 'upsert' || act === 'delete') {
    const kind = COLLECTION[body.collection];
    if (!kind) return { error: 'Coleção desconhecida.', code: 400 };
    if (act === 'delete') return call({ action: kind + '.delete', id: body.id });
    const item = normalizeItem(kind, body.item);
    const list = kind === 'event' ? P.calendar.events : P[LIST_KEY[kind]];
    const exists = item.id && list.some(x => String(x.id) === String(item.id));
    return call(Object.assign({}, item, { action: kind + (exists ? '.update' : '.create') }));
  }
  switch (act) {
    case 'recurringSet':
      return call({ action: 'schedule.update', recurrence: body.recurring || {} });
    case 'sessionDraft':
      return call({ action: 'journal.draftRecap', id: body.id });
    case 'partyAdd':
      return call(Object.assign({}, isObj(body.item) ? body.item : {},
        { action: 'party.item.create', name: body.name || (body.item || {}).name,
          qty: body.qty || (body.item || {}).qty || 1 }));
    case 'partyRemove':
      return call({ action: 'party.item.delete', id: body.id || body.itemId });
    case 'partyCoins': {
      if (body.delta && isObj(body.delta)) {
        const d = Number(body.delta.gold != null ? body.delta.gold
          : Object.values(body.delta)[0]) || 0;
        return call({ action: 'party.fund', delta: d });
      }
      const coins = body.coins;
      const target = isObj(coins) ? Number(coins.gold != null ? coins.gold
        : Object.values(coins)[0]) || 0 : Number(coins) || 0;
      return call({ action: 'party.fund', delta: target - P.party.fundGold });
    }
    case 'splitLoot': {
      const recipients = arr(body.recipients && body.recipients.length
        ? body.recipients : body.memberIds).map(r => {
        const uid = isObj(r) ? (r.userId != null ? r.userId : r.id) : r;
        const ch = memberCharacter(camp, state, uid);
        return ch ? { system: 'dnd', characterId: ch.id } : null;
      }).filter(Boolean);
      if (!recipients.length) return { error: 'Quem recebe precisa ter personagem ligado à campanha.', code: 400 };
      return call({ action: 'party.splitLoot',
        gold: Number(body.amount != null ? body.amount : body.gold) || 0,
        recipients, fromFund: !!body.fromFund });
    }
    case 'transferItem': {
      const ch = memberCharacter(camp, state, body.toMemberId != null ? body.toMemberId : body.to);
      if (!ch) return { error: 'Quem recebe precisa ter personagem ligado à campanha.', code: 400 };
      return call({ action: 'party.transfer', itemId: body.itemId || body.id,
        from: { type: 'party' },
        to: { type: 'character', system: 'dnd', characterId: ch.id } });
    }
    case 'presetSave': {
      const item = normalizeItem('preset', body.preset || body.item);
      const exists = item.id && P.scenePresets.some(x => String(x.id) === String(item.id));
      return call(Object.assign({}, item, { action: 'preset.' + (exists ? 'update' : 'create') }));
    }
    case 'presetApply':
      call({ action: 'snapshot.create', label: 'Automático pré-sessão', auto: true });
      return call({ action: 'preset.apply', id: body.id || body.presetId });
    case 'presetDelete':
      return call({ action: 'preset.delete', id: body.id || body.presetId });
    case 'sceneMeta': {
      // Pastas por nome (uma por linha) + cena de pouso.
      let last = { ok: true };
      for (const name of arr(body.folders)) {
        const n = String(isObj(name) ? name.name : name).trim();
        if (n && !P.sceneMeta.folders.some(f => f.name === n)) {
          last = call({ action: 'scene.folder.create', name: n });
          if (last.error) return last;
        }
      }
      const landing = body.landingSceneId || body.landingChannelId;
      if (landing !== undefined) {
        last = call({ action: 'scene.landing', channelId: landing || '' });
      }
      return last;
    }
    case 'snapshotCreate':
      return call({ action: 'snapshot.create', label: body.label || body.name });
    case 'snapshotRestore':
      return call({ action: 'snapshot.restore', id: body.id || body.snapshotId });
    case 'templateApply':
      return call({ action: 'template.apply', kind: body.template || body.id, seed: true });
    case 'houseRulesSet': {
      if (!plus.isManager(camp, user)) return { error: 'Só a gestão da campanha faz isso.', code: 403 };
      const rules = isObj(body.houseRules) ? body.houseRules : {};
      const current = P.template.houseRules;
      P.template.houseRules = Object.entries(rules).map(([key, val]) => {
        const old = current.find(r => r.key === key) || {};
        return { id: old.id, key, label: old.label || key,
          on: typeof val === 'boolean' ? val : !!old.on,
          note: typeof val === 'string' ? val : (old.note || '') };
      });
      plus.ensure(camp);
      return { ok: true, houseRules: P.template.houseRules };
    }
    case 'sessionZeroSet': {
      const sz = isObj(body.sessionZero) ? body.sessionZero : {};
      return call({ action: 'sessionZero.update',
        lines: arr(sz.lines).join('\n'), veils: arr(sz.veils).join('\n'),
        pauseSignal: sz.pauseSignal || '', text: sz.text || sz.notes || '',
        published: true });
    }
    case 'setRole': {
      const roleMap = { 'co-gm': 'co-gm', cogm: 'co-gm', 'co-mestre': 'co-gm',
        spectator: 'spectator', espectador: 'spectator',
        player: 'player', jogador: 'player', none: 'none' };
      return call({ action: 'roles.set',
        userId: Number(body.memberId), role: roleMap[String(body.role)] || 'player' });
    }
    case 'inviteRotate': {
      // Revoga os antigos e cria um novo de espectador; devolve o link.
      for (const inv of P.invites.filter(i => !i.revoked)) {
        call({ action: 'invite.revoke', id: inv.id });
      }
      const r = call({ action: 'invite.create', role: 'spectator', label: 'Link da mesa' });
      if (r.ok && r.token) P.inviteLink = '/?campanha=' + camp.id + '&convite=' + r.token; // só gestão vê na view
      return r;
    }
    case 'pushSubscribe':
      return call({ action: 'push.subscribe', subscription: body.subscription });
    case 'pushUnsubscribe':
      return call({ action: 'push.unsubscribe', endpoint: body.endpoint });
    case 'calendarSet': {
      const cal = isObj(body.calendar) ? body.calendar : {};
      return call({ action: 'calendar.update',
        name: cal.name || cal.label || P.calendar.name,
        current: { year: cal.year != null ? cal.year : P.calendar.current.year,
          month: cal.month != null ? cal.month : P.calendar.current.month,
          day: cal.day != null ? cal.day : P.calendar.current.day,
          season: cal.season || P.calendar.current.season,
          dateText: cal.dateLabel || cal.label || P.calendar.current.dateText },
        months: arr(cal.months).length ? cal.months.map(m => isObj(m) ? m : { name: String(m), days: 30 }) : P.calendar.months });
    }
    case 'calendarAdvance': {
      if (!plus.isManager(camp, user)) return { error: 'Só a gestão da campanha faz isso.', code: 403 };
      const days = Number(body.days) || 0;
      const months = P.calendar.months.length ? P.calendar.months : ['Mês'];
      let { year, month, day } = P.calendar.current;
      day += days;
      while (day > 30) { day -= 30; month++; if (month > months.length) { month = 1; year++; } }
      while (day < 1) { day += 30; month--; if (month < 1) { month = months.length; year--; } }
      return call({ action: 'calendar.update',
        current: Object.assign({}, P.calendar.current, { year, month, day }) });
    }
    case 'search':
      return call({ action: 'search', q: body.q || body.query || '' });
    default:
      // Ação nativa do núcleo (journal.close, scene.duplicate, viewAs…)
      return call(body);
  }
}

module.exports = { view, action, ctxOf, plus };
