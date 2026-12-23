// Escudo do mestre: segredos por campanha (notas, NPCs, bestiário,
// rolagens secretas, iniciativa/encontro e atalhos no grupo), protegido
// por senha definida pelo mestre. O servidor filtra tudo: este painel só
// recebe segredo se a conta for dona/admin da campanha e o escudo estiver
// desbloqueado; jogador comum só abre "Revelado pelo mestre" e recebe o
// pedido de iniciativa dos próprios personagens.
(function () {
  var campId = null;      // campanha aberta no painel
  var mode = null;        // 'gm' | 'revealed'
  var data = null;        // última resposta de /api/gm
  var revealedTimer = null;

  function panel() { return document.getElementById('gmPanel'); }
  function stopRevealedPoll() {
    if (revealedTimer) { clearInterval(revealedTimer); revealedTimer = null; }
  }
  function close() {
    stopRevealedPoll(); campId = null; mode = null; data = null;
    var p = panel(); if (p) { p.innerHTML = ''; p.classList.add('hidden'); }
  }
  function show(html) {
    var p = panel();
    p.innerHTML = html;
    p.classList.remove('hidden');
    p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function head(title, sub) {
    return '<div class="row"><h2 style="flex:1;margin:0">' + esc(title) + '</h2>' +
      '<button class="small ghost" onclick="GmPanel.close()">Fechar</button></div>' +
      (sub ? '<p class="muted">' + esc(sub) + '</p>' : '');
  }
  function fail(e) { alert(e.message); }
  function gmToken() {
    try { return sessionStorage.getItem('gmToken:' + campId) || ''; } catch (e) { return ''; }
  }
  function setGmToken(t) {
    try {
      if (t) sessionStorage.setItem('gmToken:' + campId, t);
      else sessionStorage.removeItem('gmToken:' + campId);
    } catch (e) {}
  }
  // Toda chamada do escudo leva o token de desbloqueio; se a sessão de
  // 30 min venceu, o servidor responde 423 e voltamos pra tela de senha.
  function apiGm(path, body) {
    var p;
    if (body) {
      body = Object.assign({}, body, { gmToken: gmToken() });
      p = api(path, body);
    } else {
      p = api(path + (path.indexOf('?') >= 0 ? '&' : '?') +
        'gmToken=' + encodeURIComponent(gmToken()));
    }
    return p.catch(function (e) {
      if (e.status === 423 && mode === 'gm') { setGmToken(''); renderLocked(e.data || {}); }
      throw e;
    });
  }
  function renderLocked(info) {
    show(head('🛡️ Escudo do mestre' + (info.campaignName ? ' — ' + info.campaignName : ''),
      'Este escudo é protegido por senha. Desbloqueie para abrir; vale por 30 minutos.') +
      '<div class="card gm-card"><label>Senha do escudo</label>' +
      '<input id="gmUnlockPass" type="password" autocomplete="current-password" ' +
      'onkeydown="if(event.key===\'Enter\')GmPanel.unlock()">' +
      '<p><button class="small" onclick="GmPanel.unlock()">🔓 Desbloquear escudo</button></p></div>');
    var i = document.getElementById('gmUnlockPass');
    if (i) i.focus();
  }

  // ---------- Vista do jogador: só o revelado ----------
  function renderRevealed(d) {
    var notes = (d.notes || []).map(function (n) {
      return '<div class="card gm-revealed-card"><h3>📜 ' + esc(n.title) + '</h3>' +
        '<p style="white-space:pre-wrap;margin:0">' + esc(n.text) + '</p></div>';
    }).join('');
    var npcs = (d.npcs || []).map(function (n) {
      return '<div class="card gm-revealed-card"><h3>👤 ' + esc(n.name) +
        ' <span class="feat-badge">' + esc(n.status) + '</span></h3>' +
        (n.description ? '<p style="white-space:pre-wrap;margin:0">' + esc(n.description) + '</p>' : '') + '</div>';
    }).join('');
    var ini = '';
    if (d.initiative && d.initiative.entries.length) {
      ini = '<div class="card gm-revealed-card"><h3>⚔ Iniciativa — rodada ' +
        d.initiative.round + '</h3>' + d.initiative.entries.map(function (e) {
          return '<div class="skill' + (e.current ? ' gm-turn' : '') + '"><span>' +
            (e.current ? '▶ ' : '') + '<b>' + (e.total == null ? '?' : e.total) +
            '</b> · ' + esc(e.name) + '</span></div>';
        }).join('') + '</div>';
    }
    show(head('Revelado pelo mestre — ' + d.campaignName,
      'Só aparece aqui o que o mestre publicou para o grupo.') +
      (ini + notes + npcs || '<p class="muted">Nada revelado ainda.</p>'));
  }
  function loadRevealed(scroll) {
    return api('/api/gm/revealed?campaignId=' + campId).then(function (d) {
      if (mode !== 'revealed') return;
      var keepScroll = window.scrollY;
      renderRevealed(d);
      if (!scroll) window.scrollTo(0, keepScroll);
    });
  }
  window.openRevealed = function (id) {
    campId = id; mode = 'revealed'; data = null;
    loadRevealed(true).catch(fail);
    stopRevealedPoll();
    revealedTimer = setInterval(function () {
      if (!document.hidden && mode === 'revealed') loadRevealed(false).catch(function () {});
    }, 5000);
  };

  // ---------- Área do mestre ----------
  window.openGm = function (id) {
    campId = id; mode = 'gm'; stopRevealedPoll();
    loadGm(true).catch(function (e) { if (e.status !== 423) fail(e); });
  };
  // Login do mestre dentro da campanha: mesma senha do escudo.
  // Senha certa (ou escudo ainda sem senha) libera anotações, preparos
  // e o Escudo do mestre. Erro volta pra tela mostrar sem abrir nada.
  function masterLogin(id, password) {
    campId = id; mode = 'gm'; stopRevealedPoll();
    return api('/api/gm/unlock', { campaignId: id, password: password || '' })
      .then(function (r) {
        setGmToken(r.token);
        return loadGm(true);
      });
  }
  function loadGm(scroll) {
    return apiGm('/api/gm?campaignId=' + campId).then(function (d) {
      if (mode !== 'gm') return;
      data = d;
      renderGm();
      if (scroll) panel().scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  function reload() { return loadGm(false); }

  function noteCard(n) {
    return '<div class="card gm-card" data-note="' + esc(n.id) + '">' +
      '<div class="row"><input class="gm-note-title" value="' + esc(n.title) + '" placeholder="Título do tópico" style="flex:1">' +
      (n.revealed ? '<span class="feat-badge on">revelada</span>' : '<span class="feat-badge">secreta</span>') + '</div>' +
      '<textarea class="gm-note-text" rows="4" placeholder="Segredo, gancho, verdade da cena...">' + esc(n.text) + '</textarea>' +
      '<div class="row"><button class="small" onclick="GmPanel.saveNote(this)">Salvar</button>' +
      '<button class="small ghost" onclick="GmPanel.noteAction(this,\'' + (n.revealed ? 'hide' : 'reveal') + '\')">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" onclick="GmPanel.noteAction(this,\'delete\')">Apagar</button></div></div>';
  }
  function npcCard(n) {
    var pct = n.hpMax > 0 ? Math.max(0, Math.min(100, Math.round(100 * n.hpCurrent / n.hpMax))) : 0;
    return '<div class="card gm-card" data-npc="' + esc(n.id) + '">' +
      '<div class="row"><input class="gm-npc-name" value="' + esc(n.name) + '" placeholder="Nome do NPC/monstro" style="flex:1">' +
      (n.revealed ? '<span class="feat-badge on">revelado</span>' : '<span class="feat-badge">secreto</span>') + '</div>' +
      '<p style="margin:6px 0"><b>PV ' + n.hpCurrent + '/' + n.hpMax + '</b> · CA ' + n.armorClass +
      ' · iniciativa ' + (n.initiativeBonus >= 0 ? '+' : '') + n.initiativeBonus + '</p>' +
      '<div class="gm-hpbar"><span style="width:' + pct + '%"></span></div>' +
      '<div class="grid g3">' +
        '<div><label>PV atual</label><input class="gm-npc-hp" type="number" value="' + n.hpCurrent + '"></div>' +
        '<div><label>PV máximo</label><input class="gm-npc-hpmax" type="number" value="' + n.hpMax + '"></div>' +
        '<div><label>CA</label><input class="gm-npc-ac" type="number" value="' + n.armorClass + '"></div>' +
        '<div><label>Bônus iniciativa</label><input class="gm-npc-init" type="number" value="' + n.initiativeBonus + '"></div>' +
        '<div><label>Ataque (nome)</label><input class="gm-npc-atkname" value="' + esc(n.attackName || '') + '" placeholder="Garra"></div>' +
        '<div><label>Bônus de ataque</label><input class="gm-npc-atk" type="number" value="' + n.attackBonus + '"></div>' +
        '<div><label>Dano</label><input class="gm-npc-dmg" value="' + esc(n.damageExpr || '1d6') + '" placeholder="2d6+3"></div>' +
      '</div>' +
      '<label>Notas secretas (só você)</label>' +
      '<textarea class="gm-npc-notes" rows="3" placeholder="Fraqueza, motivação, o que ele esconde...">' + esc(n.notes || '') + '</textarea>' +
      '<label>Descrição pública (vai junto ao revelar)</label>' +
      '<textarea class="gm-npc-public" rows="2" placeholder="O que os jogadores veem ao revelar. Sem PV/CA exatos.">' + esc(n.publicNotes || '') + '</textarea>' +
      '<div class="row"><button class="small" onclick="GmPanel.saveNpc(this)">Salvar</button>' +
      '<button class="small" onclick="GmPanel.npcRoll(this,\'attack\')">🎲 Atacar (secreto)</button>' +
      '<button class="small ghost" onclick="GmPanel.npcRoll(this,\'damage\')">Dano (secreto)</button>' +
      '<button class="small ghost" onclick="GmPanel.npcRoll(this,\'initiative\')">Iniciativa</button></div>' +
      '<div class="row"><input class="gm-npc-amt" type="number" value="1" min="0" style="width:80px">' +
      '<button class="small" onclick="GmPanel.npcHp(this,-1)">Dano</button>' +
      '<button class="small ghost" onclick="GmPanel.npcHp(this,1)">Cura</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'healFull\')">PV cheio</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'' + (n.revealed ? 'hide' : 'reveal') + '\')">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" onclick="GmPanel.npcToMap(this)">♟ Token no mapa</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'delete\')">Apagar</button></div></div>';
  }
  function partyHtml(d) {
    if (!d.party.length) return '<p class="muted">Nenhum personagem ligado a esta campanha ainda.</p>';
    return d.party.map(function (p) {
      return '<div class="skill"><span><label style="display:inline;font-weight:normal;margin:0">' +
        '<input type="checkbox" class="gm-party-check" value="' + p.id + '" checked style="width:auto"> ' +
        '<b>' + esc(p.name) + '</b></label> <span class="muted">' + esc(p.className || '') + ' nível ' + p.level +
        ' · ' + esc(p.ownerName) + '</span><br><span class="muted">PV ' + p.hpCurrent + '/' + p.hpMax +
        (p.hpTemp ? ' (+' + p.hpTemp + ' temp)' : '') + ' · CA ' + p.armorClass +
        (p.conditions.length ? ' · ' + esc(p.conditions.join(', ')) : '') +
        (p.concentration ? ' · concentrando: ' + esc(p.concentration) : '') + '</span></span>' +
        '<button class="small" onclick="viewCampSheet(' + campId + ',' + p.id + ')">👁 Ver ficha</button></div>';
    }).join('') +
    '<div class="row"><input id="gmPartyAmt" type="number" value="1" min="0" style="width:90px" aria-label="Quantidade">' +
    '<button class="small" onclick="GmPanel.partyHp(\'damage\')">Dano em grupo</button>' +
    '<button class="small ghost" onclick="GmPanel.partyHp(\'heal\')">Cura em grupo</button></div>' +
    '<div class="row"><select id="gmPartyCond" style="flex:1">' +
      d.conditions.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<button class="small" onclick="GmPanel.partyCond(\'add\')">Aplicar condição</button>' +
    '<button class="small ghost" onclick="GmPanel.partyCond(\'remove\')">Tirar condição</button></div>' +
    '<p class="muted">Vale só pros personagens marcados. Dano respeita PV temporário; quem concentrava aparece no aviso pra rolar o teste.</p>';
  }
  function initiativeHtml(d) {
    var ini = d.initiative || { entries: [], turnIndex: 0, round: 1 };
    var enc = ini.encounter;
    // Lista gira: quem está agindo no topo, quem já foi vai pro fim.
    var order = ini.entries.length
      ? ini.entries.slice(ini.turnIndex).concat(ini.entries.slice(0, ini.turnIndex))
      : [];
    var list = order.length ? order.map(function (e, i) {
      var acted = i > 0 && ini.entries.indexOf(e) < ini.turnIndex;
      return '<div class="skill gm-ini-row' + (i === 0 ? ' gm-turn' : '') +
        (acted ? ' gm-acted' : '') + '" draggable="true" data-ini="' + esc(e.id) + '"' +
        ' ondragstart="GmPanel.iniDragStart(event)" ondragover="event.preventDefault()"' +
        ' ondrop="GmPanel.iniDrop(event)"><span>' +
        (i === 0 ? '▶ ' : acted ? '✓ ' : '') +
        '<input type="number" value="' + e.total + '" aria-label="Total" ' +
        'onchange="GmPanel.initiativeUpdate(\'' + esc(e.id) + '\',this.value)"> · <b>' +
        esc(e.name) + '</b> <span class="muted">(' + (e.bonus >= 0 ? '+' : '') + e.bonus + ')' +
        (e.secret ? ' · secreto' : '') + (acted ? ' · já foi' : '') + '</span></span>' +
        '<span><button class="small ghost" title="Subir" onclick="GmPanel.initiativeMove(\'' +
        esc(e.id) + '\',\'up\')">↑</button>' +
        '<button class="small ghost" title="Descer" onclick="GmPanel.initiativeMove(\'' +
        esc(e.id) + '\',\'down\')">↓</button>' +
        '<button class="small ghost" title="Tirar" onclick="GmPanel.initiative(\'remove\',\'' +
        esc(e.id) + '\')">×</button></span></div>';
    }).join('') : '<p class="muted">Sem iniciativa montada. Inicie um encontro ou monte na mão.</p>';
    var encHtml = '';
    if (enc && enc.status === 'collecting') {
      encHtml = '<div class="card gm-card"><b>⚔ Encontro iniciado — aguardando iniciativa</b>' +
        enc.requests.map(function (r) {
          return '<div class="skill"><span>' + (r.status === 'pending' ? '⏳' : '🎲') +
            ' <b>' + esc(r.characterName) + '</b> <span class="muted">(' +
            esc(r.ownerName) + ')</span></span><span>' +
            (r.status === 'pending' ? 'aguardando o jogador rolar'
              : 'iniciativa <b>' + r.total + '</b>') + '</span></div>';
        }).join('') +
        '<div class="row"><button class="small" onclick="GmPanel.encounter(\'rollRemaining\')">' +
        '🎲 Rolar pelos que faltam</button>' +
        '<button class="small ghost" onclick="GmPanel.encounter(\'cancelEncounter\')">' +
        'Cancelar pedido</button>' +
        '<button class="small ghost" onclick="GmPanel.reloadPanel()">Atualizar</button></div></div>';
    }
    var npcOpts = d.npcs.map(function (n) {
      return '<option value="npc:' + esc(n.id) + '">NPC: ' + esc(n.name) + '</option>';
    }).join('');
    var partyOpts = d.party.map(function (p) {
      return '<option value="character:' + p.id + '">Personagem: ' + esc(p.name) + '</option>';
    }).join('');
    return '<p style="margin:4px 0"><b>Rodada ' + ini.round + '</b>' +
      (ini.posted ? ' · <span class="feat-badge on">postada pros jogadores</span>' : '') + '</p>' +
      encHtml + list +
      '<div class="row"><button class="small" onclick="GmPanel.encounterStart()">' +
      '⚔ Iniciar encontro (pedir iniciativa)</button>' +
      '<button class="small" onclick="GmPanel.initiative(\'next\')">Próximo turno ▶</button>' +
      '<button class="small ghost" onclick="GmPanel.initiative(\'prev\')">◀ Voltar</button></div>' +
      '<div class="row"><label style="display:inline;font-weight:normal;margin:0">' +
      '<input type="checkbox" id="gmEncNpcs" checked style="width:auto"> incluir NPCs vivos</label>' +
      '<label style="display:inline;font-weight:normal;margin:0">' +
      '<input type="checkbox" id="gmEncAuto" style="width:auto"> rolar por todos automaticamente</label></div>' +
      '<div class="row"><button class="small" onclick="GmPanel.initiativePost()">' +
      '📣 Postar iniciativa pros jogadores</button>' +
      (ini.posted ? '<button class="small ghost" onclick="GmPanel.initiative(\'unpost\')">' +
        'Tirar do ar</button>' : '') +
      '<button class="small ghost" onclick="GmPanel.initiative(\'build\')">' +
      '🎲 Montar rolando tudo</button>' +
      '<button class="small ghost" onclick="GmPanel.initiative(\'sort\')">Ordenar por total</button>' +
      '<button class="small ghost" onclick="GmPanel.initiative(\'clear\')">Limpar</button></div>' +
      '<div class="row"><select id="gmIniKind" style="flex:1">' +
      '<option value="manual">Participante livre</option>' + npcOpts + partyOpts + '</select>' +
      '<input id="gmIniName" placeholder="Nome (livre)" style="flex:1">' +
      '<input id="gmIniBonus" type="number" value="0" style="width:72px" aria-label="Bônus">' +
      '<input id="gmIniTotal" type="number" placeholder="total" style="width:72px" aria-label="Total (opcional)">' +
      '<label style="display:inline;font-weight:normal;margin:0">' +
      '<input type="checkbox" id="gmIniSecret" style="width:auto"> secreto</label>' +
      '<button class="small ghost" onclick="GmPanel.initiativeAdd()">+ Espaço na iniciativa</button></div>' +
      '<p class="muted">Ao avançar o turno, quem já foi muda de posição com o próximo: ' +
      'o próximo sobe pro topo e quem agiu vai pro fim da lista, mantendo a rodada. ' +
      'Arraste as linhas ou use ↑↓ pra reordenar; o total é editável. ' +
      'Postar mostra a ordem pros jogadores (secreto vira “criatura oculta”).</p>';
  }
  function passwordHtml(d) {
    return '<div class="card gm-card">' +
      '<p style="margin:0 0 6px"><b>🔐 Senha do escudo:</b> ' +
      (d.passwordSet ? 'definida — abrir o escudo pede a senha (vale 30 min).'
        : 'ainda sem senha — defina uma pra proteger configurações e notas.') + '</p>' +
      '<div class="row"><input id="gmNewPass" type="password" style="flex:1" ' +
      'placeholder="' + (d.passwordSet ? 'Nova senha do escudo' : 'Senha do escudo (mín. 4)') +
      '" autocomplete="new-password">' +
      '<button class="small" onclick="GmPanel.setPassword()">' +
      (d.passwordSet ? 'Trocar senha' : 'Definir senha') + '</button>' +
      (d.passwordSet ? '<button class="small ghost" onclick="GmPanel.removePassword()">' +
        'Remover senha</button>' : '') + '</div></div>';
  }
  // ---------- Bestiário: monstros prontos pro mapa ----------
  var TYPE_ICON = { 'Aberração': ['👁️', '#7b2d8b'], 'Besta': ['🐺', '#8a5a2b'],
    'Celestial': ['😇', '#d4a017'], 'Constructo': ['🤖', '#5a6b7a'],
    'Dragão': ['🐉', '#c0392b'], 'Elemental': ['🔥', '#e67e22'],
    'Fada': ['🧚', '#27ae60'], 'Ínfero': ['😈', '#922b21'],
    'Gigante': ['🧌', '#6e5100'], 'Humanoide': ['🧑', '#1d7fd1'],
    'Monstruosidade': ['👹', '#6c3483'], 'Limo': ['🟢', '#229954'],
    'Planta': ['🌿', '#1e8449'], 'Morto-vivo': ['💀', '#2c3e50'] };
  var SIZE_PT = { T: 'Minúsculo', S: 'Pequeno', M: 'Médio', L: 'Grande', H: 'Enorme', G: 'Imenso' };
  var bestiaryPromise = null, bestiaryList = null, bestiaryQuery = '', bestiaryOpen = null;
  function loadBestiary() {
    if (bestiaryPromise) return bestiaryPromise;
    var files = ['libdata-monsters.js', 'libdata-monster-stats.js'];
    bestiaryPromise = Promise.all(files.map(function (f) {
      return new Promise(function (res) {
        var sc = document.createElement('script');
        sc.src = f; sc.onload = res; sc.onerror = res;
        document.head.appendChild(sc);
      });
    })).then(function () {
      bestiaryList = (window.LIBDATA || []).filter(function (e) { return e[0] === 'Monstro'; })
        .map(function (e) {
          return { pt: e[1], en: e[2], summary: e[3], tag: e[4], path: e[5] };
        });
      return bestiaryList;
    });
    return bestiaryPromise;
  }
  function monsterStats(en) {
    var all = window.MONSTER_STATS || {};
    return all[en] || all[en.replace(/’/g, "'")] || null;
  }
  function normTxt(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function bestiaryHtml() {
    return '<div class="card gm-card"><div class="row">' +
      '<input id="gmBeastSearch" placeholder="Buscar monstro (português ou inglês)…" style="flex:1" ' +
      'value="' + esc(bestiaryQuery) + '" oninput="GmPanel.bestiarySearch(this.value)"></div>' +
      '<div id="gmBeastResults"><p class="muted">503 monstros com ficha resumida e token pronto. ' +
      'Só você coloca monstro no mapa.</p></div></div>';
  }
  function renderBestiary() {
    var box = document.getElementById('gmBeastResults');
    if (!box || !bestiaryList) return;
    var q = normTxt(bestiaryQuery);
    var hits = bestiaryList.filter(function (m) {
      return !q || normTxt(m.pt).indexOf(q) >= 0 || normTxt(m.en).indexOf(q) >= 0 ||
        normTxt(m.tag).indexOf(q) >= 0;
    }).slice(0, 30);
    if (!hits.length) { box.innerHTML = '<p class="muted">Nenhum monstro com esse nome.</p>'; return; }
    box.innerHTML = hits.map(function (m) {
      var st = monsterStats(m.en);
      var type = (m.tag.split('·')[1] || '').trim();
      var icon = (TYPE_ICON[type] || ['👾'])[0];
      var headRow = '<div class="skill"><span>' + icon + ' <b>' + esc(m.pt) + '</b> ' +
        '<span class="muted">' + esc(m.tag) + (st ? ' · CA ' + st[0] + ' · PV ' + st[1] : '') +
        '</span></span><button class="small ghost" onclick="GmPanel.bestiaryToggle(\'' +
        esc(m.en).replace(/'/g, "\\'") + '\')">' +
        (bestiaryOpen === m.en ? 'Fechar' : 'Ficha') + '</button></div>';
      if (bestiaryOpen !== m.en) return headRow;
      var detail = '<p style="margin:6px 0">' + esc(m.summary) + '</p>';
      if (st) {
        var ab = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
        detail += '<p style="margin:4px 0"><b>CA ' + st[0] + ' · PV ' + st[1] +
          ' · ' + (SIZE_PT[st[2]] || st[2]) + ' · Iniciativa ' +
          (st[3] >= 0 ? '+' : '') + st[3] + ' · Deslocamento ' +
          Math.round(st[10] * 0.3) + ' m</b></p><p style="margin:4px 0">' +
          ab.map(function (a, i) {
            var v = st[4 + i], mod = Math.floor((v - 10) / 2);
            return a + ' ' + v + ' (' + (mod >= 0 ? '+' : '') + mod + ')';
          }).join(' · ') + '</p>';
        if (st[11] && st[11].length) {
          detail += '<p style="margin:4px 0"><b>Ações:</b> ' + st[11].map(function (a) {
            return esc(a[0]) + (a[1] != null ? ' +' + a[1] : '') +
              (a[2] != null ? ' CD ' + a[2] : '') + (a[3] ? ' · ' + esc(a[3]) : '');
          }).join(' · ') + '</p>';
        }
      }
      var en = esc(m.en).replace(/'/g, "\\'");
      detail += '<div class="row"><input id="gmBeastQty" type="number" value="1" min="1" max="20" ' +
        'style="width:64px" aria-label="Quantidade">' +
        '<label style="display:inline;font-weight:normal;margin:0">' +
        '<input type="checkbox" id="gmBeastHidden" style="width:auto"> token oculto</label>' +
        '<button class="small" onclick="GmPanel.monsterToMap(\'' + en + '\')">♟ Colocar no mapa</button>' +
        '<button class="small ghost" onclick="GmPanel.monsterToInitiative(\'' + en + '\')">⚔ Iniciativa</button>' +
        '<button class="small ghost" onclick="GmPanel.monsterToNpc(\'' + en + '\')">Salvar como NPC</button>' +
        '<a class="small" target="_blank" rel="noopener" href="https://5e.tools/' +
        esc(m.path) + '">Ficha completa ↗</a></div>';
      return headRow + '<div class="card" style="margin:0 0 8px">' + detail + '</div>';
    }).join('') + (hits.length === 30
      ? '<p class="muted">Mostrando 30 — refine a busca.</p>' : '');
  }
  function secretRollsHtml(d) {
    var list = (d.secretRolls || []).length ? d.secretRolls.map(function (r) {
      var when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return '<div class="rh-item"><span class="rh-total">' + r.total + '</span>' +
        '<span class="rh-body"><b>' + esc(r.characterName) + '</b> · ' + esc(r.label) +
        '<br><span class="muted">' + esc(r.detail) + ' = ' + r.total + ' · ' + when + '</span></span></div>';
    }).join('') : '<p class="muted">Nenhuma rolagem secreta ainda.</p>';
    return '<div class="row"><input id="gmRollLabel" placeholder="O quê (ex.: Percepção do cultista)" style="flex:2">' +
      '<input id="gmRollBonus" type="number" value="0" style="width:80px" aria-label="Bônus">' +
      '<select id="gmRollMode" style="width:auto"><option value="normal">Normal</option>' +
      '<option value="adv">Vantagem</option><option value="dis">Desvantagem</option></select>' +
      '<button class="small" onclick="GmPanel.secretRoll()">🎲 Rolar d20 secreto</button></div>' +
      '<div class="row"><input id="gmRollExpr" placeholder="Expressão secreta (ex.: 4d6+2)" style="flex:1">' +
      '<button class="small ghost" onclick="GmPanel.secretExpr()">Rolar expressão</button></div>' +
      '<p class="muted">Rolagem secreta não entra no feed nem no histórico dos jogadores — só aparece aqui.</p>' + list;
  }
  function renderGm() {
    var d = data;
    show(head('🛡️ Escudo do mestre — ' + d.campaignName,
      'Só você (dono/admin) vê esta área. Jogador só recebe o que você revelar.') +
      '<h3>Notas secretas</h3>' +
      '<div class="card gm-card"><input id="gmNewNoteTitle" placeholder="Novo tópico (ex.: A verdade do prefeito)">' +
      '<textarea id="gmNewNoteText" rows="3" placeholder="Escreva o segredo..."></textarea>' +
      '<p><button class="small" onclick="GmPanel.newNote()">Adicionar nota secreta</button></p></div>' +
      d.notes.map(noteCard).join('') +
      '<h3>NPCs e monstros secretos</h3>' +
      '<div class="card gm-card"><div class="row"><input id="gmNewNpcName" placeholder="Nome do NPC/monstro" style="flex:1">' +
      '<button class="small" onclick="GmPanel.newNpc()">Adicionar NPC secreto</button></div>' +
      '<p class="muted">Depois ajuste PV, CA, ataque e notas no cartão dele. Rolagem dele é secreta.</p></div>' +
      d.npcs.map(npcCard).join('') +
      '<h3>Grupo ligado — fichas e atalhos do mestre</h3>' +
      '<p class="muted">👁 Ver ficha abre a ficha do jogador em só leitura, pra acompanhar PV e estado. Quem edita é o dono.</p>' + partyHtml(d) +
      '<h3>Iniciativa e encontro</h3>' + initiativeHtml(d) +
      '<h3>Bestiário — monstros pro mapa</h3>' + bestiaryHtml() +
      '<h3>Rolagens secretas</h3>' + secretRollsHtml(d) +
      '<h3>Configurações do escudo</h3>' + passwordHtml(d));
    if (bestiaryList) renderBestiary();
    else loadBestiary().then(renderBestiary);
  }

  // ---------- Ações ----------
  function cardOf(btn, attr) {
    var el = btn.closest('[' + attr + ']');
    return { el: el, id: el ? el.getAttribute(attr) : null,
      val: function (cls) { var i = el && el.querySelector('.' + cls); return i ? i.value : ''; } };
  }
  window.GmPanel = {
    close: close,
    masterLogin: masterLogin,
    onCampaignChange: function (id) { if (campId && campId !== id) close(); },
    newNote: function () {
      apiGm('/api/gm/notes', { campaignId: campId,
        note: { title: document.getElementById('gmNewNoteTitle').value,
                text: document.getElementById('gmNewNoteText').value } })
        .then(reload).catch(fail);
    },
    saveNote: function (btn) {
      var c = cardOf(btn, 'data-note');
      apiGm('/api/gm/notes', { campaignId: campId,
        note: { id: c.id, title: c.val('gm-note-title'), text: c.val('gm-note-text') } })
        .then(reload).catch(fail);
    },
    noteAction: function (btn, action) {
      var c = cardOf(btn, 'data-note');
      if (action === 'delete' && !confirm('Apagar esta nota secreta?')) return;
      // Salva o texto atual antes de revelar, pra não publicar versão velha.
      var save = action === 'reveal'
        ? apiGm('/api/gm/notes', { campaignId: campId,
            note: { id: c.id, title: c.val('gm-note-title'), text: c.val('gm-note-text') } })
        : Promise.resolve();
      save.then(function () {
        return apiGm('/api/gm/notes', { campaignId: campId, action: action, id: c.id });
      }).then(reload).catch(fail);
    },
    newNpc: function () {
      var name = document.getElementById('gmNewNpcName').value.trim();
      apiGm('/api/gm/npcs', { campaignId: campId, npc: { name: name || 'NPC sem nome' } })
        .then(reload).catch(fail);
    },
    saveNpc: function (btn) {
      var c = cardOf(btn, 'data-npc');
      apiGm('/api/gm/npcs', { campaignId: campId, npc: {
        id: c.id, name: c.val('gm-npc-name'),
        hpCurrent: +c.val('gm-npc-hp'), hpMax: +c.val('gm-npc-hpmax'),
        armorClass: +c.val('gm-npc-ac'), initiativeBonus: +c.val('gm-npc-init'),
        attackName: c.val('gm-npc-atkname'), attackBonus: +c.val('gm-npc-atk'),
        damageExpr: c.val('gm-npc-dmg'), notes: c.val('gm-npc-notes'),
        publicNotes: c.val('gm-npc-public') } }).then(reload).catch(fail);
    },
    npcAction: function (btn, action) {
      var c = cardOf(btn, 'data-npc');
      if (action === 'delete' && !confirm('Apagar este NPC secreto?')) return;
      var save = action === 'reveal' ? Promise.resolve(GmPanel.saveNpcSilent(c)) : Promise.resolve();
      save.then(function () {
        return apiGm('/api/gm/npcs', { campaignId: campId, action: action, id: c.id });
      }).then(reload).catch(fail);
    },
    saveNpcSilent: function (c) {
      return apiGm('/api/gm/npcs', { campaignId: campId, npc: {
        id: c.id, name: c.val('gm-npc-name'),
        hpCurrent: +c.val('gm-npc-hp'), hpMax: +c.val('gm-npc-hpmax'),
        armorClass: +c.val('gm-npc-ac'), initiativeBonus: +c.val('gm-npc-init'),
        attackName: c.val('gm-npc-atkname'), attackBonus: +c.val('gm-npc-atk'),
        damageExpr: c.val('gm-npc-dmg'), notes: c.val('gm-npc-notes'),
        publicNotes: c.val('gm-npc-public') } });
    },
    npcHp: function (btn, sign) {
      var c = cardOf(btn, 'data-npc');
      var amt = Math.abs(parseInt(c.val('gm-npc-amt'), 10) || 0);
      apiGm('/api/gm/npcs', { campaignId: campId, action: 'hp', id: c.id, amount: sign * amt })
        .then(reload).catch(fail);
    },
    npcRoll: function (btn, kind) {
      var c = cardOf(btn, 'data-npc');
      var name = c.val('gm-npc-name') || 'NPC';
      var payload = { campaignId: campId, characterName: name };
      if (kind === 'attack') {
        payload.label = 'Ataque: ' + (c.val('gm-npc-atkname') || 'ataque');
        payload.bonus = parseInt(c.val('gm-npc-atk'), 10) || 0;
      } else if (kind === 'damage') {
        payload.label = 'Dano: ' + (c.val('gm-npc-atkname') || 'ataque');
        payload.expr = c.val('gm-npc-dmg') || '1d6';
      } else {
        payload.label = 'Iniciativa';
        payload.bonus = parseInt(c.val('gm-npc-init'), 10) || 0;
      }
      apiGm('/api/gm/roll', payload).then(function (r) {
        alert('🤫 Secreto — ' + name + ' · ' + r.roll.label + ': ' + r.roll.total +
          ' (' + r.roll.detail + ')');
        return reload();
      }).catch(fail);
    },
    partyIds: function () {
      return Array.prototype.map.call(
        document.querySelectorAll('.gm-party-check:checked'),
        function (i) { return +i.value; });
    },
    partyHp: function (action) {
      var amt = Math.abs(parseInt(document.getElementById('gmPartyAmt').value, 10) || 0);
      apiGm('/api/gm/party', { campaignId: campId, action: action, amount: amt,
        characterIds: GmPanel.partyIds() }).then(function (r) {
        var lines = r.results.map(function (x) {
          return x.name + ': PV ' + x.before + ' → ' + x.hpCurrent + '/' + x.hpMax +
            (x.concentrationCheck ? ' · concentrando em ' + x.concentration +
              ' — teste CD ' + x.concentrationDc : '');
        });
        alert((action === 'damage' ? 'Dano' : 'Cura') + ' em grupo (' + amt + '):\n' + lines.join('\n'));
        return refresh().then(reload);
      }).catch(fail);
    },
    partyCond: function (mode) {
      var condition = document.getElementById('gmPartyCond').value;
      apiGm('/api/gm/party', { campaignId: campId, action: 'condition',
        condition: condition, mode: mode, characterIds: GmPanel.partyIds() })
        .then(function () { return refresh().then(reload); }).catch(fail);
    },
    reloadPanel: function () { reload().catch(fail); },
    unlock: function () {
      var pw = document.getElementById('gmUnlockPass').value;
      api('/api/gm/unlock', { campaignId: campId, password: pw }).then(function (r) {
        setGmToken(r.token);
        return loadGm(true);
      }).catch(fail);
    },
    setPassword: function () {
      var pw = document.getElementById('gmNewPass').value;
      apiGm('/api/gm/password', { campaignId: campId, action: 'set', password: pw })
        .then(function (r) {
          if (r.token) setGmToken(r.token);
          alert('🔐 Senha do escudo definida. Ao abrir, vai pedir a senha (vale 30 min).');
          return reload();
        }).catch(fail);
    },
    removePassword: function () {
      if (!confirm('Remover a senha do escudo? Ele abre sem pedir senha.')) return;
      apiGm('/api/gm/password', { campaignId: campId, action: 'remove' })
        .then(function () { setGmToken(''); return reload(); }).catch(fail);
    },
    initiative: function (action, id) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: action, id: id })
        .then(reload).catch(fail);
    },
    initiativeMove: function (id, dir) {
      // ↑↓ na lista girada: mover na ordem real dos turnos.
      var ini = data.initiative;
      var order = ini.entries.slice(ini.turnIndex).concat(ini.entries.slice(0, ini.turnIndex));
      var i = order.findIndex(function (e) { return e.id === id; });
      var j = dir === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= order.length) return;
      var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      // Volta pra ordem real: quem está agindo continua no mesmo lugar.
      var real = order.slice(order.length - ini.turnIndex).concat(order.slice(0, order.length - ini.turnIndex));
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'reorder',
        ids: real.map(function (e) { return e.id; }) }).then(reload).catch(fail);
    },
    iniDragStart: function (ev) {
      ev.dataTransfer.setData('text/plain',
        ev.currentTarget.getAttribute('data-ini'));
    },
    iniDrop: function (ev) {
      ev.preventDefault();
      var fromId = ev.dataTransfer.getData('text/plain');
      var toId = ev.currentTarget.getAttribute('data-ini');
      if (!fromId || fromId === toId) return;
      var ini = data.initiative;
      var order = ini.entries.slice(ini.turnIndex).concat(ini.entries.slice(0, ini.turnIndex));
      var from = order.findIndex(function (e) { return e.id === fromId; });
      var to = order.findIndex(function (e) { return e.id === toId; });
      if (from < 0 || to < 0) return;
      var moved = order.splice(from, 1)[0];
      order.splice(to, 0, moved);
      var real = order.slice(order.length - ini.turnIndex).concat(order.slice(0, order.length - ini.turnIndex));
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'reorder',
        ids: real.map(function (e) { return e.id; }) }).then(reload).catch(fail);
    },
    initiativeUpdate: function (id, total) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'update', id: id,
        total: parseInt(total, 10) }).then(reload).catch(fail);
    },
    initiativePost: function () {
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'post' })
        .then(function () {
          alert('📣 Iniciativa postada pros jogadores (feed e “Revelado pelo mestre”).');
          if (window.RollHistory) RollHistory.refresh();
          return reload();
        }).catch(fail);
    },
    initiativeAdd: function () {
      var kindVal = document.getElementById('gmIniKind').value;
      var parts = kindVal.split(':');
      var total = document.getElementById('gmIniTotal').value;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'add',
        kind: parts[0], refId: parts[1] || null,
        name: document.getElementById('gmIniName').value,
        bonus: parseInt(document.getElementById('gmIniBonus').value, 10) || 0,
        total: total === '' ? null : parseInt(total, 10),
        secret: document.getElementById('gmIniSecret').checked })
        .then(reload).catch(fail);
    },
    encounterStart: function () {
      if (!confirm('Iniciar encontro? Cada personagem ligado recebe o pedido de iniciativa.')) return;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'startEncounter',
        includeNpcs: document.getElementById('gmEncNpcs').checked,
        auto: document.getElementById('gmEncAuto').checked })
        .then(function () {
          if (window.RollHistory) RollHistory.refresh();
          return reload();
        }).catch(fail);
    },
    encounter: function (action) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: action })
        .then(function () {
          if (window.RollHistory) RollHistory.refresh();
          return reload();
        }).catch(fail);
    },
    bestiarySearch: function (q) {
      bestiaryQuery = q;
      loadBestiary().then(renderBestiary);
    },
    bestiaryToggle: function (en) {
      bestiaryOpen = bestiaryOpen === en ? null : en;
      renderBestiary();
    },
    monsterData: function (en) {
      var m = (bestiaryList || []).find(function (x) { return x.en === en; });
      var st = monsterStats(en);
      if (!m || !st) return null;
      var type = (m.tag.split('·')[1] || '').trim();
      var iconColor = TYPE_ICON[type] || ['👾', '#7b2d8b'];
      return { m: m, st: st, icon: iconColor[0], color: iconColor[1],
        size: st[2] === 'L' ? 2 : (st[2] === 'H' || st[2] === 'G') ? 3 : 1 };
    },
    npcToMap: function (btn) {
      var c = cardOf(btn, 'data-npc');
      apiGm('/api/gm/monster-token', { campaignId: campId, qty: 1, token: {
        name: c.val('gm-npc-name') || 'NPC', size: 1, color: '#7b2cbf', icon: '🎭',
        npcId: c.id, hp: +c.val('gm-npc-hp'), hpMax: +c.val('gm-npc-hpmax'),
        hidden: true } })
        .then(function (r) {
          alert('♟ Token oculto no mapa (canal ' + r.channelName + '). Toque nele no mapa pra abrir a ficha; revele o NPC ou o token pros jogadores verem.');
        }).catch(fail);
    },
    monsterToMap: function (en) {
      var d = GmPanel.monsterData(en);
      if (!d) return;
      var qty = parseInt(document.getElementById('gmBeastQty').value, 10) || 1;
      apiGm('/api/gm/monster-token', { campaignId: campId, qty: qty, token: {
        name: d.m.pt, size: d.size, color: d.color, icon: d.icon, monsterEn: d.m.en,
        hp: d.st[1], hpMax: d.st[1],
        hidden: document.getElementById('gmBeastHidden').checked } })
        .then(function (r) {
          alert('♟ ' + qty + '× ' + d.m.pt + ' no mapa (canal ' + r.channelName + ').');
        }).catch(fail);
    },
    monsterToInitiative: function (en) {
      var d = GmPanel.monsterData(en);
      if (!d) return;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'add', kind: 'manual',
        name: d.m.pt, bonus: d.st[3], secret: true }).then(reload).catch(fail);
    },
    monsterToNpc: function (en) {
      var d = GmPanel.monsterData(en);
      if (!d) return;
      var atk = (d.st[11] || []).find(function (a) { return a[1] != null; }) || [];
      apiGm('/api/gm/npcs', { campaignId: campId, npc: {
        name: d.m.pt, hpCurrent: d.st[1], hpMax: d.st[1], armorClass: d.st[0],
        initiativeBonus: d.st[3], attackName: atk[0] || '', attackBonus: atk[1] || 0,
        damageExpr: atk[3] || '1d6',
        notes: d.m.summary + ' (' + d.m.tag + ')',
        publicNotes: '' } }).then(reload).catch(fail);
    },
    secretRoll: function () {
      apiGm('/api/gm/roll', { campaignId: campId,
        label: document.getElementById('gmRollLabel').value || 'Rolagem secreta',
        bonus: parseInt(document.getElementById('gmRollBonus').value, 10) || 0,
        mode: document.getElementById('gmRollMode').value })
        .then(function (r) {
          alert('🤫 Secreto — ' + r.roll.label + ': ' + r.roll.total + ' (' + r.roll.detail + ')');
          return reload();
        }).catch(fail);
    },
    secretExpr: function () {
      var expr = document.getElementById('gmRollExpr').value.trim();
      if (!expr) return;
      apiGm('/api/gm/roll', { campaignId: campId,
        label: document.getElementById('gmRollLabel').value || 'Rolagem secreta', expr: expr })
        .then(function (r) {
          alert('🤫 Secreto — ' + r.roll.label + ': ' + r.roll.total + ' (' + r.roll.detail + ')');
          return reload();
        }).catch(fail);
    }
  };
  // ---------- Pedido de iniciativa pro jogador ----------
  // A cada 5s (logado), confere se o mestre iniciou um encontro e este
  // jogador tem personagem chamado: aviso fixo com botão de rolar.
  var encounterTimer = null;
  function renderEncounterBanner(requests) {
    var el = document.getElementById('encounterBanner');
    if (!el) return;
    if (!requests.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.innerHTML = '⚔ <b>O mestre iniciou um encontro!</b><br>' + requests.map(function (r) {
      return esc(r.characterName) + ' (' + esc(r.campaignName) + ') ' +
        '<button class="small" onclick="GmPanel.answerEncounter(' + r.campaignId + ',' +
        r.characterId + ')">🎲 Rolar iniciativa ' +
        (r.bonus >= 0 ? '+' : '') + r.bonus + '</button>';
    }).join('<br>');
    el.classList.remove('hidden');
  }
  function pollEncounter() {
    var logged = false;
    try { logged = !!me; } catch (e) {}
    if (!logged || document.hidden) return;
    api('/api/gm/encounter').then(function (d) {
      renderEncounterBanner(d.requests || []);
    }).catch(function () {});
  }
  window.GmPanel.answerEncounter = function (campaignId, characterId) {
    api('/api/gm/encounter/roll', { campaignId: campaignId, characterId: characterId })
      .then(function (r) {
        alert('🎲 Iniciativa de ' + r.request.characterName + ': ' + r.request.total +
          ' (d20 [' + r.request.die + ']' +
          (r.request.bonus ? (r.request.bonus > 0 ? '+' : '') + r.request.bonus : '') + ')');
        if (window.RollHistory) RollHistory.refresh();
        pollEncounter();
      }).catch(fail);
  };
  encounterTimer = setInterval(pollEncounter, 5000);
  setTimeout(pollEncounter, 1500);

})();
