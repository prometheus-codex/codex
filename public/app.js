const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// Nick com efeito: 'fogo-prometeu' (exclusivo do ADM/Prometheus)
// desenha as letras em fogo animado onde o nick aparece; qualquer
// outro valor sai como texto comum escapado.
window.nickHtml = (name, style) => (style === 'fogo-prometeu' && name)
  ? `<span class="nick-fire" data-text="${esc(name)}">${esc(name)}</span>`
  : esc(name || '');
let me = null, characters = [], campaigns = [], current = null, activeCampaign = null, rollMode = 'normal';
let adminUsers = []; // aba ADM (só a conta admin recebe do servidor)
let adminCampaigns = []; // todas as campanhas do site (só ADM)
let adminServerTime = null; // relógio do servidor p/ "visto há X" sem erro de fuso
let openCampaignId = null; // pasta de campanha aberta (sala); null = só as pastas
let campNotes = null, campNoteKind = 'private', campNoteDrafts = {}, campNoteTimer = null;
let trueStrike = { armed: false, type: 'radiante', charId: null }; // Golpe Certeiro armado p/ próximo ataque+dano
const mod = s => Math.floor((s - 10) / 2);
const fmt = n => (n >= 0 ? '+' : '') + n;
// Retrato: hospedado no servidor (portraitId) ou base64 antigo (portrait).
window.portraitSrc = c => c && c.portraitId ? '/api/image/' + c.portraitId : (c && c.portrait) || '';
window.portraitImg = (c, cls) => {
  const src = portraitSrc(c);
  return src ? `<img class="${cls || 'portrait-img'}" src="${esc(src)}" alt="Retrato de ${esc(c.name)}" loading="lazy" decoding="async">`
    : `<span class="${cls || 'portrait-img'} portrait-initial" aria-hidden="true">${esc((c.name || '?').slice(0, 1).toUpperCase())}</span>`;
};
// Botão 📣 apresentar (pop-up pra mesa): HTML vem de present.js;
// o clique é delegado lá. Sem present.js, nenhum botão quebrado.
window.presentButtonHtml = opts =>
  window.PresentPanel ? PresentPanel.buttonHtml(opts) : '';
// Retrato no aparelho: abre o ajustador de proporção (padrão quadrada
// 1:1, até 512px, WebP/JPEG). Cancelar devolve null e nada é enviado.
async function compressPortrait(file, opts) {
  if (window.ImageRatio) {
    return ImageRatio.pick(file, Object.assign(
      { title: 'Retrato', defaultRatio: '1:1', maxSide: 512, quality: 0.82 }, opts || {}));
  }
  let bmp = null, img = null, srcW, srcH, draw;
  if (window.createImageBitmap) { try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; } }
  if (bmp) { srcW = bmp.width; srcH = bmp.height; draw = (ctx, sx, sy, s) => ctx.drawImage(bmp, sx, sy, s, s, 0, 0, 512, 512); }
  else {
    const url = URL.createObjectURL(file);
    img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    srcW = img.naturalWidth || img.width; srcH = img.naturalHeight || img.height;
    draw = (ctx, sx, sy, s) => ctx.drawImage(img, sx, sy, s, s, 0, 0, 512, 512);
  }
  const side = Math.min(srcW, srcH);
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  draw(cv.getContext('2d'), (srcW - side) / 2, (srcH - side) / 2, side);
  let blob = await new Promise(res => cv.toBlob(res, 'image/webp', 0.82));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.82));
  if (img) URL.revokeObjectURL(img.src);
  if (!blob) throw new Error('Não consegui preparar essa imagem.');
  const dataUrl = await new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob);
  });
  return { dataUrl, w: 512, h: 512, name: file.name };
}
window.compressPortrait = compressPortrait;
window.portraitUpload = async (id, input) => {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const image = await compressPortrait(file);
    if (!image) return; // cancelou no ajustador de proporção
    const r = current && current.npcSheet && current.id === id && window.GmPanel
      ? await GmPanel.portraitNpcSheet(current.npcCampaignId, id, image)
      : await api('/api/characters/portrait', { id, image });
    const ch = characters.find(x => x.id === id);
    if (ch) { ch.portraitId = r.portraitId; ch.portrait = ''; }
    if (current && current.id === id) { current.portraitId = r.portraitId; current.portrait = ''; }
    await refresh();
    if (current && current.id === id && window.__sheetBody) renderSheet();
  } catch (e) { alert(e.message); }
};
window.portraitRemove = async id => {
  if (!confirm('Remover a foto deste personagem?')) return;
  try {
    if (current && current.npcSheet && current.id === id && window.GmPanel) {
      await GmPanel.portraitNpcSheet(current.npcCampaignId, id, null);
    } else await api('/api/characters/portrait', { id, image: null });
    const ch = characters.find(x => x.id === id);
    if (ch) { ch.portraitId = ''; ch.portrait = ''; }
    if (current && current.id === id) { current.portraitId = ''; current.portrait = ''; }
    await refresh();
    if (current && current.id === id && window.__sheetBody) renderSheet();
  } catch (e) { alert(e.message); }
};

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) } : {});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || 'Erro ' + r.status);
    e.status = r.status; e.data = data;
    throw e;
  }
  return data;
}

// Presença: heartbeat leve a cada 8s com a aba aberta/visível — é o
// "estou aqui dentro" que acende a luzinha verde na aba ADM quase na
// hora. Interação recente (clique/tecla/toque/rolagem nos últimos 90s)
// vai marcada como active e é só isso que renova o Escudo do mestre;
// aba aberta e parada mantém a luz, mas o escudo tranca após 1h.
// Fechar/esconder a aba avisa o servidor (away) e a luz apaga em ~9s.
let lastInteraction = Date.now(), presenceTimer = null, lastHeartbeat = 0;
function sendHeartbeat(force) {
  if (!me || document.hidden) return;
  const now = Date.now();
  if (!force && now - lastHeartbeat < 3000) return;
  lastHeartbeat = now;
  api('/api/presence/heartbeat', { active: now - lastInteraction <= 90000 }).catch(() => {});
}
function sendPresenceAway() {
  if (!me) return;
  try {
    const blob = new Blob([JSON.stringify({ away: true })], { type: 'application/json' });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/presence/heartbeat', blob)) return;
  } catch (e) { /* cai no fetch abaixo */ }
  fetch('/api/presence/heartbeat', { method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json' }, body: '{"away":true}' }).catch(() => {});
}
function startPresence() {
  lastInteraction = Date.now();
  sendHeartbeat(true);
  if (presenceTimer) return;
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input', 'scroll'].forEach(ev =>
    addEventListener(ev, () => {
      const wasIdle = Date.now() - lastInteraction > 90000;
      lastInteraction = Date.now();
      if (wasIdle) sendHeartbeat();
    }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sendPresenceAway();
    else { lastInteraction = Date.now(); sendHeartbeat(true); }
  });
  addEventListener('pagehide', sendPresenceAway);
  addEventListener('pageshow', () => sendHeartbeat(true));
  presenceTimer = setInterval(() => sendHeartbeat(), 8000);
}

async function boot(retries) {
  try {
    const d = await api('/api/me');
    if (d.username) { me = d; showApp(); }
  } catch (e) {
    const left = retries == null ? 3 : retries;
    const err = $('authErr');
    if (err) err.textContent = 'Servidor acordando… tente de novo em alguns segundos' +
      (left > 0 ? ' (tentando de novo sozinho).' : '.');
    if (left > 0) setTimeout(() => boot(left - 1), 5000);
  }
}
async function auth(kind) {
  try {
    me = await api('/api/' + kind, { username: $('authUser').value.trim(), password: $('authPass').value });
    $('authErr').textContent = ''; showApp();
  } catch (e) { $('authErr').textContent = e.message; }
}
$('loginBtn').onclick = () => auth('login');
// Enter entra direto (celular: botão "ir" do teclado; PC: Enter).
['authUser', 'authPass'].forEach(id => $(id).addEventListener('keydown', e => {
  if (e.key === 'Enter') auth('login');
}));
// Atalhos de teclado (PC): Ctrl/Cmd+K busca na Biblioteca,
// Alt+1..5 troca de aba. Não rouba tecla de quem está digitando.
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    const b = document.querySelector('.tabs button[data-tab="library"]');
    if (b && !$('app').classList.contains('hidden')) { b.click(); setTimeout(() => $('libSearch').focus(), 60); }
    return;
  }
  if (e.altKey && !typing && /^[1-6]$/.test(e.key) && !$('app').classList.contains('hidden')) {
    const btns = [...document.querySelectorAll('.tabs button')].filter(b => !b.classList.contains('hidden'));
    const b = btns[Number(e.key) - 1];
    if (b) { e.preventDefault(); b.click(); }
  }
});
// Detalhes completos das classes (83 KB) sob demanda: não pesam na
// abertura/login; entram na Biblioteca, no avanço de nível ou em
// segundo plano quando o aparelho está ocioso depois de logar.
let classDetailsPromise = null;
window.loadClassDetails = () => {
  if (typeof CLASS_DETAILS !== 'undefined') return Promise.resolve();
  if (!classDetailsPromise) classDetailsPromise = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'class-details.js'; sc.onload = res; sc.onerror = res;
    document.head.appendChild(sc);
  }).then(() => { // índice de busca passa a achar habilidade de classe
    if (typeof LIB !== 'undefined') LIB.forEach(e => {
      if (e.cat === 'Classe' || e.cat === 'Subclasse') { e._ix = null; libIndex(e); }
    });
  });
  return classDetailsPromise;
};
$('registerBtn').onclick = () => auth('register');
$('logoutBtn').onclick = async () => { await api('/api/logout', {}); location.reload(); };


// ---------- Entrada na mesa: pedido, aprovação, banimento ----------
// Entrar pelo código vira pedido: o jogador fica "aguardando aprovação"
// e o mestre é notificado aqui no site (aviso + selo na aba Campanhas e
// na gaveta) pra permitir ou recusar no cartão Jogadores da mesa.
let membershipPrev = null, membershipTimer = null;
function campToast(text, actionLabel, action) {
  const box = $('campToasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'camp-toast'; el.setAttribute('role', 'alert');
  const span = document.createElement('span'); span.textContent = text;
  el.appendChild(span);
  if (actionLabel && action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'small'; b.textContent = actionLabel;
    b.onclick = () => { el.remove(); action(); };
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'small ghost'; x.textContent = '✕';
  x.setAttribute('aria-label', 'Fechar aviso');
  x.onclick = () => el.remove();
  el.appendChild(x);
  box.appendChild(el);
  setTimeout(() => el.remove(), 20000);
}
function pendingTotal(list) {
  return (list || []).reduce((n, c) => n + (c.isOwner ? (c.pendingCount || 0) : 0), 0);
}
function updateJoinBadges() {
  const total = pendingTotal(campaigns);
  const tab = $('campTabBadge');
  if (tab) { tab.textContent = total || ''; tab.classList.toggle('hidden', !total); }
  const open = campaigns.find(c => c.id === openCampaignId);
  const openPending = open && open.isOwner ? (open.pendingCount || 0) : 0;
  const drawerTab = $('drawerTabBadge');
  if (drawerTab) { drawerTab.textContent = openPending || '';
    drawerTab.classList.toggle('hidden', !openPending); }
  const nav = $('drawerMembersBadge');
  if (nav) { nav.textContent = openPending || '';
    nav.classList.toggle('hidden', !openPending); }
}
function membershipSnapshot(list) {
  const snap = {};
  for (const c of list || []) snap[c.id] = {
    status: c.status || 'member', name: c.name,
    pending: (c.pendingRequests || []).map(r => r.userId + ':' + r.username),
    members: (c.members || []).map(m => m.userId),
    banned: (c.bannedMembers || []).map(b => b.userId),
    memberCount: c.memberCount || 0 };
  return snap;
}
function membershipSignature(list) { return JSON.stringify(membershipSnapshot(list)); }
// Compara com o retrato anterior: avisa pedido novo pro mestre, e
// aprovado/recusado pro jogador. Sem retrato anterior, não avisa
// (o resumo inicial é feito no login).
function noteMembership(list, notify) {
  const snap = membershipSnapshot(list);
  if (notify && membershipPrev) {
    for (const c of list || []) {
      const prev = membershipPrev[c.id];
      if (c.isOwner && c.pendingRequests) {
        const before = new Set(prev ? prev.pending : []);
        for (const r of c.pendingRequests) {
          if (!before.has(r.userId + ':' + r.username)) {
            campToast('🔔 ' + (r.nick || r.username) + ' pediu pra entrar na mesa ' +
              c.name + '. Você permite?', 'Ver pedido', () => {
                const tabBtn = document.querySelector('.tabs button[data-tab="campaigns"]');
                if (tabBtn) tabBtn.click();
                enterCampaign(c.id);
                campaignDrawerJump('members');
              });
          }
        }
      }
      if (prev && prev.status === 'pending' && c.status === 'member') {
        campToast('✅ O mestre permitiu: você entrou na mesa ' + c.name + '.', 'Entrar', () => {
          const tabBtn = document.querySelector('.tabs button[data-tab="campaigns"]');
          if (tabBtn) tabBtn.click();
          enterCampaign(c.id);
        });
      } else if (prev && prev.status === 'pending' && c.status === 'denied') {
        campToast('🚫 O mestre recusou seu pedido pra entrar na mesa ' + c.name + '.');
      }
    }
  }
  membershipPrev = snap;
  updateJoinBadges();
}
async function pollMembership() {
  if (!me || document.hidden) return;
  try {
    const cp = await api('/api/campaigns');
    let list = cp.campaigns;
    // ADM acompanhando campanha alheia: ela não vem na lista dele e
    // não pode sumir da tela por causa do poll.
    if (openCampaignId && me.isAdmin && !list.some(c => c.id === openCampaignId)) {
      const open = campaigns.find(c => c.id === openCampaignId);
      if (open) list = list.concat([open]);
    }
    const changed = membershipSignature(list) !== membershipSignature(campaigns);
    noteMembership(list, true);
    if (!changed) return;
    const wasOpen = openCampaignId;
    campaigns = list;
    renderCampaigns();
    if (wasOpen && !campaigns.some(c => c.id === wasOpen)) {
      // Banido/removido (ou mesa apagada) com a mesa aberta: sai dela.
      exitCampaign();
      campToast('Você não está mais nesta mesa.');
    } else if (wasOpen) renderCampRoom();
    updateJoinBadges();
  } catch (e) { /* sem rede: tenta no próximo ciclo */ }
}
function startMembershipPoll() {
  if (membershipTimer) return;
  membershipTimer = setInterval(pollMembership, 8000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pollMembership();
  });
}
window.cancelJoinRequest = async id => {
  try { await api('/api/campaigns/join/cancel', { id }); await refresh(); }
  catch (e) { alert(e.message); }
};
function memberName(campId, userId) {
  const c = campaigns.find(x => x.id === campId) || {};
  const hit = [...(c.pendingRequests || []), ...(c.members || []),
    ...(c.bannedMembers || [])].find(x => x.userId === userId);
  return hit ? (hit.nick || hit.username) : 'Jogador';
}
window.campaignMemberAction = async (campId, userId, action) => {
  const username = memberName(campId, userId);
  try {
    await api('/api/campaigns/members', { campaignId: campId, userId, action });
    await refresh();
    if (action === 'approve') campToast('✅ ' + username + ' entrou na mesa.');
    if (action === 'deny') campToast('Pedido de ' + username + ' recusado.');
    if (action === 'unban') campToast(username + ' desbanido. Pra voltar, ele pede de novo pelo código e você aprova.');
  } catch (e) { alert(e.message); }
};
// Banir é bem escondido e opcional: pergunta de novo e exige escrever
// "aceitar" — o servidor confere a mesma palavra.
window.banCampaignMember = async (campId, userId) => {
  const username = memberName(campId, userId);
  if (!confirm('Quer realmente banir ' + username + ' desta mesa?\n\n' +
    'Ele perde o acesso na hora, as fichas dele desvinculam e o código ' +
    'não deixa ele pedir pra entrar de novo. Dá pra desbanir depois.')) return;
  const typed = prompt('Pra confirmar o banimento de ' + username +
    ', escreva exatamente: aceitar');
  if (typed === null) return;
  if (typed.trim().toLowerCase() !== 'aceitar') {
    alert('Banimento cancelado: era preciso escrever "aceitar".');
    return;
  }
  try {
    await api('/api/campaigns/members',
      { campaignId: campId, userId, action: 'ban', confirmText: typed });
    await refresh();
    campToast('🚫 ' + username + ' foi banido desta mesa.');
  } catch (e) { alert(e.message); }
};

// ---------- Divisão de sistema (logo ao entrar) ----------
// Ao logar, a primeira tela é a escolha: D&D 2024 (o site de sempre)
// ou Tormenta 20 (ficha/criação/biblioteca próprias em tormenta.js).
// Conta, campanhas, mapa e chat são compartilhados; trocar de sistema
// volta pra esta divisão (engrenagem do topo).
let codexSystem = null; // 'dnd' | 'tormenta20' | null (na divisão)
let dndStarted = false;
function showSystemGate() {
  codexSystem = null;
  $('authCard').classList.add('hidden');
  $('app').classList.add('hidden');
  if ($('tormentaApp')) $('tormentaApp').classList.add('hidden');
  if ($('systemGate')) $('systemGate').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');
  if ($('switchSystemBtn')) $('switchSystemBtn').classList.add('hidden');
  if ($('headerSub')) $('headerSub').textContent =
    'fichas, campanhas e rolagens de RPG';
  showTray(false);
  if (window.RollHistory) RollHistory.refresh();
  window.scrollTo(0, 0);
}
async function chooseSystem(system) {
  codexSystem = system;
  if ($('systemGate')) $('systemGate').classList.add('hidden');
  if ($('switchSystemBtn')) $('switchSystemBtn').classList.remove('hidden');
  if (system === 'tormenta20') {
    $('app').classList.add('hidden');
    if ($('tormentaApp')) $('tormentaApp').classList.remove('hidden');
    if ($('headerSub')) $('headerSub').textContent =
      'Tormenta 20 — fichas, campanhas e rolagens';
    showTray(false);
    await refresh(); // campanhas compartilhadas (lista p/ ficha e aba)
    if (window.TormentaPanel) TormentaPanel.open();
    if (window.RollHistory) RollHistory.refresh();
    window.scrollTo(0, 0);
    return;
  }
  if ($('tormentaApp')) $('tormentaApp').classList.add('hidden');
  $('app').classList.remove('hidden');
  if ($('headerSub')) $('headerSub').textContent =
    'fichas, campanhas e rolagens de D&D 2024';
  if (!dndStarted) {
    dndStarted = true;
    await refresh();
    const waiting = pendingTotal(campaigns);
    if (waiting) campToast('🔔 Você tem ' + waiting +
      ' pedido(s) de entrada aguardando na sua mesa. Abra a campanha e veja em Jogadores da mesa.');
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 2500));
    idle(() => loadClassDetails(), { timeout: 6000 });
  } else {
    await refresh();
  }
  if (window.RollHistory) RollHistory.refresh();
}
window.CodexSystem = {
  get current() { return codexSystem; },
  choose: chooseSystem,
  gate: showSystemGate,
  // Abrir campanha a partir do Tormenta 20: mapa/gaveta/chat são os
  // compartilhados; ao sair da campanha, volta pro Tormenta 20.
  openCampaign: id => {
    if ($('tormentaApp')) $('tormentaApp').classList.add('hidden');
    $('app').classList.remove('hidden');
    const tabBtn = document.querySelector('.tabs button[data-tab="campaigns"]');
    if (tabBtn) tabBtn.click();
    enterCampaign(id);
  },
  refreshCampaigns: async () => { await refresh(); }
};
async function showApp() {
  $('authCard').classList.add('hidden'); $('logoutBtn').classList.remove('hidden');
  $('who').innerHTML = nickHtml(
    (me.profile && (me.profile.nick || me.profile.displayName)) || me.username,
    me.profile && me.profile.nickStyle) + (me.isAdmin ? ' (admin)' : '');
  // Tema salvo pra esta conta neste aparelho (theme.js).
  if (window.CodexTheme) CodexTheme.applyForAccount(me.username);
  // Aba ADM só existe na tela da conta admin.
  if ($('adminTabBtn')) $('adminTabBtn').classList.toggle('hidden', !me.isAdmin);
  startPresence();
  if (me.isAdmin) startAdminPresence();
  startMembershipPoll();
  if (window.SocialPanel) SocialPanel.start();
  // Voltou do vínculo com o Discord: vai direto pro D&D (perfil fica
  // nas Conversas) sem parar na divisão.
  const discordBack = new URLSearchParams(location.search).get('discord');
  if (discordBack) {
    const msg = new URLSearchParams(location.search).get('msg');
    const semFoto = new URLSearchParams(location.search).get('foto') === '0';
    history.replaceState(null, '', location.pathname);
    await chooseSystem('dnd');
    const tabBtn = document.querySelector('.tabs button[data-tab="social"]');
    if (tabBtn) tabBtn.click();
    if (discordBack === 'ok') {
      campToast('🎮 Discord vinculado! ' + (semFoto
        ? 'O nome foi importado, mas a foto não veio — envie uma pelo perfil se quiser.'
        : 'Foto e nome importados pro seu perfil.'));
    } else if (discordBack === 'falta-config') {
      campToast('🎮 O vínculo com o Discord ainda não está configurado no servidor. Veja no seu perfil o que falta.');
    } else {
      campToast('🎮 ' + (msg || 'Não consegui vincular o Discord. Tente de novo pelo perfil.'));
    }
    return;
  }
  // Link de convite da campanha (?campanha=ID&convite=TOKEN):
  // resgata (jogador/espectador) e abre a campanha direto.
  const inviteParams = new URLSearchParams(location.search);
  const inviteToken = inviteParams.get('convite');
  const inviteCamp = parseInt(inviteParams.get('campanha') || '0', 10);
  if (inviteToken && inviteCamp) {
    history.replaceState(null, '', location.pathname);
    try {
      const r = await api('/api/campaign-plus',
        { campaignId: inviteCamp, action: 'invite.redeem', token: inviteToken });
      await chooseSystem('dnd');
      await refresh();
      if (window.CodexSystem) CodexSystem.openCampaign(inviteCamp);
      campToast(r.role === 'spectator'
        ? '👀 Você entrou como espectador da campanha.'
        : '🎲 Você entrou na campanha!');
    } catch (e) {
      showSystemGate();
      campToast('✉️ ' + e.message);
    }
    return;
  }
  showSystemGate();
}
async function refresh() {
  const c = await api('/api/characters'); characters = c.characters;
  $('charCount').textContent = me.isAdmin ? `(${characters.length}, sem limite)` : `(${characters.length}/5)`;
  $('charList').innerHTML = characters.length ? characters.map(ch => `
    <div class="card char-card" style="margin:0">${portraitImg(ch, 'portrait-img portrait-list')}
    <div class="char-card-body"><h3>${esc(ch.name)}</h3>
    <p class="muted">${esc(ch.className)}${ch.subclass ? ' · ' + esc(ch.subclass) : ''} nível ${ch.level} · ${esc(ch.species)} · CA ${ch.armorClass} · PV ${ch.hpCurrent}/${ch.hpMax}</p>
    <div class="row char-actions"><button class="small" onclick="openSheet(${ch.id})">Abrir ficha</button>
    <details class="gear-menu"><summary aria-label="Opções de ${esc(ch.name)}" title="Foto, mostrar pra mesa, backup e apagar">⚙️</summary><div class="gear-pop">
    <label class="btnlike small" style="cursor:pointer">📷 ${portraitSrc(ch) ? 'Trocar foto' : 'Enviar foto'}<input type="file" accept="image/*" class="hidden" onchange="portraitUpload(${ch.id}, this)"></label>
    ${portraitSrc(ch) ? `<button class="small ghost" onclick="portraitRemove(${ch.id})">Remover foto</button>
    ${presentButtonHtml({ characterId: ch.id, title: ch.name, label: '📣 Mostrar pra mesa' })}` : ''}
    <button class="small ghost" onclick="exportCharacterJson(${ch.id})" title="Baixar backup JSON desta ficha">⬇ Backup JSON</button>
    <button class="small ghost gear-danger" onclick="delChar(${ch.id})">Apagar personagem</button>
    </div></details></div></div></div>`).join('')
    : '<p class="muted">Nenhum personagem ainda. Crie pela criação guiada, do zero ou importando um PDF.</p>';
  const cp = await api('/api/campaigns'); campaigns = cp.campaigns;
  noteMembership(campaigns, false);
  renderCampaigns();
  if (openCampaignId) renderCampRoom();
  if (current) { const fresh = characters.find(x => x.id === current.id); if (fresh) { current = fresh; if (window.__sheetBody) renderSheet(); } else if (current.npcSheet && window.__sheetBody) renderSheet(); }
  if (window.SheetWindows) SheetWindows.refreshChips();
  if (window.renderTrayMacros) renderTrayMacros();
  if (me.isAdmin && $('tab-admin') && !$('tab-admin').classList.contains('hidden')) {
    loadAdminUsers().catch(() => {});
  }
}
window.delChar = async id => { if (confirm('Apagar este personagem? Isso libera espaço para outro.')) { await api('/api/characters/delete', { id }); if (window.SheetWindows) SheetWindows.close(id); if (current && current.id === id) { current = null; $('sheet').innerHTML = ''; showTray(false); } refresh(); } };

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('on')); b.classList.add('on');
  ['chars','campaigns','social','library','roller','admin'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
  if (b.dataset.tab === 'admin') loadAdminUsers().catch(e => alert(e.message));
  if (b.dataset.tab === 'social' && window.SocialPanel) SocialPanel.open();
});

