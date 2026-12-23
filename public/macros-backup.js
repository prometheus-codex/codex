// CODEX — macros de rolagem favorita, backup JSON, imprimir/PDF e PWA
// (Leva 1, itens 4, 6 e 7). Macros moram no servidor: as do personagem
// na ficha (campo macros) e as da conta no usuário — valem em outro
// aparelho. Um toque no chip rola pelo postRoll de sempre (label = nome
// da macro), então feed/histórico/bandeja funcionam igual.
(function () {
  'use strict';
  var MACRO_LIMIT = 30;
  var editing = null; // {scope:'character'|'account', id}

  // esc() não escapa apóstrofo: dentro de onclick="f('...')" ele
  // fecharia a string. escJs escapa barra e apóstrofo antes do HTML.
  function escJs(v) {
    return esc(String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
  }
  function accountMacros() { return (me && me.macros) || []; }
  function charMacros() { return (current && current.macros) || []; }
  function validExpr(expr) {
    var clean = String(expr || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!clean || clean.length > 60) return false;
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return false;
    var terms = clean.match(/[+-]?(\d*d\d+|\d+)/g) || [];
    if (!terms.some(function (t) { return t.indexOf('d') >= 0; })) return false;
    return terms.every(function (t) {
      var dm = t.replace(/^[+-]/, '').match(/^(\d*)d(\d+)$/);
      if (!dm) return true;
      var n = parseInt(dm[1] || '1', 10), sides = parseInt(dm[2], 10);
      return n >= 1 && n <= 100 && sides >= 2 && sides <= 1000;
    });
  }

  // ---------- Chips na bandeja de dados e no rolador livre ----------
  function chipHtml(m, scope) {
    return '<button type="button" class="macro-chip' + (scope === 'account' ? ' account' : '') +
      '" title="' + esc(m.expr) + (scope === 'account' ? ' · macro da conta' : ' · macro do personagem') +
      '" onclick="rollMacro(\'' + scope + '\',\'' + escJs(m.id) + '\')">★ ' + esc(m.name) +
      ' <span class="macro-expr">' + esc(m.expr) + '</span></button>';
  }
  function macrosHtml() {
    // Acompanhando ficha alheia (só leitura), os chips são só os da conta.
    var cm = current && current.readonly ? [] : charMacros(), am = accountMacros();
    var chips = cm.map(function (m) { return chipHtml(m, 'character'); }).join('') +
      am.map(function (m) { return chipHtml(m, 'account'); }).join('');
    return '<span class="macro-title">★ Macros</span>' +
      (chips || '<span class="muted">nenhuma ainda — salve uma rolagem favorita</span>') +
      '<button type="button" class="small ghost" onclick="openMacroManager()">＋ Nova / gerenciar</button>';
  }
  window.renderTrayMacros = function () {
    var tray = document.getElementById('trayMacros');
    if (tray) tray.innerHTML = macrosHtml();
    var roller = document.getElementById('rollerMacros');
    if (roller) roller.innerHTML = macrosHtml();
  };
  window.rollMacro = function (scope, id) {
    var list = scope === 'account' ? accountMacros() : charMacros();
    var m = list.find(function (x) { return x.id === id; });
    if (!m) return;
    if (current && !current.readonly) {
      // Ficha aberta (inclusive NPC do mestre: postRoll mantém secreta).
      postRoll({ label: m.name, expr: m.expr }, null).catch(function (e) { alert(e.message); });
    } else {
      postRoll({ label: m.name, expr: m.expr, freeRoller: true, characterName: me.username }, null)
        .catch(function (e) { alert(e.message); });
    }
  };

  // ---------- Gerenciar macros (criar/editar/apagar) ----------
  function overlay(id, title, bodyHtml) {
    closeOverlay(id);
    var ov = document.createElement('div');
    ov.className = 'present-overlay mb-overlay';
    ov.id = id;
    ov.innerHTML = '<div class="present-card mb-card" role="dialog" aria-label="' + esc(title) + '">' +
      '<div class="present-head"><b>' + esc(title) + '</b><span style="flex:1"></span>' +
      '<button class="small ghost" data-close>✕ Fechar</button></div>' + bodyHtml + '</div>';
    document.body.appendChild(ov);
    ov.querySelector('[data-close]').onclick = function () { closeOverlay(id); };
    ov.onclick = function (ev) { if (ev.target === ov) closeOverlay(id); };
    return ov;
  }
  function closeOverlay(id) {
    var ov = document.getElementById(id);
    if (ov) ov.remove();
  }
  function macroRows(list, scope) {
    if (!list.length) return '<p class="muted">Nenhuma macro aqui ainda.</p>';
    return list.map(function (m) {
      return '<div class="skill"><span><b>★ ' + esc(m.name) + '</b> <span class="muted">' + esc(m.expr) + '</span></span>' +
        '<span><button class="small" onclick="rollMacro(\'' + scope + '\',\'' + escJs(m.id) + '\')">Rolar</button> ' +
        '<button class="small ghost" onclick="editMacro(\'' + scope + '\',\'' + escJs(m.id) + '\')">Editar</button> ' +
        '<button class="small ghost" onclick="deleteMacro(\'' + scope + '\',\'' + escJs(m.id) + '\')">Apagar</button></span></div>';
    }).join('');
  }
  window.openMacroManager = function () {
    editing = null;
    var canChar = current && !current.readonly;
    var ov = overlay('macroOverlay', '★ Macros de rolagem favorita',
      '<p class="muted">Salve uma expressão com nome (ex.: <b>Furtivo</b> · <b>1d20+7</b>) e role com um toque na bandeja. ' +
      'Macro do <b>personagem</b> fica na ficha; macro da <b>conta</b> aparece pra todos os seus personagens. ' +
      'Tudo salvo no servidor (vale em outro aparelho), até ' + MACRO_LIMIT + ' de cada.</p>' +
      (canChar ? '<h3>Do personagem — ' + esc(current.name) + '</h3><div id="mbCharList">' +
        macroRows(charMacros(), 'character') + '</div>' : '') +
      '<h3>Da conta</h3><div id="mbAccountList">' + macroRows(accountMacros(), 'account') + '</div>' +
      '<h3 id="mbFormTitle">Nova macro</h3>' +
      '<div class="grid g3">' +
      '<div><label>Nome</label><input id="mbName" maxlength="40" placeholder="Furtivo"></div>' +
      '<div><label>Expressão</label><input id="mbExpr" maxlength="60" placeholder="1d20+7"></div>' +
      '<div><label>Guardar em</label><select id="mbScope">' +
      (canChar ? '<option value="character">Personagem (' + esc(current.name) + ')</option>' : '') +
      '<option value="account">Conta (todos os personagens)</option></select></div></div>' +
      '<p class="err" id="mbErr"></p>' +
      '<div class="row"><button id="mbSave">Salvar macro</button>' +
      '<button class="ghost" id="mbCancelEdit" style="display:none">Cancelar edição</button></div>');
    ov.querySelector('#mbSave').onclick = saveMacroForm;
    ov.querySelector('#mbCancelEdit').onclick = function () { openMacroManager(); };
    ov.querySelector('#mbExpr').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') saveMacroForm();
    });
    var nameInput = ov.querySelector('#mbName');
    if (nameInput) nameInput.focus();
  };
  window.editMacro = function (scope, id) {
    var list = scope === 'account' ? accountMacros() : charMacros();
    var m = list.find(function (x) { return x.id === id; });
    if (!m) return;
    editing = { scope: scope, id: id };
    document.getElementById('mbFormTitle').textContent = 'Editar macro — ' + m.name;
    document.getElementById('mbName').value = m.name;
    document.getElementById('mbExpr').value = m.expr;
    var sel = document.getElementById('mbScope');
    sel.value = scope;
    sel.disabled = true; // editar não muda de escopo; pra mover, apague e crie no outro
    document.getElementById('mbSave').textContent = 'Salvar alterações';
    document.getElementById('mbCancelEdit').style.display = '';
    document.getElementById('mbName').focus();
  };
  async function persistMacros(scope, list) {
    if (scope === 'account') {
      var r = await api('/api/macros', { scope: 'account', macros: list });
      me.macros = r.macros;
      return r.macros;
    }
    if (current && current.npcSheet) {
      current.macros = list;
      await saveCurrent(); // ficha de NPC salva na pasta do Escudo
      return list;
    }
    var r2 = await api('/api/macros', { scope: 'character', characterId: current.id, macros: list });
    current.macros = r2.macros;
    var entry = characters.find(function (c) { return c.id === current.id; });
    if (entry) entry.macros = r2.macros;
    return r2.macros;
  }
  var savingMacro = false;
  async function saveMacroForm() {
    if (savingMacro) return;
    var err = document.getElementById('mbErr');
    var name = document.getElementById('mbName').value.trim().slice(0, 40);
    var expr = document.getElementById('mbExpr').value.trim().slice(0, 60);
    var scope = editing ? editing.scope : document.getElementById('mbScope').value;
    if (!name) { err.textContent = 'Dê um nome pra macro.'; return; }
    if (!validExpr(expr)) {
      err.textContent = 'Expressão inválida: "' + expr + '" (ex.: 1d20+7, 2d6+3, 1d8+1d6+5).';
      return;
    }
    var list = (scope === 'account' ? accountMacros() : charMacros()).slice();
    if (editing) {
      var i = list.findIndex(function (x) { return x.id === editing.id; });
      if (i < 0) { err.textContent = 'Macro não encontrada.'; return; }
      list[i] = { id: editing.id, name: name, expr: expr };
    } else {
      if (list.length >= MACRO_LIMIT) {
        err.textContent = 'Limite de ' + MACRO_LIMIT + ' macros ' +
          (scope === 'account' ? 'da conta' : 'deste personagem') + '. Apague uma pra criar outra.';
        return;
      }
      list.push({ id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: name, expr: expr });
    }
    savingMacro = true;
    try {
      await persistMacros(scope, list);
      renderTrayMacros();
      openMacroManager();
    } catch (e) { err.textContent = e.message; }
    finally { savingMacro = false; }
  }
  window.deleteMacro = async function (scope, id) {
    var list = scope === 'account' ? accountMacros() : charMacros();
    var m = list.find(function (x) { return x.id === id; });
    if (!m || !confirm('Apagar a macro "' + m.name + '" (' + m.expr + ')?')) return;
    try {
      await persistMacros(scope, list.filter(function (x) { return x.id !== id; }));
      renderTrayMacros();
      openMacroManager();
    } catch (e) { alert(e.message); }
  };

  // ---------- Backup JSON: baixar / importar ----------
  function downloadJson(filename, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function fileSlug(name) {
    return String(name || 'backup').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '').slice(0, 40) || 'backup';
  }
  function readJsonFile(input) {
    return new Promise(function (resolve, reject) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return reject(new Error('Nenhum arquivo escolhido.'));
      if (file.size > 14 * 1024 * 1024) return reject(new Error('Arquivo grande demais pra um backup do CODEX.'));
      file.text().then(function (text) {
        try { resolve(JSON.parse(text)); }
        catch (e) { reject(new Error('Esse arquivo não é um JSON válido.')); }
      }, reject);
    });
  }
  window.exportCharacterJson = async function (id) {
    try {
      var data = await api('/api/backup/character?id=' + id);
      downloadJson('codex-ficha-' + fileSlug(data.character.name) + '.json', data);
    } catch (e) { alert(e.message); }
  };
  window.importCharacterJson = async function (input) {
    try {
      var data = await readJsonFile(input);
      var ch = (data && data.character) || data;
      if (!ch || !ch.name) { alert('Esse JSON não parece um backup de ficha do CODEX (sem nome de personagem).'); return; }
      if (!confirm('Importar a ficha de "' + ch.name + '"' +
        (ch.className ? ' (' + ch.className + ' nível ' + (ch.level || 1) + ')' : '') +
        '?\n\nEla entra como personagem NOVO — nada é sobrescrito. Conta comum guarda até 5 personagens.')) return;
      var r = await api('/api/backup/character/import', { data: data });
      await refresh();
      alert('Ficha importada: ' + r.name + '.');
      openSheet(r.id);
    } catch (e) { alert(e.message); }
  };
  window.exportCampaignJson = async function (id) {
    try {
      var data = await api('/api/backup/campaign?campaignId=' + id);
      downloadJson('codex-campanha-' + fileSlug(data.campaign.name) + '.json', data);
      alert('Backup da campanha baixado (' + (data.exportedAs === 'mestre'
        ? 'visão do mestre: escudo, mapas, world building e feed visível'
        : 'visão de jogador: só o que você vê na campanha') +
        '). Senhas, código de entrada e anotações privadas dos outros nunca vão no arquivo.');
    } catch (e) { alert(e.message); }
  };
  window.importCampaignJson = async function (input) {
    var data;
    try { data = await readJsonFile(input); }
    catch (e) { alert(e.message); return; }
    var camp = (data && data.campaign) || data;
    if (!camp || !camp.name) { alert('Esse JSON não parece um backup de campanha do CODEX (sem nome de campanha).'); return; }
    var ov = overlay('campImportOverlay', 'Importar campanha — ' + camp.name,
      '<p class="muted">A campanha entra como <b>nova</b>, com você de mestre, código de entrada novo e ' +
      '<b>sem membros</b> (os jogadores entram de novo pelo código novo). A senha de mestre antiga não vem ' +
      'no backup: defina a nova aqui. Nada da campanha original é sobrescrito.</p>' +
      '<div class="grid g2"><div><label>Nova senha de mestre</label>' +
      '<input id="ciPass" type="password" autocomplete="new-password" placeholder="Pelo menos 4 caracteres"></div>' +
      '<div><label>Confirmar a senha</label>' +
      '<input id="ciPass2" type="password" autocomplete="new-password" placeholder="Repita a senha"></div></div>' +
      '<p class="err" id="ciErr"></p>' +
      '<div class="row"><button id="ciGo">Importar como campanha nova</button></div>');
    ov.querySelector('#ciGo').onclick = async function () {
      var err = ov.querySelector('#ciErr');
      var pass = ov.querySelector('#ciPass').value;
      if (pass.length < 4) { err.textContent = 'Defina a senha de mestre (pelo menos 4 caracteres).'; return; }
      if (pass !== ov.querySelector('#ciPass2').value) { err.textContent = 'A confirmação não bate com a senha.'; return; }
      try {
        var r = await api('/api/backup/campaign/import', { data: data, gmPassword: pass });
        closeOverlay('campImportOverlay');
        await refresh();
        var extra = '';
        if (r.charactersCreated) extra += '\n' + r.charactersCreated + ' ficha(s) sua(s) voltaram ligadas a ela.';
        if (r.charactersSkipped) extra += '\n' + r.charactersSkipped + ' ficha(s) não couberam (limite de 5).';
        if (r.rollsSkipped) extra += '\n' + r.rollsSkipped + ' sussurro(s) ficaram só no arquivo (sem membros, não há destinatário).';
        alert('Campanha importada: ' + r.name + '\nCódigo novo pros jogadores: ' + r.code + extra);
        enterCampaign(r.id);
      } catch (e) { err.textContent = e.message; }
    };
    ov.querySelector('#ciPass').focus();
  };

  // ---------- Imprimir / salvar PDF (vista limpa da ficha) ----------
  window.printSheet = function () {
    var c = current;
    if (!c) { alert('Abra uma ficha primeiro.'); return; }
    var prof = c.proficiencyBonus || (2 + Math.floor(((c.level || 1) - 1) / 4));
    var der = null;
    try { der = RULES.derive(c); } catch (e) {}
    var src = portraitSrc(c);
    var abilities = ABILITIES.map(function (pair) {
      var k = pair[0], n = pair[1];
      var save = mod(c.abilities[k]) + ((c.saveProficiencies || {})[k] ? prof : 0);
      return '<div class="ps-stat"><span>' + n + '</span><b>' + c.abilities[k] +
        ' (' + fmt(mod(c.abilities[k])) + ')</b><small>Resist. ' + fmt(save) +
        ((c.saveProficiencies || {})[k] ? ' ●' : '') + '</small></div>';
    }).join('');
    var skills = SKILLS.map(function (pair) {
      var lvl = Math.max(0, Math.min(2, (c.skills || {})[pair[0]] || 0));
      var bonus = mod(c.abilities[pair[1]]) + lvl * prof;
      return '<div class="ps-row"><span>' + pair[0] + ' ' + '●'.repeat(lvl) +
        '</span><b>' + fmt(bonus) + '</b></div>';
    }).join('');
    var attacks = (c.attacks || []).map(function (a, i) {
      var n = null;
      try { n = attackNumbers(c, a); } catch (e) {}
      return '<div class="ps-row"><span><b>' + esc(a.name) + '</b>' +
        (a.props ? ' <small>' + esc(a.props) + '</small>' : '') + '</span><b>' +
        (n ? fmt(n.bonus) + ' · ' + esc(n.damage) : fmt(a.bonus || 0) + ' · ' + esc(a.damage || '')) +
        ' ' + esc(a.damageType || '') + '</b></div>';
    }).join('') || '<p>—</p>';
    var spells = (c.spells || []).slice().sort(function (a, b) {
      return a.level - b.level || String(a.name).localeCompare(String(b.name), 'pt-BR');
    }).map(function (s) {
      var prep = s.level === 0 || s.prepared !== false;
      return '<div class="ps-row"><span>' + (prep ? '●' : '○') + ' ' +
        (s.level === 0 ? 'Truque' : s.level + 'º') + ' · ' + esc(s.name) +
        (s.fromFeat ? ' ★' : '') + '</span><small>' + (prep ? 'preparada' : 'não preparada') + '</small></div>';
    }).join('') || '<p>—</p>';
    var slots = (c.spellSlots || []).map(function (s) {
      return s.level + 'º: ' + (s.max - s.used) + '/' + s.max;
    }).join(' · ');
    var inventory = (c.inventory || []).map(function (it) {
      return '<div class="ps-row"><span>' + esc(it.name) + '</span><b>×' + (it.qty || 1) + '</b></div>';
    }).join('') || '<p>—</p>';
    var macros = charMacros().concat(accountMacros()).map(function (m) {
      return '<div class="ps-row"><span>★ ' + esc(m.name) + '</span><b>' + esc(m.expr) + '</b></div>';
    }).join('');
    var old = document.getElementById('printSheet');
    if (old) old.remove();
    var el = document.createElement('div');
    el.id = 'printSheet';
    el.innerHTML =
      '<div class="ps-head">' + (src ? '<img class="ps-portrait" src="' + esc(src) + '" alt="">' : '') +
      '<div><h1>' + esc(c.name) + '</h1><p>' + esc(c.className) +
      (c.subclass ? ' · ' + esc(c.subclass) : '') + ' nível ' + c.level + ' · ' +
      esc(c.species) + (c.lineage ? ' (' + esc(c.lineage) + ')' : '') + ' · ' +
      esc(c.background || '') + (c.alignment ? ' · ' + esc(c.alignment) : '') + '</p>' +
      '<p><b>CA</b> ' + (der ? der.ac.value : c.armorClass) + ' · <b>PV</b> ' + c.hpCurrent + '/' + c.hpMax +
      (c.hpTemp ? ' (+' + c.hpTemp + ' temp)' : '') + ' · <b>Iniciativa</b> ' +
      fmt(typeof initiativeFor === 'function' ? initiativeFor(c).total
        : der ? der.initiative : (c.initiative || 0)) +
      ' · <b>Proficiência</b> ' + fmt(prof) +
      ' · <b>Deslocamento</b> ' + esc(der ? der.speed : (c.speed || '9 m')) +
      ((der && der.spellAtk != null) || c.spellAttackBonus != null
        ? ' · <b>Magia</b> ' + fmt(der && der.spellAtk != null ? der.spellAtk : c.spellAttackBonus) +
          ' / CD ' + (der && der.spellDc != null ? der.spellDc : c.spellSaveDc) : '') + '</p>' +
      (der ? '<p>Passivas — Percepção ' + der.passivePerception +
        ' · Investigação ' + der.passiveInvestigation + ' · Intuição ' + der.passiveInsight + '</p>' : '') +
      ((c.conditions || []).length || c.concentration
        ? '<p>' + ((c.conditions || []).length ? '<b>Condições:</b> ' + esc(c.conditions.join(', ')) + ' ' : '') +
          (c.concentration ? '<b>Concentração:</b> ' + esc(c.concentration) : '') + '</p>' : '') +
      '</div></div>' +
      '<h2>Atributos e resistências</h2><div class="ps-grid">' + abilities + '</div>' +
      '<div class="ps-cols"><div><h2>Perícias</h2>' + skills + '</div>' +
      '<div><h2>Combate e ataques</h2>' + attacks +
      '<h2>Magias' + (slots ? ' <small>(' + slots + ')</small>' : '') + '</h2>' + spells + '</div></div>' +
      '<h2>Talentos</h2><p>' + ((c.feats || []).length ? (c.feats || []).map(esc).join(' · ') : '—') + '</p>' +
      (c.features ? '<h2>Características</h2><p class="ps-text">' + esc(c.features) + '</p>' : '') +
      '<div class="ps-cols"><div><h2>Inventário · ' + (c.gold || 0) + ' PO</h2>' + inventory + '</div>' +
      (macros ? '<div><h2>Macros</h2>' + macros + '</div>' : '') + '</div>' +
      (c.notes ? '<h2>Notas</h2><p class="ps-text">' + esc(c.notes) + '</p>' : '') +
      '<p class="ps-foot">CODEX — ficha de ' + esc(c.name) + ' · ' +
      new Date().toLocaleDateString('pt-BR') + '</p>';
    document.body.appendChild(el);
    document.body.classList.add('printing');
    var cleanup = function () {
      document.body.classList.remove('printing');
      el.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function () { window.print(); }, 60);
    setTimeout(cleanup, 60000); // rede de segurança se o navegador não avisar
  };

  // ---------- Feed da sala: deixar claro pra quem vai a mensagem ----------
  // O composer do feed usa a MESMA seleção de sussurro/NPC do painel de
  // histórico (RollHistory.sendChat). O aviso/placeholder aqui espelha
  // essa seleção pra ninguém sussurrar achando que falou pra mesa.
  window.syncFeedChatHint = function () {
    var input = document.getElementById('feedChatInput');
    var hint = document.getElementById('feedChatHint');
    if (!input) return;
    var st = (window.RollHistory && RollHistory.chatState)
      ? RollHistory.chatState() : { target: '', asNpc: false, npcName: '' };
    var text;
    if (st.asNpc && st.target) {
      input.placeholder = 'Sussurrar como ' + (st.npcName || 'NPC') + ' pra ' + st.target + '...';
      text = '🎭🤫 Você vai sussurrar como NPC (' + (st.npcName || 'sem nome') + ') só pra ' +
        st.target + ' — seleção feita no painel de histórico.';
    } else if (st.asNpc) {
      input.placeholder = 'Falar como ' + (st.npcName || 'NPC') + ' pra mesa...';
      text = '🎭 Você vai falar como NPC (' + (st.npcName || 'sem nome') +
        ') pra mesa toda — seleção feita no painel de histórico.';
    } else if (st.target) {
      input.placeholder = '🤫 Sussurrar pra ' + st.target + ' (só vocês dois veem)...';
      text = '🤫 Sussurro pra ' + st.target + ': só vocês dois veem — seleção feita no painel de histórico.';
    } else {
      input.placeholder = 'Escrever pra mesa...';
      text = '💬 Mensagem pra mesa toda. Pra sussurrar ou falar como NPC, escolha no painel de histórico de rolagens.';
    }
    if (hint) hint.textContent = text;
  };

  // ---------- PWA: registrar SW, aviso de versão nova, instalar ----------
  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstall = e;
    var btn = document.getElementById('installBtn');
    if (btn) btn.classList.remove('hidden');
  });
  window.installCodex = async function () {
    if (!deferredInstall) {
      alert('Pra instalar: abra o menu do navegador e toque em "Instalar aplicativo" / "Adicionar à tela inicial".');
      return;
    }
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null;
    var btn = document.getElementById('installBtn');
    if (btn) btn.classList.add('hidden');
  };
  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    var updateBannerShown = false;
    navigator.serviceWorker.addEventListener('message', function (ev) {
      if (!ev.data || ev.data.type !== 'codex-sw-updated') return;
      if (!hadController || updateBannerShown) return; // primeira instalação não recarrega
      updateBannerShown = true;
      var bar = document.createElement('div');
      bar.id = 'swUpdateBar';
      bar.innerHTML = '<span>✨ Tem versão nova do CODEX.</span>' +
        '<button class="small" onclick="location.reload()">Recarregar</button>' +
        '<button class="small ghost" onclick="document.getElementById(\'swUpdateBar\').remove()">Depois</button>';
      document.body.appendChild(bar);
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').then(function (reg) {
        var lastCheck = Date.now();
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible' && Date.now() - lastCheck > 3600000) {
            lastCheck = Date.now();
            reg.update().catch(function () {});
          }
        });
      }).catch(function () { /* sem SW o site funciona igual */ });
    });
  }
})();
