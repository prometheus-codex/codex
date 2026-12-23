// CODEX — Homebrew de Tormenta 20 (servidor): oficina própria de
// Tormenta 20 (state.tormentaHomebrew), separada do homebrew de D&D
// (state.homebrew, leva3-server.js), com comunidade de criações
// publicadas. Categorias: raça, classe, origem, poder, magia, item
// e monstro. Limite de 10 por categoria por conta (criar, mover de
// categoria e copiar da comunidade contam; editar mantendo a
// categoria é sempre permitido). Publicar na comunidade é escolha
// do criador (opt-in, nunca automático); só publicado aparece na
// comunidade e pode ser copiado, sempre com crédito ao criador
// original. Compartilhar com campanha é opcional e só vale pra
// campanha da qual o criador participa (mesma permissão do
// mapa/chat). Só o dono edita/apaga/publica/despublica.
//
// Conteúdo: só o que o próprio usuário escreve. Nenhum texto de
// livro é embutido aqui. Tormenta e Tormenta20 são marcas da Jambô
// Editora; isto é ferramenta de fã, sem vínculo oficial.
'use strict';

const socialServer = require('./social-server');

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));

// Categorias do homebrew de Tormenta 20. As chaves são estáveis
// (vão pro banco e pra API); os rótulos em PT são só exibição.
const KINDS = ['race', 'class', 'origin', 'power', 'spell', 'item', 'monster'];
const KIND_LABEL = {
  race: ['raça', 'raças'], class: ['classe', 'classes'],
  origin: ['origem', 'origens'], power: ['poder', 'poderes'],
  spell: ['magia', 'magias'], item: ['item', 'itens'],
  monster: ['monstro', 'monstros']
};
// Limite de criação por conta, por categoria (igual ao D&D).
// Quem já passou do limite não perde nada: continua vendo, editando
// e usando; só não cria outro daquela categoria até apagar e voltar
// pra baixo do limite.
const LIMIT_PER_KIND = 10;

// Campos de `data` por categoria (lista branca): [chave, tipo, ...].
// tipo 's' = texto curto (máx. de caracteres), 't' = texto longo,
// 'n' = número (padrão, mín., máx.). Fora da lista, não entra —
// assim a ficha da comunidade nunca carrega lixo nem campo inventado
// pelo cliente. Os nomes acompanham o vocabulário do Tormenta 20
// (PV/PM, círculo, ND, T$), sem copiar texto de regra nenhum.
const FIELDS = {
  race: [
    ['size', 's', 30], ['speed', 's', 30],
    ['attributes', 's', 120],       // ex.: "+2 Força, +1 Constituição, −1 Carisma"
    ['languages', 's', 120],
    ['traits', 't', 3000]           // habilidades de raça, uma por linha
  ],
  class: [
    ['hp', 'n', 16, 1, 999],        // PV iniciais
    ['hpLevel', 'n', 4, 0, 99],     // PV por nível
    ['pm', 'n', 3, 0, 99],          // PM por nível
    ['keyAttr', 's', 30],           // atributo-chave de magia (vazio = não conjura)
    ['skills', 's', 400],           // perícias fixas + escolhas, em texto
    ['proficiencies', 's', 300],
    ['abilities', 't', 4000]        // habilidades por nível, em texto
  ],
  origin: [
    ['benefits', 't', 2000],        // benefícios à escolha, em texto
    ['items', 's', 400],            // itens iniciais
    ['restriction', 's', 200]       // restrição/condição da origem, se houver
  ],
  power: [
    ['type', 's', 40],              // combate, destino, tormenta, arcanismo, geral, concedido
    ['prerequisite', 's', 200],
    ['pmCost', 'n', 0, 0, 99],
    ['action', 's', 60]             // ação/reação/livre, quando importa
  ],
  spell: [
    ['circle', 'n', 1, 1, 5],
    ['type', 's', 30],              // arcana, divina ou arcana/divina
    ['school', 's', 40],
    ['pm', 'n', 1, 0, 99],
    ['execution', 's', 60],
    ['range', 's', 60],
    ['target', 's', 200],           // alvo/área/efeito
    ['duration', 's', 60],
    ['resistance', 's', 120],
    ['enhancements', 't', 3000]     // aprimoramentos (+PM), em texto
  ],
  item: [
    ['type', 's', 40],              // arma, armadura, escudo, item geral...
    ['price', 's', 40],             // ex.: "50 T$"
    ['weight', 's', 30],            // espaços/peso, em texto
    ['damage', 's', 60],
    ['crit', 's', 30],
    ['defenseBonus', 'n', 0, -10, 30],
    ['notes', 't', 2000]
  ],
  monster: [
    ['nd', 's', 20],                // nível de desafio (texto: aceita 1/2, S etc.)
    ['type', 's', 60],              // tipo e tamanho, ex.: "humanoide médio"
    ['initiative', 's', 30],
    ['perception', 's', 60],
    ['defense', 'n', 10, 0, 99],
    ['hp', 'n', 10, 0, 99999],
    ['pm', 'n', 0, 0, 9999],
    ['attributes', 's', 120],       // ex.: "For +3, Des +1, Con +2, Int −1, Sab +0, Car +1"
    ['resistances', 's', 300],      // resistências/imunidades/vulnerabilidades
    ['attacks', 't', 3000],
    ['abilities', 't', 3000],
    ['treasure', 's', 200]
  ]
};

