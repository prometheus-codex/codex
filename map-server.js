// CODEX — mapa da campanha (estilo Owlbear Rodeo, leve para celular).
// Estado enxuto dentro da campanha: grade, tokens, névoa (retângulos),
// traços simplificados, textos e pings. A imagem fica separada
// (campaign.mapImage) para o polling não retransmitir megabytes:
// o cliente só recebe a imagem quando imageVersion muda.
// Sincronização por operações (ops) com versão: cada cliente envia só o
// que mudou (debounce no cliente), o servidor aplica sobre o estado atual
// e incrementa a versão — ninguém sobrescreve o mapa inteiro do outro.
'use strict';

const LIMITS = {
  tokens: 200, fog: 300, strokes: 300, strokePoints: 600,
  texts: 100, pings: 30, opsPerRequest: 200,
  imageChars: 2600000, // ~1,9 MB de imagem em base64
  coord: 100000
};

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const id = v => str(v, 64).replace(/[^a-zA-Z0-9_-]/g, '');
const color = v => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : '#1d7fd1';

function defaultMap() {
  return {
    version: 1, imageVersion: 0, updatedAt: Date.now(),
    grid: { cell: 70, on: true },
    tokens: [], fog: [], strokes: [], texts: [], pings: []
  };
}
function ensureMap(campaign) {
  if (!campaign.map || typeof campaign.map !== 'object') campaign.map = defaultMap();
  const m = campaign.map;
  m.version = num(m.version, 1, 1, 1e9);
  m.imageVersion = num(m.imageVersion, 0, 0, 1e9);
  m.grid = m.grid && typeof m.grid === 'object' ? m.grid : { cell: 70, on: true };
  m.grid.cell = num(m.grid.cell, 70, 24, 200);
  m.grid.on = m.grid.on !== false;
  for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings']) {
    if (!Array.isArray(m[k])) m[k] = [];
  }
  prunePings(m);
  return m;
}
function prunePings(m) {
  const now = Date.now();
  m.pings = m.pings.filter(p => p && now - (p.at || 0) < 8000).slice(-LIMITS.pings);
}
function ensureCode(campaign) {
  if (!campaign.code) {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    campaign.code = code;
  }
  if (!Array.isArray(campaign.memberIds)) campaign.memberIds = [];
  return campaign.code;
}
function isOwner(campaign, user) { return !!user && (user.isAdmin || campaign.ownerId === user.id); }
function canAccess(campaign, user) {
  return !!user && (isOwner(campaign, user) || (campaign.memberIds || []).includes(user.id));
}

