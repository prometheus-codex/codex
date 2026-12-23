// CODEX — criação guiada dinâmica: tudo escolhido passo a passo, prévia ao vivo.
// Homebrews do próprio usuário (e os compartilhados com ele via
// campanha, que /api/homebrew já filtra) aparecem como opções 🧪 nos
// passos de espécie, classe, magias, equipamento e talentos. Um item
// da 🌐 comunidade pode vir direto da Oficina (opts.homebrewItem):
// entra pré-selecionado no passo certo, com crédito ao criador.
(function () {
  const R = RULES;
  const STANDARD = [15, 14, 13, 12, 10, 8];
  const POINT_COST = { 8:0, 9:1, 10:2, 11:3, 12:4, 13:5, 14:7, 15:9 };
  const AB_BY_PT = { 'Força':'str', 'Destreza':'dex', 'Constituição':'con',
    'Inteligência':'int', 'Sabedoria':'wis', 'Carisma':'cha' };
  const CASTER_LABEL = { none:'não conjurador', full:'conjurador completo',
    half:'meio conjurador', third:'terço conjurador', pact:'magia de pacto' };
  let d = null, step = 0, npcCampaignId = null;
  let hbItems = [], hbLoaded = false, hbErr = '';

  function fresh() {
    const bgAbs = R.BACKGROUNDS['Guarda'].abs;
    return { name:'', species:'Humano', lineage:'', background:'Guarda', className:'Guerreiro', subclass:'',
      speciesHbId:null, classHbId:null, hbSpellIds:[], hbItemIds:[], hbFeatId:null,
      level:1, alignment:'Neutro e Bom', portrait:'',
      method:'padrao', base:{str:15,dex:14,con:13,int:12,wis:10,cha:8}, rolled:[],
      bgMode:'2-1', bgPlus2:bgAbs[0], bgPlus1:bgAbs[1],
      classSkills:[], extraSkill:'', expertise:[],
      cantrips:[], spells:[], spellSearch:'',
      classEquip:0, bgEquip:'itens', armor:'', shield:false, weapons:[], gold:0,
      featChoice:'', choices:{}, speciesChoices:{}, asiPicks:{}, featSearch:'' };
  }
  // ---------- homebrew (Oficina) ----------
  const hbOf = kind => hbItems.filter(i => i.kind === kind);
  const hbById = id => hbItems.find(i => String(i.id) === String(id)) || null;
  const hbSpecies = () => d && d.speciesHbId != null ? hbById(d.speciesHbId) : null;
  const hbClass = () => d && d.classHbId != null ? hbById(d.classHbId) : null;
  const hbCredit = it => it.creditName || (!it.mine ? it.ownerName : '');
  const hbOwner = it => it.mine
    ? 'meu homebrew' + (it.creditName ? ' · crédito: ' + it.creditName : '')
    : (it.published ? '🌐 comunidade · ' : '') +
      'homebrew de ' + (it.ownerName || 'outro jogador');
  const creditNote = it => {
    const credit = hbCredit(it);
    return credit ? 'Crédito ao criador original: ' + credit + '.' : '';
  };
  const withCredit = (it, text) => [text, creditNote(it)].filter(Boolean).join(text ? '\n' : '');
  function speciesDef() {
    const hb = hbSpecies();
    if (!hb) return R.SPECIES[d.species];
    const data = hb.data || {};
    return { speed: data.speed || '9 m', lineages: [],
      traits: String(data.traits || '').split('\n').map(s => s.trim()).filter(Boolean),
      homebrew: hb };
  }
  function classDef() {
    const hb = hbClass();
    if (!hb) return R.CLASSES[d.className];
    const data = hb.data || {};
    const abKey = AB_BY_PT[data.ability] || 'cha';
    const caster = ['full','half','third','pact'].includes(data.caster) ? data.caster : null;
    return { die: [6,8,10,12].includes(+data.hitDie) ? +data.hitDie : 8,
      saves: [...new Set([abKey, 'con'])], skills: 2, skillList: null,
      armor: 'leve', weapons: 'simples',
      cast: caster ? { ab: abKey, type: caster } : null,
      cantrips: l => !caster ? 0 : (caster === 'half' || caster === 'third') ? (l >= 3 ? 2 : 0)
        : (l >= 10 ? 4 : l >= 4 ? 3 : 2),
      prepared: (l, c) => !caster ? 0
        : caster === 'half' ? [2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12][l-1]
        : caster === 'pact' ? [2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15][l-1]
        : caster === 'third' ? (l < 3 ? 0 : Math.max(1, Math.floor((l + 2) / 3) + 1))
        : Math.max(1, l + R.mod(c.abilities[abKey])),
      features: ['Classe homebrew'], resources: () => [],
      equip: [['Mochila de explorador'], ['50 PO']], homebrew: hb };
  }
  const hbSpellCount = level0 => d.hbSpellIds
    .map(hbById).filter(it => it && ((+(it.data || {}).level || 0) === 0) === level0).length;
  function hbSectionTitle(label) {
    if (!hbLoaded) return `<h3>🧪 ${label} homebrew</h3><p class="muted">Carregando seus homebrews da Oficina...</p>`;
    if (hbErr) return `<h3>🧪 ${label} homebrew</h3><p class="muted">Não consegui carregar os homebrews (${esc(hbErr)}).</p>`;
    return '';
  }
  function finalAbilities() {
    const bg = R.BACKGROUNDS[d.background];
    const ab = { ...d.base };
    if (bg) {
      if (d.bgMode === '1-1-1') bg.abs.forEach(k => ab[k] += 1);
      else {
        const plus2 = bg.abs.includes(d.bgPlus2) ? d.bgPlus2 : bg.abs[0];
        const plus1 = bg.abs.includes(d.bgPlus1) && d.bgPlus1 !== plus2
          ? d.bgPlus1 : bg.abs.find(k => k !== plus2);
        ab[plus2] += 2; ab[plus1] += 1;
      }
    }
    Object.values(d.asiPicks || {}).forEach(pick => {
      if (!pick || pick.type !== 'ability') return;
      const gains = pick.mode === '2' ? [[pick.plus2, 2]] : [[pick.plus1a, 1], [pick.plus1b, 1]];
      gains.forEach(([k, n]) => { if (k) ab[k] = Math.min(20, ab[k] + n); });
    });
    return ab;
  }
  function baseAbilities() { // sem os Aumentos de Atributo (applyPicks soma)
    const keep = d.asiPicks; d.asiPicks = {};
    const ab = finalAbilities(); d.asiPicks = keep; return ab;
  }
  function draftChar() {
    const cls = classDef(), bg = R.BACKGROUNDS[d.background], sp = speciesDef();
    const hbSp = hbSpecies(), hbCls = hbClass();
    const abilities = baseAbilities();
    const skills = {};
    const speciesSkill = (d.speciesChoices.speciesSkill || [])[0] || d.extraSkill;
    [...(bg ? bg.skills : []), ...d.classSkills, ...(speciesSkill ? [speciesSkill] : [])]
      .forEach(n => skills[n] = Math.max(skills[n] || 0, 1));
    d.expertise.forEach(n => { if (skills[n]) skills[n] = 2; });
    const feats = [];
    if (bg) feats.push(bg.feat);
    if (sp && sp.extraFeat) feats.push((d.speciesChoices.speciesFeat || [])[0] || d.featChoice || 'Alerta');
    // Talento vindo direto da comunidade entra mesmo sem Humano.
    const hbFeat = d.hbFeatId != null ? hbById(d.hbFeatId) : null;
    if (hbFeat && !feats.includes(hbFeat.name)) feats.push(hbFeat.name);
    const c = { name: d.name || 'Sem nome', className: d.className, subclass: d.level >= 3 ? d.subclass : '',
      species: d.species, lineage: d.lineage, background: d.background, level: d.level,
      alignment: d.alignment, abilities, skills,
      saveProficiencies: Object.fromEntries((cls ? cls.saves : []).map(k => [k, true])),
      feats, acMode:'auto', equippedArmor: d.armor || 'Nenhuma', equippedShield: d.shield,
      hpMode:'auto', speed: sp ? sp.speed : '9 m', portrait: d.portrait, gold: d.gold,
      spells: [...d.cantrips.map(n=>({name:n,level:0,prepared:true})),
               ...d.spells.map(n=>{const s=R.SPELLS.find(x=>x.name===n);return{name:n,level:s?s.level:1,prepared:true};})],
      attacks: [], inventory: [], conditions: [], resourceState: {}, featState: {} };
    // Magias homebrew escolhidas entram igual ao ＋ ficha da Oficina.
    d.hbSpellIds.map(hbById).filter(Boolean).forEach(it => {
      if (c.spells.some(s => s.name.toLowerCase() === it.name.toLowerCase())) return;
      const data = it.data || {};
      c.spells.push({ id:'hb' + it.id, name: it.name,
        level: Math.max(0, Math.min(9, +data.level || 0)), prepared: true, homebrew: true,
        school: data.school || '', damage: data.damage || '', description: withCredit(it, it.description || '') });
    });
    if (hbCls) {
      // Classe homebrew mora em classes[0] com conjuração/dado/atributo
      // pro servidor e pra ficha calcularem espaços, PV e ataque de magia.
      const data = hbCls.data || {};
      c.classes = [{ name: d.className, level: d.level,
        subclass: d.level >= 3 ? d.subclass : '',
        caster: ['full','half','third','pact'].includes(data.caster) ? data.caster : 'none',
        hitDie: cls.die, ability: AB_BY_PT[data.ability] || 'cha' }];
    }
    if (hbSp) {
      const data = hbSp.data || {};
      c.speciesHomebrew = { name: hbSp.name, size: data.size || '',
        speed: data.speed || c.speed || '', darkvision: data.darkvision || '',
        lineage: data.lineage || '', traits: data.traits || '',
        description: withCredit(hbSp, hbSp.description || '') };
    }
    // Características automáticas de todos os níveis + escolhas (subclasse,
    // estilo, invocações, manobras, maestria, talentos/Aumentos de Atributo)
    c.choices = {};
    Object.entries(d.speciesChoices || {}).forEach(([k, v]) => {
      if (Array.isArray(v) && v.length) c.choices[k] = v.slice();
    });
    for (let l = 1; l <= d.level; l++) {
      const picks = {};
      if (d.asiPicks[l]) picks['asi' + l] = d.asiPicks[l];
      if (l === d.level) Object.assign(picks, d.choices,
        d.expertise.length ? { expertise: d.expertise } : {},
        d.level >= 3 && d.subclass ? { subclass:[d.subclass] } : {});
      PROGRESSION.applyPicks(c, l, picks);
    }
    const der = R.derive(c);
    c.armorClass = der.ac.value; c.hpMax = der.hpMaxAuto; c.hpCurrent = der.hpMaxAuto;
    c.attacks = d.weapons.map(w => Object.assign({ id:'a'+Math.random().toString(36).slice(2,8) }, R.weaponAttack(c, w, {}))).filter(Boolean);
    const inv = [];
    const addItems = arr => (arr||[]).forEach(n => {
      const m = String(n).match(/^(\d+)\s+(.+)$/);
      if (/PO$/.test(n)) { c.gold += parseInt(n,10)||0; return; }
      inv.push({ id:'i'+Math.random().toString(36).slice(2,8), name: m?m[2]:n, qty: m?parseInt(m[1],10):1 });
    });
    if (cls) addItems(cls.equip[d.classEquip]);
    if (bg) { if (d.bgEquip === 'ouro') c.gold += 50; else addItems(bg.equip); }
    d.weapons.forEach(w => { if (!inv.some(i=>i.name===w)) inv.push({id:'i'+Math.random().toString(36).slice(2,8),name:w,qty:1}); });
    if (d.armor && d.armor !== 'Nenhuma' && !inv.some(i=>i.name.includes(d.armor))) inv.push({id:'i'+Math.random().toString(36).slice(2,8),name:'Armadura: '+d.armor,qty:1});
    if (d.shield && !inv.some(i=>i.name==='Escudo')) inv.push({id:'i'+Math.random().toString(36).slice(2,8),name:'Escudo',qty:1});
    // Itens homebrew escolhidos entram igual ao ＋ ficha da Oficina.
    d.hbItemIds.map(hbById).filter(Boolean).forEach(it => {
      if (inv.some(i => i.name.toLowerCase() === it.name.toLowerCase())) return;
      const data = it.data || {};
      inv.push({ id:'hb' + it.id, name: it.name, qty: 1,
        weightKg: Math.max(0, +data.weightKg || 0), price: data.price || '',
        homebrew: true, description: withCredit(it, it.description || '') });
    });
    c.inventory = inv;
    let speciesLines;
    if (hbSp) {
      const data = hbSp.data || {};
      speciesLines = ['[Espécie homebrew]\n🧝 ' + hbSp.name +
        (data.lineage ? ' (' + data.lineage + ')' : '') +
        (data.size ? ' · tamanho ' + data.size : '') +
        (data.speed ? ' · deslocamento ' + data.speed : '') +
        (data.darkvision ? ' · visão no escuro ' + data.darkvision : '') +
        (data.traits ? '\nTraços: ' + data.traits : '') +
        (hbSp.description ? '\n' + hbSp.description : '') +
        (creditNote(hbSp) ? '\n' + creditNote(hbSp) : '') +
        '\n[/Espécie homebrew]'];
    } else {
      const det = PROGRESSION.SPECIES_DETAIL[d.species];
      speciesLines = det ? det.traits.map(([n, t]) => n + ': ' + t) : (sp ? sp.traits : []);
      const linDet = det && d.lineage ? det.lineages[d.lineage] : null;
      if (linDet) linDet.traits.forEach(([n, t]) => speciesLines.push(n + ' (' + d.lineage + '): ' + t));
    }
    const hbLines = [];
    if (hbCls) hbLines.push('🧬 Classe homebrew — ' + hbCls.name +
      (hbCls.description ? ': ' + hbCls.description : '') +
      (creditNote(hbCls) ? ' ' + creditNote(hbCls) : ''));
    hbOf('feat').forEach(it => {
      if ((c.feats || []).includes(it.name)) {
        const data = it.data || {};
        hbLines.push('🧪 Talento homebrew — ' + it.name +
          (data.prerequisite ? ' (pré-requisito: ' + data.prerequisite + ')' : '') +
          (it.description ? ': ' + it.description : '') +
          (creditNote(it) ? ' ' + creditNote(it) : ''));
      }
    });
    const speciesChoiceLines = [];
    if (window.CODEX_CHOICES && !hbSp) {
      CODEX_CHOICES.dndSpeciesChoices(d.species, { level: d.level }).forEach(def => {
        const picked = d.speciesChoices[def.key] || [];
        if (picked.length) speciesChoiceLines.push('Escolha da espécie — ' +
          def.title + ': ' + picked.join(', '));
      });
    }
    c.features = [...speciesLines, ...speciesChoiceLines, ...hbLines, c.features].filter(Boolean).join('\n');
    c.notes = [d.lineage?('Linhagem: '+d.lineage):'', bg?('Ferramenta do antecedente: '+bg.tool):''].filter(Boolean).join('\n');
    return c;
  }
  function expertiseCap() {
    if (!d) return 0;
    return d.className === 'Ladino' ? (d.level >= 6 ? 4 : 2)
      : d.className === 'Bardo' && d.level >= 2 ? (d.level >= 9 ? 4 : 2)
      : d.className === 'Patrulheiro' && d.level >= 2 ? (d.level >= 9 ? 3 : 1)
      : d.className === 'Mago' && d.level >= 2 ? 1 : 0;
  }
  // Apaga escolhas que só existiam no contexto anterior (nível maior
  // ou outra subclasse), sem tocar em chaves desconhecidas.
  function pruneChoices(oldLevel, oldSubclass) {
    const counts = (level, subclass) => {
      const m = {};
      PROGRESSION.choicesUpTo(d.className, level, { subclass }).forEach(ch => {
        if (!['asi', 'expertise', 'subclass'].includes(ch.kind)) m[ch.key] = ch.count;
      });
      return m;
    };
    const before = counts(oldLevel, oldSubclass);
    const now = counts(d.level, d.subclass);
    Object.keys(d.choices || {}).forEach(k => {
      if (k in before && !(k in now)) delete d.choices[k];
      else if (k in now) d.choices[k] = (d.choices[k] || []).slice(0, now[k]);
    });
  }
  function pruneForLevelDown(oldLevel, oldSubclass) {
    Object.keys(d.asiPicks || {}).forEach(lvl => {
      if (+lvl > d.level) delete d.asiPicks[lvl];
    });
    if (d.level < 3) d.subclass = '';
    d.expertise = (d.expertise || []).slice(0, expertiseCap());
    pruneChoices(oldLevel, oldSubclass);
    const cls = classDef();
    if (cls && cls.cast) {
      const maxLvl = R.CLASSES[d.className]
        ? PROGRESSION.maxSpellLevel(d.className, d.level) : 9;
      d.spells = d.spells.filter(n => {
        const sp = R.SPELLS.find(x => x.name === n);
        return !sp || sp.level <= maxLvl;
      });
      d.hbSpellIds = d.hbSpellIds.filter(id => {
        const it = hbById(id);
        const lvl = it ? Math.max(0, Math.min(9, +(it.data || {}).level || 0)) : 0;
        return lvl === 0 || lvl <= maxLvl;
      });
      const nc = cls.cantrips(d.level);
      const np = cls.prepared(d.level, draftChar());
      d.cantrips = d.cantrips.slice(0, Math.max(0, nc - hbSpellCount(true)));
      d.spells = d.spells.slice(0, Math.max(0, np - hbSpellCount(false)));
      while (d.cantrips.length + hbSpellCount(true) > nc && d.hbSpellIds.length) {
        const i = d.hbSpellIds.map(hbById)
          .findIndex(it => it && (+(it.data || {}).level || 0) === 0);
        if (i < 0) break;
        d.hbSpellIds.splice(i, 1);
      }
      while (d.spells.length + hbSpellCount(false) > np && d.hbSpellIds.length) {
        const i = d.hbSpellIds.map(hbById)
          .findIndex(it => it && (+(it.data || {}).level || 0) > 0);
        if (i < 0) break;
        d.hbSpellIds.splice(i, 1);
      }
    } else {
      d.cantrips = []; d.spells = [];
    }
    if (window.CODEX_CHOICES && !hbSpecies()) {
      const oldKeys = CODEX_CHOICES.dndSpeciesChoices(d.species, { level: oldLevel })
        .map(def => def.key);
      const newKeys = CODEX_CHOICES.dndSpeciesChoices(d.species, { level: d.level })
        .map(def => def.key);
      Object.keys(d.speciesChoices || {}).forEach(k => {
        if (oldKeys.includes(k) && !newKeys.includes(k)) {
          delete d.speciesChoices[k];
          if (k === 'speciesSkill') d.extraSkill = '';
          if (k === 'speciesFeat') { d.featChoice = ''; d.hbFeatId = null; }
        }
      });
    }
  }
  function problems() {
    const p = [], cls = classDef(), sp = speciesDef();
    if (!d.name.trim()) p.push('dê um nome ao personagem');
    if (sp && sp.lineages.length && !d.lineage) p.push('escolha a linhagem da espécie');
    if (cls && d.classSkills.length < cls.skills) p.push(`escolha ${cls.skills} perícias da classe (${d.classSkills.length}/${cls.skills})`);
    if (sp && sp.extraSkill && !d.extraSkill) p.push('escolha a perícia extra do Humano');
    if (d.level >= 3 && !d.subclass && !hbClass()) p.push('escolha a subclasse (3º nível)');
    if (cls && cls.cast) {
      const nc = cls.cantrips(d.level), np = cls.prepared(d.level, draftChar());
      const haveCantrips = d.cantrips.length + hbSpellCount(true);
      const haveSpells = d.spells.length + hbSpellCount(false);
      if (haveCantrips < nc) p.push(`escolha ${nc} truques (${haveCantrips}/${nc})`);
      if (np > 0 && haveSpells < Math.min(np, 1)) p.push('escolha ao menos uma magia preparada');
    }
    if (d.method === 'compra') {
      const spent = Object.values(d.base).reduce((a,v)=>a+(POINT_COST[v]??99),0);
      if (spent > 27) p.push('compra de pontos passou de 27');
      if (Object.values(d.base).some(v => !(v >= 8 && v <= 15))) {
        p.push('compra de pontos: atributos entre 8 e 15');
      }
    }
    if (d.method === 'manual' &&
        Object.values(d.base).some(v => !(v >= 3 && v <= 18))) {
      p.push('atributos manuais entre 3 e 18');
    }
    if (d.method === 'padrao' &&
        JSON.stringify(Object.values(d.base).slice().sort((a, b) => b - a)) !==
          JSON.stringify(STANDARD)) {
      p.push('distribua os valores padrão 15, 14, 13, 12, 10, 8');
    }
    if (d.method === 'rolar') {
      if (!d.rolled.length) p.push('role os atributos (4d6)');
      else if (JSON.stringify(Object.values(d.base).slice().sort((a, b) => b - a)) !==
          JSON.stringify(d.rolled.slice().sort((a, b) => b - a))) {
        p.push('distribua os valores rolados');
      }
    }
    const bgDef = R.BACKGROUNDS[d.background];
    if (bgDef && d.bgMode === '2-1' &&
        (!bgDef.abs.includes(d.bgPlus2) || !bgDef.abs.includes(d.bgPlus1) ||
          d.bgPlus2 === d.bgPlus1)) {
      p.push('bônus do antecedente fora dos atributos dele');
    }
    if (d.expertise.length > expertiseCap()) {
      p.push('especialização (expertise) acima do limite da classe/nível');
    }
    if (window.CODEX_CHOICES && !hbSpecies()) {
      const initial = Object.assign({}, d.speciesChoices, {
        speciesLineage: d.lineage ? [d.lineage] : [],
        speciesSkill: d.speciesChoices.speciesSkill ||
          (d.extraSkill ? [d.extraSkill] : []),
        speciesFeat: d.speciesChoices.speciesFeat ||
          (d.featChoice ? [d.featChoice] : [])
      });
      CODEX_CHOICES.pending(
        CODEX_CHOICES.dndSpeciesChoices(d.species, { level: d.level }), initial)
        .forEach(def => p.push('escolha ' + def.title.toLowerCase() + ' da espécie'));
    }
    PROGRESSION.choicesUpTo(d.className, d.level, { subclass: d.subclass }).forEach(ch => {
      if (ch.kind === 'subclass') return;
      if (ch.kind === 'expertise') {
        if (d.expertise.length < ch.count) {
          p.push('escolha especialização (expertise) (' + d.expertise.length + '/' + ch.count + ')');
        }
        return;
      }
      if (ch.kind === 'asi') {
        const pick = d.asiPicks[+ch.key.slice(3)];
        const ok = pick && (pick.type === 'feat' ? !!pick.feat
          : pick.mode === '2' ? !!pick.plus2 : !!pick.plus1a && !!pick.plus1b && pick.plus1a !== pick.plus1b);
        if (!ok) p.push('escolha talento ou aumento de atributo do ' + ch.key.slice(3) + 'º nível');
      } else if ((d.choices[ch.key] || []).length < ch.count) {
        p.push('escolha ' + ch.title.toLowerCase() + ' (' + (d.choices[ch.key] || []).length + '/' + ch.count + ')');
      }
    });
    return p;
  }

  // Pop-up de escolhas obrigatórias: clicar na espécie/classe abre as
  // abas de decisão e o resultado volta pro rascunho da guiada.
  function openSpeciesChoices(manual) {
    if (!window.CODEX_CHOICES || hbSpecies()) return false;
    const defs = CODEX_CHOICES.dndSpeciesChoices(d.species, { level: d.level });
    if (!defs.length) {
      if (manual) alert('Sem escolhas da espécie neste nível.');
      return false;
    }
    return CODEX_CHOICES.open({
      title: 'Escolhas de ' + d.species,
      subtitle: 'Decida agora o que a espécie pede; entra direto na ficha.',
      choices: defs,
      initial: Object.assign({}, d.speciesChoices, {
        speciesLineage: d.lineage ? [d.lineage] : [],
        speciesSkill: d.speciesChoices.speciesSkill ||
          (d.extraSkill ? [d.extraSkill] : []),
        speciesFeat: d.speciesChoices.speciesFeat ||
          (d.featChoice ? [d.featChoice] : [])
      }),
      onApply(values) {
        d.speciesChoices = values;
        if (values.speciesLineage) d.lineage = values.speciesLineage[0] || '';
        if (values.speciesSkill) d.extraSkill = values.speciesSkill[0] || '';
        if (values.speciesFeat) d.featChoice = values.speciesFeat[0] || '';
        render();
      }
    });
  }
  function openClassChoices(manual) {
    if (!window.CODEX_CHOICES || hbClass()) return false;
    const cls = classDef(), bg = R.BACKGROUNDS[d.background];
    const expertiseOptions = [...new Set([...(bg ? bg.skills : []),
      ...d.classSkills, ...(d.extraSkill ? [d.extraSkill] : [])])];
    const defs = CODEX_CHOICES.dndClassChoices(d.className, {
      level: d.level, subclass: d.subclass, chosen: d.choices,
      expertiseOptions: expertiseOptions.length ? expertiseOptions : undefined
    });
    if (cls && cls.cast) {
      const spellOpts = level0 => R.SPELLS
        .filter(s => s.classes.includes(d.className) && (level0 ? s.level === 0 : s.level > 0))
        .map(s => ({ name: s.name,
          label: typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name,
          group: s.level === 0 ? 'Truques' : 'Magias de ' + s.level + 'º nível',
          desc: typeof spellDetailFor === 'function' ? (spellDetailFor(s.name) || '') : '' }));
      if (cls.cantrips(d.level) > 0) defs.push({ key:'cantrips',
        title:'Truques', shortTitle:'Truques', count: cls.cantrips(d.level),
        min:0, required:false, search:true,
        subtitle:'Também dá pra ajustar no passo Magias.',
        options: spellOpts(true) });
      defs.push({ key:'spells', title:'Magias preparadas/conhecidas',
        shortTitle:'Magias', count: Math.max(1, cls.prepared(d.level, draftChar())),
        min:0, required:false, search:true,
        subtitle:'Pode escolher menos agora e completar no passo Magias ou na ficha.',
        options: spellOpts(false) });
    }
    const initial = Object.assign({}, d.choices, {
      subclass: d.subclass ? [d.subclass] : [],
      expertise: d.expertise, cantrips: d.cantrips, spells: d.spells
    });
    Object.entries(d.asiPicks || {}).forEach(([lvl, pick]) => {
      initial['asi' + lvl] = pick;
    });
    if (!defs.length) {
      if (manual) alert('Sem escolhas da classe neste nível.');
      return false;
    }
    return CODEX_CHOICES.open({
      title: 'Escolhas de ' + d.className + ' até o ' + d.level + 'º nível',
      subtitle: 'Subclasse, estilo, ordem, invocações, metamagia, manobras, maestria, expertise, talento/aumento e magias — tudo que a classe pede.',
      choices: defs, initial,
      onApply(values) {
        Object.entries(values).forEach(([key, value]) => {
          if (key.startsWith('asi')) d.asiPicks[+key.slice(3)] = value;
          else if (key === 'subclass') d.subclass = (value || [])[0] || '';
          else if (key === 'expertise') d.expertise = value || [];
          else if (key === 'cantrips') d.cantrips = value || [];
          else if (key === 'spells') d.spells = value || [];
          else d.choices[key] = value || [];
        });
        render();
      }
    });
  }

  const STEPS = ['Espécie','Antecedente','Classe','Características','Atributos','Perícias','Magias','Equipamento','Identidade','Revisão'];
  function cardGrid(items, selected, onclick, render) {
    return `<div class="wiz-grid">${items.map(it => `
      <button type="button" class="wiz-card${selected(it)?' on':''}" onclick="${onclick(it)}">${render(it)}</button>`).join('')}</div>`;
  }
  function stepHtml() {
    const cls = classDef(), bg = R.BACKGROUNDS[d.background], sp = speciesDef();
    switch (step) {
      case 0: {
        const hbSp = hbSpecies();
        const det = PROGRESSION.SPECIES_DETAIL[d.species] || {};
        const linDet = det.lineages && d.lineage ? det.lineages[d.lineage] : null;
        const hbList = hbOf('species');
        return `<h3>Quem você é?</h3>` + cardGrid(Object.keys(R.SPECIES),
          s=>s===d.species && !hbSp,
          s=>`Wizard.pick('species','${s}')`,
          s=>{ const dd = PROGRESSION.SPECIES_DETAIL[s] || {};
            return `<b>${s}</b><span>${esc(dd.size || '')} · deslocamento ${esc(dd.speed || R.SPECIES[s].speed)}${dd.darkvision && dd.darkvision !== '—' ? ' · visão no escuro ' + esc(dd.darkvision) : ''}</span><span>${esc((dd.desc || '').split('.')[0])}.</span>`; })
          + (hbList.length ? `<h3>🧪 Raças/Espécies homebrew</h3><div class="wiz-grid">${hbList.map(it => {
              const data = it.data || {};
              return `<button type="button" class="wiz-card${hbSp && String(hbSp.id)===String(it.id)?' on':''}" onclick="Wizard.pickSpeciesHb(${+it.id})"><b>🧪 ${esc(it.name)}</b><span>${esc(data.size || '')} · deslocamento ${esc(data.speed || '9 m')}${data.darkvision ? ' · visão no escuro ' + esc(data.darkvision) : ''}${data.lineage ? ' · linhagem ' + esc(data.lineage) : ''}</span><span>${esc(hbOwner(it))}</span></button>`;
            }).join('')}</div>` : hbSectionTitle('Raças/Espécies'))
          + (hbSp ? (() => { const data = hbSp.data || {};
              return `<div class="species-detail"><h3>🧪 ${esc(hbSp.name)} — o que ela faz</h3>
                <p>${esc(hbSp.description || '')}</p>
                <div class="species-meta"><span>Tamanho: ${esc(data.size || '—')}</span><span>Deslocamento: ${esc(data.speed || '9 m')}</span>
                <span>Visão no escuro: ${esc(data.darkvision || '—')}</span>${data.lineage ? `<span>Linhagem: ${esc(data.lineage)}</span>` : ''}
                <span>${esc(hbOwner(hbSp))}</span></div>
                <ul class="trait-list">${String(data.traits || '').split('\n').map(s=>s.trim()).filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
            })()
          : `<div class="species-detail"><h3>${esc(d.species)} — o que ela faz</h3>
             <p><button type="button" class="small" onclick="Wizard.openSpeciesChoices(true)">🧭 Escolhas da espécie</button></p>
             <p>${esc(det.desc || '')}</p>
             <div class="species-meta"><span>Tamanho: ${esc(det.size || '—')}</span><span>Deslocamento: ${esc(det.speed || '')}</span>
             <span>Visão no escuro: ${esc(det.darkvision || '—')}</span><span>Longevidade: ${esc(det.lifespan || '—')}</span>
             <span>Idiomas: ${esc(det.languages || '—')}</span></div>
             <ul class="trait-list">${(det.traits || []).map(([n, t]) => `<li><b>${esc(n)}:</b> ${esc(t)}</li>`).join('')}</ul></div>`)
          + (!hbSp && sp && sp.lineages.length ? `<h3>Linhagem</h3>` + cardGrid(sp.lineages, s=>s===d.lineage,
              s=>`Wizard.pick('lineage','${s}')`,
              s=>`<b>${s}</b><span>${esc(((det.lineages || {})[s] || {}).desc || '')}</span>`)
            + (linDet ? `<div class="species-detail"><h3>${esc(d.lineage)}</h3><p>${esc(linDet.desc)}</p>
                <ul class="trait-list">${(linDet.traits || []).map(([n, t]) => `<li><b>${esc(n)}:</b> ${esc(t)}</li>`).join('')}</ul></div>` : '')
            : '');
      }
      case 1: return `<h3>De onde você veio?</h3>` + cardGrid(Object.keys(R.BACKGROUNDS), s=>s===d.background,
        s=>`Wizard.pick('background','${s}')`,
        s=>{const b=R.BACKGROUNDS[s];return `<b>${s}</b><span>talento ${b.feat} · ${b.skills.join(', ')} · atributos ${b.abs.map(k=>R.AB_PT[k]).join('/')}</span>`;})
        + `<h3>Bônus de atributo do antecedente</h3>
           <div class="row">
             <button class="small${d.bgMode==='2-1'?'':' ghost'}" onclick="Wizard.pick('bgMode','2-1')">+2 e +1</button>
             <button class="small${d.bgMode==='1-1-1'?'':' ghost'}" onclick="Wizard.pick('bgMode','1-1-1')">+1 em cada um dos três</button>
           </div>
           ${d.bgMode==='2-1' && bg ? `<div class="row"><label>+2 em <select onchange="Wizard.pick('bgPlus2',this.value)" style="width:auto">${bg.abs.map(k=>`<option value="${k}" ${d.bgPlus2===k?'selected':''}>${R.AB_PT[k]}</option>`).join('')}</select></label>
             <label>+1 em <select onchange="Wizard.pick('bgPlus1',this.value)" style="width:auto">${bg.abs.filter(k=>k!==d.bgPlus2).map(k=>`<option value="${k}" ${d.bgPlus1===k?'selected':''}>${R.AB_PT[k]}</option>`).join('')}</select></label></div>`:''}
           ${bg ? (()=>{ const fi = (typeof featEffectFor==='function') ? featEffectFor(bg.feat) : null;
             return fi ? `<p class="muted">Talento do antecedente — <b>${esc(fi.pt)}</b>: ${esc(fi.desc)}</p>` : ''; })() : ''}
           ${sp && sp.extraFeat ? `<h3>Talento de origem extra (Humano)</h3><div class="feat-scroll">${(typeof FEATS!=='undefined'?FEATS:[]).filter(([pt,en,cat])=>cat==='Origem').map(([pt,en,cat,desc])=>`<button type="button" class="wiz-card wide lu-feat${(d.featChoice||'Alerta')===pt?' on':''}" onclick="Wizard.pick('featChoice','${esc(pt).replace(/'/g,"\\'")}')"><b>${esc(pt)}</b><span>${esc(desc)}</span></button>`).join('')}${hbOf('feat').map(it=>`<button type="button" class="wiz-card wide lu-feat${d.featChoice===it.name?' on':''}" onclick="Wizard.pickFeatHb(${+it.id})"><b>🧪 ${esc(it.name)}</b><span>${esc(hbOwner(it))}${it.description ? ' · ' + esc(it.description) : ''}</span></button>`).join('')}</div>`:''}`;
      case 2: {
        const hbCls = hbClass(), hbList = hbOf('class');
        return `<h3>Qual é a sua vocação?</h3>
        <div class="row"><label>Nível inicial <input type="number" min="1" max="20" value="${d.level}" style="width:80px" onchange="Wizard.pick('level',Math.max(1,Math.min(20,+this.value||1)))"></label>
        ${hbClass() ? '' : '<button type="button" class="small" onclick="Wizard.openClassChoices(true)">🧭 Escolhas da classe</button>'}</div>`
        + cardGrid(Object.keys(R.CLASSES), s=>s===d.className && !hbCls, s=>`Wizard.pick('className','${s}')`,
          s=>{const c=R.CLASSES[s];return `<b>${s}</b><span>d${c.die} · resist. ${c.saves.map(k=>R.AB_PT[k]).join('/')} · ${c.features.join(' · ')}</span>`;})
        + (hbList.length ? `<h3>🧪 Classes homebrew</h3><div class="wiz-grid">${hbList.map(it => {
            const data = it.data || {};
            return `<button type="button" class="wiz-card${hbCls && String(hbCls.id)===String(it.id)?' on':''}" onclick="Wizard.pickClassHb(${+it.id})"><b>🧪 ${esc(it.name)}</b><span>d${[6,8,10,12].includes(+data.hitDie)?+data.hitDie:8} · atributo ${esc(data.ability || 'Carisma')} · ${esc(CASTER_LABEL[data.caster] || CASTER_LABEL.none)}</span><span>${esc(hbOwner(it))}</span></button>`;
          }).join('')}</div>` : hbSectionTitle('Classes'))
        + (hbCls ? `<div class="species-detail"><h3>🧪 ${esc(hbCls.name)}</h3>
            <p>${esc(hbCls.description || 'Classe homebrew da Oficina.')}</p>
            <div class="species-meta"><span>Dado de vida: d${cls.die}</span>
            <span>Resistências: ${cls.saves.map(k=>R.AB_PT[k]).join('/')}</span>
            <span>Perícias: escolha ${cls.skills}</span>
            <span>Conjuração: ${esc(CASTER_LABEL[(hbCls.data||{}).caster] || CASTER_LABEL.none)}${cls.cast ? ' (' + R.AB_PT[cls.cast.ab] + ')' : ''}</span>
            <span>${esc(hbOwner(hbCls))}</span></div></div>`
            + (d.level >= 3 ? `<h3>Subclasse (opcional, 3º nível)</h3>
              <input placeholder="Nome da subclasse homebrew (pode deixar vazio)" value="${esc(d.subclass)}" onchange="Wizard.pick('subclass',this.value)">`
              : '<p class="muted">Subclasse homebrew é opcional a partir do 3º nível.</p>')
          : d.level >= 3 ? `<h3>Subclasse (3º nível)</h3>` + cardGrid((typeof SUBCLASSES!=='undefined'?SUBCLASSES[d.className]||[]:[]),
            s=>s===d.subclass, s=>`Wizard.pick('subclass','${s}')`,
            s=>{ const info = (typeof SUBCLASS_INFO!=='undefined'?SUBCLASS_INFO:[]).find(([c,pt])=>c===d.className&&pt===s);
              return `<b>${s}</b><span>${esc(info ? info[3] : '')}</span>`; })
          : '<p class="muted">Subclasse entra no 3º nível — ao subir de nível, a ficha pede a escolha com descrição de cada uma.</p>');
      }
      case 3: {
        const feats = PROGRESSION.featuresUpTo(d.className, d.level);
        const chs = PROGRESSION.choicesUpTo(d.className, d.level, { subclass: d.subclass })
          .filter(ch => ch.kind !== 'subclass');
        const asiHtml = ch => {
          const lvl = +ch.key.slice(3);
          const pick = d.asiPicks[lvl] || { type:'ability', mode:'2', plus2:'', plus1a:'', plus1b:'', feat:'' };
          const cats = ch.epic ? ['Dádiva Épica','Geral'] : ['Geral'];
          const q = (d.featSearch || '').toLowerCase();
          const list = (typeof FEATS!=='undefined'?FEATS:[]).filter(([pt,en,cat]) => cats.includes(cat)
            && (!q || pt.toLowerCase().includes(q) || en.toLowerCase().includes(q)));
          const abOpts = sel => R.AB.map(k => `<option value="${k}" ${sel===k?'selected':''}>${R.AB_PT[k]}</option>`).join('');
          return `<div class="row">
              <button class="small${pick.type==='ability'?'':' ghost'}" onclick="Wizard.asiPick(${lvl},'type','ability')">Aumento de Atributo</button>
              <button class="small${pick.type==='feat'?'':' ghost'}" onclick="Wizard.asiPick(${lvl},'type','feat')">Talento${ch.epic?' / Dádiva Épica':''}</button></div>`
            + (pick.type === 'ability' ? `<div class="row">
                <button class="small${pick.mode==='2'?'':' ghost'}" onclick="Wizard.asiPick(${lvl},'mode','2')">+2 em um</button>
                <button class="small${pick.mode==='1-1'?'':' ghost'}" onclick="Wizard.asiPick(${lvl},'mode','1-1')">+1 em dois</button></div>`
              + (pick.mode === '2'
                ? `<label>+2 em <select style="width:auto" onchange="Wizard.asiPick(${lvl},'plus2',this.value)"><option value="">escolha…</option>${abOpts(pick.plus2)}</select></label>`
                : `<div class="row"><label>+1 em <select style="width:auto" onchange="Wizard.asiPick(${lvl},'plus1a',this.value)"><option value="">escolha…</option>${abOpts(pick.plus1a)}</select></label>
                   <label>+1 em <select style="width:auto" onchange="Wizard.asiPick(${lvl},'plus1b',this.value)"><option value="">escolha…</option>${abOpts(pick.plus1b)}</select></label></div>`)
              : `<input placeholder="Buscar talento..." value="${esc(d.featSearch || '')}" oninput="Wizard.featSearch(this.value)">
                 <div class="feat-scroll">${list.map(([pt,en,cat,desc]) =>
                   `<button type="button" class="wiz-card wide lu-feat${pick.feat===pt?' on':''}" onclick="Wizard.asiPick(${lvl},'feat','${esc(pt).replace(/'/g,"\\'")}')"><b>${esc(pt)}</b><span>${esc(cat)} · ${esc(desc)}</span></button>`).join('')}${hbOf('feat')
                   .filter(it => !q || it.name.toLowerCase().includes(q))
                   .map(it => `<button type="button" class="wiz-card wide lu-feat${pick.feat===it.name?' on':''}" onclick="Wizard.asiPickFeatHb(${lvl},${+it.id})"><b>🧪 ${esc(it.name)}</b><span>${esc(hbOwner(it))}${(it.data||{}).prerequisite ? ' · pré-requisito: ' + esc(it.data.prerequisite) : ''}${it.description ? ' · ' + esc(it.description) : ''}</span></button>`).join('') || (list.length ? '' : '<p class="muted">Nenhum talento encontrado.</p>')}</div>`);
        };
        const hbCls = hbClass();
        return `<h3>Características de ${esc(d.className)}${hbCls ? ' 🧪' : ''} até o ${d.level}º nível</h3>
          <p class="muted">Entram na ficha automaticamente. As escolhas da classe aparecem abaixo, com descrição.</p>
          ${hbCls ? `<p>${esc(hbCls.description || 'Classe homebrew da Oficina — a descrição dela entra nas características da ficha.')}</p>` : ''}
          <ul class="trait-list">${feats.map(f => `<li><b>${f.level}º — ${esc(f.name)}:</b> ${esc(f.desc)}</li>`).join('')}</ul>`
          + chs.map(ch => {
              if (ch.kind === 'asi') return `<h3>${esc(ch.title)}</h3>` + asiHtml(ch);
              if (ch.kind === 'expertise') {
                const opts = [...new Set([...(bg ? bg.skills : []), ...d.classSkills,
                  ...(d.extraSkill ? [d.extraSkill] : [])])];
                return `<h3>${esc(ch.title)} (${d.expertise.length}/${ch.count})</h3>
                  <div class="wiz-grid">${opts.map(n =>
                    `<button type="button" class="wiz-card${d.expertise.includes(n)?' on':''}" onclick="Wizard.toggleExpertise('${esc(n)}')"><b>${esc(n)}</b><span>proficiência dobrada</span></button>`).join('') ||
                    '<p class="muted">Escolha perícias no passo Perícias primeiro.</p>'}</div>`;
              }
              return `<h3>${esc(ch.title)} (${(d.choices[ch.key] || []).length}/${ch.count})</h3>
                 <div class="wiz-grid">${(ch.options || []).map(o =>
                   `<button type="button" class="wiz-card${(d.choices[ch.key] || []).includes(o.name)?' on':''}" onclick="Wizard.toggleChoice('${ch.key}','${esc(o.name).replace(/'/g,"\\'")}',${ch.count})"><b>${esc(o.label || o.name)}</b><span>${esc(o.desc || '')}</span></button>`).join('')}</div>`;
            }).join('');
      }
      case 4: {
        const spent = Object.values(d.base).reduce((a,v)=>a+(POINT_COST[v]??99),0);
        let body = `<div class="row">${[['padrao','Padrão 15,14,13,12,10,8'],['compra','Compra de pontos (27)'],['rolar','Rolar 4d6'],['manual','Manual']].map(([m,l])=>`<button class="small${d.method===m?'':' ghost'}" onclick="Wizard.method('${m}')">${l}</button>`).join('')}</div>`;
        if (d.method === 'rolar') body += `<div class="row"><button class="small" onclick="Wizard.rollAbilities()">🎲 Rolar atributos</button><span id="wizRollOut" class="muted">${d.rolled.length?('rolados: '+d.rolled.join(', ')):'4d6 descartando o menor, seis vezes'}</span></div>`;
        if (d.method === 'compra') body += `<p class="${spent>27?'err':'muted'}">Pontos gastos: ${spent}/27</p>`;
        const pool = d.method==='padrao' ? STANDARD : d.method==='rolar' && d.rolled.length ? d.rolled : null;
        body += `<div class="grid g3">${R.AB.map(k=>`<div><label>${R.AB_PT[k]}</label>
          ${pool ? `<select onchange="Wizard.assign('${k}',+this.value)">${[...new Set(pool)].sort((a,b)=>b-a).map(v=>`<option ${d.base[k]===v?'selected':''}>${v}</option>`).join('')}</select>`
                 : `<input type="number" min="${d.method==='compra'?8:3}" max="${d.method==='compra'?15:18}" value="${d.base[k]}" onchange="Wizard.assign('${k}',+this.value)">`}
          <span class="muted">final ${finalAbilities()[k]} (${R.mod(finalAbilities()[k])>=0?'+':''}${R.mod(finalAbilities()[k])}) com antecedente</span></div>`).join('')}</div>`;
        return `<h3>Atributos</h3>` + body;
      }
      case 5: {
        const fixed = bg ? bg.skills : [];
        const list = cls.skillList || SKILLS.map(s=>s[0]);
        const expCount = expertiseCap();
        return `<h3>Perícias da classe (${d.classSkills.length}/${cls.skills})</h3>
          <p class="muted">Do antecedente, já vêm: ${fixed.join(', ') || '—'}.</p>
          <div class="wiz-grid">${list.map(n=>`<button type="button" class="wiz-card${d.classSkills.includes(n)?' on':''}" ${fixed.includes(n)?'disabled':''} onclick="Wizard.toggleSkill('${n}')"><b>${n}</b><span>${fixed.includes(n)?'antecedente':''}</span></button>`).join('')}</div>
          ${sp && sp.extraSkill ? `<h3>Perícia extra do Humano</h3><div class="wiz-grid">${SKILLS.map(([n])=>`<button type="button" class="wiz-card${d.extraSkill===n?' on':''}" onclick="Wizard.pick('extraSkill','${n}')"><b>${n}</b></button>`).join('')}</div>`:''}
          ${expCount ? `<h3>Especialização (expertise ×${expCount})</h3><div class="wiz-grid">${[...fixed,...d.classSkills].map(n=>`<button type="button" class="wiz-card${d.expertise.includes(n)?' on':''}" onclick="Wizard.toggleExpertise('${n}')"><b>${n}</b></button>`).join('')}</div>`:''}`;
      }
      case 6: {
        const q = d.spellSearch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
        const hbSpells = hbOf('spell').filter(it => !q ||
          it.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q));
        const hbHtml = hbSpells.length
          ? `<h3>🧪 Magias homebrew</h3><div class="wiz-grid">${hbSpells.map(it => {
              const data = it.data || {}, lvl = Math.max(0, Math.min(9, +data.level || 0));
              const sel = d.hbSpellIds.some(id => String(id) === String(it.id));
              return `<button type="button" class="wiz-card wide${sel?' on':''}" onclick="Wizard.toggleHbSpell(${+it.id})"><b>🧪 ${esc(it.name)}</b><span>${lvl===0?'truque':lvl+'º nível'}${data.school ? ' · ' + esc(data.school) : ''}${data.damage ? ' · dano ' + esc(data.damage) : ''} · ${esc(hbOwner(it))}${it.description ? ' · ' + esc(it.description) : ''}</span></button>`;
            }).join('')}</div>`
          : hbSectionTitle('Magias');
        if (!cls.cast) return `<h3>Magias</h3><p class="muted">${esc(d.className)} não conjura neste nível — pode avançar. Talentos como Iniciado em Magia adicionam magias depois, na ficha.${hbSpells.length ? ' Suas magias homebrew podem entrar mesmo assim:' : ''}</p>
          <input placeholder="Buscar magia..." value="${esc(d.spellSearch)}" oninput="Wizard.spellSearch(this.value)">${hbHtml}`;
        const nc = cls.cantrips(d.level), np = cls.prepared(d.level, draftChar());
        const disp = s => typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name;
        const avail = R.SPELLS.filter(s=>s.classes.includes(d.className) && (!q
          || disp(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q)));
        const row = s => { const sel = s.level===0 ? d.cantrips.includes(s.name) : d.spells.includes(s.name);
          const det = typeof spellDetailFor === 'function' ? spellDetailFor(s.name) : '';
          return `<button type="button" class="wiz-card wide${sel?' on':''}" onclick="Wizard.toggleSpell('${s.name.replace(/'/g,"\\'")}',${s.level})"><b>${esc(disp(s))}</b><span>${s.level===0?'truque':s.level+'º nível'}${det ? ' · ' + esc(det) : ''}</span></button>`; };
        return `<h3>Magias de ${esc(d.className)}${hbClass() ? ' 🧪' : ''}</h3>
          <p class="muted">Truques: ${d.cantrips.length + hbSpellCount(true)}/${nc} · Preparadas: ${d.spells.length + hbSpellCount(false)}/${np} (pode preparar menos e completar depois; homebrew conta no limite)</p>
          <input placeholder="Buscar magia em português ou inglês..." value="${esc(d.spellSearch)}" oninput="Wizard.spellSearch(this.value)">
          <h3>Truques</h3><div class="wiz-grid">${avail.filter(s=>s.level===0).map(row).join('')||'<p class="muted">Nenhum.</p>'}</div>
          <h3>Magias</h3><div class="wiz-grid">${avail.filter(s=>s.level>0).map(row).join('')||'<p class="muted">Nenhuma.</p>'}</div>${hbHtml}`;
      }
      case 7: {
        const armorOpts = Object.keys(R.ARMORS);
        return `<h3>Equipamento inicial da classe</h3>
          ${cls.equip.map((opt,i)=>`<button type="button" class="wiz-card wide${d.classEquip===i?' on':''}" onclick="Wizard.pick('classEquip',${i})"><b>Opção ${i===0?'A':'B'}</b><span>${opt.join(' · ')}</span></button>`).join('')}
          <h3>Equipamento do antecedente</h3>
          <div class="row"><button class="small${d.bgEquip==='itens'?'':' ghost'}" onclick="Wizard.pick('bgEquip','itens')">Itens: ${bg?bg.equip.join(', '):''}</button>
          <button class="small${d.bgEquip==='ouro'?'':' ghost'}" onclick="Wizard.pick('bgEquip','ouro')">50 PO</button></div>
          <h3>Armadura equipada (manda na CA)</h3>
          <div class="row"><select onchange="Wizard.pick('armor',this.value)" style="width:auto">${armorOpts.map(a=>`<option ${d.armor===a?'selected':''}>${a}</option>`).join('')}</select>
          <label style="display:inline"><input type="checkbox" style="width:auto" ${d.shield?'checked':''} onchange="Wizard.pick('shield',this.checked)"> Escudo (+2 CA)</label></div>
          <h3>Armas (viram ataques automáticos)</h3>
          <div class="wiz-grid">${Object.entries(R.WEAPONS).map(([n,w])=>`<button type="button" class="wiz-card${d.weapons.includes(n)?' on':''}" onclick="Wizard.toggleWeapon('${n}')"><b>${n}</b><span>${w.dmg} ${w.type} · maestria ${w.mastery}</span></button>`).join('')}</div>
          ${hbOf('item').length ? `<h3>🧪 Itens homebrew (entram no inventário)</h3>
          <div class="wiz-grid">${hbOf('item').map(it => {
            const data = it.data || {};
            const sel = d.hbItemIds.some(id => String(id) === String(it.id));
            return `<button type="button" class="wiz-card wide${sel?' on':''}" onclick="Wizard.toggleHbItem(${+it.id})"><b>🧪 ${esc(it.name)}</b><span>${+data.weightKg ? String(data.weightKg).replace('.', ',') + ' kg · ' : ''}${data.price ? esc(data.price) + ' · ' : ''}${data.rarity ? esc(data.rarity) + ' · ' : ''}${esc(hbOwner(it))}${it.description ? ' · ' + esc(it.description) : ''}</span></button>`;
          }).join('')}</div>` : hbSectionTitle('Itens')}`;
      }
      case 8: return `<h3>Identidade</h3>
        <div class="grid g2">
          <div><label>Nome</label><div class="row"><input id="wizName" value="${esc(d.name)}" oninput="Wizard.pick('name',this.value,true)" style="flex:1">
            <button class="small ghost" onclick="Wizard.randomName()">🎲 Gerar</button></div></div>
          <div><label>Alinhamento</label><select onchange="Wizard.pick('alignment',this.value)">${R.ALIGNMENTS.map(a=>`<option ${d.alignment===a?'selected':''}>${a}</option>`).join('')}</select></div>
          <div><label>Retrato (opcional)</label><input type="file" accept="image/*" onchange="Wizard.portrait(this)">
            ${d.portrait?`<img src="${d.portrait}" alt="Retrato" style="width:84px;height:84px;object-fit:cover;border:3px solid var(--ink);border-radius:8px;margin-top:6px">`:`<div class="wiz-initial">${esc((d.name||'?').slice(0,1).toUpperCase())}</div>`}</div>
        </div>`;
      case 9: {
        const c = draftChar(), der = R.derive(c), p = problems();
        return `<h3>Revisão</h3>
          <p><b>${esc(c.name)}</b> — ${esc(c.species)}${c.lineage?' ('+esc(c.lineage)+')':''}, ${esc(c.className)}${c.subclass?' · '+esc(c.subclass):''} nível ${c.level}, ${esc(c.background)}, ${esc(c.alignment)}</p>
          <p>CA ${der.ac.value} (${esc(der.ac.why)}) · PV ${c.hpMax} · Iniciativa ${der.initiative>=0?'+':''}${der.initiative} · Percepção passiva ${der.passivePerception}${der.spellAtk!=null?` · Magia +${der.spellAtk}/CD ${der.spellDc}`:''} · Ouro ${c.gold} PO</p>
          <p class="muted">Perícias: ${Object.keys(c.skills).join(', ')||'—'}<br>Talentos: ${c.feats.join(', ')||'—'}<br>
          Ataques: ${c.attacks.map(a=>a.name+' '+(a.bonus>=0?'+':'')+a.bonus+' ('+a.damage+')').join(' · ')||'—'}<br>
          Magias: ${c.spells.map(s=>(typeof spellDisplayName==='function'?spellDisplayName(s.name):s.name)+(s.homebrew?' 🧪':'')).join(', ')||'—'}<br>Itens: ${c.inventory.map(i=>i.name+(i.qty>1?' ×'+i.qty:'')+(i.homebrew?' 🧪':'')).join(', ')||'—'}</p>
          ${p.length?`<p class="err">Falta: ${p.join('; ')}.</p>`:'<p><b>Tudo escolhido. Pode criar!</b></p>'}`;
      }
    }
    return '';
  }
  function previewHtml() {
    const c = draftChar(), der = R.derive(c);
    return `<div class="wiz-preview">
      ${c.portrait?`<img src="${c.portrait}" alt="">`:`<div class="wiz-initial">${esc((c.name||'?').slice(0,1).toUpperCase())}</div>`}
      <b>${esc(c.name)}</b><span class="muted">${esc(c.className)} ${c.level} · ${esc(c.species)}</span>
      <div class="wiz-stats">
        <span>CA<b>${der.ac.value}</b></span><span>PV<b>${c.hpMax}</b></span>
        <span>INIC<b>${der.initiative>=0?'+':''}${der.initiative}</b></span><span>PERC<b>${der.passivePerception}</b></span>
        ${der.spellAtk!=null?`<span>MAGIA<b>+${der.spellAtk}</b></span><span>CD<b>${der.spellDc}</b></span>`:''}
      </div>
      <div class="wiz-abs">${R.AB.map(k=>`<span>${k.toUpperCase()}<b>${c.abilities[k]}</b><i>${der.mods[k]>=0?'+':''}${der.mods[k]}</i></span>`).join('')}</div>
      <span class="muted">${esc(der.ac.why)}</span>
    </div>`;
  }
  let creating = false;
  function render() {
    let ov = document.getElementById('wizardOverlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'wizardOverlay'; document.body.appendChild(ov); }
    const sameStep = ov.dataset.step === String(step);
    const bodyEl = ov.querySelector('.wiz-body');
    const bodyScroll = sameStep && bodyEl ? bodyEl.scrollTop : 0;
    const listScrolls = sameStep
      ? [...ov.querySelectorAll('.feat-scroll')].map(el => el.scrollTop) : [];
    ov.innerHTML = `<div class="wiz-box" role="dialog" aria-label="Criação guiada de personagem">
      <div class="wiz-head"><h2 style="margin:0">Criação guiada${npcCampaignId ? ' — ficha de NPC' : ''}</h2>
        <ol class="wiz-steps">${STEPS.map((s,i)=>`<li class="${i===step?'on':i<step?'done':''}" onclick="Wizard.go(${i})">${s}</li>`).join('')}</ol>
        <button class="small ghost" onclick="Wizard.close()">✕</button></div>
      <div class="wiz-main"><div class="wiz-body">${stepHtml()}</div><aside>${previewHtml()}</aside></div>
      <div class="wiz-foot">
        <button class="ghost" ${step===0?'disabled':''} onclick="Wizard.go(${step-1})">← Voltar</button>
        <span class="muted">${problems().length?('Falta: '+problems()[0]):'Tudo certo até aqui ✓'}</span>
        ${step<STEPS.length-1?`<button onclick="Wizard.go(${step+1})">Avançar →</button>`
          :`<button id="wizCreateBtn" onclick="Wizard.create()" ${problems().length || creating ? 'disabled' : ''}>${creating ? 'Criando…' : npcCampaignId ? 'Criar ficha de NPC' : 'Criar personagem'}</button>`}
      </div></div>`;
    ov.dataset.step = String(step);
    if (sameStep) {
      const nb = ov.querySelector('.wiz-body');
      if (nb) nb.scrollTop = bodyScroll;
      ov.querySelectorAll('.feat-scroll').forEach((el, i) => {
        if (listScrolls[i] != null) el.scrollTop = listScrolls[i];
      });
    }
  }
  window.Wizard = {
    open(opts) {
      if (window.loadClassDetails) loadClassDetails();
      d = fresh(); step = 0; creating = false;
      npcCampaignId = opts && opts.npcCampaignId || null;
      // Item vindo da 🌐 comunidade (Oficina → Usar na guiada): entra
      // na lista de homebrews e já pré-selecionado no passo dele.
      const pendingHb = opts && opts.homebrewItem ? opts.homebrewItem : null;
      const applyPendingHb = () => {
        if (!pendingHb || !d) return;
        if (!hbItems.some(i => String(i.id) === String(pendingHb.id))) {
          hbItems = [...hbItems, pendingHb];
        }
        const it = hbById(pendingHb.id) || pendingHb;
        if (it.kind === 'species') {
          d.species = it.name; d.speciesHbId = it.id;
          d.lineage = (it.data || {}).lineage || '';
        } else if (it.kind === 'class') {
          d.className = it.name; d.classHbId = it.id;
          d.armor = 'Couro'; d.shield = false;
        } else if (it.kind === 'spell') {
          if (!d.hbSpellIds.some(id => String(id) === String(it.id))) d.hbSpellIds.push(it.id);
        } else if (it.kind === 'item') {
          if (!d.hbItemIds.some(id => String(id) === String(it.id))) d.hbItemIds.push(it.id);
        } else if (it.kind === 'feat') {
          d.featChoice = it.name; d.hbFeatId = it.id;
        }
      };
      // Homebrews meus + compartilhados comigo via campanha (o
      // servidor filtra); chegam async e a tela redesenha sem perder
      // o que já foi escolhido.
      hbLoaded = false; hbErr = '';
      if (typeof api === 'function') {
        api('/api/homebrew').then(r => {
          hbItems = Array.isArray(r.items) ? r.items : [];
          hbLoaded = true;
          applyPendingHb();
          if (document.getElementById('wizardOverlay')) render();
        }).catch(e => {
          hbErr = e && e.message ? e.message : String(e);
          hbLoaded = true;
          applyPendingHb();
          if (document.getElementById('wizardOverlay')) render();
        });
      } else { hbLoaded = true; applyPendingHb(); }
      render();
    },
    close() { const ov = document.getElementById('wizardOverlay'); if (ov) ov.remove(); },
    go(i) { step = Math.max(0, Math.min(STEPS.length-1, i)); render(); },
    pick(key, value, silent) {
      const oldLevel = d.level, oldSubclass = d.subclass;
      if (key === 'level') value = Math.max(1, Math.min(20, +value || 1));
      d[key] = value;
      if (key === 'species') {
        d.lineage = ''; d.speciesHbId = null; d.speciesChoices = {};
        d.extraSkill = ''; d.featChoice = ''; d.hbFeatId = null;
      }
      if (key === 'featChoice') d.hbFeatId = null;
      if (key === 'level' && value < oldLevel) pruneForLevelDown(oldLevel, oldSubclass);
      if (key === 'subclass' && value !== oldSubclass) pruneChoices(d.level, oldSubclass);
      if (key === 'lineage') {
        d.speciesChoices.speciesLineage = value ? [value] : [];
      }
      if (key === 'extraSkill') d.speciesChoices.speciesSkill = value ? [value] : [];
      if (key === 'featChoice') d.speciesChoices.speciesFeat = value ? [value] : [];
      if (key === 'background') { const bg = R.BACKGROUNDS[value]; if (bg) { d.bgPlus2 = bg.abs[0]; d.bgPlus1 = bg.abs[1]; } }
      if (key === 'bgPlus2' && d.bgPlus1 === value) { const bg = R.BACKGROUNDS[d.background]; d.bgPlus1 = bg.abs.find(k=>k!==value); }
      if (key === 'className') { d.classHbId = null; d.classSkills = []; d.cantrips = []; d.spells = []; d.hbSpellIds = []; d.subclass = ''; d.classEquip = 0; d.choices = {}; d.asiPicks = {}; d.expertise = [];
        const cls = R.CLASSES[value]; d.armor = cls.armor.includes('pesada')||cls.armor.includes('todas') ? 'Cota de Malha' : cls.armor.includes('média') ? 'Couro Batido' : cls.armor.includes('leve') ? 'Couro' : 'Nenhuma';
        d.shield = /escudos/.test(cls.armor); }
      if (!silent) render(); else { const p = document.querySelector('.wiz-preview'); if (p) p.outerHTML = previewHtml(); }
      // Clicar em raça/classe com opções abre o pop-up de escolhas.
      if (!silent && (key === 'species' || key === 'lineage')) openSpeciesChoices();
      if (!silent && (key === 'className' || key === 'subclass' ||
          (key === 'level' && value > oldLevel))) openClassChoices();
    },
    openSpeciesChoices, openClassChoices,
    pickSpeciesHb(id) {
      const it = hbById(id); if (!it) return;
      d.species = it.name; d.speciesHbId = it.id;
      d.lineage = (it.data || {}).lineage || '';
      d.extraSkill = ''; d.featChoice = ''; d.hbFeatId = null;
      d.speciesChoices = {};
      render();
    },
    pickClassHb(id) {
      const it = hbById(id); if (!it) return;
      d.className = it.name; d.classHbId = it.id;
      d.classSkills = []; d.cantrips = []; d.spells = []; d.hbSpellIds = []; d.subclass = '';
      d.classEquip = 0; d.choices = {}; d.asiPicks = {}; d.expertise = [];
      d.armor = 'Couro'; d.shield = false;
      render();
    },
    pickFeatHb(id) {
      const it = hbById(id); if (!it) return;
      d.featChoice = it.name; d.hbFeatId = it.id;
      d.speciesChoices.speciesFeat = [it.name]; render();
    },
    asiPickFeatHb(level, id) {
      const it = hbById(id); if (!it) return;
      Wizard.asiPick(level, 'feat', it.name);
    },
    toggleHbSpell(id) {
      const it = hbById(id); if (!it) return;
      if (d.hbSpellIds.some(x => String(x) === String(id))) {
        d.hbSpellIds = d.hbSpellIds.filter(x => String(x) !== String(id));
      } else {
        const cls = classDef();
        const lvl = Math.max(0, Math.min(9, +(it.data || {}).level || 0));
        if (cls.cast) {
          if (lvl === 0 && d.cantrips.length + hbSpellCount(true) >= cls.cantrips(d.level)) { render(); return; }
          if (lvl > 0 && d.spells.length + hbSpellCount(false) >= cls.prepared(d.level, draftChar())) { render(); return; }
        }
        d.hbSpellIds.push(it.id);
      }
      render();
    },
    toggleHbItem(id) {
      const it = hbById(id); if (!it) return;
      d.hbItemIds = d.hbItemIds.some(x => String(x) === String(id))
        ? d.hbItemIds.filter(x => String(x) !== String(id))
        : [...d.hbItemIds, it.id];
      render();
    },
    method(m) {
      d.method = m;
      const ranked = R.AB.slice().sort((a, b) => (d.base[b] || 10) - (d.base[a] || 10));
      if (m === 'padrao') ranked.forEach((k, i) => { d.base[k] = STANDARD[i]; });
      else if (m === 'rolar' && d.rolled.length) {
        const pool = d.rolled.slice().sort((a, b) => b - a);
        ranked.forEach((k, i) => { d.base[k] = pool[i]; });
      } else if (m === 'compra') {
        R.AB.forEach(k => { d.base[k] = Math.max(8, Math.min(15, +d.base[k] || 8)); });
        let spent = Object.values(d.base).reduce((a, v) => a + (POINT_COST[v] ?? 99), 0);
        while (spent > 27) {
          const k = R.AB.filter(x => d.base[x] > 8)
            .sort((a, b) => d.base[b] - d.base[a])[0];
          if (!k) break;
          spent -= (POINT_COST[d.base[k]] ?? 0) - (POINT_COST[d.base[k] - 1] ?? 0);
          d.base[k] -= 1;
        }
      } else if (m === 'manual') {
        R.AB.forEach(k => { d.base[k] = Math.max(3, Math.min(18, +d.base[k] || 10)); });
      }
      render();
    },
    assign(k, v) {
      v = +v;
      if (!Number.isFinite(v)) { render(); return; }
      if (d.method === 'compra') v = Math.max(8, Math.min(15, v));
      else if (d.method === 'manual') v = Math.max(3, Math.min(18, v));
      else if (d.method === 'padrao' || (d.method === 'rolar' && d.rolled.length)) {
        const pool = d.method === 'padrao' ? STANDARD : d.rolled;
        const other = R.AB.find(x => x !== k && d.base[x] === v &&
          pool.filter(n => n === v).length < R.AB.filter(x => d.base[x] === v).length);
        if (other && d.base[k] !== v) d.base[other] = d.base[k];
      }
      d.base[k] = v; render();
    },
    rollAbilities() {
      d.rolled = Array.from({length:6}, () => {
        const dice = Array.from({length:4},()=>1+Math.floor(Math.random()*6)).sort((a,b)=>b-a);
        return dice[0]+dice[1]+dice[2];
      }).sort((a,b)=>b-a);
      R.AB.forEach((k,i)=>d.base[k]=d.rolled[i]);
      render();
    },
    toggleSkill(n) {
      const cls = classDef();
      if (d.classSkills.includes(n)) d.classSkills = d.classSkills.filter(x=>x!==n);
      else if (d.classSkills.length < cls.skills) d.classSkills.push(n);
      render();
    },
    toggleExpertise(n) {
      if (d.expertise.includes(n)) d.expertise = d.expertise.filter(x=>x!==n);
      else if (d.expertise.length < expertiseCap()) d.expertise.push(n);
      render();
    },
    toggleSpell(name, level) {
      const cls = classDef();
      if (level === 0) {
        if (d.cantrips.includes(name)) d.cantrips = d.cantrips.filter(x=>x!==name);
        else if (d.cantrips.length + hbSpellCount(true) < cls.cantrips(d.level)) d.cantrips.push(name);
      } else {
        if (d.spells.includes(name)) d.spells = d.spells.filter(x=>x!==name);
        else if (d.spells.length + hbSpellCount(false) < cls.prepared(d.level, draftChar())) d.spells.push(name);
      }
      render();
    },
    spellSearch(v) { d.spellSearch = v; render();
      const inp = document.querySelector('#wizardOverlay input[placeholder^="Buscar"]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } },
    toggleChoice(key, name, count) {
      const pick = d.choices[key] || [];
      d.choices[key] = pick.includes(name) ? pick.filter(x => x !== name)
        : count === 1 ? [name] : pick.length < count ? [...pick, name] : pick;
      render();
    },
    asiPick(level, field, value) {
      d.asiPicks[level] = Object.assign({ type:'ability', mode:'2', plus2:'', plus1a:'', plus1b:'', feat:'' },
        d.asiPicks[level], { [field]: value });
      render();
    },
    featSearch(v) { d.featSearch = v; render();
      const inp = document.querySelector('#wizardOverlay input[placeholder^="Buscar talento"]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } },
    toggleWeapon(n) {
      d.weapons = d.weapons.includes(n) ? d.weapons.filter(x=>x!==n) : [...d.weapons, n];
      render();
    },
    randomName() { d.name = R.NAMES[Math.floor(Math.random()*R.NAMES.length)]; render(); },
    async portrait(input) {
      const file = input.files[0]; input.value = ''; if (!file) return;
      if (window.ImageRatio) {
        try {
          const image = await ImageRatio.pick(file,
            { title: 'Retrato', defaultRatio: '1:1', maxSide: 512, quality: 0.82 });
          if (!image) return; // cancelou no ajustador de proporção
          d.portrait = image.dataUrl; render();
        } catch (e) { alert(e.message); }
        return;
      }
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 512;
        const ctx = cv.getContext('2d');
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width-s)/2, (img.height-s)/2, s, s, 0, 0, 512, 512);
        d.portrait = cv.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(img.src); render();
      };
      img.src = URL.createObjectURL(file);
    },
    async create() {
      if (creating) return;
      creating = true;
      const btn = document.getElementById('wizCreateBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Criando…'; }
      try {
        if (window.loadClassDetails) await loadClassDetails();
        const c = draftChar();
        if (npcCampaignId && window.GmPanel) {
          // Mesma criação guiada, mas a ficha nasce na pasta de NPCs da
          // campanha (sem contar no limite da conta do mestre).
          const r = await GmPanel.createNpcSheet(npcCampaignId, c);
          Wizard.close();
          if (r.character && window.SheetWindows) SheetWindows.openData(r.character, { readonly: false });
          return;
        }
        const r = await api('/api/characters', { data: c, campaignId: activeCampaign });
        Wizard.close(); if (window.exitCharCreate) exitCharCreate();
        await refresh(); openSheet(r.id);
      } catch (e) { alert(e.message); }
      finally {
        creating = false;
        const b2 = document.getElementById('wizCreateBtn');
        if (b2) { b2.disabled = false; b2.textContent = npcCampaignId ? 'Criar ficha de NPC' : 'Criar personagem'; }
      }
    },
  };
  const btn = document.getElementById('newGuided');
  if (btn) btn.onclick = () => Wizard.open();
})();
