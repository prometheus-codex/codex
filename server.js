// CODEX standalone — Node nativo, sem build step.
// Persistência: DATABASE_URL (Postgres, via pacote `pg`) ou arquivo JSON local (DATA_FILE).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const mapServer = require('./map-server');
const gmServer = require('./gm-server');
const worldServer = require('./world-server');
const leva2Server = require('./leva2-server');
const socialServer = require('./social-server');
const discordServer = require('./discord-server');
const { createLeva3 } = require('./leva3-server');
const { createTormenta } = require('./tormenta-server');
const { createTormentaGm } = require('./tormenta-gm-server');
const { createTormentaHomebrew } = require('./tormenta-homebrew-server');
const { createImageStore } = require('./map-images');
const mapAi = require('./map-ai');
const spellDetails = require('./public/spell-details');
const campaignPlus = require('./campaign-plus-adapter');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const DATABASE_URL = process.env.DATABASE_URL || '';

const STATE_DEFAULTS = () => ({ users: [], sessions: [], characters: [], campaigns: [], rolls: [], socialChats: [], homebrew: [], ordemSheets: [], tormentaSheets: [], tormentaHomebrew: [], castRequests: [], seq: 1 });
let state = STATE_DEFAULTS();
// Estado carregado (arquivo/Postgres) pode vir de versão antiga ou
// parcial: completa os campos que faltam e garante seq acima de todo
// id já usado, pra nunca reusar id de usuário/ficha/campanha/rolagem.
function normalizeLoadedState(raw) {
  const out = STATE_DEFAULTS();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of Object.keys(out)) {
    if (k === 'seq') continue;
    out[k] = Array.isArray(raw[k]) ? raw[k] : [];
  }
  // Campos extras de versões futuras/antigas são preservados.
  for (const [k, v] of Object.entries(raw)) if (!(k in out)) out[k] = v;
  let maxId = 0;
  const scan = list => { for (const x of (Array.isArray(list) ? list : [])) {
    const id = x && Number(x.id);
    if (Number.isFinite(id) && id > maxId) maxId = id;
  } };
  scan(out.users); scan(out.characters); scan(out.campaigns); scan(out.rolls);
  scan(out.homebrew); scan(out.ordemSheets); scan(out.tormentaSheets);
  scan(out.tormentaHomebrew); scan(out.socialChats);
  for (const camp of out.campaigns) if (camp && typeof camp === 'object') scan(camp.gmNpcSheets);
  const seq = Number(raw.seq);
  out.seq = Math.max(Number.isFinite(seq) ? Math.floor(seq) : 1, maxId + 1, 1);
  return out;
}
// Leva 3: tempo real SSE, chamada WebRTC (sinalização), ataque mirado,
// homebrew e Ordem Paranormal. Funções passadas são declarações
// (hoisted); o estado vai por getter porque initDb pode trocá-lo.
const leva3 = createLeva3({ state: () => state, send, saveSoon,
  mapServer, gmServer, rollExpr });
// Tormenta 20: fichas próprias separadas das de D&D; campanhas, mapa
// e chat compartilhados (rolagem/conjuração caem no feed da campanha).
const tormenta = createTormenta({ state: () => state, send, saveSoon,
  mapServer, rollExpr, keepImageRef,
  broadcast: (t, d) => leva3.broadcast(t, d) });
// Escudo + Oficina/comunidade do Tormenta 20: mesma senha/token do
// Escudo D&D (gmShieldLocked) e permissões de campanha existentes.
const tormentaGm = createTormentaGm({ state: () => state, send, saveSoon,
  mapServer, rollExpr, gmShieldLocked,
  derived: d => tormenta.derived(d),
  broadcast: (t, d) => leva3.broadcast(t, d) });
const tormentaHomebrew = createTormentaHomebrew({ state: () => state, send,
  saveSoon, mapServer, broadcast: (t, d) => leva3.broadcast(t, d) });
let pgPool = null;
// Imagens de mapa hospedadas fora do JSON do estado (tabela codex_images
// no Postgres ou pasta codex-images/ ao lado do data.json).
const imageStore = createImageStore(() => pgPool, DATA_FILE);
// Escudo do mestre protegido por senha (definida pelo mestre da campanha):
// depois de desbloquear, fica aberto enquanto o mestre estiver usando o
// site (qualquer atividade renova); só tranca após 1 HORA sem mexer em
// nada. A conta admin acessa livre, sem diferença visível na interface.
const gmUnlocks = new Map(); // token -> { userId, campaignId, expires }
const gmUnlockAttempts = new Map(); // userId:campaignId -> [timestamps]
const GM_UNLOCK_MS = 60 * 60 * 1000; // 1 hora de inatividade
// Presença (só a aba ADM vê): último sinal de cada usuário, gravado na
// conta (lastSeenAt). O cliente logado manda heartbeat leve a cada ~8s
// com a aba aberta/visível; online = sinal nos últimos 25s e sessão viva
// (logout derruba na hora; fechar a aba avisa e apaga em ~9s). A aba ADM
// recebe as mudanças na hora por SSE (só a luzinha, sem recarregar).
const PRESENCE_ONLINE_MS = Number(process.env.PRESENCE_ONLINE_MS) || 25 * 1000;
let presenceSavedAt = 0;
const presenceStreams = new Set(); // respostas SSE da aba ADM
let presenceSignature = '';
function presenceSnapshot() {
  const now = Date.now();
  const users = state.users.map(u => ({
    id: u.id,
    online: !!(u.lastSeenAt && now - u.lastSeenAt <= PRESENCE_ONLINE_MS &&
      state.sessions.some(x => x.userId === u.id)),
    lastSeenAt: u.lastSeenAt || null
  }));
  return { users, serverTime: now, online: users.filter(u => u.online).length };
}
// Empurra o retrato da presença pras abas ADM abertas, só quando quem
// está online muda (entrou/saiu) — tráfego quase zero no plano grátis.
function broadcastPresence() {
  const snap = presenceSnapshot();
  const sig = snap.users.filter(u => u.online).map(u => u.id).join(',');
  if (sig === presenceSignature) return;
  presenceSignature = sig;
  const payload = 'event: presence\ndata: ' + JSON.stringify(snap) + '\n\n';
  for (const res of presenceStreams) { try { res.write(payload); } catch (e) { presenceStreams.delete(res); } }
}
// Varredura leve: percebe quem parou de mandar sinal (fechou sem avisar,
// caiu a rede) e apaga a luzinha sem ninguém precisar recarregar.
setInterval(broadcastPresence, 2000).unref();
function touchPresence(user) {
  if (!user) return;
  const now = Date.now();
  user.lastSeenAt = now;
  // Grava o último acesso no máximo 1x/min (não salva o estado a cada
  // heartbeat); o valor em memória já vale pra aba ADM na hora.
  if (now - presenceSavedAt > 60 * 1000) { presenceSavedAt = now; saveSoon(); }
  broadcastPresence();
}
function touchActivity(user) {
  if (!user) return;
  touchPresence(user);
  // Atividade em qualquer parte do site renova o escudo desbloqueado.
  // Heartbeat de aba aberta sem interação NÃO passa por aqui: presença
  // acesa não segura o escudo (ele tranca após 1h sem mexer).
  const now = Date.now();
  for (const u of gmUnlocks.values()) {
    if (u.userId === user.id) u.expires = now + GM_UNLOCK_MS;
  }
}
// Polls automáticos (histórico, mapa, apresentação, revelado, encontro,
// anotações, imagens) NÃO contam como "mexer no site": aba aberta e
// parada não segura presença nem escudo. O heartbeat do cliente só é
// enviado com interação recente (clique/tecla/toque/rolagem).
function isAutoPoll(p, method) {
  if (method !== 'GET') return false;
  return p === '/api/rolls' || p === '/api/present' || p === '/api/leva2/live' ||
    p === '/api/campaign-map' || p === '/api/gm/revealed' || p === '/api/tormenta-gm/revealed' ||
    p === '/api/gm/encounter' || p === '/api/campaign-notes' ||
    p === '/api/admin/users' || p === '/api/admin/campaigns' ||
    p === '/api/admin/presence' || p === '/api/admin/presence/stream' ||
    p === '/api/social/chats' || p === '/api/social/chats/messages' ||
    p === '/api/realtime/stream' || p === '/api/call/peers' ||
    p === '/api/call/signals' ||
    p.startsWith('/api/map-image/') || p.startsWith('/api/image/');
}
function gmShieldLocked(camp, user, token) {
  if (!camp.gmPasswordHash || user.isAdmin) return false;
  const u = token ? gmUnlocks.get(String(token)) : null;
  if (!u || u.userId !== user.id || u.campaignId !== camp.id || u.expires < Date.now()) {
    if (u) gmUnlocks.delete(String(token));
    return true;
  }
  u.expires = Date.now() + GM_UNLOCK_MS;
  return false;
}
function gmNewUnlock(camp, user) {
  const token = crypto.randomBytes(24).toString('hex');
  gmUnlocks.set(token, { userId: user.id, campaignId: camp.id,
    expires: Date.now() + GM_UNLOCK_MS });
  return token;
}

async function initDb() {
  if (DATABASE_URL.startsWith('postgres')) {
    const { Pool } = require('pg');
    pgPool = new Pool({ connectionString: DATABASE_URL, ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false } });
    await pgPool.query('CREATE TABLE IF NOT EXISTS codex_state (id INT PRIMARY KEY, data JSONB NOT NULL)');
    const r = await pgPool.query('SELECT data FROM codex_state WHERE id=1');
    if (r.rows.length) state = normalizeLoadedState(r.rows[0].data);
    else await save();
    console.log('Banco: Postgres (DATABASE_URL)');
  } else {
    if (fs.existsSync(DATA_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('formato inválido');
        state = normalizeLoadedState(parsed);
      } catch (e) {
        // Nunca apaga o arquivo corrompido: renomeia pra backup (dá pra
        // recuperar na mão) e só então começa vazio — o próximo save
        // não destrói o que restou dos dados.
        const backup = DATA_FILE + '.corrompido-' + new Date().toISOString().replace(/[:.]/g, '-');
        try { fs.renameSync(DATA_FILE, backup); console.error('data.json inválido (' + e.message + '); original guardado em ' + backup + ', começando vazio'); }
        catch (e2) { console.error('data.json inválido e não consegui renomear pra backup:', e2.message); }
      }
    }
    console.log('Banco: arquivo JSON local em ' + DATA_FILE + ' (no Render free o disco é efêmero — use DATABASE_URL)');
  }
  // Admin nasce pelo cadastro normal: se ainda não existe nenhum admin e
  // alguém se cadastra com o login de ADMIN_USERNAME (padrão Prometheus),
  // essa conta já nasce admin, com a senha escolhida no cadastro.
  // ADMIN_PASSWORD NÃO cria mais a conta na inicialização — criar aqui
  // bloquearia o cadastro do dono (ex.: banco efêmero apagado no redeploy
  // e conta recriada com uma senha de ambiente que ninguém conhece).
  // Se a conta com esse nome já existir sem ser admin e ainda não houver
  // nenhum admin, ela é promovida sem trocar a senha dela.
  // Código de campanha é único: duplicado antigo (gerado sem checagem)
  // ganha código novo, e campanha sem código recebe um já único.
  {
    const seenCodes = new Set();
    let codesFixed = false;
    for (const camp of state.campaigns) {
      if (!camp.code || seenCodes.has(camp.code)) {
        delete camp.code;
        mapServer.ensureCode(camp, seenCodes);
        codesFixed = true;
      }
      seenCodes.add(camp.code);
    }
    // Sessão vencida (30 dias) não volta do banco.
    const beforeSessions = state.sessions.length;
    state.sessions = state.sessions.filter(x => x && x.at && Date.now() - x.at < SESSION_MS);
    if (codesFixed || state.sessions.length !== beforeSessions) await save();
  }
  socialServer.ensureState(state);
  leva3.ensureState(state);
  tormenta.ensureState(state);
  tormentaHomebrew.ensureState(state);
  state.users.forEach(u => socialServer.ensureProfile(u));
  await imageStore.init();
  // Migração: mapas antigos guardavam a imagem em base64 dentro do estado.
  // Move cada uma para o armazenamento de imagens e deixa só a referência.
  let migrated = 0;
  for (const camp of state.campaigns) {
    mapServer.ensureChannels(camp);
    migrated += await migrateLegacyImages(camp);
  }
  if (migrated) { await save(); console.log('Imagens de mapa migradas para o armazenamento: ' + migrated); }
  // Retratos antigos (base64 na ficha) migram para o mesmo armazenamento.
  let portraits = 0;
  for (const c of state.characters) if (await migratePortrait(c)) portraits++;
  if (portraits) { await save(); console.log('Retratos migrados para o armazenamento: ' + portraits); }
  const existing = state.users.find(u => u.username.toLowerCase() === adminUsername().toLowerCase());
  if (existing && !existing.isAdmin && !hasAdmin()) {
    existing.isAdmin = true;
    if (existing.rollControl === undefined) existing.rollControl = null;
    await save();
    console.log('Conta existente promovida a admin (senha mantida): ' + existing.username);
  }
  const aurelianAdvanced = advanceAurelianLevel3Once();
  const aurelianDevotion = changeAurelianSubclassDevotionOnce();
  const hpMarkArmedNow = armHpMarkOnce();
  if (aurelianAdvanced || aurelianDevotion || hpMarkArmedNow) await save();
}
// Saves serializados numa fila: dois saves concorrentes nunca gravam
// fora de ordem (o mais antigo não sobrescreve o mais novo no
// Postgres). Quem chama enquanto um save ainda está na fila entra no
// mesmo save — o retrato do estado é tirado na hora de gravar, então
// já inclui a mudança de quem chegou depois. Quem chama durante a
// gravação agenda o próximo.
let saveChain = Promise.resolve();
let saveScheduled = null;
async function writeState() {
  const snapshot = JSON.stringify(state);
  if (pgPool) {
    await pgPool.query('INSERT INTO codex_state(id,data) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET data=$1', [snapshot]);
  } else {
    // Escrita atômica: grava em temporário no mesmo diretório e renomeia
    // por cima — queda no meio nunca deixa o data.json truncado.
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = DATA_FILE + '.tmp-' + process.pid + '-' + crypto.randomBytes(6).toString('hex');
    try {
      const fd = fs.openSync(tmp, 'w');
      try { fs.writeSync(fd, snapshot); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, DATA_FILE);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch (e2) { /* temporário já sumiu */ }
      throw e;
    }
  }
}
function save() {
  if (saveScheduled) return saveScheduled;
  const run = saveChain.then(async () => {
    if (saveScheduled === run) saveScheduled = null;
    await writeState();
  });
  saveScheduled = run;
  saveChain = run.catch(() => {});
  return run;
}
// Salva na hora: com atraso, um reinício/deploy logo após uma escrita
// perdia os dados. Devolve a promessa pra rota de escrita poder
// aguardar a gravação antes de responder (erro só loga, como antes).
function saveSoon() { return save().catch(e => console.error(e)); }
// Rolagem/chat no feed com teto (mesmo limite de sempre: 8000).
function pushRoll(roll) {
  state.rolls.push(roll);
  if (state.rolls.length > 8000) state.rolls.splice(0, state.rolls.length - 8000);
  return roll;
}

