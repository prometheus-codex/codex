// Histórico de rolagens E CHAT sempre visível: painel fixo lateral no
// desktop, faixa/gaveta no celular (acima da bandeja, sem esconder a
// ficha). Mensagem e rolagem intercaladas por horário no mesmo fluxo
// (/api/rolls): muitas mensagens empurram as rolagens pra cima e a
// última sempre aparece na faixa. Campo de escrever no rodapé do
// painel e botão de abrir o histórico completo pra ler tudo.
(function () {
  var panel, listEl, titleEl, latestEl, toggleBtn, composerEl, inputEl, sendBtn;
  var knownIds = null;
  var freshUntil = {};
  var clearedUpTo = 0;
  var lastCampaign = undefined;
  var fetching = false;
  try { clearedUpTo = +sessionStorage.getItem('codex-history-cleared') || 0; } catch (e) {}

  function loggedIn() {
    var app = document.getElementById('app');
    return app && !app.classList.contains('hidden');
  }
  function campId() { try { return activeCampaign || null; } catch (e) { return null; } }
  function campName() {
    try {
      var c = (campaigns || []).find(function (x) { return x.id === activeCampaign; });
      return c ? c.name : null;
    } catch (e) { return null; }
  }
  function who(r) {
    return r.characterName
      ? r.characterName + (r.username && r.username !== r.characterName ? ' (' + r.username + ')' : '')
      : (r.username || 'alguém');
  }
  function itemHtml(r, fresh) {
    var when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (r.kind === 'chat') {
      return '<div class="rh-item rh-chat' + (fresh ? ' rh-new' : '') + '" data-roll-id="' + r.id + '">' +
        '<span class="rh-chat-icon" aria-hidden="true">💬</span>' +
        '<span class="rh-body"><b>' + esc(who(r)) + '</b> ' +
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
    toggleBtn.onclick = function () {
      var open = panel.classList.toggle('open');
      document.body.classList.toggle('history-open', open);
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      syncReserve();
    };
    panel.querySelector('#rhClear').onclick = function (ev) {
      ev.stopPropagation();
      var first = listEl.querySelector('[data-roll-id]');
      clearedUpTo = first ? +first.dataset.rollId : clearedUpTo;
      try { sessionStorage.setItem('codex-history-cleared', String(clearedUpTo)); } catch (e) {}
      refresh(true);
    };
    panel.querySelector('#rhFull').onclick = function (ev) {
      ev.stopPropagation();
      openFull();
    };
    composerEl.onsubmit = function (ev) {
      ev.preventDefault();
      sendChat(inputEl.value).then(function () { inputEl.value = ''; inputEl.focus(); })
        .catch(function (e) { alert(e.message); });
    };
  }

  function sendChat(text) {
    var cid = campId();
    if (!cid) return Promise.reject(new Error('Entre numa campanha pra conversar com a mesa.'));
    var characterName = '';
    try {
      if (current && (current.campaignIds || []).includes(cid)) characterName = current.name;
    } catch (e) {}
    return api('/api/chat', { campaignId: cid, text: text, characterName: characterName })
      .then(function (r) { refresh(true); return r; });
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
        ? '💬 ' + who(top) + ': ' + top.text
        : top.total + ' · ' + top.characterName + ' · ' + top.label;
    } else latestEl.textContent = 'nenhuma ainda';
    var fresh = {}, now = Date.now();
    if (knownIds) visible.forEach(function (r) { if (!knownIds[r.id]) freshUntil[r.id] = now + 4000; });
    visible.forEach(function (r) { if (freshUntil[r.id] > now) fresh[r.id] = true; });
    listEl.innerHTML = visible.length ? visible.map(function (r) {
      return itemHtml(r, fresh[r.id]);
    }).join('') : '<p class="muted rh-empty">Nenhuma rolagem ou mensagem ainda. Role algo na ficha ou escreva pra mesa.</p>';
    knownIds = {};
    rolls.forEach(function (r) { knownIds[r.id] = true; });
    if (Object.keys(fresh).length) {
      panel.classList.remove('rh-flash'); void panel.offsetWidth; panel.classList.add('rh-flash');
    }
    var cid = campId();
    inputEl.disabled = !cid;
    sendBtn.disabled = !cid;
    inputEl.placeholder = cid ? 'Escrever pra mesa...' : 'Entre numa campanha pra conversar';
  }

  function refresh(force) {
    if (!panel) build();
    if (!loggedIn()) { panel.classList.add('hidden'); panel.classList.remove('open'); document.body.classList.remove('has-history','history-open'); syncReserve(); return; }
    panel.classList.remove('hidden'); document.body.classList.add('has-history'); syncReserve();
    if (fetching && !force) return;
    fetching = true;
    var cid = campId();
    if (cid !== lastCampaign) { lastCampaign = cid; knownIds = null; }
    api('/api/rolls' + (cid ? '?campaignId=' + cid : ''))
      .then(function (r) { render(r.rolls || []); })
      .catch(function () {})
      .then(function () { fetching = false; });
  }

  window.RollHistory = {
    refresh: function () { refresh(true); },
    sendChat: sendChat,
    openFull: openFull
  };
  build();
  refresh(true);
  setInterval(function () { if (!document.hidden) refresh(false); }, 2500);
})();