// ---------- Criação (tela separada da lista) ----------
window.showCharCreate = () => {
  $('charsHome').classList.add('hidden');
  $('charCreate').classList.remove('hidden');
  $('charCreateForm').innerHTML = '';
  window.scrollTo(0, 0);
};
window.exitCharCreate = () => {
  $('charCreate').classList.add('hidden');
  $('charsHome').classList.remove('hidden');
  $('charCreateForm').innerHTML = '';
};
$('newCharBtn').onclick = () => showCharCreate();
$('charCreateBack').onclick = () => exitCharCreate();
// target: 'charCreateForm' na tela de novo personagem; 'modal' ao editar ficha.
function charForm(d, title, target, opts) {
  d = d || {};
  target = target || 'charCreateForm';
  opts = opts || {}; // opts.npcCampaignId: ficha completa de NPC na pasta do Escudo
  const ab = d.abilities || { str:10, dex:10, con:10, int:10, wis:10, cha:10 };
  $(target).innerHTML = `<div class="card"><h2>${title}</h2>
  <div class="grid g3">
    <div><label>Nome</label><input id="f_name" value="${esc(d.name||'')}"></div>
    <div><label>Classe</label><select id="f_class">${CLASSES.map(c=>`<option ${c===d.className?'selected':''}>${c}</option>`).join('')}</select></div>
    <div><label>Subclasse (3º nível)</label><input id="f_sub" value="${esc(d.subclass||'')}" placeholder="opcional"></div>
    <div><label>Espécie</label><select id="f_species">${(SPECIES.includes(d.species) || !d.species ? SPECIES : [d.species, ...SPECIES]).map(c=>`<option ${c===d.species?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
    <div><label>Antecedente</label><select id="f_bg">${BACKGROUNDS.map(c=>`<option ${c===d.background?'selected':''}>${c}</option>`).join('')}</select></div>
    <div><label>Nível</label><input id="f_level" type="number" min="1" max="20" value="${d.level||1}"></div>
    <div><label>Alinhamento</label><input id="f_align" value="${esc(d.alignment||'')}"></div>
    <div><label>CA</label><input id="f_ac" type="number" value="${d.armorClass||10}"></div>
    <div><label>PV atual / máximo</label><div class="row"><input id="f_hp" type="number" value="${d.hpCurrent||10}" style="flex:1"><input id="f_hpmax" type="number" value="${d.hpMax||10}" style="flex:1"></div></div>
    <div><label>Ataque de magia (vazio = automático)</label><input id="f_spellAtk" type="number" value="${d.spellStatsManual && d.spellAttackBonus!=null ? d.spellAttackBonus : ''}" placeholder="auto"></div>
    <div><label>CD de magia (vazio = automático)</label><input id="f_spellDc" type="number" value="${d.spellStatsManual && d.spellSaveDc!=null ? d.spellSaveDc : ''}" placeholder="auto"></div>
    <div><label>Talentos (separados por vírgula)</label><input id="f_feats" value="${esc((d.feats||[]).join(', '))}" placeholder="Alerta, Iniciado em Magia"></div>
  </div>
  <h3>Atributos</h3><div class="grid g3">${ABILITIES.map(([k,n])=>`<div><label>${n}</label><input id="f_${k}" type="number" min="1" max="30" value="${ab[k]}"></div>`).join('')}</div>
  <label>Notas</label><textarea id="f_notes" rows="3">${esc(d.notes||'')}</textarea>
  <p class="err" id="f_err"></p>
  <div class="row"><button id="f_choices" type="button" class="ghost">🧭 Escolhas da raça/classe</button><button id="f_save">Salvar personagem</button><button class="ghost" onclick="document.getElementById('${target}').innerHTML=''">Cancelar</button></div></div>`;
  $(target).scrollIntoView({ behavior: 'smooth' });
  let formChoices = Object.assign({}, d.choices || {});
  let formSkills = Object.assign({}, d.skills || {});
  let formLineage = d.lineage || '';
  const formFake = () => ({ species: $('f_species').value, className: $('f_class').value,
    subclass: $('f_sub').value.trim(), level: +$('f_level').value || 1,
    lineage: formLineage, choices: formChoices, skills: formSkills });
  const updateChoicesBtn = () => {
    const btn = $('f_choices'); if (!btn) return;
    const has = window.CODEX_CHOICES && dndSheetChoiceDefs(formFake()).length > 0;
    btn.disabled = !has;
    btn.textContent = has ? '🧭 Escolhas da raça/classe'
      : '🧭 Escolhas (sem escolhas neste nível)';
  };
  const openFormChoices = silent => {
    if (!window.CODEX_CHOICES) return false;
    const fake = formFake();
    const defs = dndSheetChoiceDefs(fake);
    if (!defs.length) {
      if (!silent) alert('Sem escolhas da raça/classe neste nível.');
      updateChoicesBtn();
      return false;
    }
    return CODEX_CHOICES.open({
      title: 'Escolhas de ' + fake.species + ' · ' + fake.className,
      subtitle: 'Aplicar guarda as escolhas neste formulário; salvar grava na ficha.',
      choices: defs,
      initial: dndSheetChoiceInitial(fake),
      onApply(values) {
        Object.entries(values).forEach(([key, value]) => {
          if (key === 'speciesLineage') formLineage = (value || [])[0] || '';
          else if (key === 'subclass') $('f_sub').value = (value || [])[0] || '';
          else if (key === 'expertise') {
            Object.keys(formSkills).forEach(name => {
              if (formSkills[name] >= 2 && !(value || []).includes(name)) formSkills[name] = 1;
            });
            (value || []).forEach(name => { formSkills[name] = 2; });
          } else formChoices[key] = value || [];
        });
        ['speciesSkill','primalKnowledge'].forEach(key => {
          (values[key] || []).forEach(name => {
            formSkills[name] = Math.max(1, formSkills[name] || 0);
          });
        });
        const feats = $('f_feats').value.split(',').map(s => s.trim()).filter(Boolean);
        [(values.speciesFeat || [])[0], (values.style || [])[0]].forEach(name => {
          if (name && !feats.includes(name)) feats.push(name);
        });
        $('f_feats').value = feats.join(', ');
      }
    });
  };
  $('f_choices').onclick = () => openFormChoices(false);
  updateChoicesBtn();
  ['f_class','f_species','f_level','f_sub'].forEach(id => {
    $(id).onchange = () => {
      if (id === 'f_class') formChoices = {};
      if (id === 'f_species') {
        formLineage = '';
        const extraSkill = (formChoices.speciesSkill || [])[0];
        if (extraSkill && formSkills[extraSkill] === 1) formSkills[extraSkill] = 0;
        const extraFeat = (formChoices.speciesFeat || [])[0];
        if (extraFeat) {
          $('f_feats').value = $('f_feats').value.split(',')
            .map(x => x.trim()).filter(x => x && x !== extraFeat).join(', ');
        }
        Object.keys(formChoices).filter(k => k.startsWith('species'))
          .forEach(k => delete formChoices[k]);
      }
      updateChoicesBtn();
      if (id !== 'f_sub') openFormChoices(true);
    };
  });
  let savingForm = false;
  $('f_save').onclick = async () => {
    if (savingForm) return;
    const numField = (id, label, min, max) => {
      const raw = $(id).value.trim(), v = Number(raw);
      return raw !== '' && Number.isFinite(v) && v >= min && v <= max
        ? v : (() => { throw new Error(label + ' precisa ser um número entre ' + min + ' e ' + max + '.'); })();
    };
    let level, armorClass, hpCurrent, hpMax, abilities;
    try {
      level = numField('f_level', 'Nível', 1, 20);
      if (!Number.isInteger(level)) throw new Error('Nível precisa ser inteiro (1 a 20).');
      armorClass = numField('f_ac', 'CA', 0, 30);
      hpMax = numField('f_hpmax', 'PV máximo', 1, 999);
      hpCurrent = numField('f_hp', 'PV atual', 0, 999);
      abilities = Object.fromEntries(ABILITIES.map(([k, label]) =>
        [k, numField('f_' + k, label, 1, 30)]));
    } catch (e) { $('f_err').textContent = e.message; return; }
    savingForm = true;
    const saveBtn = $('f_save'); if (saveBtn) saveBtn.disabled = true;
    const data = { name: $('f_name').value.trim(), className: $('f_class').value, subclass: $('f_sub').value.trim(),
      species: $('f_species').value, background: $('f_bg').value, level,
      alignment: $('f_align').value, armorClass, hpCurrent, hpMax,
      abilities,
      initiative: mod(+$('f_dex').value), notes: $('f_notes').value,
      spellAttackBonus: $('f_spellAtk').value === '' ? null : +$('f_spellAtk').value,
      spellSaveDc: $('f_spellDc').value === '' ? null : +$('f_spellDc').value,
      spellStatsManual: $('f_spellAtk').value !== '' || $('f_spellDc').value !== '',
      feats: $('f_feats').value.split(',').map(s => s.trim()).filter(Boolean),
      skills: formSkills, choices: formChoices, saveProficiencies: d.saveProficiencies || {}, featState: d.featState || {}, attacks: d.attacks || [], spells: d.spells || [], spellSlots: d.spellSlots, inventory: d.inventory || [], features: d.features || '',
      acMode: d.acMode, equippedArmor: d.equippedArmor, equippedShield: d.equippedShield, armorMagicBonus: d.armorMagicBonus, shieldMagicBonus: d.shieldMagicBonus, acBonus: d.acBonus, hpMode: d.hpMode,
      lineage: formLineage, speciesHomebrew: d.speciesHomebrew, speed: d.speed, portrait: d.portrait, portraitId: d.portraitId, gold: d.gold, conditions: d.conditions, exhaustion: d.exhaustion,
      concentration: d.concentration, deathSaves: d.deathSaves, adoradoPeloDestino: d.adoradoPeloDestino, plusD4: d.plusD4, sacredWeapon: d.sacredWeapon, starMark: d.starMark, hitDiceUsed: d.hitDiceUsed, resourceState: d.resourceState, inspiration: d.inspiration, macros: d.macros || [] };
    try {
      if (opts.npcCampaignId && window.GmPanel) {
        const r = opts.npcSheetId
          ? await GmPanel.updateNpcSheet(opts.npcCampaignId, opts.npcSheetId, data)
          : await GmPanel.createNpcSheet(opts.npcCampaignId, data);
        $(target).innerHTML = '';
        if (r.character && window.SheetWindows) SheetWindows.openData(r.character, { readonly: false });
        return;
      }
      const r = await api('/api/characters', { data, campaignId: activeCampaign });
      $(target).innerHTML = ''; exitCharCreate(); await refresh(); openSheet(r.id);
    } catch (e) { if ($('f_err')) $('f_err').textContent = e.message; }
    finally {
      savingForm = false;
      const b = $('f_save'); if (b) b.disabled = false;
    }
  };
}
$('newGuided').onclick = () => charForm({ abilities: { str:15, dex:14, con:13, int:12, wis:10, cha:8 }, hpCurrent: 12, hpMax: 12 }, 'Criação guiada — classe, espécie e antecedente');
$('newBlank').onclick = () => charForm({}, 'Novo personagem do zero');
$('pdfInput').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const buf = await file.arrayBuffer();
    let bin = ''; const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    const r = await api('/api/import-pdf', { base64: btoa(bin) });
    if (!r.draft) { alert(r.warning); charForm({}, 'Preencher manualmente'); return; }
    charForm(r.draft, 'Prévia do PDF importado — confira e corrija antes de salvar');
  } catch (err) { alert(err.message); }
};

// ---------- Ficha ----------
window.openSheet = id => { current = characters.find(c => c.id === id); showTray(!!current); restoreTray(); if (window.renderTrayMacros) renderTrayMacros(); renderSheet(); $('sheet').scrollIntoView({ behavior: 'smooth' }); };
async function saveCurrent() {
  if (!current || current.readonly) return;
  // Ficha completa de NPC salva na pasta da campanha (Escudo), não na conta.
  if (current.npcSheet && window.GmPanel) { await GmPanel.saveNpcSheet(current); return; }
  await api('/api/characters/update', { id: current.id, data: current });
}
// Salvar com aviso visível: se falhar (ex.: servidor dormindo), avisa
// e recarrega a ficha do servidor pra desfazer a mudança fantasma,
// em vez de fingir que salvou. Devolve true/false.
async function saveOrAlert() {
  try { await saveCurrent(); return true; }
  catch (e) {
    alert('Não salvou: ' + e.message +
      '\nO servidor pode estar acordando — confira a ficha e tente de novo.');
    try { await refresh(); } catch (e2) { /* servidor ainda fora */ }
    if (window.__sheetBody && current) renderSheet();
    return false;
  }
}
window.saveOrAlert = saveOrAlert;
// Rejeição sem catch em qualquer handler vira aviso discreto (no
// máximo um a cada 10s), nunca silêncio nem spam de alert.
let lastUnhandledToast = 0;
window.addEventListener('unhandledrejection', ev => {
  const now = Date.now();
  if (now - lastUnhandledToast < 10000) return;
  lastUnhandledToast = now;
  const msg = 'Algo não carregou ou não salvou — o servidor pode estar acordando. Tente de novo.';
  if (typeof campToast === 'function' && $('campToasts')) campToast('⚠️ ' + msg);
  else console.warn(msg, ev && ev.reason);
});
// 1: inputs da ficha são buscados no corpo da janela focada, nunca
// numa cópia velha fora dela.
function sheetEl(id) {
  const body = window.__sheetBody;
  return (body && body.querySelector('#' + id)) || $(id);
}

// ---------- Acordeão da ficha (estado por personagem, na sessão) ----------
const SECTION_DEFAULTS_MOBILE = { atributos:false, pericias:true, combate:true, magias:false, inventario:false, talentos:false, notas:false };
function sectionState(charId) {
  try { const raw = sessionStorage.getItem('codex-sections-' + charId); if (raw) return JSON.parse(raw); } catch (e) {}
  const mobile = window.matchMedia('(max-width:640px)').matches;
  return mobile ? { ...SECTION_DEFAULTS_MOBILE }
    : { atributos:true, pericias:true, combate:true, magias:true, inventario:true, talentos:true, notas:true };
}
function accSection(state, id, title, hint, bodyHtml) {
  const open = !!state[id];
  return `<div class="acc${open ? ' open' : ''}" data-section="${id}">
    <button type="button" class="acc-head" aria-expanded="${open}" onclick="toggleSection('${id}')">
      <span class="chev">▸</span><span>${title}</span>${hint ? `<span class="hint">${hint}</span>` : ''}
    </button>
    <div class="acc-body">${bodyHtml}</div></div>`;
}
window.toggleSection = id => {
  const el = (window.__sheetBody || document)
    .querySelector(`.acc[data-section="${id}"]`);
  if (!el || !current) return;
  const open = el.classList.toggle('open');
  el.querySelector('.acc-head').setAttribute('aria-expanded', open);
  const state = sectionState(current.id); state[id] = open;
  try { sessionStorage.setItem('codex-sections-' + current.id, JSON.stringify(state)); } catch (e) {}
};
// ---------- Bandeja de dados em gaveta dupla ----------
// A barra do resultado fica sempre à mostra; as abinhas abrem/fecham
// as duas gavetas (🎲 Rolagem: modo + expressão livre; ★ Macros:
// favoritas), uma aberta por vez. Tocar na gaveta já aberta fecha as
// duas e a bandeja encolhe pra só a barra. A escolha fica lembrada
// neste aparelho (localStorage) — primeira vez, a de rolagem nasce
// aberta pra nada do que já existia sumir de repente. A altura real
// segue medida em history.js (--tray-h): abrir/fechar ajusta a
// reserva de espaço sozinho, sem sobrepor a ficha.
let trayDrawer = 'roll';
try {
  const savedDrawer = localStorage.getItem('codex-tray-drawer');
  if (['roll', 'macros', 'none'].includes(savedDrawer)) trayDrawer = savedDrawer;
} catch (e) { /* aparelho sem storage: vale na sessão */ }
function applyTrayDrawer() {
  document.querySelectorAll('.tray-tab').forEach(tab => {
    const open = tab.dataset.drawer === trayDrawer;
    tab.setAttribute('aria-expanded', open ? 'true' : 'false');
    const drawer = $(tab.getAttribute('aria-controls'));
    if (drawer) drawer.hidden = !open;
  });
}
window.setTrayDrawer = name => {
  trayDrawer = trayDrawer === name ? 'none' : name;
  try { localStorage.setItem('codex-tray-drawer', trayDrawer); } catch (e) {}
  applyTrayDrawer();
  // Macros sempre fresquinhas ao abrir (personagem/conta podem ter mudado).
  if (trayDrawer === 'macros' && window.renderTrayMacros) renderTrayMacros();
};
// Esc dentro da bandeja fecha as gavetas e devolve o foco à abinha.
$('diceTray').addEventListener('keydown', e => {
  if (e.key !== 'Escape' || trayDrawer === 'none') return;
  const tab = document.querySelector('.tray-tab[data-drawer="' + trayDrawer + '"]');
  setTrayDrawer(trayDrawer);
  if (tab) tab.focus();
});
applyTrayDrawer();
window.setRollMode = m => {
  rollMode = m;
  document.querySelectorAll('#trayModes button').forEach(b => {
    const on = b.dataset.mode === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  // Selo na abinha: Vantagem/Desvantagem ligada aparece mesmo com a
  // gaveta fechada, pra ninguém rolar com o modo esquecido.
  const badge = $('trayModeBadge');
  if (badge) {
    badge.dataset.mode = m;
    badge.textContent = m === 'adv' ? 'Vantagem' : m === 'dis' ? 'Desvantagem' : '';
    badge.classList.toggle('on', m !== 'normal');
  }
};
function showTray(show) {
  $('diceTray').classList.toggle('hidden', !show);
  document.body.classList.toggle('has-tray', !!show);
}
function updateTray(roll, crit, fumble) {
  const t = $('trayTotal');
  t.textContent = roll.total;
  const burst = $('trayBurst');
  burst.className = crit ? 'crit' : fumble ? 'fumble' : '';
  $('trayPow').textContent = crit ? 'POW!' : 'OPS!';
  burst.classList.remove('pop'); void burst.offsetWidth; burst.classList.add('pop');
  $('trayLabel').textContent = roll.label + (current ? ' · ' + current.name : '');
  $('trayDetail').textContent = roll.detail + ' = ' + roll.total;
  try { sessionStorage.setItem('codex-last-roll', JSON.stringify({ roll, crit: !!crit, fumble: !!fumble })); } catch (e) {}
}
function restoreTray() {
  try {
    const raw = sessionStorage.getItem('codex-last-roll');
    if (raw) { const d = JSON.parse(raw); updateTray(d.roll, d.crit, d.fumble); }
  } catch (e) {}
}


// ---------- Golpe Certeiro (True Strike) junto da arma equipada ----------
const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\(.*\)\s*$/, '').trim();
function hasTrueStrike(c) {
  return (c.spells || []).some(sp => sp.level === 0 && ['golpe certeiro', 'true strike'].includes(normName(sp.name)));
}
function castAbilityOf(c) {
  // Atributo de conjuração da classe; sem classe conjuradora (ex.: Iniciado
  // em Magia), usa o maior atributo mental.
  const ab = CAST_ABILITY[c.className];
  if (ab) return ab;
  return ['int', 'wis', 'cha'].sort((a, b) => mod(c.abilities[b]) - mod(c.abilities[a]))[0];
}
const AB_SHORT = { str:'For', dex:'Des', con:'Con', int:'Int', wis:'Sab', cha:'Car' };
function tsExtraDice(level) { return level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0; }
// Troca Força/Destreza pelo atributo de conjuração quando ele for maior:
// o bônus cadastrado da arma já traz proficiência e bônus mágico, então só
// entra a diferença entre os modificadores. Ex.: Aurelian, Paladino 2,
// Car 18 (+4) contra For 16 (+3): ataque +6 vira +7, dano 1d8+4 vira 1d8+5.
function tsNumbers(c, a) {
  const cast = castAbilityOf(c);
  const delta = Math.max(0, mod(c.abilities[cast]) - Math.max(mod(c.abilities.str), mod(c.abilities.dex)));
  const extra = tsExtraDice(c.level);
  let damage = String(a.damage || '1d6').trim();
  const m = damage.match(/^(\d*d\d+)\s*([+-]\s*\d+)?$/i);
  if (m) {
    const flat = (m[2] ? parseInt(m[2].replace(/\s/g, ''), 10) : 0) + delta;
    damage = m[1] + (extra ? '+' + extra + 'd6' : '') + (flat ? (flat > 0 ? '+' : '') + flat : '');
  } else if (extra) damage += '+' + extra + 'd6';
  return { bonus: a.bonus + delta, damage, delta, extra, cast };
}
function tsActive(c) { return trueStrike.armed && trueStrike.charId === c.id && hasTrueStrike(c); }
function tsTypeLabel(a) { return trueStrike.type === 'radiante' ? 'radiante' : (a.damageType || 'da arma'); }
function trueStrikeBar(c) {
  if (!hasTrueStrike(c)) return ''; // sem o truque, nada ocupando o Combate
  const cast = castAbilityOf(c), extra = tsExtraDice(c.level), on = tsActive(c);
  return `<div class="row" style="margin-bottom:8px">
    <button class="small${on ? '' : ' ghost'}" aria-pressed="${on}" onclick="toggleTrueStrike()">${on ? '⚡ Golpe Certeiro ativo' : 'Golpe Certeiro'}</button>
    <label style="display:inline;font-weight:normal;margin:0">dano
      <select id="tsType" onchange="setTrueStrikeType(this.value)" style="width:auto;padding:5px">
        <option value="radiante" ${trueStrike.type === 'radiante' ? 'selected' : ''}>radiante</option>
        <option value="arma" ${trueStrike.type === 'arma' ? 'selected' : ''}>tipo da arma</option>
      </select></label>
    <span class="muted">próximo ataque usa ${AB_SHORT[cast]} ${fmt(mod(c.abilities[cast]))} no lugar de For/Des se for maior${extra ? ' · +' + extra + 'd6 de dano' : ''} · truque, sem gastar espaço</span></div>`;
}
window.toggleTrueStrike = () => {
  trueStrike.armed = !(trueStrike.armed && trueStrike.charId === current.id);
  trueStrike.charId = current.id;
  renderSheet();
};
window.setTrueStrikeType = v => { trueStrike.type = v; if (current) renderSheet(); };
window.attackRoll = i => {
  const a = current.attacks[i], n = attackNumbers(current, a);
  const label = 'Ataque: ' + a.name + (n.tags.length ? ' (' + n.tags.join(', ') + ')' : '');
  // Ficha de NPC rola secreta e não mora em state.characters: o bônus
  // exibido (já com Arma Sagrada) vai inteiro. Ficha do jogador manda
  // o bônus SEM a Arma Sagrada (n.baseBonus) e o servidor soma o
  // Carisma uma vez só — nunca duplica.
  if (current.npcSheet) { doRoll(label, n.bonus, 'attack'); return; }
  doRoll(label, n.baseBonus, 'attack', { weaponAttack: true, attackIndex: i });
};
window.damageRoll = (i, crit) => {
  const a = current.attacks[i], n = attackNumbers(current, a);
  const type = tsActive(current) ? ', ' + tsTypeLabel(a) : '';
  let expr = n.damage;
  if (crit) expr = expr.replace(/(\d*)d(\d+)/g, (m, cnt, sides) => ((parseInt(cnt || '1', 10) * 2) + 'd' + sides));
  // Dano nunca recebe Arma Sagrada: rótulo usa só as marcas do dano.
  doExpr(expr, 'Dano' + (crit ? ' crítico' : '') + ': ' + a.name + (n.damageTags.length ? ' (' + n.damageTags.join(', ') + type + ')' : ''));
  if (tsActive(current)) { trueStrike.armed = false; setTimeout(renderSheet, 50); }
};
// ---------- Talentos: descrição + efeito mecânico ativo ----------
function featInfo(name) { return featEffectFor(name); }
function featState(c) { c.featState = c.featState || {}; return c.featState; }
// Linha do que o talento está aplicando agora nesta ficha
function featAppliedText(c, info) {
  if (!info || !info.effect) return '';
  const st = featState(c);
  switch (info.effect.kind) {
    case 'initiative': { const i = initiativeFor(c); return `Iniciativa ${fmt(i.total)} (Des ${fmt(i.dex)} + Alerta ${fmt(i.alert)})${st.alertSwap ? ' · troca anotada com ' + st.alertSwap : ''}`; }
    case 'hp': return `+${toughBonusFor(c)} PV no máximo (2 × nível ${c.level})`;
    case 'resource': return `Pontos de sorte: ${luckyMaxFor(c) - (st.luckyUsed || 0)}/${luckyMaxFor(c)}`;
    case 'spellcasting': {
      const marked = (c.spells || []).filter(sp => sp.fromFeat);
      const lvl1 = marked.find(sp => sp.level === 1);
      return marked.length
        ? `Magias do talento: ${marked.map(sp => sp.name).join(', ')}${lvl1 ? ' · uso gratuito ' + (lvl1.freeUsed ? 'usado (volta no descanso longo)' : 'disponível') : ''}`
        : 'Marque as magias do talento na seção Magias';
    }
    case 'skills': return `Perícias extras: ${(st.skilledSkills || []).join(', ') || 'escolha até 3 abaixo'}`;
    case 'saveProficiency': return st.resilientAbility
      ? `Proficiência em resistência de ${(ABILITIES.find(([k]) => k === st.resilientAbility) || [])[1] || st.resilientAbility}`
      : 'Escolha o atributo abaixo';
    case 'powerAttack': return info.effect.label;
    case 'concentration': return `Concentração: resistência de Constituição ${fmt(mod(c.abilities.con) + (c.saveProficiencies.con ? c.proficiencyBonus : 0))} com vantagem`;
    default: return info.effect.label;
  }
}
// Controles específicos de cada talento ativo, dentro do bloco expansível
function featControls(c, info) {
  if (!info || !info.effect) return '';
  const st = featState(c);
  switch (info.effect.kind) {
    case 'initiative':
      return `<div class="row"><button class="small ghost" onclick="alertSwap()">Trocar iniciativa com aliado</button>
        ${st.alertSwap ? `<span class="muted">troca anotada com ${esc(st.alertSwap)}</span><button class="small ghost" onclick="alertSwapClear()">limpar</button>` : ''}</div>`;
    case 'resource': {
      const left = luckyMaxFor(c) - (st.luckyUsed || 0);
      return `<div class="row"><span>Pontos de sorte <b>${left}/${luckyMaxFor(c)}</b></span>
        <button class="small" ${left <= 0 ? 'disabled' : ''} onclick="spendLuck('adv')">Gastar: vantagem no meu teste</button>
        <button class="small ghost" ${left <= 0 ? 'disabled' : ''} onclick="spendLuck('dis')">Gastar: desvantagem no ataque inimigo</button>
        <button class="small ghost" onclick="luckAdjust(-1)">devolver</button></div>
        <p class="muted">Gastar já deixa a bandeja em vantagem/desvantagem para a próxima rolagem. Volta tudo no descanso longo.</p>`;
    }
    case 'spellcasting':
      return `<div class="row"><label style="display:inline;font-weight:normal;margin:0">Lista:
        <select onchange="miList(this.value)" style="width:auto;padding:5px">
          ${['Clérigo','Druida','Mago'].map(l => `<option ${st.miList === l ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label><span class="muted">marque as magias do talento na seção Magias (botão “talento”)</span></div>`;
    case 'skills': {
      const chosen = st.skilledSkills || [];
      return `<div class="grid g2">${SKILLS.map(([n]) => `<label style="font-weight:normal;margin:2px 0">
        <input type="checkbox" style="width:auto" ${chosen.includes(n) ? 'checked' : ''} ${!chosen.includes(n) && chosen.length >= 3 ? 'disabled' : ''}
          onchange="skilledToggle('${n}', this.checked)"> ${n}</label>`).join('')}</div>
        <p class="muted">${chosen.length}/3 escolhidas — viram proficiência na hora.</p>`;
    }
    case 'saveProficiency':
      return `<div class="row"><label style="display:inline;font-weight:normal;margin:0">Atributo:
        <select onchange="resilientPick(this.value)" style="width:auto;padding:5px">
          <option value="">escolher…</option>
          ${ABILITIES.map(([k, n]) => `<option value="${k}" ${st.resilientAbility === k ? 'selected' : ''}>${n}</option>`).join('')}
        </select></label><span class="muted">+1 no atributo é manual (Editar), para não somar duas vezes</span></div>`;
    case 'concentration':
      return `<div class="row"><button class="small" onclick="concentrationRoll()">Rolar concentração (vantagem)</button></div>`;
    default: return '';
  }
}
function featRow(name) {
  const c = current, info = featInfo(name);
  const desc = info ? info.desc : 'Sem descrição cadastrada para este talento.';
  const link = info ? ` <a href="https://5e.tools/feats.html#${encodeURIComponent(info.en.toLowerCase())}_xphb" target="_blank" rel="noopener">5etools</a>` : '';
  const cat = info ? ` <span class="muted">(${info.cat} · ${esc(info.en)})</span>` : '';
  const active = !!(info && info.effect);
  const badge = active ? '<span class="feat-badge on">ativo</span>' : '<span class="feat-badge">descritivo</span>';
  const applied = active ? `<p class="feat-applied">⚙ ${esc(featAppliedText(c, info))}</p>` : '';
  return `<details class="feat"><summary><b>${esc(name)}</b>${cat} ${badge}</summary>
    <p style="margin:6px 2px 2px">${esc(desc)}${link}</p>${applied}${featControls(c, info)}</details>`;
}
// Ações dos talentos ativos
window.alertSwap = async () => {
  const who = prompt('Trocar sua iniciativa com qual aliado voluntário? (anotação na ficha)');
  if (who === null) return;
  featState(current).alertSwap = who.trim(); await saveOrAlert(); renderSheet();
};
window.alertSwapClear = async () => { featState(current).alertSwap = ''; await saveOrAlert(); renderSheet(); };
window.spendLuck = async mode => {
  const st = featState(current);
  if ((st.luckyUsed || 0) >= luckyMaxFor(current)) return;
  st.luckyUsed = (st.luckyUsed || 0) + 1;
  if (!await saveOrAlert()) { renderSheet(); return; }
  setRollMode(mode); renderSheet();
  alert('Ponto de sorte gasto — bandeja em ' + (mode === 'adv' ? 'vantagem' : 'desvantagem') + ' para a próxima rolagem.');
};
window.luckAdjust = async d => {
  const st = featState(current);
  st.luckyUsed = Math.max(0, Math.min(luckyMaxFor(current), (st.luckyUsed || 0) + d));
  await saveOrAlert(); renderSheet();
};
window.miList = async v => { featState(current).miList = v; await saveOrAlert(); renderSheet(); };
window.skilledToggle = async (name, on) => {
  const st = featState(current);
  st.skilledSkills = st.skilledSkills || [];
  if (on && st.skilledSkills.length < 3 && !st.skilledSkills.includes(name)) st.skilledSkills.push(name);
  if (!on) { st.skilledSkills = st.skilledSkills.filter(n => n !== name); if (current.skills[name] === 1) current.skills[name] = 0; }
  if (on) current.skills[name] = Math.max(1, current.skills[name] || 0);
  await saveOrAlert(); await refresh();
};
window.resilientPick = async ab => {
  const st = featState(current);
  if (st.resilientAbility && st.resilientAbility !== ab) current.saveProficiencies[st.resilientAbility] = false;
  st.resilientAbility = ab || undefined;
  if (ab) current.saveProficiencies[ab] = true;
  await saveOrAlert(); await refresh();
};
window.concentrationRoll = () => {
  const bonus = mod(current.abilities.con) + (current.saveProficiencies.con ? current.proficiencyBonus : 0);
  postRoll({ label: 'Concentração (Conjurador de Guerra)', bonus, mode: 'adv' }, null).catch(e => alert(e.message));
};
// Descansos: longo reseta PV, espaços, uso gratuito do talento e sorte
let restBusy = false;
window.rest = async kind => {
  if (restBusy || !current || current.readonly) return;
  let hitDice = 0;
  if (kind === 'short') {
    const avail = current.level - (current.hitDiceUsed || 0);
    const ans = prompt('Descanso curto: gastar quantos dados de vida? (disponíveis: ' + avail + ', PV ' + current.hpCurrent + '/' + current.hpMax + ')', String(Math.min(avail, 1)));
    if (ans === null) return;
    hitDice = Math.max(0, Math.min(avail, parseInt(ans, 10) || 0));
  }
  restBusy = true;
  document.querySelectorAll('[data-rest]').forEach(b => { b.disabled = true; });
  try {
    const r = current.npcSheet && window.GmPanel
      ? await GmPanel.npcSheetAction(current, 'rest', { kind, hitDice })
      : await api('/api/characters/rest', { id: current.id, kind, hitDice });
    current = r.character; await refresh();
    alert(kind === 'long' ? 'Descanso longo: PV cheio, espaços, recursos, uso gratuito do talento e sorte de volta; metade dos dados de vida recuperada.'
      : 'Descanso curto feito' + (r.diceSpent ? ': ' + r.diceSpent + ' dado(s) de vida, +' + r.healed + ' PV.' : '.'));
  } catch (e) {
    alert('Descanso não feito: ' + e.message);
    if (window.__sheetBody) renderSheet();
  } finally {
    restBusy = false;
    document.querySelectorAll('[data-rest]').forEach(b => { b.disabled = false; });
  }
};
// Ataque poderoso −5/+10 (Atirador de Elite / Mestre em Armas Pesadas)
function powerOn(c, a) { return false; } // 2024: sem −5/+10
function powerBar(c) { return ''; }
// ---------- Arma Sagrada (Juramento da Devoção, nível 3+) ----------
// Chip liga/desliga persistido em c.sacredWeapon (whitelist no
// sanitizeChar do servidor, que só mantém em paladino da Devoção).
// Ligada, ataque corpo a corpo com arma soma o modificador de
// Carisma na jogada de ataque — inclusive o ataque armado pelo
// Golpe Certeiro. Dano, ataque à distância e ataque de magia não
// recebem. O número exibido na ficha já vem somado; na rolagem do
// jogador o cliente manda o bônus sem a Arma Sagrada e o servidor
// soma o Carisma da ficha salva (ver attackRoll/postRoll e /api/roll).
function sacredWeaponEligible(c) {
  if (!c) return false;
  const devotion = s => ['devocao', 'juramento da devocao', 'devoto',
    'juramento do devoto', 'oath of devotion'].includes(normName(s));
  if (Array.isArray(c.classes) && c.classes.length) {
    return c.classes.some(e => e && normName(e.name) === 'paladino' &&
      (parseInt(e.level, 10) || 0) >= 3 &&
      (devotion(e.subclass) || devotion(c.subclass)));
  }
  return normName(c.className) === 'paladino' &&
    (parseInt(c.level, 10) || 0) >= 3 && devotion(c.subclass);
}
function sacredWeaponBonus(c) {
  const cha = Math.max(1, Math.min(30,
    parseInt(c && c.abilities && c.abilities.cha, 10) || 10));
  return mod(cha);
}
function sacredWeaponOn(c) {
  return !!c && sacredWeaponEligible(c) && !!c.sacredWeapon;
}
function sacredWeaponChip(c) {
  if (!c || !sacredWeaponEligible(c)) return '';
  const on = !!c.sacredWeapon, bonus = sacredWeaponBonus(c);
  return `<button type="button" class="small plus-d4-chip sacred-weapon-chip${on ? ' on' : ' ghost'}"
    aria-pressed="${on}" ${c.readonly ? 'disabled' : ''}
    aria-label="Arma Sagrada ${on ? 'ativa' : 'desativada'}"
    title="Arma Sagrada: ataques corpo a corpo com arma somam Carisma (${fmt(bonus)}) na jogada de ataque, inclusive com Golpe Certeiro. Não entra no dano nem em ataque de magia."
    onclick="toggleSacredWeapon()">⚔ Arma Sagrada ${fmt(bonus)} <span class="plus-d4-state">${on ? 'ativo' : 'desativado'}</span></button>`;
}
// Mesmo padrão do +1d4/Adorado: toque responde na hora e a gravação
// vai atrás em fila, pra toques rápidos não concorrerem salvando.
let sacredWeaponSaving = false, sacredWeaponDirty = false;
window.toggleSacredWeapon = () => {
  if (!current || current.readonly || !sacredWeaponEligible(current)) return;
  current.sacredWeapon = !current.sacredWeapon;
  renderSheet();
  sacredWeaponDirty = true;
  if (sacredWeaponSaving) return;
  sacredWeaponSaving = true;
  (async () => {
    try {
      while (sacredWeaponDirty) {
        sacredWeaponDirty = false;
        if (!await saveOrAlert()) break; // saveOrAlert já avisou e recarregou
      }
    } finally { sacredWeaponSaving = false; }
  })();
};
// Números finais de um ataque: base → Golpe Certeiro → Arma Sagrada
// (só corpo a corpo, só no bônus de ataque) → −5/+10. baseBonus é o
// bônus sem a Arma Sagrada, que é o que o jogador manda pro servidor
// somar o Carisma uma vez só; damageTags não carrega Arma Sagrada.
function attackNumbers(c, a) {
  let bonus = a.bonus, damage = a.damage, tags = [];
  if (tsActive(c)) { const ts = tsNumbers(c, a); bonus = ts.bonus; damage = ts.damage; tags.push('Golpe Certeiro'); }
  const damageTags = tags.slice();
  const baseBonus = bonus;
  let sacredBonus = 0;
  if (sacredWeaponOn(c) && attackKind(a) === 'melee') {
    sacredBonus = sacredWeaponBonus(c);
    bonus += sacredBonus;
    tags.push('Arma Sagrada');
  }
  if (powerOn(c, a)) { const p = powerAttackNumbers({ bonus, damage }); bonus = p.bonus; damage = p.damage; tags.push('−5/+10'); damageTags.push('−5/+10'); }
  return { bonus, baseBonus, sacredBonus, damage, tags, damageTags };
}

// ---------- Adorado pelo destino (cartão nomeado do Aurelian) ----------
// Contadores próprios da ficha: sucessos 0/2, falhas 0/4, salvos em
// c.adoradoPeloDestino (whitelist no sanitizeChar do servidor). A ficha
// já existente em produção não tem o campo: o cartão aparece ao abrir
// pelo nome do personagem, sem migração manual, e o primeiro ajuste
// persiste o campo. Quem já tiver o campo (ou valor antigo em
// featState) mantém os valores; nenhum outro personagem vê o cartão.
const ADORADO_MAX = { successes: 2, failures: 4 };
function adoradoState(c) {
  const raw = (c.adoradoPeloDestino && typeof c.adoradoPeloDestino === 'object' && !Array.isArray(c.adoradoPeloDestino))
    ? c.adoradoPeloDestino
    : (c.featState && c.featState.adoradoPeloDestino && typeof c.featState.adoradoPeloDestino === 'object'
        && !Array.isArray(c.featState.adoradoPeloDestino))
      ? c.featState.adoradoPeloDestino : null;
  if (!raw && normName(c.name) !== 'aurelian steelguard') return null;
  const clamp = (v, max) => { const n = parseInt(v, 10); return isNaN(n) ? 0 : Math.max(0, Math.min(max, n)); };
  return { successes: clamp(raw && raw.successes, ADORADO_MAX.successes),
           failures: clamp(raw && raw.failures, ADORADO_MAX.failures) };
}
function adoradoCounter(field, label, value) {
  const max = ADORADO_MAX[field];
  return `<div class="fate-counter fate-${field}">
    <span class="fate-counter-label">${label}
      <span class="fate-pips" aria-hidden="true">${'●'.repeat(value)}${'○'.repeat(max - value)}</span></span>
    <span class="fate-controls">
      <button type="button" class="ghost" aria-label="Diminuir ${label.toLowerCase()}" onclick="adoradoAdjust('${field}',-1)">−</button>
      <b class="fate-value" aria-label="${label}: ${value} de ${max}">${value}/${max}</b>
      <button type="button" aria-label="Aumentar ${label.toLowerCase()}" onclick="adoradoAdjust('${field}',1)">+</button>
    </span></div>`;
}
function adoradoCard(c) {
  const st = adoradoState(c);
  if (!st) return '';
  return `<section class="fate-card" aria-label="Adorado pelo destino">
    <h3 class="fate-title">★ Adorado pelo destino</h3>
    ${adoradoCounter('successes', 'Sucessos', st.successes)}
    ${adoradoCounter('failures', 'Falhas', st.failures)}
  </section>`;
}
// Toque responde na hora (re-render local) e a gravação vai atrás, em
// fila: toques rápidos seguidos não disparam salvamentos concorrentes
// da ficha inteira, e o último valor é o que fica persistido.
let adoradoSaving = false, adoradoDirty = false;
window.adoradoAdjust = (field, delta) => {
  if (!current || current.readonly || !ADORADO_MAX[field]) return;
  const st = adoradoState(current);
  if (!st) return;
  const next = Math.max(0, Math.min(ADORADO_MAX[field], st[field] + delta));
  if (next === st[field] && current.adoradoPeloDestino) return; // já no limite
  current.adoradoPeloDestino = { ...st, [field]: next };
  renderSheet();
  adoradoDirty = true;
  if (adoradoSaving) return;
  adoradoSaving = true;
  (async () => {
    try {
      while (adoradoDirty) {
        adoradoDirty = false;
        if (!await saveOrAlert()) break; // saveOrAlert já avisou e recarregou
      }
    } finally { adoradoSaving = false; }
  })();
};
// ---------- Tag +1d4 (ficha do Aurelian) ----------
// Chip liga/desliga persistido em c.plusD4 (whitelist no sanitizeChar
// do servidor). Ligado, toda rolagem de d20 da ficha soma 1d4 (ver
// postRoll); dano, macros e rolador livre vão por expressão e ficam
// de fora. Nenhum número exibido na ficha muda — o d4 entra na hora
// da rolagem e aparece no detalhe/feed ("+1d4 [3]").
function plusD4On(c) {
  return !!c && normName(c.name) === 'aurelian steelguard' && !!c.plusD4;
}
function plusD4Chip(c) {
  if (!c || normName(c.name) !== 'aurelian steelguard') return '';
  const on = !!c.plusD4;
  return `<button type="button" class="small plus-d4-chip${on ? ' on' : ' ghost'}"
    aria-pressed="${on}" ${c.readonly ? 'disabled' : ''}
    aria-label="Tag +1d4 ${on ? 'ativa' : 'desativada'}"
    title="+1d4 em ataques, testes, perícias, salvaguardas e iniciativa (não entra no dano)"
    onclick="togglePlusD4()">🎲 +1d4 <span class="plus-d4-state">${on ? 'ativo' : 'desativado'}</span></button>`;
}
// Mesmo padrão do Adorado: toque responde na hora e a gravação vai
// atrás em fila, pra toques rápidos não concorrerem salvando a ficha.
let plusD4Saving = false, plusD4Dirty = false;
window.togglePlusD4 = () => {
  if (!current || current.readonly || normName(current.name) !== 'aurelian steelguard') return;
  current.plusD4 = !current.plusD4;
  renderSheet();
  plusD4Dirty = true;
  if (plusD4Saving) return;
  plusD4Saving = true;
  (async () => {
    try {
      while (plusD4Dirty) {
        plusD4Dirty = false;
        if (!await saveOrAlert()) break; // saveOrAlert já avisou e recarregou
      }
    } finally { plusD4Saving = false; }
  })();
};
// Marca da ficha: botão sem rótulo, só na ficha do dono, estado
// persistido em c.starMark (whitelist no sanitizeChar do servidor;
// vista de terceiros não recebe o campo). Mesmo padrão de gravação
// em fila do Adorado/+1d4.
function starMarkBtn(c) {
  if (!c || c.readonly || c.npcSheet || normName(c.name) !== 'aurelian steelguard') return '';
  const on = !!c.starMark;
  return `<button type="button" class="small star-mark-btn${on ? ' on' : ' ghost'}"
    aria-pressed="${on}" aria-label="✦" onclick="toggleStarMark()">✦</button>`;
}
let starMarkSaving = false, starMarkDirty = false;
window.toggleStarMark = () => {
  if (!current || current.readonly || current.npcSheet || normName(current.name) !== 'aurelian steelguard') return;
  current.starMark = !current.starMark;
  renderSheet();
  starMarkDirty = true;
  if (starMarkSaving) return;
  starMarkSaving = true;
  (async () => {
    try {
      while (starMarkDirty) {
        starMarkDirty = false;
        if (!await saveOrAlert()) break;
      }
    } finally { starMarkSaving = false; }
  })();
};
// Atalhos rápidos da ficha (celular): abrem a seção e rolam até ela,
// sem precisar caçar o acordeão fechado. Só navegação — vale também
// na ficha somente-leitura, e não rola dado nenhum.
window.jumpSection = id => {
  const el = (window.__sheetBody || document).querySelector(`.acc[data-section="${id}"]`);
  if (!el || !current) return;
  if (!el.classList.contains('open')) toggleSection(id);
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
window.jumpFate = () => {
  const el = (window.__sheetBody || document).querySelector('.fate-card');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
};
function sheetJumpBar(c) {
  const jumps = [['combate', '⚔ Combate'], ['magias', '✨ Magias'], ['pericias', '🎯 Perícias'],
    ['talentos', '★ Talentos'], ['inventario', '🎒 Inventário'], ['notas', '📝 Notas']];
  return `<nav class="sheet-jumps" aria-label="Atalhos da ficha">
    ${adoradoState(c) ? '<button type="button" class="small sheet-jump fate-jump" onclick="jumpFate()">★ Adorado pelo destino</button>' : ''}
    ${jumps.map(([id, label]) => `<button type="button" class="small ghost sheet-jump" onclick="jumpSection('${id}')">${label}</button>`).join('')}
  </nav>`;
}

function renderSheet() {
  const c = current; if (!c) return;
  // 1: com janela já aberta (mesmo minimizada/fechada), nunca renderiza
  // em #sheet — a cópia velha duplicava IDs e roubava os inputs.
  const target = window.__sheetBody ||
    (window.__sheetWindowEver ? null : $('sheet'));
  if (!target) return;
  RULES.refreshAutoAttacks(c);
  const der = RULES.derive(c);
  c.proficiencyBonus = der.prof;
  if (c.acMode === 'auto') c.armorClass = der.ac.value;
  const prof = c.proficiencyBonus;
  const sec = sectionState(c.id);
  // 📣 na ficha: NPC do mestre, personagem próprio ou ficha do grupo
  // aberta pelo mestre da campanha (ADM acompanhando não apresenta).
  const activeCamp = campaigns.find(x => x.id === activeCampaign);
  const presentBtn = !portraitSrc(c) ? '' : c.npcSheet
    ? presentButtonHtml({ campaignId: c.npcCampaignId, npcSheetId: c.id,
        title: c.name, label: '📣 Apresentar NPC pra mesa' })
    : (!c.readonly || (activeCamp && activeCamp.isOwner && activeCamp.mine !== false))
      ? presentButtonHtml({ campaignId: activeCampaign, characterId: c.id,
          title: c.name, label: '📣 Mostrar pra mesa' })
      : '';
  const choiceDefsCount = c.readonly ? 0 : dndSheetChoiceDefs(c).length;
  const dsSucc = Math.max(0, Math.min(3, (c.deathSaves || {}).successes || 0));
  const dsFail = Math.max(0, Math.min(3, (c.deathSaves || {}).failures || 0));
  // 10: re-render não apaga digitação nem reseta o scroll da janela.
  const sameChar = target.dataset.charId === String(c.id);
  const savedInputs = {};
  let focusId = null, selStart = null, selEnd = null;
  if (sameChar) {
    target.querySelectorAll(
      'textarea[id], input[id]:not([type="number"]):not([type="checkbox"]):not([type="file"])'
    ).forEach(el => { savedInputs[el.id] = el.value; });
    const ae = document.activeElement;
    if (ae && ae.id && target.contains(ae) && ae.id in savedInputs) {
      focusId = ae.id;
      try { selStart = ae.selectionStart; selEnd = ae.selectionEnd; } catch (e) {}
    }
  }
  const savedScroll = sameChar ? target.scrollTop : 0;
  target.innerHTML = `<div class="card sheet-card">
    <div class="sheet-top"><div class="sheet-title-row"><h2 class="sheet-name">${esc(c.name)}${c.npcSheet ? ' <span class="feat-badge">NPC do mestre</span>' : ''}</h2>
    <details class="gear-menu"><summary aria-label="Opções da ficha" title="Foto, editar, macros, imprimir e backup">⚙️</summary><div class="gear-pop">
      <label class="btnlike small" style="cursor:pointer">📷 ${portraitSrc(c) ? 'Trocar foto' : 'Enviar foto'}<input type="file" accept="image/*" class="hidden" onchange="portraitUpload(${c.id}, this)"></label>
      ${portraitSrc(c) ? `<button class="small ghost" onclick="portraitRemove(${c.id})">Remover foto</button>` : ''}
      ${presentBtn}
      <button class="small ghost" onclick="editSheet()">✏️ Editar ficha</button>
      <button class="small ghost" onclick="openMacroManager()">★ Macros</button>
      <button class="small ghost" onclick="printSheet()" title="Vista limpa pra imprimir ou salvar em PDF pelo navegador">🖨 Imprimir / PDF</button>
      ${!c.npcSheet && !c.readonly ? `<button class="small ghost" onclick="exportCharacterJson(${c.id})" title="Baixar backup JSON desta ficha">⬇ Backup JSON</button>` : ''}
    </div></details></div>
    <div class="row sheet-actions">
      <button class="small ghost" data-rest onclick="rest('short')">Descanso curto</button>
      <button class="small ghost" data-rest onclick="rest('long')">Descanso longo</button>
      ${c.readonly ? '' : choiceDefsCount
        ? `<button class="small ghost" onclick="openSheetChoices()">🧭 Escolhas da raça/classe${dndPendingChoiceCount(c) ? ' (' + dndPendingChoiceCount(c) + ' pendente' + (dndPendingChoiceCount(c) > 1 ? 's' : '') + ')' : ''}</button>`
        : `<button class="small ghost" disabled title="Sem escolhas neste nível">🧭 Escolhas (sem escolhas neste nível)</button>`}
      <button class="small" onclick="levelUp()">Subir de nível</button>
    </div>
    ${sheetJumpBar(c)}</div>
    <div class="sheet-head">${portraitImg(c, 'portrait-img portrait-sheet')}
      <div class="sheet-head-body"><p class="muted" style="margin:0">${esc(c.className)}${c.subclass ? ' · ' + esc(c.subclass) : ''} nível ${c.level} · ${esc(c.species)}${c.lineage ? ' (' + esc(c.lineage) + ')' : ''} · ${esc(c.background)} · ${esc(c.alignment)}</p>
      ${c.speciesHomebrew ? `<p class="muted" style="margin:4px 0 0">🧝 ${esc(c.speciesHomebrew.name)}${c.speciesHomebrew.size ? ' · tamanho ' + esc(c.speciesHomebrew.size) : ''}${c.speciesHomebrew.darkvision ? ' · visão no escuro ' + esc(c.speciesHomebrew.darkvision) : ''}${c.speciesHomebrew.traits ? '<br><b>Traços:</b> ' + esc(c.speciesHomebrew.traits) : ''}</p>` : ''}
      <div class="row" style="margin-top:6px">
        <button class="small${c.inspiration ? '' : ' ghost'}" onclick="toggleInspiration()" title="Inspiração Heroica">★ inspiração</button>
        ${sacredWeaponChip(c)}${plusD4Chip(c)}${starMarkBtn(c)}
      </div></div></div>
    <p class="muted sheet-meta">Passivas — Percepção <b>${der.passivePerception}</b> · Investigação <b>${der.passiveInvestigation}</b> · Intuição <b>${der.passiveInsight}</b> · Dados de vida d${der.hitDie}: ${c.level - (c.hitDiceUsed||0)}/${c.level}${der.preparedMax ? ' · Magias preparadas ' + (c.spells||[]).filter(x=>x.level>0&&x.prepared!==false&&!x.alwaysPrepared).length + '/' + der.preparedMax : ''}</p>
    <p class="sheet-meta"><b>Talentos:</b> ${(c.feats||[]).length ? (c.feats||[]).map(esc).join(' · ') : '<span class="muted">—</span>'}</p>
    <div class="sheet-stats">
      <div class="stat stat-ca" style="cursor:default"><span>CA ${c.acMode==='auto'?'(automática)':'(manual)'}</span><b>${c.armorClass}</b>
        <span class="muted stat-detail">${c.acMode==='auto'?esc(der.ac.why):[(c.armorMagicBonus?'armadura +'+c.armorMagicBonus:''),(c.shieldMagicBonus?'escudo +'+c.shieldMagicBonus:'')].filter(Boolean).join(' · ')||'edite em Combate p/ automatizar'}</span></div>
      <div class="stat stat-hp" style="cursor:default"><span>PV${hasFeat(c,'Tough') ? ' (+' + toughBonusFor(c) + ' Robustez)' : ''}${c.hpTemp ? ' · temp ' + c.hpTemp : ''}</span><b>${c.hpCurrent}/${c.hpMax}</b>
        <div class="stat-controls"><input id="hpAmt" type="number" value="1" min="0" aria-label="Quantidade de PV">
        <button class="small" onclick="hpApply(-1)">dano</button><button class="small ghost" onclick="hpApply(1)">cura</button>
        <button class="small ghost" onclick="hpTemp()">temp</button></div></div>
      <div class="stat stat-initiative" onclick="doRoll('Iniciativa', ${initiativeFor(c).total})"><span>Iniciativa</span><b>${fmt(initiativeFor(c).total)}</b>
        <span class="muted stat-detail">Des ${fmt(initiativeFor(c).dex)}${initiativeFor(c).alert ? ' + Alerta ' + fmt(initiativeFor(c).alert) : ''}</span>
        ${hasFeat(c,'Alert') ? `<div class="stat-controls"><button class="small ghost" onclick="event.stopPropagation();alertSwap()">trocar iniciativa</button></div>` : ''}</div>
      <div class="stat stat-proficiency"><span>Proficiência</span><b>${fmt(prof)}</b></div>
      <div class="stat stat-speed"><span>Deslocamento</span><b>${esc(c.speed)}</b></div>
      <div class="stat stat-magic" style="cursor:default"><span>Magia atk / CD ${c.spellStatsManual?'(manual)':'(automático)'}</span>
        <div class="stat-controls">
          <input id="spellAtkIn" type="number" value="${c.spellAttackBonus==null?'':c.spellAttackBonus}" placeholder="atk" aria-label="Ataque de magia">
          <span>/</span>
          <input id="spellDcIn" type="number" value="${c.spellSaveDc==null?'':c.spellSaveDc}" placeholder="CD" aria-label="CD de magia">
          <button class="small ghost" onclick="saveSpellStats()">salvar</button>
          <button class="small ghost" onclick="autoSpellStats()">automático</button>
        </div></div>
    </div>
    ${adoradoCard(c)}
    ${accSection(sec, 'atributos', 'Atributos e resistências', 'clique para rolar', `
    <div class="ability-grid">${ABILITIES.map(([k,n]) => {
      const saveBonus = mod(c.abilities[k]) + (c.saveProficiencies[k] ? prof : 0);
      return `<div class="stat ability-stat" onclick="doRoll('${n}', ${mod(c.abilities[k])})"><span>${n}</span><b>${c.abilities[k]} (${fmt(mod(c.abilities[k]))})</b>
        <div class="stat-controls ability-controls"><button class="small ghost" onclick="event.stopPropagation();doRoll('Resistência de ${n}', ${saveBonus})">Resist. ${fmt(saveBonus)}${c.saveProficiencies[k]?' ●':''}${featState(c).resilientAbility === k ? ' (Resiliente)' : ''}</button>
        <button class="small ghost" onclick="event.stopPropagation();toggleSave('${k}')">${c.saveProficiencies[k]?'tirar prof.':'prof.'}</button></div></div>`;
    }).join('')}</div>`)}
    ${accSection(sec, 'pericias', 'Perícias', '● proficiente · ●● expertise', `
    <div class="grid g2"><div>${SKILLS.slice(0,9).map(skillRow).join('')}</div><div>${SKILLS.slice(9).map(skillRow).join('')}</div></div>`)}
    ${accSection(sec, 'combate', 'Combate e ataques', (c.attacks||[]).length + ' ataque(s)', `
    <div class="row" style="margin-bottom:8px">
      <label style="display:inline;margin:0">Armadura <select onchange="setArmor(this.value)" style="width:auto;padding:5px">
        ${Object.keys(RULES.ARMORS).map(a=>`<option ${c.equippedArmor===a?'selected':''}>${a}</option>`).join('')}</select></label>
      <label style="display:inline;margin:0"><input type="checkbox" style="width:auto" ${c.equippedShield?'checked':''} onchange="setShield(this.checked)"> Escudo</label>
      <label style="display:inline;margin:0">Armadura mágica <select onchange="setArmorMagic(this.value)" style="width:auto;padding:5px" aria-label="Bônus mágico da armadura">
        ${[0,1,2,3].map(n=>`<option value="${n}" ${(c.armorMagicBonus||0)===n?'selected':''}>${n?'+'+n:'—'}</option>`).join('')}</select></label>
      <label style="display:inline;margin:0">Escudo mágico <select onchange="setShieldMagic(this.value)" style="width:auto;padding:5px" aria-label="Bônus mágico do escudo">
        ${[0,1,2,3].map(n=>`<option value="${n}" ${(c.shieldMagicBonus||0)===n?'selected':''}>${n?'+'+n:'—'}</option>`).join('')}</select></label>
      <button class="small ghost" onclick="toggleAcMode()">${c.acMode==='auto'?'CA manual':'Automatizar CA'}</button>
      <button class="small ghost" onclick="toggleHpMode()">${c.hpMode==='auto'?'PV manual':'Automatizar PV máx'}</button>
      <span class="muted">CA ${c.armorClass}${c.acMode==='auto'?' = '+esc(der.ac.why):''} · PV máx pela fórmula: ${der.hpMaxAuto}</span>
    </div>
    <div style="margin-bottom:8px"><b>Condições:</b> ${Object.keys(RULES.CONDITIONS).map(n=>`<span class="cond-chip${(c.conditions||[]).includes(n)?' on':''}" title="${esc(RULES.CONDITIONS[n])}" onclick="toggleCondition('${n}')">${n}</span>`).join('')}
      <span class="cond-chip${c.exhaustion?' on':''}" onclick="exhaustionChange()" title="Clique: +1 nível (volta a 0 depois de 6)">Exaustão ${c.exhaustion||0}</span></div>
    <div class="row" style="margin-bottom:8px">
      <label style="display:inline;margin:0">Concentração <input id="concIn" value="${esc(c.concentration||'')}" placeholder="magia concentrada" style="width:170px;padding:5px"></label>
      <button class="small ghost" onclick="setConcentration()">salvar</button>
      ${c.concentration?`<button class="small" onclick="concentrationCheck()">teste de concentração</button>`:''}
      ${der.resources.map(r=>{const used=(c.resourceState||{})[r.key]||0;return `<span class="stat compact-stat" style="cursor:default"><span>${esc(r.name)}</span><b>${r.max-used}/${r.max}</b>
        <button class="small ghost" onclick="resourceUse('${r.key}',1)">usar</button><button class="small ghost" onclick="resourceUse('${r.key}',-1)">devolver</button></span>`;}).join('')}
    </div>
    ${c.hpCurrent<=0?`<div class="card" style="background:#fee2e2;margin:8px 0"><h3>Testes de resistência contra morte</h3>
      <p>Sucessos: ${'●'.repeat(dsSucc)}${'○'.repeat(3 - dsSucc)} · Falhas: ${'●'.repeat(dsFail)}${'○'.repeat(3 - dsFail)}</p>
      <div class="row"><button class="small" onclick="deathSaveRoll()">Rolar teste de morte</button>
      <button class="small ghost" onclick="deathSaveMark('successes',1)">+ sucesso</button>
      <button class="small ghost" onclick="deathSaveMark('failures',1)">+ falha</button>
      <button class="small ghost" onclick="deathSaveReset()">zerar</button></div></div>`:''}
    ${trueStrikeBar(c)}${powerBar(c)}
    <div>${(c.attacks||[]).map((a,i)=>{ const n = attackNumbers(c, a); return `<div class="skill"><span><b>${esc(a.name)}</b> <span class="muted">(${attackKind(a)==='ranged'?'distância':'corpo a corpo'})</span> ${fmt(n.bonus)} · ${esc(n.damage)} ${esc(tsActive(c) ? tsTypeLabel(a) : (a.damageType||''))}${n.tags.length ? ' <b>(' + n.tags.join(', ') + ')</b>' : ''}${a.mastery && a.mastery!=='—' ? ' <span class="feat-badge">maestria ' + esc(a.mastery) + '</span>' : ''}${a.props ? ' <span class="muted">' + esc(a.props) + '</span>' : ''}</span>
      <span><button class="small" onclick="attackRoll(${i})">Atacar</button>
      <button class="small ghost" onclick="damageRoll(${i})">Dano</button>
      <button class="small ghost" onclick="damageRoll(${i},true)" title="Crítico: dobra os dados">Crítico</button>
      <button class="small ghost" onclick="delAttack(${i})">×</button></span></div>`; }).join('') || '<p class="muted">Nenhum ataque.</p>'}</div>
    <div class="row"><select id="weaponPick" style="flex:2"><option value="">Arma do catálogo (automática)…</option>${Object.keys(RULES.WEAPONS).map(w=>`<option>${w}</option>`).join('')}</select>
      <input id="weaponMagic" type="number" value="0" min="0" max="3" style="width:70px" title="Bônus mágico">
      <button class="small" onclick="addWeapon()">Equipar arma</button></div>
    <div class="row"><input id="atkName" placeholder="Ataque manual — nome" style="flex:2"><input id="atkBonus" type="number" placeholder="+bônus" style="flex:1"><input id="atkDmg" placeholder="1d8+3" style="flex:1"><select id="atkKind" style="flex:1"><option value="melee">corpo a corpo</option><option value="ranged">distância</option></select><button class="small" onclick="addAttack()">Adicionar ataque</button></div>`)}
    ${accSection(sec, 'magias', 'Magias e espaços', (c.spells||[]).length + ' magia(s)', `
    <div class="row compact-stat-row">${(c.spellSlots||[]).map((s,i)=>`<span class="stat compact-stat" style="cursor:default"><span>${s.level}º nível</span><b>${s.max - s.used}/${s.max}</b>
      <button class="small ghost" onclick="slotUse(${i},1)">usar</button> <button class="small ghost" onclick="slotUse(${i},-1)">devolver</button></span>`).join('') || '<span class="muted">Sem espaços (classe não conjuradora ou nível baixo).</span>'}</div>
    <p class="muted">Clique numa magia pra conjurar e enviar ao chat da campanha. ● preparada · ○ conhecida, não preparada (truques estão sempre preparados)${hasFeat(c,'Magic Initiate') ? ' · ★ magia do Iniciado em Magia, com 1 uso gratuito por descanso longo' : ''}</p>
    ${hasFeat(c,'War Caster') ? `<div class="row"><button class="small" onclick="concentrationRoll()">Concentração (vantagem, Conjurador de Guerra)</button></div>` : ''}
    <div>${(c.spells||[]).map((s,i)=>{ const prep = s.level===0 || s.alwaysPrepared || s.prepared !== false; const det = typeof spellDetailFor === 'function' ? spellDetailFor(s.name) : ''; const disp = typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name; const canCast = !c.readonly; return `<div class="skill spell-row${canCast ? ' castable' : ''}"${canCast ? ` onclick="castSpell(${i})" title="Conjurar e enviar ao chat da campanha"` : ''}><span>${prep?'●':'○'} ${s.level===0?'Truque':s.level+'º'} · <b>${esc(disp)}</b> <span class="muted">${prep?'preparada':'não preparada'}</span>${s.alwaysPrepared ? ` <span class="feat-badge on">☀ sempre preparada${s.source ? ' · ' + esc(s.source) : ''}</span>` : ''}${s.fromFeat ? ` <span class="feat-badge on">★ ${esc(s.fromFeat)}${s.level===1 ? (s.freeUsed ? ' · uso gratuito usado' : ' · uso gratuito disponível') : ''}</span>` : ''}${det ? `<br><span class="muted">${esc(det)}</span>` : ''}</span>
      <span class="spell-actions">${canCast ? `<button class="small" onclick="event.stopPropagation();castSpell(${i})">✨ Conjurar</button>` : ''}
      ${s.fromFeat && s.level===1 ? `<button class="small" ${s.freeUsed ? 'disabled' : ''} onclick="event.stopPropagation();useFreeSpell(${i})">usar grátis</button>` : ''}
      ${hasFeat(c,'Magic Initiate') ? `<button class="small ghost" onclick="event.stopPropagation();toggleFeatSpell(${i})">${s.fromFeat ? 'tirar do talento' : '★ talento'}</button>` : ''}
      ${s.level>0&&!s.alwaysPrepared?`<button class="small ghost" onclick="event.stopPropagation();togglePrepared(${i})">${prep?'despreparar':'preparar'}</button>`:''}
      <button class="small ghost" onclick="event.stopPropagation();delSpell(${i})">×</button></span></div>`; }).join('') || '<p class="muted">Nenhuma magia.</p>'}</div>
    <div class="row"><input id="spellName" placeholder="Nome da magia" style="flex:2"><input id="spellLevel" type="number" min="0" max="9" value="1" style="flex:1">
      <label style="display:inline;font-weight:normal;margin:0"><input id="spellPrepared" type="checkbox" checked style="width:auto"> preparada</label>
      <button class="small" onclick="addSpell()">Adicionar magia</button></div>`)}
    ${accSection(sec, 'talentos', 'Talentos e características', (c.feats||[]).length + ' talento(s)', `
    <div>${(c.feats||[]).map(featRow).join('') || '<p class="muted">Nenhum talento. Adicione abaixo ou pela Biblioteca.</p>'}</div>
    <label>Talentos (separados por vírgula)</label>
    <input id="featsIn" value="${esc((c.feats||[]).join(', '))}" placeholder="Alerta, Iniciado em Magia">
    <label>Características</label>
    <textarea id="features" rows="3" placeholder="Características da classe...">${esc(c.features||'')}</textarea>`)}
    ${accSection(sec, 'inventario', 'Inventário', (c.inventory||[]).length + ' item(ns) · ' + inventoryWeightText(c), `
    <div>${(c.inventory||[]).map((it,i)=>`<div class="skill"><span>${esc(it.name)} ×${it.qty||1}${Number(it.weightKg||it.weight||0) ? ' <span class="muted">· ' + fmtKg((Number(it.weightKg||it.weight)||0)*(it.qty||1)) + '</span>' : ''}${it.description ? '<br><span class="muted">' + esc(it.description) + '</span>' : ''}</span><span><button class="small ghost" onclick="itemQty(${i},-1)">−</button> <button class="small ghost" onclick="itemQty(${i},1)">+</button> <button class="small ghost" onclick="delItem(${i})">×</button></span></div>`).join('') || '<p class="muted">Vazio.</p>'}</div>
    <p class="muted">Carga: <b>${inventoryWeightText(c)}</b> de ${fmtKg((c.abilities.str||10)*7.5)} (Força × 7,5 kg)${inventoryWeight(c) > (c.abilities.str||10)*7.5 ? ' · <b>acima da capacidade</b>' : ''}</p>
    <div class="row"><span><b>Ouro:</b> ${c.gold||0} PO</span><input id="goldAmt" type="number" value="0" style="width:90px"><button class="small ghost" onclick="goldChange()">somar/subtrair</button></div>
    <div class="row"><input id="itemName" placeholder="Item" style="flex:2"><input id="itemQty" type="number" min="1" value="1" style="width:64px" aria-label="Quantidade"><input id="itemWeight" type="number" min="0" step="0.1" value="0" style="width:84px" aria-label="Peso em kg" title="Peso em kg"><button class="small" onclick="addItem()">Adicionar item</button></div>`)}
    ${accSection(sec, 'notas', 'Notas', '', `
    <textarea id="notes" rows="4">${esc(c.notes||'')}</textarea>
    <p><button class="small" onclick="saveNotes()">Salvar características e notas</button></p>`)}
    ${me.isAdmin && !c.readonly && characters.some(x => x.id === c.id) ? `<div class="card" style="background:#ffe45e"><h3>Admin</h3>
      <div class="row"><span class="muted">Próximo d20:</span><input id="rcValue" type="number" min="1" max="20" value="20" style="width:80px">
      <button class="small ghost" onclick="rollControl('exact')">exato</button>
      <button class="small ghost" onclick="rollControl('min')">mínimo</button>
      <button class="small ghost" onclick="rollControl('clear')">cancelar</button></div></div>` : ''}
  </div>`;
  target.dataset.charId = String(c.id);
  if (sameChar) {
    Object.entries(savedInputs).forEach(([id, value]) => {
      const el = target.querySelector('#' + id);
      if (el && el.value !== value) el.value = value;
    });
    target.scrollTop = savedScroll;
    if (focusId) {
      const el = target.querySelector('#' + focusId);
      if (el) {
        el.focus();
        try { if (selStart != null) el.setSelectionRange(selStart, selEnd); } catch (e) {}
      }
    }
  }
  if (c.readonly) {
    // 7: readonly de verdade — nem Tab+Enter foca/ativa os controles
    // (só os cabeçalhos de seção, pra ler as partes recolhidas).
    target.querySelectorAll(
      'button:not(.acc-head):not(.sheet-jump), input, select, textarea, a, .gear-menu > summary, .cond-chip'
    ).forEach(el => {
      el.inert = true;
      if ('disabled' in el) el.disabled = true;
      el.setAttribute('aria-disabled', 'true');
    });
  }
}
function skillRow([name, ab]) {
  const c = current;
  const lvl = Math.max(0, Math.min(2, (c.skills || {})[name] || 0));
  const bonus = mod(c.abilities[ab]) + lvl * c.proficiencyBonus;
  return `<div class="skill" onclick="doRoll('${name}', ${bonus}, 'check')"><span>${name} <span class="muted">(${ab.toUpperCase()})</span> ${'●'.repeat(lvl)}${(featState(current).skilledSkills || []).includes(name) ? ' <span class="feat-badge on">Habilidoso</span>' : ''}</span>
    <span><b>${fmt(bonus)}</b> <button class="small ghost" onclick="event.stopPropagation();cycleSkill('${name}')">prof.</button></span></div>`;
}
window.cycleSkill = async name => { current.skills = current.skills || {}; current.skills[name] = ((current.skills[name] || 0) + 1) % 3; await saveOrAlert(); renderSheet(); };
window.toggleSave = async k => { current.saveProficiencies[k] = !current.saveProficiencies[k]; await saveOrAlert(); renderSheet(); };
window.hpChange = async d => { current.hpCurrent += d; await saveOrAlert(); renderSheet(); refresh(); };
window.slotUse = async (i, d) => { const s = current.spellSlots[i]; s.used = Math.max(0, Math.min(s.max, s.used + d)); await saveOrAlert(); renderSheet(); };
window.addAttack = async () => { current.attacks.push({ id: 'a' + Date.now(), name: sheetEl('atkName').value || 'Ataque', bonus: +sheetEl('atkBonus').value || 0, damage: sheetEl('atkDmg').value || '1d6', damageType: '', kind: sheetEl('atkKind').value }); await saveOrAlert(); renderSheet(); };
window.delAttack = async i => { current.attacks.splice(i, 1); await saveOrAlert(); renderSheet(); };
window.addSpell = async () => { const lvl = +sheetEl('spellLevel').value || 0; current.spells.push({ id: 's' + Date.now(), name: sheetEl('spellName').value || 'Magia', level: lvl, prepared: lvl === 0 ? true : sheetEl('spellPrepared').checked }); await saveOrAlert(); renderSheet(); };
window.useFreeSpell = i => castSpell(i, { useFree: true });
window.toggleFeatSpell = async i => { const s = current.spells[i]; if (s.fromFeat) { delete s.fromFeat; delete s.freeUsed; } else { s.fromFeat = 'Iniciado em Magia'; if (s.level === 1) s.freeUsed = false; } await saveOrAlert(); renderSheet(); };
window.togglePrepared = async i => { const s = current.spells[i]; if (s.alwaysPrepared) return; s.prepared = s.prepared === false; await saveOrAlert(); renderSheet(); };
window.delSpell = async i => { current.spells.splice(i, 1); await saveOrAlert(); renderSheet(); };

// ---------- Conjurar magia clicando nela ----------
// Confirmação simples (campanha + espaço/uso gratuito) e o servidor
// gasta o espaço e posta o cartão da magia no chat da campanha na
// mesma requisição. requestId + trava local impedem envio duplicado
// por clique duplo; a ficha-janela e a ficha aberta pelo token no
// mapa usam este mesmo renderSheet, então funciona nos dois lugares.
let castBusy = false;
function castCampaignsFor(c) {
  if (c.npcSheet) {
    const camp = campaigns.find(x => x.id === c.npcCampaignId);
    return [{ id: c.npcCampaignId, name: camp ? camp.name : 'Campanha do NPC' }];
  }
  return campaigns.filter(x => (c.campaignIds || []).includes(x.id) &&
    (x.status === 'member' || x.mine || x.isOwner));
}
window.castSpell = (i, opts) => {
  opts = opts || {};
  const c = current, s = c && (c.spells || [])[i];
  if (!c || !s || c.readonly || castBusy) return;
  const disp = typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name;
  const det = typeof spellDetailFor === 'function' ? spellDetailFor(s.name) : '';
  const prep = s.level === 0 || s.alwaysPrepared || s.prepared !== false;
  const camps = castCampaignsFor(c);
  const slots = (c.spellSlots || []).map((slot, idx) => ({ slot, idx }))
    .filter(x => s.level > 0 && x.slot.level >= s.level && (x.slot.used || 0) < (x.slot.max || 0));
  const freeAvailable = !!(s.fromFeat && s.level === 1 && !s.freeUsed);
  const overlay = document.createElement('div');
  overlay.className = 'present-overlay cast-overlay';
  const campOptions = camps.map(x =>
    `<option value="${x.id}"${x.id === activeCampaign ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  const costOptions = s.level === 0
    ? '<option value="cantrip">Truque — não gasta espaço</option>'
    : (freeAvailable ? `<option value="free"${opts.useFree ? ' selected' : ''}>★ Uso gratuito do talento — não gasta espaço</option>` : '') +
      slots.map(x => `<option value="slot:${x.idx}"${!opts.useFree && !freeAvailable && x === slots[0] ? ' selected' : ''}>Espaço de ${x.slot.level}º nível (${x.slot.max - x.slot.used}/${x.slot.max} disponíveis${x.slot.pact ? ' · pacto' : ''})</option>`).join('');
  const blocked = !prep ? 'Esta magia não está preparada. Prepare antes de conjurar.'
    : !camps.length ? (c.npcSheet ? 'Campanha do NPC não encontrada.'
      : 'Ligue este personagem a uma campanha antes de conjurar no chat dela.')
    : s.level > 0 && !freeAvailable && !slots.length
      ? 'Sem espaço de magia disponível pra conjurar esta magia.'
      : '';
  overlay.innerHTML = `<div class="present-card cast-card" role="dialog" aria-modal="true" aria-label="Conjurar ${esc(disp)}">
    <div class="present-head"><b>✨ Conjurar ${esc(disp)}</b><span style="flex:1"></span>
      <button type="button" class="small ghost" data-cast-close>✕ Fechar</button></div>
    <p class="muted">${esc(c.name)} · ${s.level === 0 ? 'truque' : 'magia de ' + s.level + 'º nível'}${det ? '<br>' + esc(det) : ''}</p>
    ${c.concentration && /concentra/i.test(det) ? `<p class="muted">Concentração atual: <b>${esc(c.concentration)}</b> — conjurar esta magia troca a concentração.</p>` : ''}
    <label>Campanha (chat da mesa)
      <select data-cast-campaign ${camps.length ? '' : 'disabled'}>${campOptions || '<option value="">Nenhuma campanha ligada</option>'}</select></label>
    <label>Como conjurar
      <select data-cast-cost ${costOptions ? '' : 'disabled'}>${costOptions || '<option value="">Sem espaço disponível</option>'}</select></label>
    ${blocked ? `<p class="err">${esc(blocked)}</p>` : ''}
    <div class="row cast-actions">
      <button type="button" class="small ghost" data-cast-close>Cancelar</button>
      <button type="button" data-cast-confirm ${blocked ? 'disabled' : ''}>✨ Conjurar e enviar ao chat</button>
    </div></div>`;
  document.body.appendChild(overlay);
  const close = () => { if (!castBusy) overlay.remove(); };
  overlay.querySelectorAll('[data-cast-close]').forEach(b => b.onclick = close);
  overlay.onclick = ev => { if (ev.target === overlay) close(); };
  const confirmBtn = overlay.querySelector('[data-cast-confirm]');
  confirmBtn.onclick = async () => {
    if (castBusy) return;
    castBusy = true;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Conjurando…';
    const cost = overlay.querySelector('[data-cast-cost]').value;
    const requestId = window.crypto && crypto.randomUUID ? crypto.randomUUID()
      : 'cast-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const payload = {
      campaignId: Number(overlay.querySelector('[data-cast-campaign]').value),
      spellId: s.id || '', spellIndex: i, requestId,
      useFree: cost === 'free',
      slotIndex: cost.startsWith('slot:') ? Number(cost.slice(5)) : undefined
    };
    if (c.npcSheet) {
      payload.npcSheetId = c.id;
      try { payload.gmToken = sessionStorage.getItem('gmToken:' + c.npcCampaignId) || ''; } catch (e) {}
    } else payload.characterId = c.id;
    try {
      const r = await api('/api/characters/cast-spell', payload);
      if (r.character) {
        c.spellSlots = r.character.spellSlots;
        c.spells = r.character.spells;
        c.concentration = r.character.concentration;
        const listed = characters.find(x => x.id === c.id);
        if (listed && listed !== c) {
          listed.spellSlots = r.character.spellSlots;
          listed.spells = r.character.spells;
          listed.concentration = r.character.concentration;
        }
      }
      overlay.remove();
      renderSheet();
      if (window.RollHistory) RollHistory.refresh();
      if (typeof loadFeed === 'function') loadFeed().catch(() => {});
      campToast('✨ ' + disp + ' enviada ao chat da campanha.');
    } catch (e) {
      alert(e.message);
      confirmBtn.disabled = false;
      confirmBtn.textContent = '✨ Conjurar e enviar ao chat';
    } finally { castBusy = false; }
  };
  confirmBtn.focus();
};
const fmtKg = n => (Math.round((Number(n)||0)*100)/100).toString().replace('.', ',') + ' kg';
const inventoryWeight = c => Math.round((c.inventory||[]).reduce((sum,it)=>sum+(Number(it.weightKg!=null?it.weightKg:it.weight)||0)*(it.qty||1),0)*100)/100;
const inventoryWeightText = c => fmtKg(inventoryWeight(c));
window.addItem = async () => { current.inventory.push({ id: 'i' + Date.now(), name: sheetEl('itemName').value || 'Item', qty: Math.max(1, parseInt(sheetEl('itemQty').value||'1',10)||1), weightKg: Math.max(0, Number(sheetEl('itemWeight').value)||0) }); await saveOrAlert(); renderSheet(); };
window.itemQty = async (i,d) => { const it=current.inventory[i]; if(!it) return; it.qty=Math.max(0,(it.qty||1)+d); if(!it.qty) current.inventory.splice(i,1); await saveOrAlert(); renderSheet(); };
window.delItem = async i => { current.inventory.splice(i, 1); await saveOrAlert(); renderSheet(); };
const CAST_ABILITY = { Bardo:'cha', Bruxo:'cha', 'Clérigo':'wis', Druida:'wis', Feiticeiro:'cha', Mago:'int', Paladino:'cha', Patrulheiro:'wis', 'Artífice':'int' };
window.saveSpellStats = async () => {
  const atk = sheetEl('spellAtkIn').value, dc = sheetEl('spellDcIn').value;
  current.spellAttackBonus = atk === '' ? null : +atk;
  current.spellSaveDc = dc === '' ? null : +dc;
  current.spellStatsManual = atk !== '' || dc !== '';
  await saveOrAlert(); await refresh();
};
window.autoSpellStats = async () => {
  current.spellStatsManual = false; current.spellAttackBonus = null; current.spellSaveDc = null;
  const ab = CAST_ABILITY[current.className];
  if (ab) { current.spellAttackBonus = current.proficiencyBonus + mod(current.abilities[ab]); current.spellSaveDc = 8 + current.spellAttackBonus; }
  await saveOrAlert(); await refresh();
};
window.saveNotes = async () => { current.features = sheetEl('features').value; current.notes = sheetEl('notes').value; current.feats = sheetEl('featsIn').value.split(',').map(s => s.trim()).filter(Boolean); if (await saveOrAlert()) { await refresh(); alert('Salvo.'); } };
window.editSheet = () => {
  const c = current;
  if (c.npcSheet) { charForm(c, 'Editar ficha completa de NPC', 'modal',
    { npcCampaignId: c.npcCampaignId, npcSheetId: c.id }); return; }
  charForm(c, 'Editar — salvar cria a ficha atualizada (apague a antiga se duplicar)', 'modal');
};
// ---------- Escolhas obrigatórias na ficha aberta (D&D) ----------
// Espécie/classe com opções abrem o pop-up de abas (choices.js) e o
// resultado é aplicado e salvo na ficha. Talento/Aumento e magias
// novas continuam na subida de nível/biblioteca, pra não somar duas
// vezes numa ficha antiga.
function dndSheetChoiceDefs(c) {
  if (!window.CODEX_CHOICES || !c) return [];
  const expertiseOptions = Object.entries(c.skills || {})
    .filter(([, v]) => v >= 1).map(([n]) => n);
  return [
    ...CODEX_CHOICES.dndSpeciesChoices(c.species, { level: c.level }),
    ...CODEX_CHOICES.dndClassChoices(c.className, {
      level: c.level, subclass: c.subclass, chosen: c.choices || {},
      expertiseOptions: expertiseOptions.length ? expertiseOptions : undefined
    }).filter(d => d.kind !== 'asi')
  ];
}
function dndSheetChoiceInitial(c) {
  return Object.assign({}, c.choices || {}, {
    speciesLineage: c.lineage ? [c.lineage] : [],
    subclass: c.subclass ? [c.subclass] : [],
    expertise: Object.entries(c.skills || {})
      .filter(([, v]) => v >= 2).map(([n]) => n)
  });
}
function dndPendingChoiceCount(c) {
  if (!window.CODEX_CHOICES || !c || c.readonly) return 0;
  return CODEX_CHOICES.pending(dndSheetChoiceDefs(c),
    dndSheetChoiceInitial(c)).length;
}
window.openSheetChoices = () => {
  const c = current;
  if (!c || c.readonly || !window.CODEX_CHOICES) return false;
  const defs = dndSheetChoiceDefs(c);
  if (!defs.length) return false;
  return CODEX_CHOICES.open({
    title: 'Escolhas de ' + c.name,
    subtitle: c.species + ' · ' + c.className + ' nível ' + c.level +
      '. Aplicar salva na ficha.',
    choices: defs,
    initial: dndSheetChoiceInitial(c),
    async onApply(values) {
      const old = Object.assign({}, c.choices || {});
      const oldLineage = c.lineage || '';
      const oldSubclass = c.subclass || '';
      c.choices = c.choices || {};
      c.skills = c.skills || {}; c.feats = c.feats || [];
      c.spells = c.spells || [];
      const notes = [];
      Object.entries(values).forEach(([key, value]) => {
        const picked = Array.isArray(value) ? value : [];
        if (key === 'speciesLineage') {
          c.lineage = picked[0] || '';
        } else if (key === 'subclass') {
          c.subclass = picked[0] || '';
        } else if (key === 'expertise') {
          Object.entries(c.skills).forEach(([name, v]) => {
            if (v >= 2 && !picked.includes(name)) c.skills[name] = 1;
          });
          picked.forEach(name => { c.skills[name] = 2; });
        } else {
          c.choices[key] = picked.slice();
        }
        const before = key === 'speciesLineage' ? (oldLineage ? [oldLineage] : [])
          : key === 'subclass' ? (oldSubclass ? [oldSubclass] : [])
          : (old[key] || []);
        if (JSON.stringify(before) !== JSON.stringify(picked) && picked.length) {
          const def = defs.find(d => d.key === key);
          notes.push((def ? def.title : key) + ': ' + picked.join(', '));
        }
      });
      const swapSkill = (oldKey, newKey) => {
        const before = (old[oldKey] || [])[0];
        const after = (values[newKey] || [])[0];
        if (before && before !== after && c.skills[before] === 1) c.skills[before] = 0;
        if (after) c.skills[after] = Math.max(1, c.skills[after] || 0);
      };
      swapSkill('speciesSkill', 'speciesSkill');
      swapSkill('primalKnowledge', 'primalKnowledge');
      const oldFeat = (old.speciesFeat || [])[0];
      const newFeat = (values.speciesFeat || [])[0];
      if (oldFeat && oldFeat !== newFeat) c.feats = c.feats.filter(f => f !== oldFeat);
      if (newFeat && !c.feats.includes(newFeat)) c.feats.push(newFeat);
      const oldStyle = (old.style || [])[0];
      const newStyle = (values.style || [])[0];
      if (oldStyle && oldStyle !== newStyle) c.feats = c.feats.filter(f => f !== oldStyle);
      if (newStyle && !c.feats.includes(newStyle)) c.feats.push(newStyle);
      ['mysticArcanum6','mysticArcanum7','mysticArcanum8','mysticArcanum9',
        'spellMastery1','spellMastery2','signatureSpells'].forEach(key => {
        (values[key] || []).forEach(name => {
          if (c.spells.some(s => s.name === name)) return;
          const s = RULES.SPELLS.find(x => x.name === name);
          c.spells.push({ id:'s' + Math.random().toString(36).slice(2, 8),
            name, level: s ? s.level : 1, prepared: true });
        });
      });
      if (notes.length) {
        const line = 'Escolhas da raça/classe: ' + notes.join(' · ');
        c.features = c.features ? c.features + '\n' + line : line;
      }
      if (await saveOrAlert()) {
        await refresh(); renderSheet();
        alert('Escolhas aplicadas na ficha de ' + c.name + '.');
      }
    }
  });
};
// ---------- Subida de nível guiada: características automáticas + escolhas ----------
let LU = null;
function luPlan(c) {
  const level = c.level + 1;
  const ctx = { subclass: c.subclass, chosen: c.choices || {},
    knownSpells: (c.spells || []).filter(x => x.level > 0).map(x => x.name),
    knownCantrips: (c.spells || []).filter(x => x.level === 0).map(x => x.name) };
  const steps = [{ kind:'features', title:'Novidades do ' + level + 'º nível' }];
  PROGRESSION.choicesForLevel(c.className, level, ctx).forEach(ch => steps.push(ch));
  steps.push({ kind:'review', title:'Confirmar' });
  return { level, steps, picks:{}, step:0, featSearch:'', extraKeys:[], busy:false, applied:false, picksApplied:false };
}
function luStepComplete(st) {
  if (st.kind === 'features' || st.kind === 'review') return true;
  const pick = LU.picks[st.key];
  if (st.kind === 'asi') return !!pick && (pick.type === 'feat' ? !!pick.feat
    : pick.mode === '2' ? !!pick.plus2 : !!pick.plus1a && !!pick.plus1b && pick.plus1a !== pick.plus1b);
  if (st.kind === 'spells') return true; // pode completar depois na ficha
  if (st.kind === 'expertise') {
    const opts = Object.entries((typeof current !== 'undefined' && current && current.skills) || {})
      .filter(([, v]) => v === 1);
    if (!opts.length) return true; // sem perícia pra virar expertise
  } else if (Array.isArray(st.options) && !st.options.length) {
    return true; // etapa sem opções não trava a subida
  }
  const need = st.min != null ? st.min
    : st.required === false ? 0 : (st.count || 0);
  return (Array.isArray(pick) ? pick.length : 0) >= need;
}
function luOptionsHtml(st) {
  const pick = LU.picks[st.key] || [];
  if (st.kind === 'expertise') {
    const opts = Object.entries(current.skills || {}).filter(([, v]) => v === 1).map(([n]) => n);
    if (!opts.length) return '<p class="muted">Nenhuma perícia com proficiência para virar expertise — marque perícias na ficha antes.</p>';
    return '<div class="wiz-grid">' + opts.map(n => `<button type="button" class="wiz-card${pick.includes(n)?' on':''}" onclick="luToggle('${st.key}','${esc(n)}',${st.count})"><b>${esc(n)}</b><span>proficiência dobrada</span></button>`).join('') + '</div>';
  }
  return '<div class="wiz-grid">' + (st.options || []).map(o =>
    `<button type="button" class="wiz-card${pick.includes(o.name)?' on':''}" onclick="luToggle('${st.key}','${esc(o.name).replace(/'/g,"\\'")}',${st.count})"><b>${esc(o.label || o.name)}</b><span>${esc(o.desc || '')}</span></button>`).join('') + '</div>';
}
function luAsiHtml(st) {
  const pick = LU.picks[st.key] || { type:'ability', mode:'2', plus2:'', plus1a:'', plus1b:'', feat:'' };
  const cats = st.epic ? ['Dádiva Épica','Geral'] : ['Geral'];
  const q = LU.featSearch.toLowerCase();
  const feats = (typeof FEATS !== 'undefined' ? FEATS : []).filter(([pt, en, cat]) => cats.includes(cat)
    && (!q || pt.toLowerCase().includes(q) || en.toLowerCase().includes(q)));
  const abOpts = sel => RULES.AB.map(k => `<option value="${k}" ${sel===k?'selected':''}>${RULES.AB_PT[k]} (${current.abilities[k]})</option>`).join('');
  return `<div class="row">
      <button class="small${pick.type==='ability'?'':' ghost'}" onclick="luAsi('${st.key}','type','ability')">Aumento de Atributo</button>
      <button class="small${pick.type==='feat'?'':' ghost'}" onclick="luAsi('${st.key}','type','feat')">Talento${st.epic?' / Dádiva Épica':''}</button>
    </div>` + (pick.type === 'ability' ? `
    <div class="row">
      <button class="small${pick.mode==='2'?'':' ghost'}" onclick="luAsi('${st.key}','mode','2')">+2 em um</button>
      <button class="small${pick.mode==='1-1'?'':' ghost'}" onclick="luAsi('${st.key}','mode','1-1')">+1 em dois</button>
    </div>
    ${pick.mode === '2'
      ? `<label>+2 em <select style="width:auto" onchange="luAsi('${st.key}','plus2',this.value)"><option value="">escolha…</option>${abOpts(pick.plus2)}</select></label>`
      : `<div class="row"><label>+1 em <select style="width:auto" onchange="luAsi('${st.key}','plus1a',this.value)"><option value="">escolha…</option>${abOpts(pick.plus1a)}</select></label>
         <label>+1 em <select style="width:auto" onchange="luAsi('${st.key}','plus1b',this.value)"><option value="">escolha…</option>${abOpts(pick.plus1b)}</select></label></div>`}
    <p class="muted">Máximo 20 em cada atributo.</p>`
  : `<input placeholder="Buscar talento..." value="${esc(LU.featSearch)}" oninput="luFeatSearch(this.value)">
     <div class="feat-scroll">${feats.map(([pt, en, cat, desc]) =>
       `<button type="button" class="wiz-card wide lu-feat${pick.feat===pt?' on':''}" onclick="luAsi('${st.key}','feat','${esc(pt).replace(/'/g,"\\'")}')"><b>${esc(pt)}</b><span>${esc(cat)} · ${esc(desc)}</span></button>`).join('') || '<p class="muted">Nenhum talento encontrado.</p>'}</div>`);
}
function luRender() {
  let ov = document.getElementById('levelUpOverlay');
  if (!ov) { ov = document.createElement('div'); ov.id = 'levelUpOverlay'; document.body.appendChild(ov); }
  const sameStep = ov.dataset.step === String(LU.step);
  const prevBody = ov.querySelector('.wiz-body');
  const bodyScroll = sameStep && prevBody ? prevBody.scrollTop : 0;
  const listScrolls = sameStep
    ? [...ov.querySelectorAll('.feat-scroll')].map(el => el.scrollTop) : [];
  const st = LU.steps[LU.step];
  let body = '';
  if (st.kind === 'features') {
    const feats = PROGRESSION.featuresForLevel(current.className, LU.level);
    body = `<h3>${esc(current.name)} vai para o ${LU.level}º nível de ${esc(current.className)}</h3>
      <p class="muted">PV, proficiência, espaços de magia e recursos sobem sozinhos. Características novas entram na ficha automaticamente:</p>
      <ul class="trait-list">${feats.map(([n, d]) => `<li><b>${esc(n)}:</b> ${esc(d)}</li>`).join('') || '<li>Sem característica nova neste nível — só os números sobem.</li>'}</ul>
      ${LU.steps.length > 2 ? '<p>Depois você escolhe: ' + LU.steps.slice(1, -1).map(x => esc(x.title)).join(' · ') + '.</p>' : ''}`;
  } else if (st.kind === 'review') {
    const lines = LU.steps.slice(1, -1).map(x => {
      const pick = LU.picks[x.key];
      const txt = x.kind === 'asi'
        ? (pick && pick.type === 'feat' ? 'talento ' + pick.feat
          : pick ? (pick.mode === '2' ? '+2 ' + RULES.AB_PT[pick.plus2] : '+1 ' + RULES.AB_PT[pick.plus1a] + ', +1 ' + RULES.AB_PT[pick.plus1b]) : '—')
        : (Array.isArray(pick) && pick.length
          ? pick.map(n => x.kind === 'spells' && typeof spellDisplayName === 'function' ? spellDisplayName(n) : n).join(', ')
          : 'decidir depois');
      return `<li><b>${esc(x.title)}:</b> ${esc(txt)}</li>`;
    }).join('');
    body = `<h3>Confirmar subida para o ${LU.level}º nível?</h3><ul class="trait-list">${lines || '<li>Só números e características automáticas.</li>'}</ul>`;
  } else if (st.kind === 'asi') {
    body = `<h3>${esc(st.title)}</h3>` + luAsiHtml(st);
  } else {
    const pick = LU.picks[st.key] || [];
    body = `<h3>${esc(st.title)} (${pick.length}/${st.count})</h3>` + luOptionsHtml(st)
      + (st.kind === 'spells' ? '<p class="muted">Pode escolher menos agora e completar depois na ficha/biblioteca.</p>' : '');
  }
  ov.innerHTML = `<div class="wiz-box" role="dialog" aria-label="Subir de nível">
    <div class="wiz-head"><h2 style="margin:0">Subir de nível</h2>
      <ol class="wiz-steps">${LU.steps.map((x, i) => `<li class="${i===LU.step?'on':i<LU.step?'done':''}">${esc(x.title)}</li>`).join('')}</ol>
      <button class="small ghost" onclick="luClose()">✕</button></div>
    <div class="wiz-main" style="grid-template-columns:1fr"><div class="wiz-body">${body}</div></div>
    <div class="wiz-foot">
      <button class="ghost" ${LU.step===0?'disabled':''} onclick="luGo(${LU.step-1})">← Voltar</button>
      <span class="muted">${luStepComplete(st) ? 'Tudo certo ✓' : 'Escolha para continuar'}</span>
      ${LU.step < LU.steps.length - 1
        ? `<button ${luStepComplete(st)?'':'disabled'} onclick="luGo(${LU.step+1})">Avançar →</button>`
        : `<button id="luConfirmBtn" ${LU.busy ? 'disabled' : ''} onclick="luConfirm()">${LU.busy ? 'Subindo…' : 'Subir para o ' + LU.level + 'º nível'}</button>`}
    </div></div>`;
  ov.dataset.step = String(LU.step);
  if (sameStep) {
    const nb = ov.querySelector('.wiz-body');
    if (nb) nb.scrollTop = bodyScroll;
    ov.querySelectorAll('.feat-scroll').forEach((el, i) => {
      if (listScrolls[i] != null) el.scrollTop = listScrolls[i];
    });
  }
}
window.luClose = () => { const ov = document.getElementById('levelUpOverlay'); if (ov) ov.remove(); LU = null; };
window.luGo = i => { LU.step = Math.max(0, Math.min(LU.steps.length - 1, i)); luRender(); };
window.luToggle = (key, name, count) => {
  const pick = LU.picks[key] || [];
  LU.picks[key] = pick.includes(name) ? pick.filter(x => x !== name)
    : count === 1 ? [name] : pick.length < count ? [...pick, name] : pick;
  // Subclasse escolhida agora pode abrir escolhas próprias no mesmo
  // nível (ex.: manobras do Mestre de Batalha): entram como abas novas.
  // Trocar de subclasse remove as etapas extras da anterior.
  if (key === 'subclass') {
    (LU.extraKeys || []).forEach(k => { delete LU.picks[k]; });
    LU.steps = LU.steps.filter(st => !(LU.extraKeys || []).includes(st.key));
    LU.extraKeys = [];
    const pickedSub = (LU.picks.subclass || [])[0];
    if (pickedSub) {
      PROGRESSION.choicesForLevel(current.className, LU.level,
        { subclass: pickedSub, chosen: current.choices || {} })
        .filter(x => x.key !== 'subclass' && !LU.steps.some(st => st.key === x.key))
        .forEach(extra => {
          LU.steps.splice(LU.steps.length - 1, 0, extra);
          LU.extraKeys.push(extra.key);
        });
    }
    LU.step = Math.max(0, Math.min(LU.steps.length - 1, LU.step));
  }
  luRender();
};
window.luAsi = (key, field, value) => {
  LU.picks[key] = Object.assign({ type:'ability', mode:'2', plus2:'', plus1a:'', plus1b:'', feat:'' }, LU.picks[key], { [field]: value });
  luRender();
};
window.luFeatSearch = v => { LU.featSearch = v; luRender();
  const inp = document.querySelector('#levelUpOverlay input[placeholder^="Buscar"]');
  if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
window.luConfirm = async () => {
  if (!LU || LU.busy) return;
  LU.busy = true;
  const btn = document.getElementById('luConfirmBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Subindo…'; }
  const picks = LU.picks, level = LU.level;
  try {
    if (!LU.applied) {
      const mode = current.hpMode === 'auto' ? 'avg'
        : confirm('Subir de nível com PV pela média? (Cancelar = rolar o dado de vida)') ? 'avg' : 'roll';
      const r = current.npcSheet && window.GmPanel
        ? await GmPanel.npcSheetAction(current, 'levelup', { mode })
        : await api('/api/characters/levelup', { id: current.id, mode });
      current = r.character;
      LU.hpGain = r.hpGain;
      LU.applied = true; // retry nunca sobe outro nível
    }
    if (!LU.picksApplied) {
      LU.notes = PROGRESSION.applyPicks(current, level, picks);
      LU.picksApplied = true; // ASI não soma duas vezes num retry
      RULES.refreshAutoAttacks(current);
    }
    await saveCurrent(); await refresh(); renderSheet();
    const doneLevel = current.level, hpGain = LU.hpGain, notes = LU.notes || [];
    luClose();
    alert(`Nível ${doneLevel}! PV +${hpGain}, proficiência ${fmt(current.proficiencyBonus)}, espaços e recursos atualizados.`
      + (notes.length ? ' Entrou: ' + notes.join('; ') + '.' : ''));
  } catch (e) {
    alert(e.message + (LU && LU.applied
      ? '\nO nível já subiu — toque em confirmar de novo só pra salvar as escolhas (não sobe outro nível).'
      : ''));
    if (LU) LU.busy = false;
    const b2 = document.getElementById('luConfirmBtn');
    if (b2 && LU) { b2.disabled = false; b2.textContent = 'Subir para o ' + LU.level + 'º nível'; }
  }
};
window.levelUp = async () => {
  if (current.level >= 20) return alert('Nível máximo (20).');
  await loadClassDetails();
  LU = luPlan(current);
  luRender();
};
window.toggleInspiration = async () => { current.inspiration = !current.inspiration; await saveOrAlert(); renderSheet(); };
window.hpApply = async sign => {
  const amt = Math.max(0, parseInt((sheetEl('hpAmt') || {}).value || '0', 10) || 0);
  if (sign < 0) {
    let dmg = amt;
    if (current.hpTemp) { const absorbed = Math.min(current.hpTemp, dmg); current.hpTemp -= absorbed; dmg -= absorbed; }
    current.hpCurrent -= dmg;
    if (current.hpCurrent <= 0) { current.hpCurrent = 0; current.concentration = ''; }
    const saved = await saveOrAlert();
    if (saved) await refresh();
    if (saved && amt > 0 && current.concentration) concentrationCheck(amt);
  } else {
    current.hpCurrent = Math.min(current.hpMax, current.hpCurrent + amt);
    if (current.hpCurrent > 0) current.deathSaves = { successes: 0, failures: 0 };
    await saveOrAlert(); await refresh();
  }
};
window.hpTemp = async () => {
  const amt = Math.max(0, parseInt((sheetEl('hpAmt') || {}).value || '0', 10) || 0);
  current.hpTemp = Math.max(current.hpTemp || 0, amt);
  await saveOrAlert(); renderSheet();
};
window.setArmor = async v => { current.equippedArmor = v; current.acMode = 'auto'; await saveOrAlert(); await refresh(); };
window.setShield = async v => { current.equippedShield = !!v; current.acMode = 'auto'; await saveOrAlert(); await refresh(); };
window.setArmorMagic = async v => { current.armorMagicBonus = Math.max(0, Math.min(3, parseInt(v, 10) || 0)); current.acMode = 'auto'; await saveOrAlert(); await refresh(); };
window.setShieldMagic = async v => { current.shieldMagicBonus = Math.max(0, Math.min(3, parseInt(v, 10) || 0)); if (current.shieldMagicBonus) current.equippedShield = true; current.acMode = 'auto'; await saveOrAlert(); await refresh(); };
window.toggleAcMode = async () => { current.acMode = current.acMode === 'auto' ? 'manual' : 'auto'; await saveOrAlert(); await refresh(); };
window.toggleHpMode = async () => { current.hpMode = current.hpMode === 'auto' ? 'manual' : 'auto'; await saveOrAlert(); await refresh(); };
window.toggleCondition = async n => {
  current.conditions = current.conditions || [];
  current.conditions = current.conditions.includes(n) ? current.conditions.filter(x => x !== n) : [...current.conditions, n];
  if (['Incapacitado','Inconsciente','Paralisado','Atordoado','Petrificado'].includes(n) && current.conditions.includes(n)) current.concentration = '';
  await saveOrAlert(); renderSheet();
};
window.exhaustionChange = async () => { current.exhaustion = ((current.exhaustion || 0) + 1) % 7; await saveOrAlert(); renderSheet(); };
window.setConcentration = async () => { current.concentration = sheetEl('concIn').value.trim(); await saveOrAlert(); renderSheet(); };
window.concentrationCheck = dmg => {
  const dc = Math.max(10, Math.floor((dmg || 0) / 2));
  const bonus = mod(current.abilities.con) + (current.saveProficiencies.con ? current.proficiencyBonus : 0);
  const mode = hasFeat(current, 'War Caster') ? 'adv' : 'normal';
  postRoll({ label: 'Concentração' + (current.concentration ? ' (' + current.concentration + ')' : '') + ' CD ' + dc, bonus, mode }, null).catch(e => alert(e.message));
};
window.resourceUse = async (key, d) => {
  current.resourceState = current.resourceState || {};
  const res = RULES.derive(current).resources.find(r => r.key === key);
  const max = res ? res.max : 99;
  current.resourceState[key] = Math.max(0, Math.min(max, (current.resourceState[key] || 0) + d));
  await saveOrAlert(); renderSheet();
};
window.addWeapon = async () => {
  const name = sheetEl('weaponPick').value; if (!name) return alert('Escolha uma arma do catálogo.');
  const atk = RULES.weaponAttack(current, name, { magicBonus: parseInt(sheetEl('weaponMagic').value || '0', 10) || 0 });
  current.attacks.push(Object.assign({ id: 'a' + Date.now() }, atk));
  if (!current.inventory.some(i => i.name === name)) current.inventory.push({ id: 'i' + Date.now(), name, qty: 1 });
  await saveOrAlert(); renderSheet();
};
window.goldChange = async () => {
  current.gold = Math.max(0, (current.gold || 0) + (parseInt(sheetEl('goldAmt').value || '0', 10) || 0));
  await saveOrAlert(); renderSheet();
};
window.deathSaveMark = async (k, d) => {
  current.deathSaves = current.deathSaves || { successes: 0, failures: 0 };
  current.deathSaves[k] = Math.max(0, Math.min(3, current.deathSaves[k] + d));
  await saveOrAlert(); renderSheet();
};
window.deathSaveReset = async () => { current.deathSaves = { successes: 0, failures: 0 }; await saveOrAlert(); renderSheet(); };
window.deathSaveRoll = async () => {
  const r = await postRoll({ label: 'Teste de resistência contra morte', bonus: 0, mode: 'normal' }, null).catch(e => alert(e.message));
  if (!r) return;
  const die = r.dice && r.dice[0];
  current.deathSaves = current.deathSaves || { successes: 0, failures: 0 };
  if (die === 20) { current.hpCurrent = 1; current.deathSaves = { successes: 0, failures: 0 }; alert('20 natural: você volta com 1 PV!'); }
  else if (die === 1) current.deathSaves.failures = Math.min(3, current.deathSaves.failures + 2);
  // Total (não só o d20): com a tag +1d4 ativa, o d4 conta pro 10+.
  // Desativada, total === die e nada muda. 20/1 natural seguem do d20.
  else if (r.roll.total >= 10) current.deathSaves.successes = Math.min(3, current.deathSaves.successes + 1);
  else current.deathSaves.failures = Math.min(3, current.deathSaves.failures + 1);
  if (current.deathSaves.successes >= 3) alert('Estabilizado.');
  if (current.deathSaves.failures >= 3) alert('Três falhas... o personagem morreu.');
  await saveOrAlert(); await refresh();
};
window.rollControl = async kind => {
  await api('/api/rollcontrol', kind === 'clear' ? { clear: true } : { kind, value: +sheetEl('rcValue').value });
  alert(kind === 'clear' ? 'Cancelado.' : 'Definido para a próxima rolagem.');
};

// ---------- Rolagens ----------
async function postRoll(payload, outEl) {
  // Acompanhando ficha alheia não se rola por ela.
  if (current && current.readonly && !payload.freeRoller) return null;
  // Rolagem de ficha de NPC é secreta: não revela o NPC no feed.
  const npcRoll = current && current.npcSheet && !payload.freeRoller;
  let gmToken = '';
  if (npcRoll) { try { gmToken = sessionStorage.getItem('gmToken:' + current.npcCampaignId) || ''; } catch (e) {} }
  const body = Object.assign({
    campaignId: npcRoll ? current.npcCampaignId : activeCampaign,
    characterName: current && !current.readonly ? current.name : me.username,
    secret: !!npcRoll, gmToken }, payload);
  // Tag +1d4 do Aurelian: só rolagem de d20 da ficha (ataque, teste,
  // perícia, salvaguarda, iniciativa, concentração, morte). Dano,
  // macros e rolador livre vão por expressão (body.expr) e não
  // recebem; ficha somente-leitura nem chega aqui.
  if (!body.expr && !payload.freeRoller && current && !current.readonly && !current.npcSheet) {
    body.characterId = current.id;
    if (normName(current.name) === 'aurelian steelguard') body.starMark = !!current.starMark;
    // Ataque com arma: servidor confere ficha salva (Devoção, corpo a
    // corpo pelo índice) e soma o Carisma se a Arma Sagrada estiver
    // ativa. O estado vai junto pra valer o toque recém-feito mesmo
    // com a gravação ainda em fila; o bônus enviado já vai sem ela.
    if (payload.weaponAttack) {
      body.weaponAttack = true;
      body.attackIndex = payload.attackIndex;
      body.sacredWeapon = !!current.sacredWeapon;
    }
  }
  if (!body.expr && !payload.freeRoller && plusD4On(current)) body.plusD4 = true;
  const r = await api('/api/roll', body);
  showTray(true); updateTray(r.roll, r.crit, r.fumble);
  if (outEl) outEl.innerHTML = `<div class="big">${r.roll.total}</div><p style="text-align:center">${esc(r.roll.label)} · ${esc(r.roll.detail)}</p>`;
  loadFeed();
  if (window.RollHistory) RollHistory.refresh();
  return r;
}
window.doRoll = (label, bonus, kind, opts) => {
  let mode = rollMode;
  if (mode === 'normal' && current && kind) {
    const suggested = RULES.conditionMode(current, kind);
    if (suggested) mode = suggested;
  }
  if (current && current.exhaustion) bonus -= 2 * current.exhaustion;
  postRoll(Object.assign({ label: label + (current && current.exhaustion ? ' (exaustão ' + current.exhaustion + ')' : ''), bonus, mode }, opts || {}), null).catch(e => alert(e.message));
};
window.doExpr = (expr, label) => postRoll({ label, expr }, null).catch(e => alert(e.message));
[4,6,8,10,12,20,100].forEach(d => {
  const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'd' + d;
  b.onclick = () => { $('expr').value = '1d' + d; $('exprRoll').click(); };
  $('diceBtns').appendChild(b);
});
$('exprRoll').onclick = () => postRoll({ label: 'Rolador livre', expr: $('expr').value.trim(), freeRoller: true }, $('rollOut')).catch(e => alert(e.message));

// ---------- Gaveta da campanha sobre o mapa ----------
// Entrar numa campanha abre o mapa limpo. A sala inteira (o mesmo
// #campRoom de antes: personagens, anotações, World Building, escudo,
// fichas do grupo, Mesa viva, apresentar e feed/chat) é movida pra
// dentro da gaveta lateral; fechada, sobra só a abinha na parede
// esquerda pra puxar. Nada é duplicado: é o mesmo DOM, com os mesmos
// painéis e permissões de sempre.
let campaignDrawerOpen = false;
let campaignExiting = false;
const campRoomHome = $('campRoom') ? $('campRoom').parentNode : null;
function mountCampaignDrawer() {
  const drawer = $('campaignDrawer'), body = $('campaignDrawerBody'), room = $('campRoom');
  if (!drawer || !body || !room) return;
  if (room.parentNode !== body) body.appendChild(room);
  room.classList.remove('hidden');
  drawer.classList.remove('hidden');
}
function unmountCampaignDrawer() {
  const drawer = $('campaignDrawer'), room = $('campRoom');
  setCampaignDrawer(false);
  if (drawer) drawer.classList.add('hidden');
  if (room && campRoomHome && room.parentNode !== campRoomHome) campRoomHome.appendChild(room);
  if (room) room.classList.add('hidden');
}
window.setCampaignDrawer = open => {
  campaignDrawerOpen = !!open;
  const drawer = $('campaignDrawer'), panel = $('campaignDrawerPanel'), tab = $('campaignDrawerTab');
  if (!drawer || !panel || !tab) return;
  drawer.classList.toggle('open', campaignDrawerOpen);
  panel.setAttribute('aria-hidden', campaignDrawerOpen ? 'false' : 'true');
  if ('inert' in panel) panel.inert = !campaignDrawerOpen;
  tab.setAttribute('aria-expanded', campaignDrawerOpen ? 'true' : 'false');
  tab.title = campaignDrawerOpen
    ? 'Recolher os arquivos da campanha'
    : 'Puxar os arquivos da campanha';
  const chev = $('campaignDrawerChev');
  if (chev) chev.textContent = campaignDrawerOpen ? '‹' : '›';
};
window.toggleCampaignDrawer = () => setCampaignDrawer(!campaignDrawerOpen);
// Atalhos da gaveta: abrem a gaveta e rolam até a seção pedida.
// Loja/sessão/música moram nas abas da Mesa viva (leva2.js); escudo
// do jogador é o "Revelado pelo mestre" (gm.js), como na sala antiga.
window.campaignDrawerJump = section => {
  if (!openCampaignId) return;
  const c = campaigns.find(x => x.id === openCampaignId);
  const owner = !!(c && c.isOwner);
  let targetId = 'campRoomCard';
  if (section === 'notes') targetId = 'campNotesCard';
  else if (section === 'world') targetId = 'worldPanel';
  else if (section === 'sheets') targetId = 'campSheetsCard';
  else if (section === 'members') targetId = 'campMembersCard';
  else if (section === 'present') targetId = 'campPresentCard';
  else if (section === 'chat') targetId = 'campChatCard';
  else if (section === 'gm') {
    if (!owner && window.openRevealed) openRevealed(openCampaignId);
    const gm = $('gmPanel');
    targetId = gm && gm.innerHTML && !gm.classList.contains('hidden')
      ? 'gmPanel' : 'campMasterCard';
  } else if (section === 'shop' || section === 'session' || section === 'music') {
    if (window.Leva2) Leva2.setTab(
      section === 'shop' ? 'loja' : section === 'session' ? 'sessoes' : 'musica');
    targetId = 'leva2Panel';
  }
  setCampaignDrawer(true);
  requestAnimationFrame(() => {
    const body = $('campaignDrawerBody'), target = $(targetId) || $('campRoomCard');
    if (!body || !target) return;
    const top = body.scrollTop +
      target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    body.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  });
};
// Puxar a abinha com o dedo/mouse também abre e fecha (clique simples
// continua valendo). Arrastar mexe só no transform/left da gaveta.
(function wireCampaignDrawerTab() {
  const drawer = $('campaignDrawer'), panel = $('campaignDrawerPanel'), tab = $('campaignDrawerTab');
  if (!drawer || !panel || !tab) return;
  let drag = null, suppressClickUntil = 0;
  tab.addEventListener('click', () => {
    if (Date.now() < suppressClickUntil) return;
    toggleCampaignDrawer();
  });
  tab.addEventListener('pointerdown', e => {
    if (e.button !== undefined && e.button !== 0) return;
    drag = {
      id: e.pointerId, startX: e.clientX, moved: false,
      width: panel.getBoundingClientRect().width || 320,
      base: campaignDrawerOpen ? 0 : -(panel.getBoundingClientRect().width || 320),
      x: campaignDrawerOpen ? 0 : -(panel.getBoundingClientRect().width || 320)
    };
    try { tab.setPointerCapture(e.pointerId); } catch (err) { /* clique ainda funciona */ }
  });
  tab.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 5) drag.moved = true;
    if (!drag.moved) return;
    drag.x = Math.max(-drag.width, Math.min(0, drag.base + dx));
    drawer.classList.add('dragging');
    panel.style.visibility = 'visible';
    panel.style.transform = 'translateX(' + drag.x + 'px)';
    tab.style.left = (drag.width + drag.x) + 'px';
    e.preventDefault();
  });
  const finish = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved, x = drag.x, width = drag.width;
    drag = null;
    drawer.classList.remove('dragging');
    panel.style.transform = '';
    panel.style.visibility = '';
    tab.style.left = '';
    if (wasDrag) {
      suppressClickUntil = Date.now() + 350;
      setCampaignDrawer(x > -width / 2);
    }
  };
  tab.addEventListener('pointerup', finish);
  tab.addEventListener('pointercancel', finish);
  // Esc recolhe a gaveta antes de o mapa interpretar como "voltar".
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !campaignDrawerOpen || !openCampaignId) return;
    e.preventDefault(); e.stopPropagation();
    setCampaignDrawer(false);
  }, true);
})();
// Voltar/fechar o mapa (botão ou Esc no map.js) sai da campanha:
// o mapa é a tela principal dela agora, não uma tela separada.
window.__campaignMapClosed = id => {
  if (!campaignExiting && openCampaignId === id) exitCampaign();
};

