// CODEX Leva 3 — tempo real (SSE), chamada de voz/vídeo (sinalização
// WebRTC), ataque mirado com dano automático, homebrew e ficha de
// Ordem Paranormal.
//
// Tempo real: um fluxo SSE por usuário logado empurra só INVALIDAÇÃO
// ({type, campaignId/chatId, at}) — nunca conteúdo. Sussurro, conversa
// privada e segredo do escudo continuam filtrados nas rotas normais;
// o evento só diz "mudou, busca de novo" e quem não pode ver busca e
// recebe o mesmo 403/filtro de sempre. Exceção: sinalização da chamada
// (offer/answer/ICE) vai só pro usuário do peer destinatário.
//
// Chamada: mesh WebRTC entre os navegadores (grupo pequeno, ~4-6).
// O servidor só sinaliza e lista quem está na sala da campanha.
// STUN público por padrão; TURN opcional por ambiente
// (TURN_URL/TURN_USERNAME/TURN_CREDENTIAL) — sem TURN, rede muito
// fechada (CGNAT/simétrico) pode não conectar; documentado no README.
'use strict';

const crypto = require('crypto');
const socialServer = require('./social-server');

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const normType = s => String(s || '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim();
function sanitizeDamageTypes(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    const t = normType(x).slice(0, 30);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 20) break;
  }
  return out;
}

