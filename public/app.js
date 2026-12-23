const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let me = null, characters = [], campaigns = [], current = null, activeCampaign = null, rollMode = 'normal';
let trueStrike = { armed: false, type: 'radiante', charId: null }; // Golpe Certeiro armado p/ próximo ataque+dano
const mod = s => Math.floor((s - 10) / 2);
const fmt = n => (n >= 0 ? '+' : '') + n;

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) } : {});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Erro ' + r.status);
  return data;
}

async function boot() {
  const d = await api('/api/me');
  if (d.username) { me = d; showApp(); }
}
async function auth(kind) {
  try {
    me = await api('/api/' + kind, { username: $('authUser').value.trim(), password: $('authPass').value });
    $('authErr').textContent = ''; showApp();
  } catch (e) { $('authErr').textContent = e.message; }
}
$('loginBtn').onclick = () => auth('login');
$('registerBtn').onclick = () => auth('register');
$('logoutBtn').onclick = async () => { await api('/api/logout', {}); location.reload(); };

async function showApp() {
  $('authCard').classList.add('hidden'); $('app').classList.remove('hidden'); $('logoutBtn').classList.remove('hidden');
  $('who').textContent = me.username + (me.isAdmin ? ' (admin)' : '');
  await refresh();
  renderLibrary('');
}
async function refresh() {
  const c = await api('/api/characters'); characters = c.characters;
  $('charCount').textContent = me.isAdmin ? `(${characters.length}, sem limite)` : `(${characters.length}/5)`;
  $('charList').innerHTML = characters.length ? characters.map(ch => `
    <div class="card" style="margin:0"><h3>${esc(ch.name)}</h3>
    <p class="muted">${esc(ch.className)}${ch.subclass ? ' · ' + esc(ch.subclass) : ''} nível ${ch.level} · ${esc(ch.species)} · CA ${ch.armorClass} · PV ${ch.hpCurrent}/${ch.hpMax}</p>
    <div class="row"><button class="small" onclick="openSheet(${ch.id})">Abrir ficha</button>
    <button class="small ghost" onclick="delChar(${ch.id})">Apagar</button></div></div>`).join('')
    : '<p class="muted">Nenhum personagem ainda. Crie pela criação guiada, do zero ou importando um PDF.</p>';
  const cp = await api('/api/campaigns'); campaigns = cp.campaigns;
  renderCampaigns();
  if (current) { const fresh = characters.find(x => x.id === current.id); if (fresh) { current = fresh; renderSheet(); } }
}
window.delChar = async id => { if (confirm('Apagar este personagem? Isso libera espaço para outro.')) { await api('/api/characters/delete', { id }); if (current && current.id === id) { current = null; $('sheet').innerHTML = ''; showTray(false); } refresh(); } };

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('on')); b.classList.add('on');
  ['chars','campaigns','library','roller'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
});

