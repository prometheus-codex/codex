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
      skills: d.skills || {}, saveProficiencies: d.saveProficiencies || {}, featState: d.featState || {}, attacks: d.attacks || [], spells: d.spells || [], spellSlots: d.spellSlots, inventory: d.inventory || [], features: d.features || '' };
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
  const a = current.attacks[i], n = attackNumbers(current, a);
  doRoll('Ataque: ' + a.name + (n.tags.length ? ' (' + n.tags.join(', ') + ')' : ''), n.bonus);
};
window.damageRoll = i => {
  const a = current.attacks[i], n = attackNumbers(current, a);
  const type = tsActive(current) ? ', ' + tsTypeLabel(a) : '';
  doExpr(n.damage, 'Dano: ' + a.name + (n.tags.length ? ' (' + n.tags.join(', ') + type + ')' : ''));
  if (tsActive(current)) { trueStrike.armed = false; setTimeout(renderSheet, 50); }
};
// ---------- Talentos: descrição + efeito mecânico ativo ----------
function featInfo(name) { return featEffectFor(name); }
function featState(c) { c.featState = c.featState || {}; return c.featState; }
// Linha do que o talento está aplicando agora nesta ficha
function featAppliedText(c, info) {
  if (!info || !info.effect) return '';
  const st = featState(c);
  switch (info.effect.kind) {
    case 'initiative': { const i = initiativeFor(c); return `Iniciativa ${fmt(i.total)} (Des ${fmt(i.dex)} + Alerta ${fmt(i.alert)})${st.alertSwap ? ' · troca anotada com ' + st.alertSwap : ''}`; }
    case 'hp': return `+${toughBonusFor(c)} PV no máximo (2 × nível ${c.level})`;
    case 'resource': return `Pontos de sorte: ${luckyMaxFor(c) - (st.luckyUsed || 0)}/${luckyMaxFor(c)}`;
    case 'spellcasting': {
      const marked = (c.spells || []).filter(sp => sp.fromFeat);
      const lvl1 = marked.find(sp => sp.level === 1);
      return marked.length
        ? `Magias do talento: ${marked.map(sp => sp.name).join(', ')}${lvl1 ? ' · uso gratuito ' + (lvl1.freeUsed ? 'usado (volta no descanso longo)' : 'disponível') : ''}`
        : 'Marque as magias do talento na seção Magias';
    }
    case 'skills': return `Perícias extras: ${(st.skilledSkills || []).join(', ') || 'escolha até 3 abaixo'}`;
    case 'saveProficiency': return st.resilientAbility
      ? `Proficiência em resistência de ${(ABILITIES.find(([k]) => k === st.resilientAbility) || [])[1] || st.resilientAbility}`
      : 'Escolha o atributo abaixo';
    case 'powerAttack': return (info.effect.mode === 'ranged' ? st.sharpshooterOn : st.gwmOn)
      ? '−5/+10 ATIVO nos ataques ' + (info.effect.mode === 'ranged' ? 'à distância' : 'corpo a corpo')
      : '−5/+10 desligado (alterne na seção Combate)';
    case 'concentration': return `Concentração: resistência de Constituição ${fmt(mod(c.abilities.con) + (c.saveProficiencies.con ? c.proficiencyBonus : 0))} com vantagem`;
    default: return info.effect.label;
  }
}
// Controles específicos de cada talento ativo, dentro do bloco expansível
function featControls(c, info) {
  if (!info || !info.effect) return '';
  const st = featState(c);
  switch (info.effect.kind) {
    case 'initiative':
      return `<div class="row"><button class="small ghost" onclick="alertSwap()">Trocar iniciativa com aliado</button>
        ${st.alertSwap ? `<span class="muted">troca anotada com ${esc(st.alertSwap)}</span><button class="small ghost" onclick="alertSwapClear()">limpar</button>` : ''}</div>`;
    case 'resource': {
      const left = luckyMaxFor(c) - (st.luckyUsed || 0);
      return `<div class="row"><span>Pontos de sorte <b>${left}/${luckyMaxFor(c)}</b></span>
        <button class="small" ${left <= 0 ? 'disabled' : ''} onclick="spendLuck('adv')">Gastar: vantagem no meu teste</button>
        <button class="small ghost" ${left <= 0 ? 'disabled' : ''} onclick="spendLuck('dis')">Gastar: desvantagem no ataque inimigo</button>
        <button class="small ghost" onclick="luckAdjust(-1)">devolver</button></div>
        <p class="muted">Gastar já deixa a bandeja em vantagem/desvantagem para a próxima rolagem. Volta tudo no descanso longo.</p>`;
    }
    case 'spellcasting':
      return `<div class="row"><label style="display:inline;font-weight:normal;margin:0">Lista:
        <select onchange="miList(this.value)" style="width:auto;padding:5px">
          ${['Clérigo','Druida','Mago'].map(l => `<option ${st.miList === l ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label><span class="muted">marque as magias do talento na seção Magias (botão “talento”)</span></div>`;
    case 'skills': {
      const chosen = st.skilledSkills || [];
      return `<div class="grid g2">${SKILLS.map(([n]) => `<label style="font-weight:normal;margin:2px 0">
        <input type="checkbox" style="width:auto" ${chosen.includes(n) ? 'checked' : ''} ${!chosen.includes(n) && chosen.length >= 3 ? 'disabled' : ''}
          onchange="skilledToggle('${n}', this.checked)"> ${n}</label>`).join('')}</div>
        <p class="muted">${chosen.length}/3 escolhidas — viram proficiência na hora.</p>`;
    }
    case 'saveProficiency':
      return `<div class="row"><label style="display:inline;font-weight:normal;margin:0">Atributo:
        <select onchange="resilientPick(this.value)" style="width:auto;padding:5px">
          <option value="">escolher…</option>
          ${ABILITIES.map(([k, n]) => `<option value="${k}" ${st.resilientAbility === k ? 'selected' : ''}>${n}</option>`).join('')}
        </select></label><span class="muted">+1 no atributo é manual (Editar), para não somar duas vezes</span></div>`;
    case 'concentration':
      return `<div class="row"><button class="small" onclick="concentrationRoll()">Rolar concentração (vantagem)</button></div>`;
    default: return '';
  }
}
function featRow(name) {
  const c = current, info = featInfo(name);
  const desc = info ? info.desc : 'Sem descrição cadastrada para este talento.';
  const link = info ? ` <a href="https://5e.tools/feats.html#${encodeURIComponent(info.en.toLowerCase())}_xphb" target="_blank" rel="noopener">5etools</a>` : '';
  const cat = info ? ` <span class="muted">(${info.cat} · ${esc(info.en)})</span>` : '';
  const active = !!(info && info.effect);
  const badge = active ? '<span class="feat-badge on">ativo</span>' : '<span class="feat-badge">descritivo</span>';
  const applied = active ? `<p class="feat-applied">⚙ ${esc(featAppliedText(c, info))}</p>` : '';
  return `<details class="feat"><summary><b>${esc(name)}</b>${cat} ${badge}</summary>
    <p style="margin:6px 2px 2px">${esc(desc)}${link}</p>${applied}${featControls(c, info)}</details>`;
}
// Ações dos talentos ativos
window.alertSwap = async () => {
  const who = prompt('Trocar sua iniciativa com qual aliado voluntário? (anotação na ficha)');
  if (who === null) return;
  featState(current).alertSwap = who.trim(); await saveCurrent(); renderSheet();
};
window.alertSwapClear = async () => { featState(current).alertSwap = ''; await saveCurrent(); renderSheet(); };
window.spendLuck = async mode => {
  const st = featState(current);
  if ((st.luckyUsed || 0) >= luckyMaxFor(current)) return;
  st.luckyUsed = (st.luckyUsed || 0) + 1;
  await saveCurrent(); setRollMode(mode); renderSheet();
  alert('Ponto de sorte gasto — bandeja em ' + (mode === 'adv' ? 'vantagem' : 'desvantagem') + ' para a próxima rolagem.');
};
window.luckAdjust = async d => {
  const st = featState(current);
  st.luckyUsed = Math.max(0, Math.min(luckyMaxFor(current), (st.luckyUsed || 0) + d));
  await saveCurrent(); renderSheet();
};
window.miList = async v => { featState(current).miList = v; await saveCurrent(); renderSheet(); };
window.skilledToggle = async (name, on) => {
  const st = featState(current);
  st.skilledSkills = st.skilledSkills || [];
  if (on && st.skilledSkills.length < 3 && !st.skilledSkills.includes(name)) st.skilledSkills.push(name);
  if (!on) { st.skilledSkills = st.skilledSkills.filter(n => n !== name); if (current.skills[name] === 1) current.skills[name] = 0; }
  if (on) current.skills[name] = Math.max(1, current.skills[name] || 0);
  await saveCurrent(); await refresh();
};
window.resilientPick = async ab => {
  const st = featState(current);
  if (st.resilientAbility && st.resilientAbility !== ab) current.saveProficiencies[st.resilientAbility] = false;
  st.resilientAbility = ab || undefined;
  if (ab) current.saveProficiencies[ab] = true;
  await saveCurrent(); await refresh();
};
window.concentrationRoll = () => {
  const bonus = mod(current.abilities.con) + (current.saveProficiencies.con ? current.proficiencyBonus : 0);
  postRoll({ label: 'Concentração (Conjurador de Guerra)', bonus, mode: 'adv' }, null).catch(e => alert(e.message));
};
// Descansos: longo reseta PV, espaços, uso gratuito do talento e sorte
window.rest = async kind => {
  const r = await api('/api/characters/rest', { id: current.id, kind });
  current = r.character; await refresh();
  alert(kind === 'long' ? 'Descanso longo: PV cheio, espaços, uso gratuito do talento e pontos de sorte de volta.' : 'Descanso curto feito.');
};
// Ataque poderoso −5/+10 (Atirador de Elite / Mestre em Armas Pesadas)
function powerOn(c, a) {
  const st = featState(c), kind = attackKind(a);
  return (kind === 'ranged' && hasFeat(c, 'Sharpshooter') && st.sharpshooterOn)
      || (kind === 'melee' && hasFeat(c, 'Great Weapon Master') && st.gwmOn);
}
function powerBar(c) {
  const st = featState(c), parts = [];
  if (hasFeat(c, 'Sharpshooter')) parts.push(`<button class="small${st.sharpshooterOn ? '' : ' ghost'}" aria-pressed="${!!st.sharpshooterOn}" onclick="togglePower('sharpshooterOn')">${st.sharpshooterOn ? '🎯 Atirador de Elite −5/+10 ativo' : 'Atirador de Elite −5/+10'}</button>`);
  if (hasFeat(c, 'Great Weapon Master')) parts.push(`<button class="small${st.gwmOn ? '' : ' ghost'}" aria-pressed="${!!st.gwmOn}" onclick="togglePower('gwmOn')">${st.gwmOn ? '🪓 Mestre em Armas Pesadas −5/+10 ativo' : 'Mestre em Armas Pesadas −5/+10'}</button>`);
  return parts.length ? `<div class="row" style="margin-bottom:8px">${parts.join('')}<span class="muted">vale nos ataques do tipo certo</span></div>` : '';
}
window.togglePower = async key => { const st = featState(current); st[key] = !st[key]; await saveCurrent(); renderSheet(); };
// Números finais de um ataque: base → Golpe Certeiro → −5/+10
function attackNumbers(c, a) {
  let bonus = a.bonus, damage = a.damage, tags = [];
  if (tsActive(c)) { const ts = tsNumbers(c, a); bonus = ts.bonus; damage = ts.damage; tags.push('Golpe Certeiro'); }
  if (powerOn(c, a)) { const p = powerAttackNumbers({ bonus, damage }); bonus = p.bonus; damage = p.damage; tags.push('−5/+10'); }
  return { bonus, damage, tags };
}

function renderSheet() {
  const c = current; if (!c) return;
  const prof = c.proficiencyBonus;
  const sec = sectionState(c.id);
  $('sheet').innerHTML = `<div class="card">
    <div class="row"><h2 style="flex:1;margin:0">${esc(c.name)}</h2>
      <button class="small ghost" onclick="rest('short')">Descanso curto</button>
      <button class="small ghost" onclick="rest('long')">Descanso longo</button>
      <button class="small" onclick="levelUp()">Subir de nível</button>
      <button class="small ghost" onclick="editSheet()">Editar</button></div>
    <p class="muted">${esc(c.className)}${c.subclass ? ' · ' + esc(c.subclass) : ''} nível ${c.level} · ${esc(c.species)} · ${esc(c.background)} · ${esc(c.alignment)}</p>
    <p><b>Talentos:</b> ${(c.feats||[]).length ? (c.feats||[]).map(esc).join(' · ') : '<span class="muted">—</span>'}</p>
    <p class="muted" style="margin:4px 0">Campanha ativa: ${activeCampaign ? esc((campaigns.find(x=>x.id===activeCampaign)||{}).name||'') : 'nenhuma (escolha em Campanhas)'} · vantagem/desvantagem e rolador livre na bandeja de dados abaixo.</p>
    <div class="grid g3" style="margin-top:10px">
      <div class="stat"><span>CA</span><b>${c.armorClass}</b></div>
      <div class="stat"><span>PV${hasFeat(c,'Tough') ? ' (+' + toughBonusFor(c) + ' Robustez)' : ''}</span><b>${c.hpCurrent}/${c.hpMax}</b>
        <button class="small ghost" onclick="hpChange(-1)">−</button> <button class="small ghost" onclick="hpChange(1)">+</button></div>
      <div class="stat" onclick="doRoll('Iniciativa', ${initiativeFor(c).total})"><span>Iniciativa</span><b>${fmt(initiativeFor(c).total)}</b>
        <span class="muted" style="text-transform:none;letter-spacing:0">Des ${fmt(initiativeFor(c).dex)}${initiativeFor(c).alert ? ' + Alerta ' + fmt(initiativeFor(c).alert) : ''}</span>
        ${hasFeat(c,'Alert') ? `<button class="small ghost" onclick="event.stopPropagation();alertSwap()">trocar iniciativa</button>` : ''}</div>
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
        <button class="small ghost" onclick="event.stopPropagation();doRoll('Resistência de ${n}', ${saveBonus})">Resist. ${fmt(saveBonus)}${c.saveProficiencies[k]?' ●':''}${featState(c).resilientAbility === k ? ' (Resiliente)' : ''}</button>
        <button class="small ghost" onclick="event.stopPropagation();toggleSave('${k}')">${c.saveProficiencies[k]?'tirar prof.':'prof.'}</button></div>`;
    }).join('')}</div>`)}
    ${accSection(sec, 'pericias', 'Perícias', '● proficiente · ●● expertise', `
    <div class="grid g2"><div>${SKILLS.slice(0,9).map(skillRow).join('')}</div><div>${SKILLS.slice(9).map(skillRow).join('')}</div></div>`)}
    ${accSection(sec, 'combate', 'Combate e ataques', (c.attacks||[]).length + ' ataque(s)', `
    ${trueStrikeBar(c)}${powerBar(c)}
    <div>${(c.attacks||[]).map((a,i)=>{ const n = attackNumbers(c, a); return `<div class="skill"><span><b>${esc(a.name)}</b> <span class="muted">(${attackKind(a)==='ranged'?'distância':'corpo a corpo'})</span> ${fmt(n.bonus)} · ${esc(n.damage)} ${esc(tsActive(c) ? tsTypeLabel(a) : (a.damageType||''))}${n.tags.length ? ' <b>(' + n.tags.join(', ') + ')</b>' : ''}</span>
      <span><button class="small" onclick="attackRoll(${i})">Atacar</button>
      <button class="small ghost" onclick="damageRoll(${i})">Dano</button>
      <button class="small ghost" onclick="delAttack(${i})">×</button></span></div>`; }).join('') || '<p class="muted">Nenhum ataque.</p>'}</div>
    <div class="row"><input id="atkName" placeholder="Nome" style="flex:2"><input id="atkBonus" type="number" placeholder="+bônus" style="flex:1"><input id="atkDmg" placeholder="1d8+3" style="flex:1"><select id="atkKind" style="flex:1"><option value="melee">corpo a corpo</option><option value="ranged">distância</option></select><button class="small" onclick="addAttack()">Adicionar ataque</button></div>`)}
    ${accSection(sec, 'magias', 'Magias e espaços', (c.spells||[]).length + ' magia(s)', `
    <div class="row">${(c.spellSlots||[]).map((s,i)=>`<span class="stat" style="cursor:default"><span>${s.level}º nível</span><b>${s.max - s.used}/${s.max}</b>
      <button class="small ghost" onclick="slotUse(${i},1)">usar</button> <button class="small ghost" onclick="slotUse(${i},-1)">devolver</button></span>`).join('') || '<span class="muted">Sem espaços (classe não conjuradora ou nível baixo).</span>'}</div>
    <p class="muted">● preparada · ○ conhecida, não preparada (truques estão sempre preparados)${hasFeat(c,'Magic Initiate') ? ' · ★ magia do Iniciado em Magia, com 1 uso gratuito por descanso longo' : ''}</p>
    ${hasFeat(c,'War Caster') ? `<div class="row"><button class="small" onclick="concentrationRoll()">Concentração (vantagem, Conjurador de Guerra)</button></div>` : ''}
    <div>${(c.spells||[]).map((s,i)=>{ const prep = s.level===0 || s.prepared !== false; return `<div class="skill"><span>${prep?'●':'○'} ${s.level===0?'Truque':s.level+'º'} · <b>${esc(s.name)}</b> <span class="muted">${prep?'preparada':'não preparada'}</span>${s.fromFeat ? ` <span class="feat-badge on">★ ${esc(s.fromFeat)}${s.level===1 ? (s.freeUsed ? ' · uso gratuito usado' : ' · uso gratuito disponível') : ''}</span>` : ''}</span>
      <span>${s.fromFeat && s.level===1 ? `<button class="small" ${s.freeUsed ? 'disabled' : ''} onclick="useFreeSpell(${i})">usar grátis</button>` : ''}
      ${hasFeat(c,'Magic Initiate') ? `<button class="small ghost" onclick="toggleFeatSpell(${i})">${s.fromFeat ? 'tirar do talento' : '★ talento'}</button>` : ''}
      ${s.level>0?`<button class="small ghost" onclick="togglePrepared(${i})">${prep?'despreparar':'preparar'}</button>`:''}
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
  return `<div class="skill" onclick="doRoll('${name}', ${bonus})"><span>${name} <span class="muted">(${ab.toUpperCase()})</span> ${'●'.repeat(lvl)}${(featState(current).skilledSkills || []).includes(name) ? ' <span class="feat-badge on">Habilidoso</span>' : ''}</span>
    <span><b>${fmt(bonus)}</b> <button class="small ghost" onclick="event.stopPropagation();cycleSkill('${name}')">prof.</button></span></div>`;
}
window.cycleSkill = async name => { current.skills = current.skills || {}; current.skills[name] = ((current.skills[name] || 0) + 1) % 3; await saveCurrent(); renderSheet(); };
window.toggleSave = async k => { current.saveProficiencies[k] = !current.saveProficiencies[k]; await saveCurrent(); renderSheet(); };
window.hpChange = async d => { current.hpCurrent += d; await saveCurrent(); renderSheet(); refresh(); };
window.slotUse = async (i, d) => { const s = current.spellSlots[i]; s.used = Math.max(0, Math.min(s.max, s.used + d)); await saveCurrent(); renderSheet(); };
window.addAttack = async () => { current.attacks.push({ id: 'a' + Date.now(), name: $('atkName').value || 'Ataque', bonus: +$('atkBonus').value || 0, damage: $('atkDmg').value || '1d6', damageType: '', kind: $('atkKind').value }); await saveCurrent(); renderSheet(); };
window.delAttack = async i => { current.attacks.splice(i, 1); await saveCurrent(); renderSheet(); };
window.addSpell = async () => { const lvl = +$('spellLevel').value || 0; current.spells.push({ id: 's' + Date.now(), name: $('spellName').value || 'Magia', level: lvl, prepared: lvl === 0 ? true : $('spellPrepared').checked }); await saveCurrent(); renderSheet(); };
window.useFreeSpell = async i => { const s = current.spells[i]; s.freeUsed = true; await saveCurrent(); renderSheet(); alert(s.name + ' conjurada com o uso gratuito do Iniciado em Magia (sem gastar espaço). Volta no descanso longo.'); };
window.toggleFeatSpell = async i => { const s = current.spells[i]; if (s.fromFeat) { delete s.fromFeat; delete s.freeUsed; } else { s.fromFeat = 'Iniciado em Magia'; if (s.level === 1) s.freeUsed = false; } await saveCurrent(); renderSheet(); };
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
  try { const r = await api('/api/campaigns', { name: $('campName').value.trim(), description: $('campDesc').value }); activeCampaign = r.id; await refresh(); loadFeed();
    if (r.code) alert('Campanha criada! Código para os jogadores entrarem: ' + r.code); }
  catch (e) { alert(e.message); }
};
$('campJoin').onclick = async () => {
  try { const r = await api('/api/campaigns/join', { code: $('campJoinCode').value.trim() }); activeCampaign = r.id; $('campJoinCode').value = ''; await refresh(); loadFeed();
    alert('Você entrou na campanha ' + r.name + '. Ligue seu personagem nela para aparecer no mapa.'); }
  catch (e) { alert(e.message); }
};
function renderCampaigns() {
  $('campList').innerHTML = campaigns.length ? campaigns.map(c => `
    <div class="card" style="margin:8px 0"><div class="row"><h3 style="flex:1;margin:0">${esc(c.name)} ${activeCampaign===c.id?'· ativa':''}</h3>
    <button class="small" onclick="setCampaign(${c.id})">Usar esta campanha</button>
    <button class="small" onclick="openCampaignMap(${c.id})">🗺 Mapa</button>
    <button class="small ghost" onclick="delCampaign(${c.id})">${c.code ? 'Apagar' : 'Sair'}</button></div>
    <p class="muted">${esc(c.description||'')}</p>
    <p class="muted">${c.code ? 'Código dos jogadores: <b>' + esc(c.code) + '</b> · ' + (c.memberCount || 0) + ' jogador(es) dentro' : 'Mestre: ' + esc(c.ownerName || '')}</p>
    <p>Personagens: ${characters.map(ch => `<label style="display:inline;font-weight:normal"><input type="checkbox" style="width:auto" ${(ch.campaignIds||[]).includes(c.id)?'checked':''} onchange="linkChar(${ch.id},${c.id},this.checked)"> ${esc(ch.name)}</label>`).join(' · ') || '<span class="muted">nenhum</span>'}</p></div>`).join('')
    : '<p class="muted">Nenhuma campanha ainda.</p>';
}
window.setCampaign = id => { activeCampaign = id; renderCampaigns(); loadFeed(); if (current) renderSheet(); };
window.delCampaign = async id => { const c = campaigns.find(x => x.id === id); const own = c && c.code;
  if (confirm(own ? 'Apagar campanha (e o mapa)? As fichas continuam.' : 'Sair desta campanha?')) { await api('/api/campaigns/delete', { id }); if (activeCampaign === id) activeCampaign = null; refresh(); loadFeed(); } };
window.linkChar = async (charId, campId, link) => { await api('/api/link', { characterId: charId, campaignId: campId, link }); refresh(); };
async function loadFeed() {
  const r = await api('/api/rolls' + (activeCampaign ? '?campaignId=' + activeCampaign : ''));
  $('feedTitle').textContent = activeCampaign ? '— ' + ((campaigns.find(c => c.id === activeCampaign) || {}).name || '') : '— todas';
  $('feed').innerHTML = r.rolls.length ? r.rolls.map(x => `<div><span class="total">${x.total}</span> <b>${esc(x.characterName)}</b> · ${esc(x.label)}<br><span class="muted">${esc(x.detail)} · ${new Date(x.at).toLocaleString('pt-BR')}</span></div>`).join('')
    : '<p class="muted">Nenhuma rolagem ainda.</p>';
}

// ---------- Biblioteca (abas: Raças, Classes c/ subclasses, Itens, Talentos...) ----------
let libTab = ''; // '' = Tudo
const LIB_TAB_LABEL = { '': 'Tudo', 'Espécie': 'Raças', 'Classe': 'Classes', 'Item': 'Itens', 'Talento': 'Talentos', 'Antecedente': 'Antecedentes', 'Magia': 'Magias', 'Monstro': 'Monstros' };
function libRow(e, showCat) {
  const canAdd = current && ['Magia', 'Item', 'Talento', 'Espécie', 'Classe', 'Subclasse', 'Antecedente'].includes(e.cat);
  return `<div class="skill"><span><b>${esc(e.pt)}</b> <span class="muted">(${esc(e.en)})</span>${showCat ? ` <span class="libcat">${esc(e.cat === 'Espécie' ? 'Raça' : e.cat)}</span>` : ''}<br><span class="muted">${esc(e.summary)}</span></span>
    <span class="row"><a href="${e.url}" target="_blank" rel="noopener">5etools</a>
    ${canAdd ? `<button class="small ghost" onclick="addFromLib('${esc(e.pt)}','${e.cat}'${e.parent ? `,'${esc(e.parent)}'` : ''})">+ ficha</button>` : ''}</span></div>`;
}
function renderLibrary(q) {
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const match = e => !q || norm(e.pt).includes(norm(q)) || norm(e.en).includes(norm(q)) || norm(e.parent).includes(norm(q));
  // contadores nas abas
  document.querySelectorAll('#libTabs button').forEach(b => {
    const t = b.dataset.libtab;
    const n = t === '' ? LIB.length : t === 'Classe' ? LIB.filter(e => e.cat === 'Classe' || e.cat === 'Subclasse').length : LIB.filter(e => e.cat === t).length;
    b.innerHTML = esc(LIB_TAB_LABEL[t] || t) + `<span class="count">${n}</span>`;
    b.classList.toggle('on', t === libTab);
  });
  $('libHint').textContent = (libTab ? 'Buscando em ' + LIB_TAB_LABEL[libTab] + '. ' : 'Buscando em tudo. ')
    + 'Nomes traduzidos e resumo curto aqui; texto completo pelo link do 5etools.';
  if (libTab === 'Classe') {
    // 13 classes, subclasses agrupadas e expansíveis dentro de cada classe
    const groups = LIB.filter(e => e.cat === 'Classe').map(cls => {
      const subs = LIB.filter(e => e.cat === 'Subclasse' && e.parent === cls.pt);
      const clsHit = match(cls), subHits = subs.filter(match);
      if (q && !clsHit && !subHits.length) return '';
      const shown = q && !clsHit ? subHits : subs;
      return `<details class="libclass" ${q ? 'open' : ''}><summary>${esc(cls.pt)} <span class="muted" style="color:#ffe45e">(${esc(cls.en)})</span><span class="subcount">${subs.length} subclasses</span></summary>
        <div class="libclass-body">${libRow(cls, false)}${shown.map(s => libRow(s, false)).join('')}</div></details>`;
    }).join('');
    $('libResults').innerHTML = groups || '<p class="muted">Nada encontrado nesta aba.</p>';
    return;
  }
  const hits = LIB.filter(e => (!libTab || e.cat === libTab) && match(e)).slice(0, 120);
  $('libResults').innerHTML = hits.length ? hits.map(e => libRow(e, !libTab)).join('')
    : '<p class="muted">Nada encontrado nesta aba. Tente a aba Tudo.</p>';
}
window.addFromLib = async (name, cat, parent) => {
  if (!current) return;
  if (cat === 'Magia') current.spells.push({ id: 's' + Date.now(), name, level: 1, prepared: false });
  else if (cat === 'Talento') { current.feats = current.feats || []; if (!current.feats.some(f => normName(f) === normName(name))) current.feats.push(name); }
  else if (cat === 'Espécie') current.species = name;
  else if (cat === 'Classe') current.className = name;
  else if (cat === 'Subclasse') { if (parent) current.className = parent; current.subclass = name; }
  else if (cat === 'Antecedente') current.background = name;
  else current.inventory.push({ id: 'i' + Date.now(), name, qty: 1 });
  await saveCurrent(); alert(name + ' aplicado à ficha de ' + current.name + '.');
};
$('libSearch').oninput = e => renderLibrary(e.target.value.trim());
document.querySelectorAll('#libTabs button').forEach(b => b.onclick = () => { libTab = b.dataset.libtab; renderLibrary($('libSearch').value.trim()); });

boot();


// Bandeja: rolador livre sempre visível
function trayFreeRoll() {
  const expr = $('trayExpr').value.trim();
  if (!expr) { $('trayExpr').focus(); return; }
  postRoll({ label: 'Rolador livre', expr }, null).catch(e => alert(e.message));
}
$('trayRoll').onclick = trayFreeRoll;
$('trayExpr').addEventListener('keydown', e => { if (e.key === 'Enter') trayFreeRoll(); });
