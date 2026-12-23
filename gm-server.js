// CODEX — área do mestre: segredos por campanha.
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
  if (!Array.isArray(campaign.gmSecretRolls)) campaign.gmSecretRolls = [];
  if (!campaign.gmInitiative || typeof campaign.gmInitiative !== 'object') {
    campaign.gmInitiative = { entries: [], turnIndex: 0, round: 1 };
  }
  if (!Array.isArray(campaign.gmInitiative.entries)) campaign.gmInitiative.entries = [];
  campaign.gmInitiative.turnIndex = num(campaign.gmInitiative.turnIndex, 0, 0, 10000);
  campaign.gmInitiative.round = num(campaign.gmInitiative.round, 1, 1, 10000);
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
        className: ch.className, level: ch.level,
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
  return {
    campaignId: campaign.id, campaignName: campaign.name,
    notes: campaign.gmNotes, npcs: campaign.gmNpcs,
    secretRolls: campaign.gmSecretRolls.slice().reverse(),
    initiative: campaign.gmInitiative,
    party: partySummary(campaign, characters, users),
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
  return { campaignId: campaign.id, campaignName: campaign.name, notes, npcs };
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

// ---------- Iniciativa da cena (só o mestre vê) ----------
function sortInitiative(campaign) {
  const ini = campaign.gmInitiative;
  ini.entries.sort((a, b) => (b.total - a.total) || (b.bonus - a.bonus) || a.name.localeCompare(b.name));
  if (ini.turnIndex >= ini.entries.length) ini.turnIndex = 0;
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
    ini.entries = entries.slice(0, LIMITS.initiative);
    ini.turnIndex = 0; ini.round = 1;
    sortInitiative(campaign);
    return { initiative: ini };
  }
  if (action === 'add') {
    if (ini.entries.length >= LIMITS.initiative) return { error: 'Limite de iniciativa.', code: 400 };
    const bonus = num(input.bonus, 0, -10, 30);
    ini.entries.push({ id: newId('ini'), kind: 'manual', refId: null,
      name: str(input.name, 80).trim() || 'Sem nome', bonus,
      total: input.total != null ? num(input.total, 0, -50, 100) : rollD20() + bonus,
      secret: !!input.secret });
    sortInitiative(campaign);
    return { initiative: ini };
  }
  if (action === 'remove') {
    ini.entries = ini.entries.filter(e => e.id !== String(input.id || ''));
    sortInitiative(campaign);
    return { initiative: ini };
  }
  if (action === 'next') {
    if (!ini.entries.length) return { error: 'Iniciativa vazia.', code: 400 };
    ini.turnIndex++;
    if (ini.turnIndex >= ini.entries.length) { ini.turnIndex = 0; ini.round++; }
    return { initiative: ini };
  }
  if (action === 'clear') {
    ini.entries = []; ini.turnIndex = 0; ini.round = 1;
    return { initiative: ini };
  }
  return { error: 'Ação de iniciativa desconhecida.', code: 400 };
}

module.exports = { LIMITS, CONDITIONS, ensureGm, isGm, gmView, revealedView,
  saveNote, noteAction, saveNpc, npcAction, addSecretRoll, partyAction, initiativeAction };
