// CODEX — modo Tormenta 20 (servidor): fichas próprias de Tormenta 20,
// separadas das fichas de D&D 2024 (state.tormentaSheets), com rolagens
// no padrão do sistema (1d20 + metade do nível + atributo + treino) e
// conjuração gastando PM. Campanhas, mapa e chat são os mesmos do site:
// a rolagem/conjuração cai no feed da campanha escolhida (state.rolls),
// com as mesmas permissões de acesso de sempre.
//
// Conteúdo: só números de regra e nomes; descrições são resumos próprios
// escritos no cliente (public/tormenta.js). Nada de texto de livro.
'use strict';

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));

// Atributos do Tormenta 20 (Edição Jogo do Ano): o valor já é o
// modificador (0 = média humana; compra de pontos de -1 a 4 na criação).
const ATTRS = ['for', 'des', 'con', 'int', 'sab', 'car'];
// As 29 perícias e o atributo de cada uma.
const SKILLS = {
  'Acrobacia': 'des', 'Adestramento': 'car', 'Atletismo': 'for',
  'Atuação': 'car', 'Cavalgar': 'des', 'Conhecimento': 'int',
  'Cura': 'sab', 'Diplomacia': 'car', 'Enganação': 'car',
  'Fortitude': 'con', 'Furtividade': 'des', 'Guerra': 'int',
  'Iniciativa': 'des', 'Intimidação': 'car', 'Intuição': 'sab',
  'Investigação': 'int', 'Jogatina': 'car', 'Ladinagem': 'des',
  'Luta': 'for', 'Misticismo': 'int', 'Nobreza': 'int',
  'Ofício': 'int', 'Percepção': 'sab', 'Pilotagem': 'des',
  'Pontaria': 'des', 'Reflexos': 'des', 'Religião': 'sab',
  'Sobrevivência': 'sab', 'Vontade': 'sab'
};
// PV inicial / PV por nível / PM por nível das classes (14 do livro
// básico + Frade, Treinador e Ginete de suplementos) e o atributo-chave
// de magia (null = não conjura pela classe; paladino soma CAR no PM
// pela bênção, inventor não soma atributo-chave). Auditoria 2026-12-23.
const CLASSES = {
  'Arcanista': { hp: 8, hpLevel: 2, pm: 6, key: 'int' },
  'Bárbaro': { hp: 24, hpLevel: 6, pm: 3, key: null },
  'Bardo': { hp: 12, hpLevel: 3, pm: 4, key: 'car' },
  'Bucaneiro': { hp: 16, hpLevel: 4, pm: 3, key: null },
  'Caçador': { hp: 16, hpLevel: 4, pm: 4, key: null },
  'Cavaleiro': { hp: 20, hpLevel: 5, pm: 3, key: null },
  'Clérigo': { hp: 16, hpLevel: 4, pm: 5, key: 'sab' },
  'Druida': { hp: 16, hpLevel: 4, pm: 4, key: 'sab' },
  'Guerreiro': { hp: 20, hpLevel: 5, pm: 3, key: null },
  'Inventor': { hp: 12, hpLevel: 3, pm: 4, key: null },
  'Ladino': { hp: 12, hpLevel: 3, pm: 4, key: null },
  'Lutador': { hp: 20, hpLevel: 5, pm: 3, key: null },
  'Nobre': { hp: 16, hpLevel: 4, pm: 4, key: null },
  'Paladino': { hp: 20, hpLevel: 5, pm: 3, key: 'car' },
  'Frade': { hp: 12, hpLevel: 3, pm: 6, key: 'sab' },
  'Treinador': { hp: 12, hpLevel: 3, pm: 4, key: null },
  'Ginete (variante do Treinador)': { hp: 16, hpLevel: 4, pm: 4, key: null }
};

