// CODEX — Perfil e conversas privadas: cada conta tem um perfil
// (nome de exibição, nick estilizado com letras especiais Unicode,
// foto/avatar e bio curta), perfis conversam 1x1
// e criam grupos de amizade. Segurança no servidor: só participantes
// leem/enviam numa conversa — nem o ADM entra numa conversa alheia
// (mesma regra da anotação privada e do sussurro).
'use strict';

const LIMITS = {
  displayName: 60, nick: 40, bio: 300, groupName: 80, message: 2000,
  groupMembers: 50, messagesPerChat: 1000, searchResults: 50
};
const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
// Nick estilizado: letras especiais Unicode são bem-vindas (negrito
// matemático, gótico, script, bolha, quadrado...), mas sem truque de
// layout — fora caracteres de controle, bidi/zero-width (que invertem
// ou escondem texto), quebras de linha e pilha de acentos combinantes
// (zalgo estoura a linha dos outros). Limite de 40 caracteres
// visíveis (code points, sem contar os combinantes de acento).
function sanitizeNick(v) {
  let s = String(v == null ? '' : v)
    .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // No máximo 2 combinantes seguidos (acento + riscado, por exemplo).
  s = s.replace(/([\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u0610-\u061A\u064B-\u065F\u20D0-\u20F0\uFE20-\uFE2F]{2})[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u0610-\u061A\u064B-\u065F\u20D0-\u20F0\uFE20-\uFE2F]+/g, '$1');
  const out = [];
  let visible = 0;
  for (const ch of s) {
    const combining = /[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u0610-\u061A\u064B-\u065F\u20D0-\u20F0\uFE20-\uFE2F]/.test(ch);
    if (!combining) {
      if (visible >= LIMITS.nick) break;
      visible++;
    } else if (!out.length) continue; // combinante solto no começo some
    out.push(ch);
  }
  return out.join('').trim();
}
// Nome que aparece pros outros: nick estilizado se tiver, senão o
// nome de exibição, senão o @login.
function shownName(user) {
  const p = ensureProfile(user);
  return p.nick || p.displayName || user.username;
}
const imageIdOk = v => /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(v || ''));
const err = (code, error) => ({ error, code });
// Molduras/auras do avatar: escolhidas no perfil, aparecem em todo
// lugar onde a foto aparece (perfil, conversas, grupos, busca, ADM).
// O desenho de cada uma é CSS (public/index.html, .frame-<id>).
const FRAMES = ['', 'dourada', 'neon', 'fogo', 'gelo', 'sombra', 'natureza', 'arcana'];
// Moldura épica exclusiva da conta ADM/Prometheus: não entra no
// seletor dos outros usuários e o servidor recusa/strip se uma conta
// comum tentar salvar ou já tiver esse valor gravado.
const ADMIN_FRAMES = ['prometeu'];
// Letra de fogo exclusiva da conta ADM/Prometheus: efeito animado
// nas letras do nick (CSS .nick-fire em public/index.html), só
// aparece no seletor dele e o servidor recusa/strip pros outros,
// igual à moldura épica.
const ADMIN_NICK_STYLES = ['fogo-prometeu'];
const nickStyleOk = (v, user) => {
  const style = String(v || '');
  return (user && user.isAdmin && ADMIN_NICK_STYLES.includes(style)) ? style : '';
};
function nickStyleOf(user) {
  return user ? ensureProfile(user).nickStyle : '';
}
const frameOk = (v, user) => {
  const frame = String(v || '');
  if (FRAMES.includes(frame)) return frame;
  if (user && user.isAdmin && ADMIN_FRAMES.includes(frame)) return frame;
  return '';
};
// Vínculo com o Discord guardado no perfil (só identidade pública:
// id, @usuário e nome; token nunca fica guardado).
function ensureDiscord(p) {
  const d = p.discord;
  if (!d || typeof d !== 'object' || !/^\d{5,25}$/.test(String(d.id || ''))) {
    p.discord = null;
    return null;
  }
  p.discord = {
    id: String(d.id),
    username: str(d.username, 60),
    globalName: str(d.globalName, 60),
    linkedAt: Number(d.linkedAt) || 0
  };
  return p.discord;
}

