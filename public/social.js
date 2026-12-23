// CODEX — Perfil e conversas privadas (aba Conversas).
// Cada conta tem perfil (nome, foto, bio); conversa 1x1 e grupos de
// amizade. Só participantes leem — o servidor confere em toda rota.
// Poll leve (4s com a aba visível; 15s escondida, só pra notificar)
// atualiza selo de não lidas e a conversa aberta sem apagar o que a
// pessoa está digitando. Mensagem nova de outra pessoa avisa na tela
// (toast com foto/moldura, quem mandou e prévia), com som desligável
// e notificação do navegador/PWA quando a pessoa permite — tudo
// configurável na caixa 🔔 da aba, salvo por conta neste aparelho.
(function () {
  'use strict';
  var chats = [], unreadTotal = 0, myProfile = null;
  var openChatId = null, openChat = null, lastMsgId = 0;
  var openMessages = [], openReadAt = 0, pendingNew = 0;
  var drafts = {}; // chatId -> texto não enviado (não perde ao trocar)
  var searchTimer = null, pollTimer = null, started = false;
  var groupPick = {}; // userId -> true (montando grupo novo)
  // Detecção de mensagem nova: última mensagem conhecida por conversa.
  // A primeira carga só monta a base (não avisa do que já estava lá).
  var lastSeenByChat = {}, notifyReady = false;
  var baseTitle = document.title;

  // Molduras/auras do avatar (o desenho é CSS: .frame-<id>).
  var FRAMES = [
    { id: '', label: 'Sem moldura', icon: '⚪' },
    { id: 'dourada', label: 'Dourada', icon: '👑' },
    { id: 'neon', label: 'Neon', icon: '🌌' },
    { id: 'fogo', label: 'Fogo', icon: '🔥' },
    { id: 'gelo', label: 'Gelo', icon: '❄️' },
    { id: 'sombra', label: 'Sombra', icon: '🌑' },
    { id: 'natureza', label: 'Natureza', icon: '🌿' },
    { id: 'arcana', label: 'Arcana', icon: '🔮' }
  ];
  // Exclusiva da conta ADM/Prometheus: só entra no seletor dele.
  // O servidor também confere e recusa essa moldura para os outros.
  var ADMIN_FRAME = { id: 'prometeu', label: 'Chamas de Prometeu', icon: '🔥', epic: true };
  function framesForMe() {
    return (typeof me !== 'undefined' && me && me.isAdmin)
      ? FRAMES.concat([ADMIN_FRAME]) : FRAMES;
  }
  function el(id) { return document.getElementById(id); }
  function loggedIn() { return typeof me !== 'undefined' && !!me; }
  // Avatar sempre dentro da moldura escolhida (sem moldura = anel
  // simples do tema), pra aura aparecer em todo lugar igual.
  function avatarHtml(p, cls) {
    var name = (p && (p.displayName || p.username)) || '?';
    var frame = (p && p.frame) || '';
    var inner = (p && p.avatarUrl)
      ? '<img class="soc-avatar" src="' + esc(p.avatarUrl) +
        '" alt="Foto de ' + esc(name) + '" loading="lazy" decoding="async">'
      : '<span class="soc-avatar soc-avatar-initial" aria-hidden="true">' +
        esc(name.slice(0, 1).toUpperCase()) + '</span>';
    // A moldura épica ganha línguas de chama e faíscas de verdade
    // (camadas animadas no CSS), além do anel girando das outras.
    var epic = frame === 'prometeu'
      ? '<span class="prometeu-flames" aria-hidden="true">' +
        '<i></i><i></i><i></i><i></i><i></i><i></i>' +
        '<i></i><i></i><i></i><i></i><i></i><i></i></span>' +
        '<span class="prometeu-sparks" aria-hidden="true">' +
        '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'
      : '';
    return '<span class="soc-frame' + (frame ? ' frame-' + esc(frame) : '') +
      (cls ? ' ' + cls : '') + '">' + epic + inner + '</span>';
  }
  function discordBadge(p) {
    if (!p || !p.discord) return '';
    var who = p.discord.globalName || p.discord.username;
    return '<p class="soc-discord-badge">🎮 Discord: <b>' + esc(who) + '</b>' +
      (p.discord.username && p.discord.username !== who
        ? ' <span class="muted">@' + esc(p.discord.username) + '</span>' : '') + '</p>';
  }
  function onlineDot(p) {
    return p && p.online ? '<span class="soc-online" title="Online agora"></span>' : '';
  }
  function whenText(at) {
    if (!at) return '';
    var d = new Date(at), now = new Date();
    var hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return hm;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hm;
  }
  function updateBadge() {
    var b = el('socialTabBadge');
    if (b) {
      b.textContent = unreadTotal > 99 ? '99+' : (unreadTotal || '');
      b.classList.toggle('hidden', !unreadTotal);
      b.classList.toggle('soc-badge-pop', !!unreadTotal);
    }
    // Não lidas também no título da aba e no ícone do app instalado.
    document.title = unreadTotal
      ? '(' + (unreadTotal > 99 ? '99+' : unreadTotal) + ') ' + baseTitle
      : baseTitle;
    try {
      if (navigator.setAppBadge) {
        if (unreadTotal) navigator.setAppBadge(unreadTotal);
        else if (navigator.clearAppBadge) navigator.clearAppBadge();
      }
    } catch (e) { /* navegador sem selo de app: tudo bem */ }
  }

  // ---------- Notificação de mensagem ----------
  // Preferências por conta neste aparelho: aviso na tela, som e
  // notificação do navegador/PWA (esta só com permissão da pessoa).
  function notifyPrefs() {
    var prefs = { toast: true, sound: true, browser: false };
    try {
      var raw = localStorage.getItem('codexSocialNotify:' + (me && me.username));
      if (raw) Object.assign(prefs, JSON.parse(raw));
    } catch (e) { /* sem storage: vale o padrão */ }
    return prefs;
  }
  function saveNotifyPrefs(prefs) {
    try {
      localStorage.setItem('codexSocialNotify:' + (me && me.username),
        JSON.stringify(prefs));
    } catch (e) { /* idem */ }
  }
  function browserNotifyState() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission; // granted | denied | default
  }
  function renderNotifyBox() {
    var box = el('socNotifyBox');
    if (!box || !loggedIn()) return;
    var prefs = notifyPrefs(), state = browserNotifyState();
    var browserBtn = state === 'unsupported'
      ? '<span class="muted">Este navegador não mostra notificações.</span>'
      : state === 'denied'
        ? '<span class="muted">Notificações bloqueadas no navegador — ' +
          'libere nas permissões do site pra ativar.</span>'
        : '<button type="button" class="small' + (prefs.browser && state === 'granted' ? '' : ' ghost') +
          '" id="socNotifyBrowser">' + (prefs.browser && state === 'granted'
            ? '🔔 Notificação do navegador: ligada'
            : '🔕 Ativar notificação do navegador') + '</button>';
    var wasOpen = !!box.querySelector('details.fold[open]');
    box.innerHTML = '<details class="fold"' + (wasOpen ? ' open' : '') +
      '><summary>🔔 Notificações de mensagem</summary>' +
      '<p class="muted" style="margin:0 0 8px">Quando chegar mensagem e você não estiver olhando aquela conversa.</p>' +
      '<div class="soc-notify-opts">' +
      '<label class="soc-notify-opt"><input type="checkbox" id="socNotifyToast"' +
      (prefs.toast ? ' checked' : '') + '> Aviso na tela (quem mandou + prévia)</label>' +
      '<label class="soc-notify-opt"><input type="checkbox" id="socNotifySound"' +
      (prefs.sound ? ' checked' : '') + '> Som ao chegar mensagem</label>' +
      browserBtn + '</div></details>';
    el('socNotifyToast').onchange = function () {
      var p = notifyPrefs(); p.toast = this.checked; saveNotifyPrefs(p);
    };
    el('socNotifySound').onchange = function () {
      var p = notifyPrefs(); p.sound = this.checked; saveNotifyPrefs(p);
      if (this.checked) playNotifySound(); // confirma com o somzinho
    };
    var bb = el('socNotifyBrowser');
    if (bb) bb.onclick = async function () {
      var p = notifyPrefs();
      if (p.browser && Notification.permission === 'granted') {
        p.browser = false; saveNotifyPrefs(p); renderNotifyBox(); return;
      }
      try {
        var perm = await Notification.requestPermission();
        p.browser = perm === 'granted';
        saveNotifyPrefs(p);
        if (p.browser) showBrowserNotification(null, 'CODEX',
          'Notificações ligadas: você vai saber quando chegar mensagem.');
      } catch (e) { /* permissão negada/indisponível */ }
      renderNotifyBox();
    };
  }
  // Somzinho gerado no aparelho (sem arquivo): duas notinhas curtas.
  var audioCtx = null;
  function playNotifySound() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var t = audioCtx.currentTime;
      [880, 1318].forEach(function (freq, i) {
        var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.16, t + i * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.22);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(t + i * 0.12); osc.stop(t + i * 0.12 + 0.25);
      });
    } catch (e) { /* som é enfeite: nunca quebra o chat */ }
  }
  function toastBox() {
    var box = el('socToasts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'socToasts';
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    return box;
  }
  function goToChat(chatId) {
    var tabBtn = document.querySelector('.tabs button[data-tab="social"]');
    if (tabBtn) tabBtn.click();
    openConversation(chatId);
  }
  function showMessageToast(chat) {
    var last = chat.lastMessage;
    var box = toastBox();
    var old = box.querySelector('[data-soc-toast="' + chat.id + '"]');
    if (old) old.remove(); // mesma conversa: atualiza em vez de empilhar
    while (box.children.length >= 3) box.firstChild.remove();
    var toast = document.createElement('div');
    toast.className = 'soc-toast';
    toast.dataset.socToast = chat.id;
    toast.setAttribute('role', 'alert');
    var title = chat.kind === 'group'
      ? last.author.displayName + ' · ' + chat.title
      : last.author.displayName;
    toast.innerHTML = avatarHtml(last.author) +
      '<span class="soc-toast-main"><b>' + esc(title) + '</b>' +
      '<span class="soc-toast-preview">' + esc(last.text) + '</span></span>' +
      (chat.unread > 1 ? '<span class="join-badge">' + chat.unread + '</span>' : '') +
      '<button type="button" class="small ghost soc-toast-x" aria-label="Fechar aviso">✕</button>';
    toast.onclick = function () { toast.remove(); goToChat(chat.id); };
    toast.querySelector('.soc-toast-x').onclick = function (e) {
      e.stopPropagation(); toast.remove();
    };
    box.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 9000);
  }
  function showBrowserNotification(chat, title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opts = {
      body: body, icon: '/icon-192.png', badge: '/icon-192.png',
      tag: chat ? 'codex-chat-' + chat.id : 'codex-social',
      renotify: true, data: { chatId: chat ? chat.id : null }
    };
    var fallback = function () {
      try {
        var n = new Notification(title, opts);
        n.onclick = function () {
          window.focus(); n.close();
          if (chat) goToChat(chat.id);
        };
      } catch (e) { /* alguns navegadores só via service worker */ }
    };
    // PWA: pelo service worker a notificação aparece mesmo com a aba
    // em segundo plano; o clique volta pra cá (ver sw.js).
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready
        .then(function (reg) { return reg.showNotification(title, opts); })
        .catch(fallback);
    } else fallback();
  }
  // Estou olhando esta conversa agora? (aba Conversas aberta, página
  // visível e conversa na tela — no celular, lista aberta não conta.)
  function viewingChat(chatId) {
    if (document.hidden || openChatId !== chatId) return false;
    var tab = el('tab-social');
    if (!tab || tab.classList.contains('hidden')) return false;
    if (window.innerWidth <= 760) {
      var layout = el('socLayout');
      if (!layout || !layout.classList.contains('chat-open')) return false;
    }
    return true;
  }
  // Compara a lista nova com a base: mensagem de outra pessoa que eu
  // não estou vendo vira aviso (toast/som/navegador, conforme prefs).
  function detectNewMessages(list) {
    var fresh = [];
    list.forEach(function (c) {
      var last = c.lastMessage;
      var prevId = lastSeenByChat[c.id] || 0;
      if (last) lastSeenByChat[c.id] = Math.max(prevId, last.id);
      if (!notifyReady || !last || last.ownerId === me.id) return;
      if (last.id > prevId && c.unread > 0 && !viewingChat(c.id)) fresh.push(c);
    });
    // Conversa que saiu da lista (saiu do grupo etc.) sai da base.
    Object.keys(lastSeenByChat).forEach(function (id) {
      if (!list.some(function (c) { return c.id === Number(id); })) {
        delete lastSeenByChat[id];
      }
    });
    notifyReady = true;
    if (!fresh.length) return;
    var prefs = notifyPrefs();
    if (prefs.toast && !document.hidden) fresh.forEach(showMessageToast);
    if (prefs.sound) playNotifySound();
    if (prefs.browser && (document.hidden || !document.hasFocus())) fresh.forEach(function (c) {
      var last = c.lastMessage;
      showBrowserNotification(c,
        c.kind === 'group'
          ? last.author.displayName + ' · ' + c.title
          : last.author.displayName,
        last.text);
    });
  }

  // ---------- Meu perfil ----------
  // Seletor de moldura compartilhado: o mesmo desenho/prévia no
  // perfil (aba Conversas) e nas Configurações, salvando do mesmo
  // jeito (pickFrame -> /api/social/profile). A épica Chamas de
  // Prometeu só entra via framesForMe(), ou seja, só pro ADM — nos
  // dois lugares (e o servidor recusa pros outros de qualquer forma).
  function framePickerHtml(compact) {
    return '<div class="soc-frames">' + (compact ? '' :
      '<h4>✨ Moldura do avatar</h4>' +
      '<p class="muted" style="margin:0 0 8px">Aura ao redor da foto, no perfil, conversas, grupos e busca.</p>') +
      '<div class="soc-frame-grid">' + framesForMe().map(function (f) {
        var preview = Object.assign({}, myProfile, { frame: f.id });
        var on = (myProfile.frame || '') === f.id;
        return '<button type="button" class="soc-frame-pick' +
          (f.epic ? ' soc-frame-pick-epic' : '') +
          (on ? ' on' : '') + '" data-soc-frame="' + f.id +
          '" aria-pressed="' + (on ? 'true' : 'false') +
          '" title="' + esc(f.label) + '">' + avatarHtml(preview) +
          '<span>' + f.icon + ' ' + esc(f.label) + (on ? ' ✓' : '') + '</span></button>';
      }).join('') + '</div></div>';
  }
  function bindFramePicker(box) {
    box.querySelectorAll('[data-soc-frame]').forEach(function (b) {
      b.onclick = function () { pickFrame(b.dataset.socFrame); };
    });
  }
  // A escolha das molduras também nas Configurações (⚙️), além do
  // perfil. Sem login, só avisa; logado sem perfil carregado ainda,
  // busca uma vez e desenha. Não redesenha no poll, pra não trocar
  // o botão debaixo do dedo de quem está escolhendo.
  var settingsFramesLoading = false;
  function renderSettingsFrames() {
    var box = el('settingsFrames');
    if (!box) return;
    if (!loggedIn()) {
      box.innerHTML = '<div class="soc-frames"><h4>✨ Moldura do avatar</h4>' +
        '<p class="muted" style="margin:0">Entre na sua conta pra escolher a ' +
        'moldura/aura da sua foto de perfil.</p></div>';
      return;
    }
    if (!myProfile) {
      box.innerHTML = '<div class="soc-frames"><h4>✨ Moldura do avatar</h4>' +
        '<p class="muted" style="margin:0">Carregando seu perfil...</p></div>';
      if (!settingsFramesLoading) {
        settingsFramesLoading = true;
        loadChats(false).then(function () {
          settingsFramesLoading = false;
          renderSettingsFrames();
        }).catch(function () {
          settingsFramesLoading = false;
          var b = el('settingsFrames');
          if (b) b.innerHTML = '<div class="soc-frames"><h4>✨ Moldura do avatar</h4>' +
            '<p class="muted" style="margin:0">Não consegui carregar seu perfil agora. ' +
            'Feche e abra as Configurações pra tentar de novo.</p></div>';
        });
      }
      return;
    }
    box.innerHTML = framePickerHtml();
    bindFramePicker(box);
  }
  document.addEventListener('codex-settings-open', renderSettingsFrames);
  function renderMyProfile() {
    var box = el('socMyProfile');
    if (!box || !myProfile) return;
    box.innerHTML =
      '<div class="soc-profile-head">' + avatarHtml(myProfile, 'soc-avatar-big') +
      '<div class="soc-profile-who"><h3>' + esc(myProfile.displayName) + onlineDot(myProfile) + '</h3>' +
      '<p class="muted" style="margin:0">@' + esc(myProfile.username) + '</p>' +
      (myProfile.bio ? '<p style="margin:4px 0 0">' + esc(myProfile.bio) + '</p>'
        : '<p class="muted" style="margin:4px 0 0">Sem bio ainda. Conta quem você é na mesa.</p>') +
      discordBadge(myProfile) +
      '</div></div>' +
      '<div class="row" style="margin-top:10px">' +
      '<details class="gear-menu"><summary aria-label="Opções do perfil" title="Editar perfil e foto">⚙️</summary><div class="gear-pop">' +
      '<button type="button" class="small ghost" id="socEditProfileBtn">✏️ Editar perfil</button>' +
      '<label class="btnlike small" style="cursor:pointer">📷 ' +
      (myProfile.avatarUrl ? 'Trocar foto' : 'Foto do perfil') +
      '<input type="file" accept="image/*" class="hidden" id="socAvatarInput"></label>' +
      (myProfile.avatarUrl
        ? '<button type="button" class="small ghost" id="socAvatarRemove">Remover foto</button>' : '') +
      '</div></details></div><div id="socProfileForm"></div>' +
      '<details class="fold"><summary>✨ Moldura do avatar</summary>' +
      framePickerHtml(true) + '</details>' +
      '<details class="fold"><summary>🎮 Discord</summary>' +
      '<div id="socDiscordBox" class="soc-discord-box">' +
      '<p class="muted" style="margin:0">Conferindo o vínculo...</p></div></details>';
    el('socEditProfileBtn').onclick = showProfileForm;
    el('socAvatarInput').onchange = function () { uploadAvatar(this); };
    var rm = el('socAvatarRemove');
    if (rm) rm.onclick = removeAvatar;
    bindFramePicker(box);
    renderDiscordBox();
    renderSettingsFrames(); // Configurações acompanham o perfil
  }
  async function pickFrame(frame) {
    if ((myProfile.frame || '') === frame) return;
    try {
      var r = await api('/api/social/profile', { frame: frame });
      myProfile = r.profile;
      renderMyProfile();
      renderSettingsFrames();
      loadChats(false);
    } catch (e) { alert(e.message); }
  }
  // Caixa do Discord no perfil: vincular (importa foto e nome),
  // atualizar ou desvincular. Sem as variáveis no servidor, mostra
  // exatamente o que falta — o site funciona normal sem o vínculo.
  async function renderDiscordBox() {
    var box = el('socDiscordBox');
    if (!box) return;
    try {
      var st = await api('/api/social/discord');
      if (!el('socDiscordBox')) return;
      if (st.linked) {
        var who = st.linked.globalName || st.linked.username;
        box.innerHTML = '<h4>🎮 Discord vinculado</h4>' +
          '<p style="margin:0">Sua conta está ligada ao Discord de <b>' + esc(who) + '</b>' +
          (st.linked.username ? ' <span class="muted">@' + esc(st.linked.username) + '</span>' : '') +
          '. A foto e o nome foram importados pro perfil (dá pra editar quando quiser).</p>' +
          '<div class="row" style="margin-top:8px">' +
          '<a class="btnlike small" href="/api/discord/start">🔄 Atualizar foto e nome</a>' +
          '<button type="button" class="small ghost" id="socDiscordUnlink">Desvincular</button></div>';
        el('socDiscordUnlink').onclick = async function () {
          if (!confirm('Desvincular o Discord? A foto e o nome atuais ficam no perfil.')) return;
          try {
            var r = await api('/api/social/discord/unlink', {});
            myProfile = r.profile;
            renderMyProfile();
            loadChats(false);
          } catch (e) { alert(e.message); }
        };
      } else if (st.configured) {
        box.innerHTML = '<h4>🎮 Vincular Discord</h4>' +
          '<p style="margin:0">Ligue sua conta do Discord e a gente importa sua ' +
          'foto de perfil e seu nome de lá pra cá. Dá pra desvincular depois.</p>' +
          '<div class="row" style="margin-top:8px">' +
          '<a class="btnlike small" href="/api/discord/start">🎮 Vincular Discord</a></div>';
      } else {
        box.innerHTML = '<h4>🎮 Vincular Discord</h4>' +
          '<p style="margin:0">Quase lá: falta configurar o vínculo no servidor. ' +
          'Quem cuida do site precisa criar um app no portal do Discord e definir ' +
          'no Render as variáveis <b>' + st.missing.map(esc).join('</b> e <b>') + '</b>, ' +
          'cadastrando esta URI de retorno no app: <code>' + esc(st.redirectUri) + '</code>. ' +
          'Enquanto isso, o perfil funciona normal com foto enviada daqui mesmo.</p>';
      }
    } catch (e) {
      box.innerHTML = '<p class="muted" style="margin:0">🎮 Não consegui conferir o vínculo com o Discord agora.</p>';
    }
  }
  function showProfileForm() {
    var box = el('socProfileForm');
    box.innerHTML =
      '<label>Nome de exibição</label>' +
      '<input id="socDisplayName" maxlength="60" value="' + esc(myProfile.displayName) + '">' +
      '<label>Bio curta</label>' +
      '<textarea id="socBio" rows="2" maxlength="300" placeholder="Ex.: Paladino nas sextas, mestre aos sábados.">' +
      esc(myProfile.bio) + '</textarea>' +
      '<p class="err" id="socProfileErr"></p>' +
      '<div class="row"><button type="button" class="small" id="socProfileSave">Salvar perfil</button>' +
      '<button type="button" class="small ghost" id="socProfileCancel">Cancelar</button></div>';
    el('socProfileCancel').onclick = function () { box.innerHTML = ''; };
    el('socProfileSave').onclick = async function () {
      try {
        var r = await api('/api/social/profile', {
          displayName: el('socDisplayName').value, bio: el('socBio').value
        });
        myProfile = r.profile;
        renderMyProfile();
        loadChats(false);
      } catch (e) { el('socProfileErr').textContent = e.message; }
    };
    el('socDisplayName').focus();
  }
  async function uploadAvatar(input) {
    var file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    try {
      var image = await compressPortrait(file, { title: 'Foto do perfil' });
      if (!image) return; // cancelou no ajustador de proporção
      var r = await api('/api/social/profile/avatar', { image: image });
      myProfile = r.profile;
      renderMyProfile();
      loadChats(false);
    } catch (e) { alert(e.message); }
  }
  async function removeAvatar() {
    if (!confirm('Remover a foto do seu perfil?')) return;
    try {
      var r = await api('/api/social/profile/avatar', { image: null });
      myProfile = r.profile;
      renderMyProfile();
      loadChats(false);
    } catch (e) { alert(e.message); }
  }

  // ---------- Busca de usuários / perfil alheio ----------
  async function searchUsers(q) {
    var box = el('socSearchResults');
    if (!box) return;
    try {
      var r = await api('/api/social/users?q=' + encodeURIComponent(q || ''));
      if (!r.users.length) {
        box.innerHTML = '<p class="muted">Ninguém encontrado com esse nome.</p>';
        return;
      }
      box.innerHTML = r.users.map(function (u) {
        return '<div class="soc-user-row">' + avatarHtml(u) +
          '<div class="soc-user-who"><b>' + esc(u.displayName) + '</b>' + onlineDot(u) +
          '<span class="muted"> @' + esc(u.username) + '</span>' +
          (u.bio ? '<div class="muted soc-user-bio">' + esc(u.bio) + '</div>' : '') + '</div>' +
          '<button type="button" class="small ghost" data-soc-profile="' + u.id + '">Perfil</button>' +
          '<button type="button" class="small" data-soc-talk="' + u.id + '">💬 Conversar</button></div>';
      }).join('');
      box.querySelectorAll('[data-soc-talk]').forEach(function (b) {
        b.onclick = function () { startDirect(Number(b.dataset.socTalk)); };
      });
      box.querySelectorAll('[data-soc-profile]').forEach(function (b) {
        b.onclick = function () { showProfile(Number(b.dataset.socProfile)); };
      });
    } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
  }
  async function showProfile(userId) {
    var box = el('socProfileView');
    if (!box) return;
    try {
      var r = await api('/api/social/profile?id=' + userId);
      var p = r.profile;
      box.innerHTML = '<div class="card soc-profile-card"><div class="soc-profile-head">' +
        avatarHtml(p, 'soc-avatar-big') +
        '<div class="soc-profile-who"><h3>' + esc(p.displayName) + onlineDot(p) + '</h3>' +
        '<p class="muted" style="margin:0">@' + esc(p.username) +
        (p.online ? ' · online agora' : '') + '</p>' +
        (p.bio ? '<p style="margin:4px 0 0">' + esc(p.bio) + '</p>' : '') +
        discordBadge(p) +
        '</div></div><div class="row" style="margin-top:10px">' +
        (r.isMe ? '' : '<button type="button" class="small" id="socViewTalk">💬 Conversar</button>') +
        '<button type="button" class="small ghost" id="socViewClose">Fechar</button></div></div>';
      el('socViewClose').onclick = function () { box.innerHTML = ''; };
      var talk = el('socViewTalk');
      if (talk) talk.onclick = function () { box.innerHTML = ''; startDirect(p.id); };
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { alert(e.message); }
  }
  async function startDirect(userId) {
    try {
      var r = await api('/api/social/chats/direct', { userId: userId });
      await loadChats(false);
      openConversation(r.chat.id);
    } catch (e) { alert(e.message); }
  }

  // ---------- Grupo de amizade ----------
  async function showGroupForm() {
    var box = el('socGroupForm');
    groupPick = {};
    box.innerHTML = '<div class="card"><h3>👥 Novo grupo de amizade</h3>' +
      '<label>Nome do grupo</label><input id="socGroupName" maxlength="80" placeholder="Ex.: Mesa de sexta">' +
      '<label>Amigos no grupo</label><div id="socGroupPick"><p class="muted">Carregando usuários...</p></div>' +
      '<p class="err" id="socGroupErr"></p>' +
      '<div class="row"><button type="button" class="small" id="socGroupCreate">Criar grupo</button>' +
      '<button type="button" class="small ghost" id="socGroupCancel">Cancelar</button></div></div>';
    el('socGroupCancel').onclick = function () { box.innerHTML = ''; };
    el('socGroupCreate').onclick = async function () {
      var ids = Object.keys(groupPick).filter(function (k) { return groupPick[k]; }).map(Number);
      try {
        var r = await api('/api/social/chats/group', {
          name: el('socGroupName').value, memberIds: ids
        });
        box.innerHTML = '';
        await loadChats(false);
        openConversation(r.chat.id);
      } catch (e) { el('socGroupErr').textContent = e.message; }
    };
    try {
      var r = await api('/api/social/users?q=');
      var pick = el('socGroupPick');
      if (!pick) return;
      pick.innerHTML = r.users.length ? r.users.map(function (u) {
        return '<label class="soc-pick-row"><input type="checkbox" data-soc-pick="' + u.id + '">' +
          avatarHtml(u) + '<span><b>' + esc(u.displayName) + '</b>' + onlineDot(u) +
          ' <span class="muted">@' + esc(u.username) + '</span></span></label>';
      }).join('') : '<p class="muted">Ainda não há outras contas no site.</p>';
      pick.querySelectorAll('[data-soc-pick]').forEach(function (c) {
        c.onchange = function () { groupPick[c.dataset.socPick] = c.checked; };
      });
    } catch (e) { el('socGroupErr').textContent = e.message; }
    el('socGroupName').focus();
  }

  // ---------- Lista de conversas ----------
  function chatAvatar(chat) {
    if (chat.kind === 'group') {
      return '<span class="soc-avatar soc-avatar-initial" aria-hidden="true">👥</span>';
    }
    var other = chat.members.find(function (m) { return m.id !== me.id; }) || chat.members[0];
    return avatarHtml(other) + onlineDot(other);
  }
  function renderChatList() {
    var box = el('socChatList');
    if (!box) return;
    if (!chats.length) {
      box.innerHTML = '<p class="muted">Nenhuma conversa ainda. Busque um amigo acima e toque em Conversar, ou crie um grupo de amizade.</p>';
      return;
    }
    box.innerHTML = chats.map(function (c) {
      var last = c.lastMessage;
      var preview = last
        ? (last.ownerId === me.id ? 'Você: ' : (c.kind === 'group' ? last.author.displayName + ': ' : '')) + last.text
        : 'Sem mensagens ainda.';
      return '<button type="button" class="soc-chat-row' + (c.id === openChatId ? ' on' : '') +
        (c.unread ? ' has-unread' : '') +
        '" data-soc-chat="' + c.id + '">' + chatAvatar(c) +
        '<span class="soc-chat-main"><span class="soc-chat-title">' + esc(c.title) +
        (c.kind === 'group' ? ' <span class="muted">(' + c.members.length + ')</span>' : '') + '</span>' +
        '<span class="soc-chat-preview">' + esc(preview) + '</span></span>' +
        '<span class="soc-chat-side"><span class="' + (c.unread ? 'soc-chat-time-unread' : 'muted') + '">' + whenText(c.updatedAt) + '</span>' +
        (c.unread ? '<span class="join-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '') +
        '</span></button>';
    }).join('');
    box.querySelectorAll('[data-soc-chat]').forEach(function (b) {
      b.onclick = function () { openConversation(Number(b.dataset.socChat)); };
    });
  }
  async function loadChats(renderProfileToo) {
    if (!loggedIn()) return;
    var r = await api('/api/social/chats');
    chats = r.chats; unreadTotal = r.unreadTotal;
    if (r.me) myProfile = r.me;
    detectNewMessages(chats);
    updateBadge();
    renderChatList();
    if (renderProfileToo) renderMyProfile();
    if (openChatId && !chats.some(function (c) { return c.id === openChatId; })) {
      closeConversation();
    }
  }

  // ---------- Conversa aberta ----------
  function dayLabel(at) {
    var d = new Date(at), now = new Date();
    var yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return 'Hoje';
    if (d.toDateString() === yesterday.toDateString()) return 'Ontem';
    return d.toLocaleDateString('pt-BR',
      { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function sameGroup(a, b) {
    return a && b && a.ownerId === b.ownerId &&
      new Date(a.at).toDateString() === new Date(b.at).toDateString() &&
      Math.abs(b.at - a.at) <= 5 * 60 * 1000;
  }
  // Bolhas agrupadas: mensagens seguidas da mesma pessoa (até 5 min)
  // viram um bloco só — nome no começo (grupo), foto/moldura do autor
  // no fim do bloco, horário dentro da bolha, separador por dia e
  // divisor onde começam as que ainda não tinha lido.
  function renderMessages() {
    var box = el('socMessages');
    if (!box) return;
    if (!openMessages.length) {
      box.innerHTML = '<p class="muted soc-empty">Nenhuma mensagem ainda. Diga oi!</p>';
      return;
    }
    var html = '', lastDay = '', dividerDone = false;
    openMessages.forEach(function (m, i) {
      var prev = openMessages[i - 1], next = openMessages[i + 1];
      var day = new Date(m.at).toDateString();
      if (day !== lastDay) {
        html += '<div class="soc-day-sep"><span>' + esc(dayLabel(m.at)) + '</span></div>';
        lastDay = day;
      }
      if (!dividerDone && openReadAt && prev &&
          m.ownerId !== me.id && m.at > openReadAt) {
        html += '<div class="soc-unread-sep"><span>Novas mensagens</span></div>';
        dividerDone = true;
      }
      var mine = m.ownerId === me.id;
      var first = !sameGroup(prev, m), last = !sameGroup(m, next);
      var pos = first && last ? 'single' : first ? 'first' : last ? 'last' : 'mid';
      var showName = openChat && openChat.kind === 'group' && !mine && first;
      html += '<div class="soc-msg-row' + (mine ? ' mine' : '') + ' pos-' + pos +
        '" data-msg-id="' + m.id + '">' +
        (mine ? '' : '<span class="soc-msg-avatar">' +
          (last ? avatarHtml(m.author, 'soc-avatar-chat') : '') + '</span>') +
        '<div class="soc-msg' + (mine ? ' mine' : '') + '">' +
        (showName ? '<div class="soc-msg-author">' + esc(m.author.displayName) + '</div>' : '') +
        '<span class="soc-msg-text">' + esc(m.text) + '</span>' +
        '<span class="soc-msg-when">' +
        new Date(m.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) +
        '</span></div></div>';
    });
    box.innerHTML = html;
  }
  function nearBottom(box) {
    return box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  }
  function updateNewPill() {
    var pill = el('socNewPill');
    if (!pill) return;
    pill.textContent = '↓ ' + pendingNew +
      (pendingNew === 1 ? ' mensagem nova' : ' mensagens novas');
    pill.classList.toggle('hidden', !pendingNew);
  }
  var lastHeadSig = '';
  function renderConversationHead() {
    var head = el('socConvHead');
    if (!head || !openChat) return;
    var sig = JSON.stringify([openChat.id, openChat.title,
      openChat.members.map(function (m) {
        return [m.id, m.displayName, m.online, m.frame, m.avatarUrl];
      })]);
    if (sig === lastHeadSig && head.innerHTML) return;
    lastHeadSig = sig;
    var c = openChat;
    var sub = c.kind === 'group'
      ? c.members.length + (c.members.length === 1 ? ' pessoa' : ' pessoas') + ' · ' +
        c.members.map(function (m) { return m.displayName; }).join(', ')
      : (function () {
          var other = c.members.find(function (m) { return m.id !== me.id; });
          return other ? '@' + other.username +
            (other.online ? ' · 🟢 online agora' : ' · offline') : '';
        })();
    head.innerHTML =
      '<button type="button" class="small ghost soc-back" id="socBack">← Conversas</button>' +
      chatAvatar(c) +
      '<div class="soc-conv-who"><b>' + esc(c.title) + '</b>' +
      '<div class="muted soc-conv-sub" title="' + esc(sub) + '">' + esc(sub) + '</div></div>' +
      (c.kind === 'group'
        ? '<button type="button" class="small ghost" id="socGroupManage">👥 Grupo</button>' : '');
    el('socBack').onclick = closeConversation;
    var manage = el('socGroupManage');
    if (manage) manage.onclick = toggleGroupManage;
  }
  function toggleGroupManage() {
    var box = el('socGroupManageBox');
    if (!box || !openChat) return;
    if (box.innerHTML) { box.innerHTML = ''; return; }
    var c = openChat;
    box.innerHTML = '<div class="card soc-manage"><h3>👥 ' + esc(c.title) + '</h3>' +
      c.members.map(function (m) {
        return '<div class="soc-user-row">' + avatarHtml(m) +
          '<div class="soc-user-who"><b>' + esc(m.displayName) + '</b>' + onlineDot(m) +
          ' <span class="muted">@' + esc(m.username) + '</span>' +
          (m.id === c.ownerId ? ' <span class="muted">(criou o grupo)</span>' : '') + '</div>' +
          (c.isOwner && m.id !== me.id
            ? '<button type="button" class="small ghost" data-soc-remove="' + m.id + '">Remover</button>' : '') +
          '</div>';
      }).join('') +
      '<label>Adicionar amigo</label><div class="row">' +
      '<select id="socAddMember" style="flex:1"><option value="">Carregando...</option></select>' +
      '<button type="button" class="small" id="socAddMemberBtn">Adicionar</button></div>' +
      (c.isOwner
        ? '<label>Nome do grupo</label><div class="row">' +
          '<input id="socRename" maxlength="80" style="flex:1" value="' + esc(c.title) + '">' +
          '<button type="button" class="small ghost" id="socRenameBtn">Renomear</button></div>' : '') +
      '<p class="err" id="socManageErr"></p>' +
      '<div class="row"><button type="button" class="small ghost" id="socLeaveGroup">Sair do grupo</button></div></div>';
    box.querySelectorAll('[data-soc-remove]').forEach(function (b) {
      b.onclick = function () { groupAction({ action: 'remove', userId: Number(b.dataset.socRemove) }); };
    });
    el('socLeaveGroup').onclick = async function () {
      if (!confirm('Sair do grupo ' + c.title + '?')) return;
      try {
        await api('/api/social/chats/members', { chatId: c.id, action: 'leave' });
        closeConversation();
        loadChats(false);
      } catch (e) { el('socManageErr').textContent = e.message; }
    };
    var renameBtn = el('socRenameBtn');
    if (renameBtn) renameBtn.onclick = function () {
      groupAction({ action: 'rename', name: el('socRename').value });
    };
    el('socAddMemberBtn').onclick = function () {
      var id = Number(el('socAddMember').value);
      if (id) groupAction({ action: 'add', userIds: [id] });
    };
    api('/api/social/users?q=').then(function (r) {
      var sel = el('socAddMember');
      if (!sel) return;
      var outside = r.users.filter(function (u) {
        return !c.members.some(function (m) { return m.id === u.id; });
      });
      sel.innerHTML = outside.length
        ? outside.map(function (u) {
            return '<option value="' + u.id + '">' + esc(u.displayName) + ' (@' + esc(u.username) + ')</option>';
          }).join('')
        : '<option value="">Todo mundo já está no grupo</option>';
    }).catch(function () {});
  }
  async function groupAction(payload) {
    try {
      var r = await api('/api/social/chats/members',
        Object.assign({ chatId: openChatId }, payload));
      if (r.chat) openChat = r.chat;
      el('socGroupManageBox').innerHTML = '';
      renderConversationHead();
      loadChats(false);
    } catch (e) {
      var errBox = el('socManageErr');
      if (errBox) errBox.textContent = e.message; else alert(e.message);
    }
  }
  function saveDraft() {
    var input = el('socComposerInput');
    if (input && openChatId) drafts[openChatId] = input.value;
  }
  function restoreDraft() {
    var input = el('socComposerInput');
    if (!input) return;
    input.value = (openChatId && drafts[openChatId]) || '';
    growComposer(); updateSendBtn();
  }
  function growComposer() {
    var input = el('socComposerInput');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 132) + 'px';
  }
  function updateSendBtn() {
    var input = el('socComposerInput'), btn = el('socSend');
    if (btn) btn.disabled = !openChatId || !input || !input.value.trim();
  }
  async function openConversation(chatId) {
    saveDraft();
    openChatId = chatId; lastMsgId = 0; openMessages = []; pendingNew = 0; lastHeadSig = '';
    updateNewPill();
    var wrap = el('socLayout');
    if (wrap) wrap.classList.add('chat-open');
    var box = el('socMessages');
    if (box) box.innerHTML = '<p class="muted soc-empty">Carregando conversa...</p>';
    restoreDraft();
    try {
      var r = await api('/api/social/chats/messages?id=' + chatId);
      if (openChatId !== chatId) return; // trocou de conversa no caminho
      openChat = r.chat;
      openReadAt = r.chat.readAt || 0; // divisor de novas usa o marco de antes
      openMessages = r.messages;
      renderConversationHead();
      renderMessages();
      if (r.messages.length) {
        lastMsgId = r.messages[r.messages.length - 1].id;
        lastSeenByChat[chatId] = Math.max(lastSeenByChat[chatId] || 0, lastMsgId);
      }
      scrollMessages();
      await api('/api/social/chats/read', { chatId: chatId }).catch(function () {});
      loadChats(false);
      var input = el('socComposerInput');
      if (input && window.innerWidth > 760) input.focus();
    } catch (e) {
      if (box && openChatId === chatId) {
        box.innerHTML = '<p class="err">' + esc(e.message) + '</p>';
      }
    }
  }
  function closeConversation() {
    saveDraft();
    openChatId = null; openChat = null; lastMsgId = 0;
    openMessages = []; pendingNew = 0; updateNewPill();
    var wrap = el('socLayout');
    if (wrap) wrap.classList.remove('chat-open');
    var manage = el('socGroupManageBox');
    if (manage) manage.innerHTML = '';
    restoreDraft();
    renderChatList();
  }
  function markOpenRead() {
    if (!openChatId || !viewingChat(openChatId)) return;
    var chatId = openChatId;
    api('/api/social/chats/read', { chatId: chatId })
      .then(function () { loadChats(false); }).catch(function () {});
  }
  function scrollMessages(smooth) {
    var box = el('socMessages');
    if (!box) return;
    var hadPending = pendingNew > 0;
    pendingNew = 0; updateNewPill();
    if (hadPending) markOpenRead();
    if (smooth && box.scrollTo) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    else box.scrollTop = box.scrollHeight;
  }
  async function sendCurrent() {
    var input = el('socComposerInput');
    var text = input.value.trim();
    if (!text || !openChatId) return;
    var chatId = openChatId;
    input.value = ''; delete drafts[chatId];
    growComposer(); updateSendBtn();
    try {
      var r = await api('/api/social/chats/message', { chatId: chatId, text: text });
      if (openChatId === chatId) {
        appendMessages([r.message], true);
        scrollMessages(true);
      }
      loadChats(false);
    } catch (e) {
      if (openChatId === chatId) { input.value = text; growComposer(); updateSendBtn(); }
      else drafts[chatId] = text;
      alert(e.message);
    }
    input.focus();
  }
  // Novas mensagens entram reagrupando as bolhas. Se a pessoa rolou
  // pra cima lendo o histórico, não puxa a tela: mostra o botão
  // "↓ N mensagens novas" e só desce quando ela tocar (ou rolar).
  function appendMessages(msgs, forceScroll) {
    var box = el('socMessages');
    if (!box) return;
    var wasNear = nearBottom(box), oldTop = box.scrollTop, added = 0;
    msgs.forEach(function (m) {
      if (m.id <= lastMsgId) return;
      lastMsgId = m.id; added++;
      openMessages.push(m);
      if (openChatId) {
        lastSeenByChat[openChatId] =
          Math.max(lastSeenByChat[openChatId] || 0, m.id);
      }
    });
    if (!added) return;
    renderMessages();
    if (forceScroll || wasNear) scrollMessages();
    else {
      box.scrollTop = oldTop;
      pendingNew += added; updateNewPill();
    }
  }

  // ---------- Poll: não lidas + conversa aberta ----------
  // Visível: 4s. Escondida: continua a cada 15s só pra detectar e
  // notificar (sem marcar nada como lido com a aba em segundo plano).
  async function poll() {
    if (!loggedIn()) return;
    try {
      await loadChats(false);
      if (openChatId && !document.hidden) {
        var chatId = openChatId;
        var r = await api('/api/social/chats/messages?id=' + chatId + '&after=' + lastMsgId);
        if (openChatId !== chatId) return;
        openChat = r.chat;
        renderConversationHead();
        if (r.messages.length) {
          appendMessages(r.messages);
          if (viewingChat(chatId) && !pendingNew) {
            await api('/api/social/chats/read', { chatId: chatId }).catch(function () {});
            loadChats(false);
          }
        }
      }
    } catch (e) { /* sem rede: tenta no próximo ciclo */ }
    finally { schedulePoll(); }
  }
  function schedulePoll() {
    clearTimeout(pollTimer);
    // Com SSE vivo, mensagem nova avisa na hora (listener abaixo) e o
    // poll vira reserva; sem SSE, ritmo antigo.
    var rt = window.CodexRealtime && CodexRealtime.connected();
    pollTimer = setTimeout(poll, rt ? (document.hidden ? 30000 : 20000)
      : (document.hidden ? 15000 : 4000));
  }
  window.addEventListener('codex-rt-social', function () { poll(); });

  function build() {
    var root = el('socialRoot');
    if (!root || root.dataset.built) return;
    root.dataset.built = '1';
    root.innerHTML =
      '<div class="card"><h2>💬 Conversas</h2>' +
      '<p class="muted">Perfil, conversas privadas e grupos. Só quem participa lê.</p>' +
      '<div id="socNotifyBox" class="soc-notify-box"></div>' +
      '<div id="socMyProfile"></div></div>' +
      '<div class="card"><h3>🔎 Encontrar amigos</h3>' +
      '<div class="row"><input id="socSearch" type="search" inputmode="search" enterkeyhint="search" ' +
      'autocomplete="off" placeholder="Buscar por nome ou @login..." style="flex:1">' +
      '<button type="button" class="small" id="socNewGroup">👥 Novo grupo</button></div>' +
      '<div id="socProfileView"></div><div id="socGroupForm"></div>' +
      '<div id="socSearchResults" style="margin-top:8px"></div></div>' +
      '<div class="soc-layout" id="socLayout">' +
      '<div class="card soc-list-card"><h3>Suas conversas</h3><div id="socChatList"></div></div>' +
      '<div class="card soc-conv-card"><div id="socConvHead" class="soc-conv-head">' +
      '<p class="muted">Escolha uma conversa ao lado, ou busque um amigo pra começar.</p></div>' +
      '<div id="socGroupManageBox"></div>' +
      '<div id="socMessages" class="soc-messages" aria-live="polite"></div>' +
      '<div class="soc-new-pill-wrap"><button type="button" id="socNewPill" ' +
      'class="small soc-new-pill hidden"></button></div>' +
      '<div class="soc-composer">' +
      '<textarea id="socComposerInput" rows="1" maxlength="2000" ' +
      'placeholder="Escreva uma mensagem..." enterkeyhint="send" autocomplete="off"></textarea>' +
      '<button type="button" id="socSend" disabled>Enviar</button></div>' +
      '<p class="muted soc-composer-hint">Enter envia · Shift+Enter pula linha</p>' +
      '</div></div>';
    el('socNewGroup').onclick = showGroupForm;
    el('socSend').onclick = sendCurrent;
    el('socNewPill').onclick = function () { scrollMessages(true); };
    var input = el('socComposerInput');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault(); sendCurrent();
      }
    });
    input.addEventListener('input', function () {
      if (openChatId) drafts[openChatId] = input.value;
      growComposer(); updateSendBtn();
    });
    el('socMessages').addEventListener('scroll', function () {
      if (pendingNew && nearBottom(this)) {
        pendingNew = 0; updateNewPill(); markOpenRead();
      }
    });
    el('socSearch').addEventListener('input', function () {
      clearTimeout(searchTimer);
      var q = this.value;
      searchTimer = setTimeout(function () { searchUsers(q); }, 300);
    });
    renderNotifyBox();
  }

  renderSettingsFrames(); // estado inicial (antes do login: só o aviso)
  // Pra aba ADM mostrar o avatar com a mesma moldura.
  window.avatarFrameHtml = avatarHtml;
  window.SocialPanel = {
    start: function () {
      build();
      if (!loggedIn()) return;
      loadChats(true).catch(function () {});
      searchUsers('');
      renderNotifyBox();
      if (!started) {
        started = true;
        schedulePoll();
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) poll();
        });
        // Clique na notificação (service worker) abre a conversa certa.
        if (navigator.serviceWorker) {
          navigator.serviceWorker.addEventListener('message', function (e) {
            if (e.data && e.data.type === 'codex-open-chat' && e.data.chatId) {
              goToChat(e.data.chatId);
            }
          });
        }
      }
    },
    open: function () {
      build();
      if (!loggedIn()) return;
      renderNotifyBox();
      loadChats(true).catch(function () {});
      if (!el('socSearchResults').innerHTML) searchUsers('');
    }
  };
})();