function trainedBonus(level) {
  return level >= 15 ? 6 : level >= 7 ? 4 : 2;
}
function skillBonus(data, name) {
  const attr = SKILLS[name];
  if (!attr) return null;
  const trained = (data.trained || []).includes(name);
  const other = int((data.skillOther || {})[name], 0, -30, 60);
  return Math.floor(data.level / 2) + (data.attributes[attr] || 0) +
    (trained ? trainedBonus(data.level) : 0) + other;
}
// PV/PM máximos pela classe (o jogador pode sobrescrever na ficha com
// hpMaxManual/pmMaxManual; sem sobrescrita, vale a fórmula).
function derived(data) {
  const hb = data.classHomebrew && data.classHomebrew.name === data.className
    ? data.classHomebrew : null;
  const cls = CLASSES[data.className] || (hb
    ? { hp: hb.hp || 12, hpLevel: hb.hpLevel || 3,
        pm: hb.pm != null ? hb.pm : 3, key: hb.key || null }
    : CLASSES['Guerreiro']);
  const con = data.attributes.con || 0;
  const hpFormula = Math.max(1, cls.hp + con +
    (data.level - 1) * Math.max(1, cls.hpLevel + con));
  const keyAttr = data.keyAttr && ATTRS.includes(data.keyAttr)
    ? data.keyAttr : cls.key;
  const pmFormula = Math.max(0, cls.pm * data.level +
    (keyAttr ? (data.attributes[keyAttr] || 0) : 0) + (data.pmBonus || 0));
  return {
    hpMax: data.hpMaxManual != null ? data.hpMaxManual : hpFormula,
    pmMax: data.pmMaxManual != null ? data.pmMaxManual : pmFormula,
    hpFormula, pmFormula, keyAttr,
    // Armadura pesada não soma Destreza na Defesa (e deslocamento −3m).
    defense: 10 + (data.armorHeavy ? 0 : (data.attributes.des || 0)) +
      (Number(data.armorBonus) || 0) + (Number(data.shieldBonus) || 0) +
      (data.defenseOther || 0),
    spellDc: 10 + Math.floor(data.level / 2) +
      (keyAttr ? (data.attributes[keyAttr] || 0) : 0),
    // Limite de PM por uso/rodada no padrão T20: até o nível do herói
    // (ajustável na ficha p/ poderes que alterem isso).
    pmLimit: Math.max(1, data.level + (data.pmLimitBonus || 0)),
    load: (data.items || []).reduce((n, i) =>
      n + (Number(i.weightKg) || 0) * (i.qty || 0), 0),
    // Carga em espaços: 10 +2 por Força positiva (−1 por negativa).
    loadCapacity: Math.max(0, 10 + ((data.attributes.for || 0) >= 0
      ? (data.attributes.for || 0) * 2 : (data.attributes.for || 0)))
  };
}