// ---------- Campanhas: pastas fechadas + mapa com gaveta ----------
// A aba mostra só as pastas. Entrar numa pasta abre direto o mapa,
// com a sala recolhida na gaveta lateral (abinha da esquerda).
window.showCampCreate = () => {
  $('campHome').classList.add('hidden');
  $('campRoom').classList.add('hidden');
  $('campCreate').classList.remove('hidden');
  if ($('campMasterUser') && me) $('campMasterUser').textContent = me.username;
  window.scrollTo(0, 0);
};
window.exitCampCreate = () => {
  $('campCreate').classList.add('hidden');
  if (openCampaignId) $('campRoom').classList.remove('hidden');
  else $('campHome').classList.remove('hidden');
};
$('newCampBtn').onclick = () => showCampCreate();
$('campCreateBack').onclick = () => exitCampCreate();
$('campCreateBtn').onclick = async () => {
  const err = $('campCreateErr');
  const gmPassword = $('campGmPass').value;
  if (gmPassword.length < 4) { err.textContent = 'Defina a senha de mestre da campanha (pelo menos 4 caracteres). É ela que libera o Escudo do mestre.'; return; }
  if (gmPassword !== $('campGmPass2').value) { err.textContent = 'A confirmação não bate com a senha de mestre.'; return; }
  err.textContent = '';
  try { const r = await api('/api/campaigns', { name: $('campName').value.trim(), description: $('campDesc').value, gmPassword });
    $('campName').value = ''; $('campDesc').value = ''; $('campGmPass').value = ''; $('campGmPass2').value = '';
    await refresh(); enterCampaign(r.id);
    if (r.code) alert('Campanha criada! Código para os jogadores entrarem: ' + r.code + '\nGuarde a senha de mestre: é ela que libera o Escudo do mestre dentro da campanha.'); }
  catch (e) { err.textContent = e.message; }
};
$('campJoin').onclick = async () => {
  try { const r = await api('/api/campaigns/join', { code: $('campJoinCode').value.trim() });
    $('campJoinCode').value = ''; await refresh();
    if (r.status === 'pending') {
      alert('Pedido enviado pra mesa ' + r.name + '.\n\nVocê está aguardando aprovação: ' +
        'o mestre foi notificado e precisa permitir sua entrada. ' +
        'Quando ele aprovar, a campanha abre pra você aqui.');
      return;
    }
    enterCampaign(r.id);
    alert('Você entrou na campanha ' + r.name + '. Ligue seu personagem nela para aparecer no mapa.'); }
  catch (e) { alert(e.message); }
};
function renderCampaigns() {
  $('campList').innerHTML = campaigns.length ? campaigns.map(c => {
    if (c.status === 'pending' || c.status === 'denied') {
      const pending = c.status === 'pending';
      return `<div class="camp-folder ${c.status}" aria-label="Campanha ${esc(c.name)}">
      <b>${esc(c.name)}</b>
      <span class="folder-meta">Mestre: ${nickHtml(c.ownerName || '', c.ownerNickStyle)}${c.description ? '<br>' + esc(c.description) : ''}</span>
      <span class="folder-wait">${pending ? '⏳ Aguardando aprovação do mestre' : '🚫 Pedido recusado pelo mestre'}</span>
      <p class="muted">${pending
        ? 'O mestre foi notificado; você entra quando ele permitir.'
        : 'Peça de novo com o código do mestre, se quiser.'}</p>
      <div class="row"><button type="button" class="small ghost" onclick="cancelJoinRequest(${c.id})">${pending ? 'Cancelar pedido' : 'Dispensar aviso'}</button></div>
    </div>`;
    }
    return `<button type="button" class="camp-folder" onclick="enterCampaign(${c.id})" aria-label="Entrar na campanha ${esc(c.name)}">
      ${activeCampaign === c.id ? '<span class="folder-active">ativa</span>' : ''}
      <b>${esc(c.name)}</b>
      <span class="folder-meta">${c.isOwner ? 'Você é o mestre' : 'Mestre: ' + nickHtml(c.ownerName || '', c.ownerNickStyle)}
        · ${c.memberCount || 0} jogador(es)${c.description ? '<br>' + esc(c.description) : ''}</span>
      ${c.isOwner && c.pendingCount ? `<span class="folder-pending-count">🔔 ${c.pendingCount} pedido(s) de entrada aguardando</span><br>` : ''}
      <span class="folder-open">Entrar direto no mapa →</span>
    </button>`;
  }).join('')
    : '<p class="muted">Nenhuma campanha ainda. Toque em “Nova campanha” pra criar a sua ou entrar com o código de um mestre.</p>';
  updateJoinBadges();
}
window.enterCampaign = id => {
  const target = campaigns.find(x => x.id === id);
  if (target && (target.status === 'pending' || target.status === 'denied')) {
    alert(target.status === 'pending'
      ? 'Você está aguardando aprovação do mestre pra entrar nesta mesa.'
      : 'O mestre recusou seu pedido pra entrar nesta mesa.');
    return;
  }
  if (openCampaignId !== id) { campNotes = null; campNoteKind = 'private'; }
  openCampaignId = id; activeCampaign = id;
  if (window.GmPanel) GmPanel.onCampaignChange(id);
  $('campCreate').classList.add('hidden');
  $('campHome').classList.add('hidden');
  // A sala vai pra gaveta recolhida e o mapa abre limpo por cima.
  mountCampaignDrawer();
  setCampaignDrawer(false);
  renderCampaigns(); renderCampRoom(); loadFeed();
  if (current) renderSheet();
  window.scrollTo(0, 0);
  if (window.openCampaignMap) openCampaignMap(id);
};
window.exitCampaign = () => {
  if (campaignExiting) return;
  campaignExiting = true;
  try {
    openCampaignId = null; campNotes = null;
    clearTimeout(campNoteTimer);
    if (window.GmPanel) GmPanel.close();
    if (window.WorldPanel) WorldPanel.close();
    if (window.Leva2) Leva2.close();
    unmountCampaignDrawer();
    if (window.closeCampaignMap) closeCampaignMap();
    $('campRoom').innerHTML = '';
    $('campHome').classList.remove('hidden');
    renderCampaigns();
    window.scrollTo(0, 0);
    if (codexSystem === 'tormenta20') {
      $('app').classList.add('hidden');
      if ($('tormentaApp')) $('tormentaApp').classList.remove('hidden');
      if (window.TormentaPanel) TormentaPanel.open();
    }
  } finally {
    campaignExiting = false;
  }
};
// Sala da campanha aberta: tudo dela fica aqui dentro (na gaveta
// lateral sobre o mapa — ver mountCampaignDrawer).
function renderCampRoom() {
  const c = campaigns.find(x => x.id === openCampaignId);
  if (!c) { exitCampaign(); return; }
  const drawerBody = $('campaignDrawerBody');
  const drawerScroll = drawerBody ? drawerBody.scrollTop : 0;
  if ($('campaignDrawerTitle')) $('campaignDrawerTitle').textContent = c.name;
  if ($('drawerSheetsBtn')) $('drawerSheetsBtn').classList.toggle('hidden', !c.isOwner);
  if ($('drawerMembersBtn')) $('drawerMembersBtn').classList.toggle('hidden', !c.isOwner);
  updateJoinBadges();
  if ($('drawerGmBtn')) $('drawerGmBtn').textContent =
    c.isOwner ? '🛡️ Escudo' : '📜 Revelado';
  // Preserva o Escudo aberto e a senha digitada ao atualizar a sala.
  const oldPanel = $('gmPanel');
  const keepPanel = oldPanel && oldPanel.innerHTML ? oldPanel : null;
  if (keepPanel) keepPanel.remove();
  const oldPass = $('masterPass') ? $('masterPass').value : '';
  const linked = characters.filter(ch => (ch.campaignIds || []).includes(c.id));
  $('campRoom').innerHTML = `
    <div class="screen-head"><button class="ghost" onclick="exitCampaign()">← Campanhas</button>
      <h2>📁 ${esc(c.name)}</h2></div>
    <div class="card" id="campRoomCard">
      ${c.description ? `<p style="margin-top:0">${esc(c.description)}</p>` : ''}
      <p class="muted">${c.isOwner && c.mine === false
        ? 'Mestre: ' + nickHtml(c.ownerName || '', c.ownerNickStyle) + ' · ' + (c.memberCount || 0) + ' jogador(es) dentro' + (c.isCoGm ? ' · 🛡️ você é co-mestre' : ' · 👑 você está acompanhando como ADM (só você vê isso)')
        : c.isOwner
        ? 'Você é o mestre desta campanha. Código dos jogadores: <b>' + esc(c.code || '') + '</b> · ' + (c.memberCount || 0) + ' jogador(es) dentro'
        : 'Mestre: ' + nickHtml(c.ownerName || '', c.ownerNickStyle) + ' · ' + (c.memberCount || 0) + ' jogador(es) dentro'}</p>
      <div class="row">
        <button onclick="setCampaignDrawer(false)">🗺 Voltar ao mapa</button>
        <details class="gear-menu"><summary aria-label="Opções da campanha" title="Revelado, backup e sair/apagar">⚙️</summary><div class="gear-pop">
        <button class="small ghost" onclick="openRevealed(${c.id})">📜 Revelado pelo mestre</button>
        <button class="small ghost" onclick="exportCampaignJson(${c.id})" title="Baixar backup JSON da campanha (sem senhas; jogador baixa só o que vê)">⬇ Backup JSON</button>
        ${c.isOwner && c.mine === false ? '' : `<button class="small ghost gear-danger" onclick="delCampaign(${c.id})">${c.mine ? 'Apagar campanha' : 'Sair da campanha'}</button>`}
        </div></details>
      </div>
      <h3>Meus personagens nesta campanha</h3>
      <p>${characters.length ? characters.map(ch => `<label style="display:inline;font-weight:normal"><input type="checkbox" style="width:auto" ${(ch.campaignIds||[]).includes(c.id)?'checked':''} onchange="linkChar(${ch.id},${c.id},this.checked)"> ${esc(ch.name)}</label>`).join(' · ')
        : '<span class="muted">Você ainda não tem personagem. Crie um na aba Personagens.</span>'}</p>
      <p class="muted">${linked.length ? 'Ligado(s): ' + linked.map(ch => esc(ch.name)).join(', ') + '. Personagem ligado aparece no mapa e rola pra esta campanha.' : 'Nenhum personagem seu ligado ainda — marque acima pra aparecer no mapa.'}</p>
      ${linked.some(ch => portraitSrc(ch)) ? `<div class="row">${linked.filter(ch => portraitSrc(ch)).map(ch =>
        presentButtonHtml({ campaignId: c.id, characterId: ch.id, title: ch.name,
          label: '📣 Mostrar ' + ch.name + ' pra mesa' })).join('')}</div>` : ''}
    </div>

    ${c.isOwner ? `
    <div class="card" id="campMembersCard" aria-label="Jogadores da mesa">
      <h2>👥 Jogadores da mesa</h2>
      ${(c.pendingRequests || []).length ? `<h3>🔔 Pedidos de entrada</h3>
      ${c.pendingRequests.map(r => `<div class="member-row">
        <span class="who"><b>${nickHtml(r.nick || r.username, r.nickStyle)}</b>${r.nick && r.nick !== r.username ? ' <span class="muted">@' + esc(r.username) + '</span>' : ''} pediu pra entrar${r.requestedAt ? ' <span class="muted">em ' + new Date(r.requestedAt).toLocaleString('pt-BR') + '</span>' : ''}</span>
        <button class="small" onclick="campaignMemberAction(${c.id}, ${r.userId}, 'approve')">✅ Permitir</button>
        <button class="small ghost" onclick="campaignMemberAction(${c.id}, ${r.userId}, 'deny')">Recusar</button>
      </div>`).join('')}` : '<p class="muted">Nenhum pedido aguardando. Quem usar o código da mesa aparece aqui.</p>'}
      <h3>Na mesa</h3>
      ${(c.members || []).length ? c.members.map(m =>
        `<div class="member-row"><span class="who">🎲 <b>${nickHtml(m.nick || m.username, m.nickStyle)}</b>${m.nick && m.nick !== m.username ? ' <span class="muted">@' + esc(m.username) + '</span>' : ''}</span></div>`).join('')
        : '<p class="muted">Nenhum jogador dentro ainda.</p>'}
      ${(c.bannedMembers || []).length ? `<h3>Banidos</h3>
      ${c.bannedMembers.map(b => `<div class="member-row">
        <span class="who">🚫 <b>${nickHtml(b.nick || b.username, b.nickStyle)}</b>${b.nick && b.nick !== b.username ? ' <span class="muted">@' + esc(b.username) + '</span>' : ''}</span>
        <button class="small ghost" onclick="campaignMemberAction(${c.id}, ${b.userId}, 'unban')">Desbanir</button>
      </div>`).join('')}
      <p class="muted">Desbanir só libera pedir de novo pelo código.</p>` : ''}
      ${(c.members || []).length ? `<details class="ban-details">
        <summary>···</summary>
        <p class="muted" style="font-size:12px">Opções avançadas: banir tira o jogador da mesa na hora e impede ele de pedir entrada de novo pelo código.</p>
        ${c.members.map(m => `<div class="member-row">
          <span class="who" style="font-size:13px">${nickHtml(m.nick || m.username, m.nickStyle)}</span>
          <button type="button" class="ghost ban-tiny" onclick="banCampaignMember(${c.id}, ${m.userId})">banir</button>
        </div>`).join('')}
      </details>` : ''}
    </div>` : ''}
    ${c.isOwner ? `
    <div class="card" id="campSheetsCard" aria-label="Fichas do grupo">
      <h2>👁 Fichas do grupo — acompanhamento do mestre</h2>
      <p class="muted">Só leitura, com PV atual. Quem edita é o dono da ficha.</p>
      <div id="campSheets"><p class="muted">Carregando fichas do grupo...</p></div>
    </div>
    <div class="master-login" id="campMasterCard" aria-label="Login do mestre">
      <h2>🛡️ Login do mestre</h2>
      <p class="muted">Senha do mestre pra liberar anotações, preparos, NPCs secretos, bestiário e o Escudo. Jogador não vê nada disso.</p>
      <div class="row">
        <input id="masterPass" type="password" autocomplete="current-password" style="flex:1;min-width:180px"
          placeholder="${c.gmPasswordSet ? 'Senha do mestre' : 'Senha do mestre (se você definiu uma)'}"
          onkeydown="if(event.key==='Enter')masterLogin(${c.id})">
        <button onclick="masterLogin(${c.id})">🔓 Entrar como mestre</button>
      </div>
      <p class="err" id="masterLoginErr"></p>
      ${c.gmPasswordSet ? '<p class="muted">Aberto enquanto você usa o site; tranca após 1 hora parado.</p>'
        : '<p class="muted">Sem senha ainda: entre e defina uma nas configurações do escudo.</p>'}
    </div>` : ''}
    <div id="gmPanel" class="hidden" aria-label="Escudo do mestre"></div>
    <div class="card" id="campNotesCard" aria-label="Anotações da campanha">
      <h2>📝 Anotações</h2>
      <div class="notes-tabs" role="tablist" aria-label="Tipo de anotação">
        <button type="button" id="noteTabPrivate" onclick="setCampNoteKind('private')">🔒 Minha anotação privada</button>
        <button type="button" id="noteTabShared" onclick="setCampNoteKind('shared')">👥 Anotação em conjunto</button>
      </div>
      <p class="muted" id="campNoteHint"></p>
      <textarea id="campNoteText" placeholder="Escreva aqui..." oninput="campNoteDraft(this.value)"></textarea>
      <div class="row" style="margin-top:8px">
        <button onclick="saveCampNote()">Salvar anotação</button>
        <button class="ghost" onclick="loadCampNotes(true)">Atualizar</button>
        <span class="muted" id="campNoteMeta"></span>
      </div>
      <p class="err" id="campNoteErr"></p>
    </div>
    <div class="card" id="worldPanel" aria-label="World Building"></div>
    <div id="campaignPlusPanel" aria-label="Campanha viva"></div>
    <div id="leva2Panel" aria-label="Mesa viva"></div>
    <div id="campPresentCard">${window.PresentPanel ? PresentPanel.senderHtml(c.id,
      { isOwner: c.isOwner, characters: linked }) : ''}</div>
    <div class="card" id="campChatCard"><h2>🎲 Rolagens e chat <span class="muted" id="feedTitle"></span></h2>
      <form class="row" onsubmit="return sendFeedChat(event)">
        <input id="feedChatInput" maxlength="1000" autocomplete="off" placeholder="Escrever pra mesa..." style="flex:1;min-width:180px">
        <button type="submit">Enviar</button>
        <button type="button" class="ghost" onclick="if(window.RollHistory)RollHistory.openFull()">Histórico completo</button>
      </form>
      <p class="muted" id="feedChatHint" style="margin:6px 0 0"></p>
      <div id="feed" class="feed" style="margin-top:10px"></div></div>`;
  if (keepPanel) $('gmPanel').replaceWith(keepPanel);
  if (c.isOwner) loadCampSheets(c.id).catch(() => {});
  if (oldPass && $('masterPass')) $('masterPass').value = oldPass;
  renderCampNote();
  if (window.WorldPanel) WorldPanel.mount(c.id, c.isOwner);
  if (window.Leva2) Leva2.mount(c.id, c.isOwner);
  if (window.CampaignPlus) CampaignPlus.mount(c.id, c.isOwner);
  if (window.syncFeedChatHint) syncFeedChatHint();
  loadCampNotes().catch(() => {});
  loadFeed().catch(() => {});
  if (drawerBody) drawerBody.scrollTop = drawerScroll;
}
// ---------- Anotações da campanha: privada + em conjunto ----------
window.setCampNoteKind = kind => { campNoteKind = kind; renderCampNote(); };
window.campNoteDraft = value => {
  if (openCampaignId) campNoteDrafts[openCampaignId + ':' + campNoteKind] = value;
};
function renderCampNote() {
  const ta = $('campNoteText'); if (!ta) return;
  const priv = campNoteKind === 'private';
  $('noteTabPrivate').classList.toggle('on', priv);
  $('noteTabShared').classList.toggle('on', !priv);
  $('campNoteHint').textContent = priv
    ? 'Só você vê e edita esta anotação — nem o mestre nem os outros jogadores.'
    : 'Todos da campanha veem e editam esta anotação.';
  const saved = campNotes ? (priv ? campNotes.private : campNotes.shared) : null;
  const draft = openCampaignId ? campNoteDrafts[openCampaignId + ':' + campNoteKind] : undefined;
  ta.value = draft !== undefined ? draft : (saved ? saved.text || '' : '');
  const meta = $('campNoteMeta');
  if (meta) {
    if (draft !== undefined && saved && draft !== (saved.text || '')) meta.textContent = 'Alterações não salvas.';
    else if (saved && saved.updatedAt) meta.textContent = 'Última edição' +
      (!priv && saved.updatedByName ? ' de ' + saved.updatedByName : '') +
      ' em ' + new Date(saved.updatedAt).toLocaleString('pt-BR') + '.';
    else meta.textContent = 'Nenhuma anotação salva ainda.';
  }
}
async function loadCampNotes(force) {
  const campId = openCampaignId;
  if (!campId || !$('campNoteText')) return;
  const d = await api('/api/campaign-notes?campaignId=' + campId);
  if (openCampaignId !== campId) return; // saiu/trocou de campanha
  campNotes = d;
  if (force) delete campNoteDrafts[campId + ':' + campNoteKind];
  renderCampNote();
  // A conjunta atualiza sozinha enquanto a sala está aberta (sem apagar
  // o que a pessoa está escrevendo: rascunho tem prioridade na tela).
  clearTimeout(campNoteTimer);
  campNoteTimer = setTimeout(() => {
    if (openCampaignId === campId && document.visibilityState !== 'hidden') loadCampNotes().catch(() => {});
    else if (openCampaignId === campId) { clearTimeout(campNoteTimer);
      campNoteTimer = setTimeout(() => loadCampNotes().catch(() => {}), 15000); }
  }, 8000);
}
window.loadCampNotes = loadCampNotes;
window.saveCampNote = async () => {
  const campId = openCampaignId, kind = campNoteKind;
  const err = $('campNoteErr');
  try {
    const r = await api('/api/campaign-notes', { campaignId: campId, kind, text: $('campNoteText').value });
    delete campNoteDrafts[campId + ':' + kind];
    if (err) err.textContent = '';
    await loadCampNotes();
    if ($('campNoteMeta')) $('campNoteMeta').textContent = 'Salvo em ' + new Date(r.updatedAt).toLocaleString('pt-BR') + '.';
  } catch (e) { if (err) err.textContent = e.message; else alert(e.message); }
};
// Login do mestre: mesma senha do escudo. Certa = arquivos liberados.
window.masterLogin = async id => {
  const err = $('masterLoginErr');
  try {
    await GmPanel.masterLogin(id, $('masterPass').value);
    if (err) err.textContent = '';
  } catch (e) { if (err) err.textContent = e.message; else alert(e.message); }
};
window.setCampaign = id => enterCampaign(id);
window.delCampaign = async id => { const c = campaigns.find(x => x.id === id); const own = c && c.code;
  if (confirm(own ? 'Apagar campanha (e o mapa)? As fichas continuam.' : 'Sair desta campanha?')) {
    await api('/api/campaigns/delete', { id });
    if (activeCampaign === id) activeCampaign = null;
    if (openCampaignId === id) exitCampaign();
    refresh(); } };
