// Histórico de rolagens E CHAT sempre visível: painel fixo lateral no
// desktop, faixa/gaveta no celular (acima da bandeja, sem esconder a
// ficha). Mensagem e rolagem intercaladas por horário no mesmo fluxo
// (/api/rolls): muitas mensagens empurram as rolagens pra cima e a
// última sempre aparece na faixa. Campo de escrever no rodapé do
// painel e botão de abrir o histórico completo pra ler tudo.
(function () {
  var panel, listEl, titleEl, latestEl, toggleBtn, composerEl, inputEl, sendBtn;
  var targetEl, npcWrapEl, npcCheckEl, npcNameEl, npcListEl;
  // Sussurro/NPC: destinatário escolhido ('' = toda a mesa) e falar
  // como NPC (só mestre). Quem filtra de verdade é o servidor — aqui é
  // só a escolha; sussurro de terceiros nem chega neste cliente.
  var chatTarget = '', asNpc = false;
  var participants = [], meIsOwner = false, meIsParticipant = false, npcNames = [];
  var participantsFor = undefined, participantsAt = 0;
  var knownIds = null;
  var freshUntil = {};
  var clearedUpTo = 0;
  var clearedKey = null;
  var lastCampaign = undefined;
  var fetching = false;
  var refreshGen = 0;
  var sendingChat = null;
  var lastListHtml = null;
  function clearedStorageKey() {
    return 'codex-history-cleared:' + (myName() || '?') + ':' + (campId() || 'todas');
  }
  function syncClearedKey() {
    var key = clearedStorageKey();
    if (key === clearedKey) return;
    clearedKey = key;
    try { clearedUpTo = +sessionStorage.getItem(key) || 0; }
    catch (e) { clearedUpTo = 0; }
    lastListHtml = null;
  }

  function loggedIn() {
    var app = document.getElementById('app');
    var t20 = document.getElementById('tormentaApp');
    return (app && !app.classList.contains('hidden')) ||
      (t20 && !t20.classList.contains('hidden'));
  }
  function campId() {
    try {
      if (activeCampaign) return activeCampaign;
      var t20 = document.getElementById('tormentaApp');
      if (t20 && !t20.classList.contains('hidden') && window.__t20CampaignId) {
        return window.__t20CampaignId;
      }
      return null;
    } catch (e) { return null; }
  }
  function campName() {
    try {
      var c = (campaigns || []).find(function (x) { return x.id === activeCampaign; });
      return c ? c.name : null;
    } catch (e) { return null; }
  }
  function myName() { try { return (me && me.username) || ''; } catch (e) { return ''; } }
  function who(r) {
    if (r.asNpc) return (r.npcName || r.characterName || 'NPC') + ' (NPC)';
    var author = r.nick || r.username; // nick estilizado no lugar do login
    return r.characterName
      ? r.characterName + (author && author !== r.characterName ? ' (' + author + ')' : '')
      : (author || 'alguém');
  }
  function whisperLabel(r) {
    if (!r.whisper) return '';
    return r.whisperToName && r.whisperToName === myName()
      ? '🤫 sussurro pra você'
      : '🤫 sussurro pra ' + (r.whisperToNick || r.whisperToName || 'alguém');
  }
  // Autor em HTML: nick de fogo do ADM acende também no chat.
  function whoHtml(r) {
    if (r.asNpc) return esc((r.npcName || r.characterName || 'NPC') + ' (NPC)');
    var author = r.nick || r.username;
    var authorHtml = window.nickHtml ? nickHtml(author, r.nickStyle) : esc(author || '');
    return r.characterName
      ? esc(r.characterName) + (author && author !== r.characterName ? ' (' + authorHtml + ')' : '')
      : (authorHtml || 'alguém');
  }
  function whisperBadgeHtml(r) {
    if (!r.whisper) return '';
    var inner = (r.whisperToName && r.whisperToName === myName())
      ? '🤫 sussurro pra você'
      : '🤫 sussurro pra ' + (window.nickHtml
          ? nickHtml(r.whisperToNick || r.whisperToName || 'alguém', r.whisperToNickStyle)
          : esc(r.whisperToNick || r.whisperToName || 'alguém'));
    return ' <span class="feat-badge on">' + inner + '</span>';
  }
  function itemHtml(r, fresh) {
    var when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (r.kind === 'chat') {
      var badges = '';
      if (r.asNpc) badges += ' <span class="feat-badge">🎭 NPC</span>';
      if (r.whisper) badges += whisperBadgeHtml(r);
      if (r.spell) {
        var sp = r.spell;
        var isT20 = sp.system === 'tormenta20';
        var level = isT20 ? 'magia de ' + sp.level + 'º círculo'
          : sp.level === 0 ? 'truque' : 'magia de ' + sp.level + 'º nível';
        var cost = isT20 ? (sp.slotLevel ? sp.slotLevel + ' PM gastos' : 'sem custo')
          : sp.level === 0 ? 'sem gastar espaço'
          : sp.freeUsed ? 'uso gratuito do talento'
          : sp.slotUsed ? 'espaço de ' + sp.slotLevel + 'º nível gasto' : '';
        var facts = [sp.damage,
          sp.dc != null ? 'CD ' + sp.dc + (sp.save ? ' de ' + sp.save : '') : '',
          sp.attackBonus != null ? 'ataque de magia ' + (sp.attackBonus >= 0 ? '+' : '') + sp.attackBonus : '',
          sp.concentration ? 'concentração' : ''].filter(Boolean).join(' · ');
        return '<div class="rh-item rh-chat rh-spell' + (fresh ? ' rh-new' : '') +
          '" data-roll-id="' + r.id + '">' +
          '<span class="rh-chat-icon" aria-hidden="true">✨</span>' +
          '<span class="rh-body"><b>' + whoHtml(r) + '</b>' + badges +
          ' conjurou <b>' + esc(sp.displayName || sp.name || 'magia') + '</b> ' +
          '<span class="muted">(' + esc(level + (cost ? ' · ' + cost : '')) + ') · ' + when + '</span>' +
          (sp.summary ? '<br>' + esc(sp.summary) : '') +
          (facts ? '<br><b>' + esc(facts) + '</b>' : '') +
          (sp.detail ? '<br><span class="muted">' + esc(sp.detail) + '</span>' : '') +
          '</span></div>';
      }
      return '<div class="rh-item rh-chat' + (fresh ? ' rh-new' : '') + '" data-roll-id="' + r.id + '"' +
        (r.whisper ? ' style="background:#e9e2ff;border-style:dashed"' : '') + '>' +
        '<span class="rh-chat-icon" aria-hidden="true">' +
        (r.whisper ? '🤫' : r.asNpc ? '🎭' : '💬') + '</span>' +
        '<span class="rh-body"><b>' + whoHtml(r) + '</b>' + badges + ' ' +
        '<span class="muted">' + when + '</span><br>' + esc(r.text) + '</span></div>';
    }
    return '<div class="rh-item' + (fresh ? ' rh-new' : '') + '" data-roll-id="' + r.id + '">' +
      '<span class="rh-total">' + r.total + '</span>' +
      '<span class="rh-body"><b>' + esc(r.characterName) + '</b> · ' + esc(r.label) +
      '<br><span class="muted">' + esc(r.detail) + ' = ' + r.total + ' · ' + when + '</span></span></div>';
  }

  // Reserva de espaço no fim da página: mede a altura REAL da faixa/
  // gaveta de rolagens (celular) e da bandeja de dados e publica em
  // variáveis CSS. O CSS usa isso pra nada ficar por cima de conteúdo
  // nem de botão, qualquer que seja a largura/altura da tela.
  function syncReserve() {
    var mobile = window.innerWidth <= 1100;
    var hh = (panel && !panel.classList.contains('hidden') && mobile)
      ? panel.offsetHeight : 0;
    var tray = document.getElementById('diceTray');
    var th = (tray && !tray.classList.contains('hidden')) ? tray.offsetHeight : 0;
    var root = document.documentElement.style;
    root.setProperty('--history-h', hh + 'px');
    root.setProperty('--tray-h', th + 'px');
  }
  window.addEventListener('resize', syncReserve);
  if (window.ResizeObserver) {
    var reserveObserver = new ResizeObserver(syncReserve);
    var trayEl = document.getElementById('diceTray');
    if (trayEl) reserveObserver.observe(trayEl);
  }

  function build() {
    panel = document.createElement('aside');
    panel.id = 'rollHistory';
    panel.className = 'hidden';
    panel.setAttribute('aria-label', 'Histórico de rolagens e chat');
    panel.innerHTML =
      '<div class="rh-head">' +
        '<button class="rh-toggle" id="rhToggle" aria-expanded="false" title="Abrir/fechar histórico">' +
          '<span class="rh-title">🎲 Rolagens e chat</span><span class="rh-camp" id="rhCamp"></span>' +
          '<span class="rh-latest" id="rhLatest">nenhuma ainda</span><span class="rh-chev">▸</span>' +
        '</button>' +
        '<button class="small ghost rh-clear" id="rhFull" title="Abrir o histórico completo pra ler tudo">Histórico completo</button>' +
        '<button class="small ghost rh-clear" id="rhClear" title="Limpar só a sua vista (não apaga do servidor)">Limpar vista</button>' +
      '</div>' +
      '<div class="rh-list" id="rhList"></div>' +
      '<div id="rhChatOpts" class="rh-composer" style="flex-wrap:wrap;align-items:center;' +
        'padding:6px 8px 0;border-top:none">' +
        '<select id="rhTarget" aria-label="Pra quem enviar" style="flex:1;min-width:140px">' +
          '<option value="">💬 Toda a mesa</option></select>' +
        '<span id="rhNpcWrap" style="display:none;gap:6px;flex-wrap:wrap;align-items:center">' +
          '<label style="display:inline;font-weight:normal;margin:0">' +
            '<input type="checkbox" id="rhAsNpc" style="width:auto"> 🎭 Falar como NPC</label>' +
          '<input id="rhNpcName" list="rhNpcNames" maxlength="60" placeholder="Nome do NPC" ' +
            'style="width:130px" disabled><datalist id="rhNpcNames"></datalist>' +
        '</span>' +
      '</div>' +
      '<form class="rh-composer" id="rhComposer">' +
        '<input id="rhInput" maxlength="1000" autocomplete="off" placeholder="Escrever pra mesa...">' +
        '<button type="submit" id="rhSend">Enviar</button>' +
      '</form>';
    document.body.appendChild(panel);
    if (window.ResizeObserver) reserveObserver.observe(panel);
    listEl = panel.querySelector('#rhList');
    titleEl = panel.querySelector('#rhCamp');
    latestEl = panel.querySelector('#rhLatest');
    toggleBtn = panel.querySelector('#rhToggle');
    composerEl = panel.querySelector('#rhComposer');
    inputEl = panel.querySelector('#rhInput');
    sendBtn = panel.querySelector('#rhSend');
    targetEl = panel.querySelector('#rhTarget');
    npcWrapEl = panel.querySelector('#rhNpcWrap');
    npcCheckEl = panel.querySelector('#rhAsNpc');
    npcNameEl = panel.querySelector('#rhNpcName');
    npcListEl = panel.querySelector('#rhNpcNames');
    targetEl.onchange = function () { chatTarget = targetEl.value; syncComposer(); };
    npcCheckEl.onchange = function () {
      asNpc = npcCheckEl.checked;
      npcNameEl.disabled = !asNpc;
      if (asNpc) npcNameEl.focus();
      syncComposer();
    };
    npcNameEl.oninput = syncComposer;
    toggleBtn.onclick = function () {
      var open = panel.classList.toggle('open');
      document.body.classList.toggle('history-open', open);
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      syncReserve();
    };
    panel.querySelector('#rhClear').onclick = function (ev) {
      ev.stopPropagation();
      syncClearedKey();
      var first = listEl.querySelector('[data-roll-id]');
      clearedUpTo = first ? +first.dataset.rollId : clearedUpTo;
      try { sessionStorage.setItem(clearedKey, String(clearedUpTo)); } catch (e) {}
      refresh(true);
    };
    panel.querySelector('#rhFull').onclick = function (ev) {
      ev.stopPropagation();
      openFull();
    };
    composerEl.onsubmit = function (ev) {
      ev.preventDefault();
      if (!inputEl.value.trim()) { inputEl.focus(); return; }
      if (sendBtn.disabled) return;
      sendBtn.disabled = true;
      sendChat(inputEl.value).then(function () { inputEl.value = ''; inputEl.focus(); })
        .catch(function (e) { alert(e.message); })
        .then(function () { syncComposer(); });
    };
  }

  function syncComposer() {
    if (!inputEl) return;
    var cid = campId();
    inputEl.disabled = !cid;
    sendBtn.disabled = !cid;
    if (targetEl) targetEl.disabled = !cid || !meIsParticipant;
    inputEl.placeholder = !cid ? 'Entre numa campanha pra conversar'
      : asNpc && chatTarget ? 'Sussurrar como ' + (npcNameEl.value.trim() || 'NPC') + ' pra ' + chatTarget + '...'
      : asNpc ? 'Falar como ' + (npcNameEl.value.trim() || 'NPC') + ' pra mesa...'
      : chatTarget ? '🤫 Sussurrar pra ' + targetLabel() + ' (só vocês dois veem)...'
      : 'Escrever pra mesa...';
    // O composer do feed da sala herda esta seleção (sendChat): avisa a
    // tela pra rotular placeholder/aviso de lá com o mesmo destino.
    if (window.syncFeedChatHint) syncFeedChatHint();
  }
  function targetLabel() {
    var p = participants.find(function (x) { return x.username === chatTarget; });
    return (p && (p.nick || p.username)) || chatTarget;
  }
  function renderChatOpts() {
    if (!targetEl) return;
    var opts = '<option value="">💬 Toda a mesa</option>';
    if (meIsParticipant) {
      opts += participants.filter(function (p) { return !p.mine; }).map(function (p) {
        var label = '🤫 ' + (p.nick || p.username) + (p.isOwner ? ' (mestre)' : '') +
          (p.characters && p.characters.length ? ' — ' + p.characters.join(', ') : '');
        return '<option value="' + esc(p.username) + '"' +
          (chatTarget === p.username ? ' selected' : '') + '>' + esc(label) + '</option>';
      }).join('');
    }
    if (!participants.some(function (p) { return p.username === chatTarget && !p.mine; })) {
      chatTarget = '';
    }
    targetEl.innerHTML = opts;
    targetEl.value = chatTarget;
    // Falar como NPC: só aparece pro dono/admin da campanha (o servidor
    // confere de novo ao enviar).
    npcWrapEl.style.display = meIsOwner ? 'flex' : 'none';
    if (!meIsOwner && asNpc) { asNpc = false; npcCheckEl.checked = false; npcNameEl.disabled = true; }
    npcListEl.innerHTML = npcNames.map(function (n) {
      return '<option value="' + esc(n) + '">';
    }).join('');
    syncComposer();
  }
  function loadParticipants(force) {
    var cid = campId();
    if (!cid || !loggedIn()) {
      if (participantsFor !== null) {
        participantsFor = null; participants = []; meIsOwner = false;
        meIsParticipant = false; npcNames = []; chatTarget = '';
        renderChatOpts();
      }
      return;
    }
    if (!force && participantsFor === cid && Date.now() - participantsAt < 15000) return;
    participantsFor = cid; participantsAt = Date.now();
    api('/api/chat/participants?campaignId=' + cid).then(function (r) {
      if (campId() !== cid) return;
      // Só redesenha os controles se algo mudou (não fecha o seletor
      // na mão de quem está escolhendo o destinatário).
      var sig = cid + ':' + JSON.stringify(r);
      if (sig === loadParticipants._sig) return;
      loadParticipants._sig = sig;
      participants = r.participants || [];
      meIsOwner = !!r.meIsOwner;
      meIsParticipant = !!r.meIsParticipant;
      npcNames = r.npcNames || [];
      renderChatOpts();
    }).catch(function () {});
  }

  function sendChat(text) {
    if (sendingChat) return sendingChat; // clique duplo não duplica a mensagem
    if (!String(text || '').trim()) {
      return Promise.reject(new Error('Escreva uma mensagem antes de enviar.'));
    }
    var cid = campId();
    if (!cid) return Promise.reject(new Error('Entre numa campanha pra conversar com a mesa.'));
    var characterName = '';
    try {
      if (current && (current.campaignIds || []).includes(cid)) characterName = current.name;
    } catch (e) {}
    var payload = { campaignId: cid, text: text, characterName: characterName };
    if (chatTarget) payload.whisperTo = chatTarget;
    if (asNpc) {
      payload.asNpc = true;
      payload.npcName = npcNameEl ? npcNameEl.value.trim() : '';
      if (!payload.npcName) {
        return Promise.reject(new Error('Informe o nome do NPC pra falar como ele.'));
      }
    }
    sendingChat = api('/api/chat', payload)
      .then(function (r) { refresh(true); return r; })
      .then(function (r) { sendingChat = null; return r; },
        function (e) { sendingChat = null; throw e; });
    return sendingChat;
  }

  function openFull() {
    var cid = campId();
    var overlay = document.createElement('div');
    overlay.className = 'present-overlay rh-full-overlay';
    overlay.innerHTML = '<div class="present-card rh-full-card" role="dialog" aria-label="Histórico completo">' +
      '<div class="present-head"><b>🎲 Histórico completo' + (campName() ? ' — ' + esc(campName()) : '') + '</b>' +
      '<span style="flex:1"></span>' +
      '<button class="small ghost" id="rhFullClose">✕ Fechar</button></div>' +
      '<div class="rh-full-list"><p class="muted">Carregando...</p></div></div>';
    document.body.appendChild(overlay);
    overlay.querySelector('#rhFullClose').onclick = function () { overlay.remove(); };
    overlay.onclick = function (ev) { if (ev.target === overlay) overlay.remove(); };
    api('/api/rolls?limit=1000' + (cid ? '&campaignId=' + cid : ''))
      .then(function (r) {
        var list = overlay.querySelector('.rh-full-list');
        if (!list) return;
        var items = (r.rolls || []).slice().reverse();
        list.innerHTML = items.length ? items.map(function (x) { return itemHtml(x, false); }).join('')
          : '<p class="muted">Nenhuma rolagem ou mensagem ainda.</p>';
        list.scrollTop = list.scrollHeight;
      })
      .catch(function (e) {
        var list = overlay.querySelector('.rh-full-list');
        if (list) list.innerHTML = '<p class="err">' + esc(e.message) + '</p>';
      });
  }

  function render(rolls) {
    var visible = rolls.filter(function (r) { return r.id > clearedUpTo; });
    var name = campName();
    titleEl.textContent = name ? '· ' + name : '· todas';
    if (visible.length) {
      var top = visible[0];
      latestEl.textContent = top.kind === 'chat'
        ? (top.spell ? '✨ ' : top.whisper ? '🤫 ' : top.asNpc ? '🎭 ' : '💬 ') + who(top) + ': ' + top.text
        : top.total + ' · ' + top.characterName + ' · ' + top.label;
    } else latestEl.textContent = 'nenhuma ainda';
    var fresh = {}, now = Date.now();
    if (knownIds) visible.forEach(function (r) { if (!knownIds[r.id]) freshUntil[r.id] = now + 4000; });
    visible.forEach(function (r) { if (freshUntil[r.id] > now) fresh[r.id] = true; });
    var html = visible.length ? visible.map(function (r) {
      return itemHtml(r, fresh[r.id]);
    }).join('') : '<p class="muted rh-empty">Nenhuma rolagem ou mensagem ainda. Role algo na ficha ou escreva pra mesa.</p>';
    if (html !== lastListHtml) {
      var oldTop = listEl.scrollTop, oldHeight = listEl.scrollHeight;
      listEl.innerHTML = html;
      lastListHtml = html;
      // Item novo entra no topo: quem está lendo as antigas (rolado
      // pra baixo) mantém a posição; quem está no topo vê o novo.
      if (oldTop > 0) {
        listEl.scrollTop = oldTop + (listEl.scrollHeight - oldHeight);
      }
    }
    knownIds = {};
    rolls.forEach(function (r) { knownIds[r.id] = true; });
    if (Object.keys(fresh).length) {
      panel.classList.remove('rh-flash'); void panel.offsetWidth; panel.classList.add('rh-flash');
    }
    syncComposer();
  }

  function refresh(force) {
    if (!panel) build();
    if (!loggedIn()) { panel.classList.add('hidden'); panel.classList.remove('open'); document.body.classList.remove('has-history','history-open'); syncReserve(); return; }
    panel.classList.remove('hidden'); document.body.classList.add('has-history'); syncReserve();
    if (fetching && !force) return;
    fetching = true;
    var gen = ++refreshGen;
    syncClearedKey();
    var cid = campId();
    if (cid !== lastCampaign) {
      lastCampaign = cid; knownIds = null;
      chatTarget = ''; asNpc = false;
      if (npcCheckEl) { npcCheckEl.checked = false; npcNameEl.disabled = true; }
      loadParticipants(true);
    } else loadParticipants(false);
    api('/api/rolls' + (cid ? '?campaignId=' + cid : ''))
      .then(function (r) { if (gen === refreshGen) render(r.rolls || []); })
      .catch(function () {})
      .then(function () { if (gen === refreshGen) fetching = false; });
  }

  window.RollHistory = {
    refresh: function () { refresh(true); },
    sendChat: sendChat,
    openFull: openFull,
    // Seleção atual de sussurro/NPC (o composer do feed herda a mesma).
    chatState: function () {
      return { target: chatTarget, asNpc: asNpc,
        npcName: npcNameEl ? npcNameEl.value.trim() : '' };
    }
  };
  build();
  refresh(true);
  // Tempo real (Leva 3): rolagem/chat novo chega por SSE e atualiza na
  // hora; o poll vira reserva lenta (~30s) enquanto o SSE está vivo.
  window.addEventListener('codex-rt-roll', function () { refresh(false); });
  window.addEventListener('codex-rt-chat', function () { refresh(false); });
  var pollTick = 0;
  setInterval(function () {
    if (document.hidden) return;
    pollTick++;
    if (window.CodexRealtime && CodexRealtime.connected() && pollTick % 12) return;
    refresh(false);
  }, 2500);
})();
