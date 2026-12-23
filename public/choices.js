// CODEX — escolhas obrigatórias de raça/espécie, classe, origem e
// progressão (D&D 2024 + Tormenta 20).
//
// Ideia: clicar numa raça/classe que tem opções abre ESTE pop-up (uma
// aba por escolha), em vez de deixar a decisão escondida num texto.
// O mesmo mecanismo serve criação guiada, subida de nível e ficha
// aberta; quem chama decide como aplicar o resultado na ficha.
//
// Extensível: CODEX_CHOICES.register('dnd'|'t20', 'species'|'class'|
// 'race'|'origin'|'subclass', 'Nome', defsOuFuncao) adiciona escolhas
// novas sem mexer no pop-up. Definição de escolha:
//   { key, title, subtitle, count, min, required, allowCustom,
//     options: [{ name, label, desc, group }] }
// kind:'asi' é o Talento/Aumento de Atributo do D&D (valor é objeto).
// Resumos próprios em português; sem texto protegido copiado.
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var registry = { dnd: {}, t20: {} };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
  function arr(v) { return Array.isArray(v) ? v.slice() : (v ? [v] : []); }
  // RULES/PROGRESSION/FEATS são const de script clássico: vivem no
  // escopo léxico global, NÃO em window. Ler pelo identificador.
  function globalRules() {
    return (typeof RULES !== 'undefined' ? RULES : root.RULES) || null;
  }
  function globalProgression() {
    return (typeof PROGRESSION !== 'undefined' ? PROGRESSION
      : root.PROGRESSION) || null;
  }
  function globalFeats() {
    return (typeof FEATS !== 'undefined' ? FEATS : root.FEATS) || [];
  }
  function uniq(list) {
    var out = [];
    (list || []).forEach(function (x) { if (x && !out.includes(x)) out.push(x); });
    return out;
  }
  function register(system, sourceType, sourceName, defs) {
    registry[system] = registry[system] || {};
    registry[system][sourceType] = registry[system][sourceType] || {};
    registry[system][sourceType][sourceName] = defs;
  }
  function registered(system, sourceType, sourceName, ctx) {
    var byType = (registry[system] || {})[sourceType] || {};
    var defs = byType[sourceName] || byType['*'];
    if (!defs) return [];
    return (typeof defs === 'function' ? defs(ctx || {}) : defs) || [];
  }

  // ---------- Tormenta 20: categorias de poder ----------
  // Pedido do Matheus: destino, tormenta, combate e arcanismo (magia)
  // separados e claros. "geral" continua existindo (poderes gerais do
  // livro) e "concedido" guarda poderes de divindade sem misturar.
  var POWER_CATEGORIES = [
    { key: 'combate', label: 'Poderes de Combate', short: 'Combate', icon: '⚔️',
      desc: 'Ataque, dano, defesa e manobras de luta.' },
    { key: 'destino', label: 'Poderes de Destino', short: 'Destino', icon: '🍀',
      desc: 'Sorte, fama, contatos, parceiros e viradas da história.' },
    { key: 'tormenta', label: 'Poderes da Tormenta', short: 'Tormenta', icon: '🩸',
      desc: 'Corrupção lefeu: corpo e mente tocados pela Tormenta.' },
    { key: 'arcanismo', label: 'Poderes de Arcanismo', short: 'Arcanismo', icon: '🔮',
      desc: 'Magia: metamagia, foco, mana e conjuração.' },
    { key: 'geral', label: 'Poderes Gerais', short: 'Geral', icon: '⭐',
      desc: 'Perícias, resistência, sentidos e utilidades gerais.' },
    { key: 'concedido', label: 'Poderes Concedidos', short: 'Concedido', icon: '🙏',
      desc: 'Poderes recebidos de uma divindade (devoto).' }
  ];
  function powerCategory(raw) {
    var k = fold(raw).replace(/^poder(es)?\s+(de|da|do)\s+/, '').trim();
    if (['magia', 'arcanismo', 'arcano', 'arcana', 'conjuracao'].includes(k)) return 'arcanismo';
    if (['tormenta', 'lefeu'].includes(k)) return 'tormenta';
    if (['combate', 'luta'].includes(k)) return 'combate';
    if (['destino'].includes(k)) return 'destino';
    if (['concedido', 'concedidos', 'divino', 'divindade'].includes(k)) return 'concedido';
    return 'geral';
  }
  function powerCategoryInfo(raw) {
    var key = powerCategory(raw);
    return POWER_CATEGORIES.find(function (c) { return c.key === key; }) ||
      POWER_CATEGORIES[POWER_CATEGORIES.length - 2];
  }
  function powerCategoryLabel(raw) { return powerCategoryInfo(raw).label; }
  function groupPowers(powers) {
    return POWER_CATEGORIES.map(function (cat) {
      return { category: cat, powers: (powers || []).filter(function (p) {
        return powerCategory(p && (p.kind || p.category || p.type)) === cat.key;
      }) };
    }).filter(function (g) { return g.powers.length; });
  }

  // ---------- pop-up genérico ----------
  var CSS = [
    '#codexChoicesOverlay{position:fixed;inset:0;z-index:9990;background:rgba(10,8,20,.62);display:flex;align-items:flex-end;justify-content:center;padding:0}',
    '@media(min-width:760px){#codexChoicesOverlay{align-items:center;padding:18px}}',
    '.cc-box{background:var(--paper,#fff8ea);color:var(--ink,#1c1830);width:min(920px,100%);max-height:94dvh;display:flex;flex-direction:column;border:3px solid var(--ink,#1c1830);border-radius:16px 16px 0 0;box-shadow:0 18px 50px rgba(0,0,0,.45);overflow:hidden}',
    '@media(min-width:760px){.cc-box{border-radius:16px}}',
    '.cc-head{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:14px 16px 8px}',
    '.cc-head h2{margin:0;font-size:1.25rem;line-height:1.15}',
    '.cc-sub{margin:4px 0 0;opacity:.78}',
    '.cc-tabs{display:flex;gap:6px;overflow-x:auto;padding:8px 16px;border-bottom:2px solid color-mix(in srgb,var(--ink,#1c1830) 22%,transparent);scrollbar-width:thin}',
    '.cc-tab{flex:0 0 auto;border:2px solid var(--ink,#1c1830);border-radius:999px;background:transparent;color:inherit;padding:6px 11px;font-weight:700;cursor:pointer}',
    '.cc-tab.on{background:var(--yellow,#ffd23f);color:#1c1830}',
    '.cc-tab.done{box-shadow:inset 0 -4px 0 var(--green,#35c759)}',
    '.cc-body{overflow:auto;padding:14px 16px;min-height:180px}',
    '.cc-body h3{margin:0 0 4px}',
    '.cc-count{font-weight:800}',
    '.cc-search{width:100%;margin:10px 0;padding:10px;border:2px solid var(--ink,#1c1830);border-radius:10px;background:var(--paper,#fff);color:inherit}',
    '.cc-group{margin:16px 0 8px;font-size:1rem}',
    '.cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}',
    '@media(max-width:560px){.cc-grid{grid-template-columns:1fr}}',
    '.cc-card{text-align:left;border:2px solid var(--ink,#1c1830);border-radius:12px;background:var(--panel,var(--paper,#fff8ea));color:var(--ink,#1c1830);padding:10px;cursor:pointer;min-height:64px}',
    '.cc-card b{display:block;line-height:1.2}',
    '.cc-card span{display:block;margin-top:4px;opacity:.78;font-size:.9rem;line-height:1.35}',
    '.cc-card.on{background:var(--yellow-soft,#fff0a6);color:#1c1830;box-shadow:3px 3px 0 var(--ink,#1c1830)}',
    '.cc-card:disabled{opacity:.45;cursor:not-allowed}',
    '.cc-custom{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}',
    '.cc-custom input{flex:1;min-width:200px;padding:10px;border:2px solid var(--ink,#1c1830);border-radius:10px;background:var(--paper,#fff);color:inherit}',
    '.cc-foot{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 16px;border-top:2px solid color-mix(in srgb,var(--ink,#1c1830) 22%,transparent)}',
    '.cc-foot .cc-actions{display:flex;gap:8px;flex-wrap:wrap}',
    '.cc-err{color:var(--red,#c62828);font-weight:800}',
    '.cc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}',
    '.cc-row select{padding:9px;border:2px solid var(--ink,#1c1830);border-radius:10px;background:var(--paper,#fff);color:inherit}'
  ].join('\n');
  var state = null;
  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('codex-choices-css')) return;
    var st = document.createElement('style');
    st.id = 'codex-choices-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  function minOf(def) {
    if (def.min != null) return def.min;
    return def.required === false ? 0 : (def.count || 1);
  }
  function isComplete(def, values) {
    var v = values ? values[def.key] : null;
    if (def.kind === 'asi') {
      return !!v && (v.type === 'feat' ? !!v.feat
        : v.mode === '2' ? !!v.plus2
        : !!v.plus1a && !!v.plus1b && v.plus1a !== v.plus1b);
    }
    return arr(v).length >= minOf(def) && arr(v).length <= (def.count || 1);
  }
  function pending(defs, values) {
    return (defs || []).filter(function (d) { return !isComplete(d, values || {}); });
  }
  function close(result, suppressCancel) {
    var ov = typeof document !== 'undefined' &&
      document.getElementById('codexChoicesOverlay');
    if (ov) ov.remove();
    var cb = state && (result ? state.onApply
      : suppressCancel ? null : state.onCancel);
    var values = state ? state.values : {};
    state = null;
    if (cb) cb(values);
  }
  function asiHtml(def) {
    var pick = state.values[def.key] ||
      { type: 'ability', mode: '2', plus2: '', plus1a: '', plus1b: '', feat: '' };
    state.values[def.key] = pick;
    var R = globalRules();
    var abOpts = function (sel) {
      return (R ? R.AB : ['str', 'dex', 'con', 'int', 'wis', 'cha']).map(function (k) {
        return '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' +
          esc(R ? R.AB_PT[k] : k) + '</option>';
      }).join('');
    };
    var cats = def.epic ? ['Dádiva Épica', 'Geral'] : ['Geral'];
    var q = fold(state.search);
    var feats = globalFeats().filter(function (f) {
      return cats.includes(f[2]) && (!q || fold(f[0] + ' ' + f[1]).includes(q));
    });
    var html = '<div class="cc-row">' +
      '<button type="button" class="small' + (pick.type === 'ability' ? '' : ' ghost') +
      '" data-cc-asi="type" data-v="ability">Aumento de Atributo</button>' +
      '<button type="button" class="small' + (pick.type === 'feat' ? '' : ' ghost') +
      '" data-cc-asi="type" data-v="feat">Talento' +
      (def.epic ? ' / Dádiva Épica' : '') + '</button></div>';
    if (pick.type === 'ability') {
      html += '<div class="cc-row">' +
        '<button type="button" class="small' + (pick.mode === '2' ? '' : ' ghost') +
        '" data-cc-asi="mode" data-v="2">+2 em um</button>' +
        '<button type="button" class="small' + (pick.mode === '1-1' ? '' : ' ghost') +
        '" data-cc-asi="mode" data-v="1-1">+1 em dois</button></div>';
      html += pick.mode === '2'
        ? '<label>+2 em <select data-cc-asi-sel="plus2"><option value="">escolha…</option>' +
          abOpts(pick.plus2) + '</select></label>'
        : '<div class="cc-row"><label>+1 em <select data-cc-asi-sel="plus1a">' +
          '<option value="">escolha…</option>' + abOpts(pick.plus1a) + '</select></label>' +
          '<label>+1 em <select data-cc-asi-sel="plus1b"><option value="">escolha…</option>' +
          abOpts(pick.plus1b) + '</select></label></div>';
    } else {
      html += '<input class="cc-search" id="ccSearch" type="search" ' +
        'placeholder="Buscar talento..." value="' + esc(state.search) + '">' +
        '<div class="cc-grid">' + feats.map(function (f) {
          return '<button type="button" class="cc-card' +
            (pick.feat === f[0] ? ' on' : '') + '" data-cc-asi="feat" data-v="' +
            esc(f[0]) + '"><b>' + esc(f[0]) + '</b><span>' + esc(f[2]) +
            ' · ' + esc(f[3] || '') + '</span></button>';
        }).join('') + '</div>';
    }
    return html;
  }
  function render() {
    if (!state || typeof document === 'undefined') return;
    ensureCss();
    var ov = document.getElementById('codexChoicesOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'codexChoicesOverlay';
      document.body.appendChild(ov);
    }
    var def = state.defs[state.tab];
    var values = state.values;
    var picked = def.kind === 'asi' ? [] : arr(values[def.key]);
    var q = fold(state.search);
    var options = (def.options || []).filter(function (o) {
      return !q || fold((o.label || o.name) + ' ' + (o.desc || '') + ' ' +
        (o.group || '')).includes(q);
    });
    var groups = [];
    options.forEach(function (o) {
      var g = o.group || '';
      var found = groups.find(function (x) { return x.name === g; });
      if (!found) { found = { name: g, options: [] }; groups.push(found); }
      found.options.push(o);
    });
    var body = '<h3>' + esc(def.title) +
      (def.kind === 'asi' ? '' : ' <span class="cc-count">(' + picked.length +
        '/' + (def.count || 1) + ')</span>') + '</h3>' +
      (def.subtitle ? '<p class="cc-sub">' + esc(def.subtitle) + '</p>' : '');
    if (def.kind === 'asi') body += asiHtml(def);
    else {
      if ((def.options || []).length > 12 || def.search) {
        body += '<input class="cc-search" id="ccSearch" type="search" ' +
          'placeholder="Buscar nesta escolha..." value="' + esc(state.search) + '">';
      }
      if (!options.length && !def.allowCustom) {
        body += '<p>Nenhuma opção cadastrada aqui ainda.</p>';
      }
      body += groups.map(function (g) {
        return (g.name ? '<h4 class="cc-group">' + esc(g.name) + '</h4>' : '') +
          '<div class="cc-grid">' + g.options.map(function (o) {
            var on = picked.includes(o.name);
            var full = !on && picked.length >= (def.count || 1) &&
              (def.count || 1) > 1;
            return '<button type="button" class="cc-card' + (on ? ' on' : '') +
              '" data-cc-pick="' + esc(o.name) + '"' + (full ? ' disabled' : '') +
              '><b>' + (on ? '✓ ' : '') + esc(o.label || o.name) + '</b>' +
              (o.desc ? '<span>' + esc(o.desc) + '</span>' : '') + '</button>';
          }).join('') + '</div>';
      }).join('');
      var customPicked = picked.filter(function (name) {
        return !(def.options || []).some(function (o) { return o.name === name; });
      });
      if (customPicked.length) {
        body += '<h4 class="cc-group">Escolhido à mão</h4><div class="cc-grid">' +
          customPicked.map(function (name) {
            return '<button type="button" class="cc-card on" data-cc-pick="' +
              esc(name) + '"><b>✓ ' + esc(name) + '</b><span>Toque para tirar.</span></button>';
          }).join('') + '</div>';
      }
      if (def.allowCustom) {
        body += '<div class="cc-custom"><input id="ccCustom" placeholder="' +
          esc(def.customLabel || 'Outra opção (combine com o mestre)') + '">' +
          '<button type="button" class="small ghost" data-cc-custom="1">Adicionar</button></div>';
      }
    }
    var missing = pending(state.defs, values);
    var extraError = state.validate ? state.validate(values) : '';
    ov.innerHTML = '<div class="cc-box" role="dialog" aria-modal="true" aria-label="' +
      esc(state.title) + '">' +
      '<div class="cc-head"><div><h2>🧭 ' + esc(state.title) + '</h2>' +
      (state.subtitle ? '<p class="cc-sub">' + esc(state.subtitle) + '</p>' : '') +
      '</div><button type="button" class="small ghost" data-cc-close="1" ' +
      'aria-label="Fechar e decidir depois">✕</button></div>' +
      '<div class="cc-tabs" role="tablist">' + state.defs.map(function (d, i) {
        return '<button type="button" role="tab" class="cc-tab' +
          (i === state.tab ? ' on' : '') +
          (isComplete(d, values) ? ' done' : '') + '" data-cc-tab="' + i + '">' +
          (isComplete(d, values) ? '✓ ' : '') + esc(d.shortTitle || d.title) +
          '</button>';
      }).join('') + '</div>' +
      '<div class="cc-body">' + body + '</div>' +
      '<div class="cc-foot"><span class="' + (missing.length || extraError ? 'cc-err' : '') + '">' +
      esc(extraError || (missing.length
        ? 'Falta: ' + missing.map(function (d) { return d.title; }).join(' · ')
        : 'Tudo escolhido ✓')) + '</span>' +
      '<span class="cc-actions">' +
      (state.secondaryLabel
        ? '<button type="button" class="ghost" data-cc-secondary="1">' +
          esc(state.secondaryLabel) + '</button>' : '') +
      '<button type="button" class="ghost" data-cc-close="1">Decidir depois</button>' +
      '<button type="button" data-cc-apply="1"' +
      (missing.length || extraError ? ' disabled' : '') + '>' +
      esc(state.applyLabel || 'Aplicar na ficha') + '</button></span></div></div>';
    var search = document.getElementById('ccSearch');
    if (search && state.keepSearchFocus) {
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
      state.keepSearchFocus = false;
    }
  }
  var openingPopup = false;
  function open(opts) {
    opts = opts || {};
    var defs = (opts.choices || []).filter(Boolean);
    if (!defs.length || typeof document === 'undefined') return false;
    // Segundo pop-up por cima: o primeiro recebe o onCancel dele
    // (antes era descartado em silêncio e quem esperava travava).
    if (state && !openingPopup) {
      openingPopup = true;
      try { close(false); } finally { openingPopup = false; }
    }
    var values = {};
    defs.forEach(function (d) {
      var initial = (opts.initial || {})[d.key];
      values[d.key] = d.kind === 'asi'
        ? (initial ? Object.assign({}, initial) : undefined)
        : uniq(arr(initial)).slice(0, d.count || 1);
    });
    state = {
      title: opts.title || 'Escolhas da ficha',
      subtitle: opts.subtitle || '',
      defs: defs, values: values, tab: 0, search: '',
      applyLabel: opts.applyLabel, secondaryLabel: opts.secondaryLabel,
      validate: opts.validate, onApply: opts.onApply,
      onCancel: opts.onCancel, onSecondary: opts.onSecondary
    };
    var firstMissing = defs.findIndex(function (d) {
      return !isComplete(d, values);
    });
    if (firstMissing > 0) state.tab = firstMissing;
    render();
    var ov = document.getElementById('codexChoicesOverlay');
    ov.onclick = function (e) {
      var t = e.target;
      if (t === ov) { close(false); return; }
      var tab = t.closest('[data-cc-tab]');
      if (tab) {
        state.tab = Number(tab.getAttribute('data-cc-tab'));
        state.search = ''; render(); return;
      }
      if (t.closest('[data-cc-close]')) { close(false); return; }
      if (t.closest('[data-cc-apply]')) { close(true); return; }
      if (t.closest('[data-cc-secondary]')) {
        var cb = state.onSecondary, vals = state.values;
        close(false, true); // secundário NÃO é cancelamento
        if (cb) cb(vals);
        return;
      }
      var def = state.defs[state.tab];
      var asi = t.closest('[data-cc-asi]');
      if (asi && def.kind === 'asi') {
        var pick = state.values[def.key] ||
          { type: 'ability', mode: '2', plus2: '', plus1a: '', plus1b: '', feat: '' };
        pick[asi.getAttribute('data-cc-asi')] = asi.getAttribute('data-v');
        state.values[def.key] = pick; render(); return;
      }
      var customBtn = t.closest('[data-cc-custom]');
      if (customBtn) {
        var input = document.getElementById('ccCustom');
        var name = input ? input.value.trim() : '';
        if (name) togglePick(def, name);
        render(); return;
      }
      var card = t.closest('[data-cc-pick]');
      if (card && !card.disabled) {
        togglePick(def, card.getAttribute('data-cc-pick'));
        render();
      }
    };
    ov.oninput = function (e) {
      if (e.target.id === 'ccSearch') {
        state.search = e.target.value;
        state.keepSearchFocus = true;
        render();
      }
    };
    ov.onchange = function (e) {
      var sel = e.target.closest('[data-cc-asi-sel]');
      if (!sel) return;
      var def = state.defs[state.tab];
      var pick = state.values[def.key] ||
        { type: 'ability', mode: '2', plus2: '', plus1a: '', plus1b: '', feat: '' };
      pick[sel.getAttribute('data-cc-asi-sel')] = sel.value;
      state.values[def.key] = pick; render();
    };
    return true;
  }
  function togglePick(def, name) {
    var picked = arr(state.values[def.key]);
    if (picked.includes(name)) {
      state.values[def.key] = picked.filter(function (x) { return x !== name; });
    } else if ((def.count || 1) === 1) {
      state.values[def.key] = [name];
    } else if (picked.length < (def.count || 1)) {
      state.values[def.key] = picked.concat(name);
    }
    // Bardo/Druida: trocar as escolas refiltra a aba de magias na
    // hora e tira magias escolhidas de escola que saiu.
    if (def.key === 'classSchools' && state) {
      var schools = arr(state.values.classSchools);
      state.defs.forEach(function (d) {
        if (d.key === 'classSpells' && d.spellMeta) {
          d.options = t20SpellOptions(d.spellMeta.circle,
            d.spellMeta.types, schools, d.spellMeta.exclude);
          var valid = d.options.map(function (o) { return o.name; });
          state.values.classSpells = arr(state.values.classSpells)
            .filter(function (n) { return valid.includes(n); });
        }
      });
    }
  }

  // ---------- D&D 2024 ----------
  var DND_SKILLS = ['Acrobacia', 'Arcanismo', 'Atletismo', 'Atuação',
    'Enganação', 'Furtividade', 'História', 'Intimidação', 'Intuição',
    'Investigação', 'Lidar com Animais', 'Medicina', 'Natureza',
    'Percepção', 'Persuasão', 'Prestidigitação', 'Religião', 'Sobrevivência'];
  function skillOptions(names, desc) {
    return (names || DND_SKILLS).map(function (name) {
      return { name: name, desc: desc || 'Proficiência nesta perícia.' };
    });
  }
  function spellAbilityChoice(key, title) {
    return { key: key, title: title, shortTitle: 'Atributo da magia', count: 1,
      subtitle: 'Este atributo conjura as magias da linhagem/espécie.',
      options: ['Inteligência', 'Sabedoria', 'Carisma'].map(function (name) {
        return { name: name, desc: 'Usa ' + name + ' no ataque e na CD dessas magias.' };
      }) };
  }
  function dndSpeciesChoices(species, ctx) {
    ctx = ctx || {};
    var R = globalRules(), P = globalProgression();
    var sp = R && R.SPECIES[species];
    var det = P && P.SPECIES_DETAIL[species];
    var out = [];
    if (sp && sp.lineages && sp.lineages.length) {
      out.push({ key: 'speciesLineage', title: 'Linhagem / ancestralidade',
        shortTitle: 'Linhagem', count: 1,
        subtitle: 'Define os traços e magias que entram na ficha.',
        options: sp.lineages.map(function (name) {
          var lin = det && det.lineages ? det.lineages[name] : null;
          return { name: name, desc: lin
            ? lin.desc + ' ' + (lin.traits || []).map(function (t) {
                return t[0] + ': ' + t[1];
              }).join(' ')
            : '' };
        }) });
    }
    if (species === 'Humano') {
      out.push({ key: 'speciesSkill', title: 'Perícia extra do Humano',
        shortTitle: 'Perícia extra', count: 1, options: skillOptions() });
      out.push({ key: 'speciesFeat', title: 'Talento de origem extra',
        shortTitle: 'Talento extra', count: 1, search: true,
        subtitle: 'Além do talento do antecedente.',
        options: globalFeats().filter(function (f) {
          return f[2] === 'Origem';
        }).map(function (f) {
          return { name: f[0], desc: f[3] || '', group: 'Talentos de origem' };
        }) });
    }
    if (species === 'Elfo') {
      out.push({ key: 'speciesSkill', title: 'Sentidos Aguçados',
        shortTitle: 'Sentidos Aguçados', count: 1,
        options: skillOptions(['Intuição', 'Percepção', 'Sobrevivência']) });
      out.push(spellAbilityChoice('speciesSpellAbility',
        'Atributo das magias da linhagem élfica'));
    }
    if (species === 'Gnomo') {
      out.push(spellAbilityChoice('speciesSpellAbility',
        'Atributo das magias da linhagem gnômica'));
    }
    if (species === 'Tiefling') {
      out.push({ key: 'speciesSkill', title: 'Presença Sobrenatural',
        shortTitle: 'Presença', count: 1,
        options: skillOptions(['Intimidação', 'Persuasão']) });
      out.push(spellAbilityChoice('speciesSpellAbility',
        'Atributo das magias do Legado Ínfero'));
    }
    if (species === 'Aasimar' && (ctx.level || 1) >= 3) {
      out.push({ key: 'speciesRevelation', title: 'Forma da Revelação Celestial',
        shortTitle: 'Revelação', count: 1, min: 0, required: false,
        subtitle: 'Pode trocar a cada uso; aqui fica a forma preferida.',
        options: [
          { name: 'Manto Necrótico', desc: 'Presença sombria que amedronta e soma dano necrótico.' },
          { name: 'Consumo Radiante', desc: 'Luz que queima: dano radiante ao redor e no golpe.' },
          { name: 'Voo Radiante', desc: 'Asas de luz e deslocamento de voo temporário.' }
        ] });
    }
    return out.concat(registered('dnd', 'species', species, ctx));
  }
  function dndClassChoices(className, ctx) {
    ctx = ctx || {};
    var P = globalProgression();
    if (!P || !className) return registered('dnd', 'class', className, ctx);
    var level = Math.max(1, Math.min(20, ctx.level || 1));
    var defs = P.choicesUpTo(className, level, {
      subclass: ctx.subclass || '', chosen: ctx.chosen || {}
    }).filter(function (d) {
      return d.kind !== 'spells' && d.kind !== 'cantrips';
    }).map(function (d) {
      var copy = Object.assign({}, d);
      if (copy.kind === 'expertise' && !copy.options) {
        copy.options = skillOptions(ctx.expertiseOptions || DND_SKILLS,
          'Proficiência dobrada nesta perícia (precisa ter proficiência).');
      }
      if (copy.kind === 'asi') copy.shortTitle = 'Talento/Aumento ' +
        copy.key.slice(3) + 'º';
      return copy;
    });
    return defs.concat(registered('dnd', 'class', className, ctx),
      ctx.subclass ? registered('dnd', 'subclass', ctx.subclass, ctx) : []);
  }
  function dndLevelChoices(className, level, ctx) {
    ctx = ctx || {};
    var P = globalProgression();
    if (!P) return [];
    return P.choicesForLevel(className, level, {
      subclass: ctx.subclass || '', chosen: ctx.chosen || {},
      knownSpells: ctx.knownSpells || [], knownCantrips: ctx.knownCantrips || []
    }).concat(registered('dnd', 'classLevel', className + ':' + level, ctx));
  }

  // ---------- Tormenta 20 ----------
  var T20_ATTRS = [['for', 'Força'], ['des', 'Destreza'],
    ['con', 'Constituição'], ['int', 'Inteligência'], ['sab', 'Sabedoria'],
    ['car', 'Carisma']];
  var T20_SKILLS = ['Acrobacia', 'Adestramento', 'Atletismo', 'Atuação',
    'Cavalgar', 'Conhecimento', 'Cura', 'Diplomacia', 'Enganação',
    'Fortitude', 'Furtividade', 'Guerra', 'Iniciativa', 'Intimidação',
    'Intuição', 'Investigação', 'Jogatina', 'Ladinagem', 'Luta',
    'Misticismo', 'Nobreza', 'Ofício', 'Percepção', 'Pilotagem',
    'Pontaria', 'Reflexos', 'Religião', 'Sobrevivência', 'Vontade'];
  function t20Data() { return root.T20_DATA || {}; }
  function t20Race(name) {
    return (t20Data().races || []).find(function (r) { return r.name === name; });
  }
  function t20Class(name) {
    return (t20Data().classes || []).find(function (c) { return c.name === name; });
  }
  function t20Origin(name) {
    return (t20Data().origins || []).find(function (o) {
      return (o.name || o) === name;
    });
  }
  function t20PowerOptions(categories, exclude) {
    var cats = categories ? categories.map(powerCategory) : null;
    return (t20Data().powers || []).filter(function (p) {
      return (!cats || cats.includes(powerCategory(p.category))) &&
        !(exclude || []).includes(p.name);
    }).sort(function (a, b) {
      var order = POWER_CATEGORIES.map(function (c) { return c.key; });
      return order.indexOf(powerCategory(a.category)) -
        order.indexOf(powerCategory(b.category)) ||
        a.name.localeCompare(b.name, 'pt-BR');
    }).map(function (p) {
      var info = powerCategoryInfo(p.category);
      return { name: p.name, group: info.icon + ' ' + info.label,
        desc: [p.prereq ? 'Pré-requisito: ' + p.prereq : '',
          p.pm ? p.pm + ' PM' : '', p.action || '',
          p.summary || p.description || ''].filter(Boolean).join(' · ') };
    });
  }
  function t20SpellOptions(maxCircle, types, schools, exclude) {
    return (t20Data().spells || []).filter(function (s) {
      var typeOk = !types || types.some(function (t) {
        return String(s.type || '').includes(t);
      });
      var schoolOk = !schools || !schools.length ||
        schools.includes(s.school) || s.school === 'universal';
      return (s.circle || 1) <= (maxCircle || 1) && typeOk && schoolOk &&
        !(exclude || []).includes(s.name);
    }).sort(function (a, b) {
      return (a.circle || 1) - (b.circle || 1) ||
        a.name.localeCompare(b.name, 'pt-BR');
    }).map(function (s) {
      return { name: s.name,
        group: (s.circle || 1) + 'º círculo · ' + (s.school || s.type || 'magia'),
        desc: [s.type, s.pm != null ? s.pm + ' PM' : '', s.action,
          s.summary || s.description || ''].filter(Boolean).join(' · ') };
    });
  }
  function attributeChoiceFromText(race) {
    var text = String(race.attributes || '');
    if (/\+2 em 1 atributo ou \+1 em 2/i.test(text)) {
      var combos = T20_ATTRS.map(function (a) {
        return { name: '+2 ' + a[1], group: '+2 em um atributo',
          desc: 'Some +2 em ' + a[1] + ' na criação.' };
      });
      T20_ATTRS.forEach(function (a, i) {
        T20_ATTRS.slice(i + 1).forEach(function (b) {
          combos.push({ name: '+1 ' + a[1] + ' e +1 ' + b[1],
            group: '+1 em dois atributos',
            desc: 'Some +1 em ' + a[1] + ' e +1 em ' + b[1] + '.' });
        });
      });
      return { key: 'raceAttributes', title: 'Atributos da raça',
        shortTitle: 'Atributos', count: 1,
        subtitle: text + '. Escolha o pacote inteiro.',
        options: combos };
    }
    var m = text.match(/\+1 em (\d+) atributos? à escolha/i);
    if (!m) return null;
    var excluded = [];
    var ex = text.match(/exceto ([^)]+)\)/i);
    if (ex) {
      T20_ATTRS.forEach(function (a) {
        if (new RegExp('\\b' + a[0].toUpperCase() + '\\b').test(ex[1])) {
          excluded.push(a[0]);
        }
      });
    }
    return { key: 'raceAttributes', title: 'Atributos da raça',
      shortTitle: 'Atributos', count: Number(m[1]),
      subtitle: text + '. Cada atributo escolhido recebe +1.',
      options: T20_ATTRS.filter(function (a) {
        return !excluded.includes(a[0]);
      }).map(function (a) {
        return { name: a[1], desc: '+1 em ' + a[1] + '.' };
      }) };
  }
  function customChoice(key, title, subtitle, options, count, min) {
    return { key: key, title: title, shortTitle: title, count: count || 1,
      min: min, required: min === 0 ? false : undefined,
      subtitle: subtitle, allowCustom: true,
      customLabel: 'Outra opção (combine com o mestre)',
      options: (options || []).map(function (o) {
        return typeof o === 'string' ? { name: o } : o;
      }) };
  }
  function t20RaceChoices(raceName, ctx) {
    ctx = ctx || {};
    var race = t20Race(raceName);
    if (!race) return registered('t20', 'race', raceName, ctx);
    var out = [];
    var attr = attributeChoiceFromText(race);
    if (attr) out.push(attr);
    if (raceName === 'Humano') {
      out.push({ key: 'raceSkills', title: 'Versátil — perícias',
        shortTitle: 'Versátil', count: 2, min: 1,
        subtitle: 'Duas perícias treinadas, ou troque uma por um poder geral na próxima aba.',
        options: T20_SKILLS.map(function (name) {
          return { name: name, desc: 'Perícia treinada.' };
        }) });
      out.push({ key: 'racePower', title: 'Versátil — poder geral (opcional)',
        shortTitle: 'Poder geral', count: 1, min: 0, required: false,
        subtitle: 'Se escolher um poder, fique com só 1 perícia na aba anterior.',
        options: t20PowerOptions(['geral']) });
    }
    if (raceName === 'Lefou' || raceName === 'Kaijin') {
      out.push({ key: 'raceTormentaPower',
        title: 'Cria da Tormenta — poder da Tormenta',
        shortTitle: 'Poder da Tormenta', count: 1, search: true,
        subtitle: 'A corrupção já nasce com você: escolha o primeiro poder da Tormenta.',
        options: t20PowerOptions(['tormenta']) });
      if (raceName === 'Lefou') {
        out.push(customChoice('raceDeformity', 'Deformidade',
          'O traço físico marcante da corrupção (opcional agora, combine com o mestre).',
          ['Chifres', 'Olhos estranhos', 'Pele marcada', 'Membro deformado',
            'Dentes de lefeu', 'Voz distorcida'], 1, 0));
      }
    }
    if (raceName === 'Osteon') {
      out.push({ key: 'raceMemorySkill', title: 'Memória Póstuma — perícia',
        shortTitle: 'Memória Póstuma', count: 1, min: 0, required: false,
        subtitle: 'Escolha uma perícia da vida anterior OU um poder na próxima aba.',
        options: T20_SKILLS.map(function (name) {
          return { name: name, desc: 'Perícia treinada da vida anterior.' };
        }) });
      out.push({ key: 'raceMemoryPower', title: 'Memória Póstuma — poder',
        shortTitle: 'Poder da memória', count: 1, min: 0, required: false,
        subtitle: 'Alternativa à perícia: um poder ligado ao que você foi.',
        options: t20PowerOptions(['geral', 'combate', 'destino', 'arcanismo']) });
    }
    if (raceName === 'Qareen') {
      out.push({ key: 'raceElement', title: 'Resistência Elemental',
        shortTitle: 'Elemento', count: 1,
        subtitle: 'Resistência 10 ao elemento do seu ancestral.',
        options: ['Fogo', 'Frio', 'Eletricidade', 'Ácido'].map(function (name) {
          return { name: name, desc: 'Resistência 10 a ' + name.toLowerCase() + '.' };
        }) });
      out.push({ key: 'raceWishSpell', title: 'Desejos — magia (se não conjura)',
        shortTitle: 'Magia do desejo', count: 1, min: 0, required: false,
        subtitle: 'Só precisa se sua classe não concede magias: aprenda 1 de 1º círculo.',
        options: t20SpellOptions(1) });
    }
    if (raceName === 'Sílfide') {
      out.push({ key: 'raceSpells', title: 'Magia das Fadas',
        shortTitle: 'Magias feéricas', count: 2,
        subtitle: 'Duas magias arcanas, atributo-chave Carisma, pagando o PM normal.',
        options: ['Criar Ilusão', 'Enfeitiçar', 'Luz', 'Sono'].map(function (name) {
          return { name: name, desc: 'Magia feérica da sílfide.' };
        }) });
    }
    if (raceName === 'Golem') {
      out.push(customChoice('raceChassis', 'Chassi',
        'O corpo do golem define função e números finos no livro.',
        ['Barro', 'Ferro', 'Pedra', 'Madeira', 'Bronze'], 1));
      out.push(customChoice('raceSizeChoice', 'Tamanho',
        'O tamanho construído do golem.', ['Pequeno', 'Médio', 'Grande'], 1));
      out.push(customChoice('raceEnergySource', 'Fonte de Energia',
        'O que mantém o golem funcionando.',
        ['Elemental', 'Mágica', 'Mecânica', 'Alquímica'], 1));
      out.push(customChoice('racePurpose', 'Propósito de Criação',
        'Para que o golem foi criado.', ['Trabalho', 'Guerra', 'Guarda',
          'Companhia', 'Estudo'], 1));
    }
    if (raceName === 'Duende') {
      out.push(customChoice('raceNature', 'Natureza',
        'A natureza feérica do duende.', ['Primavera', 'Verão', 'Outono',
          'Inverno', 'Floresta', 'Rio'], 1));
      out.push(customChoice('raceSizeChoice', 'Tamanho',
        'O tamanho do duende.', ['Minúsculo', 'Pequeno', 'Médio'], 1));
      out.push(customChoice('raceGifts', 'Dons',
        'Os dons/presentes de magia e caos (anote os escolhidos).',
        [], 2));
      out.push(customChoice('raceTabu', 'Tabu',
        'A proibição que o duende não pode quebrar.',
        [], 1));
    }
    if (raceName === 'Kobolds') {
      out.push(customChoice('raceBandTalents', 'Talentos do Bando',
        'O que o bando sabe fazer junto (anote conforme o livro).',
        [], 1));
    }
    // Fallback extensível: habilidade que manda escolher e ainda não
    // tem aba própria vira escolha anotável, nunca some no texto.
    var covered = out.length > (attr ? 1 : 0);
    if (!covered) {
      (race.abilities || []).forEach(function (ability, i) {
        var text = String(ability);
        if (!/escolha|à escolha|opção/i.test(text)) return;
        var name = text.split(':')[0].trim() || ('Escolha ' + (i + 1));
        out.push(customChoice('raceAbility' + i, name, text, [], 1));
      });
    }
    return out.concat(registered('t20', 'race', raceName, ctx));
  }
  function t20ValidateRace(raceName) {
    return function (values) {
      if (raceName === 'Humano') {
        var total = arr(values.raceSkills).length + arr(values.racePower).length;
        if (total !== 2) return 'Versátil: perícias + poder precisam somar 2.';
      }
      if (raceName === 'Osteon') {
        var memory = arr(values.raceMemorySkill).length +
          arr(values.raceMemoryPower).length;
        if (memory !== 1) return 'Memória Póstuma: escolha 1 perícia OU 1 poder.';
      }
      return '';
    };
  }
  function t20SpellSchedule(className, level) {
    if (['Arcanista', 'Clérigo', 'Frade'].includes(className)) {
      return { count: level + 2,
        circle: level >= 17 ? 5 : level >= 13 ? 4 : level >= 9 ? 3 :
          level >= 5 ? 2 : 1,
        types: className === 'Arcanista' ? ['arcana'] : ['divina'] };
    }
    if (['Bardo', 'Druida'].includes(className)) {
      return { count: 2 + Math.floor(level / 2),
        circle: level >= 14 ? 4 : level >= 10 ? 3 : level >= 6 ? 2 : 1,
        types: className === 'Bardo' ? ['arcana'] : ['divina'] };
    }
    return null;
  }
  function t20ClassChoices(className, ctx) {
    ctx = ctx || {};
    var cls = t20Class(className);
    var level = Math.max(1, Math.min(20, ctx.level || 1));
    var out = [];
    if (!cls) return registered('t20', 'class', className, ctx);
    if (cls.fixedChoice && cls.fixedChoice.length) {
      out.push({ key: 'classFixedSkill', title: 'Perícia fixa à escolha',
        shortTitle: 'Perícia fixa', count: 1,
        options: cls.fixedChoice.map(function (name) {
          return { name: name, desc: 'Perícia treinada fixa da classe.' };
        }) });
    }
    if (cls.choose) {
      out.push({ key: 'classSkills', title: 'Perícias da classe',
        shortTitle: 'Perícias', count: cls.choose,
        subtitle: 'Fixas já entram: ' + (cls.fixed || []).join(', ') +
          '. Inteligência positiva pode dar perícias extras na criação.',
        options: (cls.list || []).map(function (name) {
          return { name: name, desc: 'Perícia treinada da lista da classe.' };
        }) });
    }
    if (className === 'Arcanista') {
      out.push({ key: 'classPath', title: 'Caminho do Arcanista',
        shortTitle: 'Caminho', count: 1,
        subtitle: 'Define como você conjura e o atributo-chave.',
        options: [
          { name: 'Bruxo', desc: 'Conjura por um foco; atributo-chave Inteligência. Sem o foco, Misticismo CD 20 + custo em PM.' },
          { name: 'Feiticeiro', desc: 'Magia no sangue/linhagem; atributo-chave Carisma.' },
          { name: 'Mago', desc: 'Estuda um grimório; atributo-chave Inteligência.' }
        ] });
    }
    if (className === 'Bardo' || className === 'Druida') {
      out.push({ key: 'classSchools', title: 'Escolas de magia',
        shortTitle: 'Escolas', count: 3,
        subtitle: 'Você conjura magias de 3 escolas à escolha.',
        options: ['abjuração', 'conjuração', 'encantamento', 'evocação',
          'ilusão', 'necromancia', 'transmutação'].map(function (name) {
          return { name: name, desc: 'Escola de ' + name + '.' };
        }) });
    }
    if (['Clérigo', 'Frade', 'Druida', 'Paladino'].includes(className)) {
      var gods = (t20Data().gods || []).map(function (g) {
        return { name: g.name, desc: g.domain || g.portfolio || 'Divindade de Arton.' };
      });
      if (className === 'Druida') {
        gods = gods.filter(function (g) {
          return ['Allihanna', 'Oceano'].includes(g.name);
        }).concat({ name: 'A própria natureza',
          desc: 'Devoto do equilíbrio natural, sem templo.' });
      }
      if (className === 'Paladino') {
        gods = gods.filter(function (g) {
          return ['Azgher', 'Khalmyr', 'Lena', 'Lin-Wu', 'Marah',
            'Tanna-Toh', 'Thyatis', 'Valkaria'].includes(g.name);
        });
      }
      out.push({ key: 'classDeity', title: 'Divindade / devoção',
        shortTitle: 'Divindade', count: 1,
        subtitle: 'Obrigações e poderes concedidos vêm daqui.',
        options: gods });
      out.push(customChoice('classGrantedPowers', 'Poderes concedidos',
        'Anote os poderes concedidos pela divindade escolhida.',
        [], className === 'Paladino' ? 1 : 2));
    }
    if (className === 'Inventor') {
      out.push(customChoice('classPrototype', 'Protótipo',
        'Um item superior ou 10 itens alquímicos, até T$ 500 no total.',
        ['Item superior', '10 itens alquímicos'], 1));
    }
    if (className === 'Treinador') {
      out.push(customChoice('classPartner', 'Melhor amigo',
        'O parceiro animal que evolui com você.',
        ['Cão', 'Cavalo', 'Pônei', 'Trobo', 'Lobo', 'Falcão'], 1));
    }
    if (className.indexOf('Ginete') === 0) {
      out.push(customChoice('classMount', 'Montaria',
        'Sua montaria é seu melhor amigo e começa com 2 truques.',
        ['Cavalo', 'Pônei', 'Trobo', 'Lobo gigante'], 1));
      out.push(customChoice('classMountTricks', 'Truques da montaria',
        'Os 2 truques iniciais da montaria.', [], 2));
    }
    if (ctx.includeProgression !== false && level >= 2) {
      out.push({ key: 'classPowers', title: 'Poderes de classe até o ' +
          level + 'º nível', shortTitle: 'Poderes de classe',
        count: level - 1, search: true,
        subtitle: 'Um poder por nível a partir do 2º, separados por categoria. Confira pré-requisitos e a lista da classe com o mestre.',
        options: t20PowerOptions(null, ctx.excludePowers || []) });
    }
    var schedule = t20SpellSchedule(className, level);
    if (ctx.includeSpells && schedule) {
      out.push({ key: 'classSpells', title: 'Magias conhecidas',
        shortTitle: 'Magias', count: schedule.count, min: 0,
        required: false, search: true,
        subtitle: 'Até o ' + schedule.circle + 'º círculo neste nível. Pode completar depois na ficha.',
        spellMeta: { circle: schedule.circle, types: schedule.types,
          exclude: ctx.excludeSpells || [] },
        options: t20SpellOptions(schedule.circle, schedule.types,
          ctx.schools || [], ctx.excludeSpells || []) });
    }
    return out.concat(registered('t20', 'class', className, ctx));
  }
  function t20OriginChoices(originName, ctx) {
    ctx = ctx || {};
    var origin = t20Origin(originName);
    if (!origin || !originName) return [];
    var benefits = (origin.benefits || []).map(function (b) {
      return typeof b === 'string' ? b : (b.name || '');
    }).filter(Boolean);
    var notes = origin.benefitNotes || [];
    var out = [];
    if (originName === 'Amnésico') {
      out.push(customChoice('originBenefits', 'Lembranças Graduais',
        'Exceção: o mestre escolhe 1 perícia e 1 poder, revelados aos poucos. Anote quando souber.',
        benefits, 1, 0));
    } else if (benefits.length >= 2) {
      out.push({ key: 'originBenefits', title: 'Benefícios da origem',
        shortTitle: 'Benefícios', count: 2,
        subtitle: 'Escolha 2 benefícios. Itens iniciais não contam: ' +
          (origin.items || 'conforme a origem') + '.',
        options: benefits.map(function (name) {
          var note = notes.find(function (n) {
            return fold(n).startsWith(fold(name.replace(/^Poder:\s*/, '')));
          });
          return { name: name, desc: note || (/treinada$/i.test(name)
            ? 'Perícia treinada.' : 'Poder da origem.') };
        }) });
    } else {
      out.push(customChoice('originBenefits', 'Benefícios da origem',
        'Escolha 2 benefícios (perícias e/ou poderes) conforme o livro/mestre. Itens: ' +
          (origin.items || 'conforme a origem') + '.',
        benefits, 2));
    }
    return out.concat(registered('t20', 'origin', originName, ctx));
  }
  function t20LevelChoices(className, level, ctx) {
    ctx = ctx || {};
    var out = [];
    if (level >= 2) {
      out.push({ key: 'classPower' + level,
        title: 'Poder de ' + className + ' — ' + level + 'º nível',
        shortTitle: 'Poder do nível', count: 1, search: true,
        subtitle: 'Um poder da lista da classe (ou geral no lugar), separado por categoria.',
        options: t20PowerOptions(null, ctx.excludePowers || []) });
    }
    var now = t20SpellSchedule(className, level);
    var before = t20SpellSchedule(className, level - 1);
    if (now && (!before || now.count > before.count)) {
      out.push({ key: 'classSpell' + level, title: 'Magia nova',
        shortTitle: 'Magia nova', count: now.count - (before ? before.count : 0),
        min: 0, required: false, search: true,
        subtitle: 'Até o ' + now.circle + 'º círculo. Pode completar depois na ficha.',
        options: t20SpellOptions(now.circle, now.types, ctx.schools || [],
          ctx.excludeSpells || []) });
    }
    return out.concat(registered('t20', 'classLevel',
      className + ':' + level, ctx));
  }

  var api = {
    open: open, close: function () { close(false); },
    register: register, pending: pending, isComplete: isComplete,
    POWER_CATEGORIES: POWER_CATEGORIES,
    powerCategory: powerCategory,
    powerCategoryInfo: powerCategoryInfo,
    powerCategoryLabel: powerCategoryLabel,
    groupPowers: groupPowers,
    t20PowerOptions: t20PowerOptions,
    t20SpellOptions: t20SpellOptions,
    dndSpeciesChoices: dndSpeciesChoices,
    dndClassChoices: dndClassChoices,
    dndLevelChoices: dndLevelChoices,
    t20RaceChoices: t20RaceChoices,
    t20ValidateRace: t20ValidateRace,
    t20ClassChoices: t20ClassChoices,
    t20OriginChoices: t20OriginChoices,
    t20LevelChoices: t20LevelChoices,
    t20SpellSchedule: t20SpellSchedule
  };
  root.CODEX_CHOICES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