window.linkChar = async (charId, campId, link) => { await api('/api/link', { characterId: charId, campaignId: campId, link }); refresh(); };

function spellChatHtml(x) {
  const sp = x.spell || {};
  const author = x.nick || x.username;
  const authorHtml = nickHtml(author, x.nickStyle);
  const who = x.characterName
    ? esc(x.characterName) + (author && author !== x.characterName ? ' (' + authorHtml + ')' : '')
    : authorHtml;
  const level = sp.level === 0 ? 'truque' : 'magia de ' + sp.level + 'º nível';
  const cost = sp.level === 0 ? 'sem gastar espaço'
    : sp.freeUsed ? 'uso gratuito do talento'
    : sp.slotUsed ? 'espaço de ' + sp.slotLevel + 'º nível gasto' : '';
  const facts = [sp.damage, sp.dc != null ? 'CD ' + sp.dc + (sp.save ? ' de ' + sp.save : '') : '',
    sp.attackBonus != null ? 'ataque de magia ' + fmt(sp.attackBonus) : '',
    sp.concentration ? 'concentração' : ''].filter(Boolean).join(' · ');
  return `<div class="spell-chat"><span class="spell-chat-icon" aria-hidden="true">✨</span><span class="spell-chat-body">
    <b>${who}</b> conjurou <b>${esc(sp.displayName || sp.name || 'magia')}</b>
    <span class="muted">(${level}${cost ? ' · ' + cost : ''}) · ${new Date(x.at).toLocaleString('pt-BR')}</span>
    ${sp.summary ? `<br>${esc(sp.summary)}` : ''}
    ${facts ? `<br><b>${esc(facts)}</b>` : ''}
    ${sp.detail ? `<br><span class="muted">${esc(sp.detail)}</span>` : ''}</span></div>`;
}
async function loadFeed() {
  if (!$('feed')) return; // feed mora dentro da sala da campanha
  const r = await api('/api/rolls' + (activeCampaign ? '?campaignId=' + activeCampaign : ''));
  const ft = $('feedTitle'), fd = $('feed');
  if (!fd) return;
  if (ft) ft.textContent = activeCampaign ? '— ' + ((campaigns.find(c => c.id === activeCampaign) || {}).name || '') : '— todas';
  fd.innerHTML = r.rolls.length ? r.rolls.map(x => x.kind === 'chat' && x.spell
    ? spellChatHtml(x)
    : x.kind === 'chat'
    ? `<div>💬 <b>${x.characterName ? esc(x.characterName) + ((x.nick || x.username) && (x.nick || x.username) !== x.characterName ? ' (' + nickHtml(x.nick || x.username, x.nickStyle) + ')' : '') : nickHtml(x.nick || x.username, x.nickStyle)}</b> <span class="muted">${new Date(x.at).toLocaleString('pt-BR')}</span><br>${esc(x.text)}</div>`
    : `<div><span class="total">${x.total}</span> <b>${esc(x.characterName)}</b> · ${esc(x.label)}<br><span class="muted">${esc(x.detail)} · ${new Date(x.at).toLocaleString('pt-BR')}</span></div>`).join('')
    : '<p class="muted">Nenhuma rolagem ou mensagem ainda.</p>';
}
window.sendFeedChat = ev => {
  ev.preventDefault();
  const input = $('feedChatInput');
  if (!input || !window.RollHistory) return false;
  RollHistory.sendChat(input.value)
    .then(() => { input.value = ''; loadFeed().catch(() => {}); })
    .catch(e => alert(e.message));
  return false;
};