function createLeva3(ctx) {
  // ctx: { state: () => state, send, saveSoon, mapServer, gmServer, rollExpr }
  const streams = new Set(); // {res, userId}
  const callRooms = new Map(); // campaignId -> Map peerId -> {peerId,userId,name,at,queue:[]}

  function ensureState(state) {
    if (!Array.isArray(state.homebrew)) state.homebrew = [];
    if (!Array.isArray(state.ordemSheets)) state.ordemSheets = [];
    return state;
  }

  // ---------- Tempo real (SSE) ----------
  function broadcast(type, data, onlyUserId) {
    const payload = 'event: ' + type + '\ndata: ' +
      JSON.stringify(Object.assign({ type, at: Date.now() }, data || {})) + '\n\n';
    // Evento de campanha só vai pra quem tem acesso a ela (dono/membro/
    // ADM): estranho nem fica sabendo que a mesa mexeu. Sem campaignId
    // (ex.: homebrew/comunidade) continua pra todos os logados.
    let allowed = null;
    if (!onlyUserId && data && data.campaignId != null) {
      const state = ctx.state();
      const camp = (state.campaigns || []).find(c => c.id === data.campaignId);
      allowed = new Set();
      if (camp) {
        for (const u of state.users || []) {
          if (ctx.mapServer.canAccess(camp, u)) allowed.add(u.id);
        }
      }
    }
    for (const s of streams) {
      if (onlyUserId && s.userId !== onlyUserId) continue;
      if (allowed && !allowed.has(s.userId)) continue;
      try { s.res.write(payload); } catch (e) { streams.delete(s); }
    }
  }
  function pushRoll(state, roll) {
    state.rolls.push(roll);
    if (state.rolls.length > 8000) state.rolls.splice(0, state.rolls.length - 8000);
    return roll;
  }
  function handleStream(req, res, me) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache', Connection: 'keep-alive',
      'X-Accel-Buffering': 'no' });
    const entry = { res, userId: me.id };
    streams.add(entry);
    res.write('event: hello\ndata: ' + JSON.stringify({ type: 'hello', at: Date.now() }) + '\n\n');
    const ping = setInterval(() => {
      try { res.write('event: heartbeat\ndata: {"type":"heartbeat"}\n\n'); }
      catch (e) { clearInterval(ping); streams.delete(entry); }
    }, 25000);
    if (ping.unref) ping.unref();
    req.on('close', () => { clearInterval(ping); streams.delete(entry); });
  }

  // ---------- Chamada (sinalização) ----------
  function iceServers() {
    const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    if (process.env.TURN_URL) {
      list.push({ urls: process.env.TURN_URL.split(',').map(s => s.trim()).filter(Boolean),
        username: process.env.TURN_USERNAME || undefined,
        credential: process.env.TURN_CREDENTIAL || undefined });
    }
    return list;
  }
  function room(campaignId) {
    let r = callRooms.get(campaignId);
    if (!r) { r = new Map(); callRooms.set(campaignId, r); }
    // Peer sem sinal há 90s saiu sem avisar (fechou a aba): limpa.
    const now = Date.now();
    for (const [pid, peer] of r) if (now - peer.at > 90000) r.delete(pid);
    return r;
  }
  function peerList(campaignId, exceptPeerId) {
    return [...room(campaignId).values()]
      .filter(p => p.peerId !== exceptPeerId)
      .map(p => ({ peerId: p.peerId, userId: p.userId, name: p.name, nickStyle: p.nickStyle || '' }));
  }
  function callJoin(camp, me) {
    const r = room(camp.id);
    // Mesmo usuário em outra aba/aparelho: o peer antigo sai.
    for (const [pid, peer] of r) if (peer.userId === me.id) r.delete(pid);
    const peerId = 'p' + crypto.randomBytes(8).toString('hex');
    const peers = peerList(camp.id, peerId);
    r.set(peerId, { peerId, userId: me.id, name: socialServer.shownName(me),
      nickStyle: socialServer.nickStyleOf(me), at: Date.now(), queue: [] });
    // Quem já estava recebe o aviso pra criar a oferta pro novo.
    for (const p of peers) {
      broadcast('call-signal', { campaignId: camp.id, kind: 'join',
        fromPeerId: peerId, fromUserId: me.id, fromName: socialServer.shownName(me),
        fromNickStyle: socialServer.nickStyleOf(me) }, p.userId);
    }
    broadcast('call', { campaignId: camp.id });
    return { peerId, peers, iceServers: iceServers() };
  }
  function callSignal(camp, me, body) {
    const r = room(camp.id);
    const from = [...r.values()].find(p => p.userId === me.id);
    if (!from) return { error: 'Entre na chamada antes de sinalizar.', code: 400 };
    from.at = Date.now();
    const to = r.get(str(body.toPeerId, 40));
    if (!to) return { error: 'Participante não está mais na chamada.', code: 404 };
    const kind = ['offer', 'answer', 'ice', 'bye'].includes(body.kind) ? body.kind : null;
    if (!kind) return { error: 'Sinal inválido.', code: 400 };
    // Sinalização WebRTC é pequena (SDP/ICE): teto de 64 KB no payload,
    // nada de usar a fila/SSE como canal de arquivo.
    if (body.payload != null &&
        JSON.stringify(body.payload).length > 64 * 1024) {
      return { error: 'Sinal grande demais.', code: 413 };
    }
    const msg = { campaignId: camp.id, kind, fromPeerId: from.peerId,
      fromUserId: me.id, fromName: socialServer.shownName(me),
      fromNickStyle: socialServer.nickStyleOf(me),
      payload: body.payload == null ? null : body.payload };
    // Fila de reserva (poll) + empurrão SSE pro destinatário.
    to.queue.push(msg);
    if (to.queue.length > 100) to.queue.splice(0, to.queue.length - 100);
    broadcast('call-signal', msg, to.userId);
    return { ok: true };
  }
  function callLeave(camp, me, peerId) {
    const r = room(camp.id);
    const mine = [...r.values()].filter(p => p.userId === me.id &&
      (!peerId || p.peerId === peerId));
    for (const p of mine) {
      r.delete(p.peerId);
      for (const other of r.values()) {
        broadcast('call-signal', { campaignId: camp.id, kind: 'leave',
          fromPeerId: p.peerId, fromUserId: me.id, fromName: socialServer.shownName(me),
          fromNickStyle: socialServer.nickStyleOf(me) }, other.userId);
      }
    }
    broadcast('call', { campaignId: camp.id });
    return { ok: true };
  }

  // ---------- Ataque mirado ----------
  function doubleDiceExpr(expr) {
    return String(expr || '').replace(/(\d*)d(\d+)/gi,
      (m, n, sides) => (Math.min(100, (parseInt(n || '1', 10)) * 2)) + 'd' + sides);
  }
  function resolveTarget(state, camp, channel, token) {
    // CA/PV/resistências/concentração de onde o token estiver ligado:
    // ficha de personagem, ficha completa de NPC, NPC simplificado ou
    // o próprio token (CA/PV/tipos editados no painel).
    const out = { ac: token.ac != null ? token.ac : null,
      resistances: sanitizeDamageTypes(token.resistances),
      vulnerabilities: sanitizeDamageTypes(token.vulnerabilities),
      immunities: sanitizeDamageTypes(token.immunities),
      hp: token.hp, hpMax: token.hpMax, concentration: '', char: null, npc: null, sheet: null };
    if (token.charId) {
      const ch = state.characters.find(c => c.id === token.charId);
      if (ch) {
        out.char = ch;
        if (out.ac == null) out.ac = ch.armorClass;
        if (!out.resistances.length) out.resistances = sanitizeDamageTypes(ch.resistances);
        if (!out.vulnerabilities.length) out.vulnerabilities = sanitizeDamageTypes(ch.vulnerabilities);
        if (!out.immunities.length) out.immunities = sanitizeDamageTypes(ch.immunities);
        out.hp = ch.hpCurrent; out.hpMax = ch.hpMax;
        out.concentration = ch.concentration || '';
      }
    } else if (token.npcSheetId) {
      ctx.gmServer.ensureGm(camp);
      const sheet = (camp.gmNpcSheets || []).find(x => x.id === token.npcSheetId);
      if (sheet) {
        out.sheet = sheet;
        if (out.ac == null) out.ac = sheet.armorClass;
        if (!out.resistances.length) out.resistances = sanitizeDamageTypes(sheet.resistances);
        if (!out.vulnerabilities.length) out.vulnerabilities = sanitizeDamageTypes(sheet.vulnerabilities);
        if (!out.immunities.length) out.immunities = sanitizeDamageTypes(sheet.immunities);
        out.hp = sheet.hpCurrent; out.hpMax = sheet.hpMax;
        out.concentration = sheet.concentration || '';
      }
    } else if (token.npcId) {
      ctx.gmServer.ensureGm(camp);
      const npc = (camp.gmNpcs || []).find(n => n.id === token.npcId);
      if (npc) {
        out.npc = npc;
        if (out.ac == null) out.ac = npc.armorClass != null ? npc.armorClass : npc.ac;
        if (!out.resistances.length) out.resistances = sanitizeDamageTypes(npc.resistances);
        if (!out.vulnerabilities.length) out.vulnerabilities = sanitizeDamageTypes(npc.vulnerabilities);
        if (!out.immunities.length) out.immunities = sanitizeDamageTypes(npc.immunities);
        out.hp = npc.hpCurrent; out.hpMax = npc.hpMax;
      }
    }
    if (out.ac == null) out.ac = 10;
    return out;
  }
  function applyDamage(state, token, target, damage) {
    // PV temporário absorve primeiro (ficha); depois PV atual, sem
    // passar de 0 pra baixo na ficha (token livre pode negativar).
    let remaining = damage;
    const holder = target.char || target.sheet;
    if (holder) {
      const temp = Math.max(0, holder.hpTemp || 0);
      const absorbed = Math.min(temp, remaining);
      holder.hpTemp = temp - absorbed;
      remaining -= absorbed;
      holder.hpCurrent = Math.max(0, (holder.hpCurrent || 0) - remaining);
      if (holder.hpCurrent <= 0) holder.concentration = '';
      token.hp = holder.hpCurrent; token.hpMax = holder.hpMax;
      return holder.hpCurrent;
    }
    if (target.npc) {
      target.npc.hpCurrent = Math.max(0, (target.npc.hpCurrent || 0) - remaining);
      token.hp = target.npc.hpCurrent; token.hpMax = target.npc.hpMax;
      return target.npc.hpCurrent;
    }
    token.hp = (token.hp == null ? 0 : token.hp) - remaining;
    return token.hp;
  }
  // Teto são pra expressão de dano do ataque mirado: no máximo 20
  // dados, faces até 100 e bônus total até 100 (crítico dobra os
  // dados depois, como manda a regra).
  function validDamageExpr(expr) {
    const clean = String(expr || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!clean || clean.length > 60) return false;
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return false;
    const terms = clean.match(/[+-]?(\d*d\d+|\d+)/g) || [];
    let dice = 0, bonus = 0, hasDice = false;
    for (const t of terms) {
      const sign = t.startsWith('-') ? -1 : 1;
      const dm = t.replace(/^[+-]/, '').match(/^(\d*)d(\d+)$/);
      if (dm) {
        hasDice = true;
        dice += parseInt(dm[1] || '1', 10);
        const sides = parseInt(dm[2], 10);
        if (sides < 2 || sides > 100) return false;
      } else {
        bonus += sign * parseInt(t.replace(/^[+-]/, ''), 10);
      }
    }
    return hasDice && dice <= 20 && Math.abs(bonus) <= 100;
  }
  function combatAttack(state, camp, me, body) {
    const channel = ctx.mapServer.visibleChannel(camp, me, body.channelId);
    const owner = ctx.mapServer.isOwner(camp, me);
    const attacker = (channel.tokens || []).find(t => t.id === str(body.attackerTokenId, 64));
    const targetToken = (channel.tokens || []).find(t => t.id === str(body.targetTokenId, 64));
    if (!attacker || !targetToken) return { error: 'Token atacante ou alvo não encontrado neste canal.', code: 404 };
    if ((attacker.hidden || targetToken.hidden) && !owner) {
      return { error: 'Token oculto.', code: 403 };
    }
    // Quem ataca: mestre com qualquer token; jogador só com token dele
    // (colocou ou é o personagem dele).
    const atkChar = attacker.charId && state.characters.find(c => c.id === attacker.charId);
    const mine = attacker.ownerId === me.id || (atkChar && atkChar.ownerId === me.id);
    if (!owner && !mine) return { error: 'Você só ataca com o seu token/personagem.', code: 403 };
    if (body.damageExpr != null && String(body.damageExpr).trim() &&
        !validDamageExpr(body.damageExpr)) {
      return { error: 'Expressão de dano inválida ou grande demais (máx. 20 dados de até 100 faces). Ex.: 1d8+3', code: 400 };
    }
    const bonus = Math.round(num(body.attackBonus, 0, -20, 40));
    const mode = body.mode === 'adv' || body.mode === 'dis' ? body.mode : 'normal';
    const dice = [1 + Math.floor(Math.random() * 20)];
    if (mode !== 'normal') dice.push(1 + Math.floor(Math.random() * 20));
    const kept = mode === 'adv' ? Math.max(...dice)
      : mode === 'dis' ? Math.min(...dice) : dice[0];
    // Controle discreto do admin vale também aqui, sem marca no feed.
    let keptFinal = kept;
    if (me.isAdmin && me.rollControl) {
      keptFinal = me.rollControl.kind === 'exact'
        ? Math.max(1, Math.min(20, me.rollControl.value))
        : Math.max(kept, Math.max(1, Math.min(20, me.rollControl.value)));
      me.rollControl = null;
    }
    const crit = keptFinal === 20, fumble = keptFinal === 1;
    const attackTotal = keptFinal + bonus;
    const target = resolveTarget(state, camp, channel, targetToken);
    const hit = crit || (!fumble && attackTotal >= target.ac);
    const label = str(body.label, 80).trim() || 'Ataque';
    const damageType = normType(body.damageType).slice(0, 30);
    let damage = 0, damageRaw = 0, mitigation = '', concentrationDc = null;
    // O detalhe que vai pro FEED (mesa inteira lê) não leva CA nem PV
    // exatos do alvo; a versão completa só volta na resposta do mestre.
    const critLabel = crit ? ' — CRÍTICO' : fumble ? ' — FALHA NATURAL' : '';
    let detail = label + ' em ' + targetToken.name + ': d20 [' + dice.join(', ') + ']' +
      (bonus ? (bonus > 0 ? '+' : '') + bonus : '') + ' = ' + attackTotal + critLabel;
    let detailFull = label + ' em ' + targetToken.name + ': d20 [' + dice.join(', ') + ']' +
      (bonus ? (bonus > 0 ? '+' : '') + bonus : '') + ' = ' + attackTotal +
      ' vs CA ' + target.ac + critLabel;
    if (hit) {
      const expr = crit ? doubleDiceExpr(body.damageExpr) : str(body.damageExpr, 60);
      const rolled = ctx.rollExpr(expr);
      if (!rolled) return { error: 'Expressão de dano inválida. Ex.: 1d8+3', code: 400 };
      damageRaw = Math.max(0, rolled.total);
      damage = damageRaw;
      if (damageType && target.immunities.includes(damageType)) { damage = 0; mitigation = 'imunidade'; }
      else if (damageType && target.resistances.includes(damageType)) { damage = Math.floor(damageRaw / 2); mitigation = 'resistência'; }
      else if (damageType && target.vulnerabilities.includes(damageType)) { damage = damageRaw * 2; mitigation = 'vulnerabilidade'; }
      const hpAfter = applyDamage(state, targetToken, target, damage);
      target.hp = hpAfter;
      const damageBit = ' · ACERTOU · dano ' + expr + ' [' + rolled.dice.join(', ') + ']' +
        (rolled.bonus ? (rolled.bonus > 0 ? '+' : '') + rolled.bonus : '') + ' = ' + damageRaw +
        (damageType ? ' ' + damageType : '') +
        (mitigation ? ' → ' + damage + ' (' + mitigation + ')' : '');
      detail += damageBit;
      detailFull += damageBit +
        ' · ' + targetToken.name + ' PV ' + hpAfter + (target.hpMax != null ? '/' + target.hpMax : '');
      if (damage > 0 && target.concentration && hpAfter > 0) {
        concentrationDc = Math.max(10, Math.floor(damage / 2));
        detail += ' · concentração: CD ' + concentrationDc;
        detailFull += ' · concentração (' + target.concentration + '): CD ' + concentrationDc;
      }
      channel.version++; channel.updatedAt = Date.now();
    } else {
      detail += ' · ERROU';
      detailFull += ' · ERROU';
    }
    const roll = { id: state.seq++, ownerId: me.id, campaignId: camp.id,
      characterName: attacker.name, label: '⚔ ' + label + ' → ' + targetToken.name,
      detail, total: attackTotal, at: new Date().toISOString() };
    pushRoll(state, roll);
    broadcast('roll', { campaignId: camp.id });
    broadcast('map', { campaignId: camp.id, channelId: channel.id });
    // CA/PV exatos do alvo só pro mestre (ou pro dono do personagem
    // alvo); jogador recebe acerto/erro e o dano, sem os números.
    const seeTargetStats = owner || (target.char && target.char.ownerId === me.id);
    return { hit, crit, fumble, dice, kept: keptFinal, attackTotal,
      targetAc: seeTargetStats ? target.ac : null, damage, damageRaw, mitigation,
      targetHp: seeTargetStats ? target.hp : null,
      targetHpMax: seeTargetStats ? target.hpMax : null,
      concentrationDc, detail: seeTargetStats ? detailFull : detail, rollId: roll.id };
  }

  // ---------- Homebrew ----------
  const HB_KINDS = ['spell', 'item', 'feat', 'class', 'species'];
  // Limite de criação por conta, por categoria. Quem já passou do
  // limite (criou antes da regra) não perde nada: continua vendo,
  // editando e usando; só não cria outro daquela categoria até
  // apagar e voltar pra baixo do limite.
  const HB_LIMIT_PER_KIND = 10;
  const HB_KIND_LABEL = { spell: ['magia', 'magias'], item: ['item', 'itens'],
    feat: ['talento', 'talentos'], class: ['classe', 'classes'],
    species: ['raça/espécie', 'raças/espécies'] };
  function homebrewCounts(state, me) {
    ensureState(state);
    const counts = {};
    for (const k of HB_KINDS) counts[k] = 0;
    for (const item of state.homebrew) {
      if (item.ownerId === me.id && counts[item.kind] != null) counts[item.kind]++;
    }
    return counts;
  }
  function homebrewLimitError(state, me, kind, existing) {
    // Editar mantendo a categoria é sempre permitido, mesmo acima do
    // limite. Criar novo — ou mover um existente pra outra categoria
    // — só entra se a categoria de destino estiver abaixo do limite.
    if (existing && existing.kind === kind) return null;
    const count = homebrewCounts(state, me)[kind] || 0;
    if (count < HB_LIMIT_PER_KIND) return null;
    const [singular, plural] = HB_KIND_LABEL[kind];
    return { code: 409, kind, count, limit: HB_LIMIT_PER_KIND,
      counts: homebrewCounts(state, me),
      error: 'Limite de ' + HB_LIMIT_PER_KIND + ' ' + plural +
        ' homebrew por conta atingido (você já tem ' + count +
        '). Apague ' + (kind === 'item' || kind === 'feat'
          ? 'um ' + singular + ' pra criar outro.'
          : 'uma ' + singular + ' pra criar outra.') };
  }
  function sanitizeHomebrew(state, me, body, existing) {
    const kind = HB_KINDS.includes(body.kind) ? body.kind
      : (existing ? existing.kind : null);
    if (!kind) return { error: 'Tipo de homebrew inválido (magia/item/talento/classe/raça).', code: 400 };
    const name = str(body.name, 80).trim();
    if (!name) return { error: 'Nome obrigatório.', code: 400 };
    const data = {};
    const raw = body.data && typeof body.data === 'object' ? body.data : {};
    for (const [k, v] of Object.entries(raw).slice(0, 30)) {
      data[str(k, 40)] = typeof v === 'number' ? num(v, 0, -100000, 100000)
        : typeof v === 'boolean' ? v : str(v, k === 'traits' ? 2000 : 500);
    }
    // Compartilhar só com campanha da qual sou membro/dono (ou ADM).
    const campaignIds = (Array.isArray(body.campaignIds) ? body.campaignIds : [])
      .map(x => parseInt(x, 10)).filter(id => Number.isFinite(id))
      .filter(id => {
        const c = state.campaigns.find(x => x.id === id);
        return c && ctx.mapServer.canAccess(c, me);
      }).slice(0, 20);
    // Publicar na comunidade é escolha do criador (nunca automático):
    // o formulário manda published; sem mandar, mantém o que estava.
    const published = body.published !== undefined
      ? !!body.published : !!(existing && existing.published);
    return { item: {
      id: existing ? existing.id : state.seq++,
      ownerId: me.id, kind, name,
      description: str(body.description, 4000),
      data, campaignIds,
      published,
      publishedAt: published
        ? ((existing && existing.published && existing.publishedAt) || new Date().toISOString())
        : null,
      // Crédito ao criador original quando é cópia da comunidade:
      // nasce na cópia e editar a cópia não apaga o crédito.
      copiedFromId: existing ? (existing.copiedFromId || null) : null,
      creditOwnerId: existing ? (existing.creditOwnerId || null) : null,
      creditName: existing ? (existing.creditName || '') : '',
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } };
  }
  function homebrewView(state, me, item) {
    const owner = state.users.find(u => u.id === item.ownerId);
    const credit = item.creditOwnerId
      ? state.users.find(u => u.id === item.creditOwnerId) : null;
    return Object.assign({}, item, { ownerName: owner ? socialServer.shownName(owner) : '',
      ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
      published: !!item.published,
      // Crédito ao criador original: nome atual dele (nick incluso)
      // se a conta existe; senão o nome guardado na hora da cópia.
      creditName: credit ? socialServer.shownName(credit) : (item.creditName || ''),
      creditNickStyle: credit ? socialServer.nickStyleOf(credit) : '',
      mine: item.ownerId === me.id });
  }
  // ---------- Comunidade de homebrew ----------
  // Página pública dentro do site: só entra o que o criador escolheu
  // publicar (published). Despublicar tira de lá na hora. Quem acha
  // pode copiar pra própria Oficina (respeitando o limite de
  // 10/categoria, com crédito ao criador original) ou usar direto
  // na criação guiada. Não publicado não aparece nem na busca.
  const hbNorm = s => String(s || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  function communityList(state, me, query, kind) {
    ensureState(state);
    const q = hbNorm(query).trim();
    const items = state.homebrew
      .filter(item => item.published && (!kind || item.kind === kind))
      .filter(item => {
        if (!q) return true;
        const owner = state.users.find(u => u.id === item.ownerId);
        const hay = hbNorm(item.name + ' ' + (item.description || '') + ' ' +
          Object.values(item.data || {}).join(' ') + ' ' +
          (owner ? socialServer.shownName(owner) + ' ' + owner.username : ''));
        return q.split(/\s+/).every(word => hay.includes(word));
      })
      .sort((a, b) => String(b.publishedAt || b.updatedAt || '')
        .localeCompare(String(a.publishedAt || a.updatedAt || '')))
      .slice(0, 200)
      .map(item => {
        const view = homebrewView(state, me, item);
        delete view.campaignIds; // comunidade não vaza com quem compartilhou
        return view;
      });
    return { items, total: items.length,
      limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) };
  }
  function copyFromCommunity(state, me, sourceId) {
    ensureState(state);
    const source = state.homebrew.find(x => x.id === Number(sourceId));
    // Só publicado pode ser copiado; não publicado nem existe aqui
    // (404 igual a inexistente, sem vazar que ele existe).
    if (!source || !source.published) {
      return { error: 'Homebrew não encontrado na comunidade.', code: 404 };
    }
    if (source.ownerId === me.id) {
      return { error: 'Esse homebrew já é seu — ele já está na sua Oficina.', code: 400 };
    }
    const already = state.homebrew.find(x =>
      x.ownerId === me.id && x.copiedFromId === source.id);
    if (already) {
      return { item: homebrewView(state, me, already), already: true,
        limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) };
    }
    const limitErr = homebrewLimitError(state, me, source.kind, null);
    if (limitErr) return limitErr;
    const owner = state.users.find(u => u.id === source.ownerId);
    let name = source.name;
    const clash = state.homebrew.some(x => x.ownerId === me.id &&
      x.kind === source.kind && x.name.toLowerCase() === name.toLowerCase());
    if (clash) name = (name + ' (cópia)').slice(0, 80);
    const now = new Date().toISOString();
    const item = {
      id: state.seq++, ownerId: me.id, kind: source.kind, name,
      description: source.description || '',
      data: JSON.parse(JSON.stringify(source.data || {})),
      campaignIds: [], published: false, publishedAt: null,
      copiedFromId: source.id,
      creditOwnerId: source.ownerId,
      creditName: owner ? socialServer.shownName(owner) : '',
      createdAt: now, updatedAt: now
    };
    state.homebrew.push(item);
    return { item: homebrewView(state, me, item), already: false,
      limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) };
  }
  function homebrewList(state, me, campaignId) {
    ensureState(state);
    return state.homebrew.filter(item => {
      if (item.ownerId === me.id) return true;
      return (item.campaignIds || []).some(id => {
        if (campaignId && id !== campaignId) return false;
        const c = state.campaigns.find(x => x.id === id);
        return c && ctx.mapServer.canAccess(c, me);
      });
    }).map(item => homebrewView(state, me, item));
  }

  // ---------- Ordem Paranormal ----------
  const ORDEM_ATTRS = ['AGI', 'FOR', 'INT', 'PRE', 'VIG'];
  function sanitizeOrdem(state, me, body, existing) {
    const d = body.data && typeof body.data === 'object' ? body.data : body;
    const name = str(d.name, 80).trim();
    if (!name) return { error: 'Nome do agente obrigatório.', code: 400 };
    const attrs = {};
    for (const a of ORDEM_ATTRS) attrs[a] = Math.round(num((d.attributes || {})[a], 1, 0, 10));
    const pool = (v, def) => ({
      cur: Math.round(num(v && v.cur, def, -99, 9999)),
      max: Math.round(num(v && v.max, def, 0, 9999))
    });
    const list = (v, max, fn) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter(Boolean) : []);
    const campaignId = d.campaignId ? parseInt(d.campaignId, 10) : null;
    const camp = campaignId ? state.campaigns.find(c => c.id === campaignId) : null;
    const data = {
      name,
      className: ['Combatente', 'Especialista', 'Ocultista'].includes(d.className) ? d.className : 'Especialista',
      origin: str(d.origin, 80), trail: str(d.trail, 80),
      nex: Math.round(num(d.nex, 5, 0, 99)),
      attributes: attrs,
      hp: pool(d.hp, 20), pe: pool(d.pe, 10), san: pool(d.san, 20),
      defense: Math.round(num(d.defense, 10, 0, 60)),
      skills: list(d.skills, 60, s => s && str(s.name, 60).trim() ? {
        name: str(s.name, 60).trim(),
        attribute: ORDEM_ATTRS.includes(s.attribute) ? s.attribute : 'INT',
        degree: [0, 5, 10, 15].includes(Number(s.degree)) ? Number(s.degree) : 0
      } : null),
      rituals: list(d.rituals, 60, r => r && str(r.name, 80).trim() ? {
        name: str(r.name, 80).trim(), circle: Math.round(num(r.circle, 1, 1, 4)),
        element: str(r.element, 30), pe: Math.round(num(r.pe, 1, 0, 99)),
        description: str(r.description, 2000)
      } : null),
      powers: list(d.powers, 60, p => p && str(p.name, 80).trim() ? {
        name: str(p.name, 80).trim(), description: str(p.description, 2000)
      } : null),
      inventory: list(d.inventory, 100, i => i && str(i.name, 100).trim() ? {
        name: str(i.name, 100).trim(), qty: Math.round(num(i.qty, 1, 0, 100000))
      } : null),
      notes: str(d.notes, 8000),
      campaignId: camp && ctx.mapServer.canAccess(camp, me) ? camp.id : null
    };
    return { sheet: {
      id: existing ? existing.id : state.seq++,
      ownerId: me.id, data,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } };
  }
  function ordemRoll(state, me, body) {
    ensureState(state);
    const sheet = state.ordemSheets.find(s => s.id === body.sheetId && s.ownerId === me.id);
    if (!sheet) return { error: 'Ficha de Ordem não encontrada.', code: 404 };
    const attr = ORDEM_ATTRS.includes(body.attribute) ? body.attribute : 'INT';
    const value = Math.round(num(sheet.data.attributes[attr], 1, 0, 10));
    const bonus = Math.round(num(body.bonus, 0, -30, 60));
    const peCost = Math.max(0, Math.round(num(body.peCost, 0, 0, 99)));
    if (peCost > 0) {
      if (sheet.data.pe.cur < peCost) {
        return { error: 'PE insuficiente (' + sheet.data.pe.cur + '/' + sheet.data.pe.max + ').', code: 400 };
      }
      sheet.data.pe.cur -= peCost;
    }
    // Regra do sistema: atributo N rola N#d20 e mantém o maior;
    // atributo 0 rola 2#d20 e mantém o menor.
    const count = value === 0 ? 2 : value;
    const dice = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 20));
    const kept = value === 0 ? Math.min(...dice) : Math.max(...dice);
    const total = kept + bonus;
    const label = str(body.label, 80).trim() || 'Teste';
    const detail = label + ' (' + attr + ' ' + value + '): ' + count + '#d20 [' +
      dice.join(', ') + '] mantém ' + kept + (bonus ? (bonus > 0 ? '+' : '') + bonus : '') +
      ' = ' + total + (peCost ? ' · −' + peCost + ' PE' : '');
    sheet.updatedAt = new Date().toISOString();
    const campaignId = body.campaignId || sheet.data.campaignId;
    const camp = campaignId ? state.campaigns.find(c => c.id === campaignId) : null;
    if (camp && ctx.mapServer.canAccess(camp, me)) {
      const roll = { id: state.seq++, ownerId: me.id, campaignId: camp.id,
        characterName: sheet.data.name, label: '🌀 ' + label, detail,
        total, at: new Date().toISOString() };
      pushRoll(state, roll);
      broadcast('roll', { campaignId: camp.id });
    }
    return { dice, kept, total, detail, sheet };
  }

  // ---------- Roteador ----------
  // Retorna true se tratou a rota. Chamado depois do needAuth.
  async function handle(req, res, p, url, body, me) {
    const state = ensureState(ctx.state());
    const send = ctx.send;
    if (p === '/api/realtime/stream' && req.method === 'GET') {
      handleStream(req, res, me);
      return true;
    }
    if (p.startsWith('/api/call/')) {
      const campaignId = req.method === 'GET'
        ? parseInt(url.searchParams.get('campaignId') || '0', 10)
        : body.campaignId;
      const camp = state.campaigns.find(c => c.id === campaignId);
      if (!camp || !ctx.mapServer.canAccess(camp, me)) {
        send(res, 403, { error: 'Sem acesso a esta campanha.' });
        return true;
      }
      if (p === '/api/call/join' && req.method === 'POST') {
        send(res, 200, callJoin(camp, me)); return true;
      }
      if (p === '/api/call/signal' && req.method === 'POST') {
        const r = callSignal(camp, me, body);
        send(res, r.error ? (r.code || 400) : 200, r); return true;
      }
      if (p === '/api/call/leave' && req.method === 'POST') {
        send(res, 200, callLeave(camp, me, body.peerId)); return true;
      }
      if (p === '/api/call/peers' && req.method === 'GET') {
        const r = room(camp.id);
        const mine = [...r.values()].find(x => x.userId === me.id);
        if (mine) mine.at = Date.now();
        send(res, 200, { peers: peerList(camp.id, mine && mine.peerId),
          inCall: !!mine, iceServers: iceServers() });
        return true;
      }
      if (p === '/api/call/signals' && req.method === 'GET') {
        const r = room(camp.id);
        const mine = [...r.values()].find(x => x.userId === me.id);
        const signals = mine ? mine.queue.splice(0) : [];
        if (mine) mine.at = Date.now();
        send(res, 200, { signals }); return true;
      }
      send(res, 404, { error: 'Rota de chamada não encontrada.' });
      return true;
    }
    if (p === '/api/combat/attack' && req.method === 'POST') {
      const camp = state.campaigns.find(c => c.id === body.campaignId);
      if (!camp || !ctx.mapServer.canAccess(camp, me)) {
        send(res, 403, { error: 'Sem acesso a esta campanha.' }); return true;
      }
      const r = combatAttack(state, camp, me, body);
      if (!r.error) await ctx.saveSoon();
      send(res, r.error ? (r.code || 400) : 200, r);
      return true;
    }
    if (p === '/api/homebrew' && req.method === 'GET') {
      const cid = parseInt(url.searchParams.get('campaignId') || '0', 10) || null;
      send(res, 200, { items: homebrewList(state, me, cid),
        limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) });
      return true;
    }
    if (p === '/api/homebrew' && req.method === 'POST') {
      const existing = body.id
        ? state.homebrew.find(x => x.id === body.id && x.ownerId === me.id) : null;
      if (body.id && !existing) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono edita).' }); return true;
      }
      const r = sanitizeHomebrew(state, me, body, existing);
      if (r.error) { send(res, r.code || 400, { error: r.error }); return true; }
      const limitErr = homebrewLimitError(state, me, r.item.kind, existing);
      if (limitErr) { send(res, limitErr.code, limitErr); return true; }
      if (existing) Object.assign(existing, r.item);
      else state.homebrew.push(r.item);
      await ctx.saveSoon();
      broadcast('campaign', {});
      send(res, 200, { item: homebrewView(state, me, existing || r.item),
        limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) });
      return true;
    }
    if (p === '/api/homebrew/community' && req.method === 'GET') {
      const kind = HB_KINDS.includes(url.searchParams.get('kind'))
        ? url.searchParams.get('kind') : '';
      send(res, 200, communityList(state, me,
        url.searchParams.get('q') || '', kind));
      return true;
    }
    if (p === '/api/homebrew/publish' && req.method === 'POST') {
      const item = state.homebrew.find(x => x.id === body.id && x.ownerId === me.id);
      if (!item) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono publica/despublica).' });
        return true;
      }
      item.published = !!body.published;
      item.publishedAt = item.published
        ? (item.publishedAt || new Date().toISOString()) : null;
      item.updatedAt = new Date().toISOString();
      await ctx.saveSoon();
      broadcast('campaign', {});
      send(res, 200, { item: homebrewView(state, me, item),
        limit: HB_LIMIT_PER_KIND, counts: homebrewCounts(state, me) });
      return true;
    }
    if (p === '/api/homebrew/copy' && req.method === 'POST') {
      const r = copyFromCommunity(state, me, body.id);
      if (!r.error) { await ctx.saveSoon(); broadcast('campaign', {}); }
      send(res, r.error ? (r.code || 400) : 200, r);
      return true;
    }
    if (p === '/api/homebrew/delete' && req.method === 'POST') {
      const before = state.homebrew.length;
      state.homebrew = state.homebrew.filter(x => !(x.id === body.id && x.ownerId === me.id));
      if (state.homebrew.length === before) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono apaga).' }); return true;
      }
      await ctx.saveSoon();
      send(res, 200, { ok: true, limit: HB_LIMIT_PER_KIND,
        counts: homebrewCounts(state, me) }); return true;
    }
    if (p === '/api/ordem' && req.method === 'GET') {
      send(res, 200, { sheets: state.ordemSheets.filter(s => s.ownerId === me.id) });
      return true;
    }
    if (p === '/api/ordem' && req.method === 'POST') {
      const existing = body.id
        ? state.ordemSheets.find(x => x.id === body.id && x.ownerId === me.id) : null;
      if (body.id && !existing) {
        send(res, 404, { error: 'Ficha de Ordem não encontrada.' }); return true;
      }
      const r = sanitizeOrdem(state, me, body, existing);
      if (r.error) { send(res, r.code || 400, { error: r.error }); return true; }
      if (existing) Object.assign(existing, r.sheet);
      else state.ordemSheets.push(r.sheet);
      await ctx.saveSoon();
      send(res, 200, { sheet: existing || r.sheet }); return true;
    }
    if (p === '/api/ordem/delete' && req.method === 'POST') {
      const before = state.ordemSheets.length;
      state.ordemSheets = state.ordemSheets.filter(x => !(x.id === body.id && x.ownerId === me.id));
      if (state.ordemSheets.length === before) {
        send(res, 404, { error: 'Ficha de Ordem não encontrada.' }); return true;
      }
      await ctx.saveSoon();
      send(res, 200, { ok: true }); return true;
    }
    if (p === '/api/ordem/roll' && req.method === 'POST') {
      const r = ordemRoll(state, me, body);
      if (!r.error) await ctx.saveSoon();
      send(res, r.error ? (r.code || 400) : 200, r);
      return true;
    }
    return false;
  }

  return { handle, broadcast, ensureState, sanitizeDamageTypes };
}

module.exports = { createLeva3, sanitizeDamageTypes };