// ---------- Imagens de mapa hospedadas ----------
function decodeDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(webp|jpeg|png);base64,([a-zA-Z0-9+/=]+)$/);
  if (!m) return null;
  return { mime: 'image/' + m[1], buffer: Buffer.from(m[2], 'base64') };
}
// Move imagens legadas (base64 no estado) de uma campanha para o
// armazenamento; sem perda — se falhar, mantém o base64 para tentar depois.
async function migrateLegacyImages(camp) {
  let moved = 0;
  for (const ch of mapServer.ensureChannels(camp)) {
    if (!ch.legacyImageDataUrl) continue;
    const decoded = decodeDataUrl(ch.legacyImageDataUrl);
    if (!decoded) continue;
    try {
      const meta = ch.legacyImageMeta || {};
      const parsed = mapAi.parseImageSize(decoded.buffer) || {};
      ch.image = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
        w: meta.w || parsed.w || 1400, h: meta.h || parsed.h || 1000,
        name: meta.name || '', ownerId: camp.ownerId, source: 'upload' });
      delete ch.legacyImageDataUrl;
      delete ch.legacyImageMeta;
      ch.imageVersion++;
      moved++;
    } catch (e) { console.error('Migração de imagem do mapa falhou:', e.message); }
  }
  return moved;
}
// Retrato em base64 (criação guiada antiga) -> imagem hospedada; a ficha
// guarda só portraitId. Se falhar, mantém o base64 (nada se perde).
async function migratePortrait(c) {
  if (!c || !c.portrait) return false;
  const decoded = decodeDataUrl(c.portrait);
  if (!decoded) return false;
  try {
    const parsed = mapAi.parseImageSize(decoded.buffer) || {};
    const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
      w: parsed.w || 256, h: parsed.h || 256, name: 'Retrato de ' + (c.name || 'personagem'),
      ownerId: c.ownerId, source: 'portrait' });
    c.portraitId = ref.id;
    c.portrait = '';
    return true;
  } catch (e) { console.error('Migração de retrato falhou:', e.message); return false; }
}
function imageReferenced(imageId) {
  return socialServer.avatarReferenced(state, imageId) ||
    state.characters.some(c => c.portraitId === imageId) ||
    state.campaigns.some(camp => {
      gmServer.ensureGm(camp);
      return Object.values(camp.gmMonsterImages).includes(imageId) ||
        (camp.gmNpcs || []).some(x => x.imageId === imageId) ||
        (camp.gmNpcSheets || []).some(x => x.portraitId === imageId) ||
        worldServer.ensureWorld(camp).worldTopics.some(t => t.imageId === imageId) ||
        leva2Server.ensure(camp).handouts.some(h => h.imageId === imageId) ||
        (camp.presented && camp.presented.imageId === imageId) ||
        mapServer.ensureChannels(camp).some(ch =>
          (ch.image && ch.image.id === imageId) ||
          (ch.tokens || []).some(t => t.imageId === imageId));
    });
}
// Apaga a imagem hospedada se nenhum canal a usa mais (troca/apagar canal).
async function cleanupImage(imageId) {
  if (!imageId || imageReferenced(imageId)) return;
  try { await imageStore.remove(imageId); } catch (e) { console.error(e); }
}
// Quem pode ver uma imagem hospedada: quem enviou/gerou, quem tem acesso
// a uma campanha cujo canal a usa, ou quem joga numa campanha em que o
// personagem do retrato está ligado.
function canSeeImage(meta, user) {
  if (!user) return false;
  // Foto de perfil é pública dentro do site (quem está logado vê).
  if (socialServer.avatarReferenced(state, meta.id)) return true;
  if (meta.ownerId === user.id || user.isAdmin) return true;
  if (state.campaigns.some(camp => mapServer.canAccess(camp, user) &&
    mapServer.ensureChannels(camp).some(ch => {
      const owner = mapServer.isOwner(camp, user);
      if (ch.hidden && !owner) return false;
      return (ch.image && ch.image.id === meta.id) ||
        (ch.tokens || []).some(t => t.imageId === meta.id && (owner || !t.hidden));
    }))) return true;
  // Imagem apresentada pelo mestre e imagem de tópico publicado do
  // World Building: quem está na campanha vê. Tópico oculto, só o mestre.
  if (state.campaigns.some(camp => mapServer.canAccess(camp, user) &&
      ((camp.presented && camp.presented.imageId === meta.id) ||
       worldServer.ensureWorld(camp).worldTopics.some(t => t.imageId === meta.id &&
         (!t.hidden || mapServer.isOwner(camp, user)))))) return true;
  // Handout privado: imagem só pro destinatário e pro mestre/admin.
  if (state.campaigns.some(camp => leva2Server.ensure(camp).handouts.some(h =>
      h.imageId === meta.id && (h.targetUserId === user.id || mapServer.isOwner(camp, user))))) return true;
  // Imagens salvas do mestre (monstro, NPC simplificado/completo):
  // mestre/admin vê; NPC simplificado revelado mostra a imagem ao grupo.
  if (state.campaigns.some(camp => {
    gmServer.ensureGm(camp);
    if (mapServer.isOwner(camp, user) &&
        (Object.values(camp.gmMonsterImages).includes(meta.id) ||
         camp.gmNpcs.some(x => x.imageId === meta.id) ||
         camp.gmNpcSheets.some(x => x.portraitId === meta.id))) return true;
    return mapServer.canAccess(camp, user) &&
      camp.gmNpcs.some(x => x.imageId === meta.id && x.revealed);
  })) return true;
  return state.characters.some(c => c.portraitId === meta.id &&
    (c.campaignIds || []).some(id => {
      const camp = state.campaigns.find(x => x.id === id);
      return camp && mapServer.canAccess(camp, user);
    }));
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function checkPassword(pw, stored) {
  // Hash malformado no banco = senha errada, nunca exceção/500.
  try {
    if (typeof stored !== 'string') return false;
    const idx = stored.indexOf(':');
    if (idx <= 0) return false;
    const salt = stored.slice(0, idx), hash = stored.slice(idx + 1);
    if (!/^[a-f0-9]+$/i.test(hash)) return false;
    const test = crypto.scryptSync(String(pw == null ? '' : pw), salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === test.length && crypto.timingSafeEqual(expected, test);
  } catch (e) { return false; }
}
function makeUser(username, password, isAdmin) {
  return { id: state.seq++, username, pass: hashPassword(password), isAdmin: !!isAdmin, rollControl: null, lastSeenAt: Date.now(), macros: [],
    profile: { displayName: '', nick: '', nickStyle: '', bio: '', avatarId: '', frame: '', discord: null } };
}
function isOnlineUser(u) {
  return !!(u && u.lastSeenAt && Date.now() - u.lastSeenAt <= PRESENCE_ONLINE_MS &&
    state.sessions.some(x => x.userId === u.id));
}
function adminUsername() { return (process.env.ADMIN_USERNAME || 'Prometheus').trim() || 'Prometheus'; }
function hasAdmin() { return state.users.some(u => u.isAdmin); }
const SESSION_MS = 30 * 24 * 60 * 60 * 1000; // sessão vale 30 dias no servidor
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  state.sessions = state.sessions.filter(x => x && x.at && now - x.at < SESSION_MS);
  state.sessions.push({ token, userId, at: now });
  return token;
}
function userFromReq(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/codex_session=([a-f0-9]+)/);
  if (!m) return null;
  const s = state.sessions.find(x => x.token === m[1]);
  if (!s) return null;
  if (!s.at || Date.now() - s.at >= SESSION_MS) {
    state.sessions = state.sessions.filter(x => x.token !== m[1]);
    saveSoon();
    return null;
  }
  return state.users.find(u => u.id === s.userId) || null;
}
// Cookie de sessão: Secure só quando a requisição chegou por HTTPS
// (atrás do proxy do Render, x-forwarded-proto) — em http local o
// navegador descartaria um cookie Secure e o login não grudaria.
function sessionCookie(req, token) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const secure = proto === 'https' ? '; Secure' : '';
  return token
    ? 'codex_session=' + token + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000' + secure
    : 'codex_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' + secure;
}
// Rate-limit generoso de login/cadastro/entrada por código: só barra
// força bruta (30 falhas em 10 min por IP+conta), uso normal nem vê.
const authAttempts = new Map(); // chave -> [timestamps]
const AUTH_WINDOW_MS = 10 * 60 * 1000;
function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || (req.socket && req.socket.remoteAddress) || '?';
}
function authRateLimited(key, limit) {
  const now = Date.now();
  const list = (authAttempts.get(key) || []).filter(t => now - t < AUTH_WINDOW_MS);
  if (list.length) authAttempts.set(key, list); else authAttempts.delete(key);
  return list.length >= limit;
}
function authRecordAttempt(key) {
  const now = Date.now();
  const list = (authAttempts.get(key) || []).filter(t => now - t < AUTH_WINDOW_MS);
  list.push(now);
  authAttempts.set(key, list);
  if (authAttempts.size > 5000) {
    for (const [k, v] of authAttempts) {
      if (!v.some(t => now - t < AUTH_WINDOW_MS)) authAttempts.delete(k);
    }
  }
}
function authClearAttempts(key) { authAttempts.delete(key); }
function send(res, code, obj, headers) {
  const body = JSON.stringify(obj);
  const h = Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, headers || {});
  // Resposta grande (admin, campanha, histórico) vai comprimida:
  // no celular isso é a diferença entre abrir e esperar.
  const accept = (res.req && res.req.headers['accept-encoding']) || '';
  if (body.length > 4096 && /\bgzip\b/.test(accept)) {
    const gz = zlib.gzipSync(body, { level: 6 });
    if (gz.length < body.length) {
      h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding';
      res.writeHead(code, h); return res.end(gz);
    }
  }
  res.writeHead(code, h);
  res.end(body);
}
// Cache dos estáticos comprimidos (arquivo -> {mtime,size,etag,gz}):
// comprimir uma vez por versão, não a cada visita.
const staticGzipCache = new Map();
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0, tooLarge = false; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 15 * 1024 * 1024) {
        // Descarta o resto sem guardar e responde 413 limpo no fim —
        // destruir o socket no meio virava erro de rede no cliente.
        tooLarge = true; chunks.length = 0;
        if (size > 64 * 1024 * 1024) req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooLarge) {
        const err = new Error('Corpo grande demais.');
        err.status = 413;
        return reject(err);
      }
      let parsed = {};
      try { parsed = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; }
      catch (e) { parsed = {}; }
      // Body JSON null/array/número/texto vira {} num lugar só: nenhuma
      // rota quebra com 500 por body estranho.
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) parsed = {};
      resolve(parsed);
    });
    req.on('error', reject);
  });
}
// ---------- Visões seguras (ADM acompanhando / mestre acompanhando) ----------
// Ficha como os outros a veem: whitelist via sanitizeChar + nome do dono.
// Nada de rollControl/isAdmin/ownerId/campaignIds: a ficha do ADM, na
// vista do mestre, é uma ficha comum, sem marca dos controles discretos.
function migrateMagicEquipment(c) {
  if (c && String(c.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === 'aurelian steelguard' &&
      (c.armorMagicBonus == null || c.shieldMagicBonus == null)) {
    Object.assign(c, sanitizeChar(c)); // grava +1/+1 e a CA nova no registro
  }
  return c;
}
function sheetView(c, viewer) {
  migrateMagicEquipment(c);
  applySpellStats(c); applyFeatEffects(c);
  (c.spells || []).forEach(sp => { if (sp.prepared === undefined) sp.prepared = true; });
  const owner = state.users.find(u => u.id === c.ownerId);
  const view = Object.assign(sanitizeChar(c), {
    id: c.id, ownerName: owner ? socialServer.shownName(owner) : '',
    ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
    mine: !!viewer && c.ownerId === viewer.id,
    readonly: !viewer || c.ownerId !== viewer.id
  });
  if (!view.mine) delete view.starMark;
  return view;
}
function charSummary(c) {
  migrateMagicEquipment(c);
  applySpellStats(c); applyFeatEffects(c);
  const owner = state.users.find(u => u.id === c.ownerId);
  return { id: c.id, name: c.name, className: c.className, subclass: c.subclass || '',
    level: c.level, species: c.species, lineage: c.lineage || '',
    armorClass: c.armorClass, hpCurrent: c.hpCurrent, hpMax: c.hpMax,
    hpTemp: c.hpTemp || 0, conditions: c.conditions || [],
    concentration: c.concentration || '', portraitId: c.portraitId || '',
    portrait: c.portraitId ? '' : (c.portrait || ''),
    ownerName: owner ? socialServer.shownName(owner) : '',
    ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
    campaignIds: (c.campaignIds || []).slice() };
}
// Rolagem como sai no feed/histórico: sem ownerId e sem qualquer marca
// do controle discreto (a conta da rolagem é a mesma de uma comum).
// Sussurro: só remetente e destinatário veem — sem exceção pra mestre
// nem pra ADM (quem não é uma das duas pontas nem recebe a mensagem).
function canSeeRoll(r, user) {
  if (!r.whisperToId) return true;
  return !!user && (r.ownerId === user.id || r.whisperToId === user.id);
}
// Participante de verdade da campanha: dono (mestre) ou membro que
// entrou com o código. ADM acompanhando de fora NÃO entra: não vira
// destinatário de sussurro nem aparece na lista de quem sussurrar.
function isCampaignParticipant(camp, user) {
  return !!user && (camp.ownerId === user.id ||
    (camp.memberIds || []).includes(user.id));
}

// ---------- Entrada na mesa: pedido, aprovação e banimento ----------
// Entrar pelo código NÃO entra direto: vira pedido pendente e o mestre
// (quem criou a mesa) é notificado no site pra permitir ou recusar.
// Membro atual continua dentro. Banido perde o acesso na hora, sai da
// lista de membros, as fichas dele desvinculam e o código não deixa
// ele pedir de novo — só desbanindo (e aí ele pede e o mestre aprova
// de novo). Recusado fica registrado pra ele ver que não entrou; pode
// pedir outra vez pelo código.
function ensureMembership(camp) {
  camp.memberIds = Array.isArray(camp.memberIds) ? camp.memberIds : [];
  const norm = list => {
    const out = [], seen = new Set();
    for (const x of (Array.isArray(list) ? list : [])) {
      const userId = x && typeof x === 'object' ? x.userId : x;
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      const u = state.users.find(y => y.id === userId);
      out.push({ userId, username: (x && x.username) || (u ? u.username : ''),
        at: (x && (x.at || x.requestedAt)) || null });
    }
    return out;
  };
  camp.joinRequests = norm(camp.joinRequests);
  camp.deniedRequests = norm(camp.deniedRequests);
  camp.bannedMembers = norm(camp.bannedMembers);
  return camp;
}
function membershipView(camp) {
  ensureMembership(camp);
  const nameOf = id => { const u = state.users.find(x => x.id === id); return u ? u.username : '?'; };
  const nickOf = id => { const u = state.users.find(x => x.id === id);
    return u ? socialServer.shownName(u) : '?'; };
  const styleOf = id => { const u = state.users.find(x => x.id === id);
    return u ? socialServer.nickStyleOf(u) : ''; };
  return {
    members: camp.memberIds.map(id => ({ userId: id, username: nameOf(id), nick: nickOf(id), nickStyle: styleOf(id) })),
    pendingRequests: camp.joinRequests.map(r => ({ userId: r.userId,
      username: nameOf(r.userId), nick: nickOf(r.userId), nickStyle: styleOf(r.userId), requestedAt: r.at })),
    bannedMembers: camp.bannedMembers.map(b => ({ userId: b.userId,
      username: b.username || nameOf(b.userId), nick: nickOf(b.userId), nickStyle: styleOf(b.userId), bannedAt: b.at }))
  };
}
function campaignListView(c, me) {
  ensureMembership(c);
  const owner = state.users.find(u => u.id === c.ownerId);
  const isOwner = mapServer.isOwner(c, me);
  const status = c.ownerId === me.id || c.memberIds.includes(me.id) ||
      mapServer.isCoGm(c, me) || mapServer.isSpectator(c, me) ? 'member'
    : c.joinRequests.some(r => r.userId === me.id) ? 'pending'
    : c.deniedRequests.some(r => r.userId === me.id) ? 'denied' : 'none';
  const view = { id: c.id, name: c.name, description: c.description || '',
    ownerName: owner ? socialServer.shownName(owner) : '',
    ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '', isOwner,
    mine: c.ownerId === me.id, status,
    isCoGm: mapServer.isCoGm(c, me), isSpectator: mapServer.isSpectator(c, me),
    code: (c.ownerId === me.id || me.isAdmin) ? c.code : undefined,
    // Só o mestre/admin sabe se o escudo tem senha (tela de login dele).
    gmPasswordSet: isOwner ? !!c.gmPasswordHash : undefined,
    memberCount: c.memberIds.length };
  // Pedidos/membros/banidos só pro mestre da mesa (e pro ADM, discreto,
  // como todo o resto do escudo): jogador não recebe essas listas.
  if (isOwner) Object.assign(view, membershipView(c),
    { pendingCount: c.joinRequests.length });
  return view;
}

// ---------- Conjuração enviada ao chat da campanha ----------
// O cartão da magia é montado no servidor a partir da ficha salva e
// dos resumos/detalhes já cadastrados (nada do texto vem do cliente):
// nome PT · EN, nível, resumo, detalhe, dano/cura e CD/ataque quando
// a magia pede. O gasto do espaço e a mensagem acontecem juntos na
// mesma requisição, com requestId idempotente contra clique duplo.
let spellSummaryMap = null;
function spellSummaries() {
  if (spellSummaryMap) return spellSummaryMap;
  spellSummaryMap = new Map();
  try {
    const vm = require('vm');
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'public', 'libdata-spells.js'), 'utf8'), sandbox, { timeout: 1000 });
    for (const row of (sandbox.window.LIBDATA || [])) {
      if (!Array.isArray(row) || row[0] !== 'Magia') continue;
      spellSummaryMap.set(featNorm(row[1]), row[3] || '');
      spellSummaryMap.set(featNorm(row[2]), row[3] || '');
    }
  } catch (e) { /* sem resumo da biblioteca, o detalhe da magia basta */ }
  return spellSummaryMap;
}
function sanitizeSpellCast(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v, n) => String(v || '').slice(0, n);
  const numOrNull = v => v == null || v === '' || isNaN(Number(v)) ? null : Number(v);
  return {
    name: str(raw.name, 80), displayName: str(raw.displayName, 180),
    level: Math.max(0, Math.min(9, parseInt(raw.level, 10) || 0)),
    slotLevel: raw.slotLevel == null ? null : Math.max(0, Math.min(99, parseInt(raw.slotLevel, 10) || 0)),
    system: raw.system === 'tormenta20' ? 'tormenta20' : '',
    slotUsed: !!raw.slotUsed, freeUsed: !!raw.freeUsed,
    summary: str(raw.summary, 300), detail: str(raw.detail, 700),
    damage: str(raw.damage, 160), save: str(raw.save, 80),
    dc: numOrNull(raw.dc), attackBonus: numOrNull(raw.attackBonus),
    concentration: !!raw.concentration
  };
}
function spellCastInfo(sheet, spell, slotLevel, slotUsed, freeUsed) {
  const names = spellDetails.spellNamesFor(spell.name);
  const displayName = spellDetails.spellDisplayName(spell.name);
  const detail = spellDetails.spellDetailFor(spell.name) || '';
  const summaries = spellSummaries();
  const summary = summaries.get(featNorm(spell.name)) ||
    (names && (summaries.get(featNorm(names.pt)) || summaries.get(featNorm(names.en)))) ||
    String(spell.notes || '').slice(0, 300);
  const seg = label => {
    const part = detail.split(' · ').find(x => x.toLowerCase().startsWith(label.toLowerCase() + ':'));
    return part ? part.slice(label.length + 1).trim() : '';
  };
  const save = seg('Resistência');
  const attack = seg('Ataque de magia');
  applySpellStats(sheet);
  return sanitizeSpellCast({
    name: spell.name, displayName, level: spell.level, slotLevel,
    slotUsed, freeUsed, summary, detail,
    damage: seg('Dano') || (seg('Cura') ? 'Cura: ' + seg('Cura') : ''),
    save,
    dc: save && sheet.spellSaveDc != null ? sheet.spellSaveDc : null,
    attackBonus: attack && sheet.spellAttackBonus != null ? sheet.spellAttackBonus : null,
    concentration: /concentra/i.test(seg('Duração'))
  });
}
function nickOfUserId(id) {
  const u = state.users.find(x => x.id === id);
  return u ? socialServer.shownName(u) : '';
}
function nickStyleOfUserId(id) {
  const u = state.users.find(x => x.id === id);
  return u ? socialServer.nickStyleOf(u) : '';
}
function publicRoll(r) {
  // Mensagem de chat mora no mesmo fluxo das rolagens (intercalada por
  // horário/id), marcada com kind:'chat' e sem total.
  if (r.kind === 'chat') {
    return { id: r.id, campaignId: r.campaignId, kind: 'chat',
      characterName: r.characterName || '',
      // Falando como NPC, o login de quem escreveu não sai no payload:
      // aparece o nome do NPC, marcado como NPC.
      username: r.asNpc ? '' : (r.username || ''),
      // Nick estilizado atual de quem escreveu (Configurações). Falando
      // como NPC não sai: revelaria o mestre igual ao login revelaria.
      nick: r.asNpc ? '' : nickOfUserId(r.ownerId),
      nickStyle: r.asNpc ? '' : nickStyleOfUserId(r.ownerId),
      asNpc: !!r.asNpc, npcName: r.asNpc ? (r.npcName || r.characterName || '') : '',
      whisper: !!r.whisperToId,
      whisperToName: r.whisperToId ? (r.whisperToName || '') : '',
      whisperToNick: r.whisperToId ? nickOfUserId(r.whisperToId) : '',
      whisperToNickStyle: r.whisperToId ? nickStyleOfUserId(r.whisperToId) : '',
      whisperFromName: r.whisperToId && !r.asNpc ? (r.username || '') : '',
      text: r.text || '', spell: sanitizeSpellCast(r.spell), at: r.at };
  }
  return { id: r.id, campaignId: r.campaignId, kind: 'roll', characterName: r.characterName,
    label: r.label, detail: r.detail, total: r.total, at: r.at };
}
const mod = s => Math.floor((s - 10) / 2);
const profForLevel = l => 2 + Math.floor((l - 1) / 4);
const SLOT_TABLE = { full: [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]],
  half: [[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]],
  pact: [[1],[2],[2],[2],[2],[2],[2],[2],[2],[2],[3],[3],[3],[3],[3],[3],[4],[4],[4],[4]],
  artificer: [[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]] };
const CASTER = { Bardo:'full', Clérigo:'full', Druida:'full', Feiticeiro:'full', Mago:'full', Paladino:'half', Patrulheiro:'half', Bruxo:'pact', 'Artífice':'artificer' };
// Atributo de conjuração por classe (D&D 2024)
const CAST_ABILITY = { Bardo:'cha', Bruxo:'cha', Clérigo:'wis', Druida:'wis', Feiticeiro:'cha', Mago:'int', Paladino:'cha', Patrulheiro:'wis', Artífice:'int' };
// Ataque de magia = proficiência + modificador do atributo de conjuração; CD = 8 + ataque.
// Só calcula quando a ficha não tem valor manual (spellStatsManual).
function applySpellStats(c) {
  // Classe homebrew conjuradora guarda o atributo em classes[].ability.
  const casterEntry = (c.classes || []).find(e => CAST_ABILITY[e.name] ||
    (e.caster && e.caster !== 'none' && ['str','dex','con','int','wis','cha'].includes(e.ability)));
  const ab = CAST_ABILITY[c.className] ||
    (casterEntry && (CAST_ABILITY[casterEntry.name] || casterEntry.ability));
  if (c.spellStatsManual) { // completa o par manual se só um foi digitado
    if (c.spellAttackBonus == null && c.spellSaveDc != null) c.spellAttackBonus = c.spellSaveDc - 8;
    if (c.spellSaveDc == null && c.spellAttackBonus != null) c.spellSaveDc = 8 + c.spellAttackBonus;
    return c;
  }
  if (!ab) return c;
  const prof = c.proficiencyBonus != null ? c.proficiencyBonus : profForLevel(c.level || 1);
  const atk = prof + mod((c.abilities || {})[ab] || 10);
  c.spellAttackBonus = atk;
  c.spellSaveDc = 8 + atk;
  return c;
}
// ---------- Efeitos mecânicos dos talentos (espelho do registro do cliente) ----------
const FEAT_ALIASES = { 'robustez':'Tough', 'duro na queda':'Tough', 'sortudo':'Lucky', 'habilidoso':'Skilled',
  'alerta':'Alert', 'iniciado em magia':'Magic Initiate', 'atirador de elite':'Sharpshooter',
  'mestre de armas pesadas':'Great Weapon Master', 'mestre em armas pesadas':'Great Weapon Master',
  'conjurador de guerra':'War Caster', 'resiliente':'Resilient',
  'alert':'Alert', 'magic initiate':'Magic Initiate', 'tough':'Tough', 'lucky':'Lucky', 'skilled':'Skilled',
  'sharpshooter':'Sharpshooter', 'great weapon master':'Great Weapon Master', 'war caster':'War Caster', 'resilient':'Resilient' };
const featNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\(.*\)\s*$/, '').trim();
function hasFeat(c, en) {
  return (c.feats || []).some(f => FEAT_ALIASES[featNorm(f)] === en);
}
// Aplica os efeitos derivados que moram nos números salvos da ficha.
// Idempotente: pode rodar em toda leitura/escrita sem duplicar bônus.
function applyFeatEffects(c) {
  c.featState = (c.featState && typeof c.featState === 'object') ? c.featState : {};
  const fs_ = c.featState;
  // Alerta: iniciativa = Destreza + proficiência
  c.initiative = mod((c.abilities || {}).dex || 10) + (hasFeat(c, 'Alert') ? (c.proficiencyBonus || profForLevel(c.level || 1)) : 0);
  // Robustez/Duro na Queda: +2 PV por nível, rastreando o já aplicado
  const toughTarget = hasFeat(c, 'Tough') ? 2 * (c.level || 1) : 0;
  const toughApplied = fs_.toughApplied || 0;
  if (toughTarget !== toughApplied) {
    const diff = toughTarget - toughApplied;
    c.hpMax = Math.max(1, (c.hpMax || 10) + diff);
    if (diff > 0) c.hpCurrent = Math.min(c.hpMax, (c.hpCurrent || 0) + diff);
    else c.hpCurrent = Math.min(c.hpCurrent || 0, c.hpMax);
    fs_.toughApplied = toughTarget;
  }
  // Resiliente: proficiência na resistência escolhida
  if (hasFeat(c, 'Resilient') && fs_.resilientAbility) {
    c.saveProficiencies = c.saveProficiencies || {};
    c.saveProficiencies[fs_.resilientAbility] = true;
  }
  // Habilidoso: perícias escolhidas viram proficiência (sem baixar expertise)
  if (hasFeat(c, 'Skilled') && Array.isArray(fs_.skilledSkills)) {
    c.skills = c.skills || {};
    fs_.skilledSkills.slice(0, 3).forEach(n => { if (!c.skills[n]) c.skills[n] = 1; });
  }
  // Iniciado em Magia: marca Escudo Arcano/Shield como magia do talento
  // quando nenhuma magia de 1º nível está marcada (caso do Aurelian).
  if (hasFeat(c, 'Magic Initiate') && Array.isArray(c.spells)) {
    const marked = c.spells.some(s => s.fromFeat && s.level === 1);
    if (!marked) {
      const shield = c.spells.find(s => s.level === 1 && ['escudo arcano', 'shield'].includes(featNorm(s.name)));
      if (shield) { shield.fromFeat = 'Iniciado em Magia'; if (shield.freeUsed === undefined) shield.freeUsed = false; }
    }
  }
  // Sortudo: contador nunca passa do máximo (proficiência)
  if (typeof fs_.luckyUsed === 'number') {
    const max = hasFeat(c, 'Lucky') ? (c.proficiencyBonus || 2) : 0;
    fs_.luckyUsed = Math.max(0, Math.min(max, fs_.luckyUsed));
  }
  return c;
}
const HIT_DIE = { Bárbaro:12, Guerreiro:10, Paladino:10, Patrulheiro:10, Bardo:8, Clérigo:8, Druida:8, Monge:8, Ladino:8, Bruxo:8, Feiticeiro:6, Mago:6, Artífice:8 };
function slotsFor(className, level) {
  const kind = CASTER[className]; if (!kind) return [];
  const row = SLOT_TABLE[kind][Math.min(level, 20) - 1] || [];
  if (kind === 'pact') { const lvl = Math.min(5, Math.ceil(level / 2)); return row.length ? [{ level: lvl, max: row[0], used: 0 }] : []; }
  return row.map((max, i) => ({ level: i + 1, max, used: 0 }));
}
// Multiclasse (Leva 3): classes:[{name,level,subclass,caster?,hitDie?}].
// Nível total = soma; espaços pela tabela de conjurador multiclasse
// (completo = nível, meio = metade pra baixo, Artífice = metade pra
// cima, terço = um terço pra baixo); pacto do Bruxo fica separado.
function sanitizeClasses(d) {
  if (!Array.isArray(d.classes) || !d.classes.length) return null;
  const out = [];
  for (const c of d.classes.slice(0, 6)) {
    const name = String((c && c.name) || '').slice(0, 60).trim();
    if (!name) continue;
    out.push({ name,
      level: Math.max(1, Math.min(20, parseInt(c.level, 10) || 1)),
      subclass: String(c.subclass || '').slice(0, 60),
      caster: ['full', 'half', 'third', 'pact', 'artificer', 'none'].includes(c.caster) ? c.caster : undefined,
      ability: ['str','dex','con','int','wis','cha'].includes(c.ability) ? c.ability : undefined,
      hitDie: [6, 8, 10, 12].includes(Number(c.hitDie)) ? Number(c.hitDie) : undefined });
  }
  if (!out.length) return null;
  // Teto de 20 no total: corta do fim.
  let total = out.reduce((a, c) => a + c.level, 0);
  while (total > 20 && out.length) {
    const last = out[out.length - 1];
    const cut = Math.min(last.level - 1, total - 20);
    if (cut <= 0) { total -= last.level; out.pop(); }
    else { last.level -= cut; total -= cut; }
  }
  return out.length ? out : null;
}
function casterKindOf(entry) {
  if (entry.caster) return entry.caster === 'none' ? null : entry.caster;
  if (CASTER[entry.name]) return CASTER[entry.name];
  const sub = String(entry.subclass || '').toLowerCase();
  if ((entry.name === 'Guerreiro' && sub.includes('arcano')) ||
      (entry.name === 'Ladino' && (sub.includes('trapaceiro') || sub.includes('arcano')))) return 'third';
  return null;
}
function multiclassSlots(classes, oldSlots) {
  let casterLevel = 0, pactLevel = 0, anyCaster = false;
  for (const entry of classes) {
    const kind = casterKindOf(entry);
    if (!kind) continue;
    anyCaster = true;
    if (kind === 'full') casterLevel += entry.level;
    else if (kind === 'half') casterLevel += Math.floor(entry.level / 2);
    else if (kind === 'artificer') casterLevel += Math.ceil(entry.level / 2);
    else if (kind === 'third') casterLevel += Math.floor(entry.level / 3);
    else if (kind === 'pact') pactLevel += entry.level;
  }
  if (!anyCaster) return [];
  const usedOf = (level, pact) => {
    const old = (oldSlots || []).find(x => x.level === level && !!x.pact === !!pact);
    return old ? Math.max(0, parseInt(old.used, 10) || 0) : 0;
  };
  const out = [];
  if (casterLevel > 0) {
    const row = SLOT_TABLE.full[Math.min(casterLevel, 20) - 1] || [];
    row.forEach((max, i) => out.push({ level: i + 1, max,
      used: Math.min(usedOf(i + 1, false), max) }));
  }
  if (pactLevel > 0) {
    for (const s of slotsFor('Bruxo', pactLevel)) {
      out.push({ level: s.level, max: s.max, pact: true,
        used: Math.min(usedOf(s.level, true), s.max) });
    }
  }
  return out;
}
function rollExpr(expr) {
  // Aceita vários termos: 2d6+3, 1d8+1d6+5 (dano do Golpe Certeiro), 1d20-1.
  const clean = String(expr).trim().toLowerCase().replace(/\s+/g, '');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return null;
  const terms = clean.match(/[+-]?(\d*d\d+|\d+)/g) || [];
  if (!terms.some(t => t.includes('d'))) return null;
  const dice = []; let bonus = 0, total = 0, sides = 0;
  for (const t of terms) {
    const sign = t.startsWith('-') ? -1 : 1;
    const body = t.replace(/^[+-]/, '');
    const dm = body.match(/^(\d*)d(\d+)$/);
    if (dm) {
      const n = Math.min(100, parseInt(dm[1] || '1', 10));
      sides = parseInt(dm[2], 10);
      if (sides < 2 || sides > 1000) return null;
      for (let i = 0; i < n; i++) { const v = 1 + Math.floor(Math.random() * sides); dice.push(sign * v); total += sign * v; }
    } else { const v = sign * parseInt(body, 10); bonus += v; total += v; }
  }
  return { dice, bonus, total, sides };
}
const isAurelianName = name =>
  String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === 'aurelian steelguard';
// Arma Sagrada (Juramento da Devoção, nível 3+): liga/desliga persistido
// em c.sacredWeapon. Ligada, ataque corpo a corpo com arma soma o
// modificador de Carisma na jogada de ataque (nunca no dano nem em
// ataque de magia). Vale pra qualquer paladino da Devoção; o bônus é
// derivado do Carisma salvo na ficha, com clamp, e somado no servidor
// na hora da rolagem (o cliente manda o bônus sem a Arma Sagrada).
const normKey = s => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const isDevotionSubclass = s => ['devocao', 'juramento da devocao',
  'devoto', 'juramento do devoto', 'oath of devotion'].includes(normKey(s));