// ---------- Criação ----------
function charForm(d, title) {
  d = d || {};
  const ab = d.abilities || { str:10, dex:10, con:10, int:10, wis:10, cha:10 };
  $('modal').innerHTML = `<div class="card"><h2>${title}</h2>
  <div class="grid g3">
    <div><label>Nome</label><input id="f_name" value="${esc(d.name||'')}"></div>
    <div><label>Classe</label><select id="f_class">${CLASSES.map(c=>`<option ${c===d.className?'selected':''}>${c}</option>`).join('')}</select></div>
    <div><label>Subclasse (3º nível)</label><input id="f_sub" value="${esc(d.subclass||'')}" placeholder="opcional"></div>
    <div><label>Espécie</label><select id="f_species">${SPECIES.map(c=>`<option ${c===d.species?'selected':''}>${c}</option>`).join('')}</select></div>
    <div><label>Antecedente</label><select id="f_bg">${BACKGROUNDS.map(c=>`<option ${c===d.background?'selected':''}>${c}</option>`).join('')}</select></div>
    <div><label>Nível</label><input id="f_level" type="number" min="1" max="20" value="${d.level||1}"></div>
    <div><label>Alinhamento</label><input id="f_align" value="${esc(d.alignment||'')}"></div>
    <div><label>CA</label><input id="f_ac" type="number" value="${d.armorClass||10}"></div>
    <div><label>PV atual / máximo</label><div class="row"><input id="f_hp" type="number" value="${d.hpCurrent||10}" style="flex:1"><input id="f_hpmax" type="number" value="${d.hpMax||10}" style="flex:1"></div></div>
    <div><label>Ataque de magia (vazio = automático)</label><input id="f_spellAtk" type="number" value="${d.spellStatsManual && d.spellAttackBonus!=null ? d.spellAttackBonus : ''}" placeholder="auto"></div>
    <div><label>CD de magia (vazio = automático)</label><input id="f_spellDc" type="number" value="${d.spellStatsManual && d.spellSaveDc!=null ? d.spellSaveDc : ''}" placeholder="auto"></div>
    <div><label>Talentos (separados por vírgula)</label><input id="f_feats" value="${esc((d.feats||[]).join(', '))}" placeholder="Alerta, Iniciado em Magia"></div>
  </div>
  <h3>Atributos</h3><div class="grid g3">${ABILITIES.map(([k,n])=>`<div><label>${n}</label><input id="f_${k}" type="number" min="1" max="30" value="${ab[k]}"></div>`).join('')}</div>
  <label>Notas</label><textarea id="f_notes" rows="3">${esc(d.notes||'')}</textarea>
  <p class="err" id="f_err"></p>
  <div class="row"><button id="f_save">Salvar personagem</button><button class="ghost" onclick="document.getElementById('modal').innerHTML=''">Cancelar</button></div></div>`;
  $('modal').scrollIntoView({ behavior: 'smooth' });
  $('f_save').onclick = async () => {
    const data = { name: $('f_name').value.trim(), className: $('f_class').value, subclass: $('f_sub').value.trim(),
      species: $('f_species').value, background: $('f_bg').value, level: +$('f_level').value,
      alignment: $('f_align').value, armorClass: +$('f_ac').value, hpCurrent: +$('f_hp').value, hpMax: +$('f_hpmax').value,
      abilities: Object.fromEntries(ABILITIES.map(([k]) => [k, +$('f_' + k).value])),
      initiative: mod(+$('f_dex').value), notes: $('f_notes').value,
      spellAttackBonus: $('f_spellAtk').value === '' ? null : +$('f_spellAtk').value,
      spellSaveDc: $('f_spellDc').value === '' ? null : +$('f_spellDc').value,
      spellStatsManual: $('f_spellAtk').value !== '' || $('f_spellDc').value !== '',
      feats: $('f_feats').value.split(',').map(s => s.trim()).filter(Boolean),
      skills: d.skills || {}, saveProficiencies: d.saveProficiencies || {}, attacks: d.attacks || [], spells: d.spells || [], spellSlots: d.spellSlots, inventory: d.inventory || [], features: d.features || '' };
    try {
      const r = await api('/api/characters', { data, campaignId: activeCampaign });
      $('modal').innerHTML = ''; await refresh(); openSheet(r.id);
    } catch (e) { $('f_err').textContent = e.message; }
  };
}
$('newGuided').onclick = () => charForm({ abilities: { str:15, dex:14, con:13, int:12, wis:10, cha:8 }, hpCurrent: 12, hpMax: 12 }, 'Criação guiada — classe, espécie e antecedente');
$('newBlank').onclick = () => charForm({}, 'Novo personagem do zero');
$('pdfInput').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  const buf = await file.arrayBuffer();
  let bin = ''; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  try {
    const r = await api('/api/import-pdf', { base64: btoa(bin) });
    if (!r.draft) { alert(r.warning); charForm({}, 'Preencher manualmente'); return; }
    charForm(r.draft, 'Prévia do PDF importado — confira e corrija antes de salvar');
  } catch (err) { alert(err.message); }
};

// ---------- Ficha ----------
window.openSheet = id => { current = characters.find(c => c.id === id); showTray(!!current); restoreTray(); renderSheet(); $('sheet').scrollIntoView({ behavior: 'smooth' }); };
async function saveCurrent() { await api('/api/characters/update', { id: current.id, data: current }); }

