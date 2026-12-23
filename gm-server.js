// CODEX — Escudo do mestre: segredos, iniciativa e encontro por campanha.
// Segurança: tudo aqui só sai do servidor para o dono/admin da campanha
// (mapServer.isOwner). Jogador comum recebe, no máximo, o que o mestre
// revelou explicitamente — e mesmo o revelado vai filtrado (sem PV/CA
// exatos nem notas secretas de NPC). Rolagens secretas moram dentro da
// campanha (campaign.gmSecretRolls), nunca em state.rolls, então não
// entram no feed nem no histórico sempre visível dos jogadores.
'use strict';
const mapServer = require('./map-server');

const LIMITS = { notes: 200, npcs: 200, secretRolls: 200, initiative: 100 };
const CONDITIONS = ['Agarrado', 'Amedrontado', 'Atordoado', 'Caído', 'Cego', 'Contido',
  'Enfeitiçado', 'Envenenado', 'Exausto', 'Incapacitado', 'Inconsciente', 'Invisível',
  'Paralisado', 'Petrificado', 'Surdo'];
const CONC_BREAKERS = ['Incapacitado', 'Inconsciente', 'Paralisado', 'Atordoado', 'Petrificado'];

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const newId = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mod = s => Math.floor((s - 10) / 2);

// Garante os campos do mestre sem tocar em dados existentes.
function ensureGm(campaign) {
  if (!Array.isArray(campaign.gmNotes)) campaign.gmNotes = [];
  if (!Array.isArray(campaign.gmNpcs)) campaign.gmNpcs = [];
  // Pasta de fichas completas de NPC: moram na campanha, fora da conta
  // do mestre — por isso não contam no limite de 5 personagens.
  if (!Array.isArray(campaign.gmNpcSheets)) campaign.gmNpcSheets = [];
  if (!Array.isArray(campaign.gmSecretRolls)) campaign.gmSecretRolls = [];
  if (!campaign.gmMonsterImages || typeof campaign.gmMonsterImages !== 'object' ||
      Array.isArray(campaign.gmMonsterImages)) campaign.gmMonsterImages = {};
  for (const [monsterEn, imageId] of Object.entries(campaign.gmMonsterImages)) {
    if (!/^img_[a-zA-Z0-9_-]{6,64}$/.test(String(imageId || ''))) {
      delete campaign.gmMonsterImages[monsterEn];
    }
  }
  if (!campaign.gmInitiative || typeof campaign.gmInitiative !== 'object') {
    campaign.gmInitiative = { entries: [], turnIndex: 0, round: 1 };
  }
  if (!Array.isArray(campaign.gmInitiative.entries)) campaign.gmInitiative.entries = [];
  campaign.gmInitiative.turnIndex = num(campaign.gmInitiative.turnIndex, 0, 0, 10000);
  campaign.gmInitiative.round = num(campaign.gmInitiative.round, 1, 1, 10000);
  if (!campaign.gmInitiative.posted || typeof campaign.gmInitiative.posted !== 'object') {
    campaign.gmInitiative.posted = null;
  }
  if (!campaign.gmInitiative.encounter || typeof campaign.gmInitiative.encounter !== 'object') {
    campaign.gmInitiative.encounter = null;
  }
  return campaign;
}
function isGm(campaign, user) { return mapServer.isOwner(campaign, user); }

