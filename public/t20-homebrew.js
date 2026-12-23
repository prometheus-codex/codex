// CODEX — Homebrew de Tormenta 20 (cliente): 🧪 Oficina de Tormenta 20
// (raça, classe, origem, poder, magia, item e monstro) + 🌐
// Comunidade (publicar é escolha do criador; busca, pegar cópia com
// crédito ao criador original). Limite de 10 por categoria por conta,
// confirmado pelo servidor. Compartilhar com campanha é opcional.
//
// Módulo plugável, sem tocar em app.js/tormenta.js/index:
//   T20Homebrew.render(container, helpers)
// helpers (todos opcionais):
//   api(path, body)      -> Promise (padrão: api global do app.js)
//   campaigns            -> array ou função que devolve array
//                           (padrão: campaigns global)
//   me                   -> usuário logado ou função (padrão: me global)
//   onUse(item)          -> se vier, mostra botão "Usar" nos cartões
//                           (ex.: colocar na ficha de Tormenta 20)
//   onChange()           -> chamado após criar/editar/apagar/copiar
// Servidor (contrato): /api/tormenta-homebrew
//   (+ /community, /publish, /copy, /delete).
// Nenhum texto de livro: só o que o próprio usuário escreve.
// Tormenta e Tormenta20 são marcas da Jambô Editora; ferramenta de fã.
(function () {
  'use strict';

  // ---------- helpers defensivos (globais do app.js) ----------
  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function nick(name, style) {
    return window.nickHtml ? nickHtml(name || 'outro jogador', style) : E(name || 'outro jogador');
  }

  var host = null;      // container atual
  var H = {};           // helpers da última chamada de render()
  function apiCall(path, body) {
    if (typeof H.api === 'function') return H.api(path, body);
    if (typeof api === 'function') return api(path, body);
    return fetch(path, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error(d.error || 'Erro ' + r.status);
          return d;
        });
      });
  }
  function myCamps() {
    var list = null;
    try { list = typeof H.campaigns === 'function' ? H.campaigns() : H.campaigns; } catch (e) { list = null; }
    if (!Array.isArray(list)) {
      try { list = (typeof campaigns !== 'undefined' && campaigns) || []; } catch (e) { list = []; }
    }
    return (Array.isArray(list) ? list : []).filter(function (c) {
      return c && c.id != null && c.status !== 'pending' && c.status !== 'requested' && c.status !== 'denied';
    });
  }
  function campName(id) {
    var c = myCamps().find(function (x) { return String(x.id) === String(id); });
    return c ? c.name : ('campanha ' + id);
  }
  function loggedIn() {
    var m = null;
    try { m = typeof H.me === 'function' ? H.me() : H.me; } catch (e) { m = null; }
    if (m === undefined || m === null) {
      try { m = (typeof me !== 'undefined' && me) || null; } catch (e) { m = null; }
    }
    return !!m;
  }
  function changed() { if (typeof H.onChange === 'function') { try { H.onChange(); } catch (e) { /* ignore */ } } }

  // ---------- constantes ----------
  var KINDS = {
    race: '🧝 Raça', 'class': '🧬 Classe', origin: '🧭 Origem',
    power: '⭐ Poder', spell: '✨ Magia', item: '🎒 Item', monster: '👹 Monstro'
  };
  var KIND_PLURAL = {
    race: '🧝 Raças', 'class': '🧬 Classes', origin: '🧭 Origens',
    power: '⭐ Poderes', spell: '✨ Magias', item: '🎒 Itens', monster: '👹 Monstros'
  };
  var KIND_SINGULAR = {
    race: 'raça', 'class': 'classe', origin: 'origem', power: 'poder',
    spell: 'magia', item: 'item', monster: 'monstro'
  };
  // Campos do formulário por categoria: [chave, rótulo, tipo, dica]
  // tipo: text | number | area (textarea) | select:opção|opção
  var FIELDS = {
    race: [
      ['size', 'Tamanho', 'select:Minúsculo|Pequeno|Médio|Grande|Enorme|Colossal', ''],
      ['speed', 'Deslocamento', 'text', '9m'],
      ['attributes', 'Atributos', 'text', '+2 Força, +1 Constituição, −1 Carisma'],
      ['languages', 'Idiomas', 'text', 'Comum e mais um à escolha'],
      ['traits', 'Habilidades de raça', 'area', 'Uma por linha. Ex.: Visão no escuro; Garras (1d6)...']
    ],
    'class': [
      ['hp', 'PV iniciais', 'number', ''],
      ['hpLevel', 'PV por nível', 'number', ''],
      ['pm', 'PM por nível', 'number', ''],
      ['keyAttr', 'Atributo-chave de magia', 'select:|Inteligência|Sabedoria|Carisma', ''],
      ['skills', 'Perícias', 'text', 'Fixas + quantas escolhe da lista da classe'],
      ['proficiencies', 'Proficiências', 'text', 'Armas simples, armaduras leves...'],
      ['abilities', 'Habilidades por nível', 'area', '1º: ...\n2º: ...']
    ],
    origin: [
      ['benefits', 'Benefícios (escolha dois)', 'area', 'Perícias e/ou poderes gerais da origem, um por linha'],
      ['items', 'Itens iniciais', 'text', 'Ex.: uma arma simples, kit de aventureiro'],
      ['restriction', 'Restrição (se houver)', 'text', '']
    ],
    power: [
      ['type', 'Categoria do poder', 'powercat', ''],
      ['prerequisite', 'Pré-requisito', 'text', 'Força +2, nível 5...'],
      ['pmCost', 'Custo em PM', 'number', ''],
      ['action', 'Ação', 'text', 'livre, movimento, padrão, reação...']
    ],
    spell: [
      ['circle', 'Círculo (1–5)', 'number', ''],
      ['type', 'Tipo', 'select:arcana|divina|arcana/divina', ''],
      ['school', 'Escola', 'text', 'Evocação, Ilusão...'],
      ['pm', 'Custo em PM', 'number', ''],
      ['execution', 'Execução', 'text', 'padrão, completa, reação...'],
      ['range', 'Alcance', 'text', 'pessoal, toque, curto, médio, longo'],
      ['target', 'Alvo / área / efeito', 'text', ''],
      ['duration', 'Duração', 'text', 'instantânea, cena, sustentada...'],
      ['resistance', 'Resistência', 'text', 'Reflexos reduz à metade'],
      ['enhancements', 'Aprimoramentos', 'area', '+1 PM: ...\n+2 PM: ...']
    ],
    item: [
      ['type', 'Tipo', 'text', 'arma, armadura, escudo, item geral...'],
      ['price', 'Preço', 'text', '50 T$'],
      ['weight', 'Espaços / peso', 'text', '1 espaço'],
      ['damage', 'Dano', 'text', '1d8 cortante'],
      ['crit', 'Crítico', 'text', '19/x2'],
      ['defenseBonus', 'Bônus de Defesa', 'number', ''],
      ['notes', 'Notas / efeito', 'area', 'Melhorias, material especial, efeito mágico...']
    ],
    monster: [
      ['nd', 'Nível de desafio (ND)', 'text', '1, 1/2, S...'],
      ['type', 'Tipo e tamanho', 'text', 'humanoide médio'],
      ['initiative', 'Iniciativa', 'text', '+5'],
      ['perception', 'Percepção', 'text', '+7, visão no escuro'],
      ['defense', 'Defesa', 'number', ''],
      ['hp', 'PV', 'number', ''],
      ['pm', 'PM', 'number', ''],
      ['attributes', 'Atributos', 'text', 'For +3, Des +1, Con +2, Int −1, Sab +0, Car +1'],
      ['resistances', 'Resistências / imunidades', 'text', 'RD 5, imune a veneno...'],
      ['attacks', 'Ataques', 'area', 'Garra +8 (1d8+4, 20/x2)'],
      ['abilities', 'Habilidades', 'area', 'Uma por linha'],
      ['treasure', 'Tesouro', 'text', 'padrão, metade, nenhum...']
    ]
  };

  // ---------- estado ----------
  var S = {
    view: 'oficina',           // oficina | comunidade
    msg: '', msgKind: 'ok',
    items: [], loaded: false, err: '', kind: '', search: '', mineOnly: false,
    limit: 10, counts: null,
    draft: null,               // formulário aberto
    comItems: [], comLoaded: false, comErr: '', comKind: '', comSearch: ''
  };
  var comTimer = null;

  function setMsg(text, kind) { S.msg = text || ''; S.msgKind = kind || 'ok'; }
  function fail(e) { setMsg(e && e.message ? e.message : String(e), 'err'); render(); }

  // ---------- CSS próprio mínimo (classes do site + prefixo) ----------
  var CSS = [
    '.t20hb-badge{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border:2px solid var(--ink);border-radius:999px;padding:0 8px;margin:0 4px 4px 0;background:var(--yellow-soft);color:var(--ink)}',
    '.t20hb-badge.mine{background:var(--green);color:#fff}',
    'html[data-theme="neon"] .t20hb-badge.mine{color:#03140a}',
    '.t20hb-badge.full{background:var(--red);color:#fff}',
    'html[data-theme="neon"] .t20hb-badge.full{color:#14001f}',
    '.t20hb-badge.community{background:var(--blue);color:#fff}',
    'html[data-theme="neon"] .t20hb-badge.community{color:#031018}',
    '.t20hb-msg{border:3px solid var(--ink);border-radius:6px;padding:9px 12px;margin:10px 0;font-weight:700;background:var(--yellow-soft);color:var(--ink)}',
    '.t20hb-msg.err{background:var(--red);color:#fff}',
    'html[data-theme="neon"] .t20hb-msg.err{color:#14001f}',
    '.t20hb-desc{white-space:pre-wrap;overflow-wrap:break-word;margin:6px 0}',
    '.t20hb-counters{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin:8px 0 0}',
    '.t20hb-counters .t20hb-badge{margin-bottom:0;font-size:12px;padding:2px 10px}',
    '.t20hb-cols{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}',
    '.t20hb-check{display:flex;gap:8px;align-items:center;font-weight:700;padding:6px 0;text-transform:none;letter-spacing:0}',
    '.t20hb-check input{width:auto;flex:none}',
    '.t20hb-grow{flex:1;min-width:0}',
    '@media (max-width:640px){.t20hb-cols{grid-template-columns:1fr 1fr}}'
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('t20hb-css')) return;
    var st = document.createElement('style');
    st.id = 't20hb-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---------- contadores / limite ----------
  function counts() {
    var out = {};
    Object.keys(KINDS).forEach(function (k) { out[k] = 0; });
    if (S.counts) {
      Object.keys(KINDS).forEach(function (k) { out[k] = num(S.counts[k], 0); });
      return out;
    }
    S.items.forEach(function (it) { if (it.mine && out[it.kind] != null) out[it.kind]++; });
    return out;
  }
  function count(kind) { return counts()[kind] || 0; }
  function full(kind) { return count(kind) >= S.limit; }
  function limitMsg(kind) {
    var masc = kind === 'power' || kind === 'item' || kind === 'monster';
    return 'Limite de ' + S.limit + ' ' +
      KIND_PLURAL[kind].replace(/^\S+\s/, '').toLowerCase() +
      ' homebrew de Tormenta 20 por conta atingido (você já tem ' + count(kind) +
      '). Apague ' + (masc ? 'um ' : 'uma ') + KIND_SINGULAR[kind] +
      ' pra criar ' + (masc ? 'outro.' : 'outra.');
  }
  // Novo (ou mover de categoria) só entra abaixo do limite; editar
  // mantendo a categoria é sempre permitido, mesmo acima dele.
  function blocked(draft) {
    if (!draft) return false;
    if (draft.id) {
      var existing = S.items.find(function (x) { return String(x.id) === String(draft.id); });
      if (existing && existing.kind === draft.kind) return false;
    }
    return full(draft.kind);
  }
  function countersHtml() {
    if (!S.loaded) return '<p class="muted" style="margin:8px 0 0">Carregando seus contadores...</p>';
    if (S.err) return '';
    var c = counts();
    return '<div class="t20hb-counters" aria-label="Seus homebrews de Tormenta 20 por categoria">' +
      '<span class="muted"><b>Seus homebrews</b> (limite de ' + S.limit + ' por categoria):</span>' +
      Object.keys(KINDS).map(function (k) {
        var f = c[k] >= S.limit;
        return '<span class="t20hb-badge' + (f ? ' full' : '') + '">' + KIND_PLURAL[k] +
          ' ' + c[k] + '/' + S.limit + (f ? ' · cheio' : '') + '</span>';
      }).join('') + '</div>';
  }

  // ---------- carregamento ----------
  function applyMeta(r) {
    if (num(r.limit, 0) > 0) S.limit = num(r.limit, S.limit);
    if (r.counts && typeof r.counts === 'object') S.counts = r.counts;
  }
  function load() {
    return apiCall('/api/tormenta-homebrew').then(function (r) {
      S.items = Array.isArray(r.items) ? r.items : [];
      applyMeta(r);
      S.loaded = true; S.err = '';
    }).catch(function (e) {
      S.err = e && e.message ? e.message : String(e);
      S.loaded = true;
    });
  }
  function loadCommunity() {
    var qs = '?q=' + encodeURIComponent(S.comSearch || '') +
      (S.comKind ? '&kind=' + encodeURIComponent(S.comKind) : '');
    return apiCall('/api/tormenta-homebrew/community' + qs).then(function (r) {
      S.comItems = Array.isArray(r.items) ? r.items : [];
      applyMeta(r);
      S.comLoaded = true; S.comErr = '';
    }).catch(function (e) {
      S.comErr = e && e.message ? e.message : String(e);
      S.comLoaded = true;
    });
  }

  // ---------- resumo do cartão ----------
  function summary(it) {
    var d = it.data || {}, parts = [];
    if (it.kind === 'race') {
      if (d.size) parts.push('tamanho ' + d.size);
      if (d.speed) parts.push('deslocamento ' + d.speed);
      if (d.attributes) parts.push(d.attributes);
    } else if (it.kind === 'class') {
      parts.push('PV ' + num(d.hp, 0) + ' (+' + num(d.hpLevel, 0) + '/nível)');
      parts.push('PM ' + num(d.pm, 0) + '/nível');
      if (d.keyAttr) parts.push('magia: ' + d.keyAttr);
    } else if (it.kind === 'origin') {
      if (d.items) parts.push('itens: ' + d.items);
      if (d.restriction) parts.push('restrição: ' + d.restriction);
    } else if (it.kind === 'power') {
      var pinfo = window.CODEX_CHOICES
        ? CODEX_CHOICES.powerCategoryInfo(d.type || 'geral') : null;
      parts.push(pinfo ? pinfo.icon + ' ' + pinfo.label : 'poder ' + (d.type || 'geral'));
      if (num(d.pmCost, 0)) parts.push(d.pmCost + ' PM');
      if (d.prerequisite) parts.push('pré-requisito: ' + d.prerequisite);
      if (d.action) parts.push(d.action);
    } else if (it.kind === 'spell') {
      parts.push(num(d.circle, 1) + 'º círculo');
      if (d.type) parts.push(d.type);
      if (d.school) parts.push(d.school);
      parts.push(num(d.pm, 0) + ' PM');
      if (d.execution) parts.push(d.execution);
      if (d.range) parts.push('alcance ' + d.range);
      if (d.duration) parts.push('duração ' + d.duration);
      if (d.resistance) parts.push(d.resistance);
    } else if (it.kind === 'item') {
      if (d.type) parts.push(d.type);
      if (d.damage) parts.push('dano ' + d.damage);
      if (d.crit) parts.push('crítico ' + d.crit);
      if (num(d.defenseBonus, 0)) parts.push('Defesa +' + d.defenseBonus);
      if (d.price) parts.push(d.price);
      if (d.weight) parts.push(d.weight);
    } else if (it.kind === 'monster') {
      if (d.nd) parts.push('ND ' + d.nd);
      if (d.type) parts.push(d.type);
      parts.push('Defesa ' + num(d.defense, 0));
      parts.push('PV ' + num(d.hp, 0));
      if (num(d.pm, 0)) parts.push('PM ' + d.pm);
      if (d.initiative) parts.push('Iniciativa ' + d.initiative);
      if (d.perception) parts.push('Percepção ' + d.perception);
    }
    return parts.join(' · ');
  }
  // Textos longos por categoria (rótulo + campo), na ordem de leitura.
  var LONG_FIELDS = {
    race: [['Habilidades de raça', 'traits'], ['Idiomas', 'languages']],
    'class': [['Perícias', 'skills'], ['Proficiências', 'proficiencies'], ['Habilidades por nível', 'abilities']],
    origin: [['Benefícios', 'benefits']],
    power: [],
    spell: [['Alvo / área / efeito', 'target'], ['Aprimoramentos', 'enhancements']],
    item: [['Notas / efeito', 'notes']],
    monster: [['Atributos', 'attributes'], ['Resistências / imunidades', 'resistances'],
      ['Ataques', 'attacks'], ['Habilidades', 'abilities'], ['Tesouro', 'treasure']]
  };
  function longHtml(it) {
    var d = it.data || {};
    return (LONG_FIELDS[it.kind] || []).filter(function (f) { return d[f[1]]; })
      .map(function (f) {
        return '<p class="t20hb-desc"><b>' + E(f[0]) + ':</b> ' + E(d[f[1]]) + '</p>';
      }).join('');
  }

  function kindTabs(current, action) {
    return [['', 'Tudo']].concat(Object.keys(KINDS).map(function (k) { return [k, KIND_PLURAL[k]]; }))
      .map(function (t) {
        return '<button type="button" class="small' + (current === t[0] ? '' : ' ghost') +
          '" data-t20hb="' + action + '" data-kind="' + t[0] + '">' + t[1] + '</button>';
      }).join(' ');
  }

  function cardHtml(it, inCommunity) {
    var shared = (it.campaignIds || []).map(campName);
    var already = inCommunity && S.items.some(function (x) {
      return x.mine && String(x.copiedFromId) === String(it.id);
    });
    var isFull = inCommunity && !it.mine && !already && full(it.kind);
    var buttons = '';
    if (typeof H.onUse === 'function') {
      buttons += '<button type="button" class="small" data-t20hb="use" data-id="' + E(it.id) +
        '" data-from="' + (inCommunity ? 'community' : 'oficina') + '">＋ Usar</button>';
    }
    if (it.mine) {
      buttons += '<button type="button" class="small ghost" data-t20hb="edit" data-id="' + E(it.id) + '">Editar</button>' +
        (it.published
          ? '<button type="button" class="small ghost" data-t20hb="publish" data-id="' + E(it.id) +
            '" data-published="0" title="Tirar da comunidade (continua seu, na sua Oficina)">🌐 Despublicar</button>'
          : '<button type="button" class="small ghost" data-t20hb="publish" data-id="' + E(it.id) +
            '" data-published="1" title="Jogar na comunidade pra todo mundo encontrar, pegar e usar com seu crédito">🌐 Publicar</button>') +
        '<button type="button" class="small ghost" data-t20hb="del" data-id="' + E(it.id) + '">Apagar</button>';
    } else if (inCommunity) {
      buttons += '<button type="button" class="small" data-t20hb="copy" data-id="' + E(it.id) + '"' +
        (isFull ? ' disabled title="' + E(limitMsg(it.kind)) + '"' : '') + '>' +
        (already ? '📥 Já peguei' : '📥 Pegar pra minha Oficina') + '</button>';
    }
    return '<div class="card" style="margin:0"><h3 style="margin:0 0 4px">' + E(it.name) + '</h3>' +
      '<span class="t20hb-badge">' + E(KINDS[it.kind] || it.kind) + '</span>' +
      (it.mine
        ? '<span class="t20hb-badge mine">meu' + (inCommunity ? ' · publicado por você' : '') + '</span>'
        : '<span class="t20hb-badge">por ' + nick(it.ownerName, it.ownerNickStyle) + '</span>') +
      (it.published && !inCommunity ? '<span class="t20hb-badge community">🌐 na comunidade</span>' : '') +
      (inCommunity ? '<span class="t20hb-badge community">🌐 comunidade</span>' : '') +
      (already ? '<span class="t20hb-badge mine">✓ já na sua Oficina</span>' : '') +
      (it.creditName ? '<span class="t20hb-badge">crédito: ' + nick(it.creditName, it.creditNickStyle) + '</span>' : '') +
      (shared.length ? '<span class="t20hb-badge">📁 ' + E(shared.join(', ')) + '</span>' : '') +
      (summary(it) ? '<div><b>' + E(summary(it)) + '</b></div>' : '') +
      (it.description ? '<p class="t20hb-desc">' + E(it.description) + '</p>' : '') +
      longHtml(it) +
      (buttons ? '<div class="row">' + buttons + '</div>' : '') +
      (isFull ? '<p class="err" style="margin:8px 0 0">' + E(limitMsg(it.kind)) + '</p>' : '') +
      '</div>';
  }

  // ---------- oficina ----------
  function oficinaHtml() {
    var allFull = S.loaded && !S.err &&
      Object.keys(KINDS).every(function (k) { return full(k); });
    var head = '<div class="row">' + kindTabs(S.kind, 'kind') + '</div>' + countersHtml() +
      '<div class="row" style="margin:10px 0">' +
      '<input class="t20hb-grow" id="t20hbSearch" type="search" placeholder="Buscar na sua Oficina..." value="' +
      E(S.search) + '" autocomplete="off">' +
      '<label class="t20hb-check"><input type="checkbox" id="t20hbMine"' +
      (S.mineOnly ? ' checked' : '') + '> só meus</label>' +
      '<button type="button" data-t20hb="new"' +
      (allFull ? ' disabled title="Todas as categorias estão no limite de ' + S.limit + '"' : '') +
      '>＋ Criar homebrew</button></div>' +
      (allFull ? '<p class="err">Todas as categorias estão no limite de ' + S.limit +
        ' por conta. Apague algum homebrew pra criar outro — os que você já tem continuam seus.</p>' : '');
    return head + (S.draft ? formHtml() : '') + listHtml();
  }
  function listHtml() {
    if (!S.loaded) return '<p class="muted">Carregando homebrew de Tormenta 20...</p>';
    if (S.err) {
      return '<p class="err">Não consegui carregar o homebrew: ' + E(S.err) + '</p>' +
        '<button type="button" class="small ghost" data-t20hb="reload">Tentar de novo</button>';
    }
    var q = S.search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var items = S.items.filter(function (it) {
      if (S.kind && it.kind !== S.kind) return false;
      if (S.mineOnly && !it.mine) return false;
      if (!q) return true;
      var hay = (it.name + ' ' + (it.description || '') + ' ' + summary(it) + ' ' +
        Object.values(it.data || {}).join(' '))
        .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return hay.indexOf(q) >= 0;
    });
    if (!items.length) {
      return '<p class="muted">' + (S.search || S.kind || S.mineOnly
        ? 'Nada encontrado com esse filtro.'
        : 'Nada por aqui ainda. Crie o primeiro com “＋ Criar homebrew”, pegue algo na 🌐 Comunidade ou peça pro mestre compartilhar com a campanha.') + '</p>';
    }
    return '<div class="grid g2" style="margin-top:12px">' +
      items.map(function (it) { return cardHtml(it, false); }).join('') + '</div>';
  }

  // ---------- comunidade ----------
  function comunidadeHtml() {
    return '<h3 style="margin:0 0 4px">🌐 Comunidade de homebrew de Tormenta 20</h3>' +
      '<p class="muted" style="margin:0 0 10px">Criações que os jogadores escolheram publicar. ' +
      'Pesquise e pegue uma cópia pra sua Oficina, sempre com crédito ao criador original. ' +
      'Pra publicar as suas, use 🌐 Publicar num homebrew seu — nada entra aqui automaticamente.</p>' +
      '<div class="row">' + kindTabs(S.comKind, 'com-kind') + '</div>' + countersHtml() +
      '<div class="row" style="margin:10px 0">' +
      '<input class="t20hb-grow" id="t20hbComSearch" type="search" ' +
      'placeholder="Pesquisar na comunidade (nome, efeito, criador...)..." value="' +
      E(S.comSearch) + '" autocomplete="off">' +
      '<button type="button" class="small ghost" data-t20hb="com-reload">↻ Atualizar</button></div>' +
      comListHtml();
  }
  function comListHtml() {
    if (!S.comLoaded) return '<p class="muted">Carregando a comunidade...</p>';
    if (S.comErr) {
      return '<p class="err">Não consegui carregar a comunidade: ' + E(S.comErr) + '</p>' +
        '<button type="button" class="small ghost" data-t20hb="com-reload">Tentar de novo</button>';
    }
    if (!S.comItems.length) {
      return '<p class="muted">' + (S.comSearch || S.comKind
        ? 'Nada encontrado com essa pesquisa. Tente outra palavra ou categoria.'
        : 'Ninguém publicou nada ainda. Seja o primeiro: crie um homebrew e toque em 🌐 Publicar.') + '</p>';
    }
    return '<div class="grid g2" style="margin-top:12px">' +
      S.comItems.map(function (it) { return cardHtml(it, true); }).join('') + '</div>';
  }

  // ---------- formulário ----------
  function field(label, inner, wide) {
    return '<div' + (wide ? ' style="grid-column:1/-1"' : '') +
      '><label>' + E(label) + '</label>' + inner + '</div>';
  }
  function formHtml() {
    var d = S.draft, data = d.data || {};
    var specific = (FIELDS[d.kind] || []).map(function (f) {
      var key = f[0], label = f[1], type = f[2], hint = f[3] || '';
      var v = data[key] == null ? '' : data[key];
      if (type === 'area') {
        return field(label, '<textarea data-t20hb-data="' + key + '" rows="3" placeholder="' +
          E(hint) + '">' + E(v) + '</textarea>', true);
      }
      if (type === 'powercat') {
        var cats = window.CODEX_CHOICES ? CODEX_CHOICES.POWER_CATEGORIES : [
          { key: 'combate', icon: '⚔️', label: 'Poderes de Combate' },
          { key: 'destino', icon: '🍀', label: 'Poderes de Destino' },
          { key: 'tormenta', icon: '🩸', label: 'Poderes da Tormenta' },
          { key: 'arcanismo', icon: '🔮', label: 'Poderes de Arcanismo' },
          { key: 'geral', icon: '⭐', label: 'Poderes Gerais' },
          { key: 'concedido', icon: '🙏', label: 'Poderes Concedidos' }];
        var current = window.CODEX_CHOICES
          ? CODEX_CHOICES.powerCategory(v || 'geral') : (v || 'geral');
        var popts = cats.map(function (cat) {
          return '<option value="' + cat.key + '"' +
            (current === cat.key ? ' selected' : '') + '>' +
            cat.icon + ' ' + E(cat.label) + '</option>';
        }).join('');
        return field(label, '<select data-t20hb-data="' + key + '">' + popts + '</select>');
      }
      if (type.indexOf('select:') === 0) {
        var opts = type.slice(7).split('|').map(function (o) {
          return '<option value="' + E(o) + '"' + (String(v) === o ? ' selected' : '') + '>' +
            E(o || '— não conjura —') + '</option>';
        }).join('');
        return field(label, '<select data-t20hb-data="' + key + '">' + opts + '</select>');
      }
      if (type === 'number') {
        return field(label, '<input type="number" data-t20hb-data="' + key +
          '" value="' + E(v === '' ? 0 : v) + '">');
      }
      return field(label, '<input data-t20hb-data="' + key + '" value="' + E(v) +
        '" placeholder="' + E(hint) + '">');
    }).join('');
    var camps = myCamps();
    var isBlocked = blocked(d);
    if (!d._formKey) {
      d._formKey = d.id ? 'id-' + d.id
        : 'new-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    }
    return '<div class="card" data-t20hb-form="' + E(d._formKey) +
      '"><h3 style="margin-top:0">' +
      (d.id ? 'Editar homebrew' : 'Novo homebrew') + ' de Tormenta 20</h3>' +
      '<div class="t20hb-counters"><span class="t20hb-badge' + (full(d.kind) ? ' full' : '') + '">' +
      KIND_PLURAL[d.kind] + ' ' + count(d.kind) + '/' + S.limit +
      (full(d.kind) ? ' · cheio' : '') + '</span>' +
      (isBlocked ? '<span class="err">' + E(limitMsg(d.kind)) + '</span>'
        : d.id && full(d.kind)
          ? '<span class="muted">Você já passou do limite nesta categoria, mas pode editar os que já tem.</span>'
          : '') + '</div>' +
      '<div class="t20hb-cols" style="margin-top:10px">' +
      field('Tipo', '<select id="t20hbKind">' + Object.keys(KINDS).map(function (k) {
        return '<option value="' + k + '"' + (d.kind === k ? ' selected' : '') + '>' + KINDS[k] + '</option>';
      }).join('') + '</select>') +
      field('Nome', '<input id="t20hbName" value="' + E(d.name || '') + '" placeholder="Nome da criação">') +
      specific + '</div>' +
      '<label>Descrição / regras</label>' +
      '<textarea id="t20hbDesc" rows="4" placeholder="O que faz, como funciona na mesa...">' +
      E(d.description || '') + '</textarea>' +
      '<label>Compartilhar com campanhas (opcional — quem é da campanha vê e pode usar)</label>' +
      (camps.length ? camps.map(function (c) {
          var on = (d.campaignIds || []).some(function (id) { return String(id) === String(c.id); });
          return '<label class="t20hb-check"><input type="checkbox" data-t20hb-camp="' + E(c.id) + '"' +
            (on ? ' checked' : '') + '> 📁 ' + E(c.name) + '</label>';
        }).join('')
        : '<p class="muted">Você ainda não está em nenhuma campanha.</p>') +
      '<label class="t20hb-check"><input type="checkbox" id="t20hbPublished"' +
      (d.published ? ' checked' : '') + '> 🌐 Publicar na comunidade</label>' +
      '<p class="muted" style="margin:0">Só entra na comunidade se você marcar: todo mundo ' +
      'logado pode encontrar pela busca e pegar uma cópia, sempre com crédito a você. ' +
      'Desmarcar despublica (o homebrew continua seu).</p>' +
      (d.creditName ? '<p class="muted">Cópia da comunidade · crédito ao criador original: <b>' +
        nick(d.creditName, d.creditNickStyle) + '</b></p>' : '') +
      '<div class="row" style="margin-top:10px">' +
      '<button type="button" data-t20hb="save"' +
      (isBlocked ? ' disabled title="' + E(limitMsg(d.kind)) + '"' : '') + '>Salvar homebrew</button>' +
      '<button type="button" class="ghost" data-t20hb="cancel">Cancelar</button></div></div>';
  }
  function readForm() {
    var d = S.draft; if (!d || !host) return;
    // Só lê se o formulário na tela é deste rascunho (trocar pra
    // Novo/Editar não pode herdar os campos do formulário anterior).
    var formEl = host.querySelector('[data-t20hb-form]');
    if (!formEl || !d._formKey ||
        formEl.getAttribute('data-t20hb-form') !== d._formKey) return;
    var kindEl = host.querySelector('#t20hbKind');
    var nameEl = host.querySelector('#t20hbName');
    var descEl = host.querySelector('#t20hbDesc');
    var pubEl = host.querySelector('#t20hbPublished');
    if (kindEl) d.kind = kindEl.value;
    if (nameEl) d.name = nameEl.value.trim();
    if (descEl) d.description = descEl.value.trim();
    d.data = d.data || {};
    host.querySelectorAll('[data-t20hb-data]').forEach(function (inp) {
      var k = inp.getAttribute('data-t20hb-data');
      d.data[k] = inp.type === 'number' ? num(inp.value, 0) : inp.value.trim();
    });
    d.published = !!(pubEl && pubEl.checked);
    d.campaignIds = [];
    host.querySelectorAll('[data-t20hb-camp]').forEach(function (cb) {
      if (cb.checked) {
        var raw = cb.getAttribute('data-t20hb-camp');
        var camp = myCamps().find(function (c) { return String(c.id) === String(raw); });
        d.campaignIds.push(camp ? camp.id : raw);
      }
    });
  }
  function save() {
    readForm();
    var d = S.draft;
    if (!d.name) { setMsg('Dê um nome pro homebrew antes de salvar.', 'err'); render(); return; }
    if (blocked(d)) { setMsg(limitMsg(d.kind), 'err'); render(); return; }
    var body = { kind: d.kind, name: d.name, description: d.description,
      data: d.data, campaignIds: d.campaignIds, published: !!d.published };
    if (d.id) body.id = d.id;
    apiCall('/api/tormenta-homebrew', body).then(function () {
      S.draft = null;
      return load();
    }).then(function () {
      setMsg('🧪 “' + d.name + '” salvo na Oficina de Tormenta 20 (' +
        KIND_PLURAL[d.kind] + ' ' + count(d.kind) + '/' + S.limit + ')' +
        (d.published ? ' e publicado na 🌐 comunidade.' : '.') +
        (d.campaignIds.length
          ? ' Compartilhado com ' + d.campaignIds.map(campName).join(', ') + '.' : ''));
      changed();
      render();
    }).catch(function (e) {
      // Servidor é a verdade do limite: recarrega os contadores e
      // mostra a mensagem dele, sem perder o que foi digitado.
      load().then(function () { fail(e); });
    });
  }

  // ---------- render principal ----------
  function render() {
    if (!host) return;
    // Formulário aberto sobrevive a qualquer rerender (busca, aba,
    // recarga): lê o que está na tela antes de reconstruir.
    if (S.draft) readForm();
    ensureCss();
    var subtabs = [['oficina', '🧪 Oficina'], ['comunidade', '🌐 Comunidade']]
      .map(function (t) {
        return '<button type="button" class="small' + (S.view === t[0] ? '' : ' ghost') +
          '" data-t20hb="view" data-view="' + t[0] + '">' + t[1] + '</button>';
      }).join(' ');
    var body = !loggedIn()
      ? '<p class="muted">Entre na sua conta pra usar a Oficina de Tormenta 20.</p>'
      : S.view === 'comunidade' ? comunidadeHtml() : oficinaHtml();
    host.innerHTML = '<div class="card"><h2 style="margin-top:0">🧪 Oficina de Tormenta 20</h2>' +
      '<p class="muted">Crie raça, classe, origem, poder, magia, item e monstro homebrew, ' +
      'compartilhe com a campanha se quiser e publique na comunidade só se escolher — ' +
      'tudo salvo na sua conta, separado do homebrew de D&D.</p>' +
      '<div class="row" role="tablist" aria-label="Oficina de Tormenta 20">' + subtabs + '</div>' +
      (S.msg ? '<div class="t20hb-msg ' + (S.msgKind === 'err' ? 'err' : '') +
        '" role="status">' + E(S.msg) + '</div>' : '') +
      body + '</div>';
  }

  // ---------- eventos (delegação no container) ----------
  function findItem(id, fromCommunity) {
    var list = fromCommunity ? S.comItems : S.items;
    return list.find(function (x) { return String(x.id) === String(id); }) ||
      S.items.find(function (x) { return String(x.id) === String(id); }) ||
      S.comItems.find(function (x) { return String(x.id) === String(id); });
  }
  function onClick(ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-t20hb]') : null;
    if (!btn || btn.disabled) return;
    var action = btn.getAttribute('data-t20hb');
    var id = btn.getAttribute('data-id');
    if (action === 'view') {
      S.view = btn.getAttribute('data-view') || 'oficina';
      render();
      if (S.view === 'comunidade' && !S.comLoaded) loadCommunity().then(render);
      if (S.view === 'oficina' && !S.loaded) load().then(render);
    } else if (action === 'kind') {
      S.kind = btn.getAttribute('data-kind') || '';
      render();
    } else if (action === 'com-kind') {
      S.comKind = btn.getAttribute('data-kind') || '';
      S.comLoaded = false;
      render();
      loadCommunity().then(render);
    } else if (action === 'new') {
      var kind = S.kind || 'power';
      if (full(kind)) {
        kind = Object.keys(KINDS).find(function (k) { return !full(k); }) || kind;
      }
      S.draft = { kind: kind, name: '', description: '', data: {},
        campaignIds: [], published: false };
      S.view = 'oficina';
      render();
      var nameEl = host.querySelector('#t20hbName');
      if (nameEl) nameEl.focus();
    } else if (action === 'edit') {
      var it = findItem(id);
      if (it && it.mine) { S.draft = clone(it); S.view = 'oficina'; render(); }
    } else if (action === 'cancel') {
      S.draft = null;
      render();
    } else if (action === 'save') {
      save();
    } else if (action === 'publish') {
      var pub = findItem(id);
      var want = btn.getAttribute('data-published') === '1';
      apiCall('/api/tormenta-homebrew/publish', { id: pub ? pub.id : id, published: want })
        .then(function () { return Promise.all([load(), loadCommunity()]); })
        .then(function () {
          setMsg(want
            ? '🌐 “' + (pub ? pub.name : '') + '” publicado na comunidade — todo mundo pode encontrar, pegar e usar com seu crédito.'
            : '“' + (pub ? pub.name : '') + '” despublicado: saiu da comunidade e continua seu, na sua Oficina.');
          changed();
          render();
        }).catch(fail);
    } else if (action === 'copy') {
      var src = findItem(id, true);
      apiCall('/api/tormenta-homebrew/copy', { id: src ? src.id : id })
        .then(function (r) {
          applyMeta(r);
          return load().then(function () { return r; });
        })
        .then(function (r) {
          setMsg(r.already
            ? '“' + (src ? src.name : '') + '” já está na sua Oficina de Tormenta 20.'
            : '📥 “' + (src ? src.name : '') + '” copiado pra sua Oficina (' +
              KIND_PLURAL[src.kind] + ' ' + count(src.kind) + '/' + S.limit +
              '), com crédito a ' + (src.ownerName || 'criador original') + '.');
          changed();
          render();
        }).catch(fail);
    } else if (action === 'del') {
      var del = findItem(id);
      if (del && confirm('Apagar o homebrew “' + del.name + '”? Quem já pegou uma cópia mantém a cópia.')) {
        apiCall('/api/tormenta-homebrew/delete', { id: del.id })
          .then(function () { return Promise.all([load(), loadCommunity()]); })
          .then(function () {
            if (S.draft && String(S.draft.id) === String(del.id)) S.draft = null;
            setMsg('Homebrew apagado (' + KIND_PLURAL[del.kind] + ' ' +
              count(del.kind) + '/' + S.limit + ').');
            changed();
            render();
          }).catch(fail);
      }
    } else if (action === 'use') {
      var useIt = findItem(id, btn.getAttribute('data-from') === 'community');
      if (useIt && typeof H.onUse === 'function') {
        try { H.onUse(clone(useIt)); } catch (e) { fail(e); }
      }
    } else if (action === 'reload') {
      S.loaded = false; S.err = '';
      render();
      load().then(render);
    } else if (action === 'com-reload') {
      S.comLoaded = false; S.comErr = '';
      render();
      loadCommunity().then(render);
    }
  }
  function onInput(ev) {
    var t = ev.target;
    if (t.id === 't20hbSearch') {
      var wasActive = document.activeElement === t;
      S.search = t.value;
      render();
      var again = host.querySelector('#t20hbSearch');
      if (again && wasActive) {
        again.focus();
        again.setSelectionRange(again.value.length, again.value.length);
      }
    } else if (t.id === 't20hbComSearch') {
      S.comSearch = t.value;
      clearTimeout(comTimer);
      comTimer = setTimeout(function () {
        loadCommunity().then(function () {
          // Só devolve o foco se a pessoa ainda está na busca —
          // senão o fetch roubava o foco de onde ela foi.
          var stillThere = document.activeElement &&
            document.activeElement.id === 't20hbComSearch';
          render();
          var again = host.querySelector('#t20hbComSearch');
          if (again && stillThere) {
            again.focus();
            again.setSelectionRange(again.value.length, again.value.length);
          }
        });
      }, 350);
    }
  }
  function onChange(ev) {
    var t = ev.target;
    if (t.id === 't20hbMine') {
      S.mineOnly = !!t.checked;
      render();
    } else if (t.id === 't20hbKind' && S.draft) {
      readForm(); // preserva o que já foi digitado ao trocar de tipo
      S.draft.kind = t.value;
      render();
    }
  }

  // ---------- API pública ----------
  window.T20Homebrew = {
    kinds: KINDS,
    // Renderiza a Oficina+Comunidade dentro do container dado.
    // Pode ser chamado de novo (ex.: ao trocar de aba): reaproveita
    // o estado e só recarrega se ainda não carregou.
    render: function (container, helpers) {
      if (!container) return;
      host = container;
      H = helpers && typeof helpers === 'object' ? helpers : {};
      if (!host.dataset.t20hbBound) {
        host.dataset.t20hbBound = '1';
        host.addEventListener('click', onClick);
        host.addEventListener('input', onInput);
        host.addEventListener('change', onChange);
      }
      render();
      if (loggedIn() && !S.loaded) load().then(render);
      if (loggedIn() && S.view === 'comunidade' && !S.comLoaded) loadCommunity().then(render);
    },
    // Recarrega oficina (e comunidade, se já aberta) do servidor.
    refresh: function () {
      var jobs = [load()];
      if (S.comLoaded) jobs.push(loadCommunity());
      return Promise.all(jobs).then(render);
    }
  };
})();
