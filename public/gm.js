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
  var encDraft = null;    // montador de encontro (rascunho local)
  var encQuery = '';      // busca de monstro dentro do montador
  var revealedTimer = null;
  var loadGen = 0; // troca de campanha invalida load em voo

  function panel() { return document.getElementById('gmPanel'); }
  function stopRevealedPoll() {
    if (revealedTimer) { clearInterval(revealedTimer); revealedTimer = null; }
  }
  function close() {
    loadGen++;
    stopRevealedPoll(); campId = null; mode = null; data = null;
    var p = panel(); if (p) { p.innerHTML = ''; p.classList.add('hidden'); }
  }
  function show(html, scroll) {
    var p = panel();
    p.innerHTML = html;
    p.classList.remove('hidden');
    // Só rola na abertura; reload de ação/poll não joga pro topo.
    if (scroll) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // Edições não salvas dos cartões sobrevivem ao reload: captura os
  // campos mexidos (valor != o que foi renderizado) e restaura.
  function fieldKey(el, idx) {
    if (el.id) return '#' + el.id;
    var card = el.closest('[data-npc],[data-note],[data-sheet]');
    var cardId = card ? (card.getAttribute('data-npc') ||
      card.getAttribute('data-note') || card.getAttribute('data-sheet')) : '';
    return cardId + '|' + el.className + '|' + (cardId ? '' : idx) +
      '|' + (el.type === 'checkbox' ? el.value : '');
  }
  function captureDrafts() {
    var p = panel(), drafts = {};
    if (!p) return drafts;
    p.querySelectorAll('input,textarea,select').forEach(function (el, idx) {
      if (el.type === 'file' || el.dataset.gmInit == null) return;
      var val = el.type === 'checkbox' ? String(el.checked) : el.value;
      if (val !== el.dataset.gmInit) drafts[fieldKey(el, idx)] = val;
    });
    var ae = document.activeElement;
    if (ae && p.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) {
      var all = p.querySelectorAll('input,textarea,select');
      drafts.__focus = fieldKey(ae, Array.prototype.indexOf.call(all, ae));
      try { drafts.__sel = ae.selectionStart; } catch (e) {}
    }
    return drafts;
  }
  function restoreDrafts(drafts) {
    var p = panel();
    if (!p) return;
    p.querySelectorAll('input,textarea,select').forEach(function (el, idx) {
      if (el.type === 'file') return;
      el.dataset.gmInit = el.type === 'checkbox'
        ? String(el.checked) : el.value;
      var key = fieldKey(el, idx);
      if (drafts && drafts[key] != null) {
        if (el.type === 'checkbox') el.checked = drafts[key] === 'true';
        else el.value = drafts[key];
      }
    });
    if (drafts && drafts.__focus) {
      var target = null;
      p.querySelectorAll('input,textarea,select').forEach(function (el, idx) {
        if (fieldKey(el, idx) === drafts.__focus) target = el;
      });
      if (target) {
        target.focus();
        try { target.setSelectionRange(drafts.__sel, drafts.__sel); }
        catch (e) {}
      }
    }
  }
  function head(title, sub) {
    return '<div class="row"><h2 style="flex:1;margin:0">' + esc(title) + '</h2>' +
      '<button class="small ghost" onclick="GmPanel.close()">Fechar</button></div>' +
      (sub ? '<p class="muted">' + esc(sub) + '</p>' : '');
  }
  function fail(e) { alert(e.message); }
  function gmToken(forCampId) {
    try { return sessionStorage.getItem('gmToken:' + (forCampId || campId)) || ''; } catch (e) { return ''; }
  }
  function setGmToken(t) {
    try {
      if (t) sessionStorage.setItem('gmToken:' + campId, t);
      else sessionStorage.removeItem('gmToken:' + campId);
    } catch (e) {}
  }
  // Toda chamada do escudo leva o token de desbloqueio; se a sessão de
  // 1 hora sem mexer no site venceu, o servidor responde 423 e
  // voltamos pra tela de senha. Usando o site, o escudo fica aberto.
  function apiGm(path, body, forCampId) {
    var p;
    if (body) {
      body = Object.assign({}, body, { gmToken: gmToken(forCampId || body.campaignId) });
      p = api(path, body);
    } else {
      p = api(path + (path.indexOf('?') >= 0 ? '&' : '?') +
        'gmToken=' + encodeURIComponent(gmToken(forCampId)));
    }
    return p.catch(function (e) {
      if (e.status === 423 && mode === 'gm') { setGmToken(''); renderLocked(e.data || {}); }
      throw e;
    });
  }
  function renderLocked(info) {
    show(head('🛡️ Escudo do mestre' + (info.campaignName ? ' — ' + info.campaignName : ''),
      'Este escudo é protegido por senha. Desbloqueie para abrir: ele fica aberto enquanto você estiver usando o site e só tranca após 1 hora sem mexer em nada.') +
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
        (n.imageId ? '<p style="margin:6px 0"><img src="/api/image/' + esc(n.imageId) +
          '" alt="Imagem de ' + esc(n.name) + '" style="max-width:260px;width:100%;border:3px solid var(--ink);border-radius:8px"></p>' : '') +
        (n.description ? '<p style="white-space:pre-wrap;margin:0">' + esc(n.description) + '</p>' : '') + '</div>';
    }).join('');
    var ini = '';
    if (d.initiative && d.initiative.entries.length) {
      var myIds = [];
      try {
        myIds = (typeof characters !== 'undefined' ? characters : [])
          .map(function (c) { return String(c.id); });
      } catch (e) {}
      var cur = d.turn && d.turn.current;
      var mine = cur && cur.charId != null &&
        myIds.indexOf(String(cur.charId)) >= 0;
      ini = '<div class="card gm-revealed-card" role="status"><h3>' +
        (mine ? '⭐ SUA VEZ, ' + esc(cur.name) + '!'
          : '⚔ Vez de ' + esc(cur ? cur.name : '?')) +
        ' — rodada ' + d.initiative.round + '</h3>' +
        (d.turn && d.turn.next
          ? '<p class="muted" style="margin:0 0 6px">Próximo: ' +
            esc(d.turn.next.name) + '</p>' : '') +
        d.initiative.entries.map(function (e) {
          return '<div class="skill' + (e.current ? ' gm-turn' : '') + '"><span>' +
            (e.current ? '▶ ' : '') + '<b>' + (e.total == null ? '?' : e.total) +
            '</b> · ' + esc(e.name) +
            (e.groupName ? ' <span class="muted">(grupo ' + esc(e.groupName) + ')</span>' : '') +
            (e.legendaryMax ? ' <span class="muted">lendárias ' +
              (e.legendaryMax - (e.legendaryUsed || 0)) + '/' + e.legendaryMax + '</span>' : '') +
            (e.lair ? ' <span class="muted">· covil</span>' : '') +
            '</span></div>';
        }).join('') + '</div>';
      if (mine && renderRevealed._lastTurn !== d.initiative.round + ':' + cur.name) {
        renderRevealed._lastTurn = d.initiative.round + ':' + cur.name;
        if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) {} }
      }
    }
    show(head('Revelado pelo mestre — ' + d.campaignName,
      'Só aparece aqui o que o mestre publicou para o grupo.') +
      (ini + notes + npcs || '<p class="muted">Nada revelado ainda.</p>'));
  }
  function loadRevealed(scroll) {
    var gen = loadGen, id = campId;
    return api('/api/gm/revealed?campaignId=' + id).then(function (d) {
      if (mode !== 'revealed' || gen !== loadGen || campId !== id) return;
      var keepScroll = window.scrollY;
      renderRevealed(d);
      if (scroll) panel().scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo(0, keepScroll);
    });
  }
  window.openRevealed = function (id) {
    loadGen++;
    campId = id; mode = 'revealed'; data = null;
    loadRevealed(true).catch(fail);
    stopRevealedPoll();
    revealedTimer = setInterval(function () {
      if (!document.hidden && mode === 'revealed') loadRevealed(false).catch(function () {});
    }, 5000);
  };

  // ---------- Área do mestre ----------
  window.openGm = function (id) {
    loadGen++;
    campId = id; mode = 'gm'; stopRevealedPoll();
    loadGm(true).catch(function (e) { if (e.status !== 423) fail(e); });
  };
  // Login do mestre dentro da campanha: mesma senha do escudo.
  // Senha certa (ou escudo ainda sem senha) libera anotações, preparos
  // e o Escudo do mestre. Erro volta pra tela mostrar sem abrir nada.
  function masterLogin(id, password) {
    loadGen++;
    campId = id; mode = 'gm'; stopRevealedPoll();
    return api('/api/gm/unlock', { campaignId: id, password: password || '' })
      .then(function (r) {
        setGmToken(r.token);
        return loadGm(true);
      });
  }
  function loadGm(scroll) {
    var gen = loadGen, id = campId;
    var keepScroll = window.scrollY;
    return apiGm('/api/gm?campaignId=' + id).then(function (d) {
      if (mode !== 'gm' || gen !== loadGen || campId !== id) return;
      var drafts = captureDrafts();
      data = d;
      renderGm();
      restoreDrafts(drafts);
      if (scroll) panel().scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo(0, keepScroll);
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
      (n.imageId ? '<p style="margin:8px 0"><img src="/api/image/' + esc(n.imageId) +
        '" alt="Imagem de ' + esc(n.name) + '" style="width:96px;height:96px;object-fit:cover;' +
        'border-radius:50%;border:3px solid var(--ink)"></p>' : '') +
      '<div class="row"><label class="btnlike small" style="cursor:pointer;margin:0">🖼 ' +
        (n.imageId ? 'Trocar imagem do NPC' : 'Enviar imagem do NPC') +
        '<input type="file" accept="image/*" class="hidden" onchange="GmPanel.npcImage(this)"></label>' +
        (n.imageId ? '<button class="small ghost" onclick="GmPanel.npcImageRemove(this)">Remover imagem</button>' +
          (window.presentButtonHtml ? presentButtonHtml({ campaignId: campId, npcId: n.id,
            title: n.name, caption: n.publicNotes || '', label: '📣 Apresentar NPC pra mesa' }) : '') : '') +
        '</div>' +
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

  function npcSheetCard(c) {
    var img = window.portraitImg ? portraitImg(c, 'portrait-img portrait-list') : '';
    return '<div class="card gm-card"><div class="row" style="align-items:flex-start">' + img +
      '<div style="flex:1"><b>' + esc(c.name) + '</b> <span class="feat-badge">ficha completa</span>' +
      '<p class="muted" style="margin:4px 0">' + esc(c.className || '') +
      (c.subclass ? ' · ' + esc(c.subclass) : '') + ' nível ' + c.level + ' · ' +
      esc(c.species || '') + ' · CA ' + c.armorClass + ' · PV ' + c.hpCurrent + '/' + c.hpMax + '</p>' +
      '<div class="row"><button class="small" onclick="GmPanel.openNpcSheet(' + c.id + ')">Abrir / editar ficha</button>' +
      '<button class="small ghost" onclick="GmPanel.npcSheetToMap(' + c.id + ')">♟ Token no mapa</button>' +
      '<button class="small ghost" onclick="GmPanel.npcSheetToInitiative(' + c.id + ')">⚔ Iniciativa</button>' +
      ((c.portraitId || c.portrait) && window.presentButtonHtml
        ? presentButtonHtml({ campaignId: campId, npcSheetId: c.id, title: c.name,
            label: '📣 Apresentar NPC pra mesa' }) : '') +
      '<button class="small ghost" onclick="GmPanel.deleteNpcSheet(' + c.id + ')">Apagar</button></div>' +
      '</div></div></div>';
  }
  function npcFolderHtml(d) {
    var sheets = d.npcSheets || [];
    return '<div class="card gm-card"><p style="margin:0 0 8px"><b>Montar ficha de NPC</b> — ' +
      'escolha o formato. As fichas ficam nesta campanha, só você vê/edita, ' +
      'sem limite de quantidade e sem contar no limite de 5 personagens da sua conta.</p>' +
      '<div class="row"><button class="small" onclick="GmPanel.newNpcSheetGuided()">🧭 Ficha completa — criação guiada</button>' +
      '<button class="small" onclick="GmPanel.newNpcSheetBlank()">✏️ Ficha completa — do zero</button></div>' +
      '<div class="row" style="margin-top:8px"><input id="gmNewNpcName" placeholder="Nome do NPC (ficha simplificada)" style="flex:1">' +
      '<button class="small ghost" onclick="GmPanel.newNpc()">🗒️ Ficha simplificada pra NPC</button></div>' +
      '<p class="muted">Completa = mesma ficha de jogador (atributos, perícias, magias, talentos, retrato, descanso e subida de nível). ' +
      'Simplificada = cartão rápido com PV, CA, ataque e notas secretas/públicas.</p></div>' +
      (sheets.length ? '<h4 style="color:var(--yellow-soft)">Fichas completas (' + sheets.length + ')</h4>' +
        sheets.map(npcSheetCard).join('') : '<p class="muted">Nenhuma ficha completa de NPC ainda.</p>') +
      '<h4 style="color:var(--yellow-soft)">Fichas simplificadas (' + d.npcs.length + ')</h4>' +
      (d.npcs.length ? d.npcs.map(npcCard).join('')
        : '<p class="muted">Nenhuma ficha simplificada ainda.</p>');
  }
  function partyHtml(d) {
    if (!d.party.length) return '<p class="muted">Nenhum personagem ligado a esta campanha ainda.</p>';
    return d.party.map(function (p) {
      return '<div class="skill"><span><label style="display:inline;font-weight:normal;margin:0">' +
        '<input type="checkbox" class="gm-party-check" value="' + p.id + '" checked style="width:auto"> ' +
        (window.portraitImg ? portraitImg(p, 'portrait-img portrait-chip') + ' ' : '') +
        '<b>' + esc(p.name) + '</b></label> <span class="muted">' + esc(p.className || '') + ' nível ' + p.level +
        ' · ' + (window.nickHtml ? nickHtml(p.ownerName, p.ownerNickStyle) : esc(p.ownerName)) + '</span><br><span class="muted">PV ' + p.hpCurrent + '/' + p.hpMax +
        (p.hpTemp ? ' (+' + p.hpTemp + ' temp)' : '') + ' · CA ' + p.armorClass +
        (p.conditions.length ? ' · ' + esc(p.conditions.join(', ')) : '') +
        (p.concentration ? ' · concentrando: ' + esc(p.concentration) : '') + '</span></span>' +
        '<span class="row" style="margin:0">' +
        (p.portraitId && window.presentButtonHtml ? presentButtonHtml({
          campaignId: campId, characterId: p.id, title: p.name, label: '📣 Apresentar' }) : '') +
        '<button class="small" onclick="viewCampSheet(' + campId + ',' + p.id + ')">👁 Ver ficha</button></span></div>';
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
  // Resistência em massa a partir do escudo: tokens do canal ativo ou
  // modelo de área; a rolagem/aplicação é op do mapa (servidor rola).
  var massResult = null;
  function massSaveHtml(d) {
    var mc = d.mapChannel || { tokens: [], templates: [], name: '' };
    var attrs = [['str', 'FOR'], ['dex', 'DES'], ['con', 'CON'],
      ['int', 'INT'], ['wis', 'SAB'], ['cha', 'CAR']];
    var tokenChecks = mc.tokens.length ? mc.tokens.map(function (t) {
      return '<label style="display:inline-block;font-weight:normal;margin:0 8px 4px 0">' +
        '<input type="checkbox" class="gm-mass-token" value="' + esc(t.id) +
        '" style="width:auto"> ' + esc(t.name) +
        (t.hp != null ? ' <span class="muted">PV ' + t.hp +
          (t.hpMax != null ? '/' + t.hpMax : '') + '</span>' : '') +
        (t.hidden ? ' 🙈' : '') + '</label>';
    }).join('') : '<span class="muted">Sem tokens no canal ativo do mapa.</span>';
    var tplOpts = '<option value="">— tokens marcados acima —</option>' +
      (mc.templates || []).map(function (t) {
        return '<option value="' + esc(t.id) + '">' + esc(t.label || t.kind) +
          ' (' + esc(t.kind) + ' ' + t.size + ' quad.)</option>';
      }).join('');
    var result = '';
    if (massResult) {
      result = '<div role="status" style="margin-top:8px"><b>' +
        esc(massResult.label) + '</b> · CD ' + massResult.dc + ' ' +
        esc(String(massResult.attr).toUpperCase()) + ' · dano rolado <b>' +
        massResult.damageRolled + '</b> (' + esc(massResult.damageDetail) + ')<br>' +
        massResult.rows.map(function (r) {
          return (r.success ? '✅' : '❌') + ' <b>' + esc(r.name) + '</b> d20 [' +
            r.die + ']' + (r.bonus >= 0 ? '+' : '') + r.bonus + ' = ' + r.total +
            ' · dano <b>' + r.damage + '</b>' +
            (r.mitigation ? ' (' + esc(r.mitigation) + ')' : '') +
            (r.hp != null ? ' · PV ' + r.hp : '');
        }).join('<br>') + '</div>';
    }
    return '<div class="card gm-card"><b>💥 Resistência em massa / área</b>' +
      '<p class="muted" style="margin:4px 0">Canal ativo: ' + esc(mc.name || '—') +
      '. Marque os tokens ou escolha um modelo de área do mapa; o servidor rola ' +
      'cada um contra a CD e aplica metade/inteiro (resistências do token contam).</p>' +
      '<div>' + tokenChecks + '</div>' +
      '<div class="row" style="flex-wrap:wrap">' +
      '<input id="gmMassLabel" placeholder="Nome (ex.: Bola de Fogo)" style="flex:1;min-width:130px">' +
      '<label style="margin:0">CD <input id="gmMassDc" type="number" value="15" min="1" max="40" style="width:64px"></label>' +
      '<label style="margin:0">Atributo <select id="gmMassAttr">' +
      attrs.map(function (a) {
        return '<option value="' + a[0] + '"' + (a[0] === 'dex' ? ' selected' : '') +
          '>' + a[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label style="margin:0">Dano <input id="gmMassDamage" value="8d6" style="width:76px"></label>' +
      '<label style="margin:0">Tipo <input id="gmMassType" value="fogo" style="width:90px"></label>' +
      '<label style="margin:0">No sucesso <select id="gmMassOnSuccess">' +
      '<option value="half">metade</option><option value="none">nada</option></select></label>' +
      '<label style="margin:0;flex:1;min-width:160px">Área <select id="gmMassTemplate" style="width:100%">' +
      tplOpts + '</select></label></div>' +
      '<div class="row"><button class="small" onclick="GmPanel.massSave()">' +
      '🎲 Rolar resistência de todos</button></div>' + result + '</div>';
  }
  // Resumo do combate a partir dos eventos registrados (massa, grupo,
  // NPC, PV no mapa, eventos manuais).
  function combatSummaryHtml(d) {
    var c = d.combat || { rows: [], events: 0 };
    if (!c.events) {
      return '<div class="card gm-card"><b>📊 Resumo do combate</b>' +
        '<p class="muted" style="margin:4px 0">Nada registrado ainda — dano em massa, ' +
        'dano/cura em grupo, PV de NPC e PV ajustado no mapa entram aqui sozinhos.</p></div>';
    }
    var rows = c.rows.map(function (r) {
      return '<div class="skill"><span><b>' + esc(r.name) + '</b></span><span>' +
        'causou <b>' + r.dealt + '</b> · levou <b>' + r.taken + '</b>' +
        (r.healed ? ' · curou/recebeu <b>' + r.healed + '</b>' : '') +
        (r.downs ? ' · 💀 caiu ' + r.downs + '×' : '') + '</span></div>';
    }).join('');
    var log = (c.log || []).slice(0, 12).map(function (ev) {
      return '<div class="skill"><span>' +
        (ev.kind === 'down' ? '💀' : ev.kind === 'heal' ? '💚' : '💥') + ' ' +
        esc(ev.source ? ev.source + ' → ' : '') + esc(ev.target || '') +
        (ev.amount ? ' <b>' + ev.amount + '</b>' : '') +
        ' <span class="muted">' + esc(ev.label || '') +
        (ev.round ? ' · rodada ' + ev.round : '') + '</span></span></div>';
    }).join('');
    return '<div class="card gm-card"><b>📊 Resumo do combate</b> ' +
      '<span class="muted">rodada ' + c.round + ' · dano total ' + c.totalDamage +
      ' · cura ' + c.totalHealing + ' · quedas ' + c.totalDowns +
      ' · ' + c.events + ' evento(s)</span>' + rows +
      '<h4 style="margin:10px 0 4px">Últimos eventos</h4>' + log +
      '<div class="row"><button class="small ghost" onclick="GmPanel.combatRecord()">' +
      '+ Registrar dano manual</button>' +
      '<button class="small ghost" onclick="GmPanel.combatClear()">' +
      'Limpar resumo</button></div></div>';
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
        (e.secret ? ' · secreto' : '') + (acted ? ' · já foi' : '') +
        (e.groupName ? ' · grupo ' + esc(e.groupName) : '') + '</span>' +
        '<br><span class="muted">' +
        (e.legendaryMax
          ? '👑 lendárias ' + (e.legendaryMax - (e.legendaryUsed || 0)) + '/' + e.legendaryMax +
            ' <button class="small ghost" onclick="GmPanel.initiativeUse(\'legendaryUse\',\'' +
            esc(e.id) + '\')">usar</button> '
          : '') +
        (e.lair
          ? '🏰 covil ' + (e.lairUsed ? '(usado)' :
            '<button class="small ghost" onclick="GmPanel.initiativeUse(\'lairUse\',\'' +
            esc(e.id) + '\')">usar</button>') + ' '
          : '') +
        (e.reactionUsed ? '↩ reação usada'
          : '<button class="small ghost" onclick="GmPanel.initiativeUse(\'reactionUse\',\'' +
            esc(e.id) + '\')">↩ reação</button>') +
        ' <button class="small ghost" title="Ações lendárias/covil/grupo" ' +
        'onclick="GmPanel.initiativeTraits(\'' + esc(e.id) + '\')">👑</button>' +
        (e.groupId
          ? ' <button class="small ghost" onclick="GmPanel.initiativeUngroup(\'' +
            esc(e.id) + '\')">desagrupar</button>' : '') +
        '</span></span>' +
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
      return '<option value="npc:' + esc(n.id) + '">NPC simplificado: ' + esc(n.name) + '</option>';
    }).join('') + (d.npcSheets || []).map(function (c) {
      return '<option value="npcSheet:' + c.id + '">NPC ficha completa: ' + esc(c.name) + '</option>';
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
      '<input id="gmIniGroup" placeholder="grupo (opcional)" style="width:130px" aria-label="Grupo">' +
      '<label style="margin:0">👑 <input id="gmIniLegendary" type="number" min="0" max="10" value="0" ' +
      'style="width:56px" aria-label="Ações lendárias"></label>' +
      '<label style="display:inline;font-weight:normal;margin:0">' +
      '<input type="checkbox" id="gmIniLair" style="width:auto"> covil</label>' +
      '<button class="small ghost" onclick="GmPanel.initiativeAdd()">+ Espaço na iniciativa</button></div>' +
      '<div class="row"><button class="small ghost" onclick="GmPanel.initiativeGroupSameName()">' +
      '👥 Agrupar iguais (mesmo nome, mesmo total)</button>' +
      '<span class="muted">monstros iguais já nascem agrupados ao montar/colocar em cena</span></div>' +
      massSaveHtml(d) + combatSummaryHtml(d) +
      '<p class="muted">Ao avançar o turno, quem já foi muda de posição com o próximo: ' +
      'o próximo sobe pro topo e quem agiu vai pro fim da lista, mantendo a rodada. ' +
      'Arraste as linhas ou use ↑↓ pra reordenar; o total é editável. ' +
      'Postar mostra a ordem pros jogadores (secreto vira “criatura oculta”).</p>';
  }
  function passwordHtml(d) {
    return '<div class="card gm-card">' +
      '<p style="margin:0 0 6px"><b>🔐 Senha do escudo:</b> ' +
      (d.passwordSet ? 'definida — abrir o escudo pede a senha (fica aberto enquanto usar o site; tranca após 1 hora sem mexer).'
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
  var bestiaryCr = '', bestiaryType = '', bestiaryLimit = 60;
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
  // ND exato (fração vira número) e faixa de poder — mesmas faixas da Biblioteca.
  function monsterCr(m) {
    var raw = ((m.tag || '').split('·')[0] || '').trim().replace(/^ND\s*/i, '');
    if (!raw) return 999;
    if (raw.indexOf('/') >= 0) {
      var parts = raw.split('/').map(Number);
      return parts[1] ? parts[0] / parts[1] : 999;
    }
    var n = parseFloat(raw.replace(',', '.'));
    return isNaN(n) ? 999 : n;
  }
  function monsterCrLabel(m) { return ((m.tag || '').split('·')[0] || '').trim(); }
  function monsterType(m) { return ((m.tag || '').split('·')[1] || '').trim(); }
  function monsterBand(m) {
    var cr = monsterCr(m);
    if (cr < 1) return 'ND 0 a 1/2 · ameaça leve';
    if (cr <= 4) return 'ND 1 a 4 · ameaça comum';
    if (cr <= 10) return 'ND 5 a 10 · ameaça séria';
    if (cr <= 16) return 'ND 11 a 16 · ameaça maior';
    if (cr <= 20) return 'ND 17 a 20 · ameaça lendária';
    return 'ND 21+ · ameaça mítica';
  }
  function monsterImageId(en) {
    return data && data.monsterImages ? (data.monsterImages[en] || '') : '';
  }
  function bestiaryHtml() {
    return '<div class="card gm-card"><div class="row">' +
      '<input id="gmBeastSearch" placeholder="Buscar monstro (português ou inglês)…" style="flex:2" ' +
      'value="' + esc(bestiaryQuery) + '" oninput="GmPanel.bestiarySearch(this.value)">' +
      '<select id="gmBeastCr" style="flex:1" onchange="GmPanel.bestiaryCr(this.value)" aria-label="Filtrar por ND">' +
      '<option value="">ND: todos</option></select>' +
      '<select id="gmBeastType" style="flex:1" onchange="GmPanel.bestiaryType(this.value)" aria-label="Filtrar por tipo">' +
      '<option value="">Tipo: todos</option></select></div>' +
      '<div id="gmBeastResults"><p class="muted">503 monstros separados por nível de poder (ND), ' +
      'com ficha resumida e token pronto. Só você coloca monstro no mapa e troca a imagem dele.</p></div></div>';
  }
  function fillBestiaryFilters() {
    var crSel = document.getElementById('gmBeastCr');
    var typeSel = document.getElementById('gmBeastType');
    if (!crSel || !typeSel || !bestiaryList) return;
    var crs = [], types = [];
    bestiaryList.forEach(function (m) {
      var cr = monsterCrLabel(m), type = monsterType(m);
      if (cr && crs.indexOf(cr) < 0) crs.push(cr);
      if (type && types.indexOf(type) < 0) types.push(type);
    });
    crs.sort(function (a, b) {
      return monsterCr({ tag: a }) - monsterCr({ tag: b });
    });
    types.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    crSel.innerHTML = '<option value="">ND: todos</option>' + crs.map(function (cr) {
      return '<option value="' + esc(cr) + '"' + (cr === bestiaryCr ? ' selected' : '') + '>' + esc(cr) + '</option>';
    }).join('');
    typeSel.innerHTML = '<option value="">Tipo: todos</option>' + types.map(function (type) {
      return '<option value="' + esc(type) + '"' + (type === bestiaryType ? ' selected' : '') + '>' + esc(type) + '</option>';
    }).join('');
  }
  function renderBestiary() {
    var box = document.getElementById('gmBeastResults');
    if (!box || !bestiaryList) return;
    fillBestiaryFilters();
    var q = normTxt(bestiaryQuery);
    var hits = bestiaryList.filter(function (m) {
      return (!q || normTxt(m.pt).indexOf(q) >= 0 || normTxt(m.en).indexOf(q) >= 0 ||
        normTxt(m.tag).indexOf(q) >= 0) &&
        (!bestiaryCr || monsterCrLabel(m) === bestiaryCr) &&
        (!bestiaryType || monsterType(m) === bestiaryType);
    }).sort(function (a, b) {
      return monsterCr(a) - monsterCr(b) || a.pt.localeCompare(b.pt, 'pt-BR');
    });
    if (!hits.length) { box.innerHTML = '<p class="muted">Nenhum monstro com esses filtros.</p>'; return; }
    var bandTotals = {};
    hits.forEach(function (m) { var b = monsterBand(m); bandTotals[b] = (bandTotals[b] || 0) + 1; });
    var shown = hits.slice(0, bestiaryLimit);
    var lastBand = '';
    box.innerHTML = shown.map(function (m) {
      var st = monsterStats(m.en);
      var type = monsterType(m);
      var icon = (TYPE_ICON[type] || ['👾'])[0];
      var imageId = monsterImageId(m.en);
      var thumb = imageId
        ? '<img src="/api/image/' + esc(imageId) + '" alt="Imagem de ' + esc(m.pt) + '" ' +
          'style="width:42px;height:42px;object-fit:cover;border-radius:50%;border:2px solid var(--ink);vertical-align:middle;margin-right:6px">'
        : '<span aria-hidden="true">' + icon + '</span> ';
      var band = monsterBand(m);
      var heading = '';
      if (band !== lastBand) {
        lastBand = band;
        heading = '<h4 style="margin:14px 0 6px">' + esc(band) +
          ' <span class="muted">(' + bandTotals[band] + ')</span></h4>';
      }
      var headRow = heading + '<div class="skill"><span>' + thumb + '<b>' + esc(m.pt) + '</b> ' +
        '<span class="muted">' + esc(m.tag) + (st ? ' · CA ' + st[0] + ' · PV ' + st[1] : '') +
        '</span></span><span class="row" style="margin:0">' +
        (imageId && window.presentButtonHtml ? presentButtonHtml({
          campaignId: campId, imageId: imageId, title: m.pt, caption: m.summary,
          label: '📣' }) : '') +
        '<button class="small ghost" onclick="GmPanel.bestiaryToggle(\'' +
        esc(m.en).replace(/'/g, "\\'") + '\')">' +
        (bestiaryOpen === m.en ? 'Fechar' : 'Ficha') + '</button></span></div>';
      if (bestiaryOpen !== m.en) return headRow;
      var detail = '';
      if (imageId) {
        detail += '<p style="margin:6px 0"><img src="/api/image/' + esc(imageId) +
          '" alt="Imagem de ' + esc(m.pt) + '" style="width:96px;height:96px;object-fit:cover;' +
          'border-radius:50%;border:3px solid var(--ink)"></p>';
      }
      detail += '<p style="margin:6px 0">' + esc(m.summary) + '</p>';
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
      detail += '<div class="row"><label class="btnlike small" style="cursor:pointer;margin:0">🖼 ' +
        (imageId ? 'Trocar imagem do token' : 'Enviar imagem do token') +
        '<input type="file" accept="image/*" class="hidden" onchange="GmPanel.monsterImage(\'' + en + '\', this)"></label>' +
        (imageId ? '<button class="small ghost" onclick="GmPanel.monsterImageRemove(\'' + en + '\')">Remover imagem</button>' +
          (window.presentButtonHtml ? presentButtonHtml({ campaignId: campId,
            imageId: imageId, title: m.pt, caption: m.summary,
            label: '📣 Apresentar pra mesa' }) : '') : '') +
        '<span class="muted">vale pro token no mapa e pra esta ficha; sem imagem, fica o ícone do tipo</span></div>';
      detail += '<div class="row"><input id="gmBeastQty" type="number" value="1" min="1" max="20" ' +
        'style="width:64px" aria-label="Quantidade">' +
        '<label style="display:inline;font-weight:normal;margin:0">' +
        '<input type="checkbox" id="gmBeastHidden" style="width:auto"> token oculto</label>' +
        '<button class="small" onclick="GmPanel.monsterToMap(\'' + en + '\')">♟ Colocar no mapa</button>' +
        '<button class="small ghost" onclick="GmPanel.monsterToInitiative(\'' + en + '\')">⚔ Iniciativa</button>' +
        '<button class="small ghost" onclick="GmPanel.encAddMonster(\'' + en + '\',true)">＋ Encontro (XP)</button>' +
        '<button class="small ghost" onclick="GmPanel.monsterToNpc(\'' + en + '\')">Salvar como NPC simplificado</button>' +
        '<a class="small" target="_blank" rel="noopener" href="https://5e.tools/' +
        esc(m.path) + '">Ficha completa ↗</a></div>';
      return headRow + '<div class="card" style="margin:0 0 8px">' + detail + '</div>';
    }).join('') + (hits.length > shown.length
      ? '<p class="muted">Mostrando ' + shown.length + ' de ' + hits.length + '.</p>' +
        '<button class="small ghost" onclick="GmPanel.bestiaryMore()">Mostrar mais</button>' : '');
  }
  // ---------- Montador de encontro: orçamento de XP (D&D 2024) ----------
  // Níveis vêm dos personagens ligados (editáveis aqui, sem mexer nas
  // fichas); dificuldade Baixa/Moderada/Alta soma o orçamento de cada
  // personagem; monstro entra pelo ND do bestiário (XP da tabela que o
  // servidor manda em encounterTables — ele recalcula ao salvar).
  var ENC_DIFFS = [['low', 'Baixa'], ['moderate', 'Moderada'], ['high', 'Alta']];
  function fmtXp(n) { return Number(n || 0).toLocaleString('pt-BR'); }
  function encTables() {
    return (data && data.encounterTables) || { xpBudget: {}, crXp: {} };
  }
  function monsterCrKey(m) {
    return monsterCrLabel(m).replace(/^ND\s*/i, '').trim();
  }
  function monsterXp(m) {
    var xp = encTables().crXp[monsterCrKey(m)];
    return xp == null ? null : xp;
  }
  function encEnsureDraft(d) {
    if (encDraft && encDraft.campaignId === campId) return encDraft;
    encDraft = { campaignId: campId, id: null, name: '', difficulty: 'moderate',
      party: (d.party || []).map(function (p) {
        return { name: p.name, level: p.level || 1 };
      }),
      monsters: [] };
    if (!encDraft.party.length) encDraft.party = [{ name: '', level: 1 }];
    return encDraft;
  }
  function encCalc() {
    var t = encTables(), budgets = { low: 0, moderate: 0, high: 0 };
    encDraft.party.forEach(function (p) {
      var row = t.xpBudget[Math.max(1, Math.min(20, p.level || 1))] || [0, 0, 0];
      budgets.low += row[0]; budgets.moderate += row[1]; budgets.high += row[2];
    });
    var totalXp = 0, count = 0;
    encDraft.monsters.forEach(function (m) {
      var xp = t.crXp[m.cr] || 0;
      totalXp += xp * m.qty; count += m.qty;
    });
    var resulting = !totalXp ? 'Sem monstros ainda'
      : totalXp <= budgets.low ? 'Baixa'
      : totalXp <= budgets.moderate ? 'Moderada'
      : totalXp <= budgets.high ? 'Alta' : 'Acima de Alta — risco mortal';
    return { budgets: budgets, totalXp: totalXp, count: count,
      budget: budgets[encDraft.difficulty],
      remaining: budgets[encDraft.difficulty] - totalXp,
      resulting: resulting };
  }
  function encSummaryHtml() {
    var c = encCalc();
    var pct = c.budget > 0 ? Math.min(100, Math.round(100 * c.totalXp / c.budget)) : 0;
    var over = c.remaining < 0;
    return '<p style="margin:6px 0"><b>Orçamentos do grupo:</b> ' +
      ENC_DIFFS.map(function (pair) {
        return (encDraft.difficulty === pair[0] ? '<b>' : '') + pair[1] + ' ' +
          fmtXp(c.budgets[pair[0]]) + ' XP' +
          (encDraft.difficulty === pair[0] ? '</b>' : '');
      }).join(' · ') + '</p>' +
      '<div class="gm-hpbar"><span style="width:' + pct + '%' +
        (over ? ';background:#c0392b' : '') + '"></span></div>' +
      '<p style="margin:6px 0"><b>Total dos monstros: ' + fmtXp(c.totalXp) +
      ' XP</b> (' + c.count + ' criatura' + (c.count === 1 ? '' : 's') + ') de ' +
      fmtXp(c.budget) + ' XP do orçamento ' +
      ENC_DIFFS.find(function (p) { return p[0] === encDraft.difficulty; })[1].toLowerCase() +
      ' — ' + (over
        ? '<b style="color:#c0392b">' + fmtXp(-c.remaining) + ' XP acima do orçamento</b>'
        : 'restam <b>' + fmtXp(c.remaining) + ' XP</b>') +
      '<br>Dificuldade resultante: <b>' + esc(c.resulting) + '</b></p>';
  }
  function encounterHtml(d) {
    encEnsureDraft(d);
    var partyRows = encDraft.party.map(function (p, i) {
      return '<div class="row"><input value="' + esc(p.name) + '" placeholder="Personagem" ' +
        'style="flex:1" onchange="GmPanel.encPartyName(' + i + ',this.value)" aria-label="Nome">' +
        '<label style="margin:0">nível <input type="number" min="1" max="20" value="' + p.level +
        '" style="width:64px" onchange="GmPanel.encPartyLevel(' + i + ',this.value)"></label>' +
        '<button class="small ghost" title="Tirar do cálculo" onclick="GmPanel.encPartyRemove(' +
        i + ')">×</button></div>';
    }).join('');
    var monsterRows = encDraft.monsters.length ? encDraft.monsters.map(function (m, i) {
      var xp = encTables().crXp[m.cr] || 0;
      return '<div class="skill"><span><b>' + esc(m.name) + '</b> <span class="muted">ND ' +
        esc(m.cr) + ' · ' + fmtXp(xp) + ' XP cada · subtotal <b>' +
        fmtXp(xp * m.qty) + ' XP</b></span></span><span>' +
        '<button class="small ghost" onclick="GmPanel.encQty(' + i + ',-1)">−</button> ' +
        '<input type="number" min="1" max="50" value="' + m.qty + '" style="width:56px" ' +
        'aria-label="Quantidade" onchange="GmPanel.encQtySet(' + i + ',this.value)"> ' +
        '<button class="small ghost" onclick="GmPanel.encQty(' + i + ',1)">+</button> ' +
        '<button class="small ghost" title="Tirar do encontro" onclick="GmPanel.encRemove(' +
        i + ')">×</button></span></div>';
    }).join('') : '<p class="muted">Nenhum monstro ainda — busque abaixo ou use “＋ Encontro” na ficha do bestiário.</p>';
    var saved = (d.encounters || []).length ? (d.encounters || []).map(function (e) {
      return '<div class="skill"><span><b>' + esc(e.name) + '</b> <span class="muted">' +
        esc(e.difficultyLabel || '') + ' · ' + fmtXp(e.totalXp) + '/' + fmtXp(e.budget) +
        ' XP · resultante ' + esc(e.resultingLabel || '') + '<br>' +
        esc((e.monsters || []).map(function (m) {
          return m.qty + '× ' + m.name + ' (ND ' + m.cr + ')';
        }).join(', ')) + '</span></span><span>' +
        '<button class="small ghost" onclick="GmPanel.encLoad(\'' + esc(e.id) + '\')">Carregar</button> ' +
        '<button class="small" onclick="GmPanel.encDeploySaved(\'' + esc(e.id) +
        '\')">♟⚔ Colocar em cena</button> ' +
        '<button class="small ghost" onclick="GmPanel.encDelete(\'' + esc(e.id) +
        '\')">Apagar</button></span></div>';
    }).join('') : '<p class="muted">Nenhum encontro salvo nesta campanha ainda.</p>';
    return '<div class="card gm-card">' +
      '<div class="row"><input id="gmEncName" placeholder="Nome do encontro (ex.: Emboscada na ponte)" ' +
      'value="' + esc(encDraft.name) + '" style="flex:2" oninput="GmPanel.encName(this.value)">' +
      '<select style="flex:1" aria-label="Dificuldade alvo" onchange="GmPanel.encDifficulty(this.value)">' +
      ENC_DIFFS.map(function (pair) {
        return '<option value="' + pair[0] + '"' +
          (encDraft.difficulty === pair[0] ? ' selected' : '') +
          '>Dificuldade ' + pair[1] + '</option>';
      }).join('') + '</select></div>' +
      '<h4 style="margin:10px 0 4px">Grupo (níveis editáveis só pro cálculo)</h4>' + partyRows +
      '<div class="row"><button class="small ghost" onclick="GmPanel.encPartyAdd()">+ Personagem no cálculo</button>' +
      '<button class="small ghost" onclick="GmPanel.encPartyReset()">↺ Usar personagens ligados</button></div>' +
      '<div id="gmEncSummary">' + encSummaryHtml() + '</div>' +
      '<h4 style="margin:10px 0 4px">Monstros do encontro</h4>' + monsterRows +
      '<div class="row"><input id="gmEncSearch" placeholder="Buscar monstro do bestiário pra adicionar…" ' +
      'value="' + esc(encQuery) + '" style="flex:1" oninput="GmPanel.encSearch(this.value)"></div>' +
      '<div id="gmEncResults"><p class="muted">Carregando bestiário…</p></div>' +
      '<div class="row"><button class="small" onclick="GmPanel.encSave()">💾 Salvar encontro na campanha</button>' +
      '<button class="small ghost" onclick="GmPanel.encNew()">Novo encontro</button></div>' +
      '<div class="row"><label style="display:inline;font-weight:normal;margin:0">' +
      '<input type="checkbox" id="gmEncHidden" checked style="width:auto"> ' +
      'entrar oculto/secreto (revelar depois)</label></div>' +
      '<div class="row"><button class="small" onclick="GmPanel.encDeployDraft(true,true)">♟⚔ Tokens + iniciativa</button>' +
      '<button class="small ghost" onclick="GmPanel.encDeployDraft(true,false)">♟ Só tokens no mapa</button>' +
      '<button class="small ghost" onclick="GmPanel.encDeployDraft(false,true)">⚔ Só iniciativa</button></div>' +
      '<p class="muted">Orçamento 2024 sem multiplicador: soma o XP de cada monstro e compara ' +
      'com o orçamento do grupo. Colocar em cena usa os tokens do mapa e a iniciativa do escudo ' +
      '(rolada no servidor); os personagens entram pelo “Iniciar encontro” acima.</p>' +
      '<h4 style="margin:10px 0 4px">Encontros salvos</h4>' + saved + '</div>';
  }
  function renderEncResults() {
    var box = document.getElementById('gmEncResults');
    if (!box) return;
    if (!bestiaryList) { box.innerHTML = '<p class="muted">Carregando bestiário…</p>'; return; }
    var q = normTxt(encQuery);
    var hits = bestiaryList.filter(function (m) {
      return monsterXp(m) != null &&
        (!q || normTxt(m.pt).indexOf(q) >= 0 || normTxt(m.en).indexOf(q) >= 0);
    }).sort(function (a, b) {
      return monsterCr(a) - monsterCr(b) || a.pt.localeCompare(b.pt, 'pt-BR');
    }).slice(0, 12);
    box.innerHTML = hits.length ? hits.map(function (m) {
      return '<div class="skill"><span><b>' + esc(m.pt) + '</b> <span class="muted">' +
        esc(m.tag) + ' · ' + fmtXp(monsterXp(m)) + ' XP</span></span>' +
        '<button class="small ghost" onclick="GmPanel.encAddMonster(\'' +
        esc(m.en).replace(/'/g, "\\'") + '\')">＋ Adicionar</button></div>';
    }).join('') : '<p class="muted">Nenhum monstro com essa busca.</p>';
  }
  function refreshEncounter() {
    var box = document.getElementById('gmEncounterBuilder');
    if (!box || !data) return;
    box.innerHTML = encounterHtml(data);
    renderEncResults();
  }
  function encMonsterEntry(m, qty) {
    var d = GmPanel.monsterData(m.en);
    var type = monsterType(m);
    var iconColor = TYPE_ICON[type] || ['👾', '#7b2d8b'];
    return { name: m.pt, en: m.en, cr: monsterCrKey(m), qty: qty || 1,
      hp: d ? d.st[1] : 10, armorClass: d ? d.st[0] : 10,
      initiativeBonus: d ? d.st[3] : 0, size: d ? d.size : 1,
      color: d ? d.color : iconColor[1], icon: d ? d.icon : iconColor[0],
      type: type };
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
      '<h3>📁 Pasta de fichas de NPC</h3>' + npcFolderHtml(d) +
      '<h3>Grupo ligado — fichas e atalhos do mestre</h3>' +
      '<p class="muted">👁 Ver ficha abre a ficha do jogador em só leitura, pra acompanhar PV e estado. Quem edita é o dono.</p>' + partyHtml(d) +
      '<h3>Iniciativa e encontro</h3>' + initiativeHtml(d) +
      '<h3>⚔ Montador de encontro — orçamento de XP (2024)</h3>' +
      '<div id="gmEncounterBuilder">' + encounterHtml(d) + '</div>' +
      '<h3>Bestiário — monstros pro mapa</h3>' + bestiaryHtml() +
      '<h3>Rolagens secretas</h3>' + secretRollsHtml(d) +
      '<h3>Configurações do escudo</h3>' + passwordHtml(d));
    if (bestiaryList) { renderBestiary(); renderEncResults(); }
    else loadBestiary().then(function () { renderBestiary(); renderEncResults(); });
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
    npcImage: function (input) {
      var c = cardOf(input, 'data-npc');
      var file = input.files && input.files[0];
      input.value = '';
      if (!file || !c.id) return;
      var compress = window.compressPortrait
        ? window.compressPortrait(file, { title: 'Imagem do NPC', defaultRatio: '1:1' })
        : Promise.reject(new Error('Compressão de imagem indisponível.'));
      compress.then(function (image) {
        if (!image) return null; // cancelou no ajustador de proporção
        // Salva o cartão antes, pra não perder edição ao recarregar.
        return GmPanel.saveNpcSilent(c).then(function () {
          return apiGm('/api/gm/npcs', { campaignId: campId, action: 'image',
            id: c.id, image: image });
        });
      }).then(function (r) {
        if (r) return reload();
      }).catch(fail);
    },
    npcImageRemove: function (btn) {
      var c = cardOf(btn, 'data-npc');
      if (!confirm('Remover a imagem deste NPC?')) return;
      GmPanel.saveNpcSilent(c).then(function () {
        return apiGm('/api/gm/npcs', { campaignId: campId, action: 'image',
          id: c.id, image: null });
      }).then(reload).catch(fail);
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
    // ---------- Pasta de fichas completas de NPC ----------
    newNpcSheetGuided: function () {
      if (window.Wizard) Wizard.open({ npcCampaignId: campId });
    },
    newNpcSheetBlank: function () {
      if (window.charForm) charForm({}, 'Nova ficha completa de NPC — do zero', 'modal',
        { npcCampaignId: campId });
    },
    createNpcSheet: function (campaignId, sheetData) {
      return apiGm('/api/gm/npc-sheets',
        { campaignId: campaignId, action: 'create', data: sheetData }, campaignId)
        .then(function (r) {
          if (campId === campaignId && mode === 'gm') reload().catch(function () {});
          return r;
        });
    },
    updateNpcSheet: function (campaignId, id, sheetData) {
      return apiGm('/api/gm/npc-sheets',
        { campaignId: campaignId, action: 'update', id: id, data: sheetData }, campaignId)
        .then(function (r) {
          if (campId === campaignId && mode === 'gm') reload().catch(function () {});
          return r;
        });
    },
    saveNpcSheet: function (sheet) {
      return apiGm('/api/gm/npc-sheets',
        { campaignId: sheet.npcCampaignId, action: 'update', id: sheet.id, data: sheet },
        sheet.npcCampaignId).then(function (r) {
          if (r.portraitId != null) sheet.portraitId = r.portraitId;
          if (data && campId === sheet.npcCampaignId && r.character) {
            var i = (data.npcSheets || []).findIndex(function (x) { return x.id === sheet.id; });
            if (i >= 0) data.npcSheets[i] = r.character;
          }
          return r;
        });
    },
    npcSheetAction: function (sheet, action, extra) {
      return apiGm('/api/gm/npc-sheets', Object.assign(
        { campaignId: sheet.npcCampaignId, action: action, id: sheet.id }, extra || {}),
        sheet.npcCampaignId);
    },
    portraitNpcSheet: function (campaignId, id, image) {
      return apiGm('/api/gm/npc-sheets',
        { campaignId: campaignId, action: 'portrait', id: id, image: image }, campaignId);
    },
    openNpcSheet: function (id) {
      var sheet = ((data && data.npcSheets) || []).find(function (x) { return x.id === id; });
      if (!sheet || !window.SheetWindows) return;
      try { activeCampaign = campId; } catch (e) {}
      SheetWindows.openData(Object.assign({}, sheet,
        { npcSheet: true, npcCampaignId: campId, readonly: false }), { readonly: false });
    },
    deleteNpcSheet: function (id) {
      var sheet = ((data && data.npcSheets) || []).find(function (x) { return x.id === id; });
      if (!confirm('Apagar a ficha completa de ' + (sheet ? sheet.name : 'NPC') + '?')) return;
      apiGm('/api/gm/npc-sheets', { campaignId: campId, action: 'delete', id: id })
        .then(function () {
          if (window.SheetWindows) SheetWindows.close(id);
          return reload();
        }).catch(fail);
    },
    npcSheetToMap: function (id) {
      var sheet = ((data && data.npcSheets) || []).find(function (x) { return x.id === id; });
      if (!sheet) return;
      apiGm('/api/gm/monster-token', { campaignId: campId, qty: 1, token: {
        name: sheet.name, size: 1, color: '#7b2cbf', icon: '🎭',
        npcSheetId: sheet.id, hp: sheet.hpCurrent, hpMax: sheet.hpMax,
        hidden: true } })
        .then(function (r) {
          alert('♟ Token oculto de ' + sheet.name + ' no mapa (canal ' + r.channelName +
            '). Toque nele no mapa pra abrir a ficha completa; mostre o token pros jogadores verem o NPC.');
        }).catch(fail);
    },
    npcSheetToInitiative: function (id) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'add',
        kind: 'npcSheet', refId: id, secret: true }).then(reload).catch(fail);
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
          alert('🔐 Senha do escudo definida. Ao abrir, vai pedir a senha — depois fica aberto enquanto você usar o site (tranca após 1 hora sem mexer).');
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
        .then(function (r) {
          if (r.expiredConditions && r.expiredConditions.length) {
            alert('⏳ Condição expirada: ' + r.expiredConditions
              .map(function (e) { return e.condition + ' de ' + e.token; }).join(', '));
          }
          return reload();
        }).catch(fail);
    },
    initiativeUse: function (action, id) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: action, id: id })
        .then(reload).catch(fail);
    },
    initiativeUngroup: function (id) {
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'ungroup', id: id })
        .then(reload).catch(fail);
    },
    initiativeTraits: function (id) {
      var e = ((data && data.initiative.entries) || [])
        .find(function (x) { return x.id === id; });
      if (!e) return;
      var legendary = prompt('Ações lendárias de ' + e.name + ' (0 = nenhuma):',
        e.legendaryMax || 0);
      if (legendary === null) return;
      var lair = confirm(e.name + ' tem ação de covil? OK = sim, Cancelar = não.');
      var group = prompt('Grupo (mesmo nome = mesmo total; vazio = sem grupo):',
        e.groupName || '');
      if (group === null) return;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'update', id: id,
        legendaryMax: parseInt(legendary, 10) || 0, lair: lair,
        groupName: group.trim(), groupId: group.trim() ? 'grp:' + group.trim() : '' })
        .then(reload).catch(fail);
    },
    initiativeGroupSameName: function () {
      var entries = (data && data.initiative.entries) || [];
      var byName = {};
      entries.forEach(function (e) {
        (byName[e.name] = byName[e.name] || []).push(e);
      });
      var groups = Object.keys(byName)
        .filter(function (n) { return byName[n].length > 1; });
      if (!groups.length) { alert('Nenhum participante com nome repetido pra agrupar.'); return; }
      var chain = Promise.resolve();
      groups.forEach(function (name) {
        chain = chain.then(function () {
          return apiGm('/api/gm/initiative', { campaignId: campId, action: 'group',
            ids: byName[name].map(function (e) { return e.id; }),
            groupName: name });
        });
      });
      chain.then(reload).catch(fail);
    },
    massSave: function () {
      var templateId = document.getElementById('gmMassTemplate').value;
      var tokenIds = Array.prototype.map.call(
        document.querySelectorAll('.gm-mass-token:checked'),
        function (i) { return i.value; });
      if (!templateId && !tokenIds.length) {
        alert('Marque os tokens ou escolha um modelo de área.');
        return;
      }
      api('/api/campaign-map/ops', { campaignId: campId,
        channelId: data.mapChannel && data.mapChannel.id,
        ops: [{ type: 'combat.save', templateId: templateId || null,
          tokenIds: tokenIds,
          label: document.getElementById('gmMassLabel').value,
          dc: parseInt(document.getElementById('gmMassDc').value, 10) || 10,
          attr: document.getElementById('gmMassAttr').value,
          damage: document.getElementById('gmMassDamage').value,
          damageType: document.getElementById('gmMassType').value,
          onSuccess: document.getElementById('gmMassOnSuccess').value }] })
        .then(function (r) {
          if (r.rejected && r.rejected.length) throw new Error(r.rejected[0]);
          massResult = r.results && r.results[0];
          if (window.RollHistory) RollHistory.refresh();
          return reload();
        }).catch(fail);
    },
    combatRecord: function () {
      var source = prompt('Quem causou o dano?');
      if (source === null) return;
      var target = prompt('Quem levou?');
      if (!target) return;
      var amount = parseInt(prompt('Quanto de dano?', '10'), 10) || 0;
      if (!amount) return;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'combatRecord',
        event: { kind: 'damage', source: source, target: target,
          amount: amount, label: 'registro manual' } })
        .then(reload).catch(fail);
    },
    combatClear: function () {
      if (!confirm('Limpar o resumo do combate (eventos registrados)?')) return;
      massResult = null;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'combatClear' })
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
      var bonusVal = parseInt(document.getElementById('gmIniBonus').value, 10) || 0;
      apiGm('/api/gm/initiative', { campaignId: campId, action: 'add',
        kind: parts[0], refId: parts[1] || null,
        name: document.getElementById('gmIniName').value,
        // NPC/personagem selecionado: bônus 0 = usa o da ficha; secreto
        // desmarcado = padrão da ficha (NPC nasce secreto).
        bonus: parts[0] === 'manual' || bonusVal !== 0 ? bonusVal : null,
        total: total === '' ? null : parseInt(total, 10),
        secret: document.getElementById('gmIniSecret').checked
          ? true : (parts[0] === 'manual' ? false : null),
        groupName: document.getElementById('gmIniGroup').value.trim(),
        groupId: document.getElementById('gmIniGroup').value.trim()
          ? 'grp:' + document.getElementById('gmIniGroup').value.trim() : '',
        legendaryMax: parseInt(document.getElementById('gmIniLegendary').value, 10) || 0,
        lair: document.getElementById('gmIniLair').checked })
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
      bestiaryQuery = q; bestiaryLimit = 60;
      loadBestiary().then(renderBestiary);
    },
    bestiaryCr: function (v) { bestiaryCr = v; bestiaryLimit = 60; renderBestiary(); },
    bestiaryType: function (v) { bestiaryType = v; bestiaryLimit = 60; renderBestiary(); },
    bestiaryMore: function () { bestiaryLimit += 60; renderBestiary(); },
    monsterImage: function (en, input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      var compress = window.compressPortrait
        ? window.compressPortrait(file, { title: 'Imagem do monstro', defaultRatio: '1:1' })
        : Promise.reject(new Error('Compressão de imagem indisponível.'));
      compress.then(function (image) {
        if (!image) return null; // cancelou no ajustador de proporção
        return apiGm('/api/gm/monster-image',
          { campaignId: campId, monsterEn: en, image: image });
      }).then(function (r) {
        if (!r) return; // cancelado: nada mudou
        if (data) {
          data.monsterImages = data.monsterImages || {};
          if (r.imageId) data.monsterImages[en] = r.imageId;
          else delete data.monsterImages[en];
        }
        renderBestiary();
        alert('🖼 Imagem do monstro atualizada no bestiário e em ' +
          r.updatedTokens + ' token(s) no mapa.');
      }).catch(fail);
    },
    monsterImageRemove: function (en) {
      if (!confirm('Remover a imagem personalizada deste monstro? Volta o ícone do tipo.')) return;
      apiGm('/api/gm/monster-image', { campaignId: campId, monsterEn: en, image: null })
        .then(function (r) {
          if (data && data.monsterImages) delete data.monsterImages[en];
          renderBestiary();
          alert('Imagem removida de ' + r.updatedTokens + ' token(s); voltou o ícone do tipo.');
        }).catch(fail);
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
    // ---------- Montador de encontro ----------
    encName: function (v) { if (encDraft) encDraft.name = v; },
    encDifficulty: function (v) { encDraft.difficulty = v; refreshEncounter(); },
    encPartyName: function (i, v) { if (encDraft.party[i]) encDraft.party[i].name = v; },
    encPartyLevel: function (i, v) {
      if (encDraft.party[i]) {
        encDraft.party[i].level = Math.max(1, Math.min(20, parseInt(v, 10) || 1));
      }
      refreshEncounter();
    },
    encPartyAdd: function () {
      var last = encDraft.party[encDraft.party.length - 1];
      encDraft.party.push({ name: '', level: last ? last.level : 1 });
      refreshEncounter();
    },
    encPartyRemove: function (i) {
      encDraft.party.splice(i, 1);
      if (!encDraft.party.length) encDraft.party = [{ name: '', level: 1 }];
      refreshEncounter();
    },
    encPartyReset: function () {
      encDraft.party = (data.party || []).map(function (p) {
        return { name: p.name, level: p.level || 1 };
      });
      if (!encDraft.party.length) encDraft.party = [{ name: '', level: 1 }];
      refreshEncounter();
    },
    encSearch: function (q) {
      encQuery = q;
      loadBestiary().then(renderEncResults);
    },
    encAddMonster: function (en, useQtyField) {
      encEnsureDraft(data);
      var add = function () {
        var m = (bestiaryList || []).find(function (x) { return x.en === en; });
        if (!m) return;
        var qty = 1;
        if (useQtyField) {
          var qEl = document.getElementById('gmBeastQty');
          qty = Math.max(1, Math.min(50, parseInt(qEl && qEl.value, 10) || 1));
        }
        var existing = encDraft.monsters.find(function (x) { return x.en === en; });
        if (existing) existing.qty = Math.min(50, existing.qty + qty);
        else encDraft.monsters.push(encMonsterEntry(m, qty));
        refreshEncounter();
        var box = document.getElementById('gmEncounterBuilder');
        if (box && useQtyField) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (bestiaryList) add();
      else loadBestiary().then(add);
    },
    encQty: function (i, delta) {
      var m = encDraft.monsters[i];
      if (!m) return;
      m.qty = Math.max(1, Math.min(50, m.qty + delta));
      refreshEncounter();
    },
    encQtySet: function (i, v) {
      var m = encDraft.monsters[i];
      if (!m) return;
      m.qty = Math.max(1, Math.min(50, parseInt(v, 10) || 1));
      refreshEncounter();
    },
    encRemove: function (i) { encDraft.monsters.splice(i, 1); refreshEncounter(); },
    encNew: function () {
      encDraft = null; encQuery = '';
      encEnsureDraft(data);
      refreshEncounter();
    },
    encPayload: function () {
      return { id: encDraft.id, name: encDraft.name,
        difficulty: encDraft.difficulty, party: encDraft.party,
        monsters: encDraft.monsters };
    },
    encSave: function () {
      if (!encDraft.monsters.length) {
        alert('Adicione pelo menos um monstro antes de salvar o encontro.');
        return;
      }
      apiGm('/api/gm/encounters',
        { campaignId: campId, encounter: GmPanel.encPayload() })
        .then(function (r) {
          encDraft.id = r.encounter.id;
          encDraft.name = r.encounter.name;
          if (data) data.encounters = r.encounters;
          refreshEncounter();
          alert('💾 Encontro salvo: ' + r.encounter.name + ' — ' +
            fmtXp(r.encounter.totalXp) + '/' + fmtXp(r.encounter.budget) +
            ' XP (resultante ' + r.encounter.resultingLabel + ').');
        }).catch(fail);
    },
    encLoad: function (id) {
      var e = ((data && data.encounters) || []).find(function (x) { return x.id === id; });
      if (!e) return;
      encDraft = { campaignId: campId, id: e.id, name: e.name,
        difficulty: e.difficulty,
        party: JSON.parse(JSON.stringify(e.party || [])),
        monsters: JSON.parse(JSON.stringify(e.monsters || [])) };
      if (!encDraft.party.length) encDraft.party = [{ name: '', level: 1 }];
      refreshEncounter();
      var box = document.getElementById('gmEncounterBuilder');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    encDelete: function (id) {
      var e = ((data && data.encounters) || []).find(function (x) { return x.id === id; });
      if (!confirm('Apagar o encontro salvo "' + (e ? e.name : '') + '"?')) return;
      apiGm('/api/gm/encounters', { campaignId: campId, action: 'delete', id: id })
        .then(function (r) {
          if (data) data.encounters = r.encounters;
          if (encDraft && encDraft.id === id) encDraft.id = null;
          refreshEncounter();
        }).catch(fail);
    },
    encDeployResult: function (r) {
      if (data && r.initiative) data.initiative = r.initiative;
      var parts = [];
      if (r.tokens) parts.push(r.tokens.applied + ' token(s) no mapa (canal ' +
        r.tokens.channelName + ')' +
        (r.tokens.rejected && r.tokens.rejected.length
          ? ' — recusados: ' + r.tokens.rejected.join(', ') : ''));
      if (r.initiativeAdded) parts.push(r.initiativeAdded +
        ' entrada(s) na iniciativa do escudo');
      alert('⚔ Encontro em cena' + (r.hidden ? ' (oculto/secreto)' : '') + ': ' +
        parts.join(' · ') + '.');
      return reload();
    },
    encHidden: function () {
      var el = document.getElementById('gmEncHidden');
      return !el || el.checked;
    },
    encDeployDraft: function (tokens, initiative) {
      if (!encDraft.monsters.length) {
        alert('Adicione pelo menos um monstro antes de colocar em cena.');
        return;
      }
      apiGm('/api/gm/encounters', { campaignId: campId, action: 'deploy',
        encounter: GmPanel.encPayload(), tokens: tokens,
        initiative: initiative, hidden: GmPanel.encHidden() })
        .then(GmPanel.encDeployResult).catch(fail);
    },
    encDeploySaved: function (id) {
      apiGm('/api/gm/encounters', { campaignId: campId, action: 'deploy',
        id: id, tokens: true, initiative: true, hidden: GmPanel.encHidden() })
        .then(GmPanel.encDeployResult).catch(fail);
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
