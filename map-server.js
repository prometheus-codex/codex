// CODEX — mapa da campanha (estilo Owlbear Rodeo, leve para celular).
// Cada campanha tem vários CANAIS/cenas, cada canal com seu próprio mapa
// (imagem, grade, tokens, névoa, traços, textos, pings) e um canal ativo
// que os jogadores seguem. A imagem NÃO mora mais no estado: o canal guarda
// só a referência {id,w,h,name} e os bytes ficam no armazenamento de
// imagens do servidor (tabela própria no Postgres / pasta local), servidos
// por rota com cache — o polling nunca retransmite megabytes.
// Sincronização por operações (ops) com versão por canal: cada cliente
// envia só o que mudou (debounce no cliente), o servidor aplica sobre o
// estado atual e incrementa a versão — ninguém sobrescreve o mapa do outro.
'use strict';
const crypto = require('crypto');

const LIMITS = {
  tokens: 200, fog: 300, strokes: 300, strokePoints: 600,
  texts: 100, pings: 30, templates: 40, targets: 100, opsPerRequest: 200,
  pins: 100, walls: 300, roofs: 60, exploredCells: 4000, combatEvents: 500,
  imageChars: 6000000, // teto do upload em base64 (~4,5 MB; cliente comprime p/ ~1,8 MB)
  channels: 20,
  coord: 100000
};
const WEATHERS = ['', 'chuva', 'neve', 'nevoa', 'brasas', 'vagalumes'];
const WALL_KINDS = ['wall', 'door', 'window'];
const SAVE_ATTRS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const id = v => str(v, 64).replace(/[^a-zA-Z0-9_-]/g, '');
const color = v => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : '#1d7fd1';

// As 15 condições do D&D (mesmos nomes de RULES.CONDITIONS em
// public/rules.js) — whitelist do campo conditions do token.
const CONDITIONS = ['Agarrado', 'Amedrontado', 'Atordoado', 'Caído', 'Cego',
  'Contido', 'Enfeitiçado', 'Envenenado', 'Exausto', 'Incapacitado',
  'Inconsciente', 'Invisível', 'Paralisado', 'Petrificado', 'Surdo'];
