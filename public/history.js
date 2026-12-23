// Histórico de rolagens SEMPRE VISÍVEL: painel fixo lateral no desktop,
// faixa/gaveta no celular (acima da bandeja, sem esconder a ficha).
// Consome o mesmo feed existente (/api/rolls) com polling leve enquanto logado.
(function () {
  var panel, listEl, titleEl, latestEl, toggleBtn;
  var knownIds = null;        // null = primeira carga (sem destaque)
  var freshUntil = {};        // id -> timestamp; destaque dura 4s mesmo com polling
  var clearedUpTo = 0;        // limpar só a vista local (sessionStorage)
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

  function build() {
    panel = document.createElement('aside');
    panel.id = 'rollHistory';
    panel.className = 'hidden';
    panel.setAttribute('aria-label', 'Histórico de rolagens');
    panel.innerHTML =
      '<div class="rh-head">' +
        '<button class="rh-toggle" id="rhToggle" aria-expanded="false" title="Abrir/fechar histórico">' +
          '<span class="rh-title">🎲 Rolagens</span><span class="rh-camp" id="rhCamp"></span>' +
          '<span class="rh-latest" id="rhLatest">nenhuma ainda</span><span class="rh-chev">▸</span>' +
        '</button>' +
        '<button class="small ghost rh-clear" id="rhClear" title="Limpar só a sua vista (não apaga do servidor)">Limpar vista</button>' +
      '</div>' +
      '<div class="rh-list" id="rhList"></div>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#rhList');
    titleEl = panel.querySelector('#rhCamp');
    latestEl = panel.querySelector('#rhLatest');
    toggleBtn = panel.querySelector('#rhToggle');
    toggleBtn.onclick = function () {
      var open = panel.classList.toggle('open');
      document.body.classList.toggle('history-open', open);
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    panel.querySelector('#rhClear').onclick = function (ev) {
      ev.stopPropagation();
      var first = listEl.querySelector('[data-roll-id]');
      clearedUpTo = first ? +first.dataset.rollId : clearedUpTo;
      try { sessionStorage.setItem('codex-history-cleared', String(clearedUpTo)); } catch (e) {}
      refresh(true);
    };
  }

  function render(rolls) {
    var visible = rolls.filter(function (r) { return r.id > clearedUpTo; });
    var name = campName();
    titleEl.textContent = name ? '· ' + name : '· todas';
    if (visible.length) {
      var top = visible[0];
      latestEl.textContent = top.total + ' · ' + top.characterName + ' · ' + top.label;
    } else latestEl.textContent = 'nenhuma ainda';
    var fresh = {}, now = Date.now();
    if (knownIds) visible.forEach(function (r) { if (!knownIds[r.id]) freshUntil[r.id] = now + 4000; });
    visible.forEach(function (r) { if (freshUntil[r.id] > now) fresh[r.id] = true; });
    listEl.innerHTML = visible.length ? visible.map(function (r) {
      var when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return '<div class="rh-item' + (fresh[r.id] ? ' rh-new' : '') + '" data-roll-id="' + r.id + '">' +
        '<span class="rh-total">' + r.total + '</span>' +
        '<span class="rh-body"><b>' + esc(r.characterName) + '</b> · ' + esc(r.label) +
        '<br><span class="muted">' + esc(r.detail) + ' = ' + r.total + ' · ' + when + '</span></span></div>';
    }).join('') : '<p class="muted rh-empty">Nenhuma rolagem ainda. Role algo na ficha ou na bandeja.</p>';
    knownIds = {};
    rolls.forEach(function (r) { knownIds[r.id] = true; });
    if (Object.keys(fresh).length) {
      panel.classList.remove('rh-flash'); void panel.offsetWidth; panel.classList.add('rh-flash');
    }
  }

  function refresh(force) {
    if (!panel) build();
    if (!loggedIn()) { panel.classList.add('hidden'); panel.classList.remove('open'); document.body.classList.remove('has-history','history-open'); return; }
    panel.classList.remove('hidden'); document.body.classList.add('has-history');
    if (fetching && !force) return;
    fetching = true;
    var cid = campId();
    if (cid !== lastCampaign) { lastCampaign = cid; knownIds = null; }
    api('/api/rolls' + (cid ? '?campaignId=' + cid : ''))
      .then(function (r) { render(r.rolls || []); })
      .catch(function () {})
      .then(function () { fetching = false; });
  }

  window.RollHistory = { refresh: function () { refresh(true); } };
  build();
  refresh(true);
  setInterval(function () { if (!document.hidden) refresh(false); }, 2500);
})();
