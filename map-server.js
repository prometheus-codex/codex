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
  imageChars: 6000000, // teto do upload em base64 (~4,5 MB; cliente comprime p/ ~1,8 MB)
  channels: 20,
  coord: 100000
};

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

function defaultChannel(name) {
  return {
    id: 'ch' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: str(name, 60) || 'Mapa principal',
    hidden: false, // canal oculto: cenário em preparo, só o mestre vê
    version: 1, imageVersion: 0, updatedAt: Date.now(),
    grid: { cell: 70, on: true },
    dynamicLight: false, // iluminação dinâmica: jogador só vê no raio de visão/luz
    tokens: [], fog: [], strokes: [], texts: [], pings: [], templates: [], targets: [],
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
  ch.dynamicLight = !!ch.dynamicLight;
  for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings', 'templates', 'targets']) {
    if (!Array.isArray(ch[k])) ch[k] = [];
  }
  ch.templates = ch.templates.slice(0, LIMITS.templates)
    .map(t => sanitizeTemplate(t, null, t)).filter(Boolean);
  for (const t of ch.tokens) if (t && typeof t === 'object') {
    t.conditions = sanitizeConditions(t.conditions);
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
      for (const k of ['tokens', 'fog', 'strokes', 'texts', 'pings', 'templates', 'targets']) {
        if (Array.isArray(old[k])) ch[k] = old[k];
      }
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
function isOwner(campaign, user) { return !!user && (user.isAdmin || campaign.ownerId === user.id); }
function canAccess(campaign, user) {
  if (!user) return false;
  if (isOwner(campaign, user)) return true;
  // Banido perde o acesso na hora, mesmo se algum dado antigo ainda
  // tiver o id dele na lista de membros.
  const banned = (campaign.bannedMembers || []).some(b =>
    (b && typeof b === 'object' ? b.userId : b) === user.id);
  return !banned && (campaign.memberIds || []).includes(user.id);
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
        if (!owner) { t.hidden = false; t.locked = false; t.monsterEn = ''; t.npcId = ''; t.npcSheetId = null; t.revealed = false; t.imageId = ''; t.ac = null; t.resistances = []; t.vulnerabilities = []; t.immunities = []; }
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
          merged.imageId = t.imageId || ''; merged.ac = t.ac != null ? t.ac : null; merged.resistances = t.resistances || []; merged.vulnerabilities = t.vulnerabilities || []; merged.immunities = t.immunities || []; }
        Object.assign(t, merged); ok = true; break;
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
      default: rejected.push('op desconhecida: ' + op.type);
    }
    if (ok) applied++;
  }
  if (applied > 0) { m.version++; m.updatedAt = Date.now(); }
  return { applied, rejected, version: m.version, channelId: m.id };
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
  const center = t => [t.x + (t.size || 1) * cell / 2, t.y + (t.size || 1) * cell / 2];
  const inRadius = (t, src, radius) => {
    if (!radius) return false;
    const [x1, y1] = center(t), [x2, y2] = center(src);
    return Math.hypot(x1 - x2, y1 - y2) / cell <= radius + (t.size || 1) / 2;
  };
  return visible.filter(t =>
    sources.includes(t) ||
    sources.some(src => inRadius(t, src, src.vision || 0)) ||
    visible.some(src => inRadius(t, src, src.light || 0)));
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
    channelsVersion: campaign.channelsVersion, channels: channelList(campaign, user) };
  if (since != null && Number(since) === ch.version &&
      Number(clientChannelsVersion) === campaign.channelsVersion) {
    return Object.assign(base, { unchanged: true });
  }
  return Object.assign(base, {
    grid: { cell: ch.grid.cell, on: ch.grid.on },
    dynamicLight: !!ch.dynamicLight,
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

module.exports = { LIMITS, CONDITIONS, TEMPLATE_KINDS, sanitizeConditions, sanitizeDamageTypes, visibleTokens, sanitizeTemplate, ensureChannels, getChannel, visibleChannel, channelList, channelAction, ensureCode, isOwner, canAccess, applyOps, setImageRef, publicMap };
