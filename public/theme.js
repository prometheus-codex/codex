// CODEX — temas prontos do site/app inteiro.
// A escolha fica no aparelho (localStorage): uma chave geral, que vale
// já na tela de login e evita piscar o tema errado, e uma chave por
// conta neste aparelho, reaplicada ao logar. Trocar o tema só muda
// data-theme no <html> (CSS em index.html) e avisa o mapa pra
// redesenhar o canvas — nenhum layout/dado é refeito.
(function () {
  'use strict';
  var THEMES = ['paper', 'parchment', 'comic', 'neon'];
  var META = { paper: '#eef1f3', parchment: '#d9bd8a', comic: '#ffd60a', neon: '#040714' };
  var current = THEMES.indexOf(document.documentElement.dataset.theme) >= 0
    ? document.documentElement.dataset.theme : 'comic';
  var account = '';

  function read(key) {
    try {
      var value = localStorage.getItem(key);
      return THEMES.indexOf(value) >= 0 ? value : '';
    } catch (e) { return ''; }
  }
  function save(key, theme) {
    try { localStorage.setItem(key, theme); } catch (e) { /* aparelho sem storage: vale na sessão */ }
  }
  function accountKey() { return account ? 'codexTheme:' + account.toLowerCase() : ''; }

  function apply(theme) {
    if (THEMES.indexOf(theme) < 0) theme = 'comic';
    current = theme;
    document.documentElement.dataset.theme = theme;
    var meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', META[theme]);
    document.querySelectorAll('[data-theme-option]').forEach(function (btn) {
      var on = btn.dataset.themeOption === theme;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    document.dispatchEvent(new CustomEvent('codex-theme-change', { detail: { theme: theme } }));
    return theme;
  }

  function set(theme) {
    apply(theme);
    save('codexTheme', current);
    if (accountKey()) save(accountKey(), current);
    var note = document.getElementById('themeSavedNote');
    if (note) note.textContent = account
      ? 'Tema salvo para a conta ' + account + ' neste aparelho.'
      : 'Tema salvo neste aparelho. Ao logar, ele também fica ligado à sua conta aqui.';
    return current;
  }

  // Ao logar: vale o tema daquela conta neste aparelho; sem escolha
  // da conta, fica o tema geral do aparelho (sem sobrescrever nada).
  function applyForAccount(username) {
    account = String(username || '');
    var saved = accountKey() ? read(accountKey()) : '';
    apply(saved || read('codexTheme') || current);
    return current;
  }

  function open() {
    var overlay = document.getElementById('settingsOverlay');
    if (!overlay) return;
    apply(current); // garante o ✓ no tema certo ao abrir
    overlay.classList.remove('hidden');
    // Avisa quem também mora nas Configurações (moldura do avatar,
    // em social.js) pra desenhar com o perfil/estado atual.
    document.dispatchEvent(new CustomEvent('codex-settings-open'));
    var selected = overlay.querySelector('[data-theme-option="' + current + '"]');
    if (selected) selected.focus();
  }
  function close() {
    var overlay = document.getElementById('settingsOverlay');
    if (overlay) overlay.classList.add('hidden');
  }
  function isOpen() {
    var overlay = document.getElementById('settingsOverlay');
    return !!overlay && !overlay.classList.contains('hidden');
  }

  document.querySelectorAll('[data-theme-option]').forEach(function (btn) {
    btn.addEventListener('click', function () { set(btn.dataset.themeOption); });
  });
  var overlay = document.getElementById('settingsOverlay');
  if (overlay) overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  // Esc fecha só as configurações, mesmo com mapa/gaveta abertos atrás.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !isOpen()) return;
    e.preventDefault(); e.stopPropagation();
    close();
  }, true);

  window.CodexTheme = {
    current: function () { return current; },
    set: set,
    applyForAccount: applyForAccount,
    open: open,
    close: close
  };
  window.openSettings = open;
  window.closeSettings = close;
  apply(current);
})();
