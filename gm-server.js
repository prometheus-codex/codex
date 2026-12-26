// CODEX — Escudo do mestre: segredos, iniciativa e encontro por campanha.
// Segurança: tudo aqui só sai do servidor para o dono/admin da campanha
// (mapServer.isOwner). Jogador comum recebe, no máximo, o que o mestre
// revelou explicitamente — e mesmo o revelado vai filtrado (sem PV/CA
// exatos nem notas secretas de NPC). Rolagens secretas moram dentro da
// campanha (campaign.gmSecretRolls), nunca em state.rolls, então não
// entram no feed nem no histórico sempre visível dos jogadores.
'use strict';
const mapServer = require('./map-server');
const socialServer = require('./social-server');

const LIMITS = { notes: 200, npcs: 200, secretRolls: 200, initiative: 100,
  encounters: 100, encounterEntries: 50, encounterParty: 12, encounterCreatures: 100 };
// Montador de encontro (D&D 2024): orçamento de XP por personagem e
// dificuldade (Baixa/Moderada/Alta), sem multiplicador por quantidade —
// soma-se o orçamento de cada personagem e o XP de cada monstro (pelo ND).
const XP_BUDGET = { // nível: [baixa, moderada, alta]
  1: [50, 75, 100], 2: [100, 150, 200], 3: [150, 225, 400],
  4: [250, 375, 500], 5: [500, 750, 1100], 6: [600, 1000, 1400],
  7: [750, 1300, 1700], 8: [1000, 1700, 2100], 9: [1300, 2000, 2600],
  10: [1600, 2300, 3100], 11: [1900, 2900, 4100], 12: [2200, 3700, 4700],
  13: [2600, 4200, 5400], 14: [2900, 4900, 6200], 15: [3300, 5400, 7800],
  16: [3800, 6100, 9800], 17: [4500, 7200, 11700], 18: [5000, 8700, 14200],
  19: [5500, 10700, 17200], 20: [6400, 13200, 22000]
};
const CR_XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200,
  '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900,
  '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000,
  '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000,
  '19': 22000, '20': 25000, '21': 33000, '22': 41000, '23': 50000,
  '24': 62000, '25': 75000, '26': 90000, '27': 105000, '28': 120000,
  '29': 135000, '30': 155000 };