function sanitizeConditions(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const c of v) {
    if (CONDITIONS.includes(c) && !out.includes(c)) out.push(c);
    if (out.length >= CONDITIONS.length) break;
  }
  return out;
}
// Tipos de dano (resistência/vulnerabilidade/imunidade do token),
// normalizados sem acento pra comparar com o tipo do ataque.
// Duração das condições em rodadas: {condição: rodadas restantes}.
// Só condições ativas e da whitelist; 0/ausente = sem duração (manual).
function sanitizeConditionRounds(v, conditions) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const c of conditions || []) {
    const n = Math.round(num(v[c], 0, 0, 100));
    if (n > 0) out[c] = n;
  }
  return out;
}
function sanitizeSaves(v, base) {
  const out = {};
  const src = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const old = base && typeof base === 'object' ? base : {};
  for (const a of SAVE_ATTRS) {
    const raw = src[a] != null ? src[a] : old[a];
    if (raw != null && raw !== '') out[a] = Math.round(num(raw, 0, -10, 30));
  }
  return out;
}
function sanitizeDamageTypes(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    const t = String(x || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').trim().slice(0, 30);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 20) break;
  }
  return out;
}
// Modelos de área (templates): cone/esfera/cubo/linha/cilindro.
// size/width/height em QUADRADOS (1 quadrado = 1,5 m): cone e linha têm
// size = comprimento a partir da origem (ponta/início) na direção de
// angle (graus); esfera e cilindro têm size = raio (cilindro também tem
// height = altura); cubo tem size = lado, centrado na origem.
const TEMPLATE_KINDS = ['cone', 'sphere', 'cube', 'line', 'cylinder'];
function sanitizeTemplate(t, user, existing) {
  const base = existing || {};
  const kind = TEMPLATE_KINDS.includes(t && t.kind) ? t.kind
    : (TEMPLATE_KINDS.includes(base.kind) ? base.kind : null);
  if (!kind) return null;
  const pick = k => (t && t[k] != null ? t[k] : base[k]);
  const angle = num(pick('angle'), 0, -3600, 3600);
  return {
    id: id(t && t.id) || base.id || ('a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    kind,
    x: num(pick('x'), 0, -LIMITS.coord, LIMITS.coord),
    y: num(pick('y'), 0, -LIMITS.coord, LIMITS.coord),
    angle: Math.round((((angle % 360) + 360) % 360) * 10) / 10,
    size: num(pick('size'), 4, 0.5, 40),
    width: num(pick('width'), 1, 0.5, 10),
    height: num(pick('height'), 8, 0.5, 40),
    color: color(pick('color')),
    label: str(pick('label'), 40).trim(),
    ownerId: base.ownerId || (user ? user.id : null)
  };
}

// ---------- pins, paredes/portas/janelas, telhado (camada) ----------
// Pin: marcador do mestre ligado a tópico do mundo, NPC, handout ou
// texto livre. hidden = só o mestre recebe (filtrado no publicMap).
function sanitizePin(p, existing) {
  const base = existing || {};
  const pick = k => (p && p[k] != null ? p[k] : base[k]);
  const title = str(pick('title'), 80).trim();
  if (!title && !base.id) return null;
  return {
    id: id(p && p.id) || base.id || ('pin' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    x: num(pick('x'), 0, -LIMITS.coord, LIMITS.coord),
    y: num(pick('y'), 0, -LIMITS.coord, LIMITS.coord),
    title: title || base.title || 'Pin',
    text: str(pick('text'), 2000),
    icon: str(pick('icon'), 8) || '📌',
    color: color(pick('color')),
    hidden: pick('hidden') != null ? !!pick('hidden') : !!base.hidden,
    worldTopicId: id(pick('worldTopicId')),
    npcId: str(pick('npcId'), 40),
    handoutId: id(pick('handoutId'))
  };
}
// Parede: segmento. door abre/fecha (fechada bloqueia visão, aberta
// não); window não bloqueia visão; secret só o mestre recebe/mexe.
function sanitizeWall(w, existing) {
  const base = existing || {};
  const pick = k => (w && w[k] != null ? w[k] : base[k]);
  const kind = WALL_KINDS.includes(pick('kind')) ? pick('kind') : 'wall';
  const x1 = num(pick('x1'), 0, -LIMITS.coord, LIMITS.coord);
  const y1 = num(pick('y1'), 0, -LIMITS.coord, LIMITS.coord);
  const x2 = num(pick('x2'), x1, -LIMITS.coord, LIMITS.coord);
  const y2 = num(pick('y2'), y1, -LIMITS.coord, LIMITS.coord);
  if (Math.hypot(x2 - x1, y2 - y1) < 4 && !base.id) return null;
  return {
    id: id(w && w.id) || base.id || ('w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    kind, x1, y1, x2, y2,
    open: kind === 'door' ? !!pick('open') : false,
    secret: !!pick('secret')
  };
}
function wallBlocksVision(w) {
  return w && (w.kind === 'wall' || (w.kind === 'door' && !w.open));
}
// Telhado/copa: retângulo que cobre o mapa até um token do jogador
// entrar nele (aí some só pra esse jogador — ver publicMap).
function sanitizeRoof(r, existing) {
  const rect = sanitizeRect(Object.assign({}, existing || {}, r || {}));
  if (!rect) return null;
  rect.id = id(r && r.id) || (existing && existing.id) || rect.id;
  rect.label = str((r && r.label) != null ? r.label : (existing && existing.label), 60);
  rect.color = color((r && r.color) || (existing && existing.color) || '#5b3a1e');
  return rect;
}
// Geometria pura (visão poligonal / área / linha de visão).
function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1x = bx - ax, d1y = by - ay, d2x = dx - cx, d2y = dy - cy;
  const den = d1x * d2y - d1y * d2x;
  if (!den) return false;
  const t = ((cx - ax) * d2y - (cy - ay) * d2x) / den;
  const u = ((cx - ax) * d1y - (cy - ay) * d1x) / den;
  // t em (0,1): encostar na origem/alvo não bloqueia; u em [0,1].
  return t > 0.001 && t < 0.999 && u >= 0 && u <= 1;
}
function lineOfSight(x1, y1, x2, y2, walls) {
  for (const w of walls || []) {
    if (wallBlocksVision(w) && segmentsCross(x1, y1, x2, y2, w.x1, w.y1, w.x2, w.y2)) return false;
  }
  return true;
}
// Polígono de visão simplificado: raios em leque + cantos das paredes,
// cada raio para na primeira parede que bloqueia ou no raio de visão.
function visibilityPolygon(x, y, radius, walls) {
  const blockers = (walls || []).filter(wallBlocksVision);
  const angles = [];
  const RAYS = 72;
  for (let i = 0; i < RAYS; i++) angles.push(i / RAYS * Math.PI * 2);
  for (const w of blockers) {
    for (const [px, py] of [[w.x1, w.y1], [w.x2, w.y2]]) {
      if (Math.hypot(px - x, py - y) > radius * 1.5) continue;
      const a = Math.atan2(py - y, px - x);
      angles.push(a - 0.0015, a, a + 0.0015);
    }
  }
  angles.sort((a, b) => a - b);
  return angles.map(a => {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = radius;
    for (const w of blockers) {
      const ex = w.x2 - w.x1, ey = w.y2 - w.y1;
      const den = dx * ey - dy * ex;
      if (!den) continue;
      const t = ((w.x1 - x) * ey - (w.y1 - y) * ex) / den;
      const u = ((w.x1 - x) * dy - (w.y1 - y) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return [x + dx * best, y + dy * best];
  });
}
// Ponto dentro de modelo de área (mesma regra do cliente).
function pointInTemplate(t, x, y, cell) {
  const dx = x - t.x, dy = y - t.y;
  const a = -(t.angle || 0) * Math.PI / 180;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  const L = t.size * cell;
  if (t.kind === 'sphere' || t.kind === 'cylinder') return Math.hypot(dx, dy) <= L;
  if (t.kind === 'cube') return Math.abs(lx) <= L / 2 && Math.abs(ly) <= L / 2;
  if (t.kind === 'line') return lx >= 0 && lx <= L && Math.abs(ly) <= (t.width || 1) * cell / 2;
  return lx >= 0 && lx <= L && Math.abs(ly) <= Math.max(lx, 0) / 2; // cone
}
// Assistente de grade: imagem WxH com cols×rows quadrados -> célula +
// offset (a grade pode não começar no 0,0 da imagem). Com 2 pontos
// conhecidos a N quadrados de distância, idem (gridFromPoints).
function alignGrid(imageW, imageH, cols, rows) {
  const c = Math.max(1, Math.round(num(cols, 1, 1, 500)));
  const r = Math.max(1, Math.round(num(rows, 1, 1, 500)));
  const cellW = num(imageW, 0, 0, 100000) / c;
  const cellH = num(imageH, 0, 0, 100000) / r;
  const cell = Math.round(((cellW + cellH) / 2) * 10) / 10;
  return { cell: Math.max(24, Math.min(200, cell || 70)),
    offsetX: 0, offsetY: 0, cols: c, rows: r,
    exact: Math.abs(cellW - cellH) < 1 };
}
function gridFromPoints(p1, p2, squaresX, squaresY) {
  const sx = Math.max(1, num(squaresX, 1, 1, 500));
  const sy = Math.max(1, num(squaresY, sx, 1, 500));
  const cellX = Math.abs(num(p2 && p2.x, 0, -LIMITS.coord, LIMITS.coord) -
    num(p1 && p1.x, 0, -LIMITS.coord, LIMITS.coord)) / sx;
  const cellY = Math.abs(num(p2 && p2.y, 0, -LIMITS.coord, LIMITS.coord) -
    num(p1 && p1.y, 0, -LIMITS.coord, LIMITS.coord)) / sy;
  const cell = Math.max(24, Math.min(200,
    Math.round(((cellX || cellY) + (cellY || cellX)) / 2 * 10) / 10 || 70));
  const mod = v => ((v % cell) + cell) % cell;
  return { cell, offsetX: Math.round(mod(num(p1 && p1.x, 0, -LIMITS.coord, LIMITS.coord)) * 10) / 10,
    offsetY: Math.round(mod(num(p1 && p1.y, 0, -LIMITS.coord, LIMITS.coord)) * 10) / 10 };
}
// Registro de combate compartilhado com o escudo (gm-server lê o mesmo
// campaign.gmCombatLog): dano causado/levado/cura/quedas pro resumo.
function recordCombat(campaign, ev) {
  if (!Array.isArray(campaign.gmCombatLog)) campaign.gmCombatLog = [];
  const entry = {
    id: 'cb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    kind: ['damage', 'heal', 'down', 'save'].includes(ev && ev.kind) ? ev.kind : 'damage',
    source: str(ev && ev.source, 60), target: str(ev && ev.target, 60),
    amount: Math.round(num(ev && ev.amount, 0, 0, 99999)),
    label: str(ev && ev.label, 80),
    round: Math.round(num(ev && ev.round, 0, 0, 10000)) || null,
    at: new Date().toISOString()
  };
  if (!entry.amount && entry.kind !== 'down') return null;
  campaign.gmCombatLog.push(entry);
  if (campaign.gmCombatLog.length > LIMITS.combatEvents) {
    campaign.gmCombatLog = campaign.gmCombatLog.slice(-LIMITS.combatEvents);
  }
  return entry;
}
// Decrementa a duração das condições de todos os tokens dos canais;
// expirada sai da ficha do token. Retorna [{token, condition}].
function tickConditionRounds(campaign, channelId) {
  const expired = [];
  const channels = channelId
    ? [getChannel(campaign, channelId)].filter(Boolean)
    : ensureChannels(campaign);
  for (const ch of channels) {
    let changed = false;
    for (const t of ch.tokens || []) {
      if (!t.conditionRounds || !Object.keys(t.conditionRounds).length) continue;
      for (const c of Object.keys(t.conditionRounds)) {
        t.conditionRounds[c]--;
        changed = true;
        if (t.conditionRounds[c] <= 0) {
          delete t.conditionRounds[c];
          t.conditions = (t.conditions || []).filter(x => x !== c);
          expired.push({ tokenId: t.id, token: t.name, condition: c });
        }
      }
    }
    if (changed) { ch.version++; ch.updatedAt = Date.now(); }
  }
  return expired;
}

function defaultChannel(name) {
  return {
    id: 'ch' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: str(name, 60) || 'Mapa principal',
    hidden: false, // canal oculto: cenário em preparo, só o mestre vê
    version: 1, imageVersion: 0, updatedAt: Date.now(),
    grid: { cell: 70, on: true, offsetX: 0, offsetY: 0, shape: 'square' },
    dynamicLight: false, // iluminação dinâmica: jogador só vê no raio de visão/luz
    weather: '', // '' | chuva | neve | nevoa | brasas | vagalumes (visual)
    tokens: [], fog: [], strokes: [], texts: [], pings: [], templates: [], targets: [],
    pins: [], walls: [], roofs: [],
    explored: {}, // userId -> ["cx,cy"] células já vistas (névoa lembrada)
    image: null // {id,w,h,name,bytes,mime,source} — bytes no armazenamento de imagens
  };
}
function normalizeChannel(ch) {
  ch.id = id(ch.id) || defaultChannel().id;
  ch.name = str(ch.name, 60) || 'Mapa';
  ch.hidden = !!ch.hidden;
  ch.version = num(ch.version, 1, 1, 1e9);
  ch.imageVersion = num(ch.imageVersion, 0, 0, 1e9);
  ch.grid = ch.grid && typeof ch.grid === 'object' ? ch.grid : { cell: 70, on: true };
  ch.grid.cell = num(ch.grid.cell, 70, 24, 200);
  ch.grid.on = ch.grid.on !== false;
  ch.grid.offsetX = num(ch.grid.offsetX, 0, -1000, 1000);
  ch.grid.offsetY = num(ch.grid.offsetY, 0, -1000, 1000);
  ch.grid.shape = ch.grid.shape === 'hex' ? 'hex' : 'square';
  ch.dynamicLight = !!ch.dynamicLight;
  ch.weather = WEATHERS.includes(ch.weather) ? ch.weather : '';
  for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings', 'templates', 'targets',
    'pins', 'walls', 'roofs']) {
    if (!Array.isArray(ch[k])) ch[k] = [];
  }
  ch.pins = ch.pins.slice(0, LIMITS.pins).map(p => sanitizePin(p, p)).filter(Boolean);
  ch.walls = ch.walls.slice(0, LIMITS.walls).map(w => sanitizeWall(w, w)).filter(Boolean);
  ch.roofs = ch.roofs.slice(0, LIMITS.roofs).map(r => sanitizeRoof(r, r)).filter(Boolean);
  if (!ch.explored || typeof ch.explored !== 'object' || Array.isArray(ch.explored)) ch.explored = {};
  for (const uidKey of Object.keys(ch.explored)) {
    const cells = Array.isArray(ch.explored[uidKey]) ? ch.explored[uidKey] : [];
    ch.explored[uidKey] = [...new Set(cells.filter(c =>
      typeof c === 'string' && /^-?\d+,-?\d+$/.test(c)))].slice(-LIMITS.exploredCells);
    if (!ch.explored[uidKey].length) delete ch.explored[uidKey];
  }
  ch.templates = ch.templates.slice(0, LIMITS.templates)
    .map(t => sanitizeTemplate(t, null, t)).filter(Boolean);
  for (const t of ch.tokens) if (t && typeof t === 'object') {
    t.conditions = sanitizeConditions(t.conditions);
    t.conditionRounds = sanitizeConditionRounds(t.conditionRounds, t.conditions);
    t.saves = sanitizeSaves(t.saves);
    t.vision = num(t.vision, 0, 0, 60); t.light = num(t.light, 0, 0, 60);
    t.ac = t.ac == null ? null : num(t.ac, 10, 0, 40);
    t.resistances = sanitizeDamageTypes(t.resistances);
    t.vulnerabilities = sanitizeDamageTypes(t.vulnerabilities);
    t.immunities = sanitizeDamageTypes(t.immunities);
  }
  // Alvos: um por usuário (quem está mirando em qual token).
  const seenTargetUsers = new Set();
  ch.targets = ch.targets.filter(t => t && typeof t === 'object' && id(t.tokenId) &&
    !seenTargetUsers.has(t.userId) && seenTargetUsers.add(t.userId))
    .slice(0, LIMITS.targets).map(t => ({
      id: id(t.id) || ('tg' + Math.random().toString(36).slice(2, 9)),
      userId: num(t.userId, 0, 0, 1e9), username: str(t.username, 60),
      tokenId: id(t.tokenId), color: color(t.color), at: num(t.at, Date.now(), 0, 4102444800000)
    }));
  if (ch.image && typeof ch.image === 'object' && ch.image.id) {
    ch.image = { id: id(ch.image.id), w: num(ch.image.w, 1400, 50, 8192),
      h: num(ch.image.h, 1000, 50, 8192), name: str(ch.image.name, 80),
      bytes: num(ch.image.bytes, 0, 0, 1e8), mime: str(ch.image.mime, 40),
      source: str(ch.image.source, 20) };
  } else if (!ch.legacyImageDataUrl) ch.image = null;
  prunePings(ch);
  return ch;
}
// Garante campaign.mapChannels + activeChannelId, migrando o formato antigo
// (campaign.map + campaign.mapImage em base64) para o primeiro canal sem
// perda: a imagem antiga fica em channel.legacyImageDataUrl até o servidor
// movê-la para o armazenamento de imagens e trocar pela referência.
function ensureChannels(campaign) {
  if (!Array.isArray(campaign.mapChannels) || !campaign.mapChannels.length) {
    const ch = defaultChannel('Mapa principal');
    const old = campaign.map;
    if (old && typeof old === 'object') {
      ch.version = num(old.version, 1, 1, 1e9);
      ch.imageVersion = num(old.imageVersion, 0, 0, 1e9);
      ch.grid = old.grid || ch.grid;
      ch.dynamicLight = !!old.dynamicLight;
      for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings', 'templates', 'targets',
        'pins', 'walls', 'roofs']) {
        if (Array.isArray(old[k])) ch[k] = old[k];
      }
      if (old.weather) ch.weather = old.weather;
      if (old.explored) ch.explored = old.explored;
    }
    if (campaign.mapImage && campaign.mapImage.dataUrl) {
      ch.legacyImageDataUrl = campaign.mapImage.dataUrl;
      ch.legacyImageMeta = { w: campaign.mapImage.w, h: campaign.mapImage.h, name: campaign.mapImage.name || '' };
      ch.image = null;
    }
    campaign.mapChannels = [ch];
    campaign.activeChannelId = ch.id;
    delete campaign.map;
    delete campaign.mapImage;
  }
  campaign.mapChannels = campaign.mapChannels.slice(0, LIMITS.channels).map(normalizeChannel);
  if (!campaign.mapChannels.find(c => c.id === campaign.activeChannelId)) {
    campaign.activeChannelId = campaign.mapChannels[0].id;
  }
  campaign.channelsVersion = num(campaign.channelsVersion, 1, 1, 1e9);
  return campaign.mapChannels;
}
function getChannel(campaign, channelId) {
  const channels = ensureChannels(campaign);
  const wanted = id(channelId);
  if (wanted) {
    // Canal informado que não existe é erro de quem chamou (escrita
    // não pode cair calada no canal ativo e mexer no mapa errado).
    return channels.find(c => c.id === wanted) || null;
  }
  return channels.find(c => c.id === campaign.activeChannelId) || channels[0];
}
// Lista de canais: jogador só vê canal liberado (não oculto); o mestre
// vê todos, com a marca de oculto pra preparar cenário com antecedência.
function channelList(campaign, user) {
  const owner = user ? isOwner(campaign, user) : true;
  return ensureChannels(campaign)
    .filter(c => owner || !c.hidden)
    .map(c => ({ id: c.id, name: c.name, hidden: !!c.hidden,
      hasImage: !!(c.image || c.legacyImageDataUrl) }));
}
// Canal que um usuário pode abrir: jogador nunca abre canal oculto —
// cai no canal ativo liberado.
function visibleChannel(campaign, user, channelId) {
  const channels = ensureChannels(campaign);
  const owner = isOwner(campaign, user);
  const wanted = channels.find(c => c.id === id(channelId));
  if (wanted && (owner || !wanted.hidden)) return wanted;
  const active = channels.find(c => c.id === campaign.activeChannelId);
  if (active && (owner || !active.hidden)) return active;
  return channels.find(c => !c.hidden) || active || channels[0];
}
// CRUD de canais (dono/admin). Retorna {channel?/removedImageId?} ou {error,code}.
function channelAction(campaign, user, action, channelId, name) {
  ensureChannels(campaign);
  if (!isOwner(campaign, user)) return { error: 'Só o mestre da mesa mexe nos canais do mapa.', code: 403 };
  const touch = () => { campaign.channelsVersion++; };
  if (action === 'create') {
    if (campaign.mapChannels.length >= LIMITS.channels) return { error: 'Limite de ' + LIMITS.channels + ' canais por campanha.', code: 400 };
    const ch = defaultChannel(str(name, 60).trim() || ('Canal ' + (campaign.mapChannels.length + 1)));
    ch.hidden = true; // nasce oculto: mestre prepara e libera quando quiser
    campaign.mapChannels.push(ch);
    touch();
    return { channel: { id: ch.id, name: ch.name }, activeChannelId: campaign.activeChannelId, channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  }
  const ch = campaign.mapChannels.find(c => c.id === id(channelId));
  if (!ch) return { error: 'Canal não encontrado.', code: 404 };
  if (action === 'rename') {
    const n = str(name, 60).trim();
    if (!n) return { error: 'Nome do canal obrigatório.', code: 400 };
    ch.name = n; touch();
    return { channel: { id: ch.id, name: ch.name }, activeChannelId: campaign.activeChannelId, channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  }
  if (action === 'activate') {
    campaign.activeChannelId = ch.id;
    ch.hidden = false; // ativar = liberar pro grupo
    touch();
    return { channel: { id: ch.id, name: ch.name }, activeChannelId: campaign.activeChannelId, channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  }
  if (action === 'hide' || action === 'show') {
    if (action === 'hide' && campaign.activeChannelId === ch.id) {
      return { error: 'Este é o canal ativo do grupo. Ative outro antes de ocultar.', code: 400 };
    }
    ch.hidden = action === 'hide'; touch();
    return { channel: { id: ch.id, name: ch.name, hidden: ch.hidden }, activeChannelId: campaign.activeChannelId, channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  }
  if (action === 'delete') {
    if (campaign.mapChannels.length <= 1) return { error: 'A campanha precisa de pelo menos um canal.', code: 400 };
    const removedImageId = ch.image ? ch.image.id : null;
    campaign.mapChannels = campaign.mapChannels.filter(c => c.id !== ch.id);
    if (campaign.activeChannelId === ch.id) {
      // Novo ativo é o primeiro canal VISÍVEL (ativo oculto deixaria o
      // grupo sem mapa); se todos estão ocultos, libera o primeiro.
      const next = campaign.mapChannels.find(c => !c.hidden) || campaign.mapChannels[0];
      next.hidden = false;
      campaign.activeChannelId = next.id;
    }
    touch();
    return { removedImageId, activeChannelId: campaign.activeChannelId, channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  }
  return { error: 'Ação de canal desconhecida.', code: 400 };
}
function prunePings(m) {
  const now = Date.now();
  m.pings = m.pings.filter(p => p && now - (p.at || 0) < 8000).slice(-LIMITS.pings);
}
function ensureCode(campaign, takenCodes) {
  if (!campaign.code) {
    // Código de entrada é credencial: aleatório criptográfico e único
    // entre as campanhas (takenCodes = códigos já usados nas outras).
    const taken = new Set(takenCodes || []);
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 6; i++) code += chars[crypto.randomInt(chars.length)];
    } while (taken.has(code));
    campaign.code = code;
  }
  if (!Array.isArray(campaign.memberIds)) campaign.memberIds = [];
  return campaign.code;
}
// Papéis da campanha viva (campaign-plus): co-mestre age como mestre
// (escudo/mapa/world), espectador só assiste. Dono de verdade continua
// campaign.ownerId — código/banir/apagar conferem isso à parte.
function plusRoleIds(campaign, key) {
  const roles = campaign && campaign.plus && campaign.plus.roles;
  return roles && Array.isArray(roles[key]) ? roles[key] : [];
}
function isCoGm(campaign, user) { return !!user && plusRoleIds(campaign, 'coGmIds').includes(user.id); }
function isSpectator(campaign, user) {
  return !!user && !isOwner(campaign, user) &&
    !(campaign.memberIds || []).includes(user.id) &&
    plusRoleIds(campaign, 'spectatorIds').includes(user.id);
}
function isOwner(campaign, user) {
  return !!user && (user.isAdmin || campaign.ownerId === user.id || isCoGm(campaign, user));
}
function canAccess(campaign, user) {
  if (!user) return false;
  if (isOwner(campaign, user)) return true;
  // Banido perde o acesso na hora, mesmo se algum dado antigo ainda
  // tiver o id dele na lista de membros.
  const banned = (campaign.bannedMembers || []).some(b =>
    (b && typeof b === 'object' ? b.userId : b) === user.id);
  return !banned && ((campaign.memberIds || []).includes(user.id) ||
    plusRoleIds(campaign, 'spectatorIds').includes(user.id));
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
    icon: str(t.icon != null ? t.icon : base.icon, 8),
    imageId: /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(t.imageId != null ? t.imageId : base.imageId || ''))
      ? String(t.imageId != null ? t.imageId : base.imageId) : '',
    // Ligação com a ficha: monstro do bestiário / NPC do escudo / revelado.
    monsterEn: str(t.monsterEn != null ? t.monsterEn : base.monsterEn, 80),
    npcId: str(t.npcId != null ? t.npcId : base.npcId, 40),
    npcSheetId: t.npcSheetId != null ? num(t.npcSheetId, 0, 0, 1e9) || null : (base.npcSheetId || null),
    revealed: t.revealed != null ? !!t.revealed : !!base.revealed,
    hidden: t.hidden != null ? !!t.hidden : !!base.hidden,
    locked: t.locked != null ? !!t.locked : !!base.locked,
    conditions: sanitizeConditions(t.conditions != null ? t.conditions : base.conditions),
    conditionRounds: sanitizeConditionRounds(
      t.conditionRounds != null ? t.conditionRounds : base.conditionRounds,
      sanitizeConditions(t.conditions != null ? t.conditions : base.conditions)),
    saves: sanitizeSaves(t.saves != null ? t.saves : base.saves, base.saves),
    // Visão/luz em quadrados (0 = sem), CA e tipos de dano pro ataque mirado.
    vision: num(t.vision != null ? t.vision : base.vision, 0, 0, 60),
    light: num(t.light != null ? t.light : base.light, 0, 0, 60),
    ac: (t.ac != null ? t.ac : base.ac) == null ? null
      : num(t.ac != null ? t.ac : base.ac, 10, 0, 40),
    resistances: sanitizeDamageTypes(t.resistances != null ? t.resistances : base.resistances),
    vulnerabilities: sanitizeDamageTypes(t.vulnerabilities != null ? t.vulnerabilities : base.vulnerabilities),
    immunities: sanitizeDamageTypes(t.immunities != null ? t.immunities : base.immunities)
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

// Dano da resistência em massa: número fixo ou expressão NdM±K
// (rolada no servidor, teto igual ao do ataque mirado).
function rollDamageExpr(expr) {
  if (typeof expr === 'number' && Number.isFinite(expr)) {
    const total = Math.max(0, Math.min(9999, Math.round(expr)));
    return { total, detail: String(total) };
  }
  const s = String(expr == null ? '' : expr).trim().toLowerCase().replace(/\s+/g, '');
  if (/^\d+$/.test(s)) return { total: Math.min(9999, parseInt(s, 10)), detail: s };
  const m = s.match(/^(\d{1,2})d(\d{1,3})([+-]\d{1,3})?$/);
  if (!m) return null;
  const count = parseInt(m[1], 10), sides = parseInt(m[2], 10);
  if (count < 1 || count > 20 || sides < 2 || sides > 100) return null;
  const dice = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
  const bonus = m[3] ? parseInt(m[3], 10) : 0;
  return { total: Math.max(0, dice.reduce((a, b) => a + b, 0) + bonus),
    detail: s + ' [' + dice.join(', ') + ']' };
}
// Bônus de resistência do token: override do mestre > saves do token >
// ficha do personagem (atributo + proficiência) > ficha de NPC.
function saveBonusFor(campaign, token, attr, characters, override) {
  if (override != null && override !== '') return Math.round(num(override, 0, -10, 30));
  if (token.saves && token.saves[attr] != null) return token.saves[attr];
  const sheet = (token.charId && (characters || []).find(c => c.id === token.charId)) ||
    (token.npcSheetId && (campaign.gmNpcSheets || []).find(s => s.id === token.npcSheetId));
  if (sheet && sheet.abilities) {
    const mod = Math.floor(((sheet.abilities[attr] || 10) - 10) / 2);
    const prof = 2 + Math.floor(((sheet.level || 1) - 1) / 4);
    return mod + ((sheet.saveProficiencies || {})[attr] ? prof : 0);
  }
  return 0;
}
// Névoa explorada lembrada: células (grade) dentro da visão dos tokens
// do jogador, com linha de visão até as paredes. Guardado por usuário.
function exploredCellsFor(ch, user, characters) {
  const cell = ch.grid.cell || 70;
  const myCharIds = new Set((characters || [])
    .filter(c => c.ownerId === user.id).map(c => c.id));
  const sources = ch.tokens.filter(t => !t.hidden &&
    (t.ownerId === user.id || (t.charId && myCharIds.has(t.charId))) &&
    (+t.vision > 0 || +t.light > 0));
  const out = new Set();
  for (const src of sources) {
    const radius = Math.max(+src.vision || 0, +src.light || 0);
    const cx0 = Math.floor(src.x / cell), cy0 = Math.floor(src.y / cell);
    const span = Math.ceil(radius);
    for (let cy = cy0 - span; cy <= cy0 + span; cy++) {
      for (let cx = cx0 - span; cx <= cx0 + span; cx++) {
        const px = (cx + 0.5) * cell, py = (cy + 0.5) * cell;
        if (Math.hypot(px - src.x, py - src.y) / cell > radius + 0.5) continue;
        if (!lineOfSight(src.x, src.y, px, py, ch.walls)) continue;
        out.add(cx + ',' + cy);
        if (out.size >= LIMITS.exploredCells) return [...out];
      }
    }
  }
  return [...out];
}
function updateExplored(ch, user, characters) {
  if (!user || !ch.dynamicLight) return [];
  const fresh = exploredCellsFor(ch, user, characters);
  if (!fresh.length) return (ch.explored && ch.explored[user.id]) || [];
  if (!ch.explored || typeof ch.explored !== 'object') ch.explored = {};
  const merged = [...new Set([...(ch.explored[user.id] || []), ...fresh])]
    .slice(-LIMITS.exploredCells);
  ch.explored[user.id] = merged;
  return merged;
}
// Banner de turno a partir da iniciativa do escudo (dado puro em
// campaign.gmInitiative; sem require circular com gm-server).
// Jogador só vê se o mestre postou; participante secreto mascarado.
function turnInfo(campaign, user, owner) {
  const ini = campaign.gmInitiative;
  if (!ini || !Array.isArray(ini.entries) || !ini.entries.length) return null;
  if (!owner && !ini.posted) return null;
  const i = Math.min(Math.max(0, ini.turnIndex || 0), ini.entries.length - 1);
  const cur = ini.entries[i];
  const next = ini.entries[(i + 1) % ini.entries.length];
  const mask = e => (!owner && e.secret)
    ? { name: 'Criatura oculta', secret: true, charId: null }
    : { name: e.name, secret: !!e.secret,
        charId: e.kind === 'character' ? e.refId : null };
  return Object.assign({ round: ini.round || 1, posted: !!ini.posted,
    current: mask(cur), next: ini.entries.length > 1 ? mask(next) : null,
    seq: (ini.round || 1) * 1000 + i });
}

// Aplica ops respeitando permissões. Retorna {applied, rejected:[motivos]}.
// Dono/admin: imagem, grade, névoa, apagar tudo, travar/esconder tokens,
// mexer/apagar modelo de área de qualquer um, condições de qualquer token.
// Jogadores: mover token destravado, desenhar, texto, ping, token do
// próprio personagem (incl. condições dele) e modelos de área próprios.
function applyOps(campaign, user, ops, characters, channelId) {
  const m = getChannel(campaign, channelId);
  if (!m) {
    return { applied: 0, rejected: ['canal não encontrado'], version: 0,
      channelId: null, error: 'Canal não encontrado.', code: 404 };
  }
  const owner = isOwner(campaign, user);
  // charId válido: ficha do próprio jogador, ou ficha ligada a esta
  // campanha quando quem mexe é o mestre. Nunca ficha alheia solta.
  const validCharId = charId => {
    if (!charId) return true;
    const linked = (characters || []).find(c => c.id === charId);
    if (!linked) return false;
    if (linked.ownerId === user.id) return true;
    return owner && (linked.campaignIds || []).includes(campaign.id);
  };
  if (m.hidden && !owner) {
    return { applied: 0, rejected: ['canal oculto do mestre'], version: m.version, channelId: m.id };
  }
  let applied = 0;
  const rejected = [];
  const results = []; // resultado por op que devolve dado (ex.: resistência em massa)
  for (const op of (Array.isArray(ops) ? ops : []).slice(0, LIMITS.opsPerRequest)) {
    if (!op || typeof op.type !== 'string') { rejected.push('op inválida'); continue; }
    let ok = false;
    switch (op.type) {
      case 'token.add': {
        const t = sanitizeToken(op.token || {}, user);
        const linked = t.charId && (characters || []).find(c => c.id === t.charId);
        const ownChar = !!linked && linked.ownerId === user.id;
        if (!owner && !ownChar) { rejected.push('só o mestre adiciona tokens livres'); break; }
        if (!validCharId(t.charId)) { rejected.push('personagem não pertence a você nem a esta campanha'); break; }
        // Mesmo id de token de outro dono (inclusive oculto do mestre)
        // não substitui: jogador só re-adiciona/atualiza o próprio.
        const existing = m.tokens.find(x => x.id === t.id);
        if (existing && !owner && (existing.ownerId !== user.id || existing.hidden)) {
          rejected.push('já existe um token com esse id'); break;
        }
        if (!existing && m.tokens.length >= LIMITS.tokens) { rejected.push('limite de tokens'); break; }
        if (!owner) { t.hidden = false; t.locked = false; t.monsterEn = ''; t.npcId = ''; t.npcSheetId = null; t.revealed = false; t.imageId = ''; t.ac = null; t.resistances = []; t.vulnerabilities = []; t.immunities = []; t.saves = {}; }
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
        updateExplored(m, user, characters);
        ok = true; break;
      }
      case 'token.update': {
        const t = m.tokens.find(x => x.id === id(op.id));
        if (!t) { rejected.push('token não encontrado'); break; }
        const patch = op.patch || {};
        // "Meu" token: quem colocou ou o dono do personagem ligado
        // (vale pras condições: jogador marca as do próprio personagem
        // mesmo se foi o mestre quem colocou o token no mapa).
        const linkedChar = t.charId && (characters || []).find(c => c.id === t.charId);
        const mine = t.ownerId === user.id || (!!linkedChar && linkedChar.ownerId === user.id);
        if (!owner && t.hidden) { rejected.push('token oculto'); break; }
        if (!owner && !mine) {
          // Token alheio: jogador não mexe em PV/PV máximo/id/charId/
          // oculto (mover token destravado do grupo continua no
          // token.move, que é o comportamento de mesa de propósito).
          rejected.push('sem permissão no token'); break;
        }
        const merged = sanitizeToken(Object.assign({}, t, patch), user, t);
        merged.id = t.id; // id do token não muda via patch
        merged.ownerId = t.ownerId;
        if (merged.charId !== (t.charId || null) && !validCharId(merged.charId)) {
          rejected.push('personagem não pertence a você nem a esta campanha'); break;
        }
        if (!owner) { merged.hidden = t.hidden; merged.locked = t.locked;
          merged.monsterEn = t.monsterEn; merged.npcId = t.npcId; merged.npcSheetId = t.npcSheetId || null; merged.revealed = t.revealed;
          merged.imageId = t.imageId || ''; merged.ac = t.ac != null ? t.ac : null; merged.resistances = t.resistances || []; merged.vulnerabilities = t.vulnerabilities || []; merged.immunities = t.immunities || []; merged.saves = t.saves || {}; }
        const hpBefore = t.hp;
        Object.assign(t, merged);
        // PV mexido na mão também entra no resumo do combate.
        if (hpBefore != null && t.hp != null && t.hp !== hpBefore) {
          recordCombat(campaign, { kind: t.hp < hpBefore ? 'damage' : 'heal',
            source: '', target: t.name, amount: Math.abs(t.hp - hpBefore),
            label: 'PV ajustado no mapa' });
          if (hpBefore > 0 && t.hp <= 0) {
            recordCombat(campaign, { kind: 'down', target: t.name, label: 'caiu no mapa' });
          }
        }
        ok = true; break;
      }
      case 'token.remove': {
        const t = m.tokens.find(x => x.id === id(op.id));
        if (!t) { ok = true; break; }
        if (!owner && t.hidden) { rejected.push('token oculto'); break; }
        if (!owner && t.ownerId !== user.id) { rejected.push('sem permissão no token'); break; }
        m.tokens = m.tokens.filter(x => x.id !== t.id);
        m.targets = (m.targets || []).filter(x => x.tokenId !== t.id); ok = true; break;
      }
      case 'light.set': {
        if (!owner) { rejected.push('só o mestre liga a iluminação dinâmica'); break; }
        m.dynamicLight = !!op.on;
        ok = true; break;
      }
      case 'grid.set': {
        if (!owner) { rejected.push('só o mestre muda a grade'); break; }
        // Assistente de alinhamento: colunas/linhas da imagem ou 2
        // pontos conhecidos viram cell+offset aqui no servidor.
        if (op.align && m.image) {
          const a = alignGrid(m.image.w, m.image.h, op.align.cols, op.align.rows);
          m.grid.cell = a.cell; m.grid.offsetX = a.offsetX; m.grid.offsetY = a.offsetY;
          results.push({ type: op.type, grid: Object.assign({}, m.grid), align: a });
        } else if (op.alignPoints) {
          const g = gridFromPoints(op.alignPoints.p1, op.alignPoints.p2,
            op.alignPoints.squaresX, op.alignPoints.squaresY);
          m.grid.cell = g.cell; m.grid.offsetX = g.offsetX; m.grid.offsetY = g.offsetY;
          results.push({ type: op.type, grid: Object.assign({}, m.grid) });
        }
        if (op.cell != null) m.grid.cell = num(op.cell, m.grid.cell, 24, 200);
        if (op.on != null) m.grid.on = !!op.on;
        if (op.offsetX != null) m.grid.offsetX = num(op.offsetX, 0, -1000, 1000);
        if (op.offsetY != null) m.grid.offsetY = num(op.offsetY, 0, -1000, 1000);
        if (op.shape != null) m.grid.shape = op.shape === 'hex' ? 'hex' : 'square';
        ok = true; break;
      }
      case 'weather.set': {
        if (!owner) { rejected.push('só o mestre muda o clima'); break; }
        m.weather = WEATHERS.includes(op.weather) ? op.weather : '';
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
      // Modelos de área: qualquer um da mesa cria; quem criou mexe/apaga
      // o seu, o mestre mexe/apaga todos. Visíveis pra mesa inteira.
      case 'template.add': {
        const tpl = sanitizeTemplate(op.template || {}, user);
        if (!tpl) { rejected.push('modelo de área inválido'); break; }
        const existing = m.templates.find(x => x.id === tpl.id);
        if (existing && !owner && existing.ownerId !== user.id) { rejected.push('sem permissão no modelo'); break; }
        if (!existing && m.templates.length >= LIMITS.templates) { rejected.push('limite de modelos de área'); break; }
        if (existing) tpl.ownerId = existing.ownerId;
        m.templates = m.templates.filter(x => x.id !== tpl.id);
        m.templates.push(tpl); ok = true; break;
      }
      case 'template.move': {
        const tpl = m.templates.find(x => x.id === id(op.id));
        if (!tpl) { rejected.push('modelo não encontrado'); break; }
        if (!owner && tpl.ownerId !== user.id) { rejected.push('sem permissão no modelo'); break; }
        tpl.x = num(op.x, tpl.x, -LIMITS.coord, LIMITS.coord);
        tpl.y = num(op.y, tpl.y, -LIMITS.coord, LIMITS.coord);
        if (op.angle != null) tpl.angle = sanitizeTemplate({ angle: op.angle }, user, tpl).angle;
        ok = true; break;
      }
      case 'template.update': {
        const tpl = m.templates.find(x => x.id === id(op.id));
        if (!tpl) { rejected.push('modelo não encontrado'); break; }
        if (!owner && tpl.ownerId !== user.id) { rejected.push('sem permissão no modelo'); break; }
        Object.assign(tpl, sanitizeTemplate(Object.assign({}, tpl, op.patch || {}), user, tpl));
        ok = true; break;
      }
      case 'template.remove': {
        const tpl = m.templates.find(x => x.id === id(op.id));
        if (!tpl) { ok = true; break; }
        if (!owner && tpl.ownerId !== user.id) { rejected.push('sem permissão no modelo'); break; }
        m.templates = m.templates.filter(x => x.id !== tpl.id); ok = true; break;
      }
      case 'templates.clear': {
        m.templates = owner && op.all ? [] : m.templates.filter(x => x.ownerId !== user.id);
        ok = true; break;
      }
      // Alvo: cada usuário marca UM token visível; todos veem quem mira
      // em quem. Mestre pode limpar todos; jogador, só o próprio alvo.
      case 'target.set': {
        const t = m.tokens.find(x => x.id === id(op.tokenId));
        if (!t) { rejected.push('token alvo não encontrado'); break; }
        if (t.hidden && !owner) { rejected.push('token oculto'); break; }
        m.targets = (m.targets || []).filter(x => x.userId !== user.id);
        m.targets.push({ id: 'tg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
          userId: user.id, username: str(user.username, 60), tokenId: t.id,
          color: color(op.color), at: Date.now() });
        ok = true; break;
      }
      case 'target.clear': {
        m.targets = owner && op.all ? [] : (m.targets || []).filter(x => x.userId !== user.id);
        ok = true; break;
      }
      // Pins: preparo do mestre. Pin oculto nunca sai pra jogador.
      case 'pin.add': {
        if (!owner) { rejected.push('só o mestre coloca pin'); break; }
        const pin = sanitizePin(op.pin || {});
        if (!pin) { rejected.push('pin inválido (dê um título)'); break; }
        const existing = m.pins.find(x => x.id === pin.id);
        if (!existing && m.pins.length >= LIMITS.pins) { rejected.push('limite de pins'); break; }
        m.pins = m.pins.filter(x => x.id !== pin.id);
        m.pins.push(pin); ok = true; break;
      }
      case 'pin.update': {
        if (!owner) { rejected.push('só o mestre edita pin'); break; }
        const pin = m.pins.find(x => x.id === id(op.id));
        if (!pin) { rejected.push('pin não encontrado'); break; }
        Object.assign(pin, sanitizePin(Object.assign({}, pin, op.patch || {}), pin));
        pin.id = id(op.id);
        ok = true; break;
      }
      case 'pin.delete':
      case 'pin.remove': {
        if (!owner) { rejected.push('só o mestre apaga pin'); break; }
        m.pins = m.pins.filter(x => x.id !== id(op.id)); ok = true; break;
      }
      // Paredes/portas/janelas: mestre desenha; porta não secreta pode
      // ser aberta/fechada por qualquer um da mesa (é o uso na cena).
      case 'wall.add': {
        if (!owner) { rejected.push('só o mestre desenha parede'); break; }
        const wall = sanitizeWall(op.wall || {});
        if (!wall) { rejected.push('parede inválida (curta demais)'); break; }
        const existing = m.walls.find(x => x.id === wall.id);
        if (!existing && m.walls.length >= LIMITS.walls) { rejected.push('limite de paredes'); break; }
        m.walls = m.walls.filter(x => x.id !== wall.id);
        m.walls.push(wall); ok = true; break;
      }
      case 'wall.update': {
        if (!owner) { rejected.push('só o mestre edita parede'); break; }
        const wall = m.walls.find(x => x.id === id(op.id));
        if (!wall) { rejected.push('parede não encontrada'); break; }
        Object.assign(wall, sanitizeWall(Object.assign({}, wall, op.patch || {}), wall));
        wall.id = id(op.id);
        ok = true; break;
      }
      case 'wall.delete':
      case 'wall.remove': {
        if (!owner) { rejected.push('só o mestre apaga parede'); break; }
        m.walls = m.walls.filter(x => x.id !== id(op.id)); ok = true; break;
      }
      case 'door.toggle': {
        const wall = m.walls.find(x => x.id === id(op.id));
        if (!wall || wall.kind !== 'door') { rejected.push('porta não encontrada'); break; }
        if (wall.secret && !owner) { rejected.push('porta não encontrada'); break; }
        wall.open = op.open != null ? !!op.open : !wall.open;
        results.push({ type: op.type, id: wall.id, open: wall.open });
        ok = true; break;
      }
      case 'walls.clear': {
        if (!owner) { rejected.push('só o mestre apaga paredes'); break; }
        m.walls = []; ok = true; break;
      }
      // Telhado/copa: camada que some pro jogador com token dentro.
      case 'roof.add': {
        if (!owner) { rejected.push('só o mestre coloca telhado'); break; }
        const roof = sanitizeRoof(op.roof || {});
        if (!roof) { rejected.push('telhado inválido'); break; }
        const existing = m.roofs.find(x => x.id === roof.id);
        if (!existing && m.roofs.length >= LIMITS.roofs) { rejected.push('limite de telhados'); break; }
        m.roofs = m.roofs.filter(x => x.id !== roof.id);
        m.roofs.push(roof); ok = true; break;
      }
      case 'roof.delete':
      case 'roof.remove': {
        if (!owner) { rejected.push('só o mestre apaga telhado'); break; }
        m.roofs = m.roofs.filter(x => x.id !== id(op.id)); ok = true; break;
      }
      case 'roofs.clear': {
        if (!owner) { rejected.push('só o mestre apaga telhados'); break; }
        m.roofs = []; ok = true; break;
      }
      // Duração de condições: avançar uma rodada na mão (o escudo
      // também chama ao virar a rodada da iniciativa).
      case 'conditions.tick': {
        if (!owner) { rejected.push('só o mestre avança as condições'); break; }
        const expired = tickConditionRounds(campaign, m.id);
        results.push({ type: op.type, expired });
        ok = true; break;
      }
      // Resistência em massa/área: mestre escolhe tokens ou um modelo
      // de área; o SERVIDOR rola d20+bônus de cada um contra a CD e
      // aplica dano inteiro/metade (ou nada no sucesso), respeitando
      // resistência/vulnerabilidade/imunidade do token. Bônus vem de:
      // op.bonuses[tokenId] > token.saves > ficha do personagem/NPC.
      case 'combat.save': {
        if (!owner) { rejected.push('só o mestre rola resistência em massa'); break; }
        const dc = Math.round(num(op.dc, 10, 1, 40));
        const attr = SAVE_ATTRS.includes(op.attr) ? op.attr : 'dex';
        const dmg = rollDamageExpr(op.damage);
        if (!dmg) { rejected.push('dano inválido (ex.: 8d6 ou 20)'); break; }
        const damageType = str(op.damageType, 30).toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        const onSuccess = op.onSuccess === 'none' ? 'none' : 'half';
        let targets = [];
        if (op.templateId) {
          const tpl = m.templates.find(x => x.id === id(op.templateId));
          if (!tpl) { rejected.push('modelo de área não encontrado'); break; }
          targets = m.tokens.filter(t => pointInTemplate(tpl, t.x, t.y, m.grid.cell));
        } else {
          const wanted = new Set((Array.isArray(op.tokenIds) ? op.tokenIds : []).map(id));
          targets = m.tokens.filter(t => wanted.has(t.id));
        }
        if (!targets.length) { rejected.push('nenhum token na área/seleção'); break; }
        const label = str(op.label, 60).trim() || 'Resistência em área';
        const rows = targets.slice(0, LIMITS.tokens).map(t => {
          const bonus = saveBonusFor(campaign, t, attr, characters,
            op.bonuses && op.bonuses[t.id]);
          const die = 1 + Math.floor(Math.random() * 20);
          const total = die + bonus;
          const success = total >= dc;
          let amount = success ? (onSuccess === 'half' ? Math.floor(dmg.total / 2) : 0)
            : dmg.total;
          let mitigation = '';
          if (damageType && (t.immunities || []).includes(damageType)) { amount = 0; mitigation = 'imunidade'; }
          else if (damageType && (t.resistances || []).includes(damageType)) { amount = Math.floor(amount / 2); mitigation = 'resistência'; }
          else if (damageType && (t.vulnerabilities || []).includes(damageType)) { amount = amount * 2; mitigation = 'vulnerabilidade'; }
          const hpBefore = t.hp;
          if (amount > 0 && t.hp != null) {
            t.hp = Math.max(t.charId ? 0 : -999, t.hp - amount);
            const ch = t.charId && (characters || []).find(c => c.id === t.charId);
            if (ch) {
              let rest = amount;
              if (ch.hpTemp) { const ab = Math.min(ch.hpTemp, rest); ch.hpTemp -= ab; rest -= ab; }
              ch.hpCurrent = Math.max(0, ch.hpCurrent - rest);
              t.hp = ch.hpCurrent;
              if (ch.hpCurrent <= 0) ch.concentration = '';
            }
          }
          recordCombat(campaign, { kind: 'damage', source: label, target: t.name,
            amount, label: label + ' (CD ' + dc + ' ' + attr.toUpperCase() + ')' });
          if (hpBefore != null && hpBefore > 0 && t.hp != null && t.hp <= 0) {
            recordCombat(campaign, { kind: 'down', source: label, target: t.name,
              label: 'caiu em ' + label });
          }
          return { tokenId: t.id, name: t.name, die, bonus, total, dc, success,
            damage: amount, mitigation, hp: t.hp, hpMax: t.hpMax };
        });
        results.push({ type: op.type, label, dc, attr, damageRolled: dmg.total,
          damageDetail: dmg.detail, onSuccess, rows });
        ok = true; break;
      }
      // Evento manual de combate pro resumo (dano de magia solta etc.).
      case 'combat.record': {
        if (!owner) { rejected.push('só o mestre registra evento de combate'); break; }
        const ev = recordCombat(campaign, op.event || {});
        if (!ev) { rejected.push('evento inválido'); break; }
        results.push({ type: op.type, event: ev });
        ok = true; break;
      }
      default: rejected.push('op desconhecida: ' + op.type);
    }
    if (ok) applied++;
  }
  if (applied > 0) { m.version++; m.updatedAt = Date.now(); }
  return { applied, rejected, results, version: m.version, channelId: m.id };
}

// Troca a imagem de um canal por uma referência já armazenada (ou null).
// Retorna também a referência anterior para o servidor limpar o órfão.
function setImageRef(campaign, user, channelId, imageRef) {
  const ch = getChannel(campaign, channelId);
  if (!ch) return { error: 'Canal não encontrado.', code: 404 };
  if (!isOwner(campaign, user)) return { error: 'Só o mestre da mesa troca a imagem do mapa.', code: 403 };
  const previousImageId = ch.image ? ch.image.id : null;
  ch.image = imageRef ? normalizeChannel({ image: imageRef }).image : null;
  delete ch.legacyImageDataUrl;
  delete ch.legacyImageMeta;
  ch.imageVersion++;
  ch.version++;
  ch.updatedAt = Date.now();
  return { version: ch.version, imageVersion: ch.imageVersion, channelId: ch.id,
    image: ch.image, previousImageId };
}

// Iluminação dinâmica: com ela ligada, o jogador só RECEBE tokens
// dentro do raio de visão dos tokens dele ou de uma fonte de luz —
// fora disso o token nem sai do servidor. Mestre vê tudo. Sem token
// próprio no canal, não filtra (senão o jogador ficaria cego sem
// saber por quê; o cliente ainda escurece fora da visão).
function visibleTokens(ch, user, owner, characters) {
  const visible = ch.tokens.filter(t => owner || !t.hidden);
  if (owner || !ch.dynamicLight || !user) return visible;
  const myCharIds = new Set((characters || [])
    .filter(c => c.ownerId === user.id).map(c => c.id));
  const sources = visible.filter(t => t.ownerId === user.id ||
    (t.charId && myCharIds.has(t.charId)));
  if (!sources.length) return visible;
  const cell = ch.grid.cell || 70;
  // Token x/y é o CENTRO (como o cliente desenha).
  const inRadius = (t, src, radius) => {
    if (!radius) return false;
    return Math.hypot(t.x - src.x, t.y - src.y) / cell <= radius + (t.size || 1) / 2;
  };
  const seenFrom = (t, src, radius) => inRadius(t, src, radius) &&
    lineOfSight(src.x, src.y, t.x, t.y, ch.walls);
  return visible.filter(t =>
    sources.includes(t) ||
    sources.some(src => seenFrom(t, src, src.vision || 0)) ||
    visible.some(src => seenFrom(t, src, src.light || 0)));
}
// Visão de um canal para um usuário: jogador não recebe tokens ocultos;
// a imagem vai só como referência + URL cacheável, nunca em base64.
// `since`/`clientChannelsVersion` iguais aos atuais => unchanged (polling
// leve), mas canal ativo/lista sempre acompanham para o cliente seguir o
// mestre quando ele troca de canal.
function publicMap(campaign, user, channelId, since, clientChannelsVersion, characters) {
  const ch = visibleChannel(campaign, user, channelId);
  const owner = isOwner(campaign, user);
  const base = { version: ch.version, imageVersion: ch.imageVersion, isOwner: owner,
    channelId: ch.id, channelName: ch.name, channelHidden: !!ch.hidden,
    activeChannelId: campaign.activeChannelId,
    // Banner de turno vai até no "unchanged": avançar turno no escudo
    // não mexe na versão do mapa, mas o aviso precisa chegar no poll.
    turn: turnInfo(campaign, user, owner),
    channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  if (since != null && Number(since) === ch.version &&
      Number(clientChannelsVersion) === campaign.channelsVersion) {
    return Object.assign(base, { unchanged: true });
  }
  // Telhado some só pro jogador com token próprio dentro dele.
  const myCharIds = new Set((characters || [])
    .filter(c => user && c.ownerId === user.id).map(c => c.id));
  const roofs = (ch.roofs || []).filter(r => owner || !ch.tokens.some(t =>
    !t.hidden && (t.ownerId === (user && user.id) ||
      (t.charId && myCharIds.has(t.charId))) &&
    t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h));
  return Object.assign(base, {
    grid: { cell: ch.grid.cell, on: ch.grid.on,
      offsetX: ch.grid.offsetX || 0, offsetY: ch.grid.offsetY || 0,
      shape: ch.grid.shape || 'square' },
    dynamicLight: !!ch.dynamicLight,
    weather: ch.weather || '',
    pins: (ch.pins || []).filter(p => owner || !p.hidden),
    walls: (ch.walls || []).filter(w => owner || !w.secret),
    roofs,
    explored: owner ? [] : updateExplored(ch, user, characters),
    // Jogador não recebe a identidade secreta do token (monstro/NPC)
    // nem PV/CA/resistências dele — só depois que o mestre revela a
    // ficha daquele token. Token de personagem mantém os números
    // (o grupo já acompanha o PV dos personagens no mapa).
    tokens: visibleTokens(ch, user, owner, characters).map(t => {
      if (owner || t.revealed) return t;
      const copy = Object.assign({}, t);
      delete copy.monsterEn; delete copy.npcId; delete copy.npcSheetId;
      const isPlayerToken = t.charId &&
        (characters || []).some(c => c.id === t.charId);
      if (!isPlayerToken) {
        copy.hp = null; copy.hpMax = null; copy.ac = null;
        copy.resistances = []; copy.vulnerabilities = []; copy.immunities = [];
        copy.saves = {};
      }
      return copy;
    }),
    fog: ch.fog, strokes: ch.strokes, texts: ch.texts, pings: ch.pings,
    templates: ch.templates || [],
    targets: (ch.targets || []).filter(tg => {
      const t = ch.tokens.find(x => x.id === tg.tokenId);
      return t && (owner || !t.hidden);
    }),
    image: ch.image ? { id: ch.image.id, w: ch.image.w, h: ch.image.h,
      name: ch.image.name || '', url: '/api/map-image/' + ch.image.id } : null
  });
}

module.exports = { LIMITS, CONDITIONS, TEMPLATE_KINDS, WEATHERS, WALL_KINDS, SAVE_ATTRS,
  sanitizeConditions, sanitizeConditionRounds, sanitizeDamageTypes, sanitizePin,
  sanitizeWall, sanitizeRoof, wallBlocksVision, segmentsCross, lineOfSight,
  visibilityPolygon, pointInTemplate, alignGrid, gridFromPoints, recordCombat,
  tickConditionRounds, rollDamageExpr, saveBonusFor, exploredCellsFor,
  updateExplored, turnInfo, visibleTokens, sanitizeTemplate, ensureChannels,
  getChannel, visibleChannel, channelList, channelAction, ensureCode, isOwner, isCoGm, isSpectator,
  canAccess, applyOps, setImageRef, publicMap };