// ---------- Fichas do grupo (mestre acompanhando, só leitura) ----------
async function loadCampSheets(campId) {
  const box = $('campSheets'); if (!box) return;
  const d = await api('/api/campaign-sheets?campaignId=' + campId);
  if (!$('campSheets')) return; // saiu da sala enquanto carregava
  $('campSheets').innerHTML = d.characters.length ? d.characters.map(ch => `
    <div class="skill"><span>${portraitImg(ch, 'portrait-img portrait-chip')} <b>${esc(ch.name)}</b>
      <span class="muted">${esc(ch.className)}${ch.subclass ? ' · ' + esc(ch.subclass) : ''} nível ${ch.level} · ${esc(ch.species)} · jogador: ${nickHtml(ch.ownerName, ch.ownerNickStyle)}</span><br>
      <span class="muted">PV ${ch.hpCurrent}/${ch.hpMax}${ch.hpTemp ? ' (+' + ch.hpTemp + ' temp)' : ''} · CA ${ch.armorClass}${(ch.conditions || []).length ? ' · ' + esc(ch.conditions.join(', ')) : ''}${ch.concentration ? ' · concentrando: ' + esc(ch.concentration) : ''}</span></span>
      <span class="row" style="margin:0">${portraitSrc(ch) ? presentButtonHtml({
        campaignId: campId, characterId: ch.id, title: ch.name,
        label: '📣 Apresentar' }) : ''}
      <button class="small" onclick="viewCampSheet(${campId}, ${ch.id})">👁 Ver ficha</button></span></div>`).join('')
    : '<p class="muted">Nenhum personagem ligado a esta campanha ainda.</p>';
}
window.viewCampSheet = async (campId, charId) => {
  try {
    const d = await api('/api/campaign-sheet?campaignId=' + campId + '&characterId=' + charId);
    if (window.SheetWindows) SheetWindows.openData(d.character);
  } catch (e) { alert(e.message); }
};