// ---------- Acordeão da ficha (estado por personagem, na sessão) ----------
const SECTION_DEFAULTS_MOBILE = { atributos:false, pericias:true, combate:true, magias:false, inventario:false, talentos:false, notas:false };
function sectionState(charId) {
  try { const raw = sessionStorage.getItem('codex-sections-' + charId); if (raw) return JSON.parse(raw); } catch (e) {}
  const mobile = window.matchMedia('(max-width:640px)').matches;
  return mobile ? { ...SECTION_DEFAULTS_MOBILE }
    : { atributos:true, pericias:true, combate:true, magias:true, inventario:true, talentos:true, notas:true };
}
function accSection(state, id, title, hint, bodyHtml) {
  const open = !!state[id];
  return `<div class="acc${open ? ' open' : ''}" data-section="${id}">
    <button type="button" class="acc-head" aria-expanded="${open}" onclick="toggleSection('${id}')">
      <span class="chev">▸</span><span>${title}</span>${hint ? `<span class="hint">${hint}</span>` : ''}
    </button>
    <div class="acc-body">${bodyHtml}</div></div>`;
}
window.toggleSection = id => {
  const el = document.querySelector(`.acc[data-section="${id}"]`);
  if (!el || !current) return;
  const open = el.classList.toggle('open');
  el.querySelector('.acc-head').setAttribute('aria-expanded', open);
  const state = sectionState(current.id); state[id] = open;
  try { sessionStorage.setItem('codex-sections-' + current.id, JSON.stringify(state)); } catch (e) {}
};
// ---------- Bandeja de dados fixa ----------
window.setRollMode = m => {
  rollMode = m;
  document.querySelectorAll('#trayModes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
};
function showTray(show) {
  $('diceTray').classList.toggle('hidden', !show);
  document.body.classList.toggle('has-tray', !!show);
}
function updateTray(roll, crit, fumble) {
  const t = $('trayTotal');
  t.textContent = roll.total;
  const burst = $('trayBurst');
  burst.className = crit ? 'crit' : fumble ? 'fumble' : '';
  $('trayPow').textContent = crit ? 'POW!' : 'OPS!';
  burst.classList.remove('pop'); void burst.offsetWidth; burst.classList.add('pop');
  $('trayLabel').textContent = roll.label + (current ? ' · ' + current.name : '');
  $('trayDetail').textContent = roll.detail + ' = ' + roll.total;
  try { sessionStorage.setItem('codex-last-roll', JSON.stringify({ roll, crit: !!crit, fumble: !!fumble })); } catch (e) {}
}
function restoreTray() {
  try {
    const raw = sessionStorage.getItem('codex-last-roll');
    if (raw) { const d = JSON.parse(raw); updateTray(d.roll, d.crit, d.fumble); }
  } catch (e) {}
}


// ---------- Golpe Certeiro (True Strike) junto da arma equipada ----------
const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\(.*\)\s*$/, '').trim();
function hasTrueStrike(c) {
  return (c.spells || []).some(sp => sp.level === 0 && ['golpe certeiro', 'true strike'].includes(normName(sp.name)));
}
function castAbilityOf(c) {
  // Atributo de conjuração da classe; sem classe conjuradora (ex.: Iniciado
  // em Magia), usa o maior atributo mental.
  const ab = CAST_ABILITY[c.className];
  if (ab) return ab;
  return ['int', 'wis', 'cha'].sort((a, b) => mod(c.abilities[b]) - mod(c.abilities[a]))[0];
}
const AB_SHORT = { str:'For', dex:'Des', con:'Con', int:'Int', wis:'Sab', cha:'Car' };
function tsExtraDice(level) { return level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0; }
// Troca Força/Destreza pelo atributo de conjuração quando ele for maior:
// o bônus cadastrado da arma já traz proficiência e bônus mágico, então só
// entra a diferença entre os modificadores. Ex.: Aurelian, Paladino 2,
// Car 18 (+4) contra For 16 (+3): ataque +6 vira +7, dano 1d8+4 vira 1d8+5.
function tsNumbers(c, a) {
  const cast = castAbilityOf(c);
  const delta = Math.max(0, mod(c.abilities[cast]) - Math.max(mod(c.abilities.str), mod(c.abilities.dex)));
  const extra = tsExtraDice(c.level);
  let damage = String(a.damage || '1d6').trim();
  const m = damage.match(/^(\d*d\d+)\s*([+-]\s*\d+)?$/i);
  if (m) {
    const flat = (m[2] ? parseInt(m[2].replace(/\s/g, ''), 10) : 0) + delta;
    damage = m[1] + (extra ? '+' + extra + 'd6' : '') + (flat ? (flat > 0 ? '+' : '') + flat : '');
  } else if (extra) damage += '+' + extra + 'd6';
  return { bonus: a.bonus + delta, damage, delta, extra, cast };
}
function tsActive(c) { return trueStrike.armed && trueStrike.charId === c.id && hasTrueStrike(c); }
function tsTypeLabel(a) { return trueStrike.type === 'radiante' ? 'radiante' : (a.damageType || 'da arma'); }
function trueStrikeBar(c) {
  if (!hasTrueStrike(c)) return `<div class="row" style="margin-bottom:8px">
    <button class="small ghost" disabled title="Adicione o truque Golpe Certeiro nas magias para usar">Golpe Certeiro</button>
    <span class="muted">adicione o truque Golpe Certeiro nas magias para usar com a arma equipada</span></div>`;
  const cast = castAbilityOf(c), extra = tsExtraDice(c.level), on = tsActive(c);
  return `<div class="row" style="margin-bottom:8px">
    <button class="small${on ? '' : ' ghost'}" aria-pressed="${on}" onclick="toggleTrueStrike()">${on ? '⚡ Golpe Certeiro ativo' : 'Golpe Certeiro'}</button>
    <label style="display:inline;font-weight:normal;margin:0">dano
      <select id="tsType" onchange="setTrueStrikeType(this.value)" style="width:auto;padding:5px">
        <option value="radiante" ${trueStrike.type === 'radiante' ? 'selected' : ''}>radiante</option>
        <option value="arma" ${trueStrike.type === 'arma' ? 'selected' : ''}>tipo da arma</option>
      </select></label>
    <span class="muted">próximo ataque usa ${AB_SHORT[cast]} ${fmt(mod(c.abilities[cast]))} no lugar de For/Des se for maior${extra ? ' · +' + extra + 'd6 de dano' : ''} · truque, sem gastar espaço</span></div>`;
}
window.toggleTrueStrike = () => {
  trueStrike.armed = !(trueStrike.armed && trueStrike.charId === current.id);
  trueStrike.charId = current.id;
  renderSheet();
};
window.setTrueStrikeType = v => { trueStrike.type = v; if (current) renderSheet(); };
window.attackRoll = i => {
  const a = current.attacks[i];
  if (tsActive(current)) {
    const ts = tsNumbers(current, a);
    doRoll('Ataque: ' + a.name + ' (Golpe Certeiro)', ts.bonus);
  } else doRoll('Ataque: ' + a.name, a.bonus);
};
window.damageRoll = i => {
  const a = current.attacks[i];
  if (tsActive(current)) {
    const ts = tsNumbers(current, a);
    doExpr(ts.damage, 'Dano: ' + a.name + ' (Golpe Certeiro, ' + tsTypeLabel(a) + ')');
    // O truque vale para esse ataque: desarma depois do dano.
    trueStrike.armed = false;
    setTimeout(renderSheet, 50);
  } else doExpr(a.damage, 'Dano: ' + a.name);
};
// ---------- Descrições dos talentos ----------
function featInfo(name) {
  const key = normName(name);
  return (typeof FEATS !== 'undefined' ? FEATS : []).find(([pt, en]) => normName(pt) === key || normName(en) === key) || null;
}
function featRow(name) {
  const info = featInfo(name);
  const desc = info ? info[3] : 'Sem descrição cadastrada para este talento.';
  const link = info ? ` <a href="https://5e.tools/feats.html#${encodeURIComponent(info[1].toLowerCase())}_xphb" target="_blank" rel="noopener">5etools</a>` : '';
  const cat = info ? ` <span class="muted">(${info[2]} · ${esc(info[1])})</span>` : '';
  return `<details class="feat"><summary><b>${esc(name)}</b>${cat}</summary>
    <p style="margin:6px 2px 2px">${esc(desc)}${link}</p></details>`;
}

