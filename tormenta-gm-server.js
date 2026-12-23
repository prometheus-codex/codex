// CODEX — Escudo do mestre de Tormenta 20: segredos por campanha
// (notas, NPCs/monstros com PV/PM/Defesa/ataques, iniciativa, rolagens
// secretas e dano/cura no grupo T20), separados do Escudo D&D
// (campaign.t20Gm, sem tocar em gmNotes/gmNpcs/gmInitiative).
//
// Permissões (reaproveita as existentes, sem mecanismo novo):
// - Só o dono da campanha ou ADM abre o escudo: mapServer.isOwner
//   (isOwner já inclui user.isAdmin — ADM livre e discreto, igual ao D&D).
// - A senha do escudo é a MESMA do Escudo D&D (campaign.gmPasswordHash +
//   POST /api/gm/unlock + token gmToken). O mapa de desbloqueios mora no
//   closure do server.js, então o server.js precisa passar a função
//   gmShieldLocked(camp, user, token) no ctx (ver contrato no fim).
//   Sem essa função e com senha definida, este módulo FALHA FECHADO
//   (423) para não vazar segredo — ADM continua livre, como no D&D.
// - Jogador comum (canAccess) só recebe GET /api/tormenta-gm/revealed:
//   notas/NPCs revelados filtrados (sem PV/PM/Defesa/ataques exatos,
//   sem notas secretas) e a iniciativa só depois de postada, com
//   participante secreto como "Criatura oculta".
// - Rolagens secretas moram em campaign.t20Gm.secretRolls, nunca em
//   state.rolls: não entram no feed nem no histórico dos jogadores.
//
// Conteúdo: só números e texto que o próprio mestre escreve. Nada de
// texto de livro.
'use strict';

const LIMITS = { notes: 200, npcs: 200, secretRolls: 200, initiative: 100,
  attacksPerNpc: 12 };

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const newId = prefix =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const d20 = () => 1 + Math.floor(Math.random() * 20);
const signed = n => (n >= 0 ? '+' : '') + n;