function sanitizeToken(t, user, existing) {
  const base = existing || {};
  return {
    id: id(t.id) || base.id || ('t' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    name: str(t.name != null ? t.name : base.name, 40) || 'Token',
    x: num(t.x != null ? t.x : base.x, 0, -LIMITS.coord, LIMITS.coord),
    y: num(t.y != null ? t.y : base.y, 0, -LIMITS.coord, LIMITS.coord),
    size: [1, 2, 3].includes(Number(t.size)) ? Number(t.size) : (base.size || 1),
    color: color(t.color || base.color),
    charId: t.charId != null ? num(t.charId, 0, 0, 1e9) || null : (base.charId || null),
    ownerId: base.ownerId || user.id,
    hp: t.hp == null && base.hp == null ? null : num(t.hp != null ? t.hp : base.hp, 0, -999, 9999),
    hpMax: t.hpMax == null && base.hpMax == null ? null : num(t.hpMax != null ? t.hpMax : base.hpMax, 0, 0, 9999),
    hidden: t.hidden != null ? !!t.hidden : !!base.hidden,
    locked: t.locked != null ? !!t.locked : !!base.locked
  };
}
function sanitizeRect(r) {
  if (!r) return null;
  let x = num(r.x, 0, -LIMITS.coord, LIMITS.coord);
  let y = num(r.y, 0, -LIMITS.coord, LIMITS.coord);
  let w = num(r.w, 0, -LIMITS.coord, LIMITS.coord);
  let h = num(r.h, 0, -LIMITS.coord, LIMITS.coord);
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  if (w < 4 || h < 4) return null;
  return { id: id(r.id) || ('f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), x, y, w, h };
}
function sanitizeStroke(s, user) {
  if (!s || !Array.isArray(s.points)) return null;
  const pts = [];
  for (const p of s.points.slice(0, LIMITS.strokePoints)) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const x = Math.round(num(p[0], 0, -LIMITS.coord, LIMITS.coord));
    const y = Math.round(num(p[1], 0, -LIMITS.coord, LIMITS.coord));
    const last = pts[pts.length - 1];
    if (!last || Math.abs(x - last[0]) + Math.abs(y - last[1]) >= 3) pts.push([x, y]);
  }
  if (pts.length < 2) return null;
  return {
    id: id(s.id) || ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    color: color(s.color), width: num(s.width, 4, 1, 24),
    points: pts, ownerId: user.id
  };
}

// Aplica ops respeitando permissões. Retorna {applied, rejected:[motivos]}.
// Dono/admin: imagem, grade, névoa, apagar tudo, travar/esconder tokens.
// Jogadores: mover token destravado, desenhar, texto, ping, token do
// próprio personagem e PV do próprio token.
function applyOps(campaign, user, ops, characters) {
  const m = ensureMap(campaign);
  const owner = isOwner(campaign, user);
  let applied = 0;
  const rejected = [];
  for (const op of (Array.isArray(ops) ? ops : []).slice(0, LIMITS.opsPerRequest)) {
    if (!op || typeof op.type !== 'string') { rejected.push('op inválida'); continue; }
    let ok = false;
    switch (op.type) {
      case 'token.add': {
        const t = sanitizeToken(op.token || {}, user);
        const linked = t.charId && (characters || []).find(c => c.id === t.charId);
        const ownChar = !!linked && linked.ownerId === user.id;
        if (!owner && !ownChar) { rejected.push('só o mestre adiciona tokens livres'); break; }
        if (m.tokens.length >= LIMITS.tokens) { rejected.push('limite de tokens'); break; }
        if (!owner) { t.hidden = false; t.locked = false; }
        m.tokens = m.tokens.filter(x => x.id !== t.id);
        m.tokens.push(t); ok = true; break;
      }
      case 'token.move': {
        const t = m.tokens.find(x => x.id === id(op.id));
        if (!t) { rejected.push('token não encontrado'); break; }
        if (t.locked && !owner) { rejected.push('token travado'); break; }
        if (t.hidden && !owner) { rejected.push('token oculto'); break; }
        t.x = num(op.x, t.x, -LIMITS.coord, LIMITS.coord);
        t.y = num(op.y, t.y, -LIMITS.coord, LIMITS.coord);
        ok = true; break;
      }
      case 'token.update': {
        const t = m.tokens.find(x => x.id === id(op.id));
        if (!t) { rejected.push('token não encontrado'); break; }
        const patch = op.patch || {};
        const mine = t.ownerId === user.id;
        if (!owner && !mine) {
          // jogador só mexe no PV de token visível (dano/cura na mesa)
          if (patch.hp == null && patch.hpMax == null) { rejected.push('sem permissão no token'); break; }
          if (patch.hp != null) t.hp = num(patch.hp, t.hp || 0, -999, 9999);
          if (patch.hpMax != null) t.hpMax = num(patch.hpMax, t.hpMax || 0, 0, 9999);
          ok = true; break;
        }
        const merged = sanitizeToken(Object.assign({}, t, patch), user, t);
        if (!owner) { merged.hidden = t.hidden; merged.locked = t.locked; }
        Object.assign(t, merged); ok = true; break;
      }
      case 'token.remove': {
        const t = m.tokens.find(x => x.id === id(op.id));
        if (!t) { ok = true; break; }
        if (!owner && t.ownerId !== user.id) { rejected.push('sem permissão no token'); break; }
        m.tokens = m.tokens.filter(x => x.id !== t.id); ok = true; break;
      }
      case 'grid.set': {
        if (!owner) { rejected.push('só o mestre muda a grade'); break; }
        if (op.cell != null) m.grid.cell = num(op.cell, m.grid.cell, 24, 200);
        if (op.on != null) m.grid.on = !!op.on;
        ok = true; break;
      }
      case 'fog.add': {
        if (!owner) { rejected.push('só o mestre mexe na névoa'); break; }
        const r = sanitizeRect(op.rect);
        if (!r || m.fog.length >= LIMITS.fog) { rejected.push('retângulo inválido ou limite de névoa'); break; }
        m.fog.push(r); ok = true; break;
      }
      case 'fog.set': {
        if (!owner) { rejected.push('só o mestre mexe na névoa'); break; }
        m.fog = (Array.isArray(op.rects) ? op.rects : []).slice(0, LIMITS.fog)
          .map(sanitizeRect).filter(Boolean);
        ok = true; break;
      }
      case 'fog.clear': {
        if (!owner) { rejected.push('só o mestre mexe na névoa'); break; }
        m.fog = []; ok = true; break;
      }
      case 'stroke.add': {
        const s = sanitizeStroke(op.stroke, user);
        if (!s) { rejected.push('traço inválido'); break; }
        m.strokes.push(s);
        if (m.strokes.length > LIMITS.strokes) m.strokes = m.strokes.slice(-LIMITS.strokes);
        ok = true; break;
      }
      case 'strokes.clear': {
        m.strokes = owner && op.all ? [] : m.strokes.filter(s => s.ownerId !== user.id);
        ok = true; break;
      }
      case 'text.add': {
        const t = op.text || {};
        const label = str(t.label, 80).trim();
        if (!label || m.texts.length >= LIMITS.texts) { rejected.push('texto inválido ou limite'); break; }
        m.texts.push({
          id: id(t.id) || ('x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
          label, x: num(t.x, 0, -LIMITS.coord, LIMITS.coord),
          y: num(t.y, 0, -LIMITS.coord, LIMITS.coord),
          color: color(t.color), ownerId: user.id
        });
        ok = true; break;
      }
      case 'text.remove': {
        const t = m.texts.find(x => x.id === id(op.id));
        if (t && !owner && t.ownerId !== user.id) { rejected.push('sem permissão no texto'); break; }
        m.texts = m.texts.filter(x => x.id !== id(op.id)); ok = true; break;
      }
      case 'ping': {
        m.pings.push({
          id: id(op.id) || ('p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
          x: num(op.x, 0, -LIMITS.coord, LIMITS.coord),
          y: num(op.y, 0, -LIMITS.coord, LIMITS.coord),
          color: color(op.color), name: str(user.username, 40), at: Date.now()
        });
        prunePings(m); ok = true; break;
      }
      default: rejected.push('op desconhecida: ' + op.type);
    }
    if (ok) applied++;
  }
  if (applied > 0) { m.version++; m.updatedAt = Date.now(); }
  return { applied, rejected, version: m.version };
}

function setImage(campaign, user, image) {
  const m = ensureMap(campaign);
  if (!isOwner(campaign, user)) return { error: 'Só o mestre/admin troca a imagem do mapa.', code: 403 };
  if (image === null) {
    campaign.mapImage = null;
  } else {
    const dataUrl = String((image && image.dataUrl) || '');
    if (!/^data:image\/(webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(dataUrl)) {
      return { error: 'Imagem inválida (use WebP, JPEG ou PNG).', code: 400 };
    }
    if (dataUrl.length > LIMITS.imageChars) {
      return { error: 'Imagem grande demais mesmo comprimida (máx. ~1,9 MB). Tente uma menor.', code: 413 };
    }
    campaign.mapImage = {
      dataUrl,
      w: num(image.w, 1400, 50, 8192),
      h: num(image.h, 1000, 50, 8192),
      name: str(image.name, 80)
    };
  }
  m.imageVersion++;
  m.version++;
  m.updatedAt = Date.now();
  return { version: m.version, imageVersion: m.imageVersion };
}

// Visão do mapa para um usuário: jogador não recebe tokens ocultos;
// imagem só vai quando imageVersion do cliente está defasada.
function publicMap(campaign, user, since, clientImageVersion) {
  const m = ensureMap(campaign);
  const owner = isOwner(campaign, user);
  const base = { version: m.version, imageVersion: m.imageVersion, isOwner: owner };
  if (since != null && Number(since) === m.version) return Object.assign(base, { unchanged: true });
  const out = Object.assign(base, {
    grid: { cell: m.grid.cell, on: m.grid.on },
    tokens: m.tokens.filter(t => owner || !t.hidden),
    fog: m.fog, strokes: m.strokes, texts: m.texts, pings: m.pings,
    image: campaign.mapImage
      ? { w: campaign.mapImage.w, h: campaign.mapImage.h, name: campaign.mapImage.name || '' }
      : null
  });
  if (campaign.mapImage && Number(clientImageVersion) !== m.imageVersion) {
    out.imageDataUrl = campaign.mapImage.dataUrl;
  }
  return out;
}

module.exports = { LIMITS, ensureMap, ensureCode, isOwner, canAccess, applyOps, setImage, publicMap };
