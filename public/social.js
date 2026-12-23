// CODEX — Perfil e conversas privadas (aba Conversas).
// Cada conta tem perfil (nome, foto, bio); conversa 1x1 e grupos de
// amizade. Só participantes leem — o servidor confere em toda rota.
// Poll leve (4s, aba visível) atualiza selo de não lidas e a conversa
// aberta sem redesenhar o que a pessoa está digitando.
(function () {
  'use strict';
  var chats = [], unreadTotal = 0, myProfile = null;
  var openChatId = null, openChat = null, lastMsgId = 0;
  var searchTimer = null, pollTimer = null, started = false;
  var groupPick = {}; // userId -> true (montando grupo novo)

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
    if (!b) return;
    b.textContent = unreadTotal > 99 ? '99+' : (unreadTotal || '');
    b.classList.toggle('hidden', !unreadTotal);
  }

  // ---------- Meu perfil ----------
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
      '<button type="button" class="small" id="socEditProfileBtn">✏️ Editar perfil</button>' +
      '<label class="btnlike small" style="cursor:pointer;margin:0">📷 ' +
      (myProfile.avatarUrl ? 'Trocar foto' : 'Foto do perfil') +
      '<input type="file" accept="image/*" class="hidden" id="socAvatarInput"></label>' +
      (myProfile.avatarUrl
        ? '<button type="button" class="small ghost" id="socAvatarRemove">Remover foto</button>' : '') +
      '</div><div id="socProfileForm"></div>' +
      '<div class="soc-frames"><h4>✨ Moldura do avatar</h4>' +
      '<p class="muted" style="margin:0 0 8px">Uma aura ao redor da sua foto, ' +
      'pra diferenciar e brincar. Aparece no perfil, nas conversas, nos grupos e na busca.</p>' +
      '<div class="soc-frame-grid">' + framesForMe().map(function (f) {
        var preview = Object.assign({}, myProfile, { frame: f.id });
        return '<button type="button" class="soc-frame-pick' +
          (f.epic ? ' soc-frame-pick-epic' : '') +
          ((myProfile.frame || '') === f.id ? ' on' : '') + '" data-soc-frame="' + f.id +
          '" title="' + esc(f.label) + '">' + avatarHtml(preview) +
          '<span>' + f.icon + ' ' + esc(f.label) + '</span></button>';
      }).join('') + '</div></div>' +
      '<div id="socDiscordBox" class="soc-discord-box">' +
      '<p class="muted" style="margin:0">🎮 Conferindo o vínculo com o Discord...</p></div>';
    el('socEditProfileBtn').onclick = showProfileForm;
    el('socAvatarInput').onchange = function () { uploadAvatar(this); };
    var rm = el('socAvatarRemove');
    if (rm) rm.onclick = removeAvatar;
    box.querySelectorAll('[data-soc-frame]').forEach(function (b) {
      b.onclick = function () { pickFrame(b.dataset.socFrame); };
    });
    renderDiscordBox();
  }
  async function pickFrame(frame) {
    if ((myProfile.frame || '') === frame) return;
    try {
      var r = await api('/api/social/profile', { frame: frame });
      myProfile = r.profile;
      renderMyProfile();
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
        '" data-soc-chat="' + c.id + '">' + chatAvatar(c) +
        '<span class="soc-chat-main"><span class="soc-chat-title">' + esc(c.title) +
        (c.kind === 'group' ? ' <span class="muted">(' + c.members.length + ')</span>' : '') + '</span>' +
        '<span class="soc-chat-preview">' + esc(preview) + '</span></span>' +
        '<span class="soc-chat-side"><span class="muted">' + whenText(c.updatedAt) + '</span>' +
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
    updateBadge();
    renderChatList();
    if (renderProfileToo) renderMyProfile();
    if (openChatId && !chats.some(function (c) { return c.id === openChatId; })) {
      closeConversation();
    }
  }

  // ---------- Conversa aberta ----------
  function messageHtml(m) {
    var mine = m.ownerId === me.id;
    var showAuthor = openChat && openChat.kind === 'group' && !mine;
    return '<div class="soc-msg' + (mine ? ' mine' : '') + '" data-msg-id="' + m.id + '">' +
      (showAuthor ? '<div class="soc-msg-author">' +
        avatarHtml(m.author, 'soc-avatar-mini') + ' ' + esc(m.author.displayName) + '</div>' : '') +
      '<div class="soc-msg-text">' + esc(m.text) + '</div>' +
      '<div class="soc-msg-when">' + whenText(m.at) + '</div></div>';
  }
  function renderConversationHead() {
    var head = el('socConvHead');
    if (!head || !openChat) return;
    var c = openChat;
    var sub = c.kind === 'group'
      ? c.members.map(function (m) { return m.displayName; }).join(', ')
      : (function () {
          var other = c.members.find(function (m) { return m.id !== me.id; });
          return other ? '@' + other.username + (other.online ? ' · online agora' : '') : '';
        })();
    head.innerHTML =
      '<button type="button" class="small ghost soc-back" id="socBack">← Conversas</button>' +
      chatAvatar(c) +
      '<div class="soc-conv-who"><b>' + esc(c.title) + '</b>' +
      '<div class="muted soc-conv-sub">' + esc(sub) + '</div></div>' +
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
  async function openConversation(chatId) {
    openChatId = chatId; lastMsgId = 0;
    var wrap = el('socLayout');
    if (wrap) wrap.classList.add('chat-open');
    var box = el('socMessages');
    if (box) box.innerHTML = '<p class="muted">Carregando conversa...</p>';
    try {
      var r = await api('/api/social/chats/messages?id=' + chatId);
      openChat = r.chat;
      renderConversationHead();
      box.innerHTML = r.messages.length
        ? r.messages.map(messageHtml).join('')
        : '<p class="muted">Nenhuma mensagem ainda. Diga oi!</p>';
      if (r.messages.length) lastMsgId = r.messages[r.messages.length - 1].id;
      scrollMessages();
      await api('/api/social/chats/read', { chatId: chatId }).catch(function () {});
      loadChats(false);
      var input = el('socComposerInput');
      if (input && window.innerWidth > 760) input.focus();
    } catch (e) {
      if (box) box.innerHTML = '<p class="err">' + esc(e.message) + '</p>';
    }
  }
  function closeConversation() {
    openChatId = null; openChat = null; lastMsgId = 0;
    var wrap = el('socLayout');
    if (wrap) wrap.classList.remove('chat-open');
    var manage = el('socGroupManageBox');
    if (manage) manage.innerHTML = '';
    renderChatList();
  }
  function scrollMessages() {
    var box = el('socMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }
  async function sendCurrent() {
    var input = el('socComposerInput');
    var text = input.value.trim();
    if (!text || !openChatId) return;
    input.value = '';
    try {
      var r = await api('/api/social/chats/message', { chatId: openChatId, text: text });
      appendMessages([r.message]);
      loadChats(false);
    } catch (e) {
      input.value = text;
      alert(e.message);
    }
    input.focus();
  }
  function appendMessages(msgs) {
    var box = el('socMessages');
    if (!box) return;
    var empty = box.querySelector('p.muted');
    if (empty && !box.querySelector('.soc-msg')) box.innerHTML = '';
    var nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    msgs.forEach(function (m) {
      if (m.id <= lastMsgId) return;
      lastMsgId = m.id;
      var div = document.createElement('div');
      div.innerHTML = messageHtml(m);
      box.appendChild(div.firstChild);
    });
    if (nearBottom) scrollMessages();
  }

  // ---------- Poll: não lidas + conversa aberta ----------
  async function poll() {
    if (!loggedIn() || document.hidden) return;
    try {
      await loadChats(false);
      if (openChatId) {
        var r = await api('/api/social/chats/messages?id=' + openChatId + '&after=' + lastMsgId);
        openChat = r.chat;
        if (r.messages.length) {
          appendMessages(r.messages);
          await api('/api/social/chats/read', { chatId: openChatId }).catch(function () {});
          loadChats(false);
        }
      }
    } catch (e) { /* sem rede: tenta no próximo ciclo */ }
  }

  function build() {
    var root = el('socialRoot');
    if (!root || root.dataset.built) return;
    root.dataset.built = '1';
    root.innerHTML =
      '<div class="card"><h2>💬 Conversas</h2>' +
      '<p class="muted">Seu perfil, conversas privadas com outros perfis e grupos de amizade. ' +
      'Só quem participa de uma conversa lê as mensagens dela.</p>' +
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
      '<div class="row soc-composer"><input id="socComposerInput" maxlength="2000" ' +
      'placeholder="Escreva uma mensagem..." enterkeyhint="send" autocomplete="off" style="flex:1">' +
      '<button type="button" id="socSend">Enviar</button></div></div></div>';
    el('socNewGroup').onclick = showGroupForm;
    el('socSend').onclick = sendCurrent;
    el('socComposerInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); sendCurrent(); }
    });
    el('socSearch').addEventListener('input', function () {
      clearTimeout(searchTimer);
      var q = this.value;
      searchTimer = setTimeout(function () { searchUsers(q); }, 300);
    });
  }

  // Pra aba ADM mostrar o avatar com a mesma moldura.
  window.avatarFrameHtml = avatarHtml;
  window.SocialPanel = {
    start: function () {
      build();
      if (!loggedIn()) return;
      loadChats(true).catch(function () {});
      searchUsers('');
      if (!started) {
        started = true;
        pollTimer = setInterval(poll, 4000);
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) poll();
        });
      }
    },
    open: function () {
      build();
      if (!loggedIn()) return;
      loadChats(true).catch(function () {});
      if (!el('socSearchResults').innerHTML) searchUsers('');
    }
  };
})();
