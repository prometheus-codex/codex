// CODEX — Vincular a conta do Discord (OAuth2, escopo identify).
// Importa foto de perfil e nome do Discord pro perfil do site.
// Segredos SÓ em variável de ambiente, nunca no código:
//   DISCORD_CLIENT_ID      (Application ID do app no portal do Discord)
//   DISCORD_CLIENT_SECRET  (Client Secret do mesmo app)
//   DISCORD_REDIRECT_URI   (opcional; padrão: <origem do site>/api/discord/callback)
// Sem as variáveis o site funciona normal e o perfil mostra o que falta.
// DISCORD_API_BASE existe só pra teste local com um Discord de mentira.
'use strict';
const crypto = require('crypto');

function config() {
  return {
    clientId: (process.env.DISCORD_CLIENT_ID || '').trim(),
    clientSecret: (process.env.DISCORD_CLIENT_SECRET || '').trim(),
    redirectUri: (process.env.DISCORD_REDIRECT_URI || '').trim(),
    apiBase: (process.env.DISCORD_API_BASE || 'https://discord.com/api').replace(/\/$/, ''),
    oauthBase: (process.env.DISCORD_OAUTH_BASE || 'https://discord.com').replace(/\/$/, ''),
    cdnBase: (process.env.DISCORD_CDN_BASE || 'https://cdn.discordapp.com').replace(/\/$/, '')
  };
}
function missing() {
  const c = config();
  const out = [];
  if (!c.clientId) out.push('DISCORD_CLIENT_ID');
  if (!c.clientSecret) out.push('DISCORD_CLIENT_SECRET');
  return out;
}
function configured() { return missing().length === 0; }
// URI de retorno: a da variável, ou a derivada do endereço acessado.
// No portal do Discord (OAuth2 → Redirects) precisa estar cadastrada
// EXATAMENTE esta URI, senão o Discord recusa a autorização.
function redirectUri(req) {
  const c = config();
  if (c.redirectUri) return c.redirectUri;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  return proto + '://' + host + '/api/discord/callback';
}

// Estado anti-CSRF: aleatório, amarrado à conta logada, vale 10 min
// e só pode ser usado uma vez. Fica em memória (reinício = refazer).
const pendingStates = new Map(); // state -> { userId, expires }
function newState(userId) {
  const now = Date.now();
  for (const [k, v] of pendingStates) if (v.expires < now) pendingStates.delete(k);
  const state = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, { userId, expires: now + 10 * 60 * 1000 });
  return state;
}
function consumeState(state, userId) {
  const hit = pendingStates.get(String(state || ''));
  if (!hit) return false;
  pendingStates.delete(String(state));
  return hit.userId === userId && hit.expires >= Date.now();
}
function authorizeUrl(req, userId) {
  const c = config();
  const q = new URLSearchParams({
    client_id: c.clientId, response_type: 'code',
    redirect_uri: redirectUri(req), scope: 'identify',
    state: newState(userId), prompt: 'consent'
  });
  return c.oauthBase + '/oauth2/authorize?' + q.toString();
}

async function fetchWithTimeout(url, options, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 15000);
  try { return await fetch(url, Object.assign({}, options, { signal: ctrl.signal })); }
  finally { clearTimeout(timer); }
}
// Troca o código pelo token e lê quem é a pessoa no Discord.
// O token é usado uma vez aqui e descartado (nada fica guardado).
async function exchangeCode(req, code) {
  const c = config();
  const tokenRes = await fetchWithTimeout(c.apiBase + '/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.clientId, client_secret: c.clientSecret,
      grant_type: 'authorization_code', code: String(code || ''),
      redirect_uri: redirectUri(req)
    }).toString()
  });
  const token = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !token.access_token) {
    throw new Error('O Discord recusou a autorização. Tente vincular de novo.');
  }
  const meRes = await fetchWithTimeout(c.apiBase + '/users/@me', {
    headers: { Authorization: 'Bearer ' + token.access_token }
  });
  const me = await meRes.json().catch(() => ({}));
  if (!meRes.ok || !/^\d{5,25}$/.test(String(me.id || ''))) {
    throw new Error('Não consegui ler seu perfil do Discord. Tente de novo.');
  }
  return me;
}
// URL da foto no CDN do Discord (montada aqui, nunca vem do cliente).
// Sem foto própria, o Discord usa um avatar padrão pelo id.
function avatarUrl(discordUser) {
  const c = config();
  if (discordUser.avatar) {
    return c.cdnBase + '/avatars/' + discordUser.id + '/' +
      discordUser.avatar + '.png?size=256';
  }
  let idx = 0;
  try { idx = Number((BigInt(discordUser.id) >> 22n) % 6n); } catch (e) { idx = 0; }
  return c.cdnBase + '/embed/avatars/' + idx + '.png';
}
// Baixa a foto pra hospedar no site (igual retrato): se o Discord
// trocar a foto depois, a do perfil continua a importada. Devolve
// null se não der (o vínculo vale mesmo sem a foto).
// Lê com teto durante a leitura (não baixa tudo pra conferir depois).
async function readLimited(res, maxBytes) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buffer = Buffer.from(await res.arrayBuffer());
    return buffer.length > maxBytes ? null : buffer;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (e) { /* já fechou */ }
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
async function downloadAvatar(discordUser) {
  try {
    const res = await fetchWithTimeout(avatarUrl(discordUser), {}, 15000);
    if (!res.ok) return null;
    const type = String(res.headers.get('content-type') || '').split(';')[0].trim();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return null;
    const buffer = await readLimited(res, 2 * 1024 * 1024);
    if (!buffer || !buffer.length) return null;
    return { buffer, mime: type };
  } catch (e) { return null; }
}

module.exports = {
  config, missing, configured, redirectUri,
  authorizeUrl, consumeState, exchangeCode, avatarUrl, downloadAvatar
};