function createTormentaHomebrew(ctx) {
  // ctx: { state: () => state, send, saveSoon, mapServer, broadcast? }
  // broadcast é opcional (invalidação SSE, mesmo padrão do leva3:
  // só avisa "mudou", nunca manda conteúdo).
  function ensureState(state) {
    if (!Array.isArray(state.tormentaHomebrew)) state.tormentaHomebrew = [];
    return state;
  }
  function ping() {
    if (ctx.broadcast) { try { ctx.broadcast('campaign', {}); } catch (e) { /* sem SSE, sem problema */ } }
  }

  function counts(state, me) {
    ensureState(state);
    const out = {};
    for (const k of KINDS) out[k] = 0;
    for (const item of state.tormentaHomebrew) {
      if (item.ownerId === me.id && out[item.kind] != null) out[item.kind]++;
    }
    return out;
  }
  function limitError(state, me, kind, existing) {
    // Editar mantendo a categoria é sempre permitido, mesmo acima do
    // limite. Criar novo — ou mover um existente pra outra categoria
    // — só entra se a categoria de destino estiver abaixo do limite.
    if (existing && existing.kind === kind) return null;
    const count = counts(state, me)[kind] || 0;
    if (count < LIMIT_PER_KIND) return null;
    const [singular, plural] = KIND_LABEL[kind];
    const masc = kind === 'power' || kind === 'item' || kind === 'monster';
    return { code: 409, kind, count, limit: LIMIT_PER_KIND,
      counts: counts(state, me),
      error: 'Limite de ' + LIMIT_PER_KIND + ' ' + plural +
        ' homebrew de Tormenta 20 por conta atingido (você já tem ' + count +
        '). Apague ' + (masc ? 'um ' : 'uma ') + singular +
        ' pra criar ' + (masc ? 'outro.' : 'outra.') };
  }

  function sanitizeData(kind, raw) {
    const data = {};
    const src = raw && typeof raw === 'object' ? raw : {};
    for (const field of FIELDS[kind] || []) {
      const [key, type] = field;
      if (type === 'n') data[key] = int(src[key], field[2], field[3], field[4]);
      else data[key] = str(src[key], field[2]).trim();
    }
    if (kind === 'power') {
      const key = String(data.type || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      data.type = ['combate', 'destino', 'tormenta', 'arcanismo', 'geral',
        'concedido'].includes(key) ? key
        : (['magia', 'arcano', 'arcana', 'conjuracao'].includes(key) ||
           key.includes('arcan') || key.includes('magia')) ? 'arcanismo'
        : key.includes('tormenta') ? 'tormenta'
        : key.includes('destino') ? 'destino'
        : key.includes('combate') ? 'combate'
        : key.includes('conced') ? 'concedido' : 'geral';
    }
    return data;
  }

  function sanitize(state, me, body, existing) {
    const kind = KINDS.includes(body.kind) ? body.kind
      : (existing ? existing.kind : null);
    if (!kind) {
      return { error: 'Tipo de homebrew inválido (raça/classe/origem/poder/magia/item/monstro).', code: 400 };
    }
    const name = str(body.name, 80).trim();
    if (!name) return { error: 'Nome obrigatório.', code: 400 };
    // Compartilhar só com campanha da qual sou membro/dono (ou ADM):
    // campanha sem acesso é descartada em silêncio, sem vazar nada.
    const campaignIds = (Array.isArray(body.campaignIds) ? body.campaignIds : [])
      .map(x => parseInt(x, 10)).filter(id => Number.isFinite(id))
      .filter((id, i, a) => a.indexOf(id) === i)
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
      description: str(body.description, 6000).trim(),
      data: sanitizeData(kind, body.data),
      campaignIds,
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

  function view(state, me, item) {
    const owner = state.users.find(u => u.id === item.ownerId);
    const credit = item.creditOwnerId
      ? state.users.find(u => u.id === item.creditOwnerId) : null;
    return Object.assign({}, item, {
      data: sanitizeData(item.kind, item.data),
      ownerName: owner ? socialServer.shownName(owner) : '',
      ownerNickStyle: owner ? socialServer.nickStyleOf(owner) : '',
      published: !!item.published,
      // Crédito ao criador original: nome atual dele (nick incluso)
      // se a conta existe; senão o nome guardado na hora da cópia.
      creditName: credit ? socialServer.shownName(credit) : (item.creditName || ''),
      creditNickStyle: credit ? socialServer.nickStyleOf(credit) : '',
      mine: item.ownerId === me.id
    });
  }

  const norm = s => String(s || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  function matches(state, item, q) {
    if (!q) return true;
    const owner = state.users.find(u => u.id === item.ownerId);
    const hay = norm(item.name + ' ' + (item.description || '') + ' ' +
      Object.values(item.data || {}).join(' ') + ' ' +
      (owner ? socialServer.shownName(owner) + ' ' + owner.username : ''));
    return q.split(/\s+/).every(word => hay.includes(word));
  }

  // Oficina: os meus + os compartilhados com campanhas que eu acesso
  // (opcionalmente filtrando por uma campanha). Busca opcional no
  // servidor (q/kind), igual à comunidade.
  function list(state, me, query, kind, campaignId) {
    ensureState(state);
    const q = norm(query).trim();
    return state.tormentaHomebrew.filter(item => {
      if (kind && item.kind !== kind) return false;
      if (item.ownerId !== me.id) {
        const shared = (item.campaignIds || []).some(id => {
          if (campaignId && id !== campaignId) return false;
          const c = state.campaigns.find(x => x.id === id);
          return c && ctx.mapServer.canAccess(c, me);
        });
        if (!shared) return false;
      } else if (campaignId && !(item.campaignIds || []).includes(campaignId)) {
        // Filtrando por campanha, os meus só entram se compartilhados
        // com ela — a lista vira "o que esta mesa pode usar".
        return false;
      }
      return matches(state, item, q);
    }).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .slice(0, 500)
      .map(item => view(state, me, item));
  }

  // Comunidade: só entra o que o criador escolheu publicar.
  // Despublicar tira de lá na hora. Não publicado não aparece nem
  // na busca, e campaignIds não vaza pra comunidade.
  function communityList(state, me, query, kind) {
    ensureState(state);
    const q = norm(query).trim();
    const items = state.tormentaHomebrew
      .filter(item => item.published && (!kind || item.kind === kind))
      .filter(item => matches(state, item, q))
      .sort((a, b) => String(b.publishedAt || b.updatedAt || '')
        .localeCompare(String(a.publishedAt || a.updatedAt || '')))
      .slice(0, 200)
      .map(item => {
        const v = view(state, me, item);
        delete v.campaignIds; // comunidade não vaza com quem compartilhou
        return v;
      });
    return { items, total: items.length,
      limit: LIMIT_PER_KIND, counts: counts(state, me) };
  }

  function copyFromCommunity(state, me, sourceId) {
    ensureState(state);
    const source = state.tormentaHomebrew.find(x => x.id === Number(sourceId));
    // Só publicado pode ser copiado; não publicado nem existe aqui
    // (404 igual a inexistente, sem vazar que ele existe).
    if (!source || !source.published) {
      return { error: 'Homebrew não encontrado na comunidade.', code: 404 };
    }
    if (source.ownerId === me.id) {
      return { error: 'Esse homebrew já é seu — ele já está na sua Oficina de Tormenta 20.', code: 400 };
    }
    const already = state.tormentaHomebrew.find(x =>
      x.ownerId === me.id && x.copiedFromId === source.id);
    if (already) {
      return { item: view(state, me, already), already: true,
        limit: LIMIT_PER_KIND, counts: counts(state, me) };
    }
    const limitErr = limitError(state, me, source.kind, null);
    if (limitErr) return limitErr;
    const owner = state.users.find(u => u.id === source.ownerId);
    let name = source.name;
    const clash = state.tormentaHomebrew.some(x => x.ownerId === me.id &&
      x.kind === source.kind && x.name.toLowerCase() === name.toLowerCase());
    if (clash) name = (name + ' (cópia)').slice(0, 80);
    const now = new Date().toISOString();
    const item = {
      id: state.seq++, ownerId: me.id, kind: source.kind, name,
      description: source.description || '',
      data: sanitizeData(source.kind, source.data),
      // Cópia nasce privada: não herda publicação nem campanhas do
      // original; publicar/compartilhar de novo é escolha de quem pegou.
      campaignIds: [], published: false, publishedAt: null,
      copiedFromId: source.id,
      // Crédito sempre ao criador original: se a fonte já era cópia,
      // o crédito atravessa pra quem criou de verdade.
      creditOwnerId: source.creditOwnerId || source.ownerId,
      creditName: source.creditOwnerId
        ? (source.creditName || '')
        : (owner ? socialServer.shownName(owner) : ''),
      createdAt: now, updatedAt: now
    };
    state.tormentaHomebrew.push(item);
    return { item: view(state, me, item), already: false,
      limit: LIMIT_PER_KIND, counts: counts(state, me) };
  }

  // ---------- Roteador ----------
  // Retorna true se tratou a rota. Chamado depois do needAuth e
  // ANTES de tormenta.handle (que responde 404 pra qualquer
  // /api/tormenta* desconhecida).
  async function handle(req, res, p, url, body, me) {
    if (!p.startsWith('/api/tormenta-homebrew')) return false;
    const state = ensureState(ctx.state());
    const send = ctx.send;
    body = body && typeof body === 'object' ? body : {};
    const kindParam = KINDS.includes(url.searchParams.get('kind'))
      ? url.searchParams.get('kind') : '';

    if (p === '/api/tormenta-homebrew' && req.method === 'GET') {
      const cid = parseInt(url.searchParams.get('campaignId') || '0', 10) || null;
      send(res, 200, {
        items: list(state, me, url.searchParams.get('q') || '', kindParam, cid),
        limit: LIMIT_PER_KIND, counts: counts(state, me), kinds: KINDS
      });
      return true;
    }
    if (p === '/api/tormenta-homebrew' && req.method === 'POST') {
      const existing = body.id
        ? state.tormentaHomebrew.find(x => x.id === Number(body.id) && x.ownerId === me.id)
        : null;
      if (body.id && !existing) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono edita).' });
        return true;
      }
      const r = sanitize(state, me, body, existing);
      if (r.error) { send(res, r.code || 400, { error: r.error }); return true; }
      const limitErr = limitError(state, me, r.item.kind, existing);
      if (limitErr) { send(res, limitErr.code, limitErr); return true; }
      if (existing) Object.assign(existing, r.item);
      else state.tormentaHomebrew.push(r.item);
      await ctx.saveSoon();
      ping();
      send(res, 200, { item: view(state, me, existing || r.item),
        limit: LIMIT_PER_KIND, counts: counts(state, me) });
      return true;
    }
    if (p === '/api/tormenta-homebrew/community' && req.method === 'GET') {
      send(res, 200, communityList(state, me,
        url.searchParams.get('q') || '', kindParam));
      return true;
    }
    if (p === '/api/tormenta-homebrew/publish' && req.method === 'POST') {
      const item = state.tormentaHomebrew.find(
        x => x.id === Number(body.id) && x.ownerId === me.id);
      if (!item) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono publica/despublica).' });
        return true;
      }
      item.published = !!body.published;
      item.publishedAt = item.published
        ? (item.publishedAt || new Date().toISOString()) : null;
      item.updatedAt = new Date().toISOString();
      await ctx.saveSoon();
      ping();
      send(res, 200, { item: view(state, me, item),
        limit: LIMIT_PER_KIND, counts: counts(state, me) });
      return true;
    }
    if (p === '/api/tormenta-homebrew/copy' && req.method === 'POST') {
      const r = copyFromCommunity(state, me, body.id);
      if (!r.error) { await ctx.saveSoon(); ping(); }
      send(res, r.error ? (r.code || 400) : 200, r);
      return true;
    }
    if (p === '/api/tormenta-homebrew/delete' && req.method === 'POST') {
      const before = state.tormentaHomebrew.length;
      state.tormentaHomebrew = state.tormentaHomebrew.filter(
        x => !(x.id === Number(body.id) && x.ownerId === me.id));
      if (state.tormentaHomebrew.length === before) {
        send(res, 404, { error: 'Homebrew não encontrado (só o dono apaga).' });
        return true;
      }
      await ctx.saveSoon();
      ping();
      send(res, 200, { ok: true, limit: LIMIT_PER_KIND, counts: counts(state, me) });
      return true;
    }
    send(res, 404, { error: 'Rota de homebrew de Tormenta 20 não encontrada.' });
    return true;
  }

  return { handle, ensureState, KINDS, LIMIT_PER_KIND };
}

module.exports = { createTormentaHomebrew };