// ---------- Visões ----------
function partySummary(campaign, characters, users) {
  return (characters || [])
    .filter(ch => (ch.campaignIds || []).includes(campaign.id))
    .map(ch => {
      const owner = (users || []).find(u => u.id === ch.ownerId);
      return {
        id: ch.id, name: ch.name, ownerId: ch.ownerId,
        ownerName: owner ? owner.username : '',
        className: ch.className, subclass: ch.subclass || '',
        species: ch.species || '', level: ch.level,
        hpCurrent: ch.hpCurrent, hpMax: ch.hpMax, hpTemp: ch.hpTemp || 0,
        armorClass: ch.armorClass, conditions: ch.conditions || [],
        concentration: ch.concentration || '',
        initiativeBonus: typeof ch.initiative === 'number' ? ch.initiative : mod((ch.abilities || {}).dex || 10),
        portraitId: ch.portraitId || ''
      };
    });
}
// Visão completa: SÓ para o mestre. Quem chama confere isGm antes.
function gmView(campaign, characters, users) {
  ensureGm(campaign);
  // Sem ownerId na vista do mestre: ele acompanha nome/PV/estado, e a
  // ficha do ADM entra no grupo como qualquer outra, sem marca especial.
  const ini = campaign.gmInitiative;
  const initiative = Object.assign({}, ini, {
    encounter: ini.encounter ? Object.assign({}, ini.encounter, {
      requests: (ini.encounter.requests || []).map(r => ({
        characterId: r.characterId, characterName: r.characterName,
        ownerName: r.ownerName, bonus: r.bonus, status: r.status,
        die: r.die, total: r.total, at: r.at }))
    }) : null
  });
  return {
    campaignId: campaign.id, campaignName: campaign.name,
    notes: campaign.gmNotes, npcs: campaign.gmNpcs,
    npcSheets: campaign.gmNpcSheets,
    monsterImages: Object.assign({}, campaign.gmMonsterImages),
    secretRolls: campaign.gmSecretRolls.slice().reverse(),
    initiative,
    party: partySummary(campaign, characters, users)
      .map(p => { const q = Object.assign({}, p); delete q.ownerId; return q; }),
    passwordSet: !!campaign.gmPasswordHash,
    conditions: CONDITIONS
  };
}
// O que os jogadores podem ver: só itens revelados, e filtrados.
// NPC revelado mostra nome, descrição pública e estado geral —
// nunca PV/CA exatos, bônus nem as notas secretas.
function revealedView(campaign) {
  ensureGm(campaign);
  const notes = campaign.gmNotes.filter(n => n.revealed)
    .map(n => ({ id: n.id, title: n.title, text: n.text, revealedAt: n.revealedAt || null }));
  const npcs = campaign.gmNpcs.filter(n => n.revealed).map(n => ({
    id: n.id, name: n.name, description: n.publicNotes || '',
    status: n.hpCurrent <= 0 ? 'caído' : n.hpCurrent < n.hpMax ? 'ferido' : 'ileso',
    revealedAt: n.revealedAt || null
  }));
  // Iniciativa só aparece pro jogador depois que o mestre POSTA.
  // Participante secreto entra como "criatura oculta", sem nome nem total.
  const posted = campaign.gmInitiative.posted;
  const initiative = posted ? {
    round: posted.round, postedAt: posted.postedAt,
    entries: (posted.entries || []).map(e => e.secret
      ? { name: 'Criatura oculta', total: null, current: !!e.current }
      : { name: e.name, total: e.total, current: !!e.current })
  } : null;
  return { campaignId: campaign.id, campaignName: campaign.name, notes, npcs, initiative };
}

// ---------- Notas secretas ----------
function saveNote(campaign, input) {
  ensureGm(campaign);
  const title = str(input && input.title, 120).trim();
  const text = str(input && input.text, 20000);
  if (!title && !text.trim()) return { error: 'Escreva um título ou o texto da nota.', code: 400 };
  let note = input && input.id ? campaign.gmNotes.find(n => n.id === String(input.id)) : null;
  if (!note) {
    if (campaign.gmNotes.length >= LIMITS.notes) return { error: 'Limite de notas secretas.', code: 400 };
    note = { id: newId('gn'), revealed: false, revealedAt: null, createdAt: new Date().toISOString() };
    campaign.gmNotes.push(note);
  }
  note.title = title || 'Sem título';
  note.text = text;
  note.updatedAt = new Date().toISOString();
  return { note };
}
function noteAction(campaign, action, id) {
  ensureGm(campaign);
  const note = campaign.gmNotes.find(n => n.id === String(id || ''));
  if (!note) return { error: 'Nota não encontrada.', code: 404 };
  if (action === 'delete') {
    campaign.gmNotes = campaign.gmNotes.filter(n => n.id !== note.id);
    return { ok: true };
  }
  if (action === 'reveal' || action === 'hide') {
    note.revealed = action === 'reveal';
    note.revealedAt = note.revealed ? new Date().toISOString() : null;
    return { note };
  }
  return { error: 'Ação de nota desconhecida.', code: 400 };
}