function createTormenta(ctx) {
  // ctx: { state: () => state, send, saveSoon, mapServer, rollExpr, broadcast }
  function ensureState(state) {
    if (!Array.isArray(state.tormentaSheets)) state.tormentaSheets = [];
    if (!Array.isArray(state.castRequests)) state.castRequests = [];
    return state;
  }
  function pushRoll(state, roll) {
    state.rolls.push(roll);
    if (state.rolls.length > 8000) state.rolls.splice(0, state.rolls.length - 8000);
    return roll;
  }
  // Idempotência de poder/magia vale com ou sem campanha: o requestId
  // fica registrado no estado (não só na mensagem do feed, que sem
  // campanha nem existe) e clique repetido não gasta PM de novo.
  function castDuplicate(state, me, camp, requestId) {
    if (!requestId) return null;
    const seen = (state.castRequests || []).find(r =>
      r.ownerId === me.id && r.requestId === requestId &&
      (camp ? r.campaignId === camp.id : r.campaignId == null));
    if (seen) return { message: null };
    if (camp) {
      const dup = state.rolls.find(r => r.kind === 'chat' &&
        r.ownerId === me.id && r.campaignId === camp.id &&
        r.castRequestId === requestId);
      if (dup) return { message: dup };
    }
    return null;
  }
  function recordCast(state, me, camp, requestId) {
    if (!requestId) return;
    state.castRequests = Array.isArray(state.castRequests) ? state.castRequests : [];
    state.castRequests.push({ ownerId: me.id, requestId,
      campaignId: camp ? camp.id : null, at: Date.now() });
    if (state.castRequests.length > 2000) {
      state.castRequests.splice(0, state.castRequests.length - 2000);
    }
  }
  function list(v, max, fn) {
    return Array.isArray(v) ? v.slice(0, max).map(fn).filter(Boolean) : [];
  }
  // Categorias de poder do Tormenta 20 (biblioteca/ficha/escolhas):
  // combate, destino, tormenta e arcanismo (a antiga "magia"), mais
  // geral e concedido. Valor desconhecido cai em geral.
  function powerCategory(value) {
  const key = String(value || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (['combate', 'destino', 'tormenta', 'arcanismo', 'geral', 'concedido'].includes(key)) return key;
  if (['magia', 'arcano', 'arcana', 'conjuracao', 'conjurador'].includes(key)) return 'arcanismo';
  if (key.includes('tormenta')) return 'tormenta';
  if (key.includes('destino')) return 'destino';
  if (key.includes('combate')) return 'combate';
  if (key.includes('arcan') || key.includes('magia')) return 'arcanismo';
  if (key.includes('conced')) return 'concedido';
  return 'geral';
  }

  function sanitize(state, me, body, existing) {
    const d = body.data && typeof body.data === 'object' ? body.data : body;
    const name = str(d.name, 80).trim();
    if (!name) return { error: 'Nome do personagem obrigatório.', code: 400 };
    const attributes = {};
    for (const a of ATTRS) {
      attributes[a] = int((d.attributes || {})[a], 0, -5, 15);
    }
    const campaignId = d.campaignId ? parseInt(d.campaignId, 10) : null;
    const camp = campaignId
      ? state.campaigns.find(c => c.id === campaignId) : null;
    const manualOrNull = v => (v == null || v === ''
      ? null : int(v, 0, 0, 9999));
    const hbRaw = d.classHomebrew && typeof d.classHomebrew === 'object'
      ? d.classHomebrew : null;
    const classHomebrew = hbRaw && str(hbRaw.name, 60).trim() ? {
      name: str(hbRaw.name, 60).trim(),
      hp: int(hbRaw.hp, 12, 1, 60), hpLevel: int(hbRaw.hpLevel, 3, 0, 20),
      pm: int(hbRaw.pm, 3, 0, 20),
      key: ATTRS.includes(hbRaw.key) ? hbRaw.key : '',
      fixed: list(hbRaw.fixed, 10, x => SKILLS[str(x, 40)] ? str(x, 40) : null),
      choose: int(hbRaw.choose, 0, 0, 10),
      list: list(hbRaw.list, 29, x => SKILLS[str(x, 40)] ? str(x, 40) : null),
      summary: str(hbRaw.summary, 2000)
    } : null;
    const data = {
      name,
      race: str(d.race, 60),
      className: CLASSES[d.className] ? d.className
        : (classHomebrew && classHomebrew.name === str(d.className, 60).trim()
          ? classHomebrew.name : 'Guerreiro'),
      classHomebrew: classHomebrew &&
        classHomebrew.name === (CLASSES[d.className] ? d.className
          : str(d.className, 60).trim()) ? classHomebrew : null,
      origin: str(d.origin, 80), deity: str(d.deity, 60),
      level: int(d.level, 1, 1, 20),
      attributes,
      trained: list(d.trained, 40, s => SKILLS[str(s, 40)] ? str(s, 40) : null)
        .filter((s, i, a) => a.indexOf(s) === i),
      skillOther: {},
      hpCur: int(d.hpCur, 10, -99, 9999),
      pmCur: int(d.pmCur, 0, -99, 9999),
      hpMaxManual: manualOrNull(d.hpMaxManual),
      pmMaxManual: manualOrNull(d.pmMaxManual),
      pmBonus: int(d.pmBonus, 0, -50, 200),
      armorBonus: int(d.armorBonus, 0, -10, 30),
      armorHeavy: !!d.armorHeavy,
      armorPenalty: int(d.armorPenalty, 0, -30, 0),
      shieldBonus: int(d.shieldBonus, 0, -10, 30),
      defenseOther: int(d.defenseOther, 0, -20, 60),
      size: str(d.size, 30) || 'Médio',
      speed: str(d.speed, 20) || '9m',
      keyAttr: ATTRS.includes(d.keyAttr) ? d.keyAttr : '',
      portraitId: (typeof d.portraitId === 'string' && /^img_[a-zA-Z0-9_-]{6,64}$/.test(d.portraitId)) ? d.portraitId : null,
      description: str(d.description, 2000),
      raceTraits: list(d.raceTraits, 40, x => x && str(x.name, 100).trim() ? {
        name: str(x.name, 100).trim(), description: str(x.description, 2000)
      } : null),
      classFeatures: list(d.classFeatures, 80, x => x && str(x.name, 100).trim() ? {
        name: str(x.name, 100).trim(), level: int(x.level, 1, 1, 20),
        description: str(x.description, 2000)
      } : null),
      originBenefits: list(d.originBenefits, 20, x => str(x, 200).trim() || null),
      // Escolhas obrigatórias de raça/classe/origem/nível (pop-up):
      // objeto limitado de listas de textos.
      progressionChoices: (d.progressionChoices &&
          typeof d.progressionChoices === 'object' &&
          !Array.isArray(d.progressionChoices))
        ? Object.fromEntries(Object.entries(d.progressionChoices).slice(0, 80)
            .map(([k, v]) => [String(k).slice(0, 60),
              Array.isArray(v)
                ? v.slice(0, 40).map(x => String(x).slice(0, 200))
                : [String(v == null ? '' : v).slice(0, 200)]]))
        : {},
      conditions: list(d.conditions, 30, x => str(x, 60).trim() || null)
        .filter((x, i, a) => a.indexOf(x) === i),
      resistances: list(d.resistances, 30, x => str(x, 80).trim() || null),
      vulnerabilities: list(d.vulnerabilities, 30, x => str(x, 80).trim() || null),
      immunities: list(d.immunities, 30, x => str(x, 80).trim() || null),
      pmLimitBonus: int(d.pmLimitBonus, 0, -10, 30),
      tempHp: int(d.tempHp, 0, 0, 9999),
      attacks: list(d.attacks, 30, a => a && str(a.name, 80).trim() ? {
        name: str(a.name, 80).trim(),
        skill: ['Luta', 'Pontaria'].includes(a.skill) ? a.skill : 'Luta',
        bonus: int(a.bonus, 0, -30, 60),
        damage: str(a.damage, 40) || '1d6',
        damageBonus: int(a.damageBonus, 0, -30, 60),
        crit: str(a.crit, 20) || '20/x2',
        range: str(a.range, 40), notes: str(a.notes, 300)
      } : null),
      powers: list(d.powers, 80, p => p && str(p.name, 100).trim() ? {
        name: str(p.name, 100).trim(), kind: powerCategory(p.kind),
        pm: int(p.pm, 0, 0, 99), action: str(p.action, 60),
        prereq: str(p.prereq, 300), description: str(p.description, 2000)
      } : null),
      spells: list(d.spells, 80, s => s && str(s.name, 100).trim() ? {
        name: str(s.name, 100).trim(),
        circle: int(s.circle, 1, 1, 5),
        school: str(s.school, 40), type: str(s.type, 20),
        pm: int(s.pm, 1, 0, 99), action: str(s.action, 60),
        range: str(s.range, 80), duration: str(s.duration, 80),
        target: str(s.target, 160), resistance: str(s.resistance, 120),
        enhancements: list(s.enhancements, 20, x => x && str(x.text || x, 500).trim() ? {
          pm: int(x.pm, 1, 0, 99), text: str(x.text || x, 500).trim()
        } : null),
        description: str(s.description, 2000),
        selectedEnhancements: Array.isArray(s.selectedEnhancements) ? s.selectedEnhancements.slice(0, 20).map(x => int(x, 0, 0, 30)) : []
      } : null),
      items: list(d.items, 120, i => i && str(i.name, 100).trim() ? {
        name: str(i.name, 100).trim(), qty: int(i.qty, 1, 0, 100000),
        kind: str(i.kind, 40), price: str(i.price, 40),
        weight: str(i.weight, 30), weightKg: num(i.weightKg, 0, 0, 10000),
        notes: str(i.notes, 500)
      } : null),
      tibares: int(d.tibares, 0, -1000000, 100000000),
      notes: str(d.notes, 8000),
      // Campanha só guarda se a conta tem acesso a ela (mesma regra do
      // mapa/chat): sem acesso, a ficha fica sem campanha, sem vazar nada.
      campaignId: camp && ctx.mapServer.canAccess(camp, me) ? camp.id : null
    };
    if (d.skillOther && typeof d.skillOther === 'object') {
      for (const name of Object.keys(SKILLS)) {
        const v = int(d.skillOther[name], 0, -30, 60);
        if (v) data.skillOther[name] = v;
      }
    }
    const der = derived(data);
    data.hpCur = Math.min(data.hpCur, der.hpMax);
    data.pmCur = Math.min(data.pmCur, der.pmMax);
    return { sheet: {
      id: existing ? existing.id : state.seq++,
      ownerId: me.id, data, derived: der,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } };
  }
  function view(sheet) {
    // Derivados sempre recalculados na leitura (classe/nível/atributos
    // podem ter mudado numa versão antiga da ficha).
    return Object.assign({}, sheet, { derived: derived(sheet.data) });
  }
  function feedRoll(state, me, sheet, camp, label, detail, total) {
    if (!camp) return null;
    const roll = { id: state.seq++, ownerId: me.id, campaignId: camp.id,
      characterName: sheet.data.name, label: '⚔️ ' + label, detail,
      total, at: new Date().toISOString() };
    pushRoll(state, roll);
    if (ctx.broadcast) ctx.broadcast('roll', { campaignId: camp.id });
    return roll;
  }
  function campOf(state, me, sheet, body) {
    const id = body.campaignId || sheet.data.campaignId;
    if (!id) return null;
    const camp = state.campaigns.find(c => c.id === id);
    return camp && ctx.mapServer.canAccess(camp, me) ? camp : null;
  }
  function roll(state, me, body) {
    ensureState(state);
    const sheet = state.tormentaSheets.find(
      s => s.id === body.sheetId && s.ownerId === me.id);
    if (!sheet) return { error: 'Ficha de Tormenta 20 não encontrada.', code: 404 };
    const d = sheet.data;
    const kind = ['skill', 'attack', 'damage', 'spell', 'power', 'adjust', 'free'].includes(body.kind)
      ? body.kind : 'skill';
    const camp = campOf(state, me, sheet, body);
    let label = str(body.label, 80).trim() || 'Teste';
    let detail = '', total = 0, dice = [], crit = false, fumble = false;

    if (kind === 'damage' || kind === 'free') {
      const expr = str(body.expr, 60).trim();
      const r = ctx.rollExpr(expr);
      if (!r) return { error: 'Expressão inválida. Ex.: 1d8+3', code: 400 };
      dice = r.dice; total = r.total;
      detail = expr + ' → [' + dice.join(', ') + ']' +
        (r.bonus ? (r.bonus > 0 ? '+' : '') + r.bonus : '');
    } else {
      // Teste de perícia/ataque/magia: 1d20 + bônus da perícia.
      // Vantagem/desvantagem rola 2d20 e mantém maior/menor.
      let bonus = int(body.bonus, 0, -30, 90);
      if (kind === 'skill' || kind === 'attack') {
        const sb = skillBonus(d, str(body.skill, 40));
        if (sb == null) return { error: 'Perícia inválida.', code: 400 };
        bonus = sb + int(body.extraBonus, 0, -30, 60);
        if (!body.label) label = str(body.skill, 40);
      }
      dice = [1 + Math.floor(Math.random() * 20)];
      if (body.mode === 'adv' || body.mode === 'dis') {
        dice.push(1 + Math.floor(Math.random() * 20));
      }
      const kept = body.mode === 'adv' ? Math.max(...dice)
        : body.mode === 'dis' ? Math.min(...dice) : dice[0];
      crit = kept === 20; fumble = kept === 1;
      total = kept + bonus;
      detail = 'd20 [' + dice.join(', ') + ']' +
        (bonus ? (bonus > 0 ? '+' : '') + bonus : '') +
        (crit ? ' — CRÍTICO' : fumble ? ' — FALHA NATURAL' : '');
    }

    if (kind === 'adjust') {
      const amount = int(body.amount, 0, -9999, 9999);
      const resource = body.resource === 'pm' ? 'pmCur' : 'hpCur';
      const der0 = derived(d);
      const max = resource === 'pmCur' ? der0.pmMax : der0.hpMax;
      if (resource === 'hpCur' && amount < 0 && d.tempHp > 0) {
        const absorbed = Math.min(d.tempHp, -amount);
        d.tempHp -= absorbed;
        d.hpCur = Math.max(-99, d.hpCur + amount + absorbed);
        detail = 'dano ' + (-amount) + ' (' + absorbed + ' absorvido por PV temporário)';
      } else {
        d[resource] = Math.max(resource === 'hpCur' ? -99 : 0,
          Math.min(max, d[resource] + amount));
        detail = (amount >= 0 ? '+' : '') + amount + ' ' +
          (resource === 'pmCur' ? 'PM' : 'PV');
      }
      total = d[resource];
      label = str(body.label, 80).trim() || (resource === 'pmCur' ? 'PM' : 'PV');
      sheet.updatedAt = new Date().toISOString();
      const postedAdj = feedRoll(state, me, sheet, camp, label, detail, total);
      return { dice, total, detail, crit, fumble, sheet: view(sheet), roll: postedAdj };
    }
    if (kind === 'power') {
      const pmCost = Math.max(0, int(body.pmCost, 0, 0, 99));
      const requestId = str(body.requestId, 80);
      const dupPower = castDuplicate(state, me, camp, requestId);
      if (dupPower) return { duplicate: true, sheet: view(sheet), message: dupPower.message };
      // Ignorar o limite de PM é decisão do mestre/ADM, não do cliente.
      const canIgnorePm = me.isAdmin || (camp && camp.ownerId === me.id);
      if (pmCost > derived(d).pmLimit && !(body.ignorePmLimit && canIgnorePm)) {
        return { error: 'Custo acima do limite de PM por uso (' +
          derived(d).pmLimit + ' no nível ' + d.level + ').', code: 400 };
      }
      if (pmCost > d.pmCur) {
        return { error: 'PM insuficiente (' + d.pmCur + '/' + derived(d).pmMax + ').', code: 400 };
      }
      d.pmCur -= pmCost;
      detail = 'poder usado · −' + pmCost + ' PM';
      total = pmCost;
      let message = null;
      if (camp) {
        message = { id: state.seq++, kind: 'chat', ownerId: me.id,
          campaignId: camp.id, characterName: d.name, username: me.username,
          text: '⚔️ ' + d.name + ' usa ' + label +
            (pmCost ? ' (' + pmCost + ' PM)' : '') +
            (body.summary ? ' — ' + str(body.summary, 500) : ''),
          at: new Date().toISOString(), whisperToId: null,
          whisperToName: '', asNpc: false, npcName: '',
          castRequestId: requestId || undefined };
        pushRoll(state, message);
        if (ctx.broadcast) ctx.broadcast('chat', { campaignId: camp.id });
      }
      recordCast(state, me, camp, requestId);
      sheet.updatedAt = new Date().toISOString();
      return { dice, total, detail, crit, fumble, sheet: view(sheet), message };
    }
    // Conjuração: gasta PM da ficha e posta o cartão no chat da
    // campanha (mesmo fluxo do D&D), sem duplicar em clique repetido.
    let message = null;
    if (kind === 'spell') {
      const pmCost = Math.max(0, int(body.pmCost, 0, 0, 99));
      const requestId = str(body.requestId, 80);
      const dupSpell = castDuplicate(state, me, camp, requestId);
      if (dupSpell) return { duplicate: true, sheet: view(sheet), message: dupSpell.message };
      const canIgnorePm = me.isAdmin || (camp && camp.ownerId === me.id);
      if (pmCost > derived(d).pmLimit && !(body.ignorePmLimit && canIgnorePm)) {
        return { error: 'Custo acima do limite de PM por uso (' +
          derived(d).pmLimit + ' no nível ' + d.level +
          '). Reduza os aprimoramentos.', code: 400 };
      }
      if (pmCost > d.pmCur) {
        return { error: 'PM insuficiente (' + d.pmCur + '/' +
          derived(d).pmMax + ').', code: 400 };
      }
      d.pmCur -= pmCost;
      sheet.updatedAt = new Date().toISOString();
      const der = derived(d);
      if (camp) {
        message = { id: state.seq++, kind: 'chat', ownerId: me.id,
          campaignId: camp.id, characterName: d.name, username: me.username,
          text: '', at: new Date().toISOString(), whisperToId: null,
          whisperToName: '', asNpc: false, npcName: '',
          castRequestId: requestId || undefined,
          spell: { name: label, displayName: label,
            level: int(body.circle, 1, 1, 5), system: 'tormenta20',
            slotUsed: pmCost > 0, slotLevel: pmCost,
            summary: str(body.summary, 500),
            detail: 'Tormenta 20 · ' + pmCost + ' PM gastos' +
              (body.enhancements ? ' · aprimoramentos: ' + str(body.enhancements, 500) : '') +
              (body.school ? ' · ' + str(body.school, 40) : ''),
            damage: str(body.damage, 60), dc: der.spellDc,
            save: '', attackBonus: null, concentration: false } };
        pushRoll(state, message);
        if (ctx.broadcast) ctx.broadcast('chat', { campaignId: camp.id });
      }
      recordCast(state, me, camp, requestId);
      detail += ' · −' + pmCost + ' PM · CD ' + der.spellDc;
    }
    const posted = feedRoll(state, me, sheet, camp, label, detail, total);
    sheet.updatedAt = new Date().toISOString();
    return { dice, total, detail, crit, fumble, sheet: view(sheet),
      roll: posted, message };
  }

  async function handle(req, res, p, url, body, me) {
    if (!p.startsWith('/api/tormenta')) return false;
    const state = ensureState(ctx.state());
    const send = ctx.send;
    if (p === '/api/tormenta' && req.method === 'GET') {
      send(res, 200, { sheets: state.tormentaSheets
        .filter(s => s.ownerId === me.id).map(view) });
      return true;
    }
    if (p === '/api/tormenta' && req.method === 'POST') {
      const existing = body.id
        ? state.tormentaSheets.find(x => x.id === body.id && x.ownerId === me.id)
        : null;
      if (body.id && !existing) {
        send(res, 404, { error: 'Ficha de Tormenta 20 não encontrada (só o dono edita).' });
        return true;
      }
      // Limite igual ao das fichas de D&D: 5 por conta (ADM sem limite).
      if (!existing && !me.isAdmin &&
          state.tormentaSheets.filter(s => s.ownerId === me.id).length >= 5) {
        send(res, 409, { error: 'Limite de 5 personagens de Tormenta 20 por conta. Apague um pra criar outro.' });
        return true;
      }
      const r = sanitize(state, me, body, existing);
      if (r.error) { send(res, r.code || 400, { error: r.error }); return true; }
      // Retrato só fica se quem salva já pode ver a imagem (id arbitrário
      // não libera imagem privada de outra pessoa).
      if (r.sheet.data.portraitId && ctx.keepImageRef) {
        const kept = await ctx.keepImageRef(r.sheet.data.portraitId, me);
        r.sheet.data.portraitId = kept ||
          (existing && existing.data && existing.data.portraitId) || null;
      }
      if (existing) Object.assign(existing, r.sheet);
      else state.tormentaSheets.push(r.sheet);
      await ctx.saveSoon();
      send(res, 200, { sheet: view(existing || r.sheet) });
      return true;
    }
    if (p === '/api/tormenta/delete' && req.method === 'POST') {
      const before = state.tormentaSheets.length;
      state.tormentaSheets = state.tormentaSheets.filter(
        x => !(x.id === body.id && x.ownerId === me.id));
      if (state.tormentaSheets.length === before) {
        send(res, 404, { error: 'Ficha de Tormenta 20 não encontrada (só o dono apaga).' });
        return true;
      }
      await ctx.saveSoon();
      send(res, 200, { ok: true });
      return true;
    }
    if (p === '/api/tormenta/roll' && req.method === 'POST') {
      const r = roll(state, me, body);
      if (!r.error) await ctx.saveSoon();
      send(res, r.error ? (r.code || 400) : 200, r);
      return true;
    }
    send(res, 404, { error: 'Rota de Tormenta 20 não encontrada.' });
    return true;
  }

  return { handle, ensureState, derived, skillBonus, CLASSES, SKILLS };
}

module.exports = { createTormenta };