function renderSheet() {
  const c = current; if (!c) return;
  const prof = c.proficiencyBonus;
  const sec = sectionState(c.id);
  $('sheet').innerHTML = `<div class="card">
    <div class="row"><h2 style="flex:1;margin:0">${esc(c.name)}</h2>
      <button class="small" onclick="levelUp()">Subir de nível</button>
      <button class="small ghost" onclick="editSheet()">Editar</button></div>
    <p class="muted">${esc(c.className)}${c.subclass ? ' · ' + esc(c.subclass) : ''} nível ${c.level} · ${esc(c.species)} · ${esc(c.background)} · ${esc(c.alignment)}</p>
    <p><b>Talentos:</b> ${(c.feats||[]).length ? (c.feats||[]).map(esc).join(' · ') : '<span class="muted">—</span>'}</p>
    <p class="muted" style="margin:4px 0">Campanha ativa: ${activeCampaign ? esc((campaigns.find(x=>x.id===activeCampaign)||{}).name||'') : 'nenhuma (escolha em Campanhas)'} · vantagem/desvantagem e rolador livre na bandeja de dados abaixo.</p>
    <div class="grid g3" style="margin-top:10px">
      <div class="stat"><span>CA</span><b>${c.armorClass}</b></div>
      <div class="stat"><span>PV</span><b>${c.hpCurrent}/${c.hpMax}</b>
        <button class="small ghost" onclick="hpChange(-1)">−</button> <button class="small ghost" onclick="hpChange(1)">+</button></div>
      <div class="stat" onclick="doRoll('Iniciativa', ${c.initiative})"><span>Iniciativa</span><b>${fmt(c.initiative)}</b></div>
      <div class="stat"><span>Proficiência</span><b>${fmt(prof)}</b></div>
      <div class="stat"><span>Deslocamento</span><b style="font-size:18px">${esc(c.speed)}</b></div>
      <div class="stat" style="cursor:default"><span>Magia atk / CD ${c.spellStatsManual?'(manual)':'(automático)'}</span>
        <div class="row" style="justify-content:center">
          <input id="spellAtkIn" type="number" value="${c.spellAttackBonus==null?'':c.spellAttackBonus}" placeholder="atk" style="width:64px;text-align:center">
          <span>/</span>
          <input id="spellDcIn" type="number" value="${c.spellSaveDc==null?'':c.spellSaveDc}" placeholder="CD" style="width:64px;text-align:center">
        </div>
        <button class="small ghost" onclick="saveSpellStats()">salvar</button>
        <button class="small ghost" onclick="autoSpellStats()">automático</button></div>
    </div>
    ${accSection(sec, 'atributos', 'Atributos e resistências', 'clique para rolar', `
    <div class="grid g3">${ABILITIES.map(([k,n]) => {
      const saveBonus = mod(c.abilities[k]) + (c.saveProficiencies[k] ? prof : 0);
      return `<div class="stat" onclick="doRoll('${n}', ${mod(c.abilities[k])})"><span>${n}</span><b>${c.abilities[k]} (${fmt(mod(c.abilities[k]))})</b>
        <button class="small ghost" onclick="event.stopPropagation();doRoll('Resistência de ${n}', ${saveBonus})">Resist. ${fmt(saveBonus)}${c.saveProficiencies[k]?' ●':''}</button>
        <button class="small ghost" onclick="event.stopPropagation();toggleSave('${k}')">${c.saveProficiencies[k]?'tirar prof.':'prof.'}</button></div>`;
    }).join('')}</div>`)}
    ${accSection(sec, 'pericias', 'Perícias', '● proficiente · ●● expertise', `
    <div class="grid g2"><div>${SKILLS.slice(0,9).map(skillRow).join('')}</div><div>${SKILLS.slice(9).map(skillRow).join('')}</div></div>`)}
    ${accSection(sec, 'combate', 'Combate e ataques', (c.attacks||[]).length + ' ataque(s)', `
    ${trueStrikeBar(c)}
    <div>${(c.attacks||[]).map((a,i)=>{ const ts = tsActive(c) ? tsNumbers(c, a) : null; return `<div class="skill"><span><b>${esc(a.name)}</b> ${fmt(ts ? ts.bonus : a.bonus)} · ${esc(ts ? ts.damage : a.damage)} ${esc(ts ? tsTypeLabel(a) : (a.damageType||''))}${ts ? ' <b>(Golpe Certeiro)</b>' : ''}</span>
      <span><button class="small" onclick="attackRoll(${i})">Atacar</button>
      <button class="small ghost" onclick="damageRoll(${i})">Dano</button>
      <button class="small ghost" onclick="delAttack(${i})">×</button></span></div>`; }).join('') || '<p class="muted">Nenhum ataque.</p>'}</div>
    <div class="row"><input id="atkName" placeholder="Nome" style="flex:2"><input id="atkBonus" type="number" placeholder="+bônus" style="flex:1"><input id="atkDmg" placeholder="1d8+3" style="flex:1"><button class="small" onclick="addAttack()">Adicionar ataque</button></div>`)}
    ${accSection(sec, 'magias', 'Magias e espaços', (c.spells||[]).length + ' magia(s)', `
    <div class="row">${(c.spellSlots||[]).map((s,i)=>`<span class="stat" style="cursor:default"><span>${s.level}º nível</span><b>${s.max - s.used}/${s.max}</b>
      <button class="small ghost" onclick="slotUse(${i},1)">usar</button> <button class="small ghost" onclick="slotUse(${i},-1)">devolver</button></span>`).join('') || '<span class="muted">Sem espaços (classe não conjuradora ou nível baixo).</span>'}</div>
    <p class="muted">● preparada · ○ conhecida, não preparada (truques estão sempre preparados)</p>
    <div>${(c.spells||[]).map((s,i)=>{ const prep = s.level===0 || s.prepared !== false; return `<div class="skill"><span>${prep?'●':'○'} ${s.level===0?'Truque':s.level+'º'} · <b>${esc(s.name)}</b> <span class="muted">${prep?'preparada':'não preparada'}</span></span>
      <span>${s.level>0?`<button class="small ghost" onclick="togglePrepared(${i})">${prep?'despreparar':'preparar'}</button>`:''}
      <button class="small ghost" onclick="delSpell(${i})">×</button></span></div>`; }).join('') || '<p class="muted">Nenhuma magia.</p>'}</div>
    <div class="row"><input id="spellName" placeholder="Nome da magia" style="flex:2"><input id="spellLevel" type="number" min="0" max="9" value="1" style="flex:1">
      <label style="display:inline;font-weight:normal;margin:0"><input id="spellPrepared" type="checkbox" checked style="width:auto"> preparada</label>
      <button class="small" onclick="addSpell()">Adicionar magia</button></div>`)}
    ${accSection(sec, 'talentos', 'Talentos e características', (c.feats||[]).length + ' talento(s)', `
    <div>${(c.feats||[]).map(featRow).join('') || '<p class="muted">Nenhum talento. Adicione abaixo ou pela Biblioteca.</p>'}</div>
    <label>Talentos (separados por vírgula)</label>
    <input id="featsIn" value="${esc((c.feats||[]).join(', '))}" placeholder="Alerta, Iniciado em Magia">
    <label>Características</label>
    <textarea id="features" rows="3" placeholder="Características da classe...">${esc(c.features||'')}</textarea>`)}
    ${accSection(sec, 'inventario', 'Inventário', (c.inventory||[]).length + ' item(ns)', `
    <div>${(c.inventory||[]).map((it,i)=>`<div class="skill"><span>${esc(it.name)} ×${it.qty||1}</span><button class="small ghost" onclick="delItem(${i})">×</button></div>`).join('') || '<p class="muted">Vazio.</p>'}</div>
    <div class="row"><input id="itemName" placeholder="Item" style="flex:2"><button class="small" onclick="addItem()">Adicionar item</button></div>`)}
    ${accSection(sec, 'notas', 'Notas', '', `
    <textarea id="notes" rows="4">${esc(c.notes||'')}</textarea>
    <p><button class="small" onclick="saveNotes()">Salvar características e notas</button></p>`)}
    ${me.isAdmin ? `<div class="card" style="background:#ffe45e"><h3>Admin</h3>
      <div class="row"><span class="muted">Próximo d20:</span><input id="rcValue" type="number" min="1" max="20" value="20" style="width:80px">
      <button class="small ghost" onclick="rollControl('exact')">exato</button>
      <button class="small ghost" onclick="rollControl('min')">mínimo</button>
      <button class="small ghost" onclick="rollControl('clear')">cancelar</button></div></div>` : ''}
  </div>`;
}
function skillRow([name, ab]) {
  const c = current, lvl = (c.skills || {})[name] || 0;
  const bonus = mod(c.abilities[ab]) + lvl * c.proficiencyBonus;
  return `<div class="skill" onclick="doRoll('${name}', ${bonus})"><span>${name} <span class="muted">(${ab.toUpperCase()})</span> ${'●'.repeat(lvl)}</span>
    <span><b>${fmt(bonus)}</b> <button class="small ghost" onclick="event.stopPropagation();cycleSkill('${name}')">prof.</button></span></div>`;
}
window.cycleSkill = async name => { current.skills = current.skills || {}; current.skills[name] = ((current.skills[name] || 0) + 1) % 3; await saveCurrent(); renderSheet(); };
window.toggleSave = async k => { current.saveProficiencies[k] = !current.saveProficiencies[k]; await saveCurrent(); renderSheet(); };
window.hpChange = async d => { current.hpCurrent += d; await saveCurrent(); renderSheet(); refresh(); };
window.slotUse = async (i, d) => { const s = current.spellSlots[i]; s.used = Math.max(0, Math.min(s.max, s.used + d)); await saveCurrent(); renderSheet(); };
window.addAttack = async () => { current.attacks.push({ id: 'a' + Date.now(), name: $('atkName').value || 'Ataque', bonus: +$('atkBonus').value || 0, damage: $('atkDmg').value || '1d6', damageType: '' }); await saveCurrent(); renderSheet(); };
window.delAttack = async i => { current.attacks.splice(i, 1); await saveCurrent(); renderSheet(); };
window.addSpell = async () => { const lvl = +$('spellLevel').value || 0; current.spells.push({ id: 's' + Date.now(), name: $('spellName').value || 'Magia', level: lvl, prepared: lvl === 0 ? true : $('spellPrepared').checked }); await saveCurrent(); renderSheet(); };
window.togglePrepared = async i => { const s = current.spells[i]; s.prepared = s.prepared === false; await saveCurrent(); renderSheet(); };
window.delSpell = async i => { current.spells.splice(i, 1); await saveCurrent(); renderSheet(); };
window.addItem = async () => { current.inventory.push({ id: 'i' + Date.now(), name: $('itemName').value || 'Item', qty: 1 }); await saveCurrent(); renderSheet(); };
window.delItem = async i => { current.inventory.splice(i, 1); await saveCurrent(); renderSheet(); };
const CAST_ABILITY = { Bardo:'cha', Bruxo:'cha', 'Clérigo':'wis', Druida:'wis', Feiticeiro:'cha', Mago:'int', Paladino:'cha', Patrulheiro:'wis', 'Artífice':'int' };
window.saveSpellStats = async () => {
  const atk = $('spellAtkIn').value, dc = $('spellDcIn').value;
  current.spellAttackBonus = atk === '' ? null : +atk;
  current.spellSaveDc = dc === '' ? null : +dc;
  current.spellStatsManual = atk !== '' || dc !== '';
  await saveCurrent(); await refresh();
};
window.autoSpellStats = async () => {
  current.spellStatsManual = false; current.spellAttackBonus = null; current.spellSaveDc = null;
  const ab = CAST_ABILITY[current.className];
  if (ab) { current.spellAttackBonus = current.proficiencyBonus + mod(current.abilities[ab]); current.spellSaveDc = 8 + current.spellAttackBonus; }
  await saveCurrent(); await refresh();
};
window.saveNotes = async () => { current.features = $('features').value; current.notes = $('notes').value; current.feats = $('featsIn').value.split(',').map(s => s.trim()).filter(Boolean); await saveCurrent(); await refresh(); alert('Salvo.'); };
window.editSheet = () => { const c = current; charForm(c, 'Editar — salvar cria a ficha atualizada (apague a antiga se duplicar)'); };
window.levelUp = async () => {
  const mode = confirm('Subir de nível com PV pela média? (Cancelar = rolar o dado de vida)') ? 'avg' : 'roll';
  const r = await api('/api/characters/levelup', { id: current.id, mode });
  current = r.character; await refresh(); renderSheet();
  alert(`Nível ${current.level}! PV +${r.hpGain}, proficiência ${fmt(current.proficiencyBonus)}. Escolha subclasse/talento quando o nível abrir.`);
};
window.rollControl = async kind => {
  await api('/api/rollcontrol', kind === 'clear' ? { clear: true } : { kind, value: +$('rcValue').value });
  alert(kind === 'clear' ? 'Cancelado.' : 'Definido para a próxima rolagem.');
};

