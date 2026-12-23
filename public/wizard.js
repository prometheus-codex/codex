// CODEX — criação guiada dinâmica: tudo escolhido passo a passo, prévia ao vivo.
(function () {
  const R = RULES;
  const STANDARD = [15, 14, 13, 12, 10, 8];
  const POINT_COST = { 8:0, 9:1, 10:2, 11:3, 12:4, 13:5, 14:7, 15:9 };
  let d = null, step = 0, npcCampaignId = null;

  function fresh() {
    return { name:'', species:'Humano', lineage:'', background:'Guarda', className:'Guerreiro', subclass:'',
      level:1, alignment:'Neutro e Bom', portrait:'',
      method:'padrao', base:{str:15,dex:14,con:13,int:12,wis:10,cha:8}, rolled:[],
      bgMode:'2-1', bgPlus2:'str', bgPlus1:'con',
      classSkills:[], extraSkill:'', expertise:[],
      cantrips:[], spells:[], spellSearch:'',
      classEquip:0, bgEquip:'itens', armor:'', shield:false, weapons:[], gold:0,
      featChoice:'', choices:{}, asiPicks:{}, featSearch:'' };
  }
  function finalAbilities() {
    const bg = R.BACKGROUNDS[d.background];
    const ab = { ...d.base };
    if (bg) {
      if (d.bgMode === '1-1-1') bg.abs.forEach(k => ab[k] += 1);
      else { ab[d.bgPlus2] += 2; ab[d.bgPlus1] += 1; }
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
    const cls = R.CLASSES[d.className], bg = R.BACKGROUNDS[d.background], sp = R.SPECIES[d.species];
    const abilities = baseAbilities();
    const skills = {};
    [...(bg ? bg.skills : []), ...d.classSkills, ...(d.extraSkill ? [d.extraSkill] : [])]
      .forEach(n => skills[n] = Math.max(skills[n] || 0, 1));
    d.expertise.forEach(n => { if (skills[n]) skills[n] = 2; });
    const feats = [];
    if (bg) feats.push(bg.feat);
    if (sp && sp.extraFeat) feats.push(d.featChoice || 'Alerta');
    const c = { name: d.name || 'Sem nome', className: d.className, subclass: d.level >= 3 ? d.subclass : '',
      species: d.species, lineage: d.lineage, background: d.background, level: d.level,
      alignment: d.alignment, abilities, skills,
      saveProficiencies: Object.fromEntries((cls ? cls.saves : []).map(k => [k, true])),
      feats, acMode:'auto', equippedArmor: d.armor || 'Nenhuma', equippedShield: d.shield,
      hpMode:'auto', speed: sp ? sp.speed : '9 m', portrait: d.portrait, gold: d.gold,
      spells: [...d.cantrips.map(n=>({name:n,level:0,prepared:true})),
               ...d.spells.map(n=>{const s=R.SPELLS.find(x=>x.name===n);return{name:n,level:s?s.level:1,prepared:true};})],
      attacks: [], inventory: [], conditions: [], resourceState: {}, featState: {} };
    // Características automáticas de todos os níveis + escolhas (subclasse,
    // estilo, invocações, manobras, maestria, talentos/Aumentos de Atributo)
    for (let l = 1; l <= d.level; l++) {
      const picks = {};
      if (d.asiPicks[l]) picks['asi' + l] = d.asiPicks[l];
      if (l === d.level) Object.assign(picks, d.choices, d.level >= 3 && d.subclass ? { subclass:[d.subclass] } : {});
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
    c.inventory = inv;
    const det = PROGRESSION.SPECIES_DETAIL[d.species];
    const speciesLines = det ? det.traits.map(([n, t]) => n + ': ' + t) : (sp ? sp.traits : []);
    const linDet = det && d.lineage ? det.lineages[d.lineage] : null;
    if (linDet) linDet.traits.forEach(([n, t]) => speciesLines.push(n + ' (' + d.lineage + '): ' + t));
    c.features = [...speciesLines, c.features].filter(Boolean).join('\n');
    c.notes = [d.lineage?('Linhagem: '+d.lineage):'', bg?('Ferramenta do antecedente: '+bg.tool):''].filter(Boolean).join('\n');
    return c;
  }
  function problems() {
    const p = [], cls = R.CLASSES[d.className], sp = R.SPECIES[d.species];
    if (!d.name.trim()) p.push('dê um nome ao personagem');
    if (sp && sp.lineages.length && !d.lineage) p.push('escolha a linhagem da espécie');
    if (cls && d.classSkills.length < cls.skills) p.push(`escolha ${cls.skills} perícias da classe (${d.classSkills.length}/${cls.skills})`);
    if (sp && sp.extraSkill && !d.extraSkill) p.push('escolha a perícia extra do Humano');
    if (d.level >= 3 && !d.subclass) p.push('escolha a subclasse (3º nível)');
    if (cls && cls.cast) {
      const nc = cls.cantrips(d.level), np = cls.prepared(d.level, draftChar());
      if (d.cantrips.length < nc) p.push(`escolha ${nc} truques (${d.cantrips.length}/${nc})`);
      if (np > 0 && d.spells.length < Math.min(np, 1)) p.push('escolha ao menos uma magia preparada');
    }
    if (d.method === 'compra') {
      const spent = Object.values(d.base).reduce((a,v)=>a+(POINT_COST[v]??99),0);
      if (spent > 27) p.push('compra de pontos passou de 27');
    }
    PROGRESSION.choicesUpTo(d.className, d.level, { subclass: d.subclass }).forEach(ch => {
      if (ch.kind === 'subclass' || ch.kind === 'expertise') return;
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

  const STEPS = ['Espécie','Antecedente','Classe','Características','Atributos','Perícias','Magias','Equipamento','Identidade','Revisão'];
  function cardGrid(items, selected, onclick, render) {
    return `<div class="wiz-grid">${items.map(it => `
      <button type="button" class="wiz-card${selected(it)?' on':''}" onclick="${onclick(it)}">${render(it)}</button>`).join('')}</div>`;
  }
  function stepHtml() {
    const cls = R.CLASSES[d.className], bg = R.BACKGROUNDS[d.background], sp = R.SPECIES[d.species];
    switch (step) {
      case 0: {
        const det = PROGRESSION.SPECIES_DETAIL[d.species] || {};
        const linDet = det.lineages && d.lineage ? det.lineages[d.lineage] : null;
        return `<h3>Quem você é?</h3>` + cardGrid(Object.keys(R.SPECIES), s=>s===d.species,
          s=>`Wizard.pick('species','${s}')`,
          s=>{ const dd = PROGRESSION.SPECIES_DETAIL[s] || {};
            return `<b>${s}</b><span>${esc(dd.size || '')} · deslocamento ${esc(dd.speed || R.SPECIES[s].speed)}${dd.darkvision && dd.darkvision !== '—' ? ' · visão no escuro ' + esc(dd.darkvision) : ''}</span><span>${esc((dd.desc || '').split('.')[0])}.</span>`; })
          + `<div class="species-detail"><h3>${esc(d.species)} — o que ela faz</h3>
             <p>${esc(det.desc || '')}</p>
             <div class="species-meta"><span>Tamanho: ${esc(det.size || '—')}</span><span>Deslocamento: ${esc(det.speed || '')}</span>
             <span>Visão no escuro: ${esc(det.darkvision || '—')}</span><span>Longevidade: ${esc(det.lifespan || '—')}</span>
             <span>Idiomas: ${esc(det.languages || '—')}</span></div>
             <ul class="trait-list">${(det.traits || []).map(([n, t]) => `<li><b>${esc(n)}:</b> ${esc(t)}</li>`).join('')}</ul></div>`
          + (sp && sp.lineages.length ? `<h3>Linhagem</h3>` + cardGrid(sp.lineages, s=>s===d.lineage,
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
           ${sp && sp.extraFeat ? `<h3>Talento de origem extra (Humano)</h3><div class="feat-scroll">${(typeof FEATS!=='undefined'?FEATS:[]).filter(([pt,en,cat])=>cat==='Origem').map(([pt,en,cat,desc])=>`<button type="button" class="wiz-card wide lu-feat${(d.featChoice||'Alerta')===pt?' on':''}" onclick="Wizard.pick('featChoice','${esc(pt).replace(/'/g,"\\'")}')"><b>${esc(pt)}</b><span>${esc(desc)}</span></button>`).join('')}</div>`:''}`;
      case 2: return `<h3>Qual é a sua vocação?</h3>
        <div class="row"><label>Nível inicial <input type="number" min="1" max="20" value="${d.level}" style="width:80px" onchange="Wizard.pick('level',Math.max(1,Math.min(20,+this.value||1)))"></label></div>`
        + cardGrid(Object.keys(R.CLASSES), s=>s===d.className, s=>`Wizard.pick('className','${s}')`,
          s=>{const c=R.CLASSES[s];return `<b>${s}</b><span>d${c.die} · resist. ${c.saves.map(k=>R.AB_PT[k]).join('/')} · ${c.features.join(' · ')}</span>`;})
        + (d.level >= 3 ? `<h3>Subclasse (3º nível)</h3>` + cardGrid((typeof SUBCLASSES!=='undefined'?SUBCLASSES[d.className]||[]:[]),
            s=>s===d.subclass, s=>`Wizard.pick('subclass','${s}')`,
            s=>{ const info = (typeof SUBCLASS_INFO!=='undefined'?SUBCLASS_INFO:[]).find(([c,pt])=>c===d.className&&pt===s);
              return `<b>${s}</b><span>${esc(info ? info[3] : '')}</span>`; })
          : '<p class="muted">Subclasse entra no 3º nível — ao subir de nível, a ficha pede a escolha com descrição de cada uma.</p>');
      case 3: {
        const feats = PROGRESSION.featuresUpTo(d.className, d.level);
        const chs = PROGRESSION.choicesUpTo(d.className, d.level, { subclass: d.subclass })
          .filter(ch => ch.kind !== 'subclass' && ch.kind !== 'expertise');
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
                   `<button type="button" class="wiz-card wide lu-feat${pick.feat===pt?' on':''}" onclick="Wizard.asiPick(${lvl},'feat','${esc(pt).replace(/'/g,"\\'")}')"><b>${esc(pt)}</b><span>${esc(cat)} · ${esc(desc)}</span></button>`).join('') || '<p class="muted">Nenhum talento encontrado.</p>'}</div>`);
        };
        return `<h3>Características de ${d.className} até o ${d.level}º nível</h3>
          <p class="muted">Entram na ficha automaticamente. As escolhas da classe aparecem abaixo, com descrição.</p>
          <ul class="trait-list">${feats.map(f => `<li><b>${f.level}º — ${esc(f.name)}:</b> ${esc(f.desc)}</li>`).join('')}</ul>`
          + chs.map(ch => ch.kind === 'asi'
              ? `<h3>${esc(ch.title)}</h3>` + asiHtml(ch)
              : `<h3>${esc(ch.title)} (${(d.choices[ch.key] || []).length}/${ch.count})</h3>
                 <div class="wiz-grid">${(ch.options || []).map(o =>
                   `<button type="button" class="wiz-card${(d.choices[ch.key] || []).includes(o.name)?' on':''}" onclick="Wizard.toggleChoice('${ch.key}','${esc(o.name).replace(/'/g,"\\'")}',${ch.count})"><b>${esc(o.label || o.name)}</b><span>${esc(o.desc || '')}</span></button>`).join('')}</div>`).join('');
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
        const expCount = d.className==='Ladino' ? (d.level>=6?4:2)
          : d.className==='Bardo' && d.level>=2 ? (d.level>=9?4:2)
          : d.className==='Patrulheiro' && d.level>=2 ? (d.level>=9?3:1)
          : d.className==='Mago' && d.level>=2 ? 1 : 0;
        return `<h3>Perícias da classe (${d.classSkills.length}/${cls.skills})</h3>
          <p class="muted">Do antecedente, já vêm: ${fixed.join(', ') || '—'}.</p>
          <div class="wiz-grid">${list.map(n=>`<button type="button" class="wiz-card${d.classSkills.includes(n)?' on':''}" ${fixed.includes(n)?'disabled':''} onclick="Wizard.toggleSkill('${n}')"><b>${n}</b><span>${fixed.includes(n)?'antecedente':''}</span></button>`).join('')}</div>
          ${sp && sp.extraSkill ? `<h3>Perícia extra do Humano</h3><div class="wiz-grid">${SKILLS.map(([n])=>`<button type="button" class="wiz-card${d.extraSkill===n?' on':''}" onclick="Wizard.pick('extraSkill','${n}')"><b>${n}</b></button>`).join('')}</div>`:''}
          ${expCount ? `<h3>Especialização (expertise ×${expCount})</h3><div class="wiz-grid">${[...fixed,...d.classSkills].map(n=>`<button type="button" class="wiz-card${d.expertise.includes(n)?' on':''}" onclick="Wizard.toggleExpertise('${n}')"><b>${n}</b></button>`).join('')}</div>`:''}`;
      }
      case 6: {
        if (!cls.cast) return `<h3>Magias</h3><p class="muted">${d.className} não conjura neste nível — pode avançar. Talentos como Iniciado em Magia adicionam magias depois, na ficha.</p>`;
        const nc = cls.cantrips(d.level), np = cls.prepared(d.level, draftChar());
        const q = d.spellSearch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
        const disp = s => typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name;
        const avail = R.SPELLS.filter(s=>s.classes.includes(d.className) && (!q
          || disp(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q)));
        const row = s => { const sel = s.level===0 ? d.cantrips.includes(s.name) : d.spells.includes(s.name);
          const det = typeof spellDetailFor === 'function' ? spellDetailFor(s.name) : '';
          return `<button type="button" class="wiz-card wide${sel?' on':''}" onclick="Wizard.toggleSpell('${s.name.replace(/'/g,"\\'")}',${s.level})"><b>${esc(disp(s))}</b><span>${s.level===0?'truque':s.level+'º nível'}${det ? ' · ' + esc(det) : ''}</span></button>`; };
        return `<h3>Magias de ${d.className}</h3>
          <p class="muted">Truques: ${d.cantrips.length}/${nc} · Preparadas: ${d.spells.length}/${np} (pode preparar menos e completar depois)</p>
          <input placeholder="Buscar magia em português ou inglês..." value="${esc(d.spellSearch)}" oninput="Wizard.spellSearch(this.value)">
          <h3>Truques</h3><div class="wiz-grid">${avail.filter(s=>s.level===0).map(row).join('')||'<p class="muted">Nenhum.</p>'}</div>
          <h3>Magias</h3><div class="wiz-grid">${avail.filter(s=>s.level>0).map(row).join('')||'<p class="muted">Nenhuma.</p>'}</div>`;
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
          <div class="wiz-grid">${Object.entries(R.WEAPONS).map(([n,w])=>`<button type="button" class="wiz-card${d.weapons.includes(n)?' on':''}" onclick="Wizard.toggleWeapon('${n}')"><b>${n}</b><span>${w.dmg} ${w.type} · maestria ${w.mastery}</span></button>`).join('')}</div>`;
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
          Magias: ${c.spells.map(s=>typeof spellDisplayName==='function'?spellDisplayName(s.name):s.name).join(', ')||'—'}<br>Itens: ${c.inventory.map(i=>i.name+(i.qty>1?' ×'+i.qty:'')).join(', ')||'—'}</p>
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
  function render() {
    let ov = document.getElementById('wizardOverlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'wizardOverlay'; document.body.appendChild(ov); }
    ov.innerHTML = `<div class="wiz-box" role="dialog" aria-label="Criação guiada de personagem">
      <div class="wiz-head"><h2 style="margin:0">Criação guiada${npcCampaignId ? ' — ficha de NPC' : ''}</h2>
        <ol class="wiz-steps">${STEPS.map((s,i)=>`<li class="${i===step?'on':i<step?'done':''}" onclick="Wizard.go(${i})">${s}</li>`).join('')}</ol>
        <button class="small ghost" onclick="Wizard.close()">✕</button></div>
      <div class="wiz-main"><div class="wiz-body">${stepHtml()}</div><aside>${previewHtml()}</aside></div>
      <div class="wiz-foot">
        <button class="ghost" ${step===0?'disabled':''} onclick="Wizard.go(${step-1})">← Voltar</button>
        <span class="muted">${problems().length?('Falta: '+problems()[0]):'Tudo certo até aqui ✓'}</span>
        ${step<STEPS.length-1?`<button onclick="Wizard.go(${step+1})">Avançar →</button>`
          :`<button onclick="Wizard.create()" ${problems().length?'disabled':''}>${npcCampaignId ? 'Criar ficha de NPC' : 'Criar personagem'}</button>`}
      </div></div>`;
  }
  window.Wizard = {
    open(opts) { if (window.loadClassDetails) loadClassDetails(); d = fresh(); step = 0; npcCampaignId = opts && opts.npcCampaignId || null; render(); },
    close() { const ov = document.getElementById('wizardOverlay'); if (ov) ov.remove(); },
    go(i) { step = Math.max(0, Math.min(STEPS.length-1, i)); render(); },
    pick(key, value, silent) {
      d[key] = value;
      if (key === 'species') { d.lineage = ''; }
      if (key === 'background') { const bg = R.BACKGROUNDS[value]; if (bg) { d.bgPlus2 = bg.abs[0]; d.bgPlus1 = bg.abs[1]; } }
      if (key === 'bgPlus2' && d.bgPlus1 === value) { const bg = R.BACKGROUNDS[d.background]; d.bgPlus1 = bg.abs.find(k=>k!==value); }
      if (key === 'className') { d.classSkills = []; d.cantrips = []; d.spells = []; d.subclass = ''; d.classEquip = 0; d.choices = {}; d.asiPicks = {}; d.expertise = [];
        const cls = R.CLASSES[value]; d.armor = cls.armor.includes('pesada')||cls.armor.includes('todas') ? 'Cota de Malha' : cls.armor.includes('média') ? 'Couro Batido' : cls.armor.includes('leve') ? 'Couro' : 'Nenhuma';
        d.shield = /escudos/.test(cls.armor); }
      if (!silent) render(); else { const p = document.querySelector('.wiz-preview'); if (p) p.outerHTML = previewHtml(); }
    },
    method(m) { d.method = m; if (m==='compra') d.base = {str:8,dex:8,con:8,int:8,wis:8,cha:8}; render(); },
    assign(k, v) {
      if ((d.method==='padrao'||d.method==='rolar') && d.rolled.length || d.method==='padrao') {
        const pool = d.method==='padrao' ? STANDARD : d.rolled;
        const other = R.AB.find(x=>x!==k && d.base[x]===v && pool.filter(n=>n===v).length < R.AB.filter(x=>d.base[x]===v).length);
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
      const cls = R.CLASSES[d.className];
      if (d.classSkills.includes(n)) d.classSkills = d.classSkills.filter(x=>x!==n);
      else if (d.classSkills.length < cls.skills) d.classSkills.push(n);
      render();
    },
    toggleExpertise(n) {
      if (d.expertise.includes(n)) d.expertise = d.expertise.filter(x=>x!==n);
      else if (d.expertise.length < 4) d.expertise.push(n);
      render();
    },
    toggleSpell(name, level) {
      const cls = R.CLASSES[d.className];
      if (level === 0) {
        if (d.cantrips.includes(name)) d.cantrips = d.cantrips.filter(x=>x!==name);
        else if (d.cantrips.length < cls.cantrips(d.level)) d.cantrips.push(name);
      } else {
        if (d.spells.includes(name)) d.spells = d.spells.filter(x=>x!==name);
        else if (d.spells.length < cls.prepared(d.level, draftChar())) d.spells.push(name);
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
      if (window.loadClassDetails) await loadClassDetails();
      const c = draftChar();
      try {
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
    },
  };
  const btn = document.getElementById('newGuided');
  if (btn) btn.onclick = () => Wizard.open();
})();