function ensureState(state) {
  if (!Array.isArray(state.socialChats)) state.socialChats = [];
  for (const chat of state.socialChats) {
    if (!Array.isArray(chat.memberIds)) chat.memberIds = [];
    if (!Array.isArray(chat.messages)) chat.messages = [];
    if (!chat.readAt || typeof chat.readAt !== 'object') chat.readAt = {};
  }
  return state.socialChats;
}
function ensureProfile(user) {
  if (!user.profile || typeof user.profile !== 'object') user.profile = {};
  const p = user.profile;
  p.displayName = str(p.displayName, LIMITS.displayName);
  p.nick = sanitizeNick(p.nick);
  p.bio = str(p.bio, LIMITS.bio);
  p.avatarId = imageIdOk(p.avatarId) ? p.avatarId : '';
  p.frame = frameOk(p.frame, user);
  p.nickStyle = nickStyleOk(p.nickStyle, user);
  ensureDiscord(p);
  return p;
}
// Perfil público dentro do site: nome, foto, bio e luzinha de online.
// Nunca leva senha, controle de rolagem nem dado de conta.
function publicProfile(user, isOnline) {
  const p = ensureProfile(user);
  return {
    id: user.id, username: user.username,
    displayName: p.displayName || user.username, nick: p.nick,
    nickStyle: p.nickStyle,
    bio: p.bio, avatarId: p.avatarId, frame: p.frame,
    avatarUrl: p.avatarId ? '/api/image/' + p.avatarId : '',
    discord: p.discord
      ? { username: p.discord.username, globalName: p.discord.globalName }
      : null,
    online: !!(isOnline && isOnline(user))
  };
}
function updateProfile(user, body) {
  const p = ensureProfile(user);
  if (body.displayName !== undefined) p.displayName = str(body.displayName, LIMITS.displayName);
  if (body.nick !== undefined) p.nick = sanitizeNick(body.nick);
  if (body.bio !== undefined) p.bio = str(body.bio, LIMITS.bio);
  if (body.frame !== undefined) p.frame = frameOk(body.frame, user);
  if (body.nickStyle !== undefined) p.nickStyle = nickStyleOk(body.nickStyle, user);
  return p;
}
function searchUsers(state, me, query, isOnline) {
  const q = str(query, 80).toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  return state.users
    .filter(u => u.id !== me.id)
    .filter(u => {
      if (!q) return true;
      const p = ensureProfile(u);
      // NFKD destila as letras especiais do nick (𝐏𝐫𝐨 -> Pro,
      // Ⓐ -> A) pra busca pelo nome comum continuar achando.
      const hay = (u.username + ' ' + p.displayName + ' ' + p.nick + ' ' + p.bio)
        .toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    })
    .sort((a, b) => {
      const ao = isOnline && isOnline(a) ? 0 : 1;
      const bo = isOnline && isOnline(b) ? 0 : 1;
      return ao - bo || a.username.localeCompare(b.username);
    })
    .slice(0, LIMITS.searchResults)
    .map(u => publicProfile(u, isOnline));
}