const DIFFICULTY_KEYS = ['low', 'moderate', 'high'];
const DIFFICULTY_LABELS = { low: 'Baixa', moderate: 'Moderada', high: 'Alta' };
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
  // Encontros montados/salvos pelo mestre (orçamento de XP): só escudo.
  if (!Array.isArray(campaign.gmEncounters)) campaign.gmEncounters = [];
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
  // Registro de combate (dano/cura/quedas) — o mapa também escreve aqui
  // (resistência em massa, PV ajustado); o resumo sai daqui.
  if (!Array.isArray(campaign.gmCombatLog)) campaign.gmCombatLog = [];
  campaign.gmInitiative.entries = campaign.gmInitiative.entries
    .filter(e => e && typeof e === 'object').map(normalizeEntry);
  return campaign;
}
// Campos de combate do participante: grupo (mesma iniciativa),
// ações lendárias, ação de covil e reação — retrocompatível (padrões).
function normalizeEntry(e) {
  e.groupId = e.groupId ? String(e.groupId).slice(0, 64) : '';
  e.groupName = str(e.groupName, 60);
  e.legendaryMax = Math.round(num(e.legendaryMax, 0, 0, 10));
  e.legendaryUsed = Math.round(num(e.legendaryUsed, 0, 0, e.legendaryMax || 0));
  e.lair = !!e.lair;
  e.lairUsed = !!e.lairUsed;
  e.reactionUsed = !!e.reactionUsed;
  return e;
}
function recordCombat(campaign, ev) {
  return mapServer.recordCombat(campaign, Object.assign({},
    ev, { round: (campaign.gmInitiative || {}).round || null }));
}
// Resumo do combate a partir dos eventos registrados.
function combatSummary(campaign) {
  ensureGm(campaign);
  const byName = {};
  const row = name => byName[name] || (byName[name] =
    { name, dealt: 0, taken: 0, healed: 0, downs: 0 });
  for (const ev of campaign.gmCombatLog) {
    if (ev.kind === 'damage') {
      if (ev.target) row(ev.target).taken += ev.amount || 0;
      if (ev.source) row(ev.source).dealt += ev.amount || 0;
    } else if (ev.kind === 'heal') {
      if (ev.target) row(ev.target).healed += ev.amount || 0;
    } else if (ev.kind === 'down' && ev.target) {
      row(ev.target).downs++;
    }
  }
  const rows = Object.values(byName)
    .sort((a, b) => (b.dealt + b.taken) - (a.dealt + a.taken));
  return { rows, events: campaign.gmCombatLog.length,
    round: campaign.gmInitiative.round || 1,
    totalDamage: rows.reduce((s, r) => s + r.taken, 0),
    totalHealing: rows.reduce((s, r) => s + r.healed, 0),
    totalDowns: rows.reduce((s, r) => s + r.downs, 0),
    log: campaign.gmCombatLog.slice(-50).reverse() };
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
        ownerName: owner ? socialServer.shownName(owner) : '',
        ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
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
    encounters: campaign.gmEncounters,
    // Tabelas 2024 vêm do servidor: a tela calcula ao vivo com os mesmos
    // números que o servidor usa pra conferir/salvar (sem divergência).
    encounterTables: { xpBudget: XP_BUDGET, crXp: CR_XP },
    initiative,
    combat: combatSummary(campaign),
    // Tokens/modelos do canal ativo pra resistência em massa no escudo
    // (a rolagem em si é op do mapa, validada lá).
    mapChannel: (() => {
      const ch = mapServer.visibleChannel(campaign, { id: campaign.ownerId, isAdmin: true },
        campaign.activeChannelId);
      return { id: ch.id, name: ch.name,
        tokens: (ch.tokens || []).map(t => ({ id: t.id, name: t.name,
          hp: t.hp, hpMax: t.hpMax, hidden: !!t.hidden, charId: t.charId || null,
          conditions: t.conditions || [], conditionRounds: t.conditionRounds || {} })),
        templates: (ch.templates || []).map(t => ({ id: t.id, kind: t.kind,
          label: t.label || '', size: t.size })) };
    })(),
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
    imageId: n.imageId || '',
    status: n.hpCurrent <= 0 ? 'caído' : n.hpCurrent < n.hpMax ? 'ferido' : 'ileso',
    revealedAt: n.revealedAt || null
  }));
  // Iniciativa só aparece pro jogador depois que o mestre POSTA.
  // Participante secreto entra como "criatura oculta", sem nome nem total.
  const posted = campaign.gmInitiative.posted;
  const initiative = posted ? {
    round: posted.round, postedAt: posted.postedAt,
    entries: (posted.entries || []).map(e => e.secret
      ? { name: 'Criatura oculta', total: null, current: !!e.current, charId: null }
      : { name: e.name, total: e.total, current: !!e.current,
          charId: e.charId || null, groupName: e.groupName || '',
          legendaryMax: e.legendaryMax || 0, legendaryUsed: e.legendaryUsed || 0,
          lair: !!e.lair })
  } : null;
  // Banner de turno (só com iniciativa postada; secreto mascarado).
  const turn = posted && initiative.entries.length ? {
    round: posted.round,
    current: initiative.entries.find(e => e.current) || initiative.entries[0],
    next: initiative.entries[(initiative.entries.findIndex(e => e.current) + 1) %
      initiative.entries.length] || null
  } : null;
  return { campaignId: campaign.id, campaignName: campaign.name, notes, npcs,
    initiative, turn };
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
    // Imagem salva do NPC: só muda pela rota do escudo (upload), nunca
    // por texto vindo do cliente ao salvar o cartão.
    imageId: /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(base.imageId || '')) ? base.imageId : '',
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
    const before = npc.hpCurrent;
    npc.hpCurrent = Math.max(-999, Math.min(npc.hpMax, npc.hpCurrent + num(amount, 0, -99999, 99999)));
    npc.updatedAt = new Date().toISOString();
    if (npc.hpCurrent !== before) {
      recordCombat(campaign, { kind: npc.hpCurrent < before ? 'damage' : 'heal',
        target: npc.name, amount: Math.abs(npc.hpCurrent - before), label: 'Escudo do mestre' });
      if (before > 0 && npc.hpCurrent <= 0) {
        recordCombat(campaign, { kind: 'down', target: npc.name, label: 'caiu' });
      }
    }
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
      recordCombat(campaign, { kind: action === 'damage' ? 'damage' : 'heal',
        target: ch.name, amount: action === 'damage' ? amount : Math.max(0, ch.hpCurrent - before),
        label: action === 'damage' ? 'Dano em grupo' : 'Cura em grupo' });
      if (action === 'damage' && before > 0 && ch.hpCurrent <= 0) {
        recordCombat(campaign, { kind: 'down', target: ch.name, label: 'caiu' });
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

// Snapshot postado acompanha turno/rodada/recursos sem o mestre
// precisar postar de novo a cada avanço (banner dos jogadores).
function refreshPosted(ini) {
  if (!ini.posted) return;
  ini.posted = {
    round: ini.round, postedAt: ini.posted.postedAt || new Date().toISOString(),
    entries: displayOrder(ini).map((e, i) => ({
      name: e.name, total: e.total, secret: !!e.secret, current: i === 0,
      charId: e.kind === 'character' ? e.refId : null,
      groupName: e.groupName || '', legendaryMax: e.legendaryMax || 0,
      legendaryUsed: e.legendaryUsed || 0, lair: !!e.lair }))
  };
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
        bonus: p.initiativeBonus, total: rollD20(p.id) + p.initiativeBonus, secret: false });
    }
    // NPCs de mesmo nome = grupo: uma rolagem só pra todos (agrupada).
    const groupTotals = {};
    const groupedTotal = (name, bonus) => {
      if (!(name in groupTotals)) groupTotals[name] = rollD20() + bonus;
      return groupTotals[name];
    };
    for (const n of campaign.gmNpcs) {
      if (input.includeNpcs === false || n.hpCurrent <= 0) continue;
      entries.push(normalizeEntry({ id: newId('ini'), kind: 'npc', refId: n.id, name: n.name,
        bonus: n.initiativeBonus, total: groupedTotal(n.name, n.initiativeBonus),
        secret: !n.revealed, groupId: 'grp:' + n.name, groupName: n.name }));
    }
    for (const s of campaign.gmNpcSheets) {
      if (input.includeNpcs === false || s.hpCurrent <= 0) continue;
      const bonus = npcSheetInitiativeBonus(s);
      entries.push(normalizeEntry({ id: newId('ini'), kind: 'npcSheet', refId: s.id, name: s.name,
        bonus, total: groupedTotal(s.name, bonus), secret: true,
        groupId: 'grp:' + s.name, groupName: s.name }));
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
    const entry = normalizeEntry({ id: newId('ini'), kind, refId, name: name || 'Sem nome', bonus,
      total: input.total != null && input.total !== '' ? num(input.total, 0, -50, 100)
        : rollD20(kind === 'character' ? refId : null) + bonus,
      secret,
      groupId: input.groupId ? String(input.groupId).slice(0, 64) : '',
      groupName: str(input.groupName, 60),
      legendaryMax: input.legendaryMax, lair: !!input.lair });
    // Entrar num grupo existente herda o total do grupo.
    if (entry.groupId && (input.total == null || input.total === '')) {
      const mate = ini.entries.find(e => e.groupId === entry.groupId);
      if (mate) entry.total = mate.total;
    }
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
    if (input.groupId != null) e.groupId = String(input.groupId).slice(0, 64);
    if (input.groupName != null) e.groupName = str(input.groupName, 60);
    if (input.legendaryMax != null) e.legendaryMax = Math.round(num(input.legendaryMax, 0, 0, 10));
    if (input.legendaryUsed != null) e.legendaryUsed = Math.round(num(input.legendaryUsed, 0, 0, 10));
    if (input.lair != null) e.lair = !!input.lair;
    if (input.lairUsed != null) e.lairUsed = !!input.lairUsed;
    if (input.reactionUsed != null) e.reactionUsed = !!input.reactionUsed;
    normalizeEntry(e);
    refreshPosted(ini);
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
        new Set(ids).size !== ids.length ||
        !ids.every(id => ini.entries.some(e => e.id === id))) {
      return { error: 'Ordem inválida.', code: 400 };
    }
    const cur = currentId(ini);
    ini.entries = ids.map(id => ini.entries.find(e => e.id === id));
    keepCurrent(ini, cur);
    return { initiative: ini };
  }
  if (action === 'sort') { sortInitiative(campaign); refreshPosted(ini); return { initiative: ini }; }
  if (action === 'remove') {
    const cur = currentId(ini);
    ini.entries = ini.entries.filter(e => e.id !== String(input.id || ''));
    keepCurrent(ini, cur === String(input.id || '') ? null : cur);
    refreshPosted(ini);
    return { initiative: ini };
  }
  if (action === 'next' || action === 'prev') {
    if (!ini.entries.length) return { error: 'Iniciativa vazia.', code: 400 };
    let expiredConditions = [];
    if (action === 'next') {
      ini.turnIndex++;
      if (ini.turnIndex >= ini.entries.length) {
        ini.turnIndex = 0; ini.round++;
        // Virada de rodada: duração das condições decrementa/expira e
        // ação de covil renova.
        expiredConditions = mapServer.tickConditionRounds(campaign);
        for (const e of ini.entries) e.lairUsed = false;
      }
      // Começo do turno: ações lendárias e reação do atual renovam.
      const cur = ini.entries[ini.turnIndex];
      if (cur) { cur.legendaryUsed = 0; cur.reactionUsed = false; }
    } else {
      ini.turnIndex--;
      if (ini.turnIndex < 0) {
        ini.turnIndex = ini.entries.length - 1;
        ini.round = Math.max(1, ini.round - 1);
      }
    }
    refreshPosted(ini);
    return { initiative: ini, expiredConditions,
      turn: ini.entries[ini.turnIndex] || null };
  }
  if (action === 'group') {
    // Agrupa participantes: mesmo groupId e mesmo total (o do primeiro).
    const ids = (Array.isArray(input.ids) ? input.ids : []).map(String);
    const members = ini.entries.filter(e => ids.includes(e.id));
    if (members.length < 2) return { error: 'Selecione pelo menos 2 participantes pra agrupar.', code: 400 };
    const groupId = input.groupId ? String(input.groupId).slice(0, 64)
      : 'grp:' + (str(input.groupName, 60) || members[0].name);
    const total = input.total != null && input.total !== ''
      ? num(input.total, members[0].total, -50, 100) : members[0].total;
    for (const e of members) {
      e.groupId = groupId;
      e.groupName = str(input.groupName, 60) || e.groupName || members[0].name;
      e.total = total;
    }
    refreshPosted(ini);
    return { initiative: ini, groupId };
  }
  if (action === 'ungroup') {
    const e = ini.entries.find(x => x.id === String(input.id || ''));
    if (!e) return { error: 'Participante não encontrado.', code: 404 };
    e.groupId = ''; e.groupName = '';
    refreshPosted(ini);
    return { initiative: ini, entry: e };
  }
  if (action === 'legendaryUse' || action === 'lairUse' || action === 'reactionUse') {
    const e = ini.entries.find(x => x.id === String(input.id || ''));
    if (!e) return { error: 'Participante não encontrado.', code: 404 };
    if (action === 'legendaryUse') {
      if (!e.legendaryMax) return { error: e.name + ' não tem ações lendárias.', code: 400 };
      if (e.legendaryUsed >= e.legendaryMax) {
        return { error: 'Ações lendárias esgotadas nesta rodada.', code: 400 };
      }
      e.legendaryUsed++;
    } else if (action === 'lairUse') {
      if (!e.lair) return { error: e.name + ' não tem ação de covil.', code: 400 };
      if (e.lairUsed) return { error: 'Ação de covil já usada nesta rodada.', code: 400 };
      e.lairUsed = true;
    } else {
      if (e.reactionUsed) return { error: 'Reação já usada.', code: 400 };
      e.reactionUsed = true;
    }
    refreshPosted(ini);
    return { initiative: ini, entry: e };
  }
  if (action === 'combatSummary') {
    return { initiative: ini, combat: combatSummary(campaign) };
  }
  if (action === 'combatClear') {
    campaign.gmCombatLog = [];
    return { initiative: ini, combat: combatSummary(campaign) };
  }
  if (action === 'combatRecord') {
    const ev = recordCombat(campaign, input.event || {});
    if (!ev) return { error: 'Evento de combate inválido.', code: 400 };
    return { initiative: ini, combat: combatSummary(campaign), event: ev };
  }
  if (action === 'post') {
    // Publica a ordem atual pros jogadores (vista revelada + feed).
    // Participante secreto vai como "criatura oculta", sem nome/total.
    if (!ini.entries.length) return { error: 'Monte a iniciativa antes de postar.', code: 400 };
    ini.posted = { postedAt: new Date().toISOString() };
    refreshPosted(ini);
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
  const die = rollD20(req.characterId);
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
    const groupTotals = {};
    const groupedTotal = (name, bonus) => {
      if (!(name in groupTotals)) groupTotals[name] = rollD20() + bonus;
      return groupTotals[name];
    };
    for (const n of campaign.gmNpcs) {
      if (n.hpCurrent <= 0) continue;
      insertEntry(ini, normalizeEntry({ id: newId('ini'), kind: 'npc', refId: n.id, name: n.name,
        bonus: n.initiativeBonus, total: groupedTotal(n.name, n.initiativeBonus),
        secret: !n.revealed, groupId: 'grp:' + n.name, groupName: n.name }));
    }
    for (const s of campaign.gmNpcSheets) {
      if (s.hpCurrent <= 0) continue;
      const bonus = npcSheetInitiativeBonus(s);
      insertEntry(ini, normalizeEntry({ id: newId('ini'), kind: 'npcSheet', refId: s.id, name: s.name,
        bonus, total: groupedTotal(s.name, bonus), secret: true,
        groupId: 'grp:' + s.name, groupName: s.name }));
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

// ---------- Montador de encontro: orçamento de XP (2024) ----------
// O XP de cada monstro é recalculado AQUI pelo ND — o cliente manda
// nome/ND/quantidade (e PV/iniciativa/tamanho pro token), nunca o XP,
// então não dá pra salvar encontro com XP adulterado.
function normalizeCr(raw) {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/^ND\s*/i, '').replace(',', '.');
  if (Object.prototype.hasOwnProperty.call(CR_XP, s)) return s;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const frac = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
  if (frac[n]) return frac[n];
  s = String(Math.round(n));
  return Object.prototype.hasOwnProperty.call(CR_XP, s) ? s : null;
}
function sanitizeEncounterParty(input) {
  const raw = Array.isArray(input && input.party) ? input.party
    : (Array.isArray(input && input.partyLevels)
      ? input.partyLevels.map(level => ({ level })) : []);
  return raw.slice(0, LIMITS.encounterParty).map(p => ({
    name: str(p && p.name, 60).trim(),
    level: Math.round(num(p && (p.level != null ? p.level : p), 1, 1, 20))
  }));
}
function sanitizeEncounterEntries(input) {
  const raw = Array.isArray(input && input.monsters) ? input.monsters
    : (Array.isArray(input && input.entries) ? input.entries : []);
  const entries = [];
  for (const m of raw.slice(0, LIMITS.encounterEntries)) {
    const cr = normalizeCr(m && (m.cr != null ? m.cr : m.nd));
    const name = str(m && m.name, 80).trim();
    if (!name || cr == null) continue;
    entries.push({
      name,
      en: str(m.en, 80).trim(),
      cr,
      qty: Math.round(num(m.qty, 1, 1, 50)),
      xp: CR_XP[cr],
      hp: Math.round(num(m.hp, 10, 1, 99999)),
      armorClass: Math.round(num(m.armorClass, 10, 0, 60)),
      initiativeBonus: Math.round(num(m.initiativeBonus, 0, -10, 30)),
      size: [1, 2, 3].includes(Number(m.size)) ? Number(m.size) : 1,
      color: /^#[0-9a-fA-F]{6}$/.test(String(m.color || '')) ? String(m.color) : '#7b2d8b',
      icon: str(m.icon, 8),
      legendaryMax: Math.round(num(m.legendaryMax, 0, 0, 10)),
      lair: !!m.lair,
      type: str(m.type, 40).trim()
    });
  }
  return entries;
}
function encounterCalc(party, entries) {
  const budgets = { low: 0, moderate: 0, high: 0 };
  for (const p of party) {
    const row = XP_BUDGET[Math.max(1, Math.min(20, p.level || 1))];
    budgets.low += row[0]; budgets.moderate += row[1]; budgets.high += row[2];
  }
  const totalXp = entries.reduce((s, e) => s + e.xp * e.qty, 0);
  const creatureCount = entries.reduce((s, e) => s + e.qty, 0);
  let resulting = 'empty', resultingLabel = 'Sem monstros ainda';
  if (totalXp > 0 && totalXp <= budgets.low) { resulting = 'low'; resultingLabel = 'Baixa'; }
  else if (totalXp > 0 && totalXp <= budgets.moderate) { resulting = 'moderate'; resultingLabel = 'Moderada'; }
  else if (totalXp > 0 && totalXp <= budgets.high) { resulting = 'high'; resultingLabel = 'Alta'; }
  else if (totalXp > 0) { resulting = 'beyond-high'; resultingLabel = 'Acima de Alta — risco mortal'; }
  return { budgets, totalXp, creatureCount, resulting, resultingLabel };
}
function sanitizeEncounter(input, existing) {
  const party = sanitizeEncounterParty(input || {});
  const monsters = sanitizeEncounterEntries(input || {});
  const calc = encounterCalc(party, monsters);
  const difficulty = DIFFICULTY_KEYS.includes(input && input.difficulty)
    ? input.difficulty : 'moderate';
  return Object.assign({}, calc, {
    id: (existing && existing.id) || newId('genc'),
    name: str(input && input.name, 100).trim() || 'Encontro sem nome',
    difficulty,
    difficultyLabel: DIFFICULTY_LABELS[difficulty],
    budget: calc.budgets[difficulty],
    remaining: calc.budgets[difficulty] - calc.totalXp,
    party,
    monsters,
    createdAt: (existing && existing.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}
function saveEncounter(campaign, input) {
  ensureGm(campaign);
  const existing = input && input.id
    ? campaign.gmEncounters.find(e => e.id === String(input.id)) : null;
  if (input && input.id && !existing) return { error: 'Encontro não encontrado.', code: 404 };
  if (!existing && campaign.gmEncounters.length >= LIMITS.encounters) {
    return { error: 'Limite de encontros salvos nesta campanha.', code: 400 };
  }
  const encounter = sanitizeEncounter(input || {}, existing);
  if (!encounter.party.length) {
    return { error: 'Informe pelo menos um personagem (nível) pro orçamento de XP.', code: 400 };
  }
  if (!encounter.monsters.length) {
    return { error: 'Adicione pelo menos um monstro do bestiário ao encontro.', code: 400 };
  }
  if (encounter.creatureCount > LIMITS.encounterCreatures) {
    return { error: 'Encontro com criaturas demais (máx. ' +
      LIMITS.encounterCreatures + ').', code: 400 };
  }
  if (existing) Object.assign(existing, encounter);
  else campaign.gmEncounters.push(encounter);
  return { encounter: existing || encounter, encounters: campaign.gmEncounters };
}
function encounterAction(campaign, action, id) {
  ensureGm(campaign);
  const encounter = campaign.gmEncounters.find(e => e.id === String(id || ''));
  if (!encounter) return { error: 'Encontro não encontrado.', code: 404 };
  if (action === 'delete') {
    campaign.gmEncounters = campaign.gmEncounters.filter(e => e.id !== encounter.id);
    return { ok: true, encounters: campaign.gmEncounters };
  }
  return { error: 'Ação de encontro desconhecida.', code: 400 };
}
// Coloca o encontro em cena reaproveitando o que já existe: tokens pelo
// mesmo applyOps do mapa (imagem personalizada do monstro incluída) e
// entradas na iniciativa do escudo (roladas no servidor). Nasce oculto/
// secreto por padrão — o mestre revela quando a cena começar.
function deployEncounter(campaign, user, characters, input, rollD20) {
  ensureGm(campaign);
  let encounter = null;
  if (input && input.id) {
    encounter = campaign.gmEncounters.find(e => e.id === String(input.id));
    if (!encounter) return { error: 'Encontro não encontrado.', code: 404 };
    // Reconfere XP/orçamento do salvo com as tabelas atuais.
    encounter = sanitizeEncounter(encounter, encounter);
  } else if (input && input.encounter) {
    encounter = sanitizeEncounter(input.encounter, null);
  }
  if (!encounter || !encounter.monsters.length) {
    return { error: 'Monte ou salve um encontro com monstros antes de colocar em cena.', code: 400 };
  }
  const wantTokens = !input || input.tokens !== false;
  const wantInitiative = !input || input.initiative !== false;
  if (!wantTokens && !wantInitiative) {
    return { error: 'Escolha colocar tokens, iniciativa ou os dois.', code: 400 };
  }
  if (encounter.creatureCount > LIMITS.encounterCreatures) {
    return { error: 'Encontro com criaturas demais (máx. ' +
      LIMITS.encounterCreatures + ').', code: 400 };
  }
  const ini = campaign.gmInitiative;
  if (wantInitiative &&
      ini.entries.length + encounter.creatureCount > LIMITS.initiative) {
    return { error: 'Não cabe na iniciativa atual (limite de ' +
      LIMITS.initiative + '). Limpe a iniciativa ou reduza o encontro.', code: 400 };
  }
  const hidden = !input || input.hidden !== false;
  const instances = [];
  for (const m of encounter.monsters) {
    for (let i = 0; i < m.qty; i++) {
      instances.push({ monster: m,
        name: m.name + (m.qty > 1 ? ' ' + (i + 1) : '') });
    }
  }
  let tokenResult = null;
  if (wantTokens) {
    const channel = mapServer.visibleChannel(campaign, user,
      (input && input.channelId) || campaign.activeChannelId);
    const cell = (channel.grid && channel.grid.cell) || 70;
    const ops = instances.map((inst, i) => ({ type: 'token.add', token: {
      id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + i,
      name: inst.name.slice(0, 40),
      x: cell * (2 + (i % 6) * 2), y: cell * (2 + Math.floor(i / 6) * 2),
      size: inst.monster.size, color: inst.monster.color, icon: inst.monster.icon,
      charId: null, hp: inst.monster.hp, hpMax: inst.monster.hp,
      monsterEn: inst.monster.en,
      imageId: campaign.gmMonsterImages[inst.monster.en] || '',
      npcId: '', npcSheetId: null, revealed: false,
      hidden, locked: false } }));
    const applied = mapServer.applyOps(campaign, user, ops, characters, channel.id);
    tokenResult = { applied: applied.applied, rejected: applied.rejected,
      channelId: channel.id, channelName: channel.name };
  }
  let initiativeAdded = 0;
  if (wantInitiative) {
    // Agrupada por tipo de monstro (input.grouped === false desliga):
    // um total só pros iguais, como manda a regra de monstros idênticos.
    const groupTotals = {};
    for (const inst of instances) {
      const key = inst.monster.en || inst.monster.name;
      if (!(key in groupTotals) || (input && input.grouped === false)) {
        groupTotals[key] = rollD20() + inst.monster.initiativeBonus;
      }
      insertEntry(ini, normalizeEntry({ id: newId('ini'), kind: 'manual', refId: null,
        name: inst.name, bonus: inst.monster.initiativeBonus,
        total: groupTotals[key], secret: hidden,
        groupId: 'grp:' + key, groupName: inst.monster.name,
        legendaryMax: inst.monster.legendaryMax || 0,
        lair: !!inst.monster.lair }));
      initiativeAdded++;
    }
    refreshPosted(ini);
  }
  return { ok: true, encounter, tokens: tokenResult, initiativeAdded,
    hidden, initiative: ini };
}

module.exports = { LIMITS, CONDITIONS, XP_BUDGET, CR_XP, ensureGm, isGm,
  normalizeEntry, recordCombat, combatSummary, refreshPosted,
  gmView, revealedView,
  saveNote, noteAction, saveNpc, npcAction, addSecretRoll, partyAction,
  initiativeAction, startEncounter, rollRemaining, cancelEncounter,
  pendingRequests, answerEncounter, displayOrder,
  normalizeCr, encounterCalc, sanitizeEncounter, saveEncounter,
  encounterAction, deployEncounter };