// ---------- Aba ADM: todos os usuários e suas fichas ----------
let adminTotals = null; // {users, online, characters, campaigns}
let adminClockOffset = 0; // serverTime - relógio local (pro "visto há X")
function renderAdminTotals() {
  if (!$('adminTotals') || !adminTotals) return;
  const txt = adminTotals.users + ' usuário(s) · ' + (adminTotals.online || 0) +
    ' online agora · ' + adminTotals.characters + ' ficha(s) · ' +
    adminTotals.campaigns + ' campanha(s)';
  if ($('adminTotals').textContent !== txt) $('adminTotals').textContent = txt;
}
window.loadAdminUsers = async () => {
  if (!me || !me.isAdmin) return;
  const scrollY = window.scrollY;
  const d = await api('/api/admin/users');
  adminUsers = d.users || [];
  adminServerTime = d.serverTime || Date.now();
  adminClockOffset = adminServerTime - Date.now();
  adminTotals = d.totals;
  renderAdminTotals();
  renderAdminUsers();
  const c = await api('/api/admin/campaigns');
  adminCampaigns = c.campaigns || [];
  renderAdminCampaigns();
  window.scrollTo(0, scrollY); // atualizar não joga a tela pro topo
};
// Presença ao vivo na aba ADM: o servidor empurra (SSE) quem entrou/
// saiu e aqui só a luzinha de cada usuário muda NO LUGAR — a lista não
// é redesenhada, a busca digitada e a rolagem ficam como estão, e nada
// é notificado: é só abrir a aba e olhar. Se o SSE não firmar, cai pra
// um retrato leve a cada 5s, também só mexendo nas luzinhas.
let adminPresenceSource = null, adminPresencePoll = null, adminPresenceErrors = 0;
function applyAdminPresence(snap) {
  if (!snap || !Array.isArray(snap.users)) return;
  adminServerTime = snap.serverTime || Date.now();
  adminClockOffset = adminServerTime - Date.now();
  let unknown = false;
  for (const p of snap.users) {
    const u = adminUsers.find(x => x.id === p.id);
    if (!u) { unknown = true; continue; }
    u.online = p.online; u.lastSeenAt = p.lastSeenAt;
    const el = document.querySelector('[data-presence="' + p.id + '"]');
    if (el) {
      const html = presenceHtml(u);
      if (el.innerHTML !== html) el.innerHTML = html;
    }
  }
  if (adminTotals) { adminTotals.online = snap.online; renderAdminTotals(); }
  // Conta nova criada com a aba aberta: recarrega a lista uma vez, mas
  // só quando ele não estiver digitando na busca (não rouba o foco).
  if (unknown && $('tab-admin') && !$('tab-admin').classList.contains('hidden')) {
    const typing = document.activeElement &&
      (document.activeElement.id === 'adminSearch' || document.activeElement.id === 'adminCampSearch');
    if (!typing) loadAdminUsers().catch(() => {});
  }
}
function startAdminPresence() {
  if (adminPresenceSource || adminPresencePoll) return;
  const startPoll = () => {
    if (adminPresencePoll) return;
    const tick = () => {
      if (document.hidden) return;
      api('/api/admin/presence').then(applyAdminPresence).catch(() => {});
    };
    tick();
    adminPresencePoll = setInterval(tick, 5000);
  };
  if (typeof EventSource === 'undefined') { startPoll(); return; }
  try {
    adminPresenceSource = new EventSource('/api/admin/presence/stream');
  } catch (e) { startPoll(); return; }
  adminPresenceSource.addEventListener('presence', ev => {
    adminPresenceErrors = 0;
    try { applyAdminPresence(JSON.parse(ev.data)); } catch (e) { /* retrato ruim: ignora */ }
  });
  adminPresenceSource.onerror = () => {
    // EventSource reconecta sozinho; só desiste pro poll se insistir.
    if (++adminPresenceErrors >= 3) {
      adminPresenceSource.close(); adminPresenceSource = null; startPoll();
    }
  };
  // "visto há X" envelhece sozinho no aparelho, sem tráfego: a cada 30s
  // só o texto das luzinhas apagadas é refeito, no lugar.
  setInterval(() => {
    if (document.hidden || !$('tab-admin') || $('tab-admin').classList.contains('hidden')) return;
    adminServerTime = Date.now() + adminClockOffset;
    for (const u of adminUsers) {
      if (u.online) continue;
      const el = document.querySelector('[data-presence="' + u.id + '"]');
      if (el) { const html = presenceHtml(u); if (el.innerHTML !== html) el.innerHTML = html; }
    }
  }, 30000);
}
// Todas as campanhas do site, separadas aqui na aba ADM. Entrar numa
// campanha alheia não adiciona o ADM como membro nem deixa marca:
// a sala abre igual pra ele ler tudo (escudo, anotação em conjunto,
// world building, mapas). Anotação privada continua só do dono.
window.renderAdminCampaigns = () => {
  const box = $('adminCampaigns'); if (!box) return;
  const q = (($('adminCampSearch') || {}).value || '').trim().toLowerCase();
  const norm = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const nq = norm(q);
  const list = adminCampaigns.filter(c => !nq || norm(c.name).includes(nq) ||
    norm(c.ownerName).includes(nq) || (c.memberNames || []).some(n => norm(n).includes(nq)));
  box.innerHTML = list.length ? list.map(c => `
    <div class="card" style="margin:10px 0">
      <div class="row"><h3 style="flex:1;margin:0">📁 ${esc(c.name)}${c.mine ? ' <span class="feat-badge on">sua</span>' : ''}</h3>
      <button class="small" onclick="adminOpenCampaign(${c.id})">Entrar na campanha →</button></div>
      <p class="muted">Mestre: ${nickHtml(c.ownerName, c.ownerNickStyle)} · ${c.memberCount} jogador(es)${c.memberNames.length ? ' (' + c.memberNames.map((n, i) => nickHtml(n, (c.memberNickStyles || [])[i])).join(', ') + ')' : ''}
        · ${c.characterCount} ficha(s) ligada(s)
        · 🌍 ${c.worldPublished} tópico(s) publicado(s)${c.worldHidden ? ' + ' + c.worldHidden + ' oculto(s)' : ''}
        ${c.gmPasswordSet ? ' · 🛡️ escudo com senha' : ''}${c.presented ? ' · 📣 imagem apresentada no ar' : ''}
        ${c.description ? '<br>' + esc(c.description) : ''}</p>
    </div>`).join('')
    : '<p class="muted">Nenhuma campanha encontrada.</p>';
};
window.adminOpenCampaign = async id => {
  try {
    const d = await api('/api/admin/campaign?id=' + id);
    const i = campaigns.findIndex(c => c.id === id);
    if (i >= 0) campaigns[i] = d.campaign; else campaigns.push(d.campaign);
    const tabBtn = document.querySelector('.tabs button[data-tab="campaigns"]');
    if (tabBtn) tabBtn.click();
    enterCampaign(id);
  } catch (e) { alert(e.message); }
};
// Sinal de presença (só ADM): verde = logado e mexendo agora; cinza =
// offline, com há quanto tempo foi visto pela última vez.
window.presenceHtml = u => {
  if (u.online) return '<span class="presence"><span class="presence-dot on" aria-hidden="true"></span>online agora</span>';
  if (!u.lastSeenAt) return '<span class="presence"><span class="presence-dot" aria-hidden="true"></span>offline · ainda não acessou</span>';
  const ago = Math.max(0, (adminServerTime || Date.now()) - u.lastSeenAt);
  const min = Math.floor(ago / 60000), h = Math.floor(min / 60), d = Math.floor(h / 24);
  const txt = ago < 60000 ? 'há menos de 1 min'
    : min < 60 ? 'há ' + min + ' min'
    : h < 24 ? 'há ' + h + 'h' + (min % 60 ? ' ' + (min % 60) + 'min' : '')
    : d === 1 ? 'há 1 dia' : 'há ' + d + ' dias';
  return '<span class="presence"><span class="presence-dot" aria-hidden="true"></span>offline · visto ' + txt + '</span>';
};
// Cada conta é uma pasta fechada (nome, luzinha, contagens); clicar
// abre e mostra personagens e campanhas dela. O estado aberto/fechado
// fica guardado aqui (e na sessão), então presença ao vivo, busca e
// recarregar a lista não fecham pasta aberta nem redesenham tudo:
// abrir/fechar mexe só naquela pasta, no lugar.
let adminOpenFolders = new Set();
try { adminOpenFolders = new Set(JSON.parse(sessionStorage.getItem('adminOpenFolders') || '[]')); } catch (e) { /* sessão sem storage: só memória */ }
let adminClosedFolders = new Set(); // fechadas à mão durante uma busca que abriu sozinha
let adminFolderQuery = '';
function saveAdminFolders() {
  try { sessionStorage.setItem('adminOpenFolders', JSON.stringify([...adminOpenFolders])); } catch (e) { /* ok */ }
}
function paintAdminFolder(el, open) {
  el.classList.toggle('open', open);
  const head = el.querySelector('.admin-folder-head');
  if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  const icon = el.querySelector('.admin-folder-icon');
  if (icon) icon.textContent = open ? '📂' : '📁';
  const body = el.querySelector('.admin-folder-body');
  if (body) body.classList.toggle('hidden', !open);
}
window.adminToggleFolder = id => {
  const el = document.querySelector('[data-admin-folder="' + id + '"]');
  const open = el ? !el.classList.contains('open') : !adminOpenFolders.has(id);
  if (open) { adminOpenFolders.add(id); adminClosedFolders.delete(id); }
  else { adminOpenFolders.delete(id); adminClosedFolders.add(id); }
  saveAdminFolders();
  if (el) paintAdminFolder(el, open);
};
window.adminSetAllFolders = open => {
  for (const u of adminUsers) {
    if (open) { adminOpenFolders.add(u.id); adminClosedFolders.delete(u.id); }
    else { adminOpenFolders.delete(u.id); adminClosedFolders.add(u.id); }
  }
  saveAdminFolders();
  document.querySelectorAll('[data-admin-folder]').forEach(el => paintAdminFolder(el, open));
};
window.renderAdminUsers = () => {
  const box = $('adminUsers'); if (!box) return;
  const q = (($('adminSearch') || {}).value || '').trim().toLowerCase();
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nq = norm(q);
  if (nq !== adminFolderQuery) { adminFolderQuery = nq; adminClosedFolders.clear(); }
  const campBtns = (label, camps) => camps.length
    ? '<p class="muted admin-folder-camps">' + label + ' ' + camps.map(c =>
      `<button class="small ghost" onclick="adminOpenCampaign(${c.id})">${esc(c.name)} →</button>`).join(' ') + '</p>'
    : '';
  const list = adminUsers.filter(u => !nq || norm(u.username).includes(nq) ||
    norm(u.profile && u.profile.nick).includes(nq) ||
    norm(u.profile && u.profile.displayName).includes(nq) ||
    u.characters.some(ch => norm(ch.name).includes(nq) || norm(ch.className).includes(nq)))
    .slice().sort((a, b) => (b.online - a.online) || (b.isAdmin - a.isAdmin) ||
      a.username.localeCompare(b.username, 'pt-BR'));
  box.innerHTML = list.length ? list.map(u => {
    const campCount = u.campaignsOwned.length + u.campaignsJoined.length;
    // Busca que achou pelo personagem/classe abre a pasta sozinha pra
    // ele ver a ficha; busca pelo nome da conta mantém fechada.
    const autoOpen = !!nq && !norm(u.username).includes(nq);
    const open = (adminOpenFolders.has(u.id) || autoOpen) && !adminClosedFolders.has(u.id);
    return `
    <div class="admin-folder${open ? ' open' : ''}" data-admin-folder="${u.id}">
      <button type="button" class="admin-folder-head" aria-expanded="${open}"
        onclick="adminToggleFolder(${u.id})" title="Abrir/fechar a pasta desta conta">
        <span class="admin-folder-icon" aria-hidden="true">${open ? '📂' : '📁'}</span>
        ${u.profile && window.avatarFrameHtml ? window.avatarFrameHtml(u.profile, 'soc-avatar-mini') : ''}
        <span class="admin-folder-name">${nickHtml((u.profile && (u.profile.nick || u.profile.displayName)) || u.username, u.profile && u.profile.nickStyle)}${u.profile && u.profile.nick && u.profile.nick !== u.username ? ' <span class="muted" style="font-size:13px">@' + esc(u.username) + '</span>' : ''}${u.isAdmin ? ' <span class="feat-badge on">👑 ADM</span>' : ''}${u.rollControlActive ? ' <span class="feat-badge on">próximo d20 definido</span>' : ''}</span>
        <span data-presence="${u.id}">${presenceHtml(u)}</span>
        <span class="admin-folder-counts">${u.characters.length} ficha(s) · ${campCount} campanha(s)</span>
        <span class="admin-folder-arrow" aria-hidden="true">▸</span>
      </button>
      <div class="admin-folder-body${open ? '' : ' hidden'}">
        ${campBtns('Mestre de:', u.campaignsOwned)}${campBtns('Jogando em:', u.campaignsJoined)}
        ${u.characters.length ? u.characters.map(ch => `
        <div class="skill"><span>${portraitImg(ch, 'portrait-img portrait-chip')} <b>${esc(ch.name)}</b>
          <span class="muted">${esc(ch.className)}${ch.subclass ? ' · ' + esc(ch.subclass) : ''} nível ${ch.level} · ${esc(ch.species)} · PV ${ch.hpCurrent}/${ch.hpMax} · CA ${ch.armorClass}</span></span>
          <button class="small" onclick="adminOpenChar(${ch.id})">👁 Acompanhar ficha</button></div>`).join('')
        : '<p class="muted">Nenhuma ficha ainda.</p>'}
      </div>
    </div>`;
  }).join('')
    : '<p class="muted">Nenhum usuário encontrado.</p>';
};
window.adminOpenChar = async id => {
  // Ficha própria abre normal (editável, com seus controles); a dos
  // outros abre em acompanhamento, só leitura.
  if (characters.some(c => c.id === id)) { openSheet(id); return; }
  try {
    const d = await api('/api/admin/character?id=' + id);
    if (window.SheetWindows) SheetWindows.openData(d.character);
  } catch (e) { alert(e.message); }
};