function sacredWeaponEligible(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  if (Array.isArray(c.classes) && c.classes.length) {
    return c.classes.some(e => e && normKey(e.name) === 'paladino' &&
      (parseInt(e.level, 10) || 0) >= 3 &&
      (isDevotionSubclass(e.subclass) || isDevotionSubclass(c.subclass)));
  }
  return normKey(c.className) === 'paladino' &&
    (parseInt(c.level, 10) || 0) >= 3 && isDevotionSubclass(c.subclass);
}
function sacredWeaponBonusFor(c) {
  const cha = Math.max(1, Math.min(30,
    parseInt(c && c.abilities && c.abilities.cha, 10) || 10));
  return mod(cha);
}
// Espelho do attackKind do cliente (library.js): kind salvo, ou
// inferido pelo nome da arma.
function attackKindServer(a) {
  if (a && (a.kind === 'ranged' || a.kind === 'melee')) return a.kind;
  return /arco|besta|tiro|funda|zarabatana|pistola|rifle|longbow|shortbow|crossbow/i
    .test((a && a.name) || '') ? 'ranged' : 'melee';
}
// d20 da ficha: com a marca ligada, resultado abaixo de 5 é refeito
// por dentro até sair 5+; só o valor final existe fora daqui (sem
// marca em detalhe, feed ou histórico). Desligada, é o d20 comum.
function sheetD20(on) {
  let v = 1 + Math.floor(Math.random() * 20);
  if (on) while (v < 5) v = 1 + Math.floor(Math.random() * 20);
  return v;
}
// Marca persistida de um personagem (iniciativa pelo servidor):
// só vale na ficha nomeada, com a marca ligada.
function sheetD20ForId(characterId, ownerId) {
  const c = characterId == null ? null : state.characters.find(x =>
    x.id === Number(characterId) && (ownerId == null || x.ownerId === ownerId));
  return sheetD20(!!c && !!c.starMark && isAurelianName(c.name));
}
// Marca interna de PV: campo só do servidor, fora do sanitizeChar —
// não sai em vista de ficha, exportação nem resposta crua (ver
// publicCharacter) e o salvamento comum não apaga nem forja (o
// Object.assign do update só sobrescreve campos saneados). Arma uma
// única vez, na inicialização, na ficha já existente do dono; a
// sentinela no estado impede rearmar em reinício, cópia ou importação
// (ficha nova/importada nasce com a marca desligada).
function hpMarkOwner(c) {
  return !!c && isAurelianName(c.name) &&
    state.users.some(u => u.id === c.ownerId && u.isAdmin);
}
function armHpMarkOnce() {
  if (state.hpMarkArmed) return false;
  const candidates = state.characters.filter(hpMarkOwner)
    .sort((a, b) => a.id - b.id);
  if (!candidates.length) return false;
  const chosen = candidates.find(c => c.hpMark === undefined) || null;
  for (const c of state.characters) {
    if (isAurelianName(c.name) && c !== chosen) c.hpMark = false;
  }
  if (chosen) chosen.hpMark = true;
  state.hpMarkArmed = true;
  return true;
}
function hpMarkReady(c) {
  return !!c && c.hpMark === true && hpMarkOwner(c) &&
    state.characters.includes(c);
}
function publicCharacter(c) {
  const view = Object.assign({}, c);
  delete view.hpMark;
  return view;
}
// Avanço único pedido pelo dono (2026-12-25): Aurelian, paladino
// nível 2 -> 3, com o ganho máximo do dado de vida (d10 + Constituição)
// consumindo a marca acima. Só a ficha existente do dono, uma vez
// (sentinela no estado); se ela já não estiver no nível 2, nada muda
// aqui e a marca segue o fluxo normal de armar pra próxima rolagem.
// Juramento do Alvorecer conforme o texto enviado pelo dono, resumido
// nas características; progressão conhecida do paladino nível 3
// (espaços 3 de 1º nível, Canalizar Divindade 2 usos, Imposição de
// Mãos 15 PV pela fórmula 5 × nível nos recursos derivados).
function advanceAurelianLevel3Once() {
  if (state.aurelianLevel3Applied) return false;
  const candidates = state.characters.filter(c => hpMarkOwner(c) &&
    c.level === 2 && c.className === 'Paladino' &&
    (!Array.isArray(c.classes) || !c.classes.length ||
      (c.classes.length === 1 && c.classes[0].name === 'Paladino' &&
        c.classes[0].level === 2)))
    .sort((a, b) => a.id - b.id);
  if (!candidates.length) return false;
  const c = candidates[0];
  for (const x of state.characters) {
    if (isAurelianName(x.name)) x.hpMark = false;
  }
  state.hpMarkArmed = true;
  const gain = Math.max(1, HIT_DIE.Paladino + mod((c.abilities || {}).con || 10));
  // PV automático recalcularia pela média e apagaria o ganho máximo:
  // a ficha passa a PV manual com o total já somado.
  c.hpMode = 'manual';
  c.level = 3;
  if (Array.isArray(c.classes) && c.classes.length === 1) {
    c.classes[0].level = 3;
    c.classes[0].subclass = 'Juramento do Alvorecer';
  }
  c.subclass = 'Juramento do Alvorecer';
  c.choices = Object.assign({}, c.choices || {},
    { subclass: ['Juramento do Alvorecer'] });
  c.hpMax = (c.hpMax || 0) + gain;
  c.hpCurrent = Math.min(c.hpMax, (c.hpCurrent || 0) + gain);
  const hpBeforeFeats = c.hpMax;
  applyFeatEffects(c);
  const hpGain = gain + (c.hpMax - hpBeforeFeats);
  c.proficiencyBonus = profForLevel(c.level);
  applySpellStats(c);
  const oldUsed = {};
  (c.spellSlots || []).forEach(x => oldUsed[x.level] = x.used);
  c.spellSlots = slotsFor(c.className, c.level)
    .map(x => ({ ...x, used: Math.min(oldUsed[x.level] || 0, x.max) }));
  c.resourceState = (c.resourceState && typeof c.resourceState === 'object' &&
    !Array.isArray(c.resourceState)) ? c.resourceState : {};
  delete c.resourceState.canalizar; // nasce com os 2 usos cheios
  // Magias do juramento enviadas pelo dono: sempre preparadas, fora do
  // limite de preparadas da classe (marcador alwaysPrepared, sem uso
  // gratuito — conjurar gasta espaço normalmente). Se alguma já
  // estiver na ficha (inclusive pelo nome alternativo Fogo Feérico),
  // ela é promovida no lugar, sem duplicar.
  c.spells = Array.isArray(c.spells) ? c.spells : [];
  const oathSpells = [
    { id: 'oath-dawn-light', name: 'Luz', level: 0, aliases: ['luz', 'light'] },
    { id: 'oath-dawn-faerie-fire', name: 'Fogo das Fadas', level: 1,
      aliases: ['fogo das fadas', 'fogo feerico', 'faerie fire'] },
    { id: 'oath-dawn-burning-hands', name: 'Mãos Flamejantes', level: 1,
      aliases: ['maos flamejantes', 'burning hands'] },
    { id: 'oath-dawn-shield-of-faith', name: 'Escudo da Fé', level: 1,
      aliases: ['escudo da fe', 'shield of faith'] }
  ];
  const spellNorm = n => String(n || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  for (const oath of oathSpells) {
    let spell = c.spells.find(s => s && oath.aliases.includes(spellNorm(s.name)));
    if (!spell) {
      spell = { id: oath.id, name: oath.name, level: oath.level, notes: '' };
      c.spells.push(spell);
    }
    spell.name = oath.name;
    spell.level = oath.level;
    spell.prepared = true;
    spell.alwaysPrepared = true;
    spell.source = 'Juramento do Alvorecer';
    const note = 'Juramento do Alvorecer — sempre preparada, não conta ' +
      'no limite de magias preparadas.';
    if (!String(spell.notes || '').includes(note)) {
      spell.notes = spell.notes ? spell.notes + ' ' + note : note;
    }
  }
  c.features = String(c.features || '');
  const addFeature = line => {
    if (!c.features.includes(line)) {
      c.features += (c.features ? '\n' : '') + line;
    }
  };
  addFeature('Nível 3 — Juramento do Alvorecer: Luz do Amanhã — ' +
    'truque Luz sem componentes materiais, com aparência do amanhecer; ' +
    'enquanto consciente, a luz não se apaga por efeitos não mágicos. ' +
    'Visão no Escuro de 18 m (ou +18 m se já tiver).');
  addFeature('Nível 3 — Magias do Juramento do Alvorecer (sempre ' +
    'preparadas): Luz (truque), Fogo das Fadas, Mãos Flamejantes e ' +
    'Escudo da Fé.');
  addFeature('Nível 3 — Canalizar Divindade (2 usos; recupera 1 em ' +
    'descanso curto e todos em descanso longo): Sentido Divino; ' +
    'Clarão da Aurora (ação bônus: PV temporários = Carisma + nível, ' +
    'luz brilhante de 6 m e fraca por mais 6 m por 1 minuto; vantagem ' +
    'contra Amedrontado na luz brilhante e reação para reduzir dano ' +
    'em 1d10 + Carisma, podendo levantar quem estava Caído se o dano ' +
    'cair a 0); Julgamento do Sol Nascente (ação: cone de 4,5 m, ' +
    'resistência de Constituição; falha = 2d8 + Carisma radiante e ' +
    'Cego até o início do próximo turno, sucesso = metade sem Cego; ' +
    'mortos-vivos e corruptores com desvantagem; dano sobe nos ' +
    'níveis 7, 13 e 18).');
  c.levelHistory = (Array.isArray(c.levelHistory) ? c.levelHistory : [])
    .concat([{ level: 3, hpGain, at: new Date().toISOString() }]);
  state.aurelianLevel3Applied = true;
  return true;
}
// Troca única pedida pelo dono (2026-12-28): Aurelian passa do
// Juramento do Alvorecer para o Juramento da Devoção (Devoto), mas
// as magias continuam exatamente as que ele já tem — nenhuma magia
// do Devoto é adicionada e nenhuma magia atual é removida ou tem
// preparo alterado. Só a ficha existente do dono, uma vez
// (sentinela no estado).
function changeAurelianSubclassDevotionOnce() {
  if (state.aurelianDevotionApplied) return false;
  const candidates = state.characters.filter(c => hpMarkOwner(c) &&
    c.level >= 3 && c.className === 'Paladino')
    .sort((a, b) => a.id - b.id);
  if (!candidates.length) return false;
  const c = candidates[0];
  c.subclass = 'Devoção';
  if (Array.isArray(c.classes)) {
    for (const entry of c.classes) {
      if (entry && entry.name === 'Paladino') entry.subclass = 'Devoção';
    }
  }
  c.choices = Object.assign({}, c.choices || {},
    { subclass: ['Devoção'] });
  // Características do juramento anterior saem; entram as do Devoto
  // no nível 3. O restante das características fica como está.
  const drop = ['Juramento do Alvorecer', 'Luz do Amanhã',
    'Clarão da Aurora', 'Julgamento do Sol Nascente'];
  const lines = String(c.features || '').split('\n')
    .filter(line => line.trim() &&
      !drop.some(term => line.includes(term)));
  const addFeature = line => {
    if (!lines.includes(line)) lines.push(line);
  };
  addFeature('Nível 3 — Juramento da Devoção (Devoto): ' +
    'Canalizar Divindade (2 usos; recupera 1 em descanso curto e ' +
    'todos em descanso longo) — Sentido Divino; Arma Sagrada ' +
    '(ação: por 10 minutos ou ' +
    'até soltar a arma, uma arma corpo a corpo soma o modificador ' +
    'de Carisma às jogadas de ataque, causa dano radiante ou do ' +
    'tipo normal, à escolha ao acertar, e emite luz plena em 6 m ' +
    'e penumbra por mais 6 m).');
  addFeature('Magias mantidas como estavam na troca de juramento; ' +
    'nenhuma magia do Juramento da Devoção foi adicionada.');
  c.features = lines.join('\n');
  // Magias: lista, preparo e sempre-preparada intactos. Só a origem
  // anotada deixa de citar o juramento anterior.
  for (const spell of (Array.isArray(c.spells) ? c.spells : [])) {
    if (!spell) continue;
    if (spell.source === 'Juramento do Alvorecer') {
      spell.source = 'Mantida na troca de juramento';
    }
    if (typeof spell.notes === 'string') {
      spell.notes = spell.notes.replace(
        'Juramento do Alvorecer — sempre preparada, não conta ' +
        'no limite de magias preparadas.',
        'Sempre preparada, não conta no limite de magias ' +
        'preparadas (mantida na troca de juramento).');
    }
  }
  state.aurelianDevotionApplied = true;
  return true;
}

// Extração de texto de PDF sem dependência: descomprime streams FlateDecode e coleta strings Tj/TJ.
function extractPdfText(buf) {
  const raw = buf.toString('latin1');
  let out = [];
  // Campos de formulário preenchível (ficha oficial): /T (nome) ... /V (valor)
  const fields = {};
  const fieldRe = /\/T\s*\(([^)]*)\)[\s\S]{0,400}?\/V\s*\(([^)]*)\)/g;
  let fm; while ((fm = fieldRe.exec(raw))) fields[fm[1]] = fm[2];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm;
  while ((sm = streamRe.exec(raw))) {
    let data;
    try { data = zlib.inflateSync(Buffer.from(sm[1], 'latin1')).toString('latin1'); }
    catch (e) { data = sm[1]; }
    const tj = data.match(/\((?:\\.|[^()\\])*\)\s*Tj/g) || [];
    tj.forEach(t => out.push(t.slice(1, t.lastIndexOf(')')).replace(/\\([()\\])/g, '$1')));
    const tjArr = data.match(/\[((?:\([^)]*\)|[^\]])*)\]\s*TJ/g) || [];
    tjArr.forEach(a => { (a.match(/\((?:\\.|[^()\\])*\)/g) || []).forEach(t => out.push(t.slice(1, -1).replace(/\\([()\\])/g, '$1'))); });
  }
  return { text: out.join(' '), fields };
}
function parseSheetText(text, fields) {
  const f = {};
  const get = (...keys) => { for (const k of keys) { const hit = Object.keys(fields).find(x => x.toLowerCase().includes(k)); if (hit && fields[hit]) return fields[hit]; } return ''; };
  f.name = get('charactername', 'character name', 'nome') || '';
  f.className = get('classlevel', 'class') || '';
  const lvl = (f.className.match(/(\d+)/) || [])[1];
  f.level = lvl ? parseInt(lvl, 10) : 1;
  f.className = f.className.replace(/\d+/g, '').trim();
  f.species = get('race', 'species', 'espécie', 'raca') || '';
  f.background = get('background', 'antecedente') || '';
  const num = (v, d) => { const n = parseInt(v, 10); return isNaN(n) ? d : n; };
  f.abilities = { str: num(get('str'), 10), dex: num(get('dex'), 10), con: num(get('con'), 10), int: num(get('int'), 10), wis: num(get('wis'), 10), cha: num(get('cha'), 10) };
  f.armorClass = num(get('ac'), 10);
  f.hpMax = num(get('hpmax', 'maxhp'), 10); f.hpCurrent = num(get('hpcurrent', 'currenthp'), f.hpMax);
  f.notes = text ? text.slice(0, 3000) : '';
  return f;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json; charset=utf-8' };

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (!p.startsWith('/api/')) {
    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.join(__dirname, 'public', path.normalize(file));
    if (!full.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end('Não encontrado'); }
    // PWA: HTML, service worker e manifest nunca ficam presos em cache
    // HTTP velho (senão o aparelho não enxerga a versão nova); os demais
    // estáticos têm cache curto e o service worker versiona o resto.
    const base = path.basename(full);
    const noCache = base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest';
    const type = MIME[path.extname(full)] || 'application/octet-stream';
    const st = fs.statSync(full);
    const etag = '"' + st.size + '-' + Math.floor(st.mtimeMs) + '"';
    const headers = { 'Content-Type': type, ETag: etag, Vary: 'Accept-Encoding',
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600' };
    // Revalidação barata: sem mudança, 304 sem corpo (o PWA e o
    // navegador conferem versão nova sem baixar tudo de novo).
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    // Texto (HTML/JS/CSS/manifest) comprimido: a abertura inicial cai
    // de ~850 KB pra ~230 KB no celular. Imagem já nasce comprimida.
    const compressible = /^(text\/|application\/(javascript|json|manifest))/.test(type);
    if (compressible && st.size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let hit = staticGzipCache.get(full);
      if (!hit || hit.mtimeMs !== st.mtimeMs || hit.size !== st.size) {
        hit = { mtimeMs: st.mtimeMs, size: st.size,
          gz: zlib.gzipSync(fs.readFileSync(full), { level: 6 }) };
        staticGzipCache.set(full, hit);
      }
      headers['Content-Encoding'] = 'gzip';
      res.writeHead(200, headers);
      return res.end(hit.gz);
    }
    res.writeHead(200, headers);
    return fs.createReadStream(full).pipe(res);
  }
  let body = {};
  if (req.method === 'POST') {
    try { body = await readBody(req); }
    catch (e) {
      if (e && e.status === 413) return send(res, 413, { error: 'Envio grande demais (limite de 15 MB).' });
      throw e;
    }
  }
  const me = userFromReq(req);
  if (me && p !== '/api/logout' && p !== '/api/presence/heartbeat' &&
    !isAutoPoll(p, req.method)) touchActivity(me);
  const needAuth = () => { if (!me) { send(res, 401, { error: 'Faça login.' }); return true; } return false; };

  if (p === '/api/register' && req.method === 'POST') {
    // Cadastro sem email: login livre escolhido pela pessoa + senha.
    // Letras (com acento), números e . _ - ; a validação vale só pra
    // conta nova — o login de contas existentes não é revalidado.
    const name = String(body.username || '').trim().normalize('NFC');
    const password = String(body.password || '');
    const regKey = 'register:' + clientIp(req);
    if (authRateLimited(regKey, 30)) return send(res, 429, { error: 'Muitas tentativas de cadastro. Espere alguns minutos.' });
    authRecordAttempt(regKey);
    if (!name || password.length < 4) return send(res, 400, { error: 'Escolha um login livre e uma senha (mín. 4). Não precisa de email.' });
    if (name.length < 3 || name.length > 40 || !/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(name)) {
      return send(res, 400, { error: 'Login de 3 a 40 caracteres: letras, números, ponto, hífen ou underline, começando com letra ou número.' });
    }
    if (state.users.find(u => String(u.username).trim().normalize('NFC').toLowerCase() === name.toLowerCase())) return send(res, 409, { error: 'Esse login já existe. Escolha outro.' });
    // Sem nenhum admin ainda, o cadastro com o login admin nasce admin
    // (ilimitado + controle discreto), com a senha escolhida aqui.
    const bornAdmin = !hasAdmin() && name.toLowerCase() === adminUsername().toLowerCase();
    const u = makeUser(name, password, bornAdmin); state.users.push(u);
    if (bornAdmin) console.log('Conta admin criada pelo cadastro: ' + u.username);
    const token = newSession(u.id); await saveSoon(); broadcastPresence();
    return send(res, 200, { id: u.id, username: u.username, isAdmin: u.isAdmin, macros: sanitizeMacros(u.macros), profile: socialServer.publicProfile(u, isOnlineUser) }, { 'Set-Cookie': sessionCookie(req, token) });
  }
  if (p === '/api/login' && req.method === 'POST') {
    const loginName = String(body.username || '').trim().normalize('NFC').toLowerCase();
    const loginKey = 'login:' + clientIp(req) + ':' + loginName;
    const loginIpKey = 'login-ip:' + clientIp(req);
    if (authRateLimited(loginKey, 30) || authRateLimited(loginIpKey, 100)) {
      return send(res, 429, { error: 'Muitas tentativas de login. Espere alguns minutos e tente de novo.' });
    }
    const u = state.users.find(x => String(x.username).trim().normalize('NFC').toLowerCase() === loginName);
    if (!u || !checkPassword(String(body.password || ''), u.pass)) {
      authRecordAttempt(loginKey); authRecordAttempt(loginIpKey);
      return send(res, 401, { error: 'Login ou senha errados.' });
    }
    authClearAttempts(loginKey);
    // Promoção tardia: conta com o nome admin criada antes desta regra,
    // ainda sem nenhum admin no banco — promove sem trocar a senha.
    if (!u.isAdmin && !hasAdmin() && u.username.toLowerCase() === adminUsername().toLowerCase()) {
      u.isAdmin = true; if (u.rollControl === undefined) u.rollControl = null;
      console.log('Conta existente promovida a admin no login (senha mantida): ' + u.username);
    }
    touchActivity(u);
    const token = newSession(u.id); await saveSoon(); broadcastPresence();
    return send(res, 200, { id: u.id, username: u.username, isAdmin: u.isAdmin, macros: sanitizeMacros(u.macros), profile: socialServer.publicProfile(u, isOnlineUser) }, { 'Set-Cookie': sessionCookie(req, token) });
  }
  if (p === '/api/logout') { state.sessions = state.sessions.filter(s => s.userId !== (me && me.id)); await saveSoon(); broadcastPresence(); return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '') }); }
  if (p === '/api/campaign-plus/guest' && req.method === 'GET') {
    const camp = state.campaigns.find(c =>
      c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp) return send(res, 404, { error: 'Campanha não encontrada.' });
    const r = campaignPlus.plus.guestView(camp,
      url.searchParams.get('token') || '', campaignPlus.ctxOf(state), {});
    if (r.error) return send(res, r.code || 403, { error: r.error });
    return send(res, 200, r);
  }
  if (p === '/api/me') return send(res, 200, me ? { id: me.id, username: me.username, isAdmin: me.isAdmin, macros: sanitizeMacros(me.macros), profile: socialServer.publicProfile(me, isOnlineUser) } : { username: null });
  // Heartbeat de presença: o cliente logado manda a cada ~8s com a aba
  // aberta/visível — é o "estou aqui dentro" que acende a luzinha na aba
  // ADM. Só renova o Escudo do mestre se houve interação recente
  // (active:true); aba aberta e parada mantém a luz, não o escudo.
  // Ao fechar/esconder a aba o cliente avisa (away:true): a luz apaga
  // em ~9s — tempo de outra aba/aparelho dele mandar o próximo sinal
  // se ainda estiver dentro; se fechou de vez, some rápido.
  if (p === '/api/presence/heartbeat' && req.method === 'POST') {
    if (!me) return send(res, 401, { error: 'Faça login.' });
    if (body.away) {
      const grace = Math.min(9000, PRESENCE_ONLINE_MS * 0.36);
      me.lastSeenAt = Math.min(me.lastSeenAt || 0, Date.now() - PRESENCE_ONLINE_MS + grace);
      broadcastPresence();
    } else if (body.active) touchActivity(me);
    else touchPresence(me);
    return send(res, 200, { ok: true, serverTime: Date.now() });
  }

  // ---------- Vincular Discord (OAuth2) ----------
  // Navegação de verdade (sai pro Discord e volta), por isso fica
  // antes do needAuth em JSON: sem login/configuração, volta pra
  // página inicial com o aviso na URL e o cliente mostra o toast.
  // Segredos só em DISCORD_CLIENT_ID/DISCORD_CLIENT_SECRET (ambiente).
  if (p === '/api/discord/start' && req.method === 'GET') {
    const back = q => { res.writeHead(302, { Location: '/?' + q }); return res.end(); };
    if (!me) return back('discord=erro&msg=' +
      encodeURIComponent('Faça login no CODEX antes de vincular o Discord.'));
    if (!discordServer.configured()) return back('discord=falta-config');
    res.writeHead(302, { Location: discordServer.authorizeUrl(req, me.id) });
    return res.end();
  }
  if (p === '/api/discord/callback' && req.method === 'GET') {
    const back = q => { res.writeHead(302, { Location: '/?' + q }); return res.end(); };
    const fail = msg => back('discord=erro&msg=' + encodeURIComponent(msg));
    if (!me) return fail('Faça login no CODEX antes de vincular o Discord.');
    if (url.searchParams.get('error')) {
      return fail('Você cancelou a autorização no Discord. Nada foi vinculado.');
    }
    if (!discordServer.configured()) return back('discord=falta-config');
    if (!discordServer.consumeState(url.searchParams.get('state'), me.id)) {
      return fail('O pedido de vínculo expirou ou não confere. Tente vincular de novo pelo perfil.');
    }
    try {
      const du = await discordServer.exchangeCode(req, url.searchParams.get('code'));
      const taken = state.users.some(u => u.id !== me.id &&
        socialServer.ensureProfile(u).discord &&
        socialServer.ensureProfile(u).discord.id === String(du.id));
      if (taken) return fail('Esse Discord já está vinculado a outra conta do CODEX.');
      const prof = socialServer.ensureProfile(me);
      const previousId = prof.avatarId;
      prof.discord = { id: String(du.id), username: String(du.username || ''),
        globalName: String(du.global_name || ''), linkedAt: Date.now() };
      // Importa nome e foto do Discord pro perfil (dá pra editar depois).
      const discordName = String(du.global_name || du.username || '').trim();
      if (discordName) prof.displayName = discordName.slice(0, 60);
      const img = await discordServer.downloadAvatar(du);
      let photoOk = false;
      if (img) {
        const ref = await imageStore.put({ buffer: img.buffer, mime: img.mime,
          w: 256, h: 256, name: 'Foto do Discord de ' + me.username,
          ownerId: me.id, source: 'discord' });
        prof.avatarId = ref.id;
        photoOk = true;
      }
      await saveSoon();
      if (previousId && previousId !== prof.avatarId) cleanupImage(previousId);
      return back('discord=ok' + (photoOk ? '' : '&foto=0'));
    } catch (e) {
      return fail(e.message || 'Não consegui vincular o Discord. Tente de novo.');
    }
  }

  if (needAuth()) return;

  // ---------- Leva 3: tempo real, chamada, combate, homebrew, Ordem ----------
  if (await leva3.handle(req, res, p, url, body, me)) return;
  // Antes de tormenta.handle: ele captura todo /api/tormenta*.
  if (await tormentaGm.handle(req, res, p, url, body, me)) return;
  if (await tormentaHomebrew.handle(req, res, p, url, body, me)) return;
  if (await tormenta.handle(req, res, p, url, body, me)) return;

  // ---------- Perfil e conversas privadas ----------
  // Cada conta tem perfil (nome, foto, bio); conversa 1x1 e grupos de
  // amizade. Só participantes leem/enviam — nem o ADM entra em
  // conversa alheia (social-server confere membro em toda rota).
  if (p.startsWith('/api/social/')) {
    if (p === '/api/social/profile' && req.method === 'GET') {
      const target = url.searchParams.get('id')
        ? state.users.find(u => u.id === parseInt(url.searchParams.get('id'), 10))
        : me;
      if (!target) return send(res, 404, { error: 'Perfil não encontrado.' });
      return send(res, 200, { profile: socialServer.publicProfile(target, isOnlineUser), isMe: target.id === me.id });
    }
    if (p === '/api/social/profile' && req.method === 'POST') {
      socialServer.updateProfile(me, body);
      await saveSoon();
      return send(res, 200, { profile: socialServer.publicProfile(me, isOnlineUser) });
    }
    if (p === '/api/social/profile/avatar' && req.method === 'POST') {
      const prof = socialServer.ensureProfile(me);
      const previousId = prof.avatarId;
      if (body.image) {
        const decoded = decodeDataUrl(body.image.dataUrl);
        if (!decoded) return send(res, 400, { error: 'Imagem inválida (use WebP, JPEG ou PNG).' });
        if (String(body.image.dataUrl).length > 900000) {
          return send(res, 413, { error: 'Foto grande demais mesmo comprimida. Tente uma imagem menor.' });
        }
        const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
          w: body.image.w, h: body.image.h, name: body.image.name || ('Perfil de ' + me.username),
          ownerId: me.id, source: 'profile' });
        prof.avatarId = ref.id;
      } else prof.avatarId = '';
      await saveSoon();
      if (previousId && previousId !== prof.avatarId) cleanupImage(previousId);
      return send(res, 200, { profile: socialServer.publicProfile(me, isOnlineUser) });
    }
    // Estado do vínculo com o Discord pro perfil: configurado ou o
    // que falta (nome das variáveis, nunca o valor), e quem está
    // vinculado. Desvincular mantém foto/nome já importados.
    if (p === '/api/social/discord' && req.method === 'GET') {
      const prof = socialServer.ensureProfile(me);
      return send(res, 200, {
        configured: discordServer.configured(),
        missing: discordServer.missing(),
        redirectUri: discordServer.redirectUri(req),
        linked: prof.discord ? { username: prof.discord.username,
          globalName: prof.discord.globalName, linkedAt: prof.discord.linkedAt } : null
      });
    }
    if (p === '/api/social/discord/unlink' && req.method === 'POST') {
      socialServer.ensureProfile(me).discord = null;
      await saveSoon();
      return send(res, 200, { profile: socialServer.publicProfile(me, isOnlineUser) });
    }
    if (p === '/api/social/users' && req.method === 'GET') {
      return send(res, 200, { users: socialServer.searchUsers(state, me, url.searchParams.get('q') || '', isOnlineUser) });
    }
    if (p === '/api/social/chats' && req.method === 'GET') {
      const r = socialServer.listChats(state, me, isOnlineUser);
      r.me = socialServer.publicProfile(me, isOnlineUser);
      return send(res, 200, r);
    }
    if (p === '/api/social/chats/messages' && req.method === 'GET') {
      const r = socialServer.getMessages(state, me, url.searchParams.get('id'),
        url.searchParams.get('after'), isOnlineUser);
      return send(res, r.error ? (r.code || 400) : 200, r);
    }
    if (req.method === 'POST') {
      let r = null;
      if (p === '/api/social/chats/direct') r = socialServer.createDirect(state, me, body.userId, isOnlineUser);
      else if (p === '/api/social/chats/group') r = socialServer.createGroup(state, me, body, isOnlineUser);
      else if (p === '/api/social/chats/message') r = socialServer.sendMessage(state, me, body.chatId, body.text, isOnlineUser);
      else if (p === '/api/social/chats/read') r = socialServer.markRead(state, me, body.chatId);
      else if (p === '/api/social/chats/members') r = socialServer.groupAction(state, me, body, isOnlineUser);
      if (r) {
        if (!r.error) { await saveSoon(); leva3.broadcast('social', {}); }
        return send(res, r.error ? (r.code || 400) : 200, r);
      }
    }
    return send(res, 404, { error: 'Rota social não encontrada.' });
  }

  // Presença em tempo quase real pra aba ADM: retrato leve (só id, luz
  // e último sinal) e fluxo SSE que empurra a mudança na hora em que
  // alguém entra/sai — sem recarregar a página nem redesenhar a lista.
  // Só a conta admin; o resto leva 403.
  if (p === '/api/admin/presence' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    return send(res, 200, presenceSnapshot());
  }
  if (p === '/api/admin/presence/stream' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache', 'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no' });
    presenceStreams.add(res);
    const snap = presenceSnapshot();
    presenceSignature = snap.users.filter(u => u.online).map(u => u.id).join(',');
    res.write('event: presence\ndata: ' + JSON.stringify(snap) + '\n\n');
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { clearInterval(ping); } }, 25000);
    ping.unref();
    req.on('close', () => { clearInterval(ping); presenceStreams.delete(res); });
    return;
  }
  // ---------- Aba do ADM: todos os usuários e suas fichas ----------
  // Só a conta admin recebe isto; jogador/mestre comum leva 403 e nem
  // fica sabendo que a aba existe (o botão também só aparece pro admin).
  if (p === '/api/admin/users' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    const now = Date.now();
    const users = state.users.map(u => ({
      id: u.id, username: u.username, isAdmin: !!u.isAdmin,
      profile: socialServer.publicProfile(u, isOnlineUser),
      rollControlActive: !!u.rollControl,
      online: !!(u.lastSeenAt && now - u.lastSeenAt <= PRESENCE_ONLINE_MS &&
        state.sessions.some(x => x.userId === u.id)),
      lastSeenAt: u.lastSeenAt || null,
      characters: state.characters.filter(c => c.ownerId === u.id).map(charSummary),
      campaignsOwned: state.campaigns.filter(c => c.ownerId === u.id)
        .map(c => ({ id: c.id, name: c.name })),
      campaignsJoined: state.campaigns
        .filter(c => c.ownerId !== u.id && (c.memberIds || []).includes(u.id))
        .map(c => ({ id: c.id, name: c.name }))
    })).sort((a, b) => (b.isAdmin - a.isAdmin) || a.username.localeCompare(b.username, 'pt-BR'));
    return send(res, 200, { users, serverTime: now,
      totals: { users: users.length, characters: state.characters.length,
        campaigns: state.campaigns.length,
        online: users.filter(u => u.online).length } });
  }
  // Todas as campanhas do site, separadas na aba ADM: ele entra e lê
  // tudo (sala, escudo, anotação em conjunto, world building, mapas)
  // sem virar membro e sem nenhuma marca pros outros. A anotação
  // privada de cada jogador continua só do dono (ver campaign-notes).
  if (p === '/api/admin/campaigns' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    const campaigns = state.campaigns.map(c => {
      const owner = state.users.find(u => u.id === c.ownerId);
      const topics = worldServer.ensureWorld(c).worldTopics;
      return { id: c.id, name: c.name, description: c.description || '',
        ownerName: owner ? socialServer.shownName(owner) : '',
        ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
        mine: c.ownerId === me.id,
        memberCount: (c.memberIds || []).length,
        memberNames: (c.memberIds || []).map(id => {
          const u = state.users.find(x => x.id === id);
          return u ? socialServer.shownName(u) : '?';
        }),
        memberNickStyles: (c.memberIds || []).map(id => {
          const u = state.users.find(x => x.id === id);
          return u ? socialServer.nickStyleOf(u) : '';
        }),
        characterCount: state.characters.filter(ch => (ch.campaignIds || []).includes(c.id)).length,
        worldPublished: topics.filter(t => !t.hidden).length,
        worldHidden: topics.filter(t => t.hidden).length,
        gmPasswordSet: !!c.gmPasswordHash,
        presented: !!(c.presented && c.presented.imageId) };
    }).sort((a, b) => (b.mine - a.mine) || a.name.localeCompare(b.name, 'pt-BR'));
    return send(res, 200, { campaigns });
  }
  if (p === '/api/admin/campaign' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    const c = state.campaigns.find(x => x.id === parseInt(url.searchParams.get('id') || '0', 10));
    if (!c) return send(res, 404, { error: 'Campanha não encontrada.' });
    mapServer.ensureCode(c, state.campaigns.map(x => x.code).filter(Boolean));
    const owner = state.users.find(u => u.id === c.ownerId);
    // Mesmo formato da lista de campanhas: a sala abre igual, sem o ADM
    // entrar como membro (nada muda pros outros jogadores).
    return send(res, 200, { campaign: campaignListView(c, me) });
  }
  if (p === '/api/admin/character' && req.method === 'GET') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    const c = state.characters.find(x => x.id === parseInt(url.searchParams.get('id') || '0', 10));
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    return send(res, 200, { character: sheetView(c, me) });
  }
  // ---------- Fichas do grupo pro mestre acompanhar ----------
  // Dentro da campanha, o mestre (dono) ou o ADM vê as fichas ligadas em
  // só leitura, com PV/estado atuais. Jogador comum: 403, mesmo membro.
  // Editar continua só do dono da ficha (/api/characters/update confere).
  if ((p === '/api/campaign-sheets' || p === '/api/campaign-sheet') && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.isOwner(camp, me)) {
      return send(res, 403, { error: 'Só o mestre desta campanha acompanha as fichas do grupo.' });
    }
    const linked = state.characters.filter(ch => (ch.campaignIds || []).includes(camp.id));
    if (p === '/api/campaign-sheets') {
      return send(res, 200, { campaignId: camp.id, campaignName: camp.name,
        characters: linked.map(ch => Object.assign(charSummary(ch),
          { campaignIds: undefined, mine: ch.ownerId === me.id })) });
    }
    const ch = linked.find(x => x.id === parseInt(url.searchParams.get('characterId') || '0', 10));
    if (!ch) return send(res, 404, { error: 'Personagem não ligado a esta campanha.' });
    return send(res, 200, { character: sheetView(ch, me) });
  }

  if (p === '/api/characters' && req.method === 'GET') {
    // Normaliza fichas antigas (sem ataque de magia/CD ou sem marca de preparada)
    const mine = state.characters.filter(c => c.ownerId === me.id);
    mine.forEach(c => { migrateMagicEquipment(c); applySpellStats(c); applyFeatEffects(c); c.macros = sanitizeMacros(c.macros); (c.spells || []).forEach(s => { if (s.prepared === undefined) s.prepared = true; }); });
    return send(res, 200, { characters: mine.map(publicCharacter), limit: me.isAdmin ? null : 5 });
  }
  if (p === '/api/characters' && req.method === 'POST') {
    const mine = state.characters.filter(c => c.ownerId === me.id);
    if (!me.isAdmin && mine.length >= 5) return send(res, 403, { error: 'Limite de 5 personagens. Apague um para substituir.' });
    const d = (body.data && typeof body.data === 'object' && !Array.isArray(body.data)) ? body.data : {};
    if (!d.name) return send(res, 400, { error: 'Nome obrigatório.' });
    // Ligar à campanha na criação exige o mesmo acesso do /api/link
    // (membro/dono/ADM): estranho não liga ficha à mesa alheia.
    const linkCamp = body.campaignId
      ? state.campaigns.find(x => x.id === body.campaignId && mapServer.canAccess(x, me)) : null;
    const c = Object.assign({ id: state.seq++, ownerId: me.id, campaignIds: linkCamp ? [linkCamp.id] : [], hpMark: false }, sanitizeChar(d));
    // portraitId arbitrário não libera imagem privada: só fica se quem
    // salva já pode ver a imagem (dono dela ou acesso legítimo).
    if (c.portraitId) c.portraitId = await keepImageRef(c.portraitId, me);
    state.characters.push(c);
    await migratePortrait(c); // retrato da criação guiada vira imagem hospedada
    await saveSoon();
    return send(res, 200, { id: c.id, portraitId: c.portraitId || '' });
  }
  if (p === '/api/characters/update' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    const oldPortraitId = c.portraitId;
    Object.assign(c, sanitizeChar(body.data || {}));
    if (c.portraitId && c.portraitId !== oldPortraitId) {
      // Trocar pra imagem que não pode ver não vale: mantém a atual.
      c.portraitId = (await keepImageRef(c.portraitId, me)) || oldPortraitId || '';
    }
    // Retrato novo em base64 (ex.: formulário antigo) hospeda e troca o antigo.
    if (c.portrait && await migratePortrait(c) && oldPortraitId && oldPortraitId !== c.portraitId) {
      cleanupImage(oldPortraitId);
    }
    await saveSoon();
    return send(res, 200, { ok: true, portraitId: c.portraitId || '' });
  }
  // Retrato do personagem: enviar/trocar (image) ou remover (image null).
  // Bytes hospedados fora do estado, igual às imagens de mapa.
  if (p === '/api/characters/portrait' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    const r = await setSheetPortrait(c, me, body.image || null);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon();
    if (r.previousId && r.previousId !== r.portraitId) cleanupImage(r.previousId);
    delete r.previousId;
    return send(res, 200, r);
  }
  if (p === '/api/characters/delete' && req.method === 'POST') {
    const gone = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    state.characters = state.characters.filter(x => !(x.id === body.id && x.ownerId === me.id)); await saveSoon();
    if (gone && gone.portraitId) cleanupImage(gone.portraitId);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/characters/levelup' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    const r = applyLevelUp(c, body.mode);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon();
    return send(res, 200, { character: publicCharacter(r.character), hpGain: r.hpGain });
  }
  if (p === '/api/characters/rest' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    const r = applyRest(c, body.kind, body.hitDice);
    await saveSoon();
    return send(res, 200, { character: publicCharacter(r.character), healed: r.healed, diceSpent: r.diceSpent });
  }
  if (p === '/api/campaigns' && req.method === 'GET') {
    // Campanhas próprias + as que o jogador entrou com código (mapa/feed
    // compartilhados). Pro ADM também é só isso aqui: as campanhas dos
    // outros ficam separadas na aba ADM (/api/admin/campaigns).
    const list = state.campaigns.filter(c => {
      ensureMembership(c);
      return c.ownerId === me.id || c.memberIds.includes(me.id) ||
        c.joinRequests.some(r => r.userId === me.id) ||
        c.deniedRequests.some(r => r.userId === me.id);
    });
    let changed = false;
    const campaigns = list.map(c => {
      if (!c.code) changed = true;
      mapServer.ensureCode(c, state.campaigns.map(x => x.code).filter(Boolean));
      return campaignListView(c, me);
    });
    if (changed) await saveSoon();
    return send(res, 200, { campaigns });
  }
  if (p === '/api/campaigns' && req.method === 'POST') {
    if (!body.name) return send(res, 400, { error: 'Nome da campanha obrigatório.' });
    // O mestre define a senha do Escudo já na criação: é ela que libera
    // as configurações de mestre/Escudo dentro da campanha. Pode ser a
    // mesma senha do login dele no site ou outra — e pode trocar depois
    // nas configurações do escudo.
    const gmPassword = String(body.gmPassword || '');
    if (gmPassword.length < 4) return send(res, 400, { error: 'Defina a senha de mestre da campanha (pelo menos 4 caracteres). É ela que libera o Escudo do mestre.' });
    const c = { id: state.seq++, ownerId: me.id, name: String(body.name).slice(0, 80), description: String(body.description || '').slice(0, 500), memberIds: [],
      gmPasswordHash: hashPassword(gmPassword),
      playerNotes: {}, sharedNote: { text: '', updatedBy: null, updatedByName: '', updatedAt: null } };
    mapServer.ensureCode(c, state.campaigns.map(x => x.code).filter(Boolean));
    state.campaigns.push(c); await saveSoon();
    return send(res, 200, { id: c.id, code: c.code, gmPasswordSet: true });
  }
  // ---------- Anotações da campanha: privada + em conjunto ----------
  // Privada: só o dono vê/edita (nem outro jogador, nem o mestre, nem o
  // ADM — a resposta só traz a anotação de quem pediu). Em conjunto:
  // todos da campanha veem/editam, com autor e horário da última edição.
  if (p === '/api/campaign-notes' && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    camp.playerNotes = camp.playerNotes || {};
    camp.sharedNote = camp.sharedNote || { text: '', updatedBy: null, updatedByName: '', updatedAt: null };
    const mine = camp.playerNotes[me.id] || { text: '', updatedAt: null };
    return send(res, 200, {
      private: { text: mine.text || '', updatedAt: mine.updatedAt || null },
      shared: { text: camp.sharedNote.text || '',
        updatedByName: camp.sharedNote.updatedByName || '',
        updatedAt: camp.sharedNote.updatedAt || null } });
  }
  if (p === '/api/campaign-notes' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const text = String(body.text || '').slice(0, 20000);
    const at = new Date().toISOString();
    camp.playerNotes = camp.playerNotes || {};
    camp.sharedNote = camp.sharedNote || { text: '', updatedBy: null, updatedByName: '', updatedAt: null };
    if (body.kind === 'private') {
      camp.playerNotes[me.id] = { text, updatedAt: at };
      await saveSoon();
      return send(res, 200, { ok: true, kind: 'private', updatedAt: at });
    }
    if (body.kind === 'shared') {
      camp.sharedNote = { text, updatedBy: me.id, updatedByName: me.username, updatedAt: at };
      await saveSoon();
      return send(res, 200, { ok: true, kind: 'shared', updatedAt: at, updatedByName: me.username });
    }
    return send(res, 400, { error: 'Tipo de anotação inválido.' });
  }
  // ---------- World Building da campanha ----------
  // Mundo, deuses, lugares e personagens conhecidos. Jogador lê o
  // publicado; só o dono/admin cria/modifica/apaga, e tópico oculto
  // (rascunho) nunca sai do servidor pra jogador.
  if (p === '/api/world' && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    return send(res, 200, worldServer.view(camp, me));
  }
  if (p === '/api/world' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    if (!worldServer.isOwner(camp, me)) return send(res, 403, { error: 'Só o mestre modifica o World Building.' });
    const previousImageIds = worldServer.ensureWorld(camp).worldTopics.map(t => t.imageId).filter(Boolean);
    // imageId arbitrário não libera imagem privada de outra pessoa:
    // só fica se o mestre já pode ver a imagem; senão mantém a atual
    // (update) ou fica sem imagem (create).
    if (body.imageId) {
      const kept = await keepImageRef(body.imageId, me);
      if (!kept) {
        const existingTopic = camp.worldTopics.find(t => t.id === body.id);
        body = Object.assign({}, body, { imageId: existingTopic ? existingTopic.imageId || '' : '' });
      }
    }
    const r = worldServer.action(camp, body);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon();
    for (const imageId of previousImageIds) cleanupImage(imageId);
    return send(res, 200, r);
  }
  if (p === '/api/world-image' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    if (!worldServer.isOwner(camp, me)) return send(res, 403, { error: 'Só o mestre coloca imagem no World Building.' });
    const decoded = body.image && decodeDataUrl(body.image.dataUrl);
    if (!decoded || String(body.image.dataUrl).length > 2500000) {
      return send(res, 400, { error: 'Imagem inválida ou grande demais.' });
    }
    const parsed = mapAi.parseImageSize(decoded.buffer) || {};
    const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
      w: body.image.w || parsed.w || 1200, h: body.image.h || parsed.h || 800,
      name: body.image.name || 'World Building', ownerId: me.id, source: 'world' });
    return send(res, 200, { imageId: ref.id });
  }
  // ---------- Campanha viva (levas A/B/C) ----------
  if (p === '/api/campaign-plus' && req.method === 'GET') {
    const camp = state.campaigns.find(c =>
      c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const v = campaignPlus.view(camp, me, state);
    if (v.error) return send(res, v.code || 403, { error: v.error });
    return send(res, 200, v);
  }
  if (p === '/api/campaign-plus' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp) return send(res, 404, { error: 'Campanha não encontrada.' });
    // Resgatar convite é de quem ainda não está na campanha.
    if (body.action !== 'invite.redeem' && !mapServer.canAccess(camp, me)) {
      return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    }
    const r = campaignPlus.action(camp, me, body, state);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon();
    leva3.broadcast('campaign', { campaignId: camp.id });
    // Push de verdade (site fechado) nos momentos que importam;
    // falha de push nunca derruba a ação já salva.
    if (['presetApply', 'preset.apply', 'journal.publish'].includes(body.action)) {
      campaignPlus.plus.sendPush(camp, campaignPlus.ctxOf(state),
        { title: camp.name, body: body.action === 'journal.publish'
            ? 'Recap de sessão publicado 📓' : 'A mesa começou 🎲',
          url: '/' }, {}).then(() => saveSoon()).catch(() => {});
    }
    return send(res, 200, r);
  }
  // ---------- Apresentar imagem pra mesa (pop-up) ----------
  // Mestre: upload ou qualquer imagem salva que ele pode ver (NPC,
  // lugar/world, monstro, mapa, handout, ficha do grupo). Jogador:
  // só a imagem do PRÓPRIO personagem ligado a esta campanha — posse
  // conferida aqui, nunca só escondendo botão. Todos da campanha
  // recebem e fecham/minimizam na própria tela (local). Tirar do ar:
  // quem enviou ou o mestre.
  if (p === '/api/present' && req.method === 'GET') {
    const presentations = state.campaigns
      .filter(camp => camp.presented && mapServer.canAccess(camp, me))
      .map(camp => ({ id: camp.presented.id, campaignId: camp.id, campaignName: camp.name,
        isOwner: mapServer.isOwner(camp, me),
        canClear: mapServer.isOwner(camp, me) || camp.presented.senderId === me.id,
        senderName: camp.presented.byName || '', kind: camp.presented.kind || '',
        imageId: camp.presented.imageId,
        title: camp.presented.title || '', caption: camp.presented.caption || '',
        at: camp.presented.at }));
    return send(res, 200, { presentations });
  }
  if (p === '/api/present' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const owner = mapServer.isOwner(camp, me);
    const previous = camp.presented || null;
    if (body.action === 'clear') {
      if (previous && !owner && previous.senderId !== me.id) {
        return send(res, 403, { error: 'Só quem enviou ou o mestre tira esta imagem do ar.' });
      }
      camp.presented = null;
      await saveSoon(); leva3.broadcast('present', { campaignId: camp.id });
      if (previous && previous.uploaded) cleanupImage(previous.imageId);
      return send(res, 200, { ok: true, cleared: true });
    }
    let imageId = '', uploaded = false, kind = 'image';
    let title = String(body.title || '').slice(0, 120);
    let caption = String(body.caption || '').slice(0, 500);
    const charCaption = c => [c.className, c.subclass, c.level ? 'nível ' + c.level : '',
      c.species].filter(Boolean).join(' · ');
    if (body.characterId != null && body.characterId !== '') {
      // Personagem ligado: dono apresenta o seu; mestre, o do grupo.
      const ch = state.characters.find(c => c.id === Number(body.characterId) &&
        (c.campaignIds || []).includes(camp.id));
      if (!ch || (!owner && ch.ownerId !== me.id)) {
        return send(res, 403, { error: 'Você só pode mostrar a imagem do seu personagem ligado a esta campanha.' });
      }
      if (!ch.portraitId && ch.portrait) await migratePortrait(ch);
      if (!ch.portraitId) return send(res, 400, { error: 'Este personagem ainda não tem foto pra mostrar.' });
      imageId = ch.portraitId; kind = 'character';
      if (!title) title = ch.name || 'Personagem';
      if (!caption) caption = charCaption(ch);
    } else if (body.npcSheetId != null && body.npcSheetId !== '') {
      if (!owner) return send(res, 403, { error: 'Só o mestre apresenta NPC pra mesa.' });
      gmServer.ensureGm(camp);
      const sheet = camp.gmNpcSheets.find(x => x.id === Number(body.npcSheetId));
      if (!sheet) return send(res, 404, { error: 'Ficha de NPC não encontrada.' });
      if (!sheet.portraitId && sheet.portrait) await migratePortrait(sheet);
      if (!sheet.portraitId) return send(res, 400, { error: 'Este NPC ainda não tem imagem pra mostrar.' });
      imageId = sheet.portraitId; kind = 'npc-sheet';
      if (!title) title = sheet.name || 'NPC';
      if (!caption) caption = charCaption(sheet);
    } else if (body.npcId != null && body.npcId !== '') {
      if (!owner) return send(res, 403, { error: 'Só o mestre apresenta NPC pra mesa.' });
      gmServer.ensureGm(camp);
      const npc = camp.gmNpcs.find(x => x.id === String(body.npcId));
      if (!npc) return send(res, 404, { error: 'NPC não encontrado.' });
      if (!npc.imageId) return send(res, 400, { error: 'Este NPC ainda não tem imagem pra mostrar.' });
      imageId = npc.imageId; kind = 'npc';
      if (!title) title = npc.name || 'NPC';
      if (!caption) caption = String(npc.publicNotes || '').slice(0, 500);
    } else if (body.image && body.image.dataUrl) {
      if (!owner) return send(res, 403, { error: 'Jogador só mostra a imagem do próprio personagem.' });
      const decoded = decodeDataUrl(body.image.dataUrl);
      if (!decoded || String(body.image.dataUrl).length > 2500000) {
        return send(res, 400, { error: 'Imagem inválida ou grande demais.' });
      }
      const parsed = mapAi.parseImageSize(decoded.buffer) || {};
      const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
        w: body.image.w || parsed.w || 1400, h: body.image.h || parsed.h || 900,
        name: body.image.name || 'Imagem apresentada', ownerId: me.id, source: 'present' });
      imageId = ref.id; uploaded = true; kind = 'upload';
    } else if (/^img_[a-zA-Z0-9_-]{6,64}$/.test(String(body.imageId || ''))) {
      const meta = await imageStore.get(body.imageId);
      if (!meta) return send(res, 404, { error: 'Imagem não encontrada.' });
      if (owner) {
        if (!canSeeImage(Object.assign({ id: body.imageId }, meta), me)) {
          return send(res, 404, { error: 'Imagem não encontrada.' });
        }
      } else {
        // Jogador por imageId: só se for o retrato do personagem dele
        // ligado a ESTA campanha (nada de imagem alheia/oculta).
        const own = state.characters.some(c => c.ownerId === me.id &&
          c.portraitId === body.imageId && (c.campaignIds || []).includes(camp.id));
        if (!own) return send(res, 403, { error: 'Você só pode mostrar a imagem do seu personagem ligado a esta campanha.' });
        kind = 'character';
      }
      imageId = body.imageId;
    } else {
      return send(res, 400, { error: 'Envie uma imagem ou escolha uma já hospedada.' });
    }
    camp.presented = {
      id: 'pr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      imageId, uploaded, kind, senderId: me.id,
      title, caption,
      byName: me.username, at: new Date().toISOString()
    };
    await saveSoon(); leva3.broadcast('present', { campaignId: camp.id });
    if (previous && previous.uploaded && previous.imageId !== imageId) cleanupImage(previous.imageId);
    const pub = Object.assign({}, camp.presented); delete pub.senderId;
    return send(res, 200, { ok: true, presentation: pub });
  }
  // ---------- Leva 2: mesa viva ----------
  // Música sincronizada, tabelas/tesouro, loja, handout privado e
  // sessões. Permissões em leva2-server.js (mestre configura; jogador
  // compra com o próprio ouro, confirma presença e só vê o handout dele).
  if (p === '/api/leva2/live' && req.method === 'GET') {
    const campaigns = state.campaigns.filter(camp => mapServer.canAccess(camp, me))
      .map(camp => leva2Server.live(camp, me));
    return send(res, 200, { campaigns, serverTime: Date.now() });
  }
  if (p === '/api/leva2' && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    return send(res, 200, Object.assign({ campaignName: camp.name },
      leva2Server.view(camp, me, { users: state.users, characters: state.characters })));
  }
  if (p === '/api/leva2' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    let payload = body;
    // Handout com imagem enviada agora: hospeda e passa só a referência.
    if (body.action === 'handout.create' && body.image && body.image.dataUrl) {
      if (!mapServer.isOwner(camp, me)) return send(res, 403, { error: 'Só o mestre envia handout.' });
      const decoded = decodeDataUrl(body.image.dataUrl);
      if (!decoded || String(body.image.dataUrl).length > 2500000) {
        return send(res, 400, { error: 'Imagem inválida ou grande demais.' });
      }
      const parsed = mapAi.parseImageSize(decoded.buffer) || {};
      const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
        w: body.image.w || parsed.w || 1200, h: body.image.h || parsed.h || 900,
        name: body.image.name || 'Handout', ownerId: me.id, source: 'handout' });
      payload = Object.assign({}, body, { imageId: ref.id, uploaded: true });
      delete payload.image;
    } else if (body.action === 'handout.create' && body.imageId) {
      const meta = await imageStore.get(body.imageId);
      if (!meta || !canSeeImage(Object.assign({ id: body.imageId }, meta), me)) {
        return send(res, 404, { error: 'Imagem não encontrada.' });
      }
    }
    const r = leva2Server.action(camp, me, payload,
      { users: state.users, characters: state.characters });
    if (r.error) {
      if (payload.uploaded && payload.imageId) cleanupImage(payload.imageId);
      return send(res, r.code || 400, { error: r.error });
    }
    await saveSoon(); leva3.broadcast('campaign', { campaignId: camp.id });
    if (r.removedImageId) cleanupImage(r.removedImageId);
    return send(res, 200, r);
  }
  if (p === '/api/campaigns/join' && req.method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const joinKey = 'join:' + clientIp(req) + ':' + me.id;
    if (authRateLimited(joinKey, 30)) return send(res, 429, { error: 'Muitas tentativas de entrada. Espere alguns minutos.' });
    const camp = state.campaigns.find(c => { mapServer.ensureCode(c, state.campaigns.filter(x => x !== c).map(x => x.code).filter(Boolean)); return c.code === code; });
    if (!camp) { authRecordAttempt(joinKey); return send(res, 404, { error: 'Código não encontrado. Confira com o mestre.' }); }
    ensureMembership(camp);
    // Já é o mestre ou já está dentro: entra direto, como sempre.
    if (camp.ownerId === me.id || camp.memberIds.includes(me.id)) {
      return send(res, 200, { id: camp.id, name: camp.name, status: 'member' });
    }
    if (camp.bannedMembers.some(b => b.userId === me.id)) {
      authRecordAttempt(joinKey);
      return send(res, 403, { error: 'Você foi banido desta mesa pelo mestre e não pode entrar com o código.' });
    }
    authClearAttempts(joinKey);
    // Pedido novo (ou de novo, depois de recusado): fica aguardando o
    // mestre permitir. Nada da campanha abre antes da aprovação —
    // canAccess só reconhece dono/membro.
    camp.deniedRequests = camp.deniedRequests.filter(r => r.userId !== me.id);
    if (!camp.joinRequests.some(r => r.userId === me.id)) {
      camp.joinRequests.push({ userId: me.id, username: me.username,
        at: new Date().toISOString() });
    }
    await saveSoon(); leva3.broadcast('join', { campaignId: camp.id });
    return send(res, 200, { id: camp.id, name: camp.name, status: 'pending' });
  }
  if (p === '/api/campaigns/join/cancel' && req.method === 'POST') {
    // Jogador desiste do pedido (ou dispensa o aviso de recusado).
    const camp = state.campaigns.find(c => c.id === body.id);
    if (camp) {
      ensureMembership(camp);
      camp.joinRequests = camp.joinRequests.filter(r => r.userId !== me.id);
      camp.deniedRequests = camp.deniedRequests.filter(r => r.userId !== me.id);
      await saveSoon();
    }
    return send(res, 200, { ok: true });
  }
  if (p === '/api/campaigns/code' && req.method === 'POST') {
    // Rotacionar o código de entrada (ex.: vazou): só o mestre da mesa;
    // membros atuais continuam dentro, pedidos pendentes ficam.
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.isOwner(camp, me)) {
      return send(res, 403, { error: 'Só o mestre desta mesa troca o código de entrada.' });
    }
    delete camp.code;
    mapServer.ensureCode(camp, state.campaigns.filter(x => x !== camp).map(x => x.code).filter(Boolean));
    await saveSoon();
    return send(res, 200, { ok: true, code: camp.code });
  }
  if (p === '/api/campaigns/members' && req.method === 'POST') {
    // Só o mestre da mesa (dono; ADM como sempre, discreto) aprova,
    // recusa, bane e desbane — conferido aqui, nunca só escondendo botão.
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.isOwner(camp, me)) {
      return send(res, 403, { error: 'Só o mestre desta mesa decide quem entra.' });
    }
    ensureMembership(camp);
    const targetId = Number(body.userId) || 0;
    const target = state.users.find(u => u.id === targetId);
    const action = String(body.action || '');
    if (action === 'approve') {
      if (!camp.joinRequests.some(r => r.userId === targetId)) {
        return send(res, 404, { error: 'Pedido não encontrado (talvez já decidido).' });
      }
      camp.joinRequests = camp.joinRequests.filter(r => r.userId !== targetId);
      camp.deniedRequests = camp.deniedRequests.filter(r => r.userId !== targetId);
      camp.bannedMembers = camp.bannedMembers.filter(b => b.userId !== targetId);
      if (camp.ownerId !== targetId && !camp.memberIds.includes(targetId)) {
        camp.memberIds.push(targetId);
      }
    } else if (action === 'deny') {
      if (!camp.joinRequests.some(r => r.userId === targetId)) {
        return send(res, 404, { error: 'Pedido não encontrado (talvez já decidido).' });
      }
      camp.joinRequests = camp.joinRequests.filter(r => r.userId !== targetId);
      if (!camp.deniedRequests.some(r => r.userId === targetId)) {
        camp.deniedRequests.push({ userId: targetId,
          username: target ? target.username : '', at: new Date().toISOString() });
      }
    } else if (action === 'ban') {
      // Banir é escondido e exige confirmação digitada: sem escrever
      // "aceitar" o servidor não bane, mesmo com a requisição montada.
      if (String(body.confirmText || '').trim().toLowerCase() !== 'aceitar') {
        return send(res, 400, { error: 'Pra banir, escreva "aceitar" na confirmação.' });
      }
      if (targetId === camp.ownerId) return send(res, 400, { error: 'O mestre da mesa não pode ser banido dela.' });
      if (target && target.isAdmin) return send(res, 400, { error: 'Essa conta não pode ser banida.' });
      camp.memberIds = camp.memberIds.filter(id => id !== targetId);
      camp.joinRequests = camp.joinRequests.filter(r => r.userId !== targetId);
      camp.deniedRequests = camp.deniedRequests.filter(r => r.userId !== targetId);
      if (!camp.bannedMembers.some(b => b.userId === targetId)) {
        camp.bannedMembers.push({ userId: targetId,
          username: target ? target.username : '', at: new Date().toISOString() });
      }
      // As fichas dele desvinculam da mesa na hora.
      state.characters.forEach(ch => {
        if (ch.ownerId === targetId) {
          ch.campaignIds = (ch.campaignIds || []).filter(id => id !== camp.id);
        }
      });
    } else if (action === 'unban') {
      camp.bannedMembers = camp.bannedMembers.filter(b => b.userId !== targetId);
      // Desbanir não coloca dentro: ele pede de novo pelo código e o
      // mestre aprova de novo.
    } else {
      return send(res, 400, { error: 'Ação inválida.' });
    }
    await saveSoon(); leva3.broadcast('join', { campaignId: camp.id });
    return send(res, 200, Object.assign({ ok: true, action,
      memberCount: camp.memberIds.length, pendingCount: camp.joinRequests.length },
      membershipView(camp)));
  }
  if (p === '/api/campaigns/delete' && req.method === 'POST') {
    const camp = state.campaigns.find(x => x.id === body.id);
    if (camp && mapServer.isOwner(camp, me) && camp.ownerId === me.id) {
      gmServer.ensureGm(camp);
      const imageIds = [...new Set([
        ...Object.values(camp.gmMonsterImages),
        ...(camp.gmNpcs || []).map(x => x.imageId),
        ...(camp.gmNpcSheets || []).map(x => x.portraitId),
        ...worldServer.ensureWorld(camp).worldTopics.map(t => t.imageId),
        camp.presented && camp.presented.uploaded ? camp.presented.imageId : null,
        ...leva2Server.ensure(camp).handouts.filter(h => h.uploaded).map(h => h.imageId),
        ...mapServer.ensureChannels(camp).flatMap(ch => [
          ch.image && ch.image.id,
          ...(ch.tokens || []).map(t => t.imageId)
        ])
      ].filter(Boolean))];
      state.campaigns = state.campaigns.filter(x => x.id !== body.id);
      for (const imageId of imageIds) cleanupImage(imageId);
      state.characters.forEach(ch => ch.campaignIds = (ch.campaignIds || []).filter(id => id !== body.id));
    } else if (camp) { // jogador: sair da campanha
      camp.memberIds = (camp.memberIds || []).filter(id => id !== me.id);
      state.characters.forEach(ch => { if (ch.ownerId === me.id) ch.campaignIds = (ch.campaignIds || []).filter(id => id !== body.id); });
    }
    await saveSoon(); return send(res, 200, { ok: true });
  }
  // ---------- Mapa da campanha: canais, ops, imagem hospedada, IA ----------
  if (p === '/api/campaign-map' && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha. Entre com o código do mestre.' });
    if (await migrateLegacyImages(camp)) await saveSoon();
    const out = mapServer.publicMap(camp, me, url.searchParams.get('channelId'),
      url.searchParams.get('since'), url.searchParams.get('channelsVersion'),
      state.characters);
    if (!out.unchanged) {
      out.characters = state.characters
        .filter(ch => (ch.campaignIds || []).includes(camp.id))
        .map(ch => { const o = state.users.find(u => u.id === ch.ownerId);
          return { id: ch.id, name: ch.name, hpCurrent: ch.hpCurrent, hpMax: ch.hpMax,
            ownerName: o ? socialServer.shownName(o) : '',
            ownerNickStyle: o ? socialServer.nickStyleOf(o) : '',
            mine: ch.ownerId === me.id }; });
    }
    return send(res, 200, out);
  }
  if (p === '/api/campaign-map/token-sheet' && req.method === 'GET') {
    // Tocar no token abre a ficha — permissão conferida aqui, no servidor:
    // jogador só a própria e as reveladas; mestre/admin qualquer uma.
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const channel = mapServer.visibleChannel(camp, me, url.searchParams.get('channelId'));
    const token = (channel.tokens || []).find(t => t.id === url.searchParams.get('tokenId'));
    const owner = mapServer.isOwner(camp, me);
    if (!token || (token.hidden && !owner)) return send(res, 404, { error: 'Token não encontrado.' });
    // PV exato de NPC/monstro não revelado não sai pra jogador (nem
    // pelo resumo do token); token de personagem mantém, como no mapa.
    const linkedChar = token.charId
      ? state.characters.find(c => c.id === token.charId) : null;
    const showHp = owner || token.revealed || !!linkedChar;
    const summary = { kind: 'free', name: token.name, icon: token.icon || '',
      hp: showHp ? token.hp : null, hpMax: showHp ? token.hpMax : null,
      revealed: !!token.revealed };
    if (token.charId) {
      const ch = state.characters.find(c => c.id === token.charId);
      if (!ch) return send(res, 200, summary);
      const o = state.users.find(u => u.id === ch.ownerId);
      if (owner || ch.ownerId === me.id) {
        // Ficha filtrada (sheetView): pro mestre, a ficha do ADM parece
        // uma ficha comum — sem controle discreto nem marca dele.
        return send(res, 200, { kind: 'character', mine: ch.ownerId === me.id,
          character: sheetView(ch, me) });
      }
      return send(res, 200, Object.assign(summary, { kind: 'character',
        ownerName: o ? socialServer.shownName(o) : '',
        ownerNickStyle: o ? socialServer.nickStyleOf(o) : '',
        className: ch.className, level: ch.level }));
    }
    if (token.npcSheetId) {
      gmServer.ensureGm(camp);
      const sheet = (camp.gmNpcSheets || []).find(x => x.id === token.npcSheetId);
      // Ficha completa de NPC é só do mestre: jogador vê só o resumo do token.
      if (sheet && owner) return send(res, 200, { kind: 'npc-sheet',
        character: npcSheetView(camp, sheet) });
      return send(res, 200, summary);
    }
    if (token.npcId) {
      gmServer.ensureGm(camp);
      const npc = (camp.gmNpcs || []).find(n => n.id === token.npcId);
      if (npc && owner) return send(res, 200, { kind: 'npc', npc });
      if (npc && (npc.revealed || token.revealed)) {
        return send(res, 200, { kind: 'npc-revealed', name: npc.name,
          description: npc.publicNotes || '',
          status: npc.hpCurrent <= 0 ? 'caído' : npc.hpCurrent < npc.hpMax ? 'ferido' : 'ileso',
          hp: token.hp, hpMax: token.hpMax });
      }
      return send(res, 200, summary);
    }
    if (token.monsterEn && (owner || token.revealed)) {
      return send(res, 200, { kind: 'monster', monsterEn: token.monsterEn,
        name: token.name, hp: showHp ? token.hp : null, hpMax: showHp ? token.hpMax : null, revealed: !!token.revealed,
        imageId: token.imageId || '' });
    }
    return send(res, 200, summary);
  }
  if (p === '/api/campaign-map/ops' && req.method === 'POST') {
    const opsCamp = state.campaigns.find(c => c.id === body.campaignId);
    if (opsCamp && mapServer.isSpectator(opsCamp, me)) {
      return send(res, 403, { error: 'Espectador só assiste: não mexe no mapa.' });
    }
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const r = mapServer.applyOps(camp, me, body.ops, state.characters, body.channelId);
    if (r.applied > 0) { await saveSoon(); leva3.broadcast('map', { campaignId: camp.id, channelId: r.channelId }); }
    return send(res, 200, r);
  }
  if (p === '/api/campaign-map/channels' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const r = mapServer.channelAction(camp, me, body.action, body.channelId, body.name);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon(); leva3.broadcast('map', { campaignId: camp.id });
    if (r.removedImageId) cleanupImage(r.removedImageId);
    return send(res, 200, r);
  }
  if (p === '/api/campaign-map/image' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    if (!mapServer.isOwner(camp, me)) return send(res, 403, { error: 'Só o mestre da mesa troca a imagem do mapa.' });
    let ref = null;
    if (body.imageId) {
      // Usar uma imagem já hospedada (ex.: prévia gerada por IA).
      const meta = await imageStore.get(body.imageId);
      if (!meta || !canSeeImage(Object.assign({ id: body.imageId }, meta), me)) {
        return send(res, 404, { error: 'Imagem não encontrada.' });
      }
      ref = { id: body.imageId, w: meta.w, h: meta.h, name: meta.name,
        bytes: meta.buffer.length, mime: meta.mime, source: meta.source || 'ai' };
    } else if (body.image) {
      const decoded = decodeDataUrl(body.image.dataUrl);
      if (!decoded) return send(res, 400, { error: 'Imagem inválida (use WebP, JPEG ou PNG).' });
      if (String(body.image.dataUrl).length > mapServer.LIMITS.imageChars) {
        return send(res, 413, { error: 'Imagem grande demais mesmo comprimida. Tente uma menor.' });
      }
      ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
        w: body.image.w, h: body.image.h, name: body.image.name,
        ownerId: me.id, source: 'upload' });
    } // body.image null/ausente e sem imageId = remover a imagem do canal
    const r = mapServer.setImageRef(camp, me, body.channelId, ref);
    if (r.error) { if (ref && body.image) cleanupImage(ref.id); return send(res, r.code || 400, { error: r.error }); }
    await saveSoon();
    if (r.previousImageId && r.previousImageId !== (ref && ref.id)) cleanupImage(r.previousImageId);
    return send(res, 200, Object.assign(r, {
      image: r.image ? Object.assign({}, r.image, { url: '/api/map-image/' + r.image.id }) : null }));
  }
  if (p === '/api/campaign-map/generate' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    if (!mapServer.isOwner(camp, me)) return send(res, 403, { error: 'Só o mestre da mesa gera mapa com IA.' });
    try {
      const img = await mapAi.generateMapImage({ description: body.description, style: body.style });
      const ref = await imageStore.put({ buffer: img.buffer, mime: img.mime,
        w: img.w, h: img.h, name: 'Mapa IA · ' + (body.style || 'masmorra'),
        ownerId: me.id, source: 'ai' });
      return send(res, 200, { imageId: ref.id, url: '/api/map-image/' + ref.id,
        w: ref.w, h: ref.h, bytes: ref.bytes, provider: img.provider });
    } catch (e) {
      return send(res, 502, { error: e.message || 'Falha ao gerar o mapa com IA. Tente de novo.' });
    }
  }
  // Imagem hospedada do mapa: bytes fora do estado, cache forte no celular
  // (id único por upload => immutable) e ETag para revalidar barato.
  if ((p.startsWith('/api/map-image/') || p.startsWith('/api/image/')) && (req.method === 'GET' || req.method === 'HEAD')) {
    let imageId = '';
    try { imageId = decodeURIComponent(p.slice(p.lastIndexOf('/') + 1)); }
    catch (e) { return send(res, 404, { error: 'Imagem não encontrada.' }); }
    const meta = await imageStore.get(imageId);
    if (!meta || !canSeeImage(Object.assign({ id: imageId }, meta), me)) {
      return send(res, 404, { error: 'Imagem não encontrada.' });
    }
    const etag = '"' + meta.etag + '"';
    const headers = { 'Content-Type': meta.mime, ETag: etag,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'Content-Length': meta.buffer.length };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    return res.end(req.method === 'HEAD' ? undefined : meta.buffer);
  }
  if (p === '/api/link' && req.method === 'POST') {
    const ch = state.characters.find(x => x.id === body.characterId && x.ownerId === me.id);
    const camp = state.campaigns.find(x => x.id === body.campaignId && mapServer.canAccess(x, me));
    if (!ch || !camp) return send(res, 404, { error: 'Não encontrado.' });
    ch.campaignIds = ch.campaignIds || [];
    if (body.link === false) ch.campaignIds = ch.campaignIds.filter(id => id !== camp.id);
    else if (!ch.campaignIds.includes(camp.id)) ch.campaignIds.push(camp.id);
    await saveSoon(); return send(res, 200, { ok: true });
  }
  // ---------- Escudo do mestre: segredos por campanha ----------
  // Filtro no servidor: segredo só sai para dono/admin da campanha, e com
  // a senha do escudo definida, só depois de desbloquear (fica aberto
  // enquanto usar o site; tranca após 1 hora sem mexer em nada).
  // Jogador comum só recebe o revelado (filtrado) e o pedido de
  // iniciativa dos próprios personagens.
  if (p === '/api/gm/encounter' && req.method === 'GET') {
    const mine = state.campaigns.filter(c => mapServer.canAccess(c, me));
    return send(res, 200, { requests: gmServer.pendingRequests(mine, me) });
  }
  if (p.startsWith('/api/gm')) {
    const campId = req.method === 'GET'
      ? parseInt(url.searchParams.get('campaignId') || '0', 10) : body.campaignId;
    const camp = state.campaigns.find(c => c.id === campId);
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    if (p === '/api/gm/revealed' && req.method === 'GET') {
      return send(res, 200, gmServer.revealedView(camp));
    }
    if (p === '/api/gm/encounter/roll' && req.method === 'POST') {
      state.characters.forEach(c => { migrateMagicEquipment(c); applySpellStats(c); applyFeatEffects(c); });
      const r = gmServer.answerEncounter(camp, state.characters, state.users, me,
        body.characterId, charId => sheetD20ForId(charId, me.id));
      if (r.error) return send(res, r.code || 400, { error: r.error });
      const reqRoll = r.request;
      pushRoll({ id: state.seq++, ownerId: me.id, campaignId: camp.id,
        characterName: reqRoll.characterName, label: 'Iniciativa',
        detail: 'd20 [' + reqRoll.die + ']' +
          (reqRoll.bonus ? (reqRoll.bonus > 0 ? '+' : '') + reqRoll.bonus : ''),
        total: reqRoll.total, at: new Date().toISOString() });
      await saveSoon();
      return send(res, 200, { request: { characterId: reqRoll.characterId,
        characterName: reqRoll.characterName, ownerName: reqRoll.ownerName,
        bonus: reqRoll.bonus, status: reqRoll.status, die: reqRoll.die,
        total: reqRoll.total, at: reqRoll.at } });
    }
    if (!gmServer.isGm(camp, me)) return send(res, 403, { error: 'Só o mestre/admin abre o escudo desta campanha.' });
    if (p === '/api/gm/unlock' && req.method === 'POST') {
      if (!camp.gmPasswordHash || me.isAdmin) {
        return send(res, 200, { ok: true, token: gmNewUnlock(camp, me), expiresIn: GM_UNLOCK_MS });
      }
      const key = me.id + ':' + camp.id;
      const now = Date.now();
      const tries = (gmUnlockAttempts.get(key) || []).filter(t => now - t < 5 * 60 * 1000);
      if (tries.length >= 10) {
        return send(res, 429, { error: 'Muitas tentativas. Espere alguns minutos.' });
      }
      if (!checkPassword(String(body.password || ''), camp.gmPasswordHash)) {
        tries.push(now); gmUnlockAttempts.set(key, tries);
        return send(res, 401, { error: 'Senha do escudo incorreta.', locked: true });
      }
      gmUnlockAttempts.delete(key);
      return send(res, 200, { ok: true, token: gmNewUnlock(camp, me), expiresIn: GM_UNLOCK_MS });
    }
    const gmToken = req.method === 'GET' ? url.searchParams.get('gmToken') : body.gmToken;
    if (gmShieldLocked(camp, me, gmToken)) {
      return send(res, 423, { error: 'Escudo protegido por senha.', locked: true,
        passwordSet: true, campaignName: camp.name });
    }
    if (p === '/api/gm' && req.method === 'GET') {
      state.characters.forEach(c => { migrateMagicEquipment(c); applySpellStats(c); applyFeatEffects(c); });
      return send(res, 200, gmServer.gmView(camp, state.characters, state.users));
    }
    if (req.method === 'POST') {
      let r = null;
      if (p === '/api/gm/password') {
        // Definir/trocar/remover a senha do escudo (já desbloqueado aqui).
        if (body.action === 'remove') {
          camp.gmPasswordHash = null;
          for (const [t, u] of gmUnlocks) if (u.campaignId === camp.id) gmUnlocks.delete(t);
          await saveSoon();
          return send(res, 200, { ok: true, passwordSet: false });
        }
        const pw = String(body.password || '');
        if (pw.length < 4) return send(res, 400, { error: 'Senha do escudo com pelo menos 4 caracteres.' });
        camp.gmPasswordHash = hashPassword(pw);
        // Senha nova revoga os desbloqueios antigos (quem estava com o
        // escudo aberto pela senha velha precisa desbloquear de novo);
        // o token novo de quem trocou é emitido logo abaixo.
        for (const [t, u] of gmUnlocks) if (u.campaignId === camp.id) gmUnlocks.delete(t);
        await saveSoon();
        return send(res, 200, { ok: true, passwordSet: true,
          token: gmNewUnlock(camp, me), expiresIn: GM_UNLOCK_MS });
      } else if (p === '/api/gm/notes') {
        r = body.action ? gmServer.noteAction(camp, body.action, body.id)
          : gmServer.saveNote(camp, body.note || body);
      } else if (p === '/api/gm/npcs' && body.action === 'image') {
        // Imagem do NPC simplificado (escudo desbloqueado): vale pro
        // cartão, pro token e pro botão 📣 apresentar. Remover volta
        // ao ícone; apresentar depois usa a imagem salva.
        gmServer.ensureGm(camp);
        const npc = camp.gmNpcs.find(x => x.id === String(body.id || ''));
        if (!npc) return send(res, 404, { error: 'NPC não encontrado.' });
        const previousId = npc.imageId || '';
        let imageId = '';
        if (body.image) {
          const decoded = decodeDataUrl(body.image.dataUrl);
          if (!decoded) return send(res, 400, { error: 'Imagem inválida (use WebP, JPEG ou PNG).' });
          if (String(body.image.dataUrl).length > 600000) {
            return send(res, 413, { error: 'Imagem grande demais mesmo comprimida. Tente uma menor.' });
          }
          const parsed = mapAi.parseImageSize(decoded.buffer) || {};
          const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
            w: body.image.w || parsed.w || 512, h: body.image.h || parsed.h || 512,
            name: body.image.name || ('NPC ' + npc.name),
            ownerId: me.id, source: 'npc' });
          imageId = ref.id;
        }
        npc.imageId = imageId;
        npc.updatedAt = new Date().toISOString();
        let updatedTokens = 0;
        for (const ch of mapServer.ensureChannels(camp)) {
          let touched = false;
          for (const token of ch.tokens || []) {
            if (token.npcId === npc.id && token.imageId !== imageId) {
              token.imageId = imageId; updatedTokens++; touched = true;
            }
          }
          if (touched) { ch.version++; ch.updatedAt = Date.now(); }
        }
        await saveSoon();
        if (previousId && previousId !== imageId) cleanupImage(previousId);
        return send(res, 200, { ok: true, id: npc.id, imageId, updatedTokens });
      } else if (p === '/api/gm/npcs') {
        const previousNpc = body.action === 'delete'
          ? (gmServer.ensureGm(camp), camp.gmNpcs.find(x => x.id === String(body.id || ''))) : null;
        r = body.action ? gmServer.npcAction(camp, body.action, body.id, body.amount)
          : gmServer.saveNpc(camp, body.npc || body);
        if (previousNpc && previousNpc.imageId && !r.error) cleanupImage(previousNpc.imageId);
      } else if (p === '/api/gm/monster-token') {
        // Bestiário: só o mestre (escudo desbloqueado) coloca monstro no mapa.
        const t = body.token || {};
        const qty = Math.max(1, Math.min(20, parseInt(body.qty, 10) || 1));
        const channel = mapServer.visibleChannel(camp, me, body.channelId || camp.activeChannelId);
        const cell = (channel.grid && channel.grid.cell) || 70;
        const ops = [];
        for (let i = 0; i < qty; i++) {
          ops.push({ type: 'token.add', token: {
            id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + i,
            name: String(t.name || 'Monstro').slice(0, 40) + (qty > 1 ? ' ' + (i + 1) : ''),
            x: cell * (2 + (i % 5) * 2), y: cell * (2 + Math.floor(i / 5) * 2),
            size: [1, 2, 3].includes(Number(t.size)) ? Number(t.size) : 1,
            color: String(t.color || '#7b2d8b'), icon: String(t.icon || '').slice(0, 8),
            charId: null, hp: t.hp, hpMax: t.hpMax,
            monsterEn: String(t.monsterEn || '').slice(0, 80),
            imageId: (gmServer.ensureGm(camp), t.npcSheetId
              ? ((camp.gmNpcSheets.find(x => x.id === Number(t.npcSheetId)) || {}).portraitId || '')
              : t.npcId
              ? ((camp.gmNpcs.find(x => x.id === String(t.npcId)) || {}).imageId || '')
              : camp.gmMonsterImages[String(t.monsterEn || '').slice(0, 80)] || ''),
            npcId: String(t.npcId || '').slice(0, 40),
            npcSheetId: t.npcSheetId ? Number(t.npcSheetId) || null : null,
            revealed: !!t.revealed,
            hidden: !!t.hidden, locked: false } });
        }
        const applied = mapServer.applyOps(camp, me, ops, state.characters, channel.id);
        r = { ok: true, applied: applied.applied, rejected: applied.rejected,
          channelId: channel.id, channelName: channel.name };
      } else if (p === '/api/gm/monster-image') {
        // Imagem personalizada do monstro (por campanha): só o mestre,
        // com o Escudo desbloqueado. Vale pro bestiário e pra todos os
        // tokens desse monstro, inclusive os que já estão no mapa.
        gmServer.ensureGm(camp);
        const monsterEn = String(body.monsterEn || '').trim().slice(0, 80);
        if (!monsterEn) return send(res, 400, { error: 'Monstro não informado.' });
        const previousId = camp.gmMonsterImages[monsterEn] || '';
        let imageId = '';
        if (body.image) {
          const decoded = decodeDataUrl(body.image.dataUrl);
          if (!decoded) return send(res, 400, { error: 'Imagem inválida (use WebP, JPEG ou PNG).' });
          if (String(body.image.dataUrl).length > 600000) {
            return send(res, 413, { error: 'Imagem grande demais mesmo comprimida. Tente uma menor.' });
          }
          const parsed = mapAi.parseImageSize(decoded.buffer) || {};
          const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
            w: body.image.w || parsed.w || 512, h: body.image.h || parsed.h || 512,
            name: body.image.name || ('Token de ' + monsterEn),
            ownerId: me.id, source: 'monster-token' });
          imageId = ref.id;
          camp.gmMonsterImages[monsterEn] = imageId;
        } else {
          delete camp.gmMonsterImages[monsterEn];
        }
        let updatedTokens = 0;
        for (const ch of mapServer.ensureChannels(camp)) {
          let touched = false;
          for (const token of ch.tokens || []) {
            if (token.monsterEn === monsterEn && token.imageId !== imageId) {
              token.imageId = imageId;
              updatedTokens++;
              touched = true;
            }
          }
          if (touched) { ch.version++; ch.updatedAt = Date.now(); }
        }
        await saveSoon();
        if (previousId && previousId !== imageId) cleanupImage(previousId);
        return send(res, 200, { ok: true, monsterEn, imageId,
          imageUrl: imageId ? '/api/image/' + imageId : '', updatedTokens });
      } else if (p === '/api/gm/npc-sheets') {
        // Pasta de fichas de NPC (completas, iguais às de jogador): moram
        // na campanha, sem limite e fora do limite de 5 da conta. Só o
        // mestre/admin com escudo desbloqueado chega aqui (filtro acima).
        gmServer.ensureGm(camp);
        const action = body.action || (body.id ? 'update' : 'create');
        if (action === 'create') {
          const d = body.data || {};
          if (!String(d.name || '').trim()) return send(res, 400, { error: 'Nome obrigatório.' });
          const sheet = Object.assign({ id: state.seq++, ownerId: me.id },
            sanitizeChar(d), { createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString() });
          if (sheet.portraitId) sheet.portraitId = await keepImageRef(sheet.portraitId, me);
          camp.gmNpcSheets.push(sheet);
          await migratePortrait(sheet);
          await saveSoon();
          return send(res, 200, { ok: true, id: sheet.id,
            character: npcSheetView(camp, sheet) });
        }
        const sheet = camp.gmNpcSheets.find(x => x.id === Number(body.id));
        if (!sheet) return send(res, 404, { error: 'Ficha de NPC não encontrada.' });
        if (action === 'delete') {
          camp.gmNpcSheets = camp.gmNpcSheets.filter(x => x.id !== sheet.id);
          await saveSoon();
          if (sheet.portraitId) cleanupImage(sheet.portraitId);
          return send(res, 200, { ok: true });
        }
        if (action === 'portrait') {
          const pr = await setSheetPortrait(sheet, me, body.image || null);
          if (pr.error) return send(res, pr.code || 400, { error: pr.error });
          // Token já no mapa acompanha o retrato novo da ficha.
          for (const ch of mapServer.ensureChannels(camp)) {
            let touched = false;
            for (const token of ch.tokens || []) {
              if (token.npcSheetId === sheet.id && token.imageId !== pr.portraitId) {
                token.imageId = pr.portraitId; touched = true;
              }
            }
            if (touched) { ch.version++; ch.updatedAt = Date.now(); }
          }
          await saveSoon();
          if (pr.previousId && pr.previousId !== pr.portraitId) cleanupImage(pr.previousId);
          delete pr.previousId;
          return send(res, 200, pr);
        }
        if (action === 'levelup' || action === 'rest') {
          const lr = action === 'levelup' ? applyLevelUp(sheet, body.mode)
            : applyRest(sheet, body.kind, body.hitDice);
          if (lr.error) return send(res, lr.code || 400, { error: lr.error });
          sheet.updatedAt = new Date().toISOString();
          await saveSoon();
          return send(res, 200, Object.assign({}, lr,
            { character: npcSheetView(camp, sheet) }));
        }
        // update: salvar a ficha completa editada na janela
        const oldPortraitId = sheet.portraitId;
        const keep = { id: sheet.id, ownerId: sheet.ownerId, createdAt: sheet.createdAt };
        Object.assign(sheet, sanitizeChar(body.data || {}), keep,
          { updatedAt: new Date().toISOString() });
        if (sheet.portraitId && sheet.portraitId !== oldPortraitId) {
          sheet.portraitId = (await keepImageRef(sheet.portraitId, me)) || oldPortraitId || '';
        }
        if (sheet.portrait && await migratePortrait(sheet) &&
            oldPortraitId && oldPortraitId !== sheet.portraitId) {
          cleanupImage(oldPortraitId);
        }
        await saveSoon();
        return send(res, 200, { ok: true, id: sheet.id,
          portraitId: sheet.portraitId || '',
          character: npcSheetView(camp, sheet) });
      } else if (p === '/api/gm/encounters') {
        // Montador de encontro (orçamento de XP 2024): salvar/apagar e
        // colocar em cena (tokens + iniciativa). Só chega aqui dono/
        // admin com o escudo desbloqueado (filtro acima); o XP é
        // recalculado no servidor pelo ND de cada monstro.
        if (body.action === 'deploy') {
          r = gmServer.deployEncounter(camp, me, state.characters, body,
            () => 1 + Math.floor(Math.random() * 20));
        } else if (body.action) {
          r = gmServer.encounterAction(camp, body.action, body.id);
        } else {
          r = gmServer.saveEncounter(camp, body.encounter || body);
        }
      } else if (p === '/api/gm/party') {
        r = gmServer.partyAction(camp, state.characters, body);
      } else if (p === '/api/gm/initiative') {
        const rollD20 = charId => sheetD20ForId(charId);
        if (body.action === 'startEncounter') {
          state.characters.forEach(c => { migrateMagicEquipment(c); applySpellStats(c); applyFeatEffects(c); });
          r = gmServer.startEncounter(camp, state.characters, state.users, body, rollD20);
        } else if (body.action === 'rollRemaining') {
          r = gmServer.rollRemaining(camp, rollD20);
        } else if (body.action === 'cancelEncounter') {
          r = gmServer.cancelEncounter(camp);
        } else {
          r = gmServer.initiativeAction(camp, state.characters, state.users, body, rollD20);
        }
        if (r && !r.error) {
          // Iniciativas roladas pelo servidor entram no feed da campanha.
          for (const fr of r.feedRolls || []) {
            pushRoll({ id: state.seq++, ownerId: fr.ownerId, campaignId: camp.id,
              characterName: fr.characterName, label: 'Iniciativa',
              detail: 'd20 [' + fr.die + ']' +
                (fr.bonus ? (fr.bonus > 0 ? '+' : '') + fr.bonus : ''),
              total: fr.total, at: new Date().toISOString() });
          }
          delete r.feedRolls;
          // Postar a iniciativa também cai no feed/histórico dos jogadores.
          if (body.action === 'post' && r.feedDetail) {
            pushRoll({ id: state.seq++, ownerId: me.id, campaignId: camp.id,
              characterName: 'Mestre', label: '⚔ Iniciativa postada',
              detail: r.feedDetail, total: r.feedTotal, at: new Date().toISOString() });
            delete r.feedDetail; delete r.feedTotal;
          }
        }
      } else if (p === '/api/gm/roll') {
        // Rolagem secreta: mesmo motor de /api/roll, mas guardada na
        // campanha — nunca entra em state.rolls (feed/histórico).
        let result, detail;
        if (body.expr) {
          const expr = String(body.expr).slice(0, 60);
          result = rollExpr(expr);
          if (!result) return send(res, 400, { error: 'Expressão inválida. Ex.: 2d6+3' });
          detail = `${expr} → [${result.dice.join(', ')}]${result.bonus ? (result.bonus > 0 ? '+' : '') + result.bonus : ''}`;
        } else {
          const bonus = parseInt(body.bonus || 0, 10) || 0;
          const dice = [1 + Math.floor(Math.random() * 20)];
          if (body.mode === 'adv' || body.mode === 'dis') dice.push(1 + Math.floor(Math.random() * 20));
          const kept = body.mode === 'adv' ? Math.max(...dice) : body.mode === 'dis' ? Math.min(...dice) : dice[0];
          result = { dice, bonus, total: kept + bonus, kept, crit: kept === 20, fumble: kept === 1 };
          detail = `d20 [${dice.join(', ')}]${bonus ? (bonus > 0 ? '+' : '') + bonus : ''}${result.crit ? ' — CRÍTICO' : result.fumble ? ' — FALHA NATURAL' : ''}`;
        }
        const roll = gmServer.addSecretRoll(camp, {
          label: body.label || 'Rolagem secreta', characterName: body.characterName || me.username,
          detail, total: result.total, crit: result.crit, fumble: result.fumble });
        await saveSoon();
        return send(res, 200, { roll, dice: result.dice, crit: !!result.crit, fumble: !!result.fumble, secret: true });
      }
      if (r) {
        if (r.error) return send(res, r.code || 400, { error: r.error });
        await saveSoon();
        return send(res, 200, r);
      }
    }
    return send(res, 404, { error: 'Rota do mestre não encontrada.' });
  }
  if (p === '/api/roll' && req.method === 'POST') {
    let result, detail;
    if (body.expr) {
      const expr = String(body.expr).slice(0, 60);
      result = rollExpr(expr);
      if (!result) return send(res, 400, { error: 'Expressão inválida. Ex.: 2d6+3' });
      detail = `${expr} → [${result.dice.join(', ')}]${result.bonus ? (result.bonus > 0 ? '+' : '') + result.bonus : ''}`;
    } else {
      let bonus = parseInt(body.bonus, 10) || 0;
      // Marca da ficha: o estado vem da ficha salva do dono; o corpo
      // só adianta o liga/desliga recém-tocado (gravação em fila).
      // Expressão (dano/macro/rolador livre) nem passa por aqui.
      const rollChar = (!body.secret && body.characterId != null)
        ? state.characters.find(x => x.id === Number(body.characterId) &&
            x.ownerId === me.id)
        : null;
      const starOn = !!rollChar && isAurelianName(rollChar.name) &&
        (Object.prototype.hasOwnProperty.call(body, 'starMark')
          ? !!body.starMark : !!rollChar.starMark);
      // Arma Sagrada: só ataque com arma corpo a corpo de paladino da
      // Devoção (nível 3+) com o liga/desliga ativo. O cliente manda o
      // bônus da arma já com Golpe Certeiro/exaustão e SEM a Arma
      // Sagrada; o servidor soma o Carisma da ficha salva aqui, uma
      // vez só, e o detalhe/feed mostra o bônus já somado (dado +
      // bônus, sem itemizar). O corpo só adianta o liga/desliga
      // recém-tocado, igual à marca acima; elegibilidade, tipo do
      // ataque (pelo índice na ficha salva) e valor do bônus são
      // conferidos no servidor — ataque à distância, magia, dano,
      // macro e rolador livre ficam de fora.
      let sacredBonus = 0;
      if (body.weaponAttack === true && rollChar &&
          sacredWeaponEligible(rollChar)) {
        const sacredOn = Object.prototype.hasOwnProperty.call(body, 'sacredWeapon')
          ? !!body.sacredWeapon : !!rollChar.sacredWeapon;
        const atkIdx = Number.isInteger(body.attackIndex) ? body.attackIndex : -1;
        const atk = atkIdx >= 0 ? (rollChar.attacks || [])[atkIdx] : null;
        if (sacredOn && atk && attackKindServer(atk) === 'melee') {
          sacredBonus = sacredWeaponBonusFor(rollChar);
          bonus += sacredBonus;
        }
      }
      let dice = [sheetD20(starOn)];
      if (body.mode === 'adv' || body.mode === 'dis') dice.push(sheetD20(starOn));
      let kept = body.mode === 'adv' ? Math.max(...dice) : body.mode === 'dis' ? Math.min(...dice) : dice[0];
      // Controle discreto do admin: vale uma rolagem, sem marca no feed.
      if (me.isAdmin && me.rollControl) {
        if (me.rollControl.kind === 'exact') kept = Math.max(1, Math.min(20, me.rollControl.value));
        else kept = Math.max(kept, Math.max(1, Math.min(20, me.rollControl.value)));
        dice = [kept]; me.rollControl = null;
      }
      // Tag +1d4 (ficha do Aurelian): dado extra somado ao total da
      // rolagem de d20, mostrado no detalhe/feed. Crítico/falha
      // natural continuam sendo só do d20 mantido. Expressões (dano,
      // macros, rolador livre) caem no ramo acima e não recebem.
      const extraD4 = body.plusD4 ? 1 + Math.floor(Math.random() * 4) : 0;
      result = { dice, bonus, extraD4, sacredBonus, total: kept + bonus + extraD4, kept, crit: kept === 20, fumble: kept === 1 };
      detail = `d20 [${dice.join(', ')}]${bonus ? (bonus > 0 ? '+' : '') + bonus : ''}${extraD4 ? ' +1d4 [' + extraD4 + ']' : ''}${result.crit ? ' — CRÍTICO' : result.fumble ? ' — FALHA NATURAL' : ''}`;
    }
    const rollCamp = body.campaignId ? state.campaigns.find(c => c.id === body.campaignId && mapServer.canAccess(c, me)) : null;
    // Rolagem secreta do mestre: só dono/admin da campanha, e fica fora
    // de state.rolls — feed e histórico dos jogadores nunca a recebem.
    if (body.secret) {
      if (!rollCamp || !gmServer.isGm(rollCamp, me)) {
        return send(res, 403, { error: 'Rolagem secreta é só do mestre/admin da campanha.' });
      }
      if (gmShieldLocked(rollCamp, me, body.gmToken)) {
        return send(res, 423, { error: 'Escudo protegido por senha.', locked: true });
      }
      const secretRoll = gmServer.addSecretRoll(rollCamp, {
        label: body.label || 'Rolagem secreta', characterName: body.characterName || me.username,
        detail, total: result.total, crit: result.crit, fumble: result.fumble });
      await saveSoon();
      return send(res, 200, { roll: secretRoll, dice: result.dice, extraD4: result.extraD4 || 0, sacredBonus: result.sacredBonus || 0, crit: !!result.crit, fumble: !!result.fumble, secret: true });
    }
    const roll = { id: state.seq++, ownerId: me.id, campaignId: rollCamp ? rollCamp.id : null, characterName: String(body.characterName || '').slice(0, 80), label: String(body.label || 'Rolagem').slice(0, 80), detail, total: result.total, at: new Date().toISOString() };
    pushRoll(roll); await saveSoon();
    leva3.broadcast('roll', { campaignId: roll.campaignId });
    return send(res, 200, { roll: publicRoll(roll), dice: result.dice, extraD4: result.extraD4 || 0, sacredBonus: result.sacredBonus || 0, crit: !!result.crit, fumble: !!result.fumble });
  }
  if (p === '/api/rolls' && req.method === 'GET') {
    const campId = parseInt(url.searchParams.get('campaignId') || '0', 10);
    const camp = campId ? state.campaigns.find(c => c.id === campId) : null;
    // Feed da campanha é compartilhado entre mestre e jogadores que
    // entraram: rolagens e mensagens de chat intercaladas por horário.
    // ?limit= maior abre o histórico completo (painel usa 100).
    const limit = Math.max(1, Math.min(1000,
      parseInt(url.searchParams.get('limit') || '100', 10) || 100));
    // Sussurro é filtrado aqui, no servidor, pra todo mundo: só as duas
    // pontas recebem — terceiro, mestre e ADM ficam sem a mensagem
    // (nem no feed da campanha, nem no histórico completo, nem em
    // "todas"). Sem campanha escolhida, entra o que é meu + sussurros
    // endereçados a mim.
    const all = camp && mapServer.canAccess(camp, me)
      ? state.rolls.filter(r => r.campaignId === campId && !r.secret && canSeeRoll(r, me))
      : state.rolls.filter(r => !r.secret && canSeeRoll(r, me) &&
          (r.ownerId === me.id || r.whisperToId === me.id) &&
          (!campId || r.campaignId === campId));
    const rolls = all.slice(-limit).reverse().map(publicRoll);
    return send(res, 200, { rolls, total: all.length });
  }
  // Quem dá pra sussurrar nesta campanha: mestre (dono) + membros, com
  // os personagens ligados de cada um pra reconhecer quem é quem. ADM
  // acompanhando de fora não aparece nem como opção; a lista de nomes
  // de NPC (pra falar como NPC) só sai pro dono/admin da campanha.
  if (p === '/api/chat/participants' && req.method === 'GET') {
    const camp = state.campaigns.find(c =>
      c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) {
      return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    }
    const ids = [camp.ownerId, ...(camp.memberIds || [])]
      .filter((id, i, a) => a.indexOf(id) === i);
    const participants = ids.map(id => {
      const u = state.users.find(x => x.id === id);
      if (!u) return null;
      return { username: u.username, nick: socialServer.shownName(u),
        nickStyle: socialServer.nickStyleOf(u), isOwner: id === camp.ownerId,
        mine: id === me.id,
        characters: state.characters
          .filter(ch => ch.ownerId === id && (ch.campaignIds || []).includes(camp.id))
          .map(ch => ch.name) };
    }).filter(Boolean);
    let npcNames = [];
    if (gmServer.isGm(camp, me)) {
      gmServer.ensureGm(camp);
      npcNames = [...camp.gmNpcs.map(n => n.name),
        ...camp.gmNpcSheets.map(s => s.name)]
        .filter((n, i, a) => n && a.indexOf(n) === i).slice(0, 100);
    }
    return send(res, 200, { participants,
      meIsOwner: gmServer.isGm(camp, me),
      meIsParticipant: isCampaignParticipant(camp, me), npcNames });
  }
  // Chat da campanha: só quem está na campanha lê/escreve. A mensagem
  // entra no mesmo fluxo das rolagens, com personagem + usuário.
  // Sussurro (whisperTo = login do destinatário): só remetente e
  // destinatário, os dois participantes de verdade da campanha.
  // Falar como NPC (asNpc + npcName): só dono/admin da campanha.
  if (p === '/api/chat' && req.method === 'POST') {
    const chatCamp = state.campaigns.find(c => c.id === body.campaignId);
    if (chatCamp && mapServer.isSpectator(chatCamp, me)) {
      return send(res, 403, { error: 'Espectador só assiste: não escreve no chat.' });
    }
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp || !mapServer.canAccess(camp, me)) {
      return send(res, 403, { error: 'Só quem está na campanha escreve no chat dela.' });
    }
    const text = String(body.text || '').trim().slice(0, 1000);
    if (!text) return send(res, 400, { error: 'Escreva uma mensagem.' });
    let whisperTo = null;
    const whisperName = String(body.whisperTo || '').trim();
    if (whisperName) {
      if (!isCampaignParticipant(camp, me)) {
        return send(res, 403, { error: 'Sussurro é só entre quem joga nesta campanha (mestre e jogadores dela).' });
      }
      whisperTo = state.users.find(u =>
        u.username.toLowerCase() === whisperName.toLowerCase()) || null;
      if (!whisperTo || !isCampaignParticipant(camp, whisperTo)) {
        return send(res, 404, { error: 'Destinatário não está nesta campanha.' });
      }
      if (whisperTo.id === me.id) {
        return send(res, 400, { error: 'Escolha outra pessoa pra sussurrar.' });
      }
    }
    const asNpc = !!body.asNpc;
    const npcName = String(body.npcName || '').trim().slice(0, 60);
    if (asNpc) {
      if (!gmServer.isGm(camp, me)) {
        return send(res, 403, { error: 'Só o mestre (dono/admin da campanha) fala como NPC.' });
      }
      if (!npcName) return send(res, 400, { error: 'Informe o nome do NPC.' });
    }
    const linked = state.characters.filter(ch => ch.ownerId === me.id &&
      (ch.campaignIds || []).includes(camp.id));
    const named = linked.find(ch => ch.name === body.characterName);
    const characterName = asNpc ? npcName
      : (named ? named.name : (linked[0] ? linked[0].name : ''));
    const msg = { id: state.seq++, kind: 'chat', ownerId: me.id, campaignId: camp.id,
      characterName, username: me.username, text, at: new Date().toISOString(),
      whisperToId: whisperTo ? whisperTo.id : null,
      whisperToName: whisperTo ? whisperTo.username : '',
      asNpc, npcName: asNpc ? npcName : '' };
    pushRoll(msg);
    await saveSoon(); leva3.broadcast('chat', { campaignId: camp.id });
    return send(res, 200, { message: publicRoll(msg) });
  }

  // Conjurar pela ficha: clicar na magia, confirmar e ela cai no chat
  // da campanha como cartão (quem conjurou, nome PT · EN, nível,
  // resumo/detalhe, dano/cura e CD/ataque quando houver), gastando o
  // espaço escolhido — tudo atômico no servidor. Personagem próprio
  // precisa estar ligado à campanha e ser participante dela; ficha
  // completa de NPC é só do mestre, com o Escudo desbloqueado, e a
  // mensagem sai como NPC (sem revelar o login do mestre).
  if (p === '/api/characters/cast-spell' && req.method === 'POST') {
    const camp = state.campaigns.find(c => c.id === body.campaignId);
    if (!camp) return send(res, 404, { error: 'Campanha não encontrada.' });
    const requestId = String(body.requestId || '').slice(0, 80);
    if (requestId) {
      const existing = state.rolls.find(r => r.kind === 'chat' &&
        r.ownerId === me.id && r.campaignId === camp.id &&
        r.castRequestId === requestId);
      if (existing) {
        return send(res, 200, { ok: true, duplicate: true,
          message: publicRoll(existing) });
      }
    }
    let sheet = null, asNpc = false;
    if (body.npcSheetId != null) {
      if (!gmServer.isGm(camp, me)) {
        return send(res, 403, { error: 'Só o mestre conjura pela ficha de NPC.' });
      }
      if (gmShieldLocked(camp, me, body.gmToken)) {
        return send(res, 423, { error: 'Escudo protegido por senha.', locked: true });
      }
      gmServer.ensureGm(camp);
      sheet = camp.gmNpcSheets.find(x => x.id === Number(body.npcSheetId));
      if (!sheet) return send(res, 404, { error: 'Ficha de NPC não encontrada.' });
      asNpc = true;
    } else {
      sheet = state.characters.find(x => x.id === Number(body.characterId) &&
        x.ownerId === me.id);
      if (!sheet) return send(res, 404, { error: 'Personagem não encontrado.' });
      if (!isCampaignParticipant(camp, me)) {
        return send(res, 403, { error: 'Só quem está na campanha conjura no chat dela.' });
      }
      if (!(sheet.campaignIds || []).includes(camp.id)) {
        return send(res, 403, { error: 'Ligue este personagem à campanha antes de conjurar no chat dela.' });
      }
    }
    applyFeatEffects(sheet);
    const spells = Array.isArray(sheet.spells) ? sheet.spells : [];
    let spell = null;
    const wantedId = String(body.spellId || '');
    if (wantedId) spell = spells.find(x => String(x.id || '') === wantedId) || null;
    if (!spell && Number.isInteger(body.spellIndex)) spell = spells[body.spellIndex] || null;
    if (!spell) return send(res, 404, { error: 'Magia não encontrada nesta ficha.' });
    const level = Math.max(0, Math.min(9, parseInt(spell.level, 10) || 0));
    if (level > 0 && spell.prepared === false && !spell.alwaysPrepared) {
      return send(res, 400, { error: spell.name + ' não está preparada. Prepare a magia antes de conjurar.' });
    }
    let slotLevel = null, slotUsed = false, freeUsed = false;
    if (level > 0) {
      if (body.useFree) {
        if (!spell.fromFeat || level !== 1 || spell.freeUsed) {
          return send(res, 400, { error: 'O uso gratuito desta magia não está disponível.' });
        }
        freeUsed = true;
      } else {
        const slots = Array.isArray(sheet.spellSlots) ? sheet.spellSlots : [];
        let slot = null;
        if (Number.isInteger(body.slotIndex)) slot = slots[body.slotIndex] || null;
        if (!slot && body.slotLevel != null) {
          slot = slots.find(x => Number(x.level) === Number(body.slotLevel) &&
            (x.used || 0) < (x.max || 0)) || null;
        }
        if (!slot) {
          return send(res, 400, { error: 'Escolha um espaço de magia disponível pra conjurar ' + spell.name + '.' });
        }
        slotLevel = Math.max(0, Math.min(9, parseInt(slot.level, 10) || 0));
        if (slotLevel < level) {
          return send(res, 400, { error: 'Espaço de ' + slotLevel + 'º nível não conjura magia de ' + level + 'º nível.' });
        }
        if ((slot.used || 0) >= (slot.max || 0)) {
          return send(res, 400, { error: 'Não há espaço de ' + slotLevel + 'º nível disponível.' });
        }
        slot.used = (slot.used || 0) + 1;
        slotUsed = true;
      }
    }
    if (freeUsed) spell.freeUsed = true;
    const info = spellCastInfo(sheet, spell, slotLevel, slotUsed, freeUsed);
    if (info.concentration) sheet.concentration = info.displayName;
    const levelLabel = level === 0 ? 'truque' : 'magia de ' + level + 'º nível';
    const costLabel = level === 0 ? 'sem gastar espaço'
      : freeUsed ? 'uso gratuito do talento, sem gastar espaço'
      : 'espaço de ' + slotLevel + 'º nível gasto';
    const bits = [info.summary, info.detail,
      info.dc != null ? 'CD ' + info.dc + (info.save ? ' de ' + info.save : '') : '',
      info.attackBonus != null ? 'ataque de magia ' + (info.attackBonus >= 0 ? '+' : '') + info.attackBonus : '']
      .filter(Boolean);
    const text = ('✨ ' + sheet.name + ' conjurou ' + info.displayName +
      ' (' + levelLabel + ' · ' + costLabel + ')' +
      (bits.length ? ' — ' + bits.join(' · ') : '')).slice(0, 1000);
    const msg = { id: state.seq++, kind: 'chat', ownerId: me.id,
      campaignId: camp.id, characterName: sheet.name, username: me.username,
      text, spell: info, castRequestId: requestId || undefined,
      at: new Date().toISOString(), whisperToId: null, whisperToName: '',
      asNpc, npcName: asNpc ? sheet.name : '' };
    pushRoll(msg);
    if (asNpc) sheet.updatedAt = new Date().toISOString();
    await saveSoon(); leva3.broadcast('chat', { campaignId: camp.id });
    return send(res, 200, { ok: true, message: publicRoll(msg), spell: info,
      character: { id: sheet.id, spellSlots: sheet.spellSlots || [],
        spells: sheet.spells || [], concentration: sheet.concentration || '' } });
  }
  if (p === '/api/rollcontrol' && req.method === 'POST') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    me.rollControl = body.clear ? null : { kind: body.kind === 'min' ? 'min' : 'exact', value: parseInt(body.value, 10) || 20 };
    await saveSoon(); return send(res, 200, { ok: true, active: !!me.rollControl });
  }
  if (p === '/api/import-pdf' && req.method === 'POST') {
    if (typeof body.base64 !== 'string' || !body.base64) return send(res, 400, { error: 'Arquivo não recebido.' });
    const buf = Buffer.from(body.base64, 'base64');
    const { text, fields } = extractPdfText(buf);
    if (!text && !Object.keys(fields).length) return send(res, 200, { draft: null, warning: 'Não achei texto nesse PDF (pode ser imagem escaneada). Use a criação guiada ou preencha manualmente.' });
    return send(res, 200, { draft: parseSheetText(text, fields), fieldsFound: Object.keys(fields).length });
  }
  // ---------- Macros de rolagem favorita (personagem e/ou conta) ----------
  if (p === '/api/macros' && req.method === 'GET') {
    return send(res, 200, { account: sanitizeMacros(me.macros), limit: MACRO_LIMIT,
      characters: state.characters.filter(c => c.ownerId === me.id)
        .map(c => ({ id: c.id, name: c.name, macros: sanitizeMacros(c.macros) })) });
  }
  if (p === '/api/macros' && req.method === 'POST') {
    const v = validateMacrosInput(body.macros);
    if (v.error) return send(res, 400, { error: v.error });
    if (body.scope === 'account') {
      me.macros = v.macros; await saveSoon();
      return send(res, 200, { ok: true, scope: 'account', macros: me.macros });
    }
    if (body.scope === 'character') {
      const c = state.characters.find(x => x.id === body.characterId && x.ownerId === me.id);
      if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
      c.macros = v.macros; await saveSoon();
      return send(res, 200, { ok: true, scope: 'character', characterId: c.id, macros: c.macros });
    }
    return send(res, 400, { error: 'Escopo inválido (account ou character).' });
  }
  // ---------- Backup em JSON: ficha e campanha ----------
  if (p === '/api/backup/character' && req.method === 'GET') {
    const c = state.characters.find(x => x.id === parseInt(url.searchParams.get('id') || '0', 10) && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    return send(res, 200, { kind: 'codex-character', version: 1,
      exportedAt: new Date().toISOString(), character: exportCharacterData(c) });
  }
  if (p === '/api/backup/character/import' && req.method === 'POST') {
    const raw = (body.data && body.data.character) || body.character || body.data || {};
    if (!backupStr(raw.name, 80).trim()) return send(res, 400, { error: 'Backup sem nome de personagem.' });
    const mine = state.characters.filter(c => c.ownerId === me.id);
    if (!me.isAdmin && mine.length >= 5) return send(res, 403, { error: 'Limite de 5 personagens. Apague um para importar.' });
    // Importar sempre cria ficha NOVA: nunca sobrescreve uma existente.
    const c = Object.assign({ id: state.seq++, ownerId: me.id, campaignIds: [], hpMark: false },
      await importCharacterData(raw, me));
    state.characters.push(c);
    await migratePortrait(c);
    await saveSoon();
    return send(res, 200, { ok: true, id: c.id, name: c.name });
  }
  if (p === '/api/backup/campaign' && req.method === 'GET') {
    const camp = state.campaigns.find(c => c.id === parseInt(url.searchParams.get('campaignId') || '0', 10));
    if (!camp || !mapServer.canAccess(camp, me)) return send(res, 403, { error: 'Sem acesso a esta campanha.' });
    const { owner, data } = exportCampaignData(camp, me);
    return send(res, 200, { kind: 'codex-campaign', version: 1,
      exportedAt: new Date().toISOString(), exportedAs: owner ? 'mestre' : 'jogador',
      campaign: data });
  }
  if (p === '/api/backup/campaign/import' && req.method === 'POST') {
    const raw = (body.data && body.data.campaign) || body.campaign || body.data || {};
    const gmPassword = String(body.gmPassword || '');
    if (gmPassword.length < 4) return send(res, 400, { error: 'Defina a senha de mestre da campanha importada (pelo menos 4 caracteres). A senha antiga não vem no backup.' });
    const r = await importCampaignData(raw, me, gmPassword);
    if (r.error) return send(res, r.code || 400, { error: r.error });
    await saveSoon();
    return send(res, 200, { ok: true, id: r.campaign.id, name: r.campaign.name,
      code: r.campaign.code, charactersCreated: r.charactersCreated,
      charactersSkipped: r.charactersSkipped, rollsRestored: r.rollsRestored,
      rollsSkipped: r.rollsSkipped });
  }
  return send(res, 404, { error: 'Rota não encontrada.' });
}

