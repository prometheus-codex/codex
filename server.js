// CODEX standalone — Node nativo, sem build step.
// Persistência: DATABASE_URL (Postgres, via pacote `pg`) ou arquivo JSON local (DATA_FILE).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const DATABASE_URL = process.env.DATABASE_URL || '';

let state = { users: [], sessions: [], characters: [], campaigns: [], rolls: [], seq: 1 };
let pgPool = null;

async function initDb() {
  if (DATABASE_URL.startsWith('postgres')) {
    const { Pool } = require('pg');
    pgPool = new Pool({ connectionString: DATABASE_URL, ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false } });
    await pgPool.query('CREATE TABLE IF NOT EXISTS codex_state (id INT PRIMARY KEY, data JSONB NOT NULL)');
    const r = await pgPool.query('SELECT data FROM codex_state WHERE id=1');
    if (r.rows.length) state = r.rows[0].data;
    else await save();
    console.log('Banco: Postgres (DATABASE_URL)');
  } else {
    if (fs.existsSync(DATA_FILE)) { try { state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { console.error('data.json inválido, começando vazio'); } }
    console.log('Banco: arquivo JSON local em ' + DATA_FILE + ' (no Render free o disco é efêmero — use DATABASE_URL)');
  }
  // Conta admin a partir de variável de ambiente (nunca embutida no código)
  const adminUser = process.env.ADMIN_USERNAME || 'Prometheus';
  const adminPass = process.env.ADMIN_PASSWORD || '';
  if (adminPass && !state.users.find(u => u.username.toLowerCase() === adminUser.toLowerCase())) {
    state.users.push(makeUser(adminUser, adminPass, true));
    await save();
    console.log('Conta admin criada: ' + adminUser);
  }
}
let saveTimer = null;
async function save() {
  if (pgPool) {
    await pgPool.query('INSERT INTO codex_state(id,data) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET data=$1', [JSON.stringify(state)]);
  } else {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state));
  }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(() => save().catch(e => console.error(e)), 150); }

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(test));
}
function makeUser(username, password, isAdmin) {
  return { id: state.seq++, username, pass: hashPassword(password), isAdmin: !!isAdmin, rollControl: null };
}
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  state.sessions.push({ token, userId, at: Date.now() });
  return token;
}
function userFromReq(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/codex_session=([a-f0-9]+)/);
  if (!m) return null;
  const s = state.sessions.find(x => x.token === m[1]);
  return s ? state.users.find(u => u.id === s.userId) : null;
}
function send(res, code, obj, headers) {
  const body = JSON.stringify(obj);
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, headers || {}));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 15 * 1024 * 1024) { reject(new Error('grande demais')); req.destroy(); } chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { resolve({}); } });
    req.on('error', reject);
  });
}
const mod = s => Math.floor((s - 10) / 2);
const profForLevel = l => 2 + Math.floor((l - 1) / 4);
const SLOT_TABLE = { full: [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]],
  half: [[],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]],
  pact: [[1],[2],[2],[2],[2],[2],[2],[2],[2],[2],[3],[3],[3],[3],[3],[3],[4],[4],[4],[4]] };
