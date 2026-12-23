// CODEX — Leva 2: música/ambiente sincronizada, tabelas aleatórias e
// tesouro, loja da campanha, handout pra um jogador só e agendamento
// de sessão com presença. Segurança no servidor: só dono/admin da
// campanha (mestre) configura; jogador compra com o próprio ouro,
// confirma presença e só recebe o handout endereçado a ele.
'use strict';
const mapServer = require('./map-server');

const MUSIC_PRESETS = [
  { id: 'taverna', label: '🍺 Taverna', hint: 'Cordas alegres e burburinho' },
  { id: 'floresta', label: '🌲 Floresta', hint: 'Pássaros, vento e riacho' },
  { id: 'chuva', label: '🌧 Chuva', hint: 'Chuva e trovão distante' },
  { id: 'masmorra', label: '🕳 Masmorra', hint: 'Drone grave e gotas' },
  { id: 'misterio', label: '🔮 Mistério', hint: 'Acordes lentos e sinos' },
  { id: 'batalha', label: '⚔️ Batalha', hint: 'Tambores e tensão' },
  { id: 'cidade', label: '🏘 Cidade', hint: 'Mercado e sinos ao longe' },
  { id: 'mar', label: '🌊 Mar / navio', hint: 'Ondas e madeira rangendo' }
];
const LIMITS = { tables: 100, entries: 300, shopItems: 300, handouts: 200, sessions: 100 };
const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const num = (v, def, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const imageIdOk = v => /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(v || ''));
const isoOrNull = v => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