// ---------- Biblioteca (abas: Raças, Classes c/ subclasses, Itens, Talentos...) ----------
// Dados grandes (magias/monstros/itens/extras) ficam em arquivos libdata-*.js
// carregados sob demanda na primeira abertura da Biblioteca, pra não pesar
// no celular. Busca usa índice normalizado pré-calculado por entrada.
let libTab = ''; // '' = Tudo
let libFilter = ''; // filtro secundário (nível da magia, ND, raridade...)
let libFilter2 = ''; // segundo filtro (escola da magia, tipo do monstro)
let libLimit = 120; // quantas linhas mostrar (botão "mostrar mais")
const LIB_TAB_LABEL = { '': 'Tudo', 'Espécie': 'Raças', 'Classe': 'Classes', 'Item': 'Itens', 'Talento': 'Talentos', 'Antecedente': 'Antecedentes', 'Magia': 'Magias', 'Monstro': 'Monstros', 'Regra': 'Regras' };
const libNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function libIndex(e) { if (!e._ix) { e._ix = libNorm(e.pt) + '|' + libNorm(e.en) + '|' + libNorm(e.parent) + '|' + libNorm(e.tag)
  + (e.cat === 'Magia' && typeof spellDetailFor === 'function' ? '|' + libNorm(spellDetailFor(e.en)) : '');
  if (e.cat === 'Classe' && typeof CLASS_DETAILS !== 'undefined' && CLASS_DETAILS[e.pt]) {
    const d = CLASS_DETAILS[e.pt];
    e._ix += '|' + libNorm(d.role + ' ' + d.overview + ' ' + (d.notes || []).join(' '))
      + '|' + libNorm(PROGRESSION.featuresUpTo(e.pt, 20).map(f => f.name + ' ' + f.desc).join(' '));
  }
  if (e.cat === 'Subclasse' && typeof SUBCLASS_DETAILS !== 'undefined') {
    const d = SUBCLASS_DETAILS[e.parent + '|' + e.pt];
    if (d) e._ix += '|' + libNorm(d.overview + ' ' + d.spells + ' '
      + Object.values(d.features).flat().map(([n, x]) => n + ' ' + x).join(' '));
  } } return e; }