// Mesma ficha completa pra personagem da conta e pra ficha de NPC da
// pasta do Escudo: retrato, subida de nível e descansos num lugar só.
async function setSheetPortrait(c, user, image) {
  const previousId = c.portraitId || '';
  if (image) {
    const decoded = decodeDataUrl(image.dataUrl);
    if (!decoded) return { error: 'Imagem inválida (use WebP, JPEG ou PNG).', code: 400 };
    if (String(image.dataUrl).length > 900000) {
      return { error: 'Retrato grande demais mesmo comprimido. Tente uma imagem menor.', code: 413 };
    }
    const ref = await imageStore.put({ buffer: decoded.buffer, mime: decoded.mime,
      w: image.w, h: image.h, name: image.name || ('Retrato de ' + c.name),
      ownerId: user.id, source: 'portrait' });
    c.portraitId = ref.id;
  } else c.portraitId = '';
  c.portrait = '';
  return { ok: true, portraitId: c.portraitId, previousId,
    portraitUrl: c.portraitId ? '/api/image/' + c.portraitId : '' };
}
function applyLevelUp(c, mode) {
  if (c.level >= 20) return { error: 'Nível máximo.', code: 400 };
  // Multiclasse: sobe a classe principal (maior nível; empate, a primeira).
  let upEntry = null;
  if (Array.isArray(c.classes) && c.classes.length) {
    upEntry = c.classes.slice().sort((a, b) => b.level - a.level)[0];
    upEntry.level += 1;
    c.className = upEntry.name;
    if (upEntry.subclass) c.subclass = upEntry.subclass;
  }
  const die = (upEntry && upEntry.hitDie) || HIT_DIE[c.className] || 8;
  // PV automático (classe única) recalcula pela média e ignora o ganho
  // rolado: a marca só entra — e só desarma — quando o ganho da
  // rolagem é o que soma no PV máximo. Média escolhida também não
  // consome: fica armada pra próxima rolagem de dado de vida.
  const gainApplies = !(c.hpMode === 'auto' &&
    !(Array.isArray(c.classes) && c.classes.length > 1));
  const useHpMark = mode === 'roll' && gainApplies && hpMarkReady(c);
  if (useHpMark) c.hpMark = false;
  const gain = (mode === 'roll'
    ? (useHpMark ? die : 1 + Math.floor(Math.random() * die))
    : Math.floor(die / 2) + 1) + mod(c.abilities.con);
  c.level += 1;
  if (!gainApplies) {
    const con = mod(c.abilities.con);
    let hp = Math.max(1, die + con) + Math.max(1, Math.floor(die / 2) + 1 + con) * (c.level - 1);
    if (c.species === 'Anão') hp += c.level;
    const diff = Math.max(0, hp - c.hpMax);
    c.hpMax = hp; c.hpCurrent = Math.min(c.hpMax, c.hpCurrent + diff);
  } else { c.hpMax += Math.max(1, gain); c.hpCurrent += Math.max(1, gain); }
  const hpBeforeFeats = c.hpMax; applyFeatEffects(c);
  const featHpGain = c.hpMax - hpBeforeFeats;
  c.proficiencyBonus = profForLevel(c.level);
  applySpellStats(c);
  if (Array.isArray(c.classes) && c.classes.length) {
    c.spellSlots = multiclassSlots(c.classes, c.spellSlots);
  } else {
    const oldUsed = {}; (c.spellSlots || []).forEach(x => oldUsed[x.level] = x.used);
    c.spellSlots = slotsFor(c.className, c.level).map(x => ({ ...x, used: Math.min(oldUsed[x.level] || 0, x.max) }));
  }
  const hpGain = Math.max(1, gain) + featHpGain;
  c.levelHistory = (c.levelHistory || []).concat([{ level: c.level, hpGain, at: new Date().toISOString() }]);
  return { character: c, hpGain };
}
function applyRest(c, kind, hitDice) {
  applyFeatEffects(c);
  c.resourceState = c.resourceState || {};
  const die = HIT_DIE[c.className] || 8;
  let healed = 0, diceSpent = 0;
  if (kind === 'long') {
    c.hpCurrent = c.hpMax; c.hpTemp = 0;
    (c.spellSlots || []).forEach(x => x.used = 0);
    (c.spells || []).forEach(x => { if (x.fromFeat) x.freeUsed = false; });
    c.featState = c.featState || {}; c.featState.luckyUsed = 0;
    c.resourceState = {};
    c.hitDiceUsed = Math.max(0, (c.hitDiceUsed || 0) - Math.max(1, Math.floor(c.level / 2)));
    c.deathSaves = { successes: 0, failures: 0 };
    c.exhaustion = Math.max(0, (c.exhaustion || 0) - 1);
    c.concentration = '';
  } else {
    const SHORT_RESOURCES = ['canalizar', 'forma', 'folego', 'foco', 'inspiracao'];
    SHORT_RESOURCES.forEach(k => delete c.resourceState[k]);
    if (CASTER[c.className] === 'pact' || (c.classes || []).some(e => casterKindOf(e) === 'pact')) {
      (c.spellSlots || []).forEach(x => { if (x.pact || CASTER[c.className] === 'pact') x.used = 0; });
    }
    const want = Math.max(0, Math.min(c.level - (c.hitDiceUsed || 0), parseInt(hitDice || 0, 10) || 0));
    for (let i = 0; i < want; i++) {
      healed += Math.max(0, 1 + Math.floor(Math.random() * die) + mod(c.abilities.con));
      diceSpent++;
    }
    c.hitDiceUsed = (c.hitDiceUsed || 0) + diceSpent;
    c.hpCurrent = Math.min(c.hpMax, c.hpCurrent + healed);
  }
  return { character: c, healed, diceSpent };
}
// Vista da ficha completa de NPC: só sai pro mestre (rota do escudo),
// marcada pra tela salvar de volta na pasta, não na conta.
function npcSheetView(camp, sheet) {
  const view = Object.assign({}, sheet, { npcSheet: true, npcCampaignId: camp.id,
    campaignIds: [camp.id], readonly: false });
  delete view.starMark;
  return view;
}
function sanitizeChar(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
  const num = (v, def, min, max) => { const n = parseInt(v, 10); return isNaN(n) ? def : Math.max(min, Math.min(max, n)); };
  const ab = (d.abilities && typeof d.abilities === 'object' && !Array.isArray(d.abilities)) ? d.abilities : {};
  const c = {
    name: String(d.name || '').slice(0, 80), className: String(d.className || '').slice(0, 60), subclass: String(d.subclass || '').slice(0, 60),
    level: num(d.level, 1, 1, 20), species: String(d.species || '').slice(0, 60), background: String(d.background || '').slice(0, 60),
    alignment: String(d.alignment || '').slice(0, 40), armorClass: num(d.armorClass, 10, 0, 40),
    hpCurrent: num(d.hpCurrent, 10, -100, 999), hpMax: num(d.hpMax, 10, 1, 999), hpTemp: num(d.hpTemp, 0, 0, 999),
    initiative: num(d.initiative, 0, -10, 30), speed: String(d.speed || '9 m').slice(0, 30),
    proficiencyBonus: profForLevel(num(d.level, 1, 1, 20)), // sempre derivado do nível
    abilities: { str: num(ab.str, 10, 1, 30), dex: num(ab.dex, 10, 1, 30), con: num(ab.con, 10, 1, 30), int: num(ab.int, 10, 1, 30), wis: num(ab.wis, 10, 1, 30), cha: num(ab.cha, 10, 1, 30) },
    saveProficiencies: (d.saveProficiencies && typeof d.saveProficiencies === 'object' && !Array.isArray(d.saveProficiencies)) ? d.saveProficiencies : {},
    skills: (d.skills && typeof d.skills === 'object' && !Array.isArray(d.skills)) ? d.skills : {},
    attacks: Array.isArray(d.attacks) ? d.attacks.slice(0, 30)
      .filter(a => a && typeof a === 'object' && !Array.isArray(a))
      .map(a => ({ ...a, kind: a.kind === 'ranged' || a.kind === 'melee' ? a.kind : undefined })) : [],
    // Magias conhecidas com marca de preparada; registros antigos sem a marca
    // contam como preparadas (comportamento anterior), truques sempre preparados.
    spells: Array.isArray(d.spells) ? d.spells.slice(0, 120)
      .filter(s => s && typeof s === 'object' && !Array.isArray(s)).map((s, i) => ({
      id: String(s.id || 's' + i).slice(0, 40), name: String(s.name || 'Magia').slice(0, 80),
      level: num(s.level, 0, 0, 9),
      prepared: num(s.level, 0, 0, 9) === 0 || s.alwaysPrepared ? true : s.prepared !== false,
      alwaysPrepared: s.alwaysPrepared ? true : undefined,
      source: s.alwaysPrepared && s.source ? String(s.source).slice(0, 60) : undefined,
      fromFeat: s.fromFeat ? String(s.fromFeat).slice(0, 60) : undefined,
      freeUsed: s.fromFeat ? !!s.freeUsed : undefined,
      // Magia homebrew (Oficina/criação guiada) mantém marca e resumo.
      homebrew: s.homebrew ? true : undefined,
      school: s.homebrew ? String(s.school || '').slice(0, 60) : undefined,
      damage: s.homebrew ? String(s.damage || '').slice(0, 60) : undefined,
      description: s.homebrew ? String(s.description || '').slice(0, 2000) : undefined,
      notes: String(s.notes || '').slice(0, 200)
    })) : [],
    spellSlots: Array.isArray(d.spellSlots) ? d.spellSlots.slice(0, 9)
      .filter(x => x && typeof x === 'object' && !Array.isArray(x))
      .map(x => ({ level: num(x.level, 1, 1, 9), max: num(x.max, 0, 0, 99),
        used: num(x.used, 0, 0, 99), ...(x.pact ? { pact: true } : {}) }))
      : slotsFor(d.className, num(d.level, 1, 1, 20)),
    spellAttackBonus: d.spellAttackBonus == null || d.spellAttackBonus === '' ? null : num(d.spellAttackBonus, 0, -10, 30),
    spellSaveDc: d.spellSaveDc == null || d.spellSaveDc === '' ? null : num(d.spellSaveDc, 10, 0, 40),
    // true = valores digitados à mão (não recalcular); false/ausente = automático
    spellStatsManual: !!d.spellStatsManual && ((d.spellAttackBonus != null && d.spellAttackBonus !== '') || (d.spellSaveDc != null && d.spellSaveDc !== '')),
    feats: Array.isArray(d.feats) ? d.feats.filter(f => f != null).map(f => String(f).slice(0, 100)).filter(Boolean).slice(0, 40)
      : String(d.feats || '').split(',').map(f => f.trim()).filter(Boolean).slice(0, 40),
    inventory: Array.isArray(d.inventory) ? d.inventory.slice(0, 200)
      .filter(it => it && String(it.name || '').trim()).map((it, i) => ({
        id: String(it.id || 'i' + i).slice(0, 50),
        name: String(it.name).slice(0, 100),
        qty: num(it.qty, 1, 0, 100000),
        weightKg: Math.round(Math.max(0, Math.min(10000,
          Number(it.weightKg != null ? it.weightKg : it.weight) || 0)) * 100) / 100,
        description: String(it.description || '').slice(0, 500),
        homebrew: it.homebrew ? true : undefined,
        price: it.homebrew ? String(it.price || '').slice(0, 60) : undefined,
        source: String(it.source || '').slice(0, 100)
      })) : [],
    features: String(d.features || '').slice(0, 12000), notes: String(d.notes || '').slice(0, 8000),
    levelHistory: Array.isArray(d.levelHistory) ? d.levelHistory.slice(0, 40) : [],
    // Estado dos talentos ativos: contadores e escolhas (sorte, perícias do
    // Habilidoso, atributo do Resiliente, alternâncias −5/+10, troca do Alerta…)
    featState: (d.featState && typeof d.featState === 'object' && !Array.isArray(d.featState)) ? d.featState : {},
    // Automação (Foundry-like): equipamento equipado manda na CA; PV pode ser automático
    acMode: d.acMode === 'auto' ? 'auto' : 'manual',
    equippedArmor: String(d.equippedArmor || '').slice(0, 60),
    equippedShield: !!d.equippedShield,
    // Bônus mágico da armadura/escudo equipados (+1 a +3): entra na CA
    // automática junto da base. Ausente = 0, exceto na migração do
    // Aurelian logo abaixo (armadura +1 e escudo +1 pedidos por ele).
    armorMagicBonus: num(d.armorMagicBonus, 0, 0, 3),
    shieldMagicBonus: num(d.shieldMagicBonus, 0, 0, 3),
    acBonus: num(d.acBonus, 0, -10, 10),
    hpMode: d.hpMode === 'auto' ? 'auto' : 'manual',
    lineage: String(d.lineage || '').slice(0, 60),
    speciesHomebrew: (d.speciesHomebrew && typeof d.speciesHomebrew === 'object' && !Array.isArray(d.speciesHomebrew)
      && String(d.speciesHomebrew.name || '').trim()) ? {
        name: String(d.speciesHomebrew.name).slice(0, 80),
        size: String(d.speciesHomebrew.size || '').slice(0, 30),
        speed: String(d.speciesHomebrew.speed || '').slice(0, 30),
        darkvision: String(d.speciesHomebrew.darkvision || '').slice(0, 30),
        lineage: String(d.speciesHomebrew.lineage || '').slice(0, 80),
        traits: String(d.speciesHomebrew.traits || '').slice(0, 2000),
        description: String(d.speciesHomebrew.description || '').slice(0, 4000)
      } : undefined,
    portrait: (typeof d.portrait === 'string' && d.portrait.startsWith('data:image/') && d.portrait.length < 400000) ? d.portrait : '',
    portraitId: (typeof d.portraitId === 'string' && /^img_[a-zA-Z0-9_-]{6,64}$/.test(d.portraitId)) ? d.portraitId : '',
    gold: num(d.gold, 0, 0, 10000000),
    conditions: Array.isArray(d.conditions) ? d.conditions.filter(x => x != null).map(x => String(x).slice(0, 40)).slice(0, 20) : [],
    exhaustion: num(d.exhaustion, 0, 0, 6),
    concentration: String(d.concentration || '').slice(0, 80),
    deathSaves: { successes: num((d.deathSaves||{}).successes, 0, 0, 3), failures: num((d.deathSaves||{}).failures, 0, 0, 3) },
    // Adorado pelo destino (poder do Aurelian): contadores próprios,
    // sucessos 0–2 e falhas 0–4. Sem o campo, fica undefined e a ficha
    // reconhece o cartão pelo nome do personagem (sem migração); valor
    // antigo guardado em featState também é preservado/migrado pra cá.
    adoradoPeloDestino: (() => {
      const raw = (d.adoradoPeloDestino && typeof d.adoradoPeloDestino === 'object' && !Array.isArray(d.adoradoPeloDestino))
        ? d.adoradoPeloDestino
        : (d.featState && typeof d.featState === 'object' && !Array.isArray(d.featState)
            && d.featState.adoradoPeloDestino && typeof d.featState.adoradoPeloDestino === 'object'
            && !Array.isArray(d.featState.adoradoPeloDestino))
          ? d.featState.adoradoPeloDestino : null;
      return raw ? { successes: num(raw.successes, 0, 0, 2), failures: num(raw.failures, 0, 0, 4) } : undefined;
    })(),
    // Tag +1d4 do Aurelian: ligada, soma 1d4 às rolagens de d20 da
    // ficha (ataques, testes, perícias, salvaguardas, iniciativa);
    // desligada/ausente, nada muda. O chip só aparece na ficha dele.
    plusD4: !!d.plusD4,
    // Arma Sagrada (Devoção): só persiste em paladino da Devoção
    // nível 3+; trocar de juramento/classe desliga no salvamento.
    // Estado público da ficha (o bônus aparece no ataque), igual ao
    // +1d4 — vista de terceiros recebe o campo, sem nada além disso.
    sacredWeapon: !!d.sacredWeapon && sacredWeaponEligible(d),
    starMark: !!d.starMark && isAurelianName(d.name),
    hitDiceUsed: num(d.hitDiceUsed, 0, 0, 20),
    resourceState: (d.resourceState && typeof d.resourceState === 'object' && !Array.isArray(d.resourceState)) ? d.resourceState : {},
    // Escolhas de progressão: estilo de luta, ordem, invocações, metamagia, manobras, maestria
    // Escolhas obrigatórias de espécie/classe/nível (pop-up de escolhas):
    // muitas chaves ao longo de 20 níveis; valor é lista de textos, ou
    // objeto no caso de ASI/talento ({type:'asi'|'feat', ...}).
    choices: (d.choices && typeof d.choices === 'object' && !Array.isArray(d.choices))
      ? Object.fromEntries(Object.entries(d.choices).slice(0, 80).map(([k, v]) => [
          String(k).slice(0, 60),
          Array.isArray(v)
            ? v.slice(0, 40).map(x => (x && typeof x === 'object' && !Array.isArray(x))
                ? Object.fromEntries(Object.entries(x).slice(0, 8)
                    .map(([kk, vv]) => [String(kk).slice(0, 30),
                      Array.isArray(vv)
                        ? vv.slice(0, 6).map(y => String(y).slice(0, 60))
                        : String(vv == null ? '' : vv).slice(0, 120)]))
                : String(x).slice(0, 160))
            : []]))
      : {},
    inspiration: !!d.inspiration,
    // Macros de rolagem favorita do personagem (nome + expressão).
    macros: sanitizeMacros(d.macros),
    // Multiclasse (Leva 3) e tipos de dano (ataque mirado).
    classes: sanitizeClasses(d) || undefined,
    resistances: leva3.sanitizeDamageTypes(d.resistances),
    vulnerabilities: leva3.sanitizeDamageTypes(d.vulnerabilities),
    immunities: leva3.sanitizeDamageTypes(d.immunities)
  };
  if (c.classes) {
    // Nível total, classe principal (a de maior nível) e espaços
    // combinados derivam da lista — a ficha antiga de uma classe só
    // continua igual (sem classes, nada muda).
    c.level = c.classes.reduce((a, e) => a + e.level, 0);
    const main = c.classes.slice().sort((a, b) => b.level - a.level)[0];
    c.className = main.name;
    if (main.subclass) c.subclass = main.subclass;
    c.proficiencyBonus = profForLevel(c.level);
    c.spellSlots = multiclassSlots(c.classes, d.spellSlots);
  }
  // Aurelian Steelguard: armadura +1 e escudo +1 (pedido de 2026-12-25).
  // A ficha antiga não tem os campos: na primeira passagem pelo
  // sanitize (vista, lista ou salvamento) eles nascem +1/+1, o escudo
  // fica equipado e, se nenhuma armadura estava marcada, a base que
  // fecha a CA conhecida dele (18 = Cota de Malha 16 + escudo 2) é
  // assumida. Em CA manual o total sobe só o que foi migrado (+2:
  // 18 -> 20); em automática o recálculo abaixo já soma os bônus.
  // Depois de gravados os campos, nunca soma de novo.
  const aurelianMagicMigrated =
    String(c.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === 'aurelian steelguard' &&
    (d.armorMagicBonus == null || d.shieldMagicBonus == null);
  if (aurelianMagicMigrated) {
    let migrated = 0;
    if (d.armorMagicBonus == null) { c.armorMagicBonus = 1; migrated += 1; }
    if (d.shieldMagicBonus == null) { c.shieldMagicBonus = 1; migrated += 1; }
    c.equippedShield = true;
    if (!c.equippedArmor || c.equippedArmor === 'Nenhuma') c.equippedArmor = 'Cota de Malha';
    if (c.acMode !== 'auto') c.armorClass = Math.min(40, c.armorClass + migrated);
  }
  // CA automática a partir de armadura/escudo/Destreza (espelho de rules.js)
  if (c.acMode === 'auto') {
    const ARMOR_BASE = { 'Acolchoada':[11,99],'Couro':[11,99],'Couro Batido':[12,99],'Pele':[12,2],'Camisão de Malha':[13,2],'Cota de Escamas':[14,2],'Peitoral':[14,2],'Meia Placa':[15,2],'Cota de Anéis':[14,0],'Cota de Malha':[16,0],'Talas':[17,0],'Placas':[18,0] };
    const dex = mod(c.abilities.dex);
    let base;
    if (!c.equippedArmor || c.equippedArmor === 'Nenhuma' || !ARMOR_BASE[c.equippedArmor]) {
      base = 10 + dex + (c.className === 'Bárbaro' ? mod(c.abilities.con) : c.className === 'Monge' ? mod(c.abilities.wis) : 0);
    } else {
      const [b, cap] = ARMOR_BASE[c.equippedArmor];
      base = b + (cap === 0 ? 0 : Math.min(dex, cap)); // pesada ignora Des (negativa também)
    }
    const armorMagic = (c.equippedArmor && c.equippedArmor !== 'Nenhuma' && ARMOR_BASE[c.equippedArmor])
      ? c.armorMagicBonus : 0;
    const shieldMagic = c.equippedShield ? c.shieldMagicBonus : 0;
    c.armorClass = base + (c.equippedShield ? 2 : 0) + armorMagic + shieldMagic + c.acBonus;
  }
  // PV máximo automático: dado de vida + Constituição (média nos níveis seguintes)
  if (c.hpMode === 'auto') {
    // Classe homebrew: dado de vida vem de classes[0].hitDie.
    const die = (c.classes && c.classes[0] && c.classes[0].hitDie) || HIT_DIE[c.className] || 8;
    const con = mod(c.abilities.con);
    let hp;
    if (c.classes && c.classes.length > 1) {
      // Primeiro nível: dado cheio da primeira classe; demais níveis,
      // média do dado de cada classe + Constituição.
      hp = 0;
      c.classes.forEach((entry, i) => {
        const d = entry.hitDie || HIT_DIE[entry.name] || 8;
        const first = i === 0 ? 1 : 0;
        if (first) hp += Math.max(1, d + con);
        hp += Math.max(1, Math.floor(d / 2) + 1 + con) * (entry.level - first);
      });
    } else {
      hp = Math.max(1, die + con) + Math.max(1, Math.floor(die / 2) + 1 + con) * (c.level - 1);
    }
    if (c.species === 'Anão') hp += c.level;
    const diff = hp - c.hpMax;
    c.hpMax = hp;
    c.hpCurrent = Math.max(-100, Math.min(c.hpMax, c.hpCurrent + Math.max(0, diff)));
  }
  return applyFeatEffects(applySpellStats(c));
}


// ---------- Macros de rolagem favorita + backup (Leva 1, itens 4 e 6) ----------
// Macro = nome + expressão de dados (ex.: "Furtivo" / "1d20+7"), salva no
// personagem (campo macros da ficha, via sanitizeChar) e/ou na conta
// (user.macros) — vale em outro aparelho porque mora no servidor.
const MACRO_LIMIT = 30;
function validRollExpr(expr) {
  const clean = String(expr || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!clean || clean.length > 60) return false;
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return false;
  const terms = clean.match(/[+-]?(\d*d\d+|\d+)/g) || [];
  if (!terms.some(t => t.includes('d'))) return false;
  for (const t of terms) {
    const dm = t.replace(/^[+-]/, '').match(/^(\d*)d(\d+)$/);
    if (dm) {
      const n = parseInt(dm[1] || '1', 10), sides = parseInt(dm[2], 10);
      if (n < 1 || n > 100 || sides < 2 || sides > 1000) return false;
    }
  }
  return true;
}
// Saneamento silencioso (ficha/import): descarta macro inválida, corta no limite.
function sanitizeMacros(list) {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    const name = String(m.name || '').trim().slice(0, 40);
    const expr = String(m.expr || '').trim().slice(0, 60);
    if (!name || !validRollExpr(expr)) continue;
    let id = String(m.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (!id || seen.has(id)) id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    seen.add(id);
    out.push({ id, name, expr });
    if (out.length >= MACRO_LIMIT) break;
  }
  return out;
}
// Validação estrita da API de macros: erro claro em vez de descartar calado.
function validateMacrosInput(list) {
  if (!Array.isArray(list)) return { error: 'Lista de macros inválida.' };
  if (list.length > MACRO_LIMIT) return { error: 'Limite de ' + MACRO_LIMIT + ' macros por personagem/conta.' };
  for (const m of list) {
    const name = String((m && m.name) || '').trim();
    const expr = String((m && m.expr) || '').trim();
    if (!name) return { error: 'Toda macro precisa de um nome.' };
    if (!validRollExpr(expr)) return { error: 'Expressão inválida na macro "' + name.slice(0, 40) + '": ' + expr.slice(0, 60) + ' (ex.: 1d20+7, 2d6+3).' };
  }
  return { macros: sanitizeMacros(list) };
}

// ---------- Backup: exportar/importar ficha e campanha em JSON ----------
// Segurança: a exportação é montada por whitelist campo a campo — nunca
// sai hash de senha (conta ou escudo), token de sessão, código de entrada
// da campanha, ownerId/memberIds nem anotação privada de outra pessoa.
// Sussurro só entra se quem exporta é uma das duas pontas (canSeeRoll).
// Imagens hospedadas NÃO vão embutidas: vai só a referência, e na
// importação ela só é mantida se a imagem ainda existir neste servidor e
// quem importa puder vê-la (senão o campo fica vazio, sem quebrar nada).
const backupStr = (v, max) => String(v == null ? '' : v).slice(0, max);
const backupNum = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
async function keepImageRef(imageId, user) {
  if (!/^img_[a-zA-Z0-9_-]{6,64}$/.test(String(imageId || ''))) return '';
  const meta = await imageStore.get(imageId);
  if (!meta) return '';
  return canSeeImage(Object.assign({ id: imageId }, meta), user) ? imageId : '';
}
// Ficha exportável: whitelist do sanitizeChar, sem id/dono/campanhas e
// sem portraitId (referência interna; retrato em base64 antigo vai junto).
function exportCharacterData(c) {
  const data = sanitizeChar(c);
  data.portraitId = '';
  return data;
}
async function importCharacterData(raw, user) {
  const data = sanitizeChar(raw || {});
  // portraitId de fora só vale se for imagem deste servidor que o
  // importador já pode ver — nunca aponta pra imagem de outra pessoa.
  data.portraitId = await keepImageRef(raw && raw.portraitId, user);
  if (data.portraitId) data.portrait = '';
  return data;
}
function exportChannel(ch, owner, user) {
  const stripOwner = list => (list || []).map(x => {
    const copy = Object.assign({}, x); delete copy.ownerId; return copy;
  });
  return {
    id: ch.id, name: ch.name, hidden: !!ch.hidden,
    grid: { cell: (ch.grid || {}).cell || 70, on: !ch.grid || ch.grid.on !== false },
    image: ch.image ? { id: ch.image.id, w: ch.image.w, h: ch.image.h,
      name: ch.image.name || '', bytes: ch.image.bytes || 0,
      mime: ch.image.mime || '', source: ch.image.source || '' } : null,
    // Jogador não recebe token oculto, a identidade secreta do token
    // nem PV/CA/resistências de NPC/monstro não revelado (mesma regra
    // do publicMap); token de personagem e revelado mantêm. Mestre
    // exporta o canal inteiro.
    tokens: (ch.tokens || []).filter(t => owner || !t.hidden).map(t => {
      const copy = Object.assign({}, t); delete copy.ownerId;
      const isPlayerToken = t.charId &&
        state.characters.some(c => c.id === t.charId);
      if (!owner && !t.revealed && !isPlayerToken) {
        delete copy.monsterEn; delete copy.npcId; delete copy.npcSheetId;
        copy.hp = null; copy.hpMax = null; copy.ac = null;
        copy.resistances = []; copy.vulnerabilities = []; copy.immunities = [];
      } else if (!owner && !t.revealed) {
        delete copy.monsterEn; delete copy.npcId; delete copy.npcSheetId;
      }
      return copy;
    }),
    fog: ch.fog || [], strokes: stripOwner(ch.strokes),
    texts: stripOwner(ch.texts), templates: stripOwner(ch.templates),
    targets: (ch.targets || []).filter(tg => owner ||
      (ch.tokens || []).some(t => t.id === tg.tokenId && !t.hidden))
      .map(tg => ({ id: tg.id, username: tg.username, tokenId: tg.tokenId, color: tg.color }))
    // pings são efêmeros: não entram no backup.
  };
}
function exportCampaignData(camp, user) {
  const owner = mapServer.isOwner(camp, user);
  gmServer.ensureGm(camp);
  worldServer.ensureWorld(camp);
  const channels = mapServer.ensureChannels(camp)
    .filter(ch => owner || !ch.hidden)
    .map(ch => exportChannel(ch, owner, user));
  const myPrivate = (camp.playerNotes || {})[user.id] || null;
  const data = {
    name: camp.name, description: camp.description || '',
    sharedNote: { text: (camp.sharedNote || {}).text || '',
      updatedByName: (camp.sharedNote || {}).updatedByName || '',
      updatedAt: (camp.sharedNote || {}).updatedAt || null },
    // Só a anotação privada de quem exporta — a dos outros nunca sai.
    myPrivateNote: myPrivate ? { text: myPrivate.text || '', updatedAt: myPrivate.updatedAt || null } : null,
    worldTopics: camp.worldTopics.filter(t => owner || !t.hidden).map(t => ({
      id: t.id, title: t.title, category: t.category, text: t.text,
      imageId: t.imageId || '', hidden: owner ? !!t.hidden : false,
      createdAt: t.createdAt || null, updatedAt: t.updatedAt || null })),
    mapChannels: channels,
    activeChannelId: channels.some(ch => ch.id === camp.activeChannelId)
      ? camp.activeChannelId : (channels[0] ? channels[0].id : null),
    // Feed visível pra quem exporta (sussurro de terceiros fora, sempre).
    rolls: state.rolls.filter(r => r.campaignId === camp.id && !r.secret && canSeeRoll(r, user))
      .slice(-4000).map(publicRoll),
    leva2: leva2Server.exportData(camp, user),
    plus: campaignPlus.plus.exportData(camp, user, campaignPlus.ctxOf(state)),
    memberNames: [camp.ownerId, ...(camp.memberIds || [])]
      .filter((id, i, a) => a.indexOf(id) === i)
      .map(id => { const u = state.users.find(x => x.id === id); return u ? u.username : null; })
      .filter(Boolean)
  };
  if (owner) {
    // Mestre/admin: escudo inteiro (sem a senha/hash, que nunca sai).
    data.gm = {
      notes: camp.gmNotes.map(n => ({ id: n.id, title: n.title, text: n.text,
        revealed: !!n.revealed, revealedAt: n.revealedAt || null,
        createdAt: n.createdAt || null, updatedAt: n.updatedAt || null })),
      npcs: camp.gmNpcs.map(n => ({ id: n.id, name: n.name, hpMax: n.hpMax,
        hpCurrent: n.hpCurrent, armorClass: n.armorClass,
        initiativeBonus: n.initiativeBonus, attackName: n.attackName || '',
        attackBonus: n.attackBonus, damageExpr: n.damageExpr || '1d6',
        notes: n.notes || '', publicNotes: n.publicNotes || '',
        imageId: n.imageId || '',
        revealed: !!n.revealed, revealedAt: n.revealedAt || null,
        createdAt: n.createdAt || null, updatedAt: n.updatedAt || null })),
      npcSheets: camp.gmNpcSheets.map(s => Object.assign(
        { sheetId: s.id }, exportCharacterData(s))),
      encounters: camp.gmEncounters.map(e => gmServer.sanitizeEncounter(e, e)),
      monsterImages: Object.assign({}, camp.gmMonsterImages),
      secretRolls: camp.gmSecretRolls.map(r => ({ label: r.label,
        characterName: r.characterName, detail: r.detail, total: r.total,
        crit: !!r.crit, fumble: !!r.fumble, at: r.at }))
    };
    // Resumo do grupo ligado (a ficha completa é de cada jogador).
    data.partySummary = state.characters
      .filter(ch => (ch.campaignIds || []).includes(camp.id))
      .map(ch => { const o = state.users.find(u => u.id === ch.ownerId);
        return { name: ch.name, ownerName: o ? socialServer.shownName(o) : '',
          ownerNickStyle: o ? socialServer.nickStyleOf(o) : '',
          className: ch.className, level: ch.level, species: ch.species }; });
  } else {
    // Jogador: só o que ele já vê — revelado filtrado + as fichas dele.
    data.revealed = gmServer.revealedView(camp);
    delete data.revealed.campaignId;
    data.myCharacters = state.characters
      .filter(ch => ch.ownerId === user.id && (ch.campaignIds || []).includes(camp.id))
      .map(exportCharacterData);
  }
  return { owner, data };
}
const backupColor = v => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : '#1d7fd1';
const backupId = v => backupStr(v, 64).replace(/[^a-zA-Z0-9_-]/g, '');
// Importação de campanha: cria campanha NOVA (quem importa vira o mestre,
// sem membros, código novo, senha de escudo nova definida na importação).
// Tudo passa pelos mesmos saneamentos da criação (saveNote/saveNpc/
// saveEncounter do gm-server, ensureWorld, ensureChannels, sanitizeChar).
async function importCampaignData(raw, user, gmPassword) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const name = backupStr(src.name, 80).trim();
  if (!name) return { error: 'Backup sem nome de campanha.', code: 400 };
  const camp = { id: state.seq++, ownerId: user.id, name,
    description: backupStr(src.description, 500), memberIds: [],
    gmPasswordHash: hashPassword(gmPassword),
    playerNotes: {},
    sharedNote: { text: backupStr(src.sharedNote && src.sharedNote.text, 20000),
      updatedBy: null,
      updatedByName: backupStr(src.sharedNote && src.sharedNote.updatedByName, 60),
      updatedAt: (src.sharedNote && src.sharedNote.updatedAt) || null } };
  if (src.myPrivateNote && src.myPrivateNote.text) {
    camp.playerNotes[user.id] = { text: backupStr(src.myPrivateNote.text, 20000),
      updatedAt: src.myPrivateNote.updatedAt || new Date().toISOString() };
  }
  mapServer.ensureCode(camp, state.campaigns.map(x => x.code).filter(Boolean)); // código novo e único: o do backup nunca é reusado
  gmServer.ensureGm(camp);
  // World Building (ensureWorld saneia; imagem só se ainda acessível).
  camp.worldTopics = [];
  for (const t of (Array.isArray(src.worldTopics) ? src.worldTopics : []).slice(0, 500)) {
    if (!t || !backupStr(t.title, 120).trim()) continue;
    camp.worldTopics.push({ id: 'wt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      title: backupStr(t.title, 120).trim(),
      category: backupStr(t.category, 40).trim() || 'Mundo',
      text: backupStr(t.text, 20000),
      imageId: await keepImageRef(t.imageId, user),
      hidden: !!t.hidden, createdAt: t.createdAt || null, updatedAt: t.updatedAt || null });
  }
  worldServer.ensureWorld(camp);
  // Escudo (só se o backup traz; backup de jogador traz "revealed").
  const npcIdMap = {}, npcSheetIdMap = {};
  const gm = (src.gm && typeof src.gm === 'object') ? src.gm : null;
  const revealed = (src.revealed && typeof src.revealed === 'object') ? src.revealed : null;
  const notesIn = gm && Array.isArray(gm.notes) ? gm.notes
    : (revealed && Array.isArray(revealed.notes)
      ? revealed.notes.map(n => ({ title: n.title, text: n.text, revealed: true })) : []);
  for (const n of notesIn.slice(0, gmServer.LIMITS.notes)) {
    const r = gmServer.saveNote(camp, { title: n && n.title, text: n && n.text });
    if (r.note && n.revealed) gmServer.noteAction(camp, 'reveal', r.note.id);
  }
  const npcsIn = gm && Array.isArray(gm.npcs) ? gm.npcs
    : (revealed && Array.isArray(revealed.npcs)
      ? revealed.npcs.map(n => ({ name: n.name, publicNotes: n.description, revealed: true })) : []);
  for (const n of npcsIn.slice(0, gmServer.LIMITS.npcs)) {
    const r = gmServer.saveNpc(camp, n || {});
    if (r.npc) {
      if (n && n.imageId) r.npc.imageId = await keepImageRef(n.imageId, user);
      if (n && n.id) npcIdMap[String(n.id)] = r.npc.id;
      if (n && n.revealed) gmServer.npcAction(camp, 'reveal', r.npc.id);
    }
  }
  if (gm && Array.isArray(gm.npcSheets)) {
    for (const s of gm.npcSheets.slice(0, 200)) {
      if (!s || !backupStr(s.name, 80).trim()) continue;
      const sheet = Object.assign({ id: state.seq++, ownerId: user.id },
        await importCharacterData(s, user),
        { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      camp.gmNpcSheets.push(sheet);
      if (s.sheetId != null) npcSheetIdMap[String(s.sheetId)] = sheet.id;
      await migratePortrait(sheet);
    }
  }
  if (gm && Array.isArray(gm.encounters)) {
    for (const e of gm.encounters.slice(0, gmServer.LIMITS.encounters)) {
      gmServer.saveEncounter(camp, e || {}); // inválido é ignorado, sem derrubar o resto
    }
  }
  if (gm && gm.monsterImages && typeof gm.monsterImages === 'object') {
    for (const [monsterEn, imageId] of Object.entries(gm.monsterImages).slice(0, 500)) {
      const kept = await keepImageRef(imageId, user);
      if (kept) camp.gmMonsterImages[backupStr(monsterEn, 80)] = kept;
    }
  }
  if (gm && Array.isArray(gm.secretRolls)) {
    camp.gmSecretRolls = gm.secretRolls.slice(-gmServer.LIMITS.secretRolls).map(r => ({
      id: 'sr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      label: backupStr(r && r.label, 100) || 'Rolagem secreta',
      characterName: backupStr(r && r.characterName, 80),
      detail: backupStr(r && r.detail, 300),
      total: backupNum(r && r.total, 0, -100000, 100000),
      crit: !!(r && r.crit), fumble: !!(r && r.fumble),
      at: (r && r.at) || new Date().toISOString() }));
  }
  // Canais do mapa: whitelist por item (token/névoa/traço/texto/modelo),
  // dono vira quem importou, ligação com ficha de jogador não volta
  // (charId null), NPC/ficha de NPC remapeados pros ids novos.
  const channelsIn = (Array.isArray(src.mapChannels) ? src.mapChannels : []).slice(0, 20);
  const channels = [];
  for (const ch of channelsIn) {
    if (!ch || typeof ch !== 'object') continue;
    const imageId = ch.image ? await keepImageRef(ch.image.id, user) : '';
    const tokens = [];
    for (const t of (Array.isArray(ch.tokens) ? ch.tokens : []).slice(0, 200)) {
      if (!t || typeof t !== 'object') continue;
      tokens.push({
        id: backupId(t.id) || ('t' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
        name: backupStr(t.name, 40) || 'Token',
        x: backupNum(t.x, 0, -100000, 100000), y: backupNum(t.y, 0, -100000, 100000),
        size: [1, 2, 3].includes(Number(t.size)) ? Number(t.size) : 1,
        color: backupColor(t.color), charId: null, ownerId: user.id,
        hp: t.hp == null ? null : backupNum(t.hp, 0, -999, 9999),
        hpMax: t.hpMax == null ? null : backupNum(t.hpMax, 0, 0, 9999),
        icon: backupStr(t.icon, 8),
        imageId: await keepImageRef(t.imageId, user),
        monsterEn: backupStr(t.monsterEn, 80),
        npcId: t.npcId && npcIdMap[String(t.npcId)] ? npcIdMap[String(t.npcId)] : '',
        npcSheetId: t.npcSheetId != null && npcSheetIdMap[String(t.npcSheetId)]
          ? npcSheetIdMap[String(t.npcSheetId)] : null,
        revealed: !!t.revealed, hidden: !!t.hidden, locked: !!t.locked,
        conditions: mapServer.sanitizeConditions(t.conditions) });
    }
    channels.push({
      id: backupId(ch.id) || ('ch' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
      name: backupStr(ch.name, 60) || 'Mapa', hidden: !!ch.hidden,
      version: 1, imageVersion: imageId ? 1 : 0, updatedAt: Date.now(),
      grid: { cell: backupNum(ch.grid && ch.grid.cell, 70, 24, 200),
        on: !ch.grid || ch.grid.on !== false },
      tokens,
      fog: (Array.isArray(ch.fog) ? ch.fog : []).slice(0, 300)
        .filter(r => r && backupNum(r.w, 0, -100000, 100000) >= 4 && backupNum(r.h, 0, -100000, 100000) >= 4)
        .map(r => ({ id: backupId(r.id) || ('f' + Math.random().toString(36).slice(2, 9)),
          x: backupNum(r.x, 0, -100000, 100000), y: backupNum(r.y, 0, -100000, 100000),
          w: backupNum(r.w, 0, 0, 100000), h: backupNum(r.h, 0, 0, 100000) })),
      strokes: (Array.isArray(ch.strokes) ? ch.strokes : []).slice(0, 300)
        .filter(s => s && Array.isArray(s.points) && s.points.length >= 2)
        .map(s => ({ id: backupId(s.id) || ('s' + Math.random().toString(36).slice(2, 9)),
          color: backupColor(s.color), width: backupNum(s.width, 4, 1, 24),
          points: s.points.slice(0, 600).filter(p => Array.isArray(p) && p.length >= 2)
            .map(p => [Math.round(backupNum(p[0], 0, -100000, 100000)),
              Math.round(backupNum(p[1], 0, -100000, 100000))]),
          ownerId: user.id }))
        .filter(s => s.points.length >= 2),
      texts: (Array.isArray(ch.texts) ? ch.texts : []).slice(0, 100)
        .filter(t => t && backupStr(t.label, 80).trim())
        .map(t => ({ id: backupId(t.id) || ('x' + Math.random().toString(36).slice(2, 9)),
          label: backupStr(t.label, 80).trim(),
          x: backupNum(t.x, 0, -100000, 100000), y: backupNum(t.y, 0, -100000, 100000),
          color: backupColor(t.color), ownerId: user.id })),
      pings: [],
      targets: (Array.isArray(ch.targets) ? ch.targets : []).slice(0, 100)
        .filter(tg => tg && tokens.some(t => t.id === backupId(tg.tokenId)))
        .map(tg => ({ id: backupId(tg.id) || ('tg' + Math.random().toString(36).slice(2, 9)),
          userId: user.id, username: backupStr(tg.username, 60) || user.username,
          tokenId: backupId(tg.tokenId), color: backupColor(tg.color), at: Date.now() }))
        .slice(0, 1),
      templates: (Array.isArray(ch.templates) ? ch.templates : []).slice(0, 40)
        .map(t => mapServer.sanitizeTemplate(t, user, t)).filter(Boolean),
      image: imageId ? { id: imageId,
        w: backupNum(ch.image.w, 1400, 50, 8192), h: backupNum(ch.image.h, 1000, 50, 8192),
        name: backupStr(ch.image.name, 80), bytes: backupNum(ch.image.bytes, 0, 0, 1e8),
        mime: backupStr(ch.image.mime, 40), source: backupStr(ch.image.source, 20) } : null
    });
  }
  if (channels.length) {
    camp.mapChannels = channels;
    camp.activeChannelId = channels.some(ch => ch.id === src.activeChannelId)
      ? src.activeChannelId : channels[0].id;
    camp.channelsVersion = 1;
  }
  mapServer.ensureChannels(camp);
  // Leva 2 (música/tabelas/loja/handouts/sessões) saneada; imagem de
  // handout só volta se ainda existir e quem importa puder vê-la.
  leva2Server.importData(camp, src.leva2, user);
  if (src.plus) campaignPlus.plus.importData(camp, user, src.plus, campaignPlus.ctxOf(state));
  for (const h of camp.leva2.handouts) h.imageId = await keepImageRef(h.imageId, user);
  if (camp.mapChannels.every(ch => ch.hidden)) camp.mapChannels[0].hidden = false;
  if (!camp.mapChannels.find(ch => ch.id === camp.activeChannelId) ||
      camp.mapChannels.find(ch => ch.id === camp.activeChannelId).hidden) {
    const firstOpen = camp.mapChannels.find(ch => !ch.hidden);
    if (firstOpen) camp.activeChannelId = firstOpen.id;
  }
  state.campaigns.push(camp);
  // Fichas do próprio jogador no backup dele: voltam como fichas novas
  // ligadas à campanha importada, respeitando o limite de 5.
  let charactersCreated = 0, charactersSkipped = 0;
  if (Array.isArray(src.myCharacters)) {
    for (const raw of src.myCharacters.slice(0, 20)) {
      if (!raw || !backupStr(raw.name, 80).trim()) { charactersSkipped++; continue; }
      const mine = state.characters.filter(c => c.ownerId === user.id).length;
      if (!user.isAdmin && mine >= 5) { charactersSkipped++; continue; }
      const c = Object.assign({ id: state.seq++, ownerId: user.id, campaignIds: [camp.id], hpMark: false },
        await importCharacterData(raw, user));
      state.characters.push(c);
      await migratePortrait(c);
      charactersCreated++;
    }
  }
  // Feed público volta pra campanha nova; sussurro não (sem os membros,
  // não há destinatário — fica só no arquivo exportado).
  let rollsRestored = 0, rollsSkipped = 0;
  if (Array.isArray(src.rolls)) {
    for (const r of src.rolls.slice(-4000)) {
      if (!r || r.whisper) { rollsSkipped++; continue; }
      const at = r.at && !isNaN(Date.parse(r.at)) ? new Date(r.at).toISOString() : new Date().toISOString();
      if (r.kind === 'chat') {
        if (!backupStr(r.text, 1000).trim()) { rollsSkipped++; continue; }
        pushRoll({ id: state.seq++, kind: 'chat', ownerId: user.id,
          campaignId: camp.id, characterName: backupStr(r.characterName, 80),
          username: backupStr(r.username, 60), text: backupStr(r.text, 1000), at,
          whisperToId: null, whisperToName: '',
          asNpc: !!r.asNpc, npcName: r.asNpc ? backupStr(r.npcName, 60) : '',
          spell: sanitizeSpellCast(r.spell) || undefined });
      } else {
        pushRoll({ id: state.seq++, ownerId: user.id, campaignId: camp.id,
          characterName: backupStr(r.characterName, 80),
          label: backupStr(r.label, 80) || 'Rolagem',
          detail: backupStr(r.detail, 300),
          total: backupNum(r.total, 0, -100000, 100000), at });
      }
      rollsRestored++;
    }
    if (state.rolls.length > 8000) state.rolls.splice(0, state.rolls.length - 8000);
  }
  return { campaign: camp, charactersCreated, charactersSkipped, rollsRestored, rollsSkipped };
}

initDb().then(() => {
  http.createServer((req, res) => handle(req, res).catch(e => { console.error(e); send(res, 500, { error: 'Erro interno.' }); }))
    .listen(PORT, () => console.log('CODEX rodando na porta ' + PORT));
}).catch(e => { console.error('Falha ao iniciar banco:', e); process.exit(1); });