function cleanMusic(m) {
  m = m && typeof m === 'object' ? m : {};
  const preset = MUSIC_PRESETS.some(p => p.id === m.presetId) ? m.presetId : '';
  const customUrl = /^https:\/\/[^\s"'<>]{4,500}$/.test(String(m.customUrl || '')) ? String(m.customUrl) : '';
  return {
    presetId: customUrl ? '' : preset,
    customUrl,
    title: str(m.title, 100).trim(),
    playing: !!m.playing && !!(preset || customUrl),
    startedAt: num(m.startedAt, 0, 0, 4102444800000),
    updatedAt: isoOrNull(m.updatedAt),
    byName: str(m.byName, 60)
  };
}
function cleanEntries(list) {
  const out = [];
  for (const e of (Array.isArray(list) ? list : []).slice(0, LIMITS.entries)) {
    const text = str(e && e.text, 500).trim();
    if (!text) continue;
    out.push({ text, weight: num(e && e.weight, 1, 0.01, 1000) });
  }
  return out;
}
function cleanTable(t) {
  if (!t || typeof t !== 'object' || !str(t.name, 100).trim()) return null;
  return {
    id: str(t.id, 50) || newId('tb'), name: str(t.name, 100).trim(),
    entries: cleanEntries(t.entries), shared: !!t.shared,
    lastRoll: t.lastRoll && str(t.lastRoll.text, 500) ? {
      text: str(t.lastRoll.text, 500), at: isoOrNull(t.lastRoll.at), byName: str(t.lastRoll.byName, 60)
    } : null,
    createdAt: isoOrNull(t.createdAt), updatedAt: isoOrNull(t.updatedAt)
  };
}
function cleanShopItem(it) {
  if (!it || typeof it !== 'object' || !str(it.name, 100).trim()) return null;
  return {
    id: str(it.id, 50) || newId('it'), name: str(it.name, 100).trim(),
    description: str(it.description, 500).trim(),
    priceGp: int(it.priceGp, 0, 0, 1000000),
    weightKg: Math.round(num(it.weightKg, 0, 0, 10000) * 100) / 100,
    stock: it.stock == null || it.stock === '' || Number(it.stock) < 0 ? -1 : int(it.stock, 0, 0, 100000),
    category: str(it.category, 50).trim()
  };
}
function cleanHandout(h) {
  if (!h || typeof h !== 'object' || !str(h.title, 120).trim()) return null;
  return {
    id: str(h.id, 50) || newId('ho'), title: str(h.title, 120).trim(),
    text: str(h.text, 10000), imageId: imageIdOk(h.imageId) ? h.imageId : '',
    uploaded: !!h.uploaded, targetUserId: int(h.targetUserId, 0, 0, 1e9) || null,
    targetName: str(h.targetName, 60), byName: str(h.byName, 60),
    readAt: isoOrNull(h.readAt), createdAt: isoOrNull(h.createdAt)
  };
}
function cleanSession(s) {
  if (!s || typeof s !== 'object' || !isoOrNull(s.startsAt)) return null;
  const rsvps = {};
  if (s.rsvps && typeof s.rsvps === 'object') {
    for (const [uid, v] of Object.entries(s.rsvps).slice(0, 200)) {
      if (['yes', 'no', 'maybe'].includes(v && v.status)) {
        rsvps[String(int(uid, 0, 0, 1e9))] = { status: v.status, name: str(v.name, 60), at: isoOrNull(v.at) };
      }
    }
  }
  return {
    id: str(s.id, 50) || newId('ss'), title: str(s.title, 120).trim() || 'Sessão',
    startsAt: isoOrNull(s.startsAt), durationMin: int(s.durationMin, 180, 15, 24 * 60),
    place: str(s.place, 200).trim(), notes: str(s.notes, 2000).trim(), rsvps,
    createdAt: isoOrNull(s.createdAt), updatedAt: isoOrNull(s.updatedAt)
  };
}
function ensure(camp) {
  if (!camp.leva2 || typeof camp.leva2 !== 'object') camp.leva2 = {};
  const L = camp.leva2;
  L.music = cleanMusic(L.music);
  L.tables = (Array.isArray(L.tables) ? L.tables : []).slice(0, LIMITS.tables).map(cleanTable).filter(Boolean);
  const shop = L.shop && typeof L.shop === 'object' ? L.shop : {};
  L.shop = {
    name: str(shop.name, 100).trim() || 'Loja da campanha',
    open: shop.open !== false,
    items: (Array.isArray(shop.items) ? shop.items : []).slice(0, LIMITS.shopItems).map(cleanShopItem).filter(Boolean)
  };
  L.handouts = (Array.isArray(L.handouts) ? L.handouts : []).slice(0, LIMITS.handouts).map(cleanHandout).filter(Boolean);
  L.sessions = (Array.isArray(L.sessions) ? L.sessions : []).slice(0, LIMITS.sessions).map(cleanSession).filter(Boolean)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  // Compras já processadas (idempotência por requestId do cliente).
  L.shopRequests = (Array.isArray(L.shopRequests) ? L.shopRequests : [])
    .filter(r => r && typeof r === 'object' && str(r.id, 80))
    .slice(-200)
    .map(r => ({ id: str(r.id, 80), userId: int(r.userId, 0, 0, 1e9),
      result: r.result && typeof r.result === 'object' ? r.result : null,
      at: isoOrNull(r.at) }));
  L.lastTreasure = L.lastTreasure && typeof L.lastTreasure === 'object' ? {
    text: str(L.lastTreasure.text, 3000), at: isoOrNull(L.lastTreasure.at),
    byName: str(L.lastTreasure.byName, 60)
  } : null;
  return L;
}
function inventoryWeight(c) {
  return Math.round((c.inventory || []).reduce((sum, it) =>
    sum + num(it && it.weightKg != null ? it.weightKg : it && it.weight, 0, 0, 10000) *
      num(it && it.qty, 1, 0, 100000), 0) * 100) / 100;
}
function participants(camp, user, ctx) {
  const users = (ctx && ctx.users) || [], chars = (ctx && ctx.characters) || [];
  const ids = [camp.ownerId, ...(camp.memberIds || [])].filter((id, i, a) => a.indexOf(id) === i);
  return ids.map(id => {
    const u = users.find(x => x.id === id);
    if (!u) return null;
    return {
      id, username: u.username, isOwner: id === camp.ownerId, mine: id === user.id,
      characters: chars.filter(ch => ch.ownerId === id && (ch.campaignIds || []).includes(camp.id))
        .map(ch => ({ id: ch.id, name: ch.name, gold: int(ch.gold, 0, 0, 10000000),
          weightKg: inventoryWeight(ch),
          capacityKg: Math.round(num(ch.abilities && ch.abilities.str, 10, 1, 30) * 7.5 * 10) / 10 }))
    };
  }).filter(Boolean);
}
function view(camp, user, ctx) {
  const L = ensure(camp);
  const owner = mapServer.isOwner(camp, user);
  return {
    campaignId: camp.id, isOwner: owner, serverTime: Date.now(),
    musicPresets: MUSIC_PRESETS, music: Object.assign({}, L.music),
    participants: participants(camp, user, ctx),
    tables: L.tables.filter(t => owner || t.shared).map(t => Object.assign({}, t)),
    lastTreasure: owner ? L.lastTreasure : null,
    shop: { name: L.shop.name, open: L.shop.open, items: L.shop.items.map(it => Object.assign({}, it)) },
    handouts: L.handouts.filter(h => owner || h.targetUserId === user.id).map(h => Object.assign({}, h)),
    sessions: L.sessions.map(s => Object.assign({}, s, {
      myRsvp: (s.rsvps[String(user.id)] || {}).status || ''
    }))
  };
}
function live(camp, user) {
  const L = ensure(camp);
  return {
    campaignId: camp.id, campaignName: camp.name, isOwner: mapServer.isOwner(camp, user),
    music: Object.assign({}, L.music),
    handouts: L.handouts.filter(h => h.targetUserId === user.id && !h.readAt)
      .map(h => Object.assign({}, h, { campaignId: camp.id, campaignName: camp.name }))
  };
}

// RNG com semente opcional (teste/repetibilidade); sem semente, aleatório.
function rng(seed) {
  if (seed == null || seed === '') return Math.random;
  let a = (Number(seed) >>> 0) || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const dice = (r, n, sides) => { let s = 0; for (let i = 0; i < n; i++) s += 1 + Math.floor(r() * sides); return s; };
function rollTable(table, seed) {
  const entries = cleanEntries(table && table.entries);
  if (!entries.length) return null;
  const total = entries.reduce((s, e) => s + e.weight, 0);
  let pick = rng(seed)() * total;
  for (const e of entries) { pick -= e.weight; if (pick < 0) return e; }
  return entries[entries.length - 1];
}
const GEM_KINDS = ['ágata', 'quartzo', 'turquesa', 'ametista', 'topázio', 'safira', 'esmeralda', 'rubi', 'diamante'];
const ART_KINDS = ['cálice trabalhado', 'tapeçaria antiga', 'estatueta de marfim', 'coroa cerimonial',
  'quadro de mestre antigo', 'caixa de música', 'espelho com moldura de prata', 'instrumento raro'];
const MAGIC_HINTS = {
  comum: ['poção de cura', 'item de utilidade menor', 'pergaminho de magia de 1º nível'],
  incomum: ['arma +1', 'armadura +1', 'item maravilhoso incomum', 'poção de cura maior'],
  raro: ['arma +2', 'item maravilhoso raro', 'pergaminho de magia de 4º/5º nível'],
  'muito raro': ['arma +3', 'item maravilhoso muito raro', 'armadura especial'],
  lendário: ['item lendário (escolha do mestre)', 'artefato menor da campanha']
};
function generateTreasure(opts) {
  opts = opts || {};
  const r = rng(opts.seed);
  const cr = num(opts.cr, 1, 0, 30);
  const hoard = opts.kind === 'hoard';
  const band = cr <= 4 ? 0 : cr <= 10 ? 1 : cr <= 16 ? 2 : 3;
  const lines = [];
  let coins;
  if (!hoard) {
    const table = [
      () => dice(r, 5, 6) + ' PC, ' + dice(r, 3, 6) + ' PP, ' + dice(r, 2, 6) + ' PO',
      () => dice(r, 4, 6) * 10 + ' PC, ' + dice(r, 2, 6) * 10 + ' PP, ' + dice(r, 6, 6) * 10 + ' PO',
      () => dice(r, 4, 6) * 100 + ' PP, ' + dice(r, 4, 6) * 100 + ' PO',
      () => dice(r, 2, 6) * 1000 + ' PO, ' + dice(r, 8, 6) * 100 + ' PL'
    ];
    coins = table[band]();
    lines.push('Moedas: ' + coins + '.');
    if (r() < 0.25 + band * 0.1) {
      const value = [10, 50, 100, 500][band] * (1 + Math.floor(r() * 4));
      lines.push('Extra: ' + (1 + Math.floor(r() * 3)) + ' × ' +
        GEM_KINDS[Math.min(GEM_KINDS.length - 1, band * 2 + Math.floor(r() * 3))] +
        ' (cerca de ' + value + ' PO cada).');
    }
  } else {
    const mult = [1, 10, 100, 1000][band];
    coins = dice(r, 6, 6) * mult + ' PO' +
      (band ? ', ' + dice(r, 3, 6) * mult / 10 + ' PL' : ', ' + dice(r, 3, 6) * 100 + ' PP');
    lines.push('Moedas do tesouro: ' + coins + '.');
    const valuables = dice(r, 2, 4) + band * 2;
    const gemValue = [10, 50, 100, 1000][band];
    lines.push('Objetos de valor: ' + valuables + ' itens (gemas de ' +
      GEM_KINDS[Math.min(GEM_KINDS.length - 1, band * 2 + Math.floor(r() * 3))] +
      ' e/ou ' + ART_KINDS[Math.floor(r() * ART_KINDS.length)] +
      '), cerca de ' + gemValue + ' PO cada.');
    const rarities = band === 0 ? ['comum', 'incomum'] : band === 1 ? ['incomum', 'raro']
      : band === 2 ? ['raro', 'muito raro'] : ['muito raro', 'lendário'];
    const magicCount = 1 + Math.floor(r() * (2 + band));
    for (let i = 0; i < magicCount; i++) {
      const rarity = rarities[Math.floor(r() * rarities.length)];
      const hints = MAGIC_HINTS[rarity];
      lines.push('Item mágico (' + rarity + '): ' + hints[Math.floor(r() * hints.length)] + '.');
    }
  }
  return {
    cr, kind: hoard ? 'hoard' : 'individual',
    title: (hoard ? 'Tesouro acumulado' : 'Tesouro individual') + ' · ND ' + cr,
    text: lines.join('\n')
  };
}

function ownerOnly(camp, user) {
  return mapServer.isOwner(camp, user) ? null
    : { error: 'Só o mestre desta campanha faz isso.', code: 403 };
}
function action(camp, user, body, ctx) {
  const L = ensure(camp);
  const now = new Date().toISOString();
  const type = String(body.action || '');
  // Ações de jogador primeiro (comprar, presença, ler handout).
  if (type === 'shop.buy') {
    // requestId opcional: clique repetido/retry com o mesmo id devolve
    // o resultado da primeira compra, sem cobrar de novo. Cliente
    // atual, que não manda requestId, continua igual.
    const requestId = str(body.requestId, 80);
    if (requestId) {
      const seen = L.shopRequests.find(r => r.id === requestId && r.userId === user.id);
      if (seen && seen.result) return Object.assign({}, seen.result, { duplicate: true });
    }
    if (!L.shop.open && !mapServer.isOwner(camp, user)) return { error: 'A loja está fechada.', code: 403 };
    const chars = (ctx && ctx.characters) || [];
    const ch = chars.find(x => x.id === Number(body.characterId) && x.ownerId === user.id);
    if (!ch) return { error: 'Escolha um personagem seu pra comprar.', code: 403 };
    if (!(ch.campaignIds || []).includes(camp.id)) {
      return { error: 'Ligue esse personagem a esta campanha antes de comprar.', code: 400 };
    }
    const item = L.shop.items.find(x => x.id === body.itemId);
    if (!item) return { error: 'Item não encontrado na loja.', code: 404 };
    const qty = int(body.qty, 1, 1, 100);
    if (item.stock >= 0 && item.stock < qty) return { error: 'Estoque insuficiente (' + item.stock + ').', code: 400 };
    const total = item.priceGp * qty;
    if (int(ch.gold, 0, 0, 10000000) < total) {
      return { error: ch.name + ' tem ' + int(ch.gold, 0, 0, 10000000) + ' PO e a compra custa ' + total + ' PO.', code: 400 };
    }
    ch.gold = int(ch.gold, 0, 0, 10000000) - total;
    ch.inventory = Array.isArray(ch.inventory) ? ch.inventory : [];
    const existing = ch.inventory.find(x => String(x.name || '').toLowerCase() === item.name.toLowerCase() &&
      num(x.weightKg, 0, 0, 10000) === item.weightKg);
    if (existing) existing.qty = int(existing.qty, 1, 0, 100000) + qty;
    else ch.inventory.push({ id: newId('i'), name: item.name, qty, weightKg: item.weightKg,
      description: item.description, source: 'Loja: ' + L.shop.name });
    if (item.stock >= 0) item.stock -= qty;
    const result = { ok: true, bought: { item: item.name, qty, totalGp: total, characterId: ch.id,
      characterName: ch.name, gold: ch.gold, weightKg: inventoryWeight(ch) } };
    if (requestId) {
      L.shopRequests.push({ id: requestId, userId: user.id,
        result: JSON.parse(JSON.stringify(result)), at: now });
      if (L.shopRequests.length > 200) L.shopRequests.splice(0, L.shopRequests.length - 200);
    }
    return result;
  }
  if (type === 'session.rsvp') {
    const s = L.sessions.find(x => x.id === body.id);
    if (!s) return { error: 'Sessão não encontrada.', code: 404 };
    const status = ['yes', 'no', 'maybe'].includes(body.status) ? body.status : '';
    if (!status) delete s.rsvps[String(user.id)];
    else s.rsvps[String(user.id)] = { status, name: user.username, at: now };
    s.updatedAt = now;
    return { ok: true, session: s };
  }
  if (type === 'handout.read') {
    const h = L.handouts.find(x => x.id === body.id);
    if (!h || (h.targetUserId !== user.id && !mapServer.isOwner(camp, user))) {
      return { error: 'Handout não encontrado.', code: 404 };
    }
    if (h.targetUserId === user.id && !h.readAt) h.readAt = now;
    return { ok: true, handout: h };
  }
  const denied = ownerOnly(camp, user);
  if (denied) return denied;
  if (type === 'music.set') {
    const presetId = String(body.presetId || '');
    const customUrl = String(body.customUrl || '').trim();
    if (customUrl && !/^https:\/\/[^\s"'<>]{4,500}$/.test(customUrl)) {
      return { error: 'URL de áudio inválida (use um link direto https:// do arquivo de áudio).', code: 400 };
    }
    if (!customUrl && !MUSIC_PRESETS.some(p => p.id === presetId)) {
      return { error: 'Escolha um ambiente ou informe a URL do áudio.', code: 400 };
    }
    const preset = MUSIC_PRESETS.find(p => p.id === presetId);
    L.music = cleanMusic({
      presetId, customUrl, playing: true, startedAt: Date.now(), updatedAt: now,
      byName: user.username,
      title: str(body.title, 100).trim() || (preset ? preset.label : 'Faixa do mestre')
    });
    return { ok: true, music: L.music };
  }
  if (type === 'music.stop') {
    L.music = cleanMusic(Object.assign({}, L.music, { playing: false, updatedAt: now, byName: user.username }));
    return { ok: true, music: L.music };
  }
  if (type === 'table.save') {
    const entries = cleanEntries(body.entries);
    if (!str(body.name, 100).trim()) return { error: 'Dê um nome à tabela.', code: 400 };
    if (!entries.length) return { error: 'Coloque pelo menos uma entrada na tabela.', code: 400 };
    let table = body.id ? L.tables.find(t => t.id === body.id) : null;
    if (body.id && !table) return { error: 'Tabela não encontrada.', code: 404 };
    if (!table) {
      if (L.tables.length >= LIMITS.tables) return { error: 'Limite de tabelas nesta campanha.', code: 400 };
      table = { id: newId('tb'), createdAt: now, lastRoll: null };
      L.tables.push(table);
    }
    Object.assign(table, { name: str(body.name, 100).trim(), entries,
      shared: !!body.shared, updatedAt: now });
    return { ok: true, table };
  }
  if (type === 'table.delete') {
    const before = L.tables.length;
    L.tables = L.tables.filter(t => t.id !== body.id);
    if (L.tables.length === before) return { error: 'Tabela não encontrada.', code: 404 };
    return { ok: true, deleted: body.id };
  }
  if (type === 'table.roll') {
    const table = L.tables.find(t => t.id === body.id);
    if (!table) return { error: 'Tabela não encontrada.', code: 404 };
    const entry = rollTable(table, body.seed);
    if (!entry) return { error: 'Tabela sem entradas.', code: 400 };
    table.lastRoll = { text: entry.text, at: now, byName: user.username };
    return { ok: true, tableId: table.id, tableName: table.name, result: entry.text, at: now };
  }
  if (type === 'treasure.generate') {
    const treasure = generateTreasure({ cr: body.cr, kind: body.kind, seed: body.seed });
    L.lastTreasure = { text: treasure.title + '\n' + treasure.text, at: now, byName: user.username };
    return { ok: true, treasure };
  }
  if (type === 'shop.settings') {
    L.shop.name = str(body.name, 100).trim() || L.shop.name;
    L.shop.open = body.open !== false;
    return { ok: true, shop: L.shop };
  }
  if (type === 'shop.item.save') {
    const clean = cleanShopItem(body.item || body);
    if (!clean) return { error: 'Dê um nome ao item da loja.', code: 400 };
    let item = body.id || (body.item && body.item.id)
      ? L.shop.items.find(x => x.id === (body.id || body.item.id)) : null;
    if ((body.id || (body.item && body.item.id)) && !item) return { error: 'Item não encontrado.', code: 404 };
    if (!item) {
      if (L.shop.items.length >= LIMITS.shopItems) return { error: 'Limite de itens na loja.', code: 400 };
      item = { id: newId('it') };
      L.shop.items.push(item);
    }
    Object.assign(item, clean, { id: item.id });
    return { ok: true, item };
  }
  if (type === 'shop.item.delete') {
    const before = L.shop.items.length;
    L.shop.items = L.shop.items.filter(x => x.id !== body.id);
    if (L.shop.items.length === before) return { error: 'Item não encontrado.', code: 404 };
    return { ok: true, deleted: body.id };
  }
  if (type === 'handout.create') {
    if (L.handouts.length >= LIMITS.handouts) return { error: 'Limite de handouts nesta campanha.', code: 400 };
    const targetId = Number(body.targetUserId);
    const parts = participants(camp, user, ctx);
    const target = parts.find(p => p.id === targetId);
    if (!target) return { error: 'Escolha um jogador desta campanha.', code: 400 };
    if (target.id === user.id) return { error: 'Escolha outro jogador pro handout privado.', code: 400 };
    if (!str(body.title, 120).trim()) return { error: 'Dê um título ao handout.', code: 400 };
    if (!str(body.text, 10000).trim() && !imageIdOk(body.imageId)) {
      return { error: 'Escreva um texto ou envie uma imagem.', code: 400 };
    }
    const handout = cleanHandout({
      id: newId('ho'), title: body.title, text: body.text, imageId: body.imageId,
      uploaded: !!body.uploaded, targetUserId: target.id, targetName: target.username,
      byName: user.username, createdAt: now
    });
    L.handouts.push(handout);
    return { ok: true, handout };
  }
  if (type === 'handout.delete') {
    const h = L.handouts.find(x => x.id === body.id);
    if (!h) return { error: 'Handout não encontrado.', code: 404 };
    L.handouts = L.handouts.filter(x => x.id !== h.id);
    return { ok: true, deleted: h.id, removedImageId: h.uploaded ? h.imageId : '' };
  }
  if (type === 'session.save') {
    const clean = cleanSession(body.session || body);
    if (!clean) return { error: 'Informe data e hora da sessão.', code: 400 };
    let s = body.id || (body.session && body.session.id)
      ? L.sessions.find(x => x.id === (body.id || body.session.id)) : null;
    if ((body.id || (body.session && body.session.id)) && !s) return { error: 'Sessão não encontrada.', code: 404 };
    if (!s) {
      if (L.sessions.length >= LIMITS.sessions) return { error: 'Limite de sessões agendadas.', code: 400 };
      s = { id: newId('ss'), rsvps: {}, createdAt: now };
      L.sessions.push(s);
    }
    const rsvps = s.rsvps || {};
    Object.assign(s, clean, { id: s.id, rsvps, updatedAt: now });
    L.sessions.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { ok: true, session: s };
  }
  if (type === 'session.delete') {
    const before = L.sessions.length;
    L.sessions = L.sessions.filter(x => x.id !== body.id);
    if (L.sessions.length === before) return { error: 'Sessão não encontrada.', code: 404 };
    return { ok: true, deleted: body.id };
  }
  return { error: 'Ação inválida.', code: 400 };
}

function exportData(camp, user) {
  const L = ensure(camp);
  const owner = mapServer.isOwner(camp, user);
  return {
    music: owner ? Object.assign({}, L.music, { playing: false }) : null,
    tables: L.tables.filter(t => owner || t.shared).map(t => Object.assign({}, t)),
    shop: { name: L.shop.name, open: L.shop.open, items: L.shop.items.map(it => Object.assign({}, it)) },
    // Handout: mestre exporta todos; jogador, só os endereçados a ele.
    handouts: L.handouts.filter(h => owner || h.targetUserId === user.id)
      .map(h => Object.assign({}, h, { targetUserId: owner ? h.targetUserId : null })),
    sessions: L.sessions.map(s => Object.assign({}, s, { rsvps: owner ? s.rsvps : {} }))
  };
}
function importData(camp, raw, user) {
  const src = raw && typeof raw === 'object' ? raw : {};
  camp.leva2 = {
    music: cleanMusic(Object.assign({}, src.music || {}, { playing: false })),
    tables: (Array.isArray(src.tables) ? src.tables : []).slice(0, LIMITS.tables)
      .map(t => { const c = cleanTable(t); if (c) c.id = newId('tb'); return c; }).filter(Boolean),
    shop: src.shop,
    // Sem os membros originais, handout importado fica endereçado a quem
    // importou (nunca vaza pra outra pessoa).
    handouts: (Array.isArray(src.handouts) ? src.handouts : []).slice(0, LIMITS.handouts)
      .map(h => { const c = cleanHandout(h); if (c) { c.id = newId('ho'); c.targetUserId = user.id; c.targetName = user.username; } return c; })
      .filter(Boolean),
    sessions: (Array.isArray(src.sessions) ? src.sessions : []).slice(0, LIMITS.sessions)
      .map(s => { const c = cleanSession(s); if (c) { c.id = newId('ss'); c.rsvps = {}; } return c; }).filter(Boolean),
    lastTreasure: null
  };
  return ensure(camp);
}

module.exports = { MUSIC_PRESETS, LIMITS, ensure, view, live, action,
  rollTable, generateTreasure, inventoryWeight, exportData, importData };