// ---------- Rolagens ----------
async function postRoll(payload, outEl) {
  const r = await api('/api/roll', Object.assign({ campaignId: activeCampaign, characterName: current ? current.name : me.username }, payload));
  showTray(true); updateTray(r.roll, r.crit, r.fumble);
  if (outEl) outEl.innerHTML = `<div class="big">${r.roll.total}</div><p style="text-align:center">${esc(r.roll.label)} · ${esc(r.roll.detail)}</p>`;
  loadFeed();
  return r;
}
window.doRoll = (label, bonus) => postRoll({ label, bonus, mode: rollMode }, null).catch(e => alert(e.message));
window.doExpr = (expr, label) => postRoll({ label, expr }, null).catch(e => alert(e.message));
[4,6,8,10,12,20,100].forEach(d => {
  const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'd' + d;
  b.onclick = () => { $('expr').value = '1d' + d; $('exprRoll').click(); };
  $('diceBtns').appendChild(b);
});
$('exprRoll').onclick = () => postRoll({ label: 'Rolador livre', expr: $('expr').value.trim() }, $('rollOut')).catch(e => alert(e.message));

// ---------- Campanhas ----------
$('campCreate').onclick = async () => {
  try { const r = await api('/api/campaigns', { name: $('campName').value.trim(), description: $('campDesc').value }); activeCampaign = r.id; await refresh(); loadFeed(); }
  catch (e) { alert(e.message); }
};
function renderCampaigns() {
  $('campList').innerHTML = campaigns.length ? campaigns.map(c => `
    <div class="card" style="margin:8px 0"><div class="row"><h3 style="flex:1;margin:0">${esc(c.name)} ${activeCampaign===c.id?'· ativa':''}</h3>
    <button class="small" onclick="setCampaign(${c.id})">Usar esta campanha</button>
    <button class="small ghost" onclick="delCampaign(${c.id})">Apagar</button></div>
    <p class="muted">${esc(c.description||'')}</p>
    <p>Personagens: ${characters.map(ch => `<label style="display:inline;font-weight:normal"><input type="checkbox" style="width:auto" ${(ch.campaignIds||[]).includes(c.id)?'checked':''} onchange="linkChar(${ch.id},${c.id},this.checked)"> ${esc(ch.name)}</label>`).join(' · ') || '<span class="muted">nenhum</span>'}</p></div>`).join('')
    : '<p class="muted">Nenhuma campanha ainda.</p>';
}
window.setCampaign = id => { activeCampaign = id; renderCampaigns(); loadFeed(); if (current) renderSheet(); };
window.delCampaign = async id => { if (confirm('Apagar campanha? As fichas continuam.')) { await api('/api/campaigns/delete', { id }); if (activeCampaign === id) activeCampaign = null; refresh(); loadFeed(); } };
window.linkChar = async (charId, campId, link) => { await api('/api/link', { characterId: charId, campaignId: campId, link }); refresh(); };
async function loadFeed() {
  const r = await api('/api/rolls' + (activeCampaign ? '?campaignId=' + activeCampaign : ''));
  $('feedTitle').textContent = activeCampaign ? '— ' + ((campaigns.find(c => c.id === activeCampaign) || {}).name || '') : '— todas';
  $('feed').innerHTML = r.rolls.length ? r.rolls.map(x => `<div><span class="total">${x.total}</span> <b>${esc(x.characterName)}</b> · ${esc(x.label)}<br><span class="muted">${esc(x.detail)} · ${new Date(x.at).toLocaleString('pt-BR')}</span></div>`).join('')
    : '<p class="muted">Nenhuma rolagem ainda.</p>';
}