// Parser de dados próprio (fallback isolado; o server.js passa o
// rollExpr dele no ctx e é esse que vale em produção). Mesmo formato:
// 2d6+3, 1d8+1d6+5. Retorna { dice, bonus, total } ou null.
function rollExprFallback(expr) {
  const clean = String(expr || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return null;
  const terms = clean.match(/[+-]?(\d*d\d+|\d+)/g) || [];
  if (!terms.some(t => t.includes('d'))) return null;
  const dice = []; let bonus = 0, total = 0;
  for (const t of terms) {
    const sign = t.startsWith('-') ? -1 : 1;
    const body = t.replace(/^[+-]/, '');
    const dm = body.match(/^(\d*)d(\d+)$/);
    if (dm) {
      const n = Math.min(100, parseInt(dm[1] || '1', 10));
      const sides = parseInt(dm[2], 10);
      if (sides < 2 || sides > 1000) return null;
      for (let i = 0; i < n; i++) {
        const v = 1 + Math.floor(Math.random() * sides);
        dice.push(sign * v); total += sign * v;
      }
    } else { const v = sign * parseInt(body, 10); bonus += v; total += v; }
  }
  return { dice, bonus, total };
}

function createTormentaGm(ctx) {
  // ctx: { state: () => state, send, saveSoon, mapServer, rollExpr,
  //        gmShieldLocked, derived?, broadcast? }
  const rollExpr = typeof ctx.rollExpr === 'function'
    ? ctx.rollExpr : rollExprFallback;

  // Garante o estado do escudo T20 sem tocar em dados existentes
  // (nem nos campos do Escudo D&D).
  function ensure(campaign) {
    if (!campaign.t20Gm || typeof campaign.t20Gm !== 'object' ||
        Array.isArray(campaign.t20Gm)) campaign.t20Gm = {};
    const g = campaign.t20Gm;
    if (!Array.isArray(g.notes)) g.notes = [];
    if (!Array.isArray(g.npcs)) g.npcs = [];
    if (!Array.isArray(g.secretRolls)) g.secretRolls = [];
    if (!g.initiative || typeof g.initiative !== 'object') {
      g.initiative = { entries: [], turnIndex: 0, round: 1, posted: null };
    }
    if (!Array.isArray(g.initiative.entries)) g.initiative.entries = [];
    g.initiative.turnIndex = int(g.initiative.turnIndex, 0, 0, 10000);
    g.initiative.round = int(g.initiative.round, 1, 1, 10000);
    if (!g.initiative.posted || typeof g.initiative.posted !== 'object') {
      g.initiative.posted = null;
    }
    return g;
  }
  function isGm(campaign, user) { return ctx.mapServer.isOwner(campaign, user); }
  // Mesma regra do server.js: sem senha ou ADM = livre; com senha,
  // só com token válido. Sem gmShieldLocked no ctx, falha fechado.
  function locked(campaign, user, token) {
    if (!campaign.gmPasswordHash || user.isAdmin) return false;
    if (typeof ctx.gmShieldLocked !== 'function') return true;
    return !!ctx.gmShieldLocked(campaign, user, token);
  }

  // ---------- Grupo T20: fichas ligadas a esta campanha ----------
  // Ficha T20 guarda data.campaignId (tormenta-server). Derivados vêm
  // de ctx.derived (tormenta.derived) quando o server.js passa; sem
  // ele, usa os manuais/atuais da ficha (nunca inventa PV/PM máximo).
  function partySheets(state, campaign) {
    return (state.tormentaSheets || [])
      .filter(s => s.data && s.data.campaignId === campaign.id);
  }
  function initiativeBonusOf(data) {
    const trained = (data.trained || []).includes('Iniciativa');
    const trainedBonus = data.level >= 15 ? 6 : data.level >= 7 ? 4 : 2;
    return Math.floor((data.level || 1) / 2) +
      ((data.attributes || {}).des || 0) +
      (trained ? trainedBonus : 0) +
      int((data.skillOther || {})['Iniciativa'], 0, -30, 60);
  }
  function partySummary(state, campaign) {
    return partySheets(state, campaign).map(s => {
      const d = s.data;
      const der = typeof ctx.derived === 'function' ? ctx.derived(d) : null;
      const owner = (state.users || []).find(u => u.id === s.ownerId);
      return {
        sheetId: s.id, name: d.name,
        ownerName: owner ? (owner.displayName || owner.username || '') : '',
        race: d.race || '', className: d.className || '', level: d.level || 1,
        hpCur: d.hpCur, hpMax: der ? der.hpMax : (d.hpMaxManual != null ? d.hpMaxManual : d.hpCur),
        pmCur: d.pmCur, pmMax: der ? der.pmMax : (d.pmMaxManual != null ? d.pmMaxManual : d.pmCur),
        defense: der ? der.defense
          : 10 + ((d.attributes || {}).des || 0) + (d.armorBonus || 0) +
            (d.shieldBonus || 0) + (d.defenseOther || 0),
        initiativeBonus: initiativeBonusOf(d)
      };
    });
  }

  // ---------- Visões ----------
  // Completa: SÓ para o mestre (quem chama confere isGm + unlock antes).
  function gmView(state, campaign) {
    const g = ensure(campaign);
    return {
      campaignId: campaign.id, campaignName: campaign.name,
      system: 'tormenta20',
      notes: g.notes, npcs: g.npcs,
      secretRolls: g.secretRolls.slice().reverse(),
      initiative: g.initiative,
      party: partySummary(state, campaign),
      passwordSet: !!campaign.gmPasswordHash
    };
  }
  // O que os jogadores veem: só revelado, e filtrado.
  function revealedView(campaign) {
    const g = ensure(campaign);
    const notes = g.notes.filter(n => n.revealed)
      .map(n => ({ id: n.id, title: n.title, text: n.text,
        revealedAt: n.revealedAt || null }));
    const npcs = g.npcs.filter(n => n.revealed).map(n => ({
      id: n.id, name: n.name, description: n.publicNotes || '',
      status: n.hpCur <= 0 ? 'caído' : n.hpCur < n.hpMax ? 'ferido' : 'ileso',
      revealedAt: n.revealedAt || null
    }));
    const posted = g.initiative.posted;
    const initiative = posted ? {
      round: posted.round, postedAt: posted.postedAt,
      entries: (posted.entries || []).map(e => e.secret
        ? { name: 'Criatura oculta', total: null, current: !!e.current }
        : { name: e.name, total: e.total, current: !!e.current })
    } : null;
    return { campaignId: campaign.id, campaignName: campaign.name,
      system: 'tormenta20', notes, npcs, initiative };
  }

  // ---------- Notas secretas ----------
  function saveNote(campaign, input) {
    const g = ensure(campaign);
    const title = str(input && input.title, 120).trim();
    const text = str(input && input.text, 20000);
    if (!title && !text.trim()) {
      return { error: 'Escreva um título ou o texto da nota.', code: 400 };
    }
    let note = input && input.id
      ? g.notes.find(n => n.id === String(input.id)) : null;
    if (input && input.id && !note) {
      return { error: 'Nota não encontrada.', code: 404 };
    }
    if (!note) {
      if (g.notes.length >= LIMITS.notes) {
        return { error: 'Limite de notas secretas.', code: 400 };
      }
      note = { id: newId('tgn'), revealed: false, revealedAt: null,
        createdAt: new Date().toISOString() };
      g.notes.push(note);
    }
    note.title = title || 'Sem título';
    note.text = text;
    note.updatedAt = new Date().toISOString();
    return { note };
  }
  function noteAction(campaign, action, id) {
    const g = ensure(campaign);
    const note = g.notes.find(n => n.id === String(id || ''));
    if (!note) return { error: 'Nota não encontrada.', code: 404 };
    if (action === 'delete') {
      g.notes = g.notes.filter(n => n.id !== note.id);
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
  function sanitizeAttacks(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, LIMITS.attacksPerNpc)
      .filter(a => a && str(a.name, 80).trim())
      .map(a => ({
        name: str(a.name, 80).trim(),
        bonus: int(a.bonus, 0, -30, 90),
        damage: str(a.damage, 40).trim() || '1d6',
        damageBonus: int(a.damageBonus, 0, -30, 90),
        crit: str(a.crit, 20).trim() || '20/x2',
        range: str(a.range, 40).trim(),
        notes: str(a.notes, 300)
      }));
  }
  function sanitizeNpc(input, existing) {
    const base = existing || {};
    const pick = (key, def, min, max) => int(
      input && input[key] != null ? input[key] : base[key], def, min, max);
    const hpMax = pick('hpMax', 10, 1, 99999);
    const pmMax = pick('pmMax', 0, 0, 9999);
    return {
      id: base.id || newId('tnpc'),
      name: str(input && input.name != null ? input.name : base.name, 80).trim() ||
        'NPC sem nome',
      // Rótulo livre do mestre (ex.: "ameaça", nível, papel na cena).
      label: str(input && input.label != null ? input.label : base.label, 60).trim(),
      hpMax, hpCur: Math.min(hpMax, pick('hpCur', hpMax, -999, 99999)),
      pmMax, pmCur: Math.max(0, Math.min(pmMax, pick('pmCur', pmMax, 0, 9999))),
      defense: pick('defense', 10, 0, 80),
      initiativeBonus: pick('initiativeBonus', 0, -20, 60),
      attacks: input && Array.isArray(input.attacks)
        ? sanitizeAttacks(input.attacks) : sanitizeAttacks(base.attacks),
      notes: str(input && input.notes != null ? input.notes : base.notes, 20000),
      publicNotes: str(input && input.publicNotes != null
        ? input.publicNotes : base.publicNotes, 4000),
      revealed: !!base.revealed,
      revealedAt: base.revealedAt || null,
      createdAt: base.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }
  function saveNpc(campaign, input) {
    const g = ensure(campaign);
    const existing = input && input.id
      ? g.npcs.find(n => n.id === String(input.id)) : null;
    if (input && input.id && !existing) {
      return { error: 'NPC não encontrado.', code: 404 };
    }
    if (!existing && g.npcs.length >= LIMITS.npcs) {
      return { error: 'Limite de NPCs secretos.', code: 400 };
    }
    const npc = sanitizeNpc(input || {}, existing);
    if (existing) Object.assign(existing, npc);
    else g.npcs.push(npc);
    return { npc: existing || npc };
  }
  // action: delete | reveal | hide | damage | heal | pmSpend | pmRestore
  //         | healFull | restoreFull | hp (amount com sinal, legado D&D)
  function npcAction(campaign, action, id, amount) {
    const g = ensure(campaign);
    const npc = g.npcs.find(n => n.id === String(id || ''));
    if (!npc) return { error: 'NPC não encontrado.', code: 404 };
    const amt = Math.abs(int(amount, 0, -99999, 99999));
    if (action === 'delete') {
      g.npcs = g.npcs.filter(n => n.id !== npc.id);
      return { ok: true };
    }
    if (action === 'reveal' || action === 'hide') {
      npc.revealed = action === 'reveal';
      npc.revealedAt = npc.revealed ? new Date().toISOString() : null;
    } else if (action === 'damage' || action === 'heal' || action === 'hp') {
      if (action !== 'hp' && !amt) {
        return { error: 'Informe a quantidade de dano/cura.', code: 400 };
      }
      const delta = action === 'damage' ? -amt
        : action === 'heal' ? amt : int(amount, 0, -99999, 99999);
      npc.hpCur = Math.max(-999, Math.min(npc.hpMax, npc.hpCur + delta));
    } else if (action === 'pmSpend' || action === 'pmRestore') {
      if (!amt) return { error: 'Informe a quantidade de PM.', code: 400 };
      npc.pmCur = Math.max(0, Math.min(npc.pmMax,
        npc.pmCur + (action === 'pmSpend' ? -amt : amt)));
    } else if (action === 'healFull') npc.hpCur = npc.hpMax;
    else if (action === 'restoreFull') { npc.hpCur = npc.hpMax; npc.pmCur = npc.pmMax; }
    else return { error: 'Ação de NPC desconhecida.', code: 400 };
    npc.updatedAt = new Date().toISOString();
    return { npc };
  }

  // ---------- Rolagens secretas ----------
  function addSecretRoll(campaign, roll) {
    const g = ensure(campaign);
    const entry = {
      id: newId('tsr'),
      label: str(roll.label, 100) || 'Rolagem secreta',
      characterName: str(roll.characterName, 80),
      detail: str(roll.detail, 300),
      total: roll.total, crit: !!roll.crit, fumble: !!roll.fumble,
      at: new Date().toISOString()
    };
    g.secretRolls.push(entry);
    if (g.secretRolls.length > LIMITS.secretRolls) {
      g.secretRolls = g.secretRolls.slice(-LIMITS.secretRolls);
    }
    return entry;
  }
  // Margem de ameaça do ataque ("19/x2" → 19; sem número válido → 20).
  function critMinOf(crit) {
    const m = String(crit || '').match(/(\d{1,2})/);
    const n = m ? parseInt(m[1], 10) : 20;
    return n >= 2 && n <= 20 ? n : 20;
  }
  function secretRoll(state, campaign, me, body) {
    const g = ensure(campaign);
    let label = str(body.label, 100).trim() || 'Rolagem secreta';
    let characterName = str(body.characterName, 80) || me.username || '';
    let detail = '', total = 0, dice = [], crit = false, fumble = false;

    // Ataque/dano de um NPC do escudo: bônus e dano saem do NPC salvo,
    // nunca do cliente (o cliente só aponta npcId + attackIndex).
    if (body.npcId) {
      const npc = g.npcs.find(n => n.id === String(body.npcId));
      if (!npc) return { error: 'NPC não encontrado.', code: 404 };
      const atk = (npc.attacks || [])[int(body.attackIndex, 0, 0, 99)];
      if (!atk) return { error: 'Ataque do NPC não encontrado.', code: 404 };
      characterName = npc.name;
      if (body.kind === 'damage') {
        const expr = atk.damage +
          (atk.damageBonus ? signed(atk.damageBonus) : '');
        const r = rollExpr(expr);
        if (!r) return { error: 'Expressão de dano inválida no NPC: ' + expr, code: 400 };
        dice = r.dice; total = r.total;
        label = body.label ? label : 'Dano — ' + atk.name;
        detail = expr + ' → [' + dice.join(', ') + ']' +
          (r.bonus ? signed(r.bonus) : '');
      } else {
        const die = d20();
        dice = [die]; total = die + atk.bonus;
        crit = die >= critMinOf(atk.crit); fumble = die === 1;
        label = body.label ? label : atk.name;
        detail = 'd20 [' + die + ']' + signed(atk.bonus) +
          (crit ? ' — CRÍTICO' : fumble ? ' — FALHA NATURAL' : '');
      }
    } else if (body.expr) {
      const expr = str(body.expr, 60).trim();
      const r = rollExpr(expr);
      if (!r) return { error: 'Expressão inválida. Ex.: 2d6+3', code: 400 };
      dice = r.dice; total = r.total;
      detail = expr + ' → [' + dice.join(', ') + ']' +
        (r.bonus ? signed(r.bonus) : '');
    } else {
      const bonus = int(body.bonus, 0, -60, 120);
      const die = d20();
      dice = [die]; total = die + bonus;
      crit = die === 20; fumble = die === 1;
      detail = 'd20 [' + die + ']' + (bonus ? signed(bonus) : '') +
        (crit ? ' — CRÍTICO' : fumble ? ' — FALHA NATURAL' : '');
    }
    const roll = addSecretRoll(campaign,
      { label, characterName, detail, total, crit, fumble });
    return { roll, dice, total, detail, crit, fumble, secret: true };
  }

  // ---------- Dano/cura/PM no grupo T20 ----------
  // Só fichas T20 ligadas a ESTA campanha são tocadas, mesmo se vier
  // sheetId de fora. Sem sheetIds, vale pro grupo ligado inteiro.
  function partyAction(state, campaign, input) {
    const linked = partySheets(state, campaign);
    const wanted = Array.isArray(input && input.sheetIds) && input.sheetIds.length
      ? linked.filter(s => input.sheetIds.map(Number).includes(s.id))
      : linked;
    if (!wanted.length) {
      return { error: 'Nenhuma ficha de Tormenta 20 ligada a esta campanha selecionada.', code: 400 };
    }
    const action = input && input.action;
    if (!['damage', 'heal', 'pmSpend', 'pmRestore'].includes(action)) {
      return { error: 'Ação de grupo desconhecida.', code: 400 };
    }
    const amount = Math.abs(int(input.amount, 0, -99999, 99999));
    if (!amount) return { error: 'Informe a quantidade.', code: 400 };
    const results = wanted.map(s => {
      const d = s.data;
      const der = typeof ctx.derived === 'function' ? ctx.derived(d) : null;
      const hpMax = der ? der.hpMax
        : (d.hpMaxManual != null ? d.hpMaxManual : d.hpCur);
      const pmMax = der ? der.pmMax
        : (d.pmMaxManual != null ? d.pmMaxManual : d.pmCur);
      if (action === 'damage') d.hpCur = Math.max(-99, d.hpCur - amount);
      if (action === 'heal') d.hpCur = Math.min(hpMax, d.hpCur + amount);
      if (action === 'pmSpend') d.pmCur = Math.max(0, d.pmCur - amount);
      if (action === 'pmRestore') d.pmCur = Math.min(pmMax, d.pmCur + amount);
      s.updatedAt = new Date().toISOString();
      return { sheetId: s.id, name: d.name, hpCur: d.hpCur, hpMax,
        pmCur: d.pmCur, pmMax };
    });
    return { action, amount, results, party: partySummary(state, campaign) };
  }

  // ---------- Iniciativa da cena ----------
  function iniCmp(a, b) {
    return (b.total - a.total) || (b.bonus - a.bonus) ||
      a.name.localeCompare(b.name);
  }
  function displayOrder(ini) {
    if (!ini.entries.length) return [];
    const i = Math.min(ini.turnIndex, ini.entries.length - 1);
    return ini.entries.slice(i).concat(ini.entries.slice(0, i));
  }
  function keepCurrent(ini, id) {
    const i = ini.entries.findIndex(e => e.id === id);
    ini.turnIndex = i >= 0 ? i : 0;
  }
  function insertEntry(ini, entry) {
    const cur = ini.entries[ini.turnIndex]
      ? ini.entries[ini.turnIndex].id : null;
    let pos = ini.entries.findIndex(e => iniCmp(entry, e) < 0);
    if (pos < 0) pos = ini.entries.length;
    ini.entries.splice(pos, 0, entry);
    if (cur) keepCurrent(ini, cur);
    return entry;
  }

  // action: build | add | update | remove | sort | next | prev |
  //         post | unpost | clear
  function initiativeAction(state, campaign, input) {
    const g = ensure(campaign);
    const ini = g.initiative;
    const action = input && input.action;
    if (action === 'build') {
      // Grupo T20 ligado + NPCs vivos do escudo (secreto se não revelado).
      const entries = [];
      for (const p of partySummary(state, campaign)) {
        entries.push({ id: newId('tini'), kind: 'sheet', refId: p.sheetId,
          name: p.name, bonus: p.initiativeBonus,
          total: d20() + p.initiativeBonus, secret: false });
      }
      if (input.includeNpcs !== false) {
        for (const n of g.npcs) {
          if (n.hpCur <= 0) continue;
          entries.push({ id: newId('tini'), kind: 'npc', refId: n.id,
            name: n.name, bonus: n.initiativeBonus,
            total: d20() + n.initiativeBonus, secret: !n.revealed });
        }
      }
      ini.entries = entries.slice(0, LIMITS.initiative).sort(iniCmp);
      ini.turnIndex = 0; ini.round = 1; ini.posted = null;
      return { initiative: ini };
    }
    if (action === 'add') {
      if (ini.entries.length >= LIMITS.initiative) {
        return { error: 'Limite de iniciativa.', code: 400 };
      }
      let kind = 'manual', refId = null,
        name = str(input.name, 80).trim(),
        bonus = int(input.bonus, 0, -20, 60), secret = !!input.secret;
      if (input.kind === 'npc') {
        const n = g.npcs.find(x => x.id === String(input.refId || ''));
        if (!n) return { error: 'NPC não encontrado.', code: 404 };
        kind = 'npc'; refId = n.id; name = name || n.name;
        if (input.bonus == null) bonus = n.initiativeBonus;
        if (input.secret == null) secret = !n.revealed;
      } else if (input.kind === 'sheet') {
        const p = partySummary(state, campaign)
          .find(x => x.sheetId === Number(input.refId));
        if (!p) {
          return { error: 'Ficha não está ligada a esta campanha.', code: 404 };
        }
        kind = 'sheet'; refId = p.sheetId; name = name || p.name;
        if (input.bonus == null) bonus = p.initiativeBonus;
        secret = false;
      }
      if (refId != null &&
          ini.entries.some(e => e.kind === kind && e.refId === refId)) {
        return { error: 'Esse participante já está na iniciativa.', code: 400 };
      }
      const entry = { id: newId('tini'), kind, refId,
        name: name || 'Sem nome', bonus,
        total: input.total != null && input.total !== ''
          ? int(input.total, 0, -50, 150) : d20() + bonus,
        secret };
      insertEntry(ini, entry);
      return { initiative: ini, entry };
    }
    if (action === 'update') {
      const e = ini.entries.find(x => x.id === String(input.id || ''));
      if (!e) return { error: 'Participante não encontrado.', code: 404 };
      if (input.name != null) e.name = str(input.name, 80).trim() || e.name;
      if (input.total != null && input.total !== '') {
        e.total = int(input.total, e.total, -50, 150);
      }
      if (input.bonus != null && input.bonus !== '') {
        e.bonus = int(input.bonus, e.bonus, -20, 60);
      }
      if (input.secret != null && e.kind !== 'sheet') e.secret = !!input.secret;
      return { initiative: ini, entry: e };
    }
    if (action === 'remove') {
      const cur = ini.entries[ini.turnIndex]
        ? ini.entries[ini.turnIndex].id : null;
      ini.entries = ini.entries.filter(e => e.id !== String(input.id || ''));
      keepCurrent(ini, cur === String(input.id || '') ? null : cur);
      return { initiative: ini };
    }
    if (action === 'sort') {
      const cur = ini.entries[ini.turnIndex]
        ? ini.entries[ini.turnIndex].id : null;
      ini.entries.sort(iniCmp);
      keepCurrent(ini, cur);
      return { initiative: ini };
    }
    if (action === 'next' || action === 'prev') {
      if (!ini.entries.length) return { error: 'Iniciativa vazia.', code: 400 };
      if (action === 'next') {
        ini.turnIndex++;
        if (ini.turnIndex >= ini.entries.length) {
          ini.turnIndex = 0; ini.round++;
        }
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
      if (!ini.entries.length) {
        return { error: 'Monte a iniciativa antes de postar.', code: 400 };
      }
      ini.posted = {
        round: ini.round, postedAt: new Date().toISOString(),
        entries: displayOrder(ini).map((e, i) => ({
          name: e.name, total: e.total, secret: !!e.secret, current: i === 0 }))
      };
      return { initiative: ini, posted: ini.posted };
    }
    if (action === 'unpost') { ini.posted = null; return { initiative: ini }; }
    if (action === 'clear') {
      ini.entries = []; ini.turnIndex = 0; ini.round = 1; ini.posted = null;
      return { initiative: ini };
    }
    return { error: 'Ação de iniciativa desconhecida.', code: 400 };
  }

  // ---------- Rotas /api/tormenta-gm/* ----------
  // ATENÇÃO à ordem no server.js: chamar ANTES de tormenta.handle,
  // porque ele captura todo '/api/tormenta*' e responde 404 no resto.
  async function handle(req, res, p, url, body, me) {
    if (!p.startsWith('/api/tormenta-gm')) return false;
    const state = ctx.state();
    const send = ctx.send;
    body = body || {};
    const campId = req.method === 'GET'
      ? parseInt(url.searchParams.get('campaignId') || '0', 10)
      : body.campaignId;
    const camp = (state.campaigns || []).find(c => c.id === campId);
    if (!camp || !ctx.mapServer.canAccess(camp, me)) {
      send(res, 403, { error: 'Sem acesso a esta campanha.' });
      return true;
    }
    // Jogador comum: só o revelado filtrado.
    if (p === '/api/tormenta-gm/revealed' && req.method === 'GET') {
      send(res, 200, revealedView(camp));
      return true;
    }
    if (!isGm(camp, me)) {
      send(res, 403, { error: 'Só o mestre/admin abre o escudo desta campanha.' });
      return true;
    }
    const token = req.method === 'GET'
      ? url.searchParams.get('gmToken') : body.gmToken;
    if (locked(camp, me, token)) {
      send(res, 423, { error: 'Escudo protegido por senha.', locked: true,
        passwordSet: true, campaignName: camp.name });
      return true;
    }
    if (p === '/api/tormenta-gm' && req.method === 'GET') {
      send(res, 200, gmView(state, camp));
      return true;
    }
    if (req.method === 'POST') {
      let r = null;
      if (p === '/api/tormenta-gm/notes') {
        r = body.action ? noteAction(camp, body.action, body.id)
          : saveNote(camp, body.note || body);
      } else if (p === '/api/tormenta-gm/npcs') {
        r = body.action ? npcAction(camp, body.action, body.id, body.amount)
          : saveNpc(camp, body.npc || body);
      } else if (p === '/api/tormenta-gm/roll') {
        r = secretRoll(state, camp, me, body);
      } else if (p === '/api/tormenta-gm/party') {
        r = partyAction(state, camp, body);
      } else if (p === '/api/tormenta-gm/initiative') {
        r = initiativeAction(state, camp, body);
      }
      if (r) {
        if (r.error) { send(res, r.code || 400, { error: r.error }); return true; }
        await ctx.saveSoon();
        // Avisa quem está olhando o revelado (revelar/postar/dano no
        // grupo); o payload não leva segredo nenhum, só o campaignId.
        if (typeof ctx.broadcast === 'function') {
          ctx.broadcast('t20-gm', { campaignId: camp.id });
        }
        send(res, 200, r);
        return true;
      }
    }
    send(res, 404, { error: 'Rota do escudo de Tormenta 20 não encontrada.' });
    return true;
  }

  return { handle, ensure, isGm, locked, gmView, revealedView,
    saveNote, noteAction, saveNpc, npcAction, secretRoll, partyAction,
    initiativeAction, partySummary, displayOrder, LIMITS };
}

module.exports = { createTormentaGm, rollExprFallback, LIMITS };

// ================= Contrato de integração (server.js) =================
// 1) require + criação (DEPOIS de `tormenta`, pra passar derived dele;
//    gmShieldLocked é function declaration hoisted, pode referenciar):
//      const { createTormentaGm } = require('./tormenta-gm-server');
//      const tormentaGm = createTormentaGm({ state: () => state, send,
//        saveSoon, mapServer, rollExpr, gmShieldLocked,
//        derived: d => tormenta.derived(d),
//        broadcast: (t, d) => leva3.broadcast(t, d) });
// 2) Rota: ANTES de `if (tormenta.handle(...)) return;` (ele captura
//    todo /api/tormenta* e 404 no resto), depois do needAuth():
//      if (tormentaGm.handle(req, res, p, url, body, me)) return;
// 3) Unlock: nenhum endpoint novo — o cliente usa o POST /api/gm/unlock
//    existente (mesma senha/token gmToken do Escudo D&D).
// 4) Opcional: somar '/api/tormenta-gm/revealed' ao isAutoPoll() pra
//    poll do revelado não segurar presença/escudo.
// 5) Cliente: <script src="/t20-gm.js"> depois de app.js/gm.js e
//    T20GM.render(container, campaignId) na aba Campanhas/T20.