function findChat(state, chatId) {
  ensureState(state);
  return state.socialChats.find(c => c.id === Number(chatId)) || null;
}
function isMember(chat, user) {
  return !!chat && !!user && chat.memberIds.includes(user.id);
}
function unreadCount(chat, user) {
  const readAt = Number(chat.readAt[user.id]) || 0;
  return chat.messages.filter(m => m.ownerId !== user.id && m.at > readAt).length;
}
function chatTitle(state, chat, me) {
  if (chat.kind === 'group') return chat.name || 'Grupo de amizade';
  const otherId = chat.memberIds.find(id => id !== me.id);
  const other = state.users.find(u => u.id === otherId);
  return other ? shownName(other) : 'Conversa';
}
function messageView(state, m, isOnline) {
  const author = state.users.find(u => u.id === m.ownerId);
  return {
    id: m.id, ownerId: m.ownerId, text: m.text, at: m.at,
    author: author ? publicProfile(author, isOnline)
      : { id: m.ownerId, username: '?', displayName: 'Conta apagada', nick: '', nickStyle: '', bio: '', avatarId: '', avatarUrl: '', frame: '', discord: null, online: false }
  };
}
function chatSummary(state, chat, me, isOnline) {
  const last = chat.messages[chat.messages.length - 1] || null;
  return {
    id: chat.id, kind: chat.kind, name: chat.name || '',
    title: chatTitle(state, chat, me),
    ownerId: chat.ownerId || null, isOwner: chat.ownerId === me.id,
    memberIds: chat.memberIds.slice(),
    members: chat.memberIds
      .map(id => state.users.find(u => u.id === id))
      .filter(Boolean)
      .map(u => publicProfile(u, isOnline)),
    unread: unreadCount(chat, me),
    // Só o MEU marco de leitura (pra desenhar o divisor "novas
    // mensagens" no chat); o dos outros participantes não sai daqui.
    readAt: Number(chat.readAt[me.id]) || 0,
    lastMessage: last ? messageView(state, last, isOnline) : null,
    createdAt: chat.createdAt, updatedAt: chat.updatedAt
  };
}
function listChats(state, me, isOnline) {
  ensureState(state);
  const chats = state.socialChats
    .filter(c => isMember(c, me))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .map(c => chatSummary(state, c, me, isOnline));
  return { chats, unreadTotal: chats.reduce((n, c) => n + c.unread, 0) };
}
function getMessages(state, me, chatId, afterId, isOnline) {
  const chat = findChat(state, chatId);
  if (!chat) return err(404, 'Conversa não encontrada.');
  if (!isMember(chat, me)) return err(403, 'Só quem participa desta conversa pode ler as mensagens.');
  const after = Number(afterId) || 0;
  const msgs = after
    ? chat.messages.filter(m => m.id > after)
    : chat.messages.slice(-200);
  return {
    chat: chatSummary(state, chat, me, isOnline),
    messages: msgs.map(m => messageView(state, m, isOnline))
  };
}
function newChat(state, kind, name, ownerId, memberIds) {
  const now = Date.now();
  const chat = {
    id: state.seq++, kind, name: name || '', ownerId,
    memberIds: [...new Set(memberIds)], messages: [], readAt: {},
    createdAt: now, updatedAt: now
  };
  chat.memberIds.forEach(id => { chat.readAt[id] = now; });
  state.socialChats.push(chat);
  return chat;
}
function createDirect(state, me, userId, isOnline) {
  ensureState(state);
  const other = state.users.find(u => u.id === Number(userId));
  if (!other) return err(404, 'Usuário não encontrado.');
  if (other.id === me.id) return err(400, 'Você não precisa conversar consigo mesmo aqui.');
  let chat = state.socialChats.find(c => c.kind === 'direct' &&
    c.memberIds.length === 2 && c.memberIds.includes(me.id) && c.memberIds.includes(other.id));
  if (!chat) chat = newChat(state, 'direct', '', null, [me.id, other.id]);
  return { chat: chatSummary(state, chat, me, isOnline) };
}
function validMemberIds(state, ids, excludeId) {
  const out = [];
  for (const raw of Array.isArray(ids) ? ids : []) {
    const id = Number(raw);
    if (!id || id === excludeId || out.includes(id)) continue;
    if (state.users.some(u => u.id === id)) out.push(id);
  }
  return out;
}
function createGroup(state, me, body, isOnline) {
  ensureState(state);
  const name = str(body && body.name, LIMITS.groupName);
  if (!name) return err(400, 'Dê um nome pro grupo de amizade.');
  const others = validMemberIds(state, body && body.memberIds, me.id);
  if (!others.length) return err(400, 'Escolha pelo menos um amigo pro grupo.');
  if (others.length + 1 > LIMITS.groupMembers) {
    return err(400, 'Grupo cheio: no máximo ' + LIMITS.groupMembers + ' pessoas.');
  }
  const chat = newChat(state, 'group', name, me.id, [me.id, ...others]);
  return { chat: chatSummary(state, chat, me, isOnline) };
}
function sendMessage(state, me, chatId, text, isOnline) {
  const chat = findChat(state, chatId);
  if (!chat) return err(404, 'Conversa não encontrada.');
  if (!isMember(chat, me)) return err(403, 'Só quem participa desta conversa pode enviar mensagens.');
  const clean = str(text, LIMITS.message);
  if (!clean) return err(400, 'Escreva uma mensagem primeiro.');
  const msg = { id: state.seq++, ownerId: me.id, text: clean, at: Date.now() };
  chat.messages.push(msg);
  if (chat.messages.length > LIMITS.messagesPerChat) {
    chat.messages.splice(0, chat.messages.length - LIMITS.messagesPerChat);
  }
  chat.updatedAt = msg.at;
  chat.readAt[me.id] = msg.at;
  return { message: messageView(state, msg, isOnline), chat: chatSummary(state, chat, me, isOnline) };
}
function markRead(state, me, chatId) {
  const chat = findChat(state, chatId);
  if (!chat) return err(404, 'Conversa não encontrada.');
  if (!isMember(chat, me)) return err(403, 'Só quem participa desta conversa pode ler as mensagens.');
  chat.readAt[me.id] = Date.now();
  return { ok: true, unread: 0 };
}
// Grupo: qualquer membro adiciona amigos; só quem criou renomeia e
// remove membros; qualquer um sai (se o dono sai, o próximo vira dono;
// grupo vazio some). Conversa 1x1 não tem sair/remover.
function groupAction(state, me, body, isOnline) {
  const chat = findChat(state, body && body.chatId);
  if (!chat) return err(404, 'Conversa não encontrada.');
  if (!isMember(chat, me)) return err(403, 'Só quem participa desta conversa pode mexer nela.');
  if (chat.kind !== 'group') return err(400, 'Isso só vale pra grupo de amizade.');
  const action = String((body && body.action) || '');
  if (action === 'add') {
    const add = validMemberIds(state, body.userIds, null)
      .filter(id => !chat.memberIds.includes(id));
    if (!add.length) return err(400, 'Escolha alguém que ainda não está no grupo.');
    if (chat.memberIds.length + add.length > LIMITS.groupMembers) {
      return err(400, 'Grupo cheio: no máximo ' + LIMITS.groupMembers + ' pessoas.');
    }
    chat.memberIds.push(...add);
    add.forEach(id => { chat.readAt[id] = Date.now(); });
  } else if (action === 'remove') {
    if (chat.ownerId !== me.id) return err(403, 'Só quem criou o grupo remove membros.');
    const target = Number(body.userId);
    if (target === me.id) return err(400, 'Pra sair do grupo, use Sair do grupo.');
    if (!chat.memberIds.includes(target)) return err(404, 'Essa pessoa não está no grupo.');
    chat.memberIds = chat.memberIds.filter(id => id !== target);
    delete chat.readAt[target];
  } else if (action === 'leave') {
    chat.memberIds = chat.memberIds.filter(id => id !== me.id);
    delete chat.readAt[me.id];
    if (!chat.memberIds.length) {
      state.socialChats = state.socialChats.filter(c => c.id !== chat.id);
      return { ok: true, left: true, deleted: true };
    }
    if (chat.ownerId === me.id) chat.ownerId = chat.memberIds[0];
    chat.updatedAt = Date.now();
    return { ok: true, left: true };
  } else if (action === 'rename') {
    if (chat.ownerId !== me.id) return err(403, 'Só quem criou o grupo muda o nome dele.');
    const name = str(body.name, LIMITS.groupName);
    if (!name) return err(400, 'Dê um nome pro grupo de amizade.');
    chat.name = name;
  } else {
    return err(400, 'Ação desconhecida.');
  }
  chat.updatedAt = Date.now();
  return { chat: chatSummary(state, chat, me, isOnline) };
}
function avatarReferenced(state, imageId) {
  return state.users.some(u => ensureProfile(u).avatarId === imageId);
}
// Conta apagada (ADMIN_RESET): sai dos grupos, conversas 1x1 dela somem.
function purgeUser(state, userId) {
  ensureState(state);
  state.socialChats = state.socialChats.filter(c =>
    !(c.kind === 'direct' && c.memberIds.includes(userId)));
  for (const chat of state.socialChats) {
    chat.memberIds = chat.memberIds.filter(id => id !== userId);
    delete chat.readAt[userId];
    if (chat.ownerId === userId) chat.ownerId = chat.memberIds[0] || null;
  }
  state.socialChats = state.socialChats.filter(c => c.memberIds.length);
}

module.exports = {
  LIMITS, FRAMES, ADMIN_FRAMES, ADMIN_NICK_STYLES, sanitizeNick, shownName, nickStyleOf, ensureState, ensureProfile, publicProfile, updateProfile,
  searchUsers, listChats, getMessages, createDirect, createGroup,
  sendMessage, markRead, groupAction, avatarReferenced, purgeUser
};