// ---------- Biblioteca ----------
function renderLibrary(q) {
  const cat = $('libCat').value;
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hits = LIB.filter(e => (!cat || e.cat === cat) && (!q || norm(e.pt).includes(norm(q)) || norm(e.en).includes(norm(q)))).slice(0, 80);
  $('libResults').innerHTML = hits.length ? hits.map(e => `<div class="skill"><span><b>${esc(e.pt)}</b> <span class="muted">(${esc(e.en)} · ${e.cat})</span><br><span class="muted">${esc(e.summary)}</span></span>
    <span class="row"><a href="${e.url}" target="_blank" rel="noopener">5etools</a>
    ${current && (e.cat === 'Magia' || e.cat === 'Item' || e.cat === 'Talento') ? `<button class="small ghost" onclick="addFromLib('${esc(e.pt)}','${e.cat}')">+ ficha</button>` : ''}</span></div>`).join('')
    : '<p class="muted">Nada encontrado.</p>';
}
window.addFromLib = async (name, cat) => {
  if (cat === 'Magia') current.spells.push({ id: 's' + Date.now(), name, level: 1, prepared: false });
  else if (cat === 'Talento') { current.feats = current.feats || []; if (!current.feats.some(f => normName(f) === normName(name))) current.feats.push(name); }
  else current.inventory.push({ id: 'i' + Date.now(), name, qty: 1 });
  await saveCurrent(); alert(name + ' adicionado à ficha de ' + current.name + '.');
};
$('libSearch').oninput = e => renderLibrary(e.target.value.trim());
$('libCat').onchange = () => renderLibrary($('libSearch').value.trim());

boot();


// Bandeja: rolador livre sempre visível
function trayFreeRoll() {
  const expr = $('trayExpr').value.trim();
  if (!expr) { $('trayExpr').focus(); return; }
  postRoll({ label: 'Rolador livre', expr }, null).catch(e => alert(e.message));
}
$('trayRoll').onclick = trayFreeRoll;
$('trayExpr').addEventListener('keydown', e => { if (e.key === 'Enter') trayFreeRoll(); });