// ---------- NPCs/monstros secretos ----------
function sanitizeNpc(input, existing) {
  const base = existing || {};
  const hpMax = num(input && input.hpMax != null ? input.hpMax : base.hpMax, 10, 1, 99999);
  return {
    id: base.id || newId('npc'),
    name: str(input && input.name != null ? input.name : base.name, 80).trim() || 'NPC sem nome',
    hpMax,
    hpCurrent: num(input && input.hpCurrent != null ? input.hpCurrent : base.hpCurrent, hpMax, -999, 99999),
    armorClass: num(input && input.armorClass != null ? input.armorClass : base.armorClass, 10, 0, 60),
    initiativeBonus: num(input && input.initiativeBonus != null ? input.initiativeBonus : base.initiativeBonus, 0, -10, 30),
    attackName: str(input && input.attackName != null ? input.attackName : base.attackName, 60),
    attackBonus: num(input && input.attackBonus != null ? input.attackBonus : base.attackBonus, 0, -10, 30),
    damageExpr: str(input && input.damageExpr != null ? input.damageExpr : base.damageExpr, 40) || '1d6',
    notes: str(input && input.notes != null ? input.notes : base.notes, 20000),
    publicNotes: str(input && input.publicNotes != null ? input.publicNotes : base.publicNotes, 4000),
    revealed: !!base.revealed,
    revealedAt: base.revealedAt || null,
    createdAt: base.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}
function saveNpc(campaign, input) {
  ensureGm(campaign);
  const existing = input && input.id ? campaign.gmNpcs.find(n => n.id === String(input.id)) : null;
  if (!existing && campaign.gmNpcs.length >= LIMITS.npcs) return { error: 'Limite de NPCs secretos.', code: 400 };
  const npc = sanitizeNpc(input || {}, existing);
  if (existing) Object.assign(existing, npc);
  else campaign.gmNpcs.push(npc);
  return { npc: existing || npc };
}
function npcAction(campaign, action, id, amount) {
  ensureGm(campaign);
  const npc = campaign.gmNpcs.find(n => n.id === String(id || ''));
  if (!npc) return { error: 'NPC não encontrado.', code: 404 };
  if (action === 'delete') {
    campaign.gmNpcs = campaign.gmNpcs.filter(n => n.id !== npc.id);
    return { ok: true };
  }
  if (action === 'reveal' || action === 'hide') {
    npc.revealed = action === 'reveal';
    npc.revealedAt = npc.revealed ? new Date().toISOString() : null;
    return { npc };
  }
  if (action === 'hp') { // amount negativo = dano, positivo = cura
    npc.hpCurrent = Math.max(-999, Math.min(npc.hpMax, npc.hpCurrent + num(amount, 0, -99999, 99999)));
    npc.updatedAt = new Date().toISOString();
    return { npc };
  }
  if (action === 'healFull') { npc.hpCurrent = npc.hpMax; return { npc }; }
  return { error: 'Ação de NPC desconhecida.', code: 400 };
}

// ---------- Rolagens secretas ----------
// Ficam na campanha, fora de state.rolls: feed/histórico dos jogadores
// nunca as recebem. `roll` já vem calculado pelo servidor (server.js).
function addSecretRoll(campaign, roll) {
  ensureGm(campaign);
  const entry = {
    id: newId('sr'), label: str(roll.label, 100) || 'Rolagem secreta',
    characterName: str(roll.characterName, 80), detail: str(roll.detail, 300),
    total: roll.total, crit: !!roll.crit, fumble: !!roll.fumble,
    at: new Date().toISOString()
  };
  campaign.gmSecretRolls.push(entry);
  if (campaign.gmSecretRolls.length > LIMITS.secretRolls) {
    campaign.gmSecretRolls = campaign.gmSecretRolls.slice(-LIMITS.secretRolls);
  }
  return entry;
}

// ---------- Atalhos no grupo ----------
// Dano/cura em grupo e condição em massa nos personagens ligados.
// Só personagens DESTA campanha são tocados, mesmo se vier id de fora.
function partyAction(campaign, characters, input) {
  const linked = (characters || []).filter(ch => (ch.campaignIds || []).includes(campaign.id));
  const wanted = Array.isArray(input && input.characterIds) && input.characterIds.length
    ? linked.filter(ch => input.characterIds.includes(ch.id))
    : linked;
  if (!wanted.length) return { error: 'Nenhum personagem ligado selecionado.', code: 400 };
  const action = input && input.action;
  const results = [];
  if (action === 'damage' || action === 'heal') {
    const amount = Math.max(0, Math.min(9999, Math.abs(num(input.amount, 0, -9999, 9999))));
    if (!amount) return { error: 'Informe a quantidade de dano/cura.', code: 400 };
    for (const ch of wanted) {
      const before = ch.hpCurrent;
      let concentrationCheck = false;
      if (action === 'damage') {
        let dmg = amount;
        if (ch.hpTemp) { const absorbed = Math.min(ch.hpTemp, dmg); ch.hpTemp -= absorbed; dmg -= absorbed; }
        ch.hpCurrent = Math.max(0, ch.hpCurrent - dmg);
        if (ch.hpCurrent <= 0) ch.concentration = '';
        else if (ch.concentration) concentrationCheck = true;
      } else {
        ch.hpCurrent = Math.min(ch.hpMax, ch.hpCurrent + amount);
        if (ch.hpCurrent > 0) ch.deathSaves = { successes: 0, failures: 0 };
      }
      results.push({ id: ch.id, name: ch.name, before, hpCurrent: ch.hpCurrent, hpMax: ch.hpMax,
        hpTemp: ch.hpTemp || 0, concentration: ch.concentration || '', concentrationCheck,
        concentrationDc: concentrationCheck ? Math.max(10, Math.floor(amount / 2)) : null });
    }
    return { action, amount, results };
  }
  if (action === 'condition') {
    const condition = str(input.condition, 40);
    if (!CONDITIONS.includes(condition)) return { error: 'Condição desconhecida.', code: 400 };
    const add = input.mode !== 'remove';
    for (const ch of wanted) {
      ch.conditions = Array.isArray(ch.conditions) ? ch.conditions : [];
      if (add && !ch.conditions.includes(condition)) ch.conditions.push(condition);
      if (!add) ch.conditions = ch.conditions.filter(x => x !== condition);
      if (add && CONC_BREAKERS.includes(condition)) ch.concentration = '';
      results.push({ id: ch.id, name: ch.name, conditions: ch.conditions.slice() });
    }
    return { action, condition, mode: add ? 'add' : 'remove', results };
  }
  return { error: 'Ação de grupo desconhecida.', code: 400 };
}

function npcSheetInitiativeBonus(sheet) {
  const dex = mod(((sheet || {}).abilities || {}).dex || 10);
  const feats = ((sheet || {}).feats || []).map(f => String(f).toLowerCase());
  const alert = feats.includes('alerta') || feats.includes('alert')
    ? 2 + Math.floor(((sheet.level || 1) - 1) / 4) : 0;
  return dex + alert;
}

// ---------- Iniciativa da cena (Escudo do mestre) ----------
// A ordem guardada é a ordem real dos turnos; a tela gira a lista a
// partir de quem está agindo: ao avançar, quem já foi vai pro fim da
// lista visual e o próximo sobe pro topo, mantendo a rodada.
function iniCmp(a, b) {
  return (b.total - a.total) || (b.bonus - a.bonus) || a.name.localeCompare(b.name);
}
function currentId(ini) {
  const e = ini.entries[ini.turnIndex];
  return e ? e.id : null;
}
function keepCurrent(ini, id) {
  const i = ini.entries.findIndex(e => e.id === id);
  ini.turnIndex = i >= 0 ? i : 0;
}
function insertEntry(ini, entry) {
  const cur = currentId(ini);
  let pos = ini.entries.findIndex(e => iniCmp(entry, e) < 0);
  if (pos < 0) pos = ini.entries.length;
  ini.entries.splice(pos, 0, entry);
  if (cur) keepCurrent(ini, cur);
  return entry;
}
function sortInitiative(campaign) {
  const ini = campaign.gmInitiative;
  const cur = currentId(ini);
  ini.entries.sort(iniCmp);
  keepCurrent(ini, cur);
}
// Ordem como a tela mostra: começa em quem está agindo e gira.
function displayOrder(ini) {
  if (!ini.entries.length) return [];
  const i = Math.min(ini.turnIndex, ini.entries.length - 1);
  return ini.entries.slice(i).concat(ini.entries.slice(0, i));
}

function initiativeAction(campaign, characters, users, input, rollD20) {
  ensureGm(campaign);
  const ini = campaign.gmInitiative;
  const action = input && input.action;
  if (action === 'build') {
    // Grupo ligado + NPCs vivos; NPC entra marcado secreto.
    const entries = [];
    for (const p of partySummary(campaign, characters, users)) {
      entries.push({ id: newId('ini'), kind: 'character', refId: p.id, name: p.name,
        bonus: p.initiativeBonus, total: rollD20() + p.initiativeBonus, secret: false });
    }
    for (const n of campaign.gmNpcs) {
      if (input.includeNpcs === false || n.hpCurrent <= 0) continue;
      entries.push({ id: newId('ini'), kind: 'npc', refId: n.id, name: n.name,
        bonus: n.initiativeBonus, total: rollD20() + n.initiativeBonus, secret: !n.revealed });
    }
    for (const s of campaign.gmNpcSheets) {
      if (input.includeNpcs === false || s.hpCurrent <= 0) continue;
      const bonus = npcSheetInitiativeBonus(s);
      entries.push({ id: newId('ini'), kind: 'npcSheet', refId: s.id, name: s.name,
        bonus, total: rollD20() + bonus, secret: true });
    }
    ini.entries = entries.slice(0, LIMITS.initiative).sort(iniCmp);
    ini.turnIndex = 0; ini.round = 1; ini.posted = null; ini.encounter = null;
    return { initiative: ini };
  }
  if (action === 'add') {
    // Mais espaços: participante livre, NPC do escudo ou personagem ligado.
    if (ini.entries.length >= LIMITS.initiative) return { error: 'Limite de iniciativa.', code: 400 };
    let kind = 'manual', refId = null, name = str(input.name, 80).trim(),
      bonus = num(input.bonus, 0, -10, 30), secret = !!input.secret;
    if (input.kind === 'npc') {
      const n = campaign.gmNpcs.find(x => x.id === String(input.refId || ''));
      if (!n) return { error: 'NPC não encontrado.', code: 404 };
      kind = 'npc'; refId = n.id; name = name || n.name;
      if (input.bonus == null) bonus = n.initiativeBonus;
      if (input.secret == null) secret = !n.revealed;
    } else if (input.kind === 'npcSheet') {
      const s = campaign.gmNpcSheets.find(x => x.id === Number(input.refId));
      if (!s) return { error: 'Ficha de NPC não encontrada.', code: 404 };
      kind = 'npcSheet'; refId = s.id; name = name || s.name;
      if (input.bonus == null) bonus = npcSheetInitiativeBonus(s);
      if (input.secret == null) secret = true;
    } else if (input.kind === 'character') {
      const p = partySummary(campaign, characters, users)
        .find(x => x.id === Number(input.refId));
      if (!p) return { error: 'Personagem não está ligado a esta campanha.', code: 404 };
      kind = 'character'; refId = p.id; name = name || p.name;
      if (input.bonus == null) bonus = p.initiativeBonus;
      secret = false;
    }
    if (refId != null && ini.entries.some(e => e.kind === kind && e.refId === refId)) {
      return { error: 'Esse participante já está na iniciativa.', code: 400 };
    }
    const entry = { id: newId('ini'), kind, refId, name: name || 'Sem nome', bonus,
      total: input.total != null && input.total !== '' ? num(input.total, 0, -50, 100)
        : rollD20() + bonus,
      secret };
    insertEntry(ini, entry);
    return { initiative: ini, entry };
  }
  if (action === 'update') {
    const e = ini.entries.find(x => x.id === String(input.id || ''));
    if (!e) return { error: 'Participante não encontrado.', code: 404 };
    if (input.name != null) e.name = str(input.name, 80).trim() || e.name;
    if (input.total != null && input.total !== '') e.total = num(input.total, e.total, -50, 100);
    if (input.bonus != null && input.bonus !== '') e.bonus = num(input.bonus, e.bonus, -10, 30);
    if (input.secret != null && e.kind !== 'character') e.secret = !!input.secret;
    return { initiative: ini, entry: e };
  }
  if (action === 'move') {
    const i = ini.entries.findIndex(e => e.id === String(input.id || ''));
    if (i < 0) return { error: 'Participante não encontrado.', code: 404 };
    const j = i + (input.dir === 'up' ? -1 : 1);
    if (j < 0 || j >= ini.entries.length) return { initiative: ini };
    const cur = currentId(ini);
    const tmp = ini.entries[i]; ini.entries[i] = ini.entries[j]; ini.entries[j] = tmp;
    keepCurrent(ini, cur);
    return { initiative: ini };
  }
  if (action === 'reorder') {
    // Arrastar na tela manda a nova ordem completa (ids).
    const ids = Array.isArray(input.ids) ? input.ids.map(String) : [];
    if (ids.length !== ini.entries.length ||
        !ids.every(id => ini.entries.some(e => e.id === id))) {
      return { error: 'Ordem inválida.', code: 400 };
    }
    const cur = currentId(ini);
    ini.entries = ids.map(id => ini.entries.find(e => e.id === id));
    keepCurrent(ini, cur);
    return { initiative: ini };
  }
  if (action === 'sort') { sortInitiative(campaign); return { initiative: ini }; }
  if (action === 'remove') {
    const cur = currentId(ini);
    ini.entries = ini.entries.filter(e => e.id !== String(input.id || ''));
    keepCurrent(ini, cur === String(input.id || '') ? null : cur);
    return { initiative: ini };
  }
  if (action === 'next' || action === 'prev') {
    if (!ini.entries.length) return { error: 'Iniciativa vazia.', code: 400 };
    if (action === 'next') {
      ini.turnIndex++;
      if (ini.turnIndex >= ini.entries.length) { ini.turnIndex = 0; ini.round++; }
    } else {
      ini.turnIndex--;
      if (ini.turnIndex < 0) {
        ini.turnIndex = ini.entries.length - 1;
        ini.round = Math.max(1, ini.round - 1);
      }
    }
    return { initiative: ini };
  }
  if (action === 'post') {
    // Publica a ordem atual pros jogadores (vista revelada + feed).
    // Participante secreto vai como "criatura oculta", sem nome/total.
    if (!ini.entries.length) return { error: 'Monte a iniciativa antes de postar.', code: 400 };
    ini.posted = {
      round: ini.round, postedAt: new Date().toISOString(),
      entries: displayOrder(ini).map((e, i) => ({
        name: e.name, total: e.total, secret: !!e.secret, current: i === 0 }))
    };
    const visible = ini.posted.entries.map(e => e.secret
      ? 'criatura oculta' : e.name + ' (' + e.total + ')');
    return { initiative: ini, posted: ini.posted,
      feedDetail: 'Rodada ' + ini.round + ': ' + visible.join(' → '),
      feedTotal: ini.posted.entries.find(e => !e.secret)
        ? ini.posted.entries.find(e => !e.secret).total : 0 };
  }
  if (action === 'unpost') { ini.posted = null; return { initiative: ini }; }
  if (action === 'clear') {
    ini.entries = []; ini.turnIndex = 0; ini.round = 1;
    ini.posted = null; ini.encounter = null;
    return { initiative: ini };
  }
  return { error: 'Ação de iniciativa desconhecida.', code: 400 };
}

// ---------- Encontro: pedir iniciativa de cada personagem ----------
// O mestre inicia, cada jogador recebe o pedido e rola com um toque;
// o resultado entra ordenado na iniciativa do escudo. NPCs vivos podem
// entrar rolados pelo servidor. Quem não responder, o mestre rola por
// ele com "rolar pelos que faltam" (ou já inicia em modo automático).
function encounterRoll(campaign, req, rollD20, auto) {
  const ini = campaign.gmInitiative;
  const die = rollD20();
  req.die = die;
  req.total = die + req.bonus;
  req.status = auto ? 'auto' : 'rolled';
  req.at = new Date().toISOString();
  insertEntry(ini, { id: newId('ini'), kind: 'character', refId: req.characterId,
    name: req.characterName, bonus: req.bonus, total: req.total, secret: false });
  const enc = ini.encounter;
  if (enc && enc.requests.every(r => r.status !== 'pending')) {
    enc.status = 'done';
    ini.turnIndex = 0; ini.round = 1;
    sortInitiative(campaign);
    ini.turnIndex = 0;
  }
  return req;
}
function startEncounter(campaign, characters, users, input, rollD20) {
  ensureGm(campaign);
  const ini = campaign.gmInitiative;
  const party = partySummary(campaign, characters, users);
  if (!party.length) return { error: 'Nenhum personagem ligado a esta campanha.', code: 400 };
  ini.entries = []; ini.turnIndex = 0; ini.round = 1; ini.posted = null;
  if (input.includeNpcs !== false) {
    for (const n of campaign.gmNpcs) {
      if (n.hpCurrent <= 0) continue;
      insertEntry(ini, { id: newId('ini'), kind: 'npc', refId: n.id, name: n.name,
        bonus: n.initiativeBonus, total: rollD20() + n.initiativeBonus,
        secret: !n.revealed });
    }
    for (const s of campaign.gmNpcSheets) {
      if (s.hpCurrent <= 0) continue;
      const bonus = npcSheetInitiativeBonus(s);
      insertEntry(ini, { id: newId('ini'), kind: 'npcSheet', refId: s.id, name: s.name,
        bonus, total: rollD20() + bonus, secret: true });
    }
  }
  ini.encounter = {
    id: newId('enc'), startedAt: new Date().toISOString(), status: 'collecting',
    requests: party.map(p => ({
      characterId: p.id, characterName: p.name, ownerId: p.ownerId,
      ownerName: p.ownerName, bonus: p.initiativeBonus,
      status: 'pending', die: null, total: null, at: null }))
  };
  const feedRolls = [];
  if (input.auto) {
    for (const req of ini.encounter.requests) {
      encounterRoll(campaign, req, rollD20, true);
      feedRolls.push(req);
    }
  }
  return { initiative: ini, feedRolls };
}
function rollRemaining(campaign, rollD20) {
  ensureGm(campaign);
  const enc = campaign.gmInitiative.encounter;
  if (!enc) return { error: 'Nenhum encontro em andamento.', code: 400 };
  const feedRolls = [];
  for (const req of enc.requests) {
    if (req.status !== 'pending') continue;
    encounterRoll(campaign, req, rollD20, true);
    feedRolls.push(req);
  }
  return { initiative: campaign.gmInitiative, feedRolls };
}
function cancelEncounter(campaign) {
  ensureGm(campaign);
  campaign.gmInitiative.encounter = null;
  return { initiative: campaign.gmInitiative };
}
// Pedidos pendentes dos personagens DESTE jogador (só os dele).
function pendingRequests(campaigns, user) {
  const out = [];
  for (const camp of campaigns || []) {
    ensureGm(camp);
    const enc = camp.gmInitiative.encounter;
    if (!enc || enc.status !== 'collecting') continue;
    for (const req of enc.requests) {
      if (req.status === 'pending' && req.ownerId === user.id) {
        out.push({ campaignId: camp.id, campaignName: camp.name,
          characterId: req.characterId, characterName: req.characterName,
          bonus: req.bonus });
      }
    }
  }
  return out;
}
// O jogador rola a própria iniciativa: servidor confere dono e vínculo.
function answerEncounter(campaign, characters, users, user, characterId, rollD20) {
  ensureGm(campaign);
  const enc = campaign.gmInitiative.encounter;
  if (!enc || enc.status !== 'collecting') {
    return { error: 'Nenhum pedido de iniciativa aberto nesta campanha.', code: 400 };
  }
  const req = enc.requests.find(r => r.characterId === Number(characterId));
  if (!req) return { error: 'Este personagem não foi chamado neste encontro.', code: 404 };
  if (req.ownerId !== user.id) return { error: 'Só o dono do personagem rola por ele.', code: 403 };
  if (req.status !== 'pending') return { error: 'Iniciativa já rolada para este personagem.', code: 400 };
  const stillLinked = partySummary(campaign, characters, users)
    .some(p => p.id === req.characterId);
  if (!stillLinked) return { error: 'Personagem não está mais ligado à campanha.', code: 400 };
  encounterRoll(campaign, req, rollD20, false);
  return { request: req, initiative: campaign.gmInitiative };
}

module.exports = { LIMITS, CONDITIONS, ensureGm, isGm, gmView, revealedView,
  saveNote, noteAction, saveNpc, npcAction, addSecretRoll, partyAction,
  initiativeAction, startEncounter, rollRemaining, cancelEncounter,
  pendingRequests, answerEncounter, displayOrder };