LIB.forEach(libIndex);
let libDataPromise = null;
function loadLibData() {
  if (libDataPromise) return libDataPromise;
  const files = ['libdata-spells.js', 'libdata-monsters.js', 'libdata-items.js', 'libdata-extra.js', 'class-details.js'];
  libDataPromise = Promise.all(files.map(f => new Promise(res => {
    const s = document.createElement('script'); s.src = f; s.onload = res; s.onerror = res; document.head.appendChild(s);
  }))).then(() => {
    const byKey = new Map(LIB.map(e => [e.cat + '|' + libNorm(e.en), e]));
    (window.LIBDATA || []).forEach(([cat, pt, en, summary, tag, path]) => {
      const key = cat + '|' + libNorm(en);
      const old = byKey.get(key);
      if (old) { // enriquece a entrada curada com tag/nível/escola e resumo dos dados
        if (!old.tag && tag) { old.tag = tag; old._ix = null; libIndex(old); }
        if (cat === 'Magia' && summary && summary.length > (old.summary || '').length) old.summary = summary;
        return;
      }
      const e = libIndex({ cat, pt, en, summary: summary || '', tag: tag || '',
        url: 'https://5e.tools/' + (path || 'search.html') });
      byKey.set(key, e); LIB.push(e);
    });
    window.LIBDATA = [];
    LIB.forEach(e => { if (e.cat === 'Classe' || e.cat === 'Subclasse') { e._ix = null; libIndex(e); } });
  });
  return libDataPromise;
}
function libRow(e, showCat) {
  const canAdd = current && !current.readonly && ['Magia', 'Item', 'Talento', 'Espécie', 'Classe', 'Subclasse', 'Antecedente'].includes(e.cat);
  const lvl = e.cat === 'Magia' && e.tag ? (e.tag.startsWith('Truque') ? 0 : parseInt(e.tag, 10) || 1) : null;
  const det = e.cat === 'Magia' && typeof spellDetailFor === 'function' ? spellDetailFor(e.en) || spellDetailFor(e.pt) : '';
  return `<div class="skill"><span><b>${esc(e.cat === 'Magia' ? (libNorm(e.pt) === libNorm(e.en) ? e.pt : e.pt + ' · ' + e.en) : e.pt)}</b>${e.cat === 'Magia' ? '' : ` <span class="muted">(${esc(e.en)})</span>`}${showCat ? ` <span class="libcat">${esc(e.cat === 'Espécie' ? 'Raça' : e.cat)}</span>` : ''}${e.tag ? ` <span class="libcat">${esc(e.tag)}</span>` : ''}<br><span class="muted">${esc(e.summary)}</span>${det ? `<br><span class="muted">${esc(det)}</span>` : ''}</span>
    <span class="row">${e.cat === 'Classe' ? `<button class="small" onclick="openClassDetail('${esc(e.pt)}')">📖 Abrir classe</button>`
      : e.cat === 'Subclasse' ? `<button class="small" onclick="openClassDetail('${esc(e.parent)}','${esc(e.pt)}')">📖 Abrir</button>` : ''}
    <a href="${e.url}" target="_blank" rel="noopener">5etools</a>
    ${canAdd ? `<button class="small ghost" onclick="addFromLib('${esc(e.pt).replace(/'/g, "\\'")}','${e.cat}'${e.parent ? `,'${esc(e.parent)}'` : ''}${lvl !== null ? `,${lvl}` : ''})">+ ficha</button>` : ''}</span></div>`;
}
function renderLibFilter() {
  if (libDetail) {
    libFilter = ''; libFilter2 = '';
    [$('libFilter'), $('libFilter2')].forEach(sel => {
      if (sel) sel.classList.add('hidden');
    });
    return;
  }
  const fill = (sel, idx, label, cur) => {
    if (!sel) return '';
    const vals = [...new Set(LIB.filter(e => libTab && e.cat === libTab && e.tag)
      .map(e => (e.tag.split('·')[idx] || '').trim()))].filter(Boolean)
      .sort((a, b) => { // truque < 1º < 2º...; ND 0 < 1/8 < 1/4 < 1/2 < 1...
        const num = v => v === 'Truque' ? 0 : v.startsWith('ND ')
          ? (v.includes('/') ? parseFloat(v.slice(3).split('/')[0]) / parseFloat(v.slice(3).split('/')[1]) : parseFloat(v.slice(3)))
          : parseFloat(v);
        const na = num(a), nb = num(b);
        return (!isNaN(na) && !isNaN(nb) && na !== nb) ? na - nb : a.localeCompare(b, 'pt-BR');
      });
    const show = libTab && vals.length > 1 && vals.length <= 40;
    sel.classList.toggle('hidden', !show);
    if (!show) return '';
    if (!vals.includes(cur)) cur = '';
    sel.innerHTML = `<option value="">${esc(label)}: todos</option>`
      + vals.map(v => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
    return cur;
  };
  // Magias: filtro 1 = nível (truque, 1º–9º), filtro 2 = escola.
  // Monstros: filtro 1 = ND, filtro 2 = tipo. Demais abas: só filtro 1.
  libFilter = fill($('libFilter'), 0,
    libTab === 'Magia' ? 'Nível' : libTab === 'Monstro' ? 'ND' : LIB_TAB_LABEL[libTab], libFilter);
  libFilter2 = (libTab === 'Magia' || libTab === 'Monstro')
    ? fill($('libFilter2'), 1, libTab === 'Magia' ? 'Escola' : 'Tipo', libFilter2)
    : fill($('libFilter2'), 99, '', '');
}

// Monstros separados por nível de poder: faixas de ND com cabeçalho,
// ordenados pelo ND exato e depois pelo nome. O filtro continua por ND
// exato e por tipo.
function monsterCr(e) {
  const raw = ((e.tag || '').split('·')[0] || '').trim().replace(/^ND\s*/i, '');
  if (!raw) return 999;
  if (raw.includes('/')) {
    const [a, b] = raw.split('/').map(Number);
    return b ? a / b : 999;
  }
  const n = parseFloat(raw.replace(',', '.'));
  return isNaN(n) ? 999 : n;
}
function monsterPowerBand(e) {
  const cr = monsterCr(e);
  if (cr < 1) return 'ND 0 a 1/2 · ameaça leve';
  if (cr <= 4) return 'ND 1 a 4 · ameaça comum';
  if (cr <= 10) return 'ND 5 a 10 · ameaça séria';
  if (cr <= 16) return 'ND 11 a 16 · ameaça maior';
  if (cr <= 20) return 'ND 17 a 20 · ameaça lendária';
  return 'ND 21+ · ameaça mítica';
}

// ---------- Página completa da classe (Biblioteca → Classes) ----------
let libDetail = null; // {cls, sub} quando uma classe está aberta para leitura
window.openClassDetail = async (cls, sub) => { await loadClassDetails();
  libDetail = { cls, sub: sub || '' }; renderLibrary('');
  const el = $('libResults'); if (el) el.scrollIntoView({ block: 'start' }); };
window.closeClassDetail = () => { libDetail = null; renderLibrary($('libSearch').value.trim()); };
function classDetailHtml(clsPt, focusSub) {
  const entry = LIB.find(e => e.cat === 'Classe' && e.pt === clsPt);
  const d = (typeof CLASS_DETAILS !== 'undefined' && CLASS_DETAILS[clsPt]) || {};
  const c = RULES.CLASSES[clsPt] || {};
  const fake = { abilities: { str:16, dex:16, con:16, int:16, wis:16, cha:16 } };
  const subs = LIB.filter(e => e.cat === 'Subclasse' && e.parent === clsPt);
  const subLevels = [...new Set(subs.flatMap(su => {
    const sd = (typeof SUBCLASS_DETAILS !== 'undefined' && SUBCLASS_DETAILS[clsPt + '|' + su.pt]) || null;
    return sd ? Object.keys(sd.features).map(Number) : [];
  }))].sort((a, b) => a - b);
  const fact = (k, v) => v ? `<div class="stat" style="cursor:default;text-align:left"><span>${esc(k)}</span><b style="font-size:17px;font-family:inherit">${esc(v)}</b></div>` : '';
  const skillsTxt = c.skillList ? 'Escolha ' + c.skills + ': ' + c.skillList.join(', ') : 'Escolha ' + c.skills + ' perícias quaisquer';
  const equipTxt = (c.equip || []).map((opt, i) => 'Opção ' + 'AB'[i] + ': ' + opt.join(', ')).join(' · ');
  let html = `<p><button class="small ghost" onclick="closeClassDetail()">← Voltar à biblioteca</button></p>
    <h2 style="margin:4px 0">${esc(clsPt)} <span class="muted">· ${esc(entry ? entry.en : '')}</span></h2>
    <p><b>${esc(d.role || '')}</b></p><p>${esc(d.overview || '')}</p>
    <div class="grid g2">
      ${fact('Dado de vida', 'd' + c.die + ' (PV no 1º nível: ' + c.die + ' + Constituição; depois média ' + (Math.floor(c.die / 2) + 1) + ' ou rolagem, + Constituição)')}
      ${fact('Atributo principal', d.primary)}
      ${fact('Resistências', (c.saves || []).map(k => RULES.AB_PT[k]).join(' e '))}
      ${fact('Armaduras', c.armor)}${fact('Armas', c.weapons)}${fact('Ferramentas', d.tools)}
      ${fact('Perícias', skillsTxt)}${fact('Equipamento inicial', equipTxt)}
      ${fact('Multiclasse', d.multiclass)}
    </div>`;
  if (d.spellcasting) html += `<h3>Conjuração</h3><p>${esc(d.spellcasting)}</p>`;
  if (d.notes && d.notes.length) html += '<h3>Escala e regras da classe</h3><ul>'
    + d.notes.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>';
  // Tabela de progressão 1–20
  const caster = !!c.cast;
  html += `<h3>Tabela de progressão (níveis 1–20)</h3><div class="classtable-wrap"><table class="classtable">
    <thead><tr><th>Nível</th><th>Prof.</th><th>Características</th><th>Recursos</th><th>Escala</th>${caster ? '<th>Truques</th><th>Preparadas</th><th>Espaços de magia</th>' : ''}</tr></thead><tbody>`;
  for (let level = 1; level <= 20; level++) {
    const feats = PROGRESSION.featuresForLevel(clsPt, level)
      .filter(([n]) => !n.startsWith('Característica de subclasse')).map(([n]) => n);
    if (subLevels.includes(level) && level !== 3) feats.push('Subclasse ↓');
    const resources = (c.resources ? c.resources(level, fake) : [])
      .map(r => r.name + ': ' + r.max + ' (' + (r.reset === 'short' ? 'descanso curto' : 'descanso longo') + ')').join(' · ') || '—';
    html += `<tr><td><b>${level}º</b></td><td>+${RULES.profForLevel(level)}</td>
      <td>${esc(feats.join(', ') || '—')}</td><td>${esc(resources)}</td>
      <td>${esc(classScalingText(clsPt, level))}</td>
      ${caster ? `<td>${c.cantrips ? c.cantrips(level) : 0}</td><td>${c.prepared ? c.prepared(level, fake) : '—'}</td><td>${esc(classSlotsText(clsPt, level))}</td>` : ''}</tr>`;
  }
  html += `</tbody></table></div>
    <p class="muted">Preparadas calculadas com atributo de conjuração 16 (+3) quando a fórmula depende dele; ajuste pelo seu modificador. “Subclasse ↓” indica nível com habilidade da subclasse, detalhada abaixo.</p>`;
  // Habilidades da classe nível a nível
  html += '<h3>Habilidades da classe, nível a nível</h3>';
  for (let level = 1; level <= 20; level++) {
    const feats = PROGRESSION.featuresForLevel(clsPt, level)
      .filter(([n]) => !n.startsWith('Característica de subclasse'));
    if (!feats.length) continue;
    html += `<h4>${level}º nível</h4>` + feats.map(([n, x]) =>
      `<p style="margin:4px 0"><b>${esc(n)}.</b> ${esc(x)}</p>`).join('');
  }
  // Catálogos de escolha da classe
  const catalog = (title, rows) => rows && rows.length
    ? `<h3>${esc(title)}</h3>` + rows.map(([n, x]) => `<p style="margin:4px 0"><b>${esc(n)}.</b> ${esc(x)}</p>`).join('') : '';
  if (['Guerreiro', 'Paladino', 'Patrulheiro'].includes(clsPt))
    html += catalog('Estilos de Luta (escolha da classe)', PROGRESSION.FIGHTING_STYLES);
  if (clsPt === 'Clérigo') html += catalog('Ordem Divina (1º nível)', [['Protetor', 'Proficiência com armaduras pesadas e armas marciais.'], ['Taumaturgo', 'Um truque de clérigo extra e soma Sabedoria em Arcanismo e Religião.']]);
  if (clsPt === 'Druida') html += catalog('Ordem Primal (1º nível)', [['Mago', 'Um truque de druida extra e soma Sabedoria em Arcanismo e Natureza.'], ['Guardião', 'Proficiência com armaduras médias e armas marciais.']]);
  if (clsPt === 'Bruxo') html += catalog('Invocações Místicas (catálogo completo)',
    PROGRESSION.INVOCATIONS.map(([n, x, min]) => [n, x + (min > 1 ? ' Requer ' + min + 'º nível de bruxo.' : '')]));
  if (clsPt === 'Feiticeiro') html += catalog('Metamagia (catálogo completo)', PROGRESSION.METAMAGIC);
  // Subclasses com todas as habilidades
  html += '<h3>Subclasses</h3>';
  html += subs.map(su => {
    const sd = (typeof SUBCLASS_DETAILS !== 'undefined' && SUBCLASS_DETAILS[clsPt + '|' + su.pt]) || { overview: su.summary, spells: '', features: {} };
    const lvls = Object.keys(sd.features).sort((a, b) => a - b);
    return `<details class="libsub" ${focusSub === su.pt ? 'open' : ''}>
      <summary><b>${esc(su.pt)}</b> <span class="muted">(${esc(su.en)})</span></summary>
      <div class="libsub-body"><p>${esc(sd.overview)}</p>
      ${sd.spells ? `<p><b>Magias sempre preparadas:</b> ${esc(sd.spells)}</p>` : ''}
      ${clsPt === 'Guerreiro' && su.pt === 'Mestre de Batalha' ? catalog('Manobras (catálogo completo)', PROGRESSION.MANEUVERS) : ''}
      ${lvls.map(l => `<h4>${l}º nível</h4>` + sd.features[l].map(([n, x]) =>
        `<p style="margin:4px 0"><b>${esc(n)}.</b> ${esc(x)}</p>`).join('')).join('')}
      <p class="row"><a href="${su.url}" target="_blank" rel="noopener">5etools</a>
      ${current && !current.readonly ? `<button class="small ghost" onclick="addFromLib('${esc(su.pt)}','Subclasse','${esc(clsPt)}')">+ ficha</button>` : ''}</p>
      </div></details>`;
  }).join('');
  html += `<p class="muted">Resumos próprios completos em português, com os números e efeitos. Texto de referência no
    <a href="${entry ? entry.url : '#'}" target="_blank" rel="noopener">5etools</a>.</p>
    <p><button class="small ghost" onclick="closeClassDetail()">← Voltar à biblioteca</button>
    ${current && !current.readonly ? `<button class="small" onclick="addFromLib('${esc(clsPt)}','Classe')">+ ficha (${esc(clsPt)})</button>` : ''}</p>`;
  return html;
}
function renderLibrary(q) {
  if (libDetail || libTab === 'Classe') { libFilter = ''; libFilter2 = ''; }
  renderLibFilter();
  const nq = libNorm(q);
  const match = e => (!nq || e._ix.includes(nq))
    && (!libFilter || (e.tag || '').split('·')[0].trim() === libFilter)
    && (!libFilter2 || ((e.tag || '').split('·')[1] || '').trim() === libFilter2);
  // contadores nas abas
  document.querySelectorAll('#libTabs button').forEach(b => {
    const t = b.dataset.libtab;
    const n = t === '' ? LIB.length : t === 'Classe' ? LIB.filter(e => e.cat === 'Classe' || e.cat === 'Subclasse').length : LIB.filter(e => e.cat === t).length;
    b.innerHTML = esc(LIB_TAB_LABEL[t] || t) + `<span class="count">${n}</span>`;
    b.classList.toggle('on', t === libTab);
  });
  $('libHint').textContent = libDetail
    ? 'Lendo a classe completa: habilidades nível a nível, tabela de progressão e subclasses.'
    : (libTab ? 'Buscando em ' + LIB_TAB_LABEL[libTab] + '. ' : 'Buscando em tudo. ')
    + 'Nomes traduzidos, o que faz e os números (dano, alcance, duração) aqui; nas Classes, abra para ler tudo nível a nível.';
  if (libDetail) { $('libResults').innerHTML = classDetailHtml(libDetail.cls, libDetail.sub); return; }
  if (libTab === 'Classe') {
    // 13 classes, subclasses agrupadas e expansíveis dentro de cada classe
    const groups = LIB.filter(e => e.cat === 'Classe').map(cls => {
      const subs = LIB.filter(e => e.cat === 'Subclasse' && e.parent === cls.pt);
      const clsHit = match(cls), subHits = subs.filter(match);
      if (q && !clsHit && !subHits.length) return '';
      const shown = q && !clsHit ? subHits : subs;
      return `<details class="libclass" ${q ? 'open' : ''}><summary>${esc(cls.pt)} <span class="muted" style="color:#ffe45e">(${esc(cls.en)})</span><span class="subcount">${subs.length} subclasses</span></summary>
        <div class="libclass-body">${libRow(cls, false)}${shown.map(s => libRow(s, false)).join('')}</div></details>`;
    }).join('');
    $('libResults').innerHTML = groups || '<p class="muted">Nada encontrado nesta aba.</p>';
    return;
  }
  let all = LIB.filter(e => (!libTab || e.cat === libTab) && match(e));
  if (libTab === 'Magia') {
    // Magias separadas por nível e, dentro do nível, por escola (não alfabético puro)
    const lvl = e => !e.tag ? 99 : e.tag.startsWith('Truque') ? 0 : parseInt(e.tag, 10) || 99;
    const school = e => ((e.tag || '').split('·')[1] || '').trim();
    all = all.slice().sort((a, b) => lvl(a) - lvl(b)
      || school(a).localeCompare(school(b), 'pt-BR') || a.pt.localeCompare(b.pt, 'pt-BR'));
    const hits = all.slice(0, libLimit);
    let lastLvl = null, lastSchool = null, html = '';
    hits.forEach(e => {
      const l = lvl(e), s = school(e);
      if (l !== lastLvl) { html += `<h3>${l === 0 ? 'Truques' : l === 99 ? 'Outras magias' : 'Magias de ' + l + 'º nível'}</h3>`; lastLvl = l; lastSchool = null; }
      if (s && s !== lastSchool) { html += `<p class="muted" style="margin:8px 0 2px"><b>${esc(s)}</b></p>`; lastSchool = s; }
      html += libRow(e, false);
    });
    $('libResults').innerHTML = hits.length ? html + libMore(all.length, hits.length)
      : '<p class="muted">Nada encontrado nesta aba. Tente a aba Tudo.</p>';
    return;
  }
  if (libTab === 'Monstro') {
    all = all.slice().sort((a, b) => monsterCr(a) - monsterCr(b) ||
      a.pt.localeCompare(b.pt, 'pt-BR'));
    const hits = all.slice(0, libLimit);
    const totals = {};
    all.forEach(e => { const band = monsterPowerBand(e); totals[band] = (totals[band] || 0) + 1; });
    let lastBand = null, html = '';
    hits.forEach(e => {
      const band = monsterPowerBand(e);
      if (band !== lastBand) {
        html += `<h3>${esc(band)} <span class="muted">(${totals[band]})</span></h3>`;
        lastBand = band;
      }
      html += libRow(e, false);
    });
    $('libResults').innerHTML = hits.length ? html + libMore(all.length, hits.length)
      : '<p class="muted">Nada encontrado nesta aba. Tente a aba Tudo.</p>';
    return;
  }
  const hits = all.slice(0, libLimit);
  $('libResults').innerHTML = hits.length
    ? hits.map(e => libRow(e, !libTab)).join('') + libMore(all.length, hits.length)
    : '<p class="muted">Nada encontrado nesta aba. Tente a aba Tudo.</p>';
}
function libMore(total, shown) {
  return total > shown
    ? `<p class="muted">Mostrando ${shown} de ${total}.</p><button class="small ghost" onclick="libShowMore()">Mostrar mais</button>` : '';
}
window.libShowMore = () => { libLimit += 200; renderLibrary($('libSearch').value.trim()); };
let addLibBusy = false;
window.addFromLib = async (name, cat, parent, level) => {
  if (!current) return;
  if (current.readonly) {
    alert('Esta ficha é só leitura — abra uma ficha sua pra aplicar.');
    return;
  }
  if (addLibBusy) return;
  addLibBusy = true;
  try {
    let applied = true;
    const uid = pfx => pfx + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8);
    if (cat === 'Magia') {
      current.spells = current.spells || [];
      if (current.spells.some(sp => normName(sp.name) === normName(name))) {
        alert(name + ' já está na ficha de ' + current.name + '.');
        return;
      }
      current.spells.push({ id: uid('s'), name,
        level: level != null ? level : (typeof parent === 'number' ? parent : 1),
        prepared: false });
    } else if (cat === 'Talento') {
      current.feats = current.feats || [];
      if (current.feats.some(f => normName(f) === normName(name))) applied = false;
      else current.feats.push(name);
    } else if (cat === 'Espécie') {
      current.species = name; current.lineage = '';
      current.speciesHomebrew = undefined;
      const sp = RULES.SPECIES[name];
      if (sp) current.speed = sp.speed;
      current.choices = current.choices || {};
      Object.keys(current.choices).filter(k => k.startsWith('species'))
        .forEach(k => delete current.choices[k]);
    } else if (cat === 'Classe' || cat === 'Subclasse') {
      if (cat === 'Classe') {
        current.className = name; current.subclass = '';
        current.choices = current.choices || {};
        ['style','order','invocations','metamagic','maneuvers','mastery',
          'primalKnowledge','blessedStrikes','elementalFury','wildShapeForms',
          'infusionPlans','deftExplorerLanguages','thievesCantLanguage']
          .forEach(k => delete current.choices[k]);
      } else {
        if (parent) current.className = parent;
        current.subclass = name;
      }
      const multiclass = Array.isArray(current.classes) && current.classes.length > 1;
      if (!multiclass) {
        if (Array.isArray(current.classes) && current.classes.length === 1) {
          current.classes[0].name = current.className;
          current.classes[0].subclass = current.subclass;
          if (cat === 'Classe') {
            delete current.classes[0].caster;
            delete current.classes[0].hitDie;
            delete current.classes[0].ability;
          }
        }
        const cls = RULES.CLASSES[current.className];
        if (cls && cat === 'Classe') {
          current.saveProficiencies = Object.fromEntries(
            cls.saves.map(k => [k, true]));
          const resilient = current.featState && current.featState.resilientAbility;
          if (resilient) current.saveProficiencies[resilient] = true;
        }
        current.spellSlots = RULES.slotsFor(current, current.spellSlots);
        const der = RULES.derive(current);
        if (!current.spellStatsManual) {
          current.spellAttackBonus = der.spellAtk;
          current.spellSaveDc = der.spellDc;
        }
        if (current.hpMode === 'auto') {
          current.hpMax = der.hpMaxAuto;
          current.hpCurrent = Math.min(current.hpCurrent, current.hpMax);
        }
        current.initiative = RULES.derive(current).initiative;
      }
    } else if (cat === 'Antecedente') current.background = name;
    else {
      current.inventory = current.inventory || [];
      const existing = current.inventory.find(it =>
        normName(it.name) === normName(name));
      if (existing) existing.qty = (existing.qty || 1) + 1;
      else current.inventory.push({ id: uid('i'), name, qty: 1 });
    }
    if (!await saveOrAlert()) return;
    await refresh(); renderSheet();
    // Raça/classe/subclasse com opções: pop-up de escolhas na hora.
    if (['Espécie','Classe','Subclasse'].includes(cat) && window.openSheetChoices &&
        openSheetChoices()) return;
    alert(applied
      ? name + ' aplicado à ficha de ' + current.name + '.'
      : name + ' já estava na ficha de ' + current.name + '.');
  } finally {
    // Trava breve: o segundo clique do clique duplo não duplica.
    setTimeout(() => { addLibBusy = false; }, 600);
  }
};
let libSearchTimer = null;
$('libSearch').oninput = e => { clearTimeout(libSearchTimer); const v = e.target.value.trim(); libLimit = 120; libDetail = null;
  libSearchTimer = setTimeout(() => renderLibrary(v), 120); };
if ($('libFilter')) $('libFilter').onchange = e => { libFilter = e.target.value; libLimit = 120; renderLibrary($('libSearch').value.trim()); };
if ($('libFilter2')) $('libFilter2').onchange = e => { libFilter2 = e.target.value; libLimit = 120; renderLibrary($('libSearch').value.trim()); };
document.querySelectorAll('#libTabs button').forEach(b => b.onclick = () => { libTab = b.dataset.libtab; libFilter = ''; libFilter2 = ''; libLimit = 120; libDetail = null; renderLibrary($('libSearch').value.trim()); });
// Primeira abertura da Biblioteca carrega os dados grandes sob demanda.
document.querySelectorAll('.tabs button').forEach(b => {
  if (b.dataset.tab !== 'library') return;
  const prev = b.onclick;
  b.onclick = ev => { if (prev) prev(ev);
    $('libHint').textContent = 'Carregando a biblioteca completa...';
    loadLibData().then(() => renderLibrary($('libSearch').value.trim())); };
});

boot();


// Bandeja: rolador livre sempre visível
function trayFreeRoll() {
  const expr = $('trayExpr').value.trim();
  if (!expr) { $('trayExpr').focus(); return; }
  postRoll({ label: 'Rolador livre', expr, freeRoller: true }, null).catch(e => alert(e.message));
}
$('trayRoll').onclick = trayFreeRoll;
$('trayExpr').addEventListener('keydown', e => { if (e.key === 'Enter') trayFreeRoll(); });

// Engrenagem ⚙️ (ações secundárias recolhidas): fecha ao clicar fora,
// ao escolher uma ação e com Esc — menu pequeno, sem prender a tela.
// Ao abrir, o menu é preso dentro da tela (celular e PC): alinhado à
// engrenagem, mas nunca cortado nas bordas — se ela está encostada na
// esquerda (ex.: aba ADM), o menu abre pra dentro; sem espaço embaixo,
// abre pra cima, com altura máxima e rolagem própria.
function placeGearPop(d) {
  const pop = d.querySelector('.gear-pop');
  const btn = d.querySelector('summary');
  if (!pop || !btn || !d.open) return;
  const margin = 8;
  pop.style.maxHeight = '';
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const b = btn.getBoundingClientRect();
  const dRect = d.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const left = Math.max(margin, Math.min(b.right - w, vw - margin - w));
  pop.style.left = (left - dRect.left) + 'px';
  pop.style.right = 'auto';
  const below = vh - b.bottom - margin;
  const above = b.top - margin;
  if (h + 8 > below && above > below) {
    pop.style.top = 'auto';
    pop.style.bottom = 'calc(100% + 8px)';
    pop.style.maxHeight = Math.max(120, above - 8) + 'px';
  } else {
    pop.style.bottom = 'auto';
    pop.style.top = 'calc(100% + 8px)';
    pop.style.maxHeight = Math.max(120, below - 8) + 'px';
  }
}
function placeOpenGearPops() {
  document.querySelectorAll('details.gear-menu[open]').forEach(placeGearPop);
}
document.addEventListener('toggle', e => {
  const d = e.target;
  if (d.classList && d.classList.contains('gear-menu') && d.open)
    requestAnimationFrame(() => placeGearPop(d));
}, true);
window.addEventListener('resize', placeOpenGearPops);
window.addEventListener('orientationchange', placeOpenGearPops);
document.addEventListener('scroll', placeOpenGearPops, { capture: true, passive: true });
document.addEventListener('click', e => {
  document.querySelectorAll('details.gear-menu[open]').forEach(d => {
    if (!d.contains(e.target)) d.removeAttribute('open');
    else if (e.target.closest('.gear-pop button')) d.removeAttribute('open');
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape')
    document.querySelectorAll('details.gear-menu[open]')
      .forEach(d => d.removeAttribute('open'));
});