const CASTER = { Bardo:'full', Clérigo:'full', Druida:'full', Feiticeiro:'full', Mago:'full', Paladino:'half', Patrulheiro:'half', Bruxo:'pact' };
const HIT_DIE = { Bárbaro:12, Guerreiro:10, Paladino:10, Patrulheiro:10, Bardo:8, Clérigo:8, Druida:8, Monge:8, Ladino:8, Bruxo:8, Feiticeiro:6, Mago:6, Artífice:8 };
function slotsFor(className, level) {
  const kind = CASTER[className]; if (!kind) return [];
  const row = SLOT_TABLE[kind][Math.min(level, 20) - 1] || [];
  if (kind === 'pact') { const lvl = Math.min(5, Math.ceil(level / 2)); return row.length ? [{ level: lvl, max: row[0], used: 0 }] : []; }
  return row.map((max, i) => ({ level: i + 1, max, used: 0 }));
}
function rollExpr(expr) {
  const m = String(expr).trim().toLowerCase().match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/);
  if (!m) return null;
  const n = Math.min(100, parseInt(m[1] || '1', 10)), sides = parseInt(m[2], 10);
  const bonus = m[3] ? parseInt(m[3].replace(/\s/g, ''), 10) : 0;
  const dice = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * sides));
  return { dice, bonus, total: dice.reduce((a, b) => a + b, 0) + bonus, sides };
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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (!p.startsWith('/api/')) {
    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.join(__dirname, 'public', path.normalize(file));
    if (!full.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    return fs.createReadStream(full).pipe(res);
  }
  const body = req.method === 'POST' ? await readBody(req) : {};
  const me = userFromReq(req);
  const needAuth = () => { if (!me) { send(res, 401, { error: 'Faça login.' }); return true; } return false; };

  if (p === '/api/register' && req.method === 'POST') {
    const { username, password } = body;
    if (!username || !password || password.length < 4) return send(res, 400, { error: 'Login e senha (mín. 4) obrigatórios.' });
    if (state.users.find(u => u.username.toLowerCase() === username.toLowerCase())) return send(res, 409, { error: 'Esse login já existe.' });
    const u = makeUser(username.trim(), password, false); state.users.push(u);
    const token = newSession(u.id); saveSoon();
    return send(res, 200, { username: u.username, isAdmin: false }, { 'Set-Cookie': `codex_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000` });
  }
  if (p === '/api/login' && req.method === 'POST') {
    const u = state.users.find(x => x.username.toLowerCase() === String(body.username || '').toLowerCase());
    if (!u || !checkPassword(String(body.password || ''), u.pass)) return send(res, 401, { error: 'Login ou senha errados.' });
    const token = newSession(u.id); saveSoon();
    return send(res, 200, { username: u.username, isAdmin: u.isAdmin }, { 'Set-Cookie': `codex_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000` });
  }
  if (p === '/api/logout') { state.sessions = state.sessions.filter(s => s.userId !== (me && me.id)); saveSoon(); return send(res, 200, { ok: true }, { 'Set-Cookie': 'codex_session=; Path=/; Max-Age=0' }); }
  if (p === '/api/me') return send(res, 200, me ? { username: me.username, isAdmin: me.isAdmin } : { username: null });

  if (needAuth()) return;

  if (p === '/api/characters' && req.method === 'GET') {
    return send(res, 200, { characters: state.characters.filter(c => c.ownerId === me.id), limit: me.isAdmin ? null : 5 });
  }
  if (p === '/api/characters' && req.method === 'POST') {
    const mine = state.characters.filter(c => c.ownerId === me.id);
    if (!me.isAdmin && mine.length >= 5) return send(res, 403, { error: 'Limite de 5 personagens. Apague um para substituir.' });
    const d = body.data || {};
    if (!d.name) return send(res, 400, { error: 'Nome obrigatório.' });
    const c = Object.assign({ id: state.seq++, ownerId: me.id, campaignIds: body.campaignId ? [body.campaignId] : [] }, sanitizeChar(d));
    state.characters.push(c); saveSoon();
    return send(res, 200, { id: c.id });
  }
  if (p === '/api/characters/update' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    Object.assign(c, sanitizeChar(body.data || {})); saveSoon();
    return send(res, 200, { ok: true });
  }
  if (p === '/api/characters/delete' && req.method === 'POST') {
    state.characters = state.characters.filter(x => !(x.id === body.id && x.ownerId === me.id)); saveSoon();
    return send(res, 200, { ok: true });
  }
  if (p === '/api/characters/levelup' && req.method === 'POST') {
    const c = state.characters.find(x => x.id === body.id && x.ownerId === me.id);
    if (!c) return send(res, 404, { error: 'Personagem não encontrado.' });
    if (c.level >= 20) return send(res, 400, { error: 'Nível máximo.' });
    const die = HIT_DIE[c.className] || 8;
    const gain = (body.mode === 'roll' ? 1 + Math.floor(Math.random() * die) : Math.floor(die / 2) + 1) + mod(c.abilities.con);
    c.level += 1; c.hpMax += Math.max(1, gain); c.hpCurrent += Math.max(1, gain);
    c.proficiencyBonus = profForLevel(c.level);
    const oldUsed = {}; (c.spellSlots || []).forEach(s => oldUsed[s.level] = s.used);
    c.spellSlots = slotsFor(c.className, c.level).map(s => ({ ...s, used: Math.min(oldUsed[s.level] || 0, s.max) }));
    c.levelHistory = (c.levelHistory || []).concat([{ level: c.level, hpGain: Math.max(1, gain), at: new Date().toISOString() }]);
    saveSoon();
    return send(res, 200, { character: c, hpGain: Math.max(1, gain) });
  }
  if (p === '/api/campaigns' && req.method === 'GET') {
    return send(res, 200, { campaigns: state.campaigns.filter(c => c.ownerId === me.id) });
  }
  if (p === '/api/campaigns' && req.method === 'POST') {
    if (!body.name) return send(res, 400, { error: 'Nome da campanha obrigatório.' });
    const c = { id: state.seq++, ownerId: me.id, name: String(body.name).slice(0, 80), description: String(body.description || '').slice(0, 500) };
    state.campaigns.push(c); saveSoon();
    return send(res, 200, { id: c.id });
  }
  if (p === '/api/campaigns/delete' && req.method === 'POST') {
    state.campaigns = state.campaigns.filter(x => !(x.id === body.id && x.ownerId === me.id));
    state.characters.forEach(ch => ch.campaignIds = (ch.campaignIds || []).filter(id => id !== body.id));
    saveSoon(); return send(res, 200, { ok: true });
  }
  if (p === '/api/link' && req.method === 'POST') {
    const ch = state.characters.find(x => x.id === body.characterId && x.ownerId === me.id);
    const camp = state.campaigns.find(x => x.id === body.campaignId && x.ownerId === me.id);
    if (!ch || !camp) return send(res, 404, { error: 'Não encontrado.' });
    ch.campaignIds = ch.campaignIds || [];
    if (body.link === false) ch.campaignIds = ch.campaignIds.filter(id => id !== camp.id);
    else if (!ch.campaignIds.includes(camp.id)) ch.campaignIds.push(camp.id);
    saveSoon(); return send(res, 200, { ok: true });
  }
  if (p === '/api/roll' && req.method === 'POST') {
    let result, detail;
    if (body.expr) {
      result = rollExpr(body.expr);
      if (!result) return send(res, 400, { error: 'Expressão inválida. Ex.: 2d6+3' });
      detail = `${body.expr} → [${result.dice.join(', ')}]${result.bonus ? (result.bonus > 0 ? '+' : '') + result.bonus : ''}`;
    } else {
      const bonus = parseInt(body.bonus || 0, 10);
      let dice = [1 + Math.floor(Math.random() * 20)];
      if (body.mode === 'adv' || body.mode === 'dis') dice.push(1 + Math.floor(Math.random() * 20));
      let kept = body.mode === 'adv' ? Math.max(...dice) : body.mode === 'dis' ? Math.min(...dice) : dice[0];
      // Controle discreto do admin: vale uma rolagem, sem marca no feed.
      if (me.isAdmin && me.rollControl) {
        if (me.rollControl.kind === 'exact') kept = Math.max(1, Math.min(20, me.rollControl.value));
        else kept = Math.max(kept, Math.max(1, Math.min(20, me.rollControl.value)));
        dice = [kept]; me.rollControl = null;
      }
      result = { dice, bonus, total: kept + bonus, kept, crit: kept === 20, fumble: kept === 1 };
      detail = `d20 [${dice.join(', ')}]${bonus ? (bonus > 0 ? '+' : '') + bonus : ''}${result.crit ? ' — CRÍTICO' : result.fumble ? ' — FALHA NATURAL' : ''}`;
    }
    const roll = { id: state.seq++, ownerId: me.id, campaignId: body.campaignId || null, characterName: String(body.characterName || '').slice(0, 80), label: String(body.label || 'Rolagem').slice(0, 80), detail, total: result.total, at: new Date().toISOString() };
    state.rolls.push(roll); saveSoon();
    return send(res, 200, { roll, dice: result.dice, crit: !!result.crit, fumble: !!result.fumble });
  }
  if (p === '/api/rolls' && req.method === 'GET') {
    const campId = parseInt(url.searchParams.get('campaignId') || '0', 10);
    const rolls = state.rolls.filter(r => r.ownerId === me.id && (!campId || r.campaignId === campId)).slice(-100).reverse();
    return send(res, 200, { rolls });
  }
  if (p === '/api/rollcontrol' && req.method === 'POST') {
    if (!me.isAdmin) return send(res, 403, { error: 'Sem acesso.' });
    me.rollControl = body.clear ? null : { kind: body.kind === 'min' ? 'min' : 'exact', value: parseInt(body.value, 10) || 20 };
    saveSoon(); return send(res, 200, { ok: true, active: !!me.rollControl });
  }
  if (p === '/api/import-pdf' && req.method === 'POST') {
    if (!body.base64) return send(res, 400, { error: 'Arquivo não recebido.' });
    const buf = Buffer.from(body.base64, 'base64');
    const { text, fields } = extractPdfText(buf);
    if (!text && !Object.keys(fields).length) return send(res, 200, { draft: null, warning: 'Não achei texto nesse PDF (pode ser imagem escaneada). Use a criação guiada ou preencha manualmente.' });
    return send(res, 200, { draft: parseSheetText(text, fields), fieldsFound: Object.keys(fields).length });
  }
  return send(res, 404, { error: 'Rota não encontrada.' });
}
function sanitizeChar(d) {
  const num = (v, def, min, max) => { const n = parseInt(v, 10); return isNaN(n) ? def : Math.max(min, Math.min(max, n)); };
  const ab = d.abilities || {};
  return {
    name: String(d.name || '').slice(0, 80), className: String(d.className || '').slice(0, 60), subclass: String(d.subclass || '').slice(0, 60),
    level: num(d.level, 1, 1, 20), species: String(d.species || '').slice(0, 60), background: String(d.background || '').slice(0, 60),
    alignment: String(d.alignment || '').slice(0, 40), armorClass: num(d.armorClass, 10, 0, 40),
    hpCurrent: num(d.hpCurrent, 10, -100, 999), hpMax: num(d.hpMax, 10, 1, 999), hpTemp: num(d.hpTemp, 0, 0, 999),
    initiative: num(d.initiative, 0, -10, 30), speed: String(d.speed || '9 m').slice(0, 30),
    proficiencyBonus: num(d.proficiencyBonus, profForLevel(num(d.level, 1, 1, 20)), 0, 10),
    abilities: { str: num(ab.str, 10, 1, 30), dex: num(ab.dex, 10, 1, 30), con: num(ab.con, 10, 1, 30), int: num(ab.int, 10, 1, 30), wis: num(ab.wis, 10, 1, 30), cha: num(ab.cha, 10, 1, 30) },
    saveProficiencies: d.saveProficiencies || {}, skills: d.skills || {},
    attacks: Array.isArray(d.attacks) ? d.attacks.slice(0, 30) : [],
    spells: Array.isArray(d.spells) ? d.spells.slice(0, 120) : [],
    spellSlots: Array.isArray(d.spellSlots) ? d.spellSlots.slice(0, 9) : slotsFor(d.className, num(d.level, 1, 1, 20)),
    spellAttackBonus: d.spellAttackBonus == null ? null : num(d.spellAttackBonus, 0, -10, 30),
    spellSaveDc: d.spellSaveDc == null ? null : num(d.spellSaveDc, 10, 0, 40),
    feats: Array.isArray(d.feats) ? d.feats.slice(0, 40) : [],
    inventory: Array.isArray(d.inventory) ? d.inventory.slice(0, 200) : [],
    features: String(d.features || '').slice(0, 12000), notes: String(d.notes || '').slice(0, 8000),
    levelHistory: Array.isArray(d.levelHistory) ? d.levelHistory.slice(0, 40) : []
  };
}

initDb().then(() => {
  http.createServer((req, res) => handle(req, res).catch(e => { console.error(e); send(res, 500, { error: 'Erro interno.' }); }))
    .listen(PORT, () => console.log('CODEX rodando na porta ' + PORT));
}).catch(e => { console.error('Falha ao iniciar banco:', e); process.exit(1); });
