// CODEX — Leva 3 (cliente): 🧪 Oficina com Homebrew, 🌐 Comunidade
// de homebrew (publicar é escolha do criador; busca, pegar cópia com
// crédito ou usar direto na guiada), Multiclasse e ficha de Ordem
// Paranormal. Arquivo autossuficiente: injeta a aba, a seção e o
// próprio CSS (prefixo .l3-), sem tocar em app.js/index.
// Servidor (contrato): /api/homebrew (+ /community, /publish, /copy),
// /api/ordem, /api/ordem/roll e
// a rota normal /api/characters/update para multiclasse/resistências.
(function () {
  'use strict';

  // ---------- acesso defensivo aos globais do app.js ----------
  function gChars() { try { return Array.isArray(characters) ? characters : []; } catch (e) { return []; } }
  function gCamps() { try { return Array.isArray(campaigns) ? campaigns : []; } catch (e) { return []; } }
  function gCurrent() { try { return current || null; } catch (e) { return null; } }
  function gMe() { try { return me || null; } catch (e) { return null; } }
  function gActiveCamp() { try { return activeCampaign || null; } catch (e) { return null; } }
  // esc() do app.js é const lexical; aqui uso escape próprio (E) pra
  // não depender da ordem de carga dos scripts.
  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function apiCall(path, body) {
    if (typeof api === 'function') return api(path, body);
    return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || 'Erro ' + r.status); return d; }); });
  }
  function el(id) { return document.getElementById(id); }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function myCamps() {
    return gCamps().filter(function (c) {
      return c && c.id != null && c.status !== 'pending' && c.status !== 'requested';
    });
  }
  function campName(id) {
    var c = gCamps().find(function (x) { return String(x.id) === String(id); });
    return c ? c.name : ('campanha ' + id);
  }

  // ---------- estado ----------
  var S = {
    view: 'homebrew',           // homebrew | community | multi | ordem
    msg: '', msgKind: 'ok',
    hbItems: [], hbLoaded: false, hbErr: '', hbKind: '', hbSearch: '', hbMineOnly: false,
    hbLimit: 10, hbCounts: null, // limite por categoria (servidor confirma)
    hbDraft: null,              // formulário homebrew aberto
    comItems: [], comLoaded: false, comErr: '', comKind: '', comSearch: '',
    targetCharId: null,         // ficha alvo do "＋ ficha"
    mcCharId: null, mcDraft: null, mcDirty: false,
    ordemSheets: [], ordemLoaded: false, ordemErr: '',
    ordemId: null, ordemDraft: null, ordemSaveState: '', lastRoll: null,
  };
  var ordemSaveTimer = null;
  var comSearchTimer = null;

  function setMsg(text, kind) { S.msg = text || ''; S.msgKind = kind || 'ok'; }
  function fail(e) { setMsg(e && e.message ? e.message : String(e), 'err'); render(); }

  // ---------- CSS próprio (temas via variáveis do site) ----------
  var CSS = [
    '.tabs button.l3-tabbtn{background:var(--teal)}',
    '.tabs button.l3-tabbtn.on{background:var(--yellow);color:var(--ink)}',
    '.l3-wrap{max-width:1100px;margin:0 auto}',
    '.l3-subtabs{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 12px}',
    '.l3-subtabs button{opacity:.65}',
    '.l3-subtabs button.on{opacity:1;background:var(--yellow);color:var(--ink)}',
    '.l3-msg{border:3px solid var(--ink);border-radius:6px;padding:9px 12px;margin:10px 0;font-weight:700;background:var(--yellow-soft);color:var(--ink)}',
    '.l3-msg.err{background:var(--red);color:#fff}',
    'html[data-theme="neon"] .l3-msg.err{color:#14001f}',
    '.l3-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}',
    '.l3-card{background:var(--panel);color:var(--ink);border:3px solid var(--ink);border-radius:6px;box-shadow:var(--shadow-sm);padding:12px}',
    '.l3-card h3{margin:0 0 4px}',
    '.l3-badge{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border:2px solid var(--ink);border-radius:999px;padding:0 8px;margin:0 4px 4px 0;background:var(--yellow-soft);color:var(--ink)}',
    '.l3-badge.mine{background:var(--green);color:#fff}',
    'html[data-theme="neon"] .l3-badge.mine{color:#03140a}',
    '.l3-badge.full{background:var(--red);color:#fff}',
    '.l3-badge.community{background:var(--blue);color:#fff}',
    'html[data-theme="neon"] .l3-badge.community{color:#031018}',
    'html[data-theme="neon"] .l3-badge.full{color:#14001f}',
    '.l3-counters{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin:8px 0 0}',
    '.l3-counters .l3-badge{margin-bottom:0;font-size:12px;padding:2px 10px}',
    '.l3-desc{white-space:pre-wrap;overflow-wrap:break-word;margin:6px 0}',
    '.l3-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
    '.l3-row>*{min-width:0}',
    '.l3-grow{flex:1}',
    '.l3-form{background:var(--panel);color:var(--ink);border:3px solid var(--ink);border-radius:6px;box-shadow:var(--shadow-sm);padding:14px;margin:12px 0}',
    '.l3-cols{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}',
    '.l3-wrap input,.l3-wrap select,.l3-wrap textarea{background:var(--panel);color:var(--ink)}',
    '.l3-check{display:flex;gap:8px;align-items:center;font-weight:700;padding:6px 0;text-transform:none;letter-spacing:0}',
    '.l3-check input{width:auto;flex:none}',
    '.l3-chip{display:inline-flex;gap:6px;align-items:center;border:2px solid var(--ink);border-radius:999px;padding:2px 6px 2px 10px;margin:0 6px 6px 0;font-weight:700;background:var(--yellow-soft);color:var(--ink)}',
    '.l3-chip button{padding:0 7px;font-size:14px;box-shadow:none;border-width:2px}',
    '.l3-bigroll{text-align:center;border:4px solid var(--ink);border-radius:8px;background:var(--yellow);color:var(--ink);box-shadow:var(--shadow);padding:14px;margin:12px 0}',
    'html[data-theme="neon"] .l3-bigroll{color:#031018}',
    '.l3-bigroll .l3-total{font-size:76px;line-height:1;font-weight:800}',
    '.l3-bigroll .l3-dice{font-weight:700}',
    '.l3-die{display:inline-block;border:3px solid var(--ink);border-radius:6px;background:var(--panel);color:var(--ink);min-width:38px;padding:4px 6px;margin:2px;font-size:20px;font-weight:800}',
    '.l3-die.kept{background:var(--green);color:#fff;transform:rotate(-2deg) scale(1.12)}',
    'html[data-theme="neon"] .l3-die.kept{color:#03140a}',
    '.l3-attrs{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(104px,1fr))}',
    '.l3-attr{text-align:center;border:3px solid var(--ink);border-radius:6px;background:var(--panel);color:var(--ink);box-shadow:var(--shadow-sm);padding:10px 6px}',
    '.l3-attr b{font-size:34px;line-height:1.1;display:block}',
    '.l3-attr .l3-attr-name{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.08em}',
    '.l3-meter{border:3px solid var(--ink);border-radius:6px;background:var(--panel);color:var(--ink);padding:10px;box-shadow:var(--shadow-sm)}',
    '.l3-bar{height:14px;border:2px solid var(--ink);border-radius:999px;overflow:hidden;background:var(--paper);margin:6px 0}',
    '.l3-bar>i{display:block;height:100%;transition:width .25s}',
    '.l3-bar.hp>i{background:var(--red)}',
    '.l3-bar.pe>i{background:var(--purple)}',
    '.l3-bar.san>i{background:var(--blue)}',
    '.l3-meter .l3-cur{font-size:26px;font-weight:800}',
    '.l3-step{display:flex;gap:6px;align-items:center}',
    '.l3-step input{width:74px;text-align:center}',
    '.l3-skill{display:flex;gap:8px;align-items:center;width:100%;text-align:left;text-transform:none;letter-spacing:0;background:var(--panel);color:var(--ink);margin:5px 0;padding:8px 10px}',
    '.l3-skill:hover{filter:none;background:var(--yellow-soft)}',
    '.l3-skill .l3-skill-name{flex:1;font-weight:800;font-size:17px;overflow-wrap:break-word}',
    '.l3-skill .l3-skill-attr{font-size:12px;font-weight:800;opacity:.75}',
    '.l3-degree{flex:none;border:2px solid var(--ink);border-radius:999px;padding:2px 10px;font-weight:800;background:var(--paper);color:var(--ink);cursor:pointer;font-size:14px;box-shadow:none;text-transform:none;letter-spacing:0}',
    '.l3-degree.d5{background:var(--teal);color:#fff}',
    '.l3-degree.d10{background:var(--blue);color:#fff}',
    '.l3-degree.d15{background:var(--purple);color:#fff}',
    '.l3-line{display:flex;gap:8px;align-items:center;border:3px solid var(--ink);border-radius:6px;background:var(--panel);color:var(--ink);padding:8px 10px;margin:6px 0;box-shadow:3px 3px 0 rgba(0,0,0,.35)}',
    '.l3-line .l3-grow{overflow-wrap:break-word}',
    '.l3-summary{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}',
    '.l3-summary .l3-stat{border:3px solid var(--ink);border-radius:6px;background:var(--yellow-soft);color:var(--ink);padding:8px 14px;text-align:center;box-shadow:var(--shadow-sm)}',
    '.l3-summary .l3-stat b{font-size:26px;display:block;line-height:1.1}',
    '.l3-summary .l3-stat span{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.06em}',
    '.l3-sheetbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;border:3px dashed var(--teal);border-radius:6px;padding:8px 10px;margin:10px 0;background:var(--panel);color:var(--ink)}',
    '.l3-save-state{font-size:13px;font-weight:700;opacity:.8}',
    '@media (max-width:640px){.l3-bigroll .l3-total{font-size:60px}.l3-grid{grid-template-columns:1fr}.l3-attrs{grid-template-columns:repeat(3,1fr)}.l3-cols{grid-template-columns:1fr 1fr}}',
  ].join('\n');

  // ---------- constantes de regras ----------
  var HB_KINDS = { spell: '✨ Magia', item: '🎒 Item', feat: '⭐ Talento', 'class': '🧬 Classe', species: '🧝 Raça/Espécie' };
  var HB_KIND_PLURAL = { spell: '✨ Magias', item: '🎒 Itens', feat: '⭐ Talentos', 'class': '🧬 Classes', species: '🧝 Raças/Espécies' };
  var HB_KIND_SINGULAR = { spell: 'magia', item: 'item', feat: 'talento', 'class': 'classe', species: 'raça/espécie' };
  function hbCounts() {
    // Contadores do servidor (só os meus); sem eles, conta da lista.
    var counts = {};
    Object.keys(HB_KINDS).forEach(function (k) { counts[k] = 0; });
    if (S.hbCounts) {
      Object.keys(HB_KINDS).forEach(function (k) { counts[k] = num(S.hbCounts[k], 0); });
      return counts;
    }
    S.hbItems.forEach(function (it) { if (it.mine && counts[it.kind] != null) counts[it.kind]++; });
    return counts;
  }
  function hbCount(kind) { return hbCounts()[kind] || 0; }
  function hbFull(kind) { return hbCount(kind) >= S.hbLimit; }
  function hbLimitMsg(kind) {
    var masc = kind === 'item' || kind === 'feat';
    return 'Limite de ' + S.hbLimit + ' ' + HB_KIND_PLURAL[kind].replace(/^\S+\s/, '').toLowerCase() +
      ' homebrew por conta atingido (você já tem ' + hbCount(kind) + '). Apague ' +
      (masc ? 'um ' : 'uma ') + HB_KIND_SINGULAR[kind] + ' pra criar ' + (masc ? 'outro.' : 'outra.');
  }
  // Novo (ou mover de categoria) só entra abaixo do limite; editar
  // mantendo a categoria é sempre permitido, mesmo acima dele.
  function hbBlocked(draft) {
    if (!draft) return false;
    if (draft.id) {
      var existing = S.hbItems.find(function (x) { return String(x.id) === String(draft.id); });
      if (existing && existing.kind === draft.kind) return false;
    }
    return hbFull(draft.kind);
  }
  function hbCountersHtml() {
    if (!S.hbLoaded) return '<p class="muted" style="margin:8px 0 0">Carregando seus contadores...</p>';
    if (S.hbErr) return '';
    var counts = hbCounts();
    return '<div class="l3-counters" aria-label="Seus homebrews por categoria">' +
      '<span class="muted"><b>Seus homebrews</b> (limite de ' + S.hbLimit + ' por categoria):</span>' +
      Object.keys(HB_KINDS).map(function (k) {
        var full = counts[k] >= S.hbLimit;
        return '<span class="l3-badge' + (full ? ' full' : '') + '">' + HB_KIND_PLURAL[k] +
          ' ' + counts[k] + '/' + S.hbLimit + (full ? ' · cheio' : '') + '</span>';
      }).join('') + '</div>';
  }
  var STD_CLASSES = ['Artífice', 'Bárbaro', 'Bardo', 'Bruxo', 'Clérigo', 'Druida', 'Feiticeiro',
    'Guerreiro', 'Ladino', 'Mago', 'Monge', 'Paladino', 'Patrulheiro'];
  var CASTER = { 'Bardo': 'full', 'Clérigo': 'full', 'Druida': 'full', 'Feiticeiro': 'full', 'Mago': 'full',
    'Paladino': 'half', 'Patrulheiro': 'half', 'Artífice': 'half', 'Bruxo': 'pact' };
  var CASTER_LABEL = { none: 'Não conjurador', full: 'Conjurador completo', half: 'Meio conjurador',
    third: 'Terço conjurador', pact: 'Magia de pacto (Bruxo)' };
  // Espaços por nível de conjurador efetivo (1..20), círculos 1..9.
  var SLOT_TABLE = [
    [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2],
    [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
  var PACT_TABLE = [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5],
    [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]];
  var DAMAGE_TYPES = ['Ácido', 'Concussão', 'Cortante', 'Elétrico', 'Energético', 'Fogo', 'Frio',
    'Necrótico', 'Perfurante', 'Psíquico', 'Radiante', 'Trovejante', 'Veneno'];

  var ORDEM_ATTRS = ['AGI', 'FOR', 'INT', 'PRE', 'VIG'];
  var ORDEM_ATTR_NAMES = { AGI: 'Agilidade', FOR: 'Força', INT: 'Intelecto', PRE: 'Presença', VIG: 'Vigor' };
  var ORDEM_SKILLS = [
    ['Acrobacia', 'AGI'], ['Adestramento', 'PRE'], ['Artes', 'PRE'], ['Atletismo', 'FOR'],
    ['Atualidades', 'INT'], ['Ciências', 'INT'], ['Crime', 'AGI'], ['Diplomacia', 'PRE'],
    ['Enganação', 'PRE'], ['Fortitude', 'VIG'], ['Furtividade', 'AGI'], ['Iniciativa', 'AGI'],
    ['Intimidação', 'PRE'], ['Intuição', 'PRE'], ['Investigação', 'INT'], ['Luta', 'FOR'],
    ['Medicina', 'INT'], ['Ocultismo', 'INT'], ['Percepção', 'PRE'], ['Pilotagem', 'AGI'],
    ['Pontaria', 'AGI'], ['Profissão', 'INT'], ['Reflexos', 'AGI'], ['Religião', 'PRE'],
    ['Sobrevivência', 'INT'], ['Tática', 'INT'], ['Tecnologia', 'INT'], ['Vontade', 'PRE']];
  var DEGREE_LABEL = { 0: 'destreinado', 5: 'treinado +5', 10: 'veterano +10', 15: 'expert +15' };

  function casterKindOf(cls) {
    if (!cls || !cls.name) return 'none';
    if (CASTER[cls.name]) return CASTER[cls.name];
    var sub = String(cls.subclass || '').toLowerCase();
    if (cls.name === 'Guerreiro' && /cavaleiro m[ií]stico|eldritch/.test(sub)) return 'third';
    if (cls.name === 'Ladino' && /trapaceiro arcano|arcane trickster/.test(sub)) return 'third';
    var hb = S.hbItems.find(function (i) { return i.kind === 'class' && i.name === cls.name; });
    if (hb && hb.data && CASTER_LABEL[hb.data.caster]) return hb.data.caster;
    return 'none';
  }
  function mcMath(classes) {
    var total = 0, effective = 0, pactLevel = 0;
    (classes || []).forEach(function (c) {
      var lvl = clamp(num(c.level, 0), 0, 20);
      total += lvl;
      var kind = casterKindOf(c);
      if (kind === 'full') effective += lvl;
      else if (kind === 'half') effective += Math.floor(lvl / 2);
      else if (kind === 'third') effective += Math.floor(lvl / 3);
      else if (kind === 'pact') pactLevel += lvl;
    });
    effective = clamp(effective, 0, 20);
    return {
      total: total,
      prof: total > 0 ? 2 + Math.floor((Math.min(total, 20) - 1) / 4) : 2,
      effective: effective,
      slots: effective > 0 ? SLOT_TABLE[effective - 1] : [],
      pact: pactLevel > 0 ? PACT_TABLE[clamp(pactLevel, 1, 20) - 1] : null,
      pactLevel: pactLevel,
    };
  }

  // ---------- carregamento ----------
  function loadHomebrew() {
    var apply = function (r) {
      S.hbItems = Array.isArray(r.items) ? r.items : [];
      if (num(r.limit, 0) > 0) S.hbLimit = num(r.limit, S.hbLimit);
      S.hbCounts = r.counts && typeof r.counts === 'object' ? r.counts : null;
      S.hbLoaded = true; S.hbErr = '';
    };
    return apiCall('/api/homebrew').then(apply).catch(function (e) {
      // Alguns servidores podem exigir campaignId: tenta a ativa uma vez.
      var ac = gActiveCamp();
      if (!ac) { S.hbErr = e.message; S.hbLoaded = true; return; }
      return apiCall('/api/homebrew?campaignId=' + encodeURIComponent(ac)).then(apply)
        .catch(function (e2) { S.hbErr = e2.message; S.hbLoaded = true; });
    });
  }
  function loadCommunity() {
    var qs = '?q=' + encodeURIComponent(S.comSearch || '') +
      (S.comKind ? '&kind=' + encodeURIComponent(S.comKind) : '');
    return apiCall('/api/homebrew/community' + qs).then(function (r) {
      S.comItems = Array.isArray(r.items) ? r.items : [];
      if (num(r.limit, 0) > 0) S.hbLimit = num(r.limit, S.hbLimit);
      if (r.counts && typeof r.counts === 'object') S.hbCounts = r.counts;
      S.comLoaded = true; S.comErr = '';
    }).catch(function (e) {
      S.comErr = e && e.message ? e.message : String(e);
      S.comLoaded = true;
    });
  }
  function loadOrdem() {
    return apiCall('/api/ordem').then(function (r) {
      S.ordemSheets = Array.isArray(r.sheets) ? r.sheets : [];
      S.ordemLoaded = true; S.ordemErr = '';
    }).catch(function (e) { S.ordemErr = e.message; S.ordemLoaded = true; });
  }
  function openOficina(view) {
    if (view) S.view = view;
    var btn = el('l3TabBtn');
    if (btn) btn.click();
  }

  // ---------- render geral ----------
  function render() {
    var host = el('l3Root');
    if (!host) return;
    var subtabs = [['homebrew', '🧪 Homebrew'], ['community', '🌐 Comunidade'], ['multi', '⚔️ Multiclasse'], ['ordem', '👁️ Ordem Paranormal']]
      .map(function (t) {
        return '<button type="button" class="' + (S.view === t[0] ? 'on' : '') +
          '" data-l3="view" data-view="' + t[0] + '">' + t[1] + '</button>';
      }).join('');
    var body = !gMe()
      ? '<p class="muted">Entre na sua conta pra usar a Oficina.</p>'
      : S.view === 'homebrew' ? homebrewHtml()
      : S.view === 'community' ? communityHtml()
      : S.view === 'multi' ? multiHtml()
      : ordemHtml();
    host.innerHTML = '<div class="card"><h2>🧪 Oficina</h2>' +
      '<p class="muted">Crie homebrew, publique na comunidade se quiser, monte multiclasse e jogue Ordem Paranormal — tudo salvo na sua conta.</p>' +
      '<div class="l3-subtabs" role="tablist" aria-label="Oficina">' + subtabs + '</div>' +
      (S.msg ? '<div class="l3-msg ' + (S.msgKind === 'err' ? 'err' : '') + '" role="status">' + E(S.msg) + '</div>' : '') +
      body + '</div>';
  }

  // ================= HOMEBREW =================
  function hbSummary(it) {
    var d = it.data || {}, parts = [];
    if (it.kind === 'spell') {
      parts.push(num(d.level, 0) === 0 ? 'Truque' : d.level + 'º círculo');
      if (d.school) parts.push(d.school);
      if (d.damage) parts.push('dano ' + d.damage);
      if (d.castingTime) parts.push(d.castingTime);
      if (d.range) parts.push('alcance ' + d.range);
      if (d.duration) parts.push('duração ' + d.duration);
    } else if (it.kind === 'item') {
      if (num(d.weightKg, 0)) parts.push(String(d.weightKg).replace('.', ',') + ' kg');
      if (d.price) parts.push(d.price);
      if (d.rarity) parts.push(d.rarity);
    } else if (it.kind === 'feat') {
      if (d.prerequisite) parts.push('pré-requisito: ' + d.prerequisite);
      if (d.category) parts.push(d.category);
    } else if (it.kind === 'species') {
      if (d.size) parts.push('tamanho ' + d.size);
      if (d.speed) parts.push('deslocamento ' + d.speed);
      if (d.darkvision) parts.push('visão no escuro ' + d.darkvision);
      if (d.lineage) parts.push('linhagem: ' + d.lineage);
    } else if (it.kind === 'class') {
      if (d.hitDie) parts.push('dado de vida d' + d.hitDie);
      if (d.ability) parts.push('atributo: ' + d.ability);
      parts.push(CASTER_LABEL[d.caster] || CASTER_LABEL.none);
    }
    return parts.join(' · ');
  }
  function targetChar() {
    var chars = gChars();
    var id = S.targetCharId != null ? S.targetCharId : (gCurrent() ? gCurrent().id : null);
    return chars.find(function (c) { return String(c.id) === String(id); }) || chars[0] || null;
  }
  function homebrewHtml() {
    var chars = gChars(), tc = targetChar();
    var kindTabs = [['', 'Tudo'], ['spell', '✨ Magias'], ['item', '🎒 Itens'], ['feat', '⭐ Talentos'], ['class', '🧬 Classes'], ['species', '🧝 Raças/Espécies']]
      .map(function (t) {
        return '<button type="button" class="small' + (S.hbKind === t[0] ? '' : ' ghost') +
          '" data-l3="hb-kind" data-kind="' + t[0] + '">' + t[1] + '</button>';
      }).join(' ');
    var allFull = S.hbLoaded && !S.hbErr &&
      Object.keys(HB_KINDS).every(function (k) { return hbFull(k); });
    var head = '<div class="l3-row">' + kindTabs + '</div>' + hbCountersHtml() +
      '<div class="l3-row" style="margin:10px 0">' +
      '<input class="l3-grow" id="l3HbSearch" type="search" placeholder="Buscar homebrew..." value="' + E(S.hbSearch) + '" autocomplete="off">' +
      '<label class="l3-check"><input type="checkbox" id="l3HbMine" ' + (S.hbMineOnly ? 'checked' : '') + '> só meus</label>' +
      '<button type="button" data-l3="hb-new"' + (allFull ? ' disabled title="Todas as categorias estão no limite de ' + S.hbLimit + '"' : '') + '>＋ Criar homebrew</button></div>' +
      (allFull ? '<p class="err">Todas as categorias estão no limite de ' + S.hbLimit +
        ' por conta. Apague algum homebrew pra criar outro — os que você já tem continuam seus.</p>' : '') +
      '<div class="l3-row"><label style="margin:0">Ficha alvo do “＋ ficha”:</label>' +
      (chars.length
        ? '<select id="l3Target" style="max-width:280px">' + chars.map(function (c) {
            return '<option value="' + E(c.id) + '"' + (tc && String(tc.id) === String(c.id) ? ' selected' : '') + '>' +
              E(c.name) + ' (' + E(c.className || '') + ' ' + E(c.level || 1) + ')</option>';
          }).join('') + '</select>' +
          (gCurrent() ? '<span class="muted">ficha aberta: <b>' + E(gCurrent().name) + '</b></span>' : '')
        : '<span class="muted">nenhum personagem ainda — crie um em Personagens.</span>') +
      '</div>';
    return head + (S.hbDraft ? hbFormHtml() : '') +
      '<div id="l3HbList">' + hbListHtml() + '</div>';
  }
  function hbListHtml() {
    if (!S.hbLoaded) return '<p class="muted">Carregando homebrew...</p>';
    if (S.hbErr) return '<p class="err">Não consegui carregar o homebrew: ' + E(S.hbErr) + '</p>' +
      '<button type="button" class="small ghost" data-l3="hb-reload">Tentar de novo</button>';
    var q = S.hbSearch.trim().toLowerCase();
    var items = S.hbItems.filter(function (it) {
      if (S.hbKind && it.kind !== S.hbKind) return false;
      if (S.hbMineOnly && !it.mine) return false;
      if (q && (String(it.name || '') + ' ' + String(it.description || '') + ' ' + hbSummary(it)).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (!items.length) return '<p class="muted">Nada por aqui ainda. Crie o primeiro com “＋ Criar homebrew” ou peça pro mestre compartilhar com a campanha.</p>';
    return '<div class="l3-grid" style="margin-top:12px">' + items.map(function (it) {
      var shared = (it.campaignIds || []).map(campName);
      return '<div class="l3-card"><h3>' + E(it.name) + '</h3>' +
        '<span class="l3-badge">' + E(HB_KINDS[it.kind] || it.kind) + '</span>' +
        (it.mine ? '<span class="l3-badge mine">meu</span>'
          : '<span class="l3-badge">de ' + (window.nickHtml ? nickHtml(it.ownerName || 'outro jogador', it.ownerNickStyle) : E(it.ownerName || 'outro jogador')) + '</span>') +
        (it.published ? '<span class="l3-badge community">🌐 na comunidade</span>' : '') +
        (it.creditName ? '<span class="l3-badge">crédito: ' + (window.nickHtml ? nickHtml(it.creditName, it.creditNickStyle) : E(it.creditName)) + '</span>' : '') +
        (shared.length ? '<span class="l3-badge">📁 ' + E(shared.join(', ')) + '</span>' : '') +
        (hbSummary(it) ? '<div><b>' + E(hbSummary(it)) + '</b></div>' : '') +
        (it.description ? '<p class="l3-desc">' + E(it.description) + '</p>' : '') +
        (it.kind === 'species' && it.data && it.data.traits
          ? '<p class="l3-desc"><b>Traços:</b> ' + E(it.data.traits) + '</p>' : '') +
        '<div class="l3-row">' +
        (it.kind === 'class'
          ? '<button type="button" class="small" data-l3="hb-to-multi" data-id="' + E(it.id) + '">⚔️ Usar na multiclasse</button>'
          : '<button type="button" class="small" data-l3="hb-add" data-id="' + E(it.id) + '">＋ ficha</button>') +
        (it.mine
          ? '<button type="button" class="small ghost" data-l3="hb-edit" data-id="' + E(it.id) + '">Editar</button>' +
            (it.published
              ? '<button type="button" class="small ghost" data-l3="hb-publish" data-id="' + E(it.id) + '" data-published="0" title="Tirar da comunidade (continua seu, na sua Oficina)">🌐 Despublicar</button>'
              : '<button type="button" class="small ghost" data-l3="hb-publish" data-id="' + E(it.id) + '" data-published="1" title="Jogar na comunidade pra todo mundo encontrar, pegar e usar com seu crédito">🌐 Publicar</button>') +
            '<button type="button" class="small ghost" data-l3="hb-del" data-id="' + E(it.id) + '">Apagar</button>'
          : '') +
        '</div></div>';
    }).join('') + '</div>';
  }
  // ================= COMUNIDADE DE HOMEBREW =================
  // Só aparece o que o criador escolheu publicar. Busca no servidor
  // (nome, descrição, detalhes e criador), filtro por categoria.
  // Quem encontra pode pegar uma cópia pra própria Oficina
  // (respeitando o limite de 10/categoria, com crédito ao criador
  // original) ou usar direto na criação guiada.
  function communityHtml() {
    var kindTabs = [['', 'Tudo'], ['spell', '✨ Magias'], ['item', '🎒 Itens'], ['feat', '⭐ Talentos'], ['class', '🧬 Classes'], ['species', '🧝 Raças/Espécies']]
      .map(function (t) {
        return '<button type="button" class="small' + (S.comKind === t[0] ? '' : ' ghost') +
          '" data-l3="com-kind" data-kind="' + t[0] + '">' + t[1] + '</button>';
      }).join(' ');
    return '<h3 style="margin:0 0 4px">🌐 Comunidade de homebrew</h3>' +
      '<p class="muted" style="margin:0 0 10px">Criações que os jogadores escolheram publicar. ' +
      'Pesquise, pegue uma cópia pra sua Oficina (com crédito ao criador original) ' +
      'ou use direto na criação guiada. Pra publicar as suas, use 🌐 Publicar num homebrew seu ' +
      '— nada entra aqui automaticamente.</p>' +
      '<div class="l3-row">' + kindTabs + '</div>' + hbCountersHtml() +
      '<div class="l3-row" style="margin:10px 0">' +
      '<input class="l3-grow" id="l3ComSearch" type="search" placeholder="Pesquisar na comunidade (nome, efeito, criador...)..." value="' +
      E(S.comSearch) + '" autocomplete="off">' +
      '<button type="button" class="small ghost" data-l3="com-reload">↻ Atualizar</button></div>' +
      '<div id="l3ComList">' + communityListHtml() + '</div>';
  }
  function communityListHtml() {
    if (!S.comLoaded) return '<p class="muted">Carregando a comunidade...</p>';
    if (S.comErr) return '<p class="err">Não consegui carregar a comunidade: ' + E(S.comErr) + '</p>' +
      '<button type="button" class="small ghost" data-l3="com-reload">Tentar de novo</button>';
    if (!S.comItems.length) {
      return '<p class="muted">' + (S.comSearch || S.comKind
        ? 'Nada encontrado com essa pesquisa. Tente outra palavra ou categoria.'
        : 'Ninguém publicou nada ainda. Seja o primeiro: crie um homebrew e toque em 🌐 Publicar.') + '</p>';
    }
    return '<div class="l3-grid" style="margin-top:12px">' + S.comItems.map(function (it) {
      var already = S.hbItems.some(function (x) {
        return x.mine && String(x.copiedFromId) === String(it.id);
      });
      var full = !it.mine && !already && hbFull(it.kind);
      return '<div class="l3-card"><h3>' + E(it.name) + '</h3>' +
        '<span class="l3-badge">' + E(HB_KINDS[it.kind] || it.kind) + '</span>' +
        '<span class="l3-badge community">🌐 comunidade</span>' +
        (it.mine ? '<span class="l3-badge mine">meu · publicado por você</span>'
          : '<span class="l3-badge">por ' + (window.nickHtml ? nickHtml(it.ownerName || 'outro jogador', it.ownerNickStyle) : E(it.ownerName || 'outro jogador')) + '</span>') +
        (already ? '<span class="l3-badge mine">✓ já na sua Oficina</span>' : '') +
        (hbSummary(it) ? '<div><b>' + E(hbSummary(it)) + '</b></div>' : '') +
        (it.description ? '<p class="l3-desc">' + E(it.description) + '</p>' : '') +
        (it.kind === 'species' && it.data && it.data.traits
          ? '<p class="l3-desc"><b>Traços:</b> ' + E(it.data.traits) + '</p>' : '') +
        '<div class="l3-row">' +
        (it.mine
          ? '<button type="button" class="small ghost" data-l3="hb-publish" data-id="' + E(it.id) + '" data-published="0">🌐 Despublicar</button>' +
            '<button type="button" class="small ghost" data-l3="hb-edit" data-id="' + E(it.id) + '">Editar</button>'
          : '<button type="button" class="small" data-l3="com-copy" data-id="' + E(it.id) + '"' +
            (full ? ' disabled title="' + E(hbLimitMsg(it.kind)) + '"' : '') + '>' +
            (already ? '📥 Já peguei' : '📥 Pegar pra minha Oficina') + '</button>' +
            '<button type="button" class="small ghost" data-l3="com-guided" data-id="' + E(it.id) +
            '" title="Abrir a criação guiada já usando esta criação (com crédito ao criador)">🧭 Usar na guiada</button>' +
            (it.kind !== 'class'
              ? '<button type="button" class="small ghost" data-l3="com-add" data-id="' + E(it.id) +
                '" title="Colocar direto na ficha alvo da Oficina">＋ ficha</button>' : '')) +
        '</div>' +
        (full ? '<p class="err" style="margin:8px 0 0">' + E(hbLimitMsg(it.kind)) +
          ' Ainda dá pra usar direto na guiada.</p>' : '') +
        '</div>';
    }).join('') + '</div>';
  }
  function hbField(label, inner) { return '<div><label>' + label + '</label>' + inner + '</div>'; }
  function hbFormHtml() {
    var d = S.hbDraft, data = d.data || {};
    var specific = '';
    if (d.kind === 'spell') {
      specific = hbField('Nível (0 = truque)', '<input type="number" min="0" max="9" data-hb-data="level" value="' + E(num(data.level, 0)) + '">') +
        hbField('Escola', '<input data-hb-data="school" value="' + E(data.school || '') + '" placeholder="Evocação, Ilusão...">') +
        hbField('Dano / efeito', '<input data-hb-data="damage" value="' + E(data.damage || '') + '" placeholder="3d6 de fogo">') +
        hbField('Tempo de conjuração', '<input data-hb-data="castingTime" value="' + E(data.castingTime || '') + '" placeholder="1 ação">') +
        hbField('Alcance', '<input data-hb-data="range" value="' + E(data.range || '') + '" placeholder="18 m">') +
        hbField('Duração', '<input data-hb-data="duration" value="' + E(data.duration || '') + '" placeholder="instantânea">');
    } else if (d.kind === 'item') {
      specific = hbField('Peso (kg)', '<input type="number" min="0" step="0.1" data-hb-data="weightKg" value="' + E(num(data.weightKg, 0)) + '">') +
        hbField('Preço', '<input data-hb-data="price" value="' + E(data.price || '') + '" placeholder="50 po">') +
        hbField('Raridade', '<input data-hb-data="rarity" value="' + E(data.rarity || '') + '" placeholder="comum, raro...">');
    } else if (d.kind === 'feat') {
      specific = hbField('Pré-requisito', '<input data-hb-data="prerequisite" value="' + E(data.prerequisite || '') + '" placeholder="Força 13+, nível 4...">') +
        hbField('Categoria', '<input data-hb-data="category" value="' + E(data.category || '') + '" placeholder="geral, origem...">');
    } else if (d.kind === 'species') {
      specific = hbField('Tamanho', '<select data-hb-data="size">' +
          ['Miúdo', 'Pequeno', 'Médio', 'Grande', 'Enorme'].map(function (s) {
            return '<option' + ((data.size || 'Médio') === s ? ' selected' : '') + '>' + s + '</option>';
          }).join('') + '</select>') +
        hbField('Deslocamento', '<input data-hb-data="speed" value="' + E(data.speed || '9 m') + '" placeholder="9 m">') +
        hbField('Visão no escuro', '<input data-hb-data="darkvision" value="' + E(data.darkvision || '') + '" placeholder="18 m (vazio = não tem)">') +
        hbField('Linhagem (opcional)', '<input data-hb-data="lineage" value="' + E(data.lineage || '') + '" placeholder="ex.: do Abismo">') +
        '<div style="grid-column:1/-1"><label>Traços da raça/espécie</label>' +
        '<textarea data-hb-data="traits" rows="3" placeholder="Um traço por linha. Ex.: Resistência a fogo; Garras (1d6 cortante)...">' +
        E(data.traits || '') + '</textarea></div>';
    } else if (d.kind === 'class') {
      specific = hbField('Dado de vida', '<select data-hb-data="hitDie">' +
          [6, 8, 10, 12].map(function (n) {
            return '<option value="' + n + '"' + (num(data.hitDie, 8) === n ? ' selected' : '') + '>d' + n + '</option>';
          }).join('') + '</select>') +
        hbField('Atributo principal', '<select data-hb-data="ability">' +
          ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'].map(function (a) {
            return '<option' + (data.ability === a ? ' selected' : '') + '>' + a + '</option>';
          }).join('') + '</select>') +
        hbField('Conjuração', '<select data-hb-data="caster">' +
          Object.keys(CASTER_LABEL).map(function (k) {
            return '<option value="' + k + '"' + ((data.caster || 'none') === k ? ' selected' : '') + '>' + CASTER_LABEL[k] + '</option>';
          }).join('') + '</select>');
    }
    var camps = myCamps();
    var blocked = hbBlocked(d);
    return '<div class="l3-form"><h3>' + (d.id ? 'Editar homebrew' : 'Novo homebrew') + '</h3>' +
      '<div class="l3-counters"><span class="l3-badge' + (hbFull(d.kind) ? ' full' : '') + '">' +
      HB_KIND_PLURAL[d.kind] + ' ' + hbCount(d.kind) + '/' + S.hbLimit +
      (hbFull(d.kind) ? ' · cheio' : '') + '</span>' +
      (blocked ? '<span class="err">' + E(hbLimitMsg(d.kind)) + '</span>'
        : d.id && hbFull(d.kind)
          ? '<span class="muted">Você já passou do limite nesta categoria, mas pode editar os que já tem.</span>'
          : '') + '</div>' +
      '<div class="l3-cols">' +
      hbField('Tipo', '<select id="l3HbKind">' + Object.keys(HB_KINDS).map(function (k) {
        return '<option value="' + k + '"' + (d.kind === k ? ' selected' : '') + '>' + HB_KINDS[k] + '</option>';
      }).join('') + '</select>') +
      hbField('Nome', '<input id="l3HbName" value="' + E(d.name || '') + '" placeholder="Nome da criação">') +
      specific + '</div>' +
      '<label>Descrição / regras</label><textarea id="l3HbDesc" rows="4" placeholder="O que faz, como funciona na mesa...">' + E(d.description || '') + '</textarea>' +
      '<label>Compartilhar com campanhas (quem é da campanha vê e pode usar)</label>' +
      (camps.length ? camps.map(function (c) {
          var on = (d.campaignIds || []).some(function (id) { return String(id) === String(c.id); });
          return '<label class="l3-check"><input type="checkbox" data-hb-camp="' + E(c.id) + '"' + (on ? ' checked' : '') + '> 📁 ' + E(c.name) + '</label>';
        }).join('')
        : '<p class="muted">Você ainda não está em nenhuma campanha.</p>') +
      '<label class="l3-check"><input type="checkbox" id="l3HbPublished"' +
      (d.published ? ' checked' : '') + '> 🌐 Publicar na comunidade</label>' +
      '<p class="muted" style="margin:0">Só entra na comunidade se você marcar: todo mundo ' +
      'logado pode encontrar pela busca, pegar uma cópia ou usar na criação guiada, ' +
      'sempre com crédito a você. Desmarcar despublica (o homebrew continua seu).</p>' +
      (d.creditName ? '<p class="muted">Cópia da comunidade · crédito ao criador original: <b>' +
        (window.nickHtml ? nickHtml(d.creditName, d.creditNickStyle) : E(d.creditName)) + '</b></p>' : '') +
      '<div class="l3-row" style="margin-top:10px"><button type="button" data-l3="hb-save"' +
      (blocked ? ' disabled title="' + E(hbLimitMsg(d.kind)) + '"' : '') + '>Salvar homebrew</button>' +
      '<button type="button" class="ghost" data-l3="hb-cancel">Cancelar</button></div></div>';
  }
  function hbReadForm() {
    var d = S.hbDraft; if (!d) return;
    d.kind = el('l3HbKind') ? el('l3HbKind').value : d.kind;
    d.name = el('l3HbName') ? el('l3HbName').value.trim() : d.name;
    d.description = el('l3HbDesc') ? el('l3HbDesc').value.trim() : d.description;
    d.data = d.data || {};
    document.querySelectorAll('[data-hb-data]').forEach(function (inp) {
      var k = inp.getAttribute('data-hb-data');
      d.data[k] = (k === 'level' || k === 'hitDie') ? clamp(num(inp.value, 0), 0, k === 'level' ? 9 : 12)
        : k === 'weightKg' ? Math.max(0, num(inp.value, 0)) : inp.value.trim();
    });
    d.published = !!(el('l3HbPublished') && el('l3HbPublished').checked);
    d.campaignIds = [];
    document.querySelectorAll('[data-hb-camp]').forEach(function (cb) {
      if (cb.checked) {
        var raw = cb.getAttribute('data-hb-camp');
        var camp = myCamps().find(function (c) { return String(c.id) === String(raw); });
        d.campaignIds.push(camp ? camp.id : raw);
      }
    });
  }
  async function hbSave() {
    hbReadForm();
    var d = S.hbDraft;
    if (!d.name) { setMsg('Dê um nome pro homebrew antes de salvar.', 'err'); render(); return; }
    if (hbBlocked(d)) { setMsg(hbLimitMsg(d.kind), 'err'); render(); return; }
    var body = { kind: d.kind, name: d.name, description: d.description, data: d.data, campaignIds: d.campaignIds, published: !!d.published };
    if (d.id) body.id = d.id;
    try {
      await apiCall('/api/homebrew', body);
    } catch (e) {
      // Servidor é a verdade do limite: recarrega os contadores e
      // mostra a mensagem dele, sem perder o que foi digitado.
      await loadHomebrew();
      setMsg(e && e.message ? e.message : String(e), 'err');
      render();
      return;
    }
    S.hbDraft = null;
    await loadHomebrew();
    setMsg('🧪 “' + d.name + '” salvo na Oficina (' + HB_KIND_PLURAL[d.kind] + ' ' +
      hbCount(d.kind) + '/' + S.hbLimit + ')' +
      (d.published ? ' e publicado na 🌐 comunidade.' : '.') +
      (d.campaignIds.length ? ' Compartilhado com ' + d.campaignIds.map(campName).join(', ') + '.' : ''));
    render();
  }
  async function hbAddToSheet(it) {
    var ch = targetChar();
    if (!ch) { setMsg('Abra ou crie um personagem em Personagens antes de adicionar.', 'err'); render(); return; }
    var d = it.data || {}, stamp = Date.now();
    var credit = it.creditName || (!it.mine ? it.ownerName : '');
    var creditNote = credit ? 'Crédito ao criador original: ' + credit + '.' : '';
    var withCredit = function (text) {
      return [text, creditNote].filter(Boolean).join(text ? '\n' : '');
    };
    ch.spells = ch.spells || []; ch.inventory = ch.inventory || []; ch.feats = ch.feats || [];
    var already = function (list) {
      return list.some(function (x) { return String(typeof x === 'string' ? x : x.name || '').toLowerCase() === it.name.toLowerCase(); });
    };
    if (it.kind === 'spell') {
      if (already(ch.spells)) { setMsg('“' + it.name + '” já está nas magias de ' + ch.name + '.', 'err'); render(); return; }
      ch.spells.push({ id: 'hb' + stamp, name: it.name, level: clamp(num(d.level, 0), 0, 9), prepared: true,
        homebrew: true, school: d.school || '', damage: d.damage || '', description: withCredit(it.description || '') });
    } else if (it.kind === 'item') {
      if (already(ch.inventory)) { setMsg('“' + it.name + '” já está no inventário de ' + ch.name + '.', 'err'); render(); return; }
      ch.inventory.push({ id: 'hb' + stamp, name: it.name, qty: 1, weightKg: Math.max(0, num(d.weightKg, 0)),
        price: d.price || '', homebrew: true, description: withCredit(it.description || '') });
    } else if (it.kind === 'feat') {
      if (already(ch.feats)) { setMsg('“' + it.name + '” já é um talento de ' + ch.name + '.', 'err'); render(); return; }
      ch.feats.push(it.name);
      var note = '🧪 Talento homebrew — ' + it.name +
        (d.prerequisite ? ' (pré-requisito: ' + d.prerequisite + ')' : '') +
        (it.description ? ': ' + it.description : '') +
        (creditNote ? ' ' + creditNote : '');
      ch.features = (ch.features ? ch.features.replace(/\s+$/, '') + '\n' : '') + note;
    } else if (it.kind === 'species') {
      ch.species = it.name;
      ch.lineage = d.lineage || '';
      if (d.speed) ch.speed = d.speed;
      ch.speciesHomebrew = { name: it.name, size: d.size || '', speed: d.speed || ch.speed || '',
        darkvision: d.darkvision || '', lineage: d.lineage || '',
        traits: d.traits || '', description: withCredit(it.description || '') };
      var block = '[Espécie homebrew]\n🧝 ' + it.name +
        (d.lineage ? ' (' + d.lineage + ')' : '') +
        (d.size ? ' · tamanho ' + d.size : '') +
        (d.speed ? ' · deslocamento ' + d.speed : '') +
        (d.darkvision ? ' · visão no escuro ' + d.darkvision : '') +
        (d.traits ? '\nTraços: ' + d.traits : '') +
        (it.description ? '\n' + it.description : '') +
        (creditNote ? '\n' + creditNote : '') +
        '\n[/Espécie homebrew]';
      ch.features = String(ch.features || '')
        .replace(/\[Espécie homebrew\][\s\S]*?\[\/Espécie homebrew\]\n?/, '')
        .replace(/\s+$/, '');
      ch.features = (ch.features ? ch.features + '\n' : '') + block;
    } else return;
    await apiCall('/api/characters/update', { id: ch.id, data: ch });
    var cur = gCurrent();
    if (cur && String(cur.id) === String(ch.id) && typeof renderSheet === 'function') renderSheet();
    setMsg('✅ “' + it.name + '” entrou na ficha de ' + ch.name + ' e já foi salvo.');
    render();
  }

  // ================= MULTICLASSE =================
  function mcInit(charId, force) {
    var chars = gChars();
    var ch = chars.find(function (c) { return String(c.id) === String(charId); }) || chars[0] || null;
    if (!ch) { S.mcCharId = null; S.mcDraft = null; return; }
    if (!force && S.mcDraft && String(S.mcCharId) === String(ch.id) && S.mcDirty) return;
    S.mcCharId = ch.id; S.mcDirty = false;
    var classes = Array.isArray(ch.classes) && ch.classes.length
      ? clone(ch.classes)
      : [{ name: ch.className || 'Guerreiro', level: clamp(num(ch.level, 1), 1, 20), subclass: ch.subclass || '' }];
    S.mcDraft = {
      classes: classes.map(function (c) {
        return { name: c.name || 'Guerreiro', level: clamp(num(c.level, 1), 1, 20), subclass: c.subclass || '',
          caster: c.caster, hitDie: c.hitDie, ability: c.ability };
      }),
      resistances: clone(ch.resistances || []),
      vulnerabilities: clone(ch.vulnerabilities || []),
      immunities: clone(ch.immunities || []),
    };
  }
  function allClassNames() {
    var names = STD_CLASSES.slice();
    S.hbItems.filter(function (i) { return i.kind === 'class'; }).forEach(function (i) {
      if (names.indexOf(i.name) < 0) names.push(i.name);
    });
    return names;
  }
  function mcSummaryHtml() {
    var m = mcMath(S.mcDraft.classes);
    var slots = m.slots.length
      ? m.slots.map(function (n, i) { return (i + 1) + 'º×' + n; }).join(' · ')
      : 'nenhum';
    return '<div class="l3-summary">' +
      '<div class="l3-stat"><span>Nível total</span><b>' + m.total + '</b></div>' +
      '<div class="l3-stat"><span>Proficiência</span><b>+' + m.prof + '</b></div>' +
      '<div class="l3-stat"><span>Conjurador efetivo</span><b>' + m.effective + '</b></div>' +
      '<div class="l3-stat"><span>Espaços estimados</span><b style="font-size:17px;padding-top:5px">' + slots + '</b></div>' +
      (m.pact ? '<div class="l3-stat"><span>Pacto (separado)</span><b style="font-size:17px;padding-top:5px">' +
        m.pact[0] + '× ' + m.pact[1] + 'º círculo</b></div>' : '') +
      '</div>' +
      (m.total > 20 ? '<p class="err">A soma passou de 20 — ajuste os níveis antes de salvar.</p>' : '') +
      '<p class="muted">Regra multiclasse: completo soma o nível, meio soma metade (arredonda pra baixo), ' +
      'terço soma um terço, pacto do Bruxo fica separado. Ao salvar, o servidor recalcula nível, ' +
      'proficiência e espaços na ficha.</p>';
  }
  function resistHtml(key, label, icon) {
    var list = S.mcDraft[key] || [];
    return '<div><label>' + icon + ' ' + label + '</label>' +
      '<div>' + (list.length ? list.map(function (r, i) {
          return '<span class="l3-chip">' + E(r) +
            '<button type="button" class="ghost" data-l3="mc-res-del" data-key="' + key + '" data-idx="' + i + '" aria-label="Remover ' + E(r) + '">×</button></span>';
        }).join('') : '<span class="muted">nenhuma</span>') + '</div>' +
      '<div class="l3-row"><input class="l3-grow" id="l3Res-' + key + '" list="l3DamageTypes" placeholder="tipo de dano...">' +
      '<button type="button" class="small ghost" data-l3="mc-res-add" data-key="' + key + '">＋</button></div></div>';
  }
  function multiHtml() {
    var chars = gChars();
    if (!chars.length) return '<p class="muted">Crie um personagem em Personagens pra montar a multiclasse dele aqui.</p>';
    mcInit(S.mcCharId != null ? S.mcCharId : (gCurrent() ? gCurrent().id : chars[0].id), false);
    var names = allClassNames();
    var used = S.mcDraft.classes.map(function (c) { return c.name; });
    var free = names.filter(function (n) { return used.indexOf(n) < 0; });
    var rows = S.mcDraft.classes.map(function (c, i) {
      var kind = casterKindOf(c);
      var subs = [];
      try { if (typeof SUBCLASSES !== 'undefined' && SUBCLASSES[c.name]) subs = SUBCLASSES[c.name]; } catch (e) {}
      return '<div class="l3-line"><div class="l3-grow"><div class="l3-cols">' +
        '<div><label>Classe ' + (i + 1) + '</label><select data-mc-class="' + i + '">' +
          names.map(function (n) {
            var hb = STD_CLASSES.indexOf(n) < 0;
            return '<option value="' + E(n) + '"' + (n === c.name ? ' selected' : '') + '>' +
              E(n) + (hb ? ' 🧪' : '') + '</option>';
          }).join('') + '</select></div>' +
        '<div><label>Nível nesta classe</label><input type="number" min="1" max="20" data-mc-level="' + i + '" value="' + E(c.level) + '"></div>' +
        '<div><label>Subclasse</label><input data-mc-sub="' + i + '" list="l3Subs-' + i + '" value="' + E(c.subclass || '') + '" placeholder="opcional">' +
          '<datalist id="l3Subs-' + i + '">' + subs.map(function (s) { return '<option value="' + E(s) + '">'; }).join('') + '</datalist></div>' +
        '</div><span class="l3-badge">' + E(CASTER_LABEL[kind]) + '</span></div>' +
        (S.mcDraft.classes.length > 1
          ? '<button type="button" class="small ghost" data-l3="mc-del" data-idx="' + i + '">Remover</button>' : '') +
        '</div>';
    }).join('');
    return '<div class="l3-row"><label style="margin:0">Personagem:</label>' +
      '<select id="l3McChar" style="max-width:300px">' + chars.map(function (c) {
        return '<option value="' + E(c.id) + '"' + (String(S.mcCharId) === String(c.id) ? ' selected' : '') + '>' +
          E(c.name) + ' (' + E(c.className || '') + ' ' + E(c.level || 1) + ')</option>';
      }).join('') + '</select>' +
      (S.mcDirty ? '<span class="l3-save-state">alterações não salvas</span>' : '') + '</div>' +
      rows +
      '<div class="l3-row" style="margin:10px 0">' +
      (free.length
        ? '<select id="l3McAdd" style="max-width:260px">' + free.map(function (n) {
            return '<option value="' + E(n) + '">' + E(n) + (STD_CLASSES.indexOf(n) < 0 ? ' 🧪 homebrew' : '') + '</option>';
          }).join('') + '</select><button type="button" class="ghost" data-l3="mc-add">＋ Adicionar classe</button>'
        : '<span class="muted">Todas as classes já estão na ficha.</span>') + '</div>' +
      '<div id="l3McSummary">' + mcSummaryHtml() + '</div>' +
      '<h3>🛡️ Defesas contra dano</h3><datalist id="l3DamageTypes">' +
      DAMAGE_TYPES.map(function (t) { return '<option value="' + E(t) + '">'; }).join('') + '</datalist>' +
      '<div class="l3-cols">' +
      resistHtml('resistances', 'Resistências (metade do dano)', '🛡️') +
      resistHtml('vulnerabilities', 'Vulnerabilidades (dobro)', '💥') +
      resistHtml('immunities', 'Imunidades (zero)', '🚫') + '</div>' +
      '<div class="l3-row" style="margin-top:14px"><button type="button" data-l3="mc-save">Salvar multiclasse e defesas</button>' +
      '<button type="button" class="ghost" data-l3="mc-reset">Desfazer alterações</button></div>';
  }
  async function mcSave() {
    var ch = gChars().find(function (c) { return String(c.id) === String(S.mcCharId); });
    if (!ch || !S.mcDraft) return;
    var AB_BY_PT = { 'Força': 'str', 'Destreza': 'dex', 'Constituição': 'con',
      'Inteligência': 'int', 'Sabedoria': 'wis', 'Carisma': 'cha' };
    var classes = S.mcDraft.classes.map(function (c) {
      var out = { name: c.name, level: clamp(num(c.level, 1), 1, 20), subclass: String(c.subclass || '').trim() };
      // Classe homebrew: manda conjuração/dado/atributo pro servidor
      // calcular espaços, PV e ataque de magia igual à criação guiada.
      var hb = S.hbItems.find(function (i) { return i.kind === 'class' && i.name === c.name; });
      if (hb && hb.data) {
        out.caster = hb.data.caster || 'none';
        out.hitDie = [6, 8, 10, 12].indexOf(num(hb.data.hitDie, 8)) >= 0 ? num(hb.data.hitDie, 8) : 8;
        out.ability = AB_BY_PT[hb.data.ability] || 'cha';
      } else if (c.caster || c.hitDie || c.ability) {
        out.caster = c.caster; out.hitDie = c.hitDie; out.ability = c.ability;
      }
      return out;
    });
    var m = mcMath(classes);
    if (m.total < 1 || m.total > 20) { setMsg('A soma dos níveis precisa ficar entre 1 e 20 (agora está ' + m.total + ').', 'err'); render(); return; }
    var names = classes.map(function (c) { return c.name; });
    if (new Set(names).size !== names.length) { setMsg('Tem classe repetida — junte os níveis numa linha só.', 'err'); render(); return; }
    ch.classes = classes;
    ch.level = m.total;
    ch.className = classes[0].name;
    ch.subclass = classes[0].subclass;
    ch.resistances = clone(S.mcDraft.resistances);
    ch.vulnerabilities = clone(S.mcDraft.vulnerabilities);
    ch.immunities = clone(S.mcDraft.immunities);
    await apiCall('/api/characters/update', { id: ch.id, data: ch });
    S.mcDirty = false;
    if (typeof refresh === 'function') { try { await refresh(); } catch (e) {} }
    mcInit(ch.id, true);
    setMsg('⚔️ ' + ch.name + ' agora é ' +
      classes.map(function (c) { return c.name + ' ' + c.level; }).join(' / ') +
      ' (nível total ' + m.total + ', proficiência +' + m.prof + ').');
    render();
  }

  // ================= ORDEM PARANORMAL =================
  function ordemDataOf(sheet) {
    if (!sheet) return {};
    return sheet.data && typeof sheet.data === 'object' ? sheet.data : sheet;
  }
  function ordemNormalize(raw) {
    var d = clone(raw || {});
    d.name = d.name || 'Agente sem nome';
    d.className = ['Combatente', 'Especialista', 'Ocultista'].indexOf(d.className) >= 0 ? d.className : 'Especialista';
    d.origin = d.origin || '';
    d.nex = clamp(num(d.nex, 5), 0, 99);
    d.attributes = d.attributes || {};
    ORDEM_ATTRS.forEach(function (a) { d.attributes[a] = clamp(num(d.attributes[a], 1), 0, 10); });
    ['hp', 'pe', 'san'].forEach(function (k) {
      d[k] = d[k] || {};
      d[k].max = Math.max(0, num(d[k].max, k === 'hp' ? 20 : k === 'pe' ? 2 : 12));
      d[k].cur = clamp(num(d[k].cur, d[k].max), -99, 999);
    });
    d.defense = num(d.defense, 10 + d.attributes.AGI);
    var given = Array.isArray(d.skills) ? d.skills : [];
    var byName = {};
    given.forEach(function (s) { if (s && s.name) byName[s.name.toLowerCase()] = s; });
    d.skills = ORDEM_SKILLS.map(function (pair) {
      var g = byName[pair[0].toLowerCase()];
      var deg = g ? num(g.degree, 0) : 0;
      return { name: pair[0], attribute: (g && g.attribute) || pair[1],
        degree: [0, 5, 10, 15].indexOf(deg) >= 0 ? deg : 0 };
    });
    given.forEach(function (s) {
      if (s && s.name && !ORDEM_SKILLS.some(function (p) { return p[0].toLowerCase() === s.name.toLowerCase(); })) {
        d.skills.push({ name: s.name, attribute: ORDEM_ATTRS.indexOf(s.attribute) >= 0 ? s.attribute : 'INT',
          degree: [0, 5, 10, 15].indexOf(num(s.degree, 0)) >= 0 ? num(s.degree, 0) : 0 });
      }
    });
    d.rituals = Array.isArray(d.rituals) ? d.rituals : [];
    d.powers = Array.isArray(d.powers) ? d.powers : [];
    d.inventory = Array.isArray(d.inventory) ? d.inventory : [];
    d.notes = d.notes || '';
    if (d.campaignId === undefined) d.campaignId = null;
    return d;
  }
  function ordemNewDraft() {
    return ordemNormalize({ name: '', className: 'Especialista', nex: 5,
      attributes: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
      hp: { cur: 20, max: 20 }, pe: { cur: 2, max: 2 }, san: { cur: 12, max: 12 },
      defense: 11, campaignId: gActiveCamp() });
  }
  function ordemHtml() {
    if (!S.ordemLoaded) return '<p class="muted">Carregando fichas de Ordem Paranormal...</p>';
    if (S.ordemDraft) return ordemEditorHtml();
    var head = '<div class="l3-row"><h3 style="margin:0" class="l3-grow">👁️ Minhas fichas de Ordem Paranormal</h3>' +
      '<button type="button" data-l3="ordem-new">＋ Nova ficha</button></div>' +
      '<p class="muted">Toque numa perícia pra rolar: atributo N rola N#d20 e fica o maior ' +
      '(0 rola 2#d20 e fica o menor); treinado +5, veterano +10, expert +15.</p>';
    if (S.ordemErr) return head + '<p class="err">Não consegui carregar as fichas: ' + E(S.ordemErr) + '</p>' +
      '<button type="button" class="small ghost" data-l3="ordem-reload">Tentar de novo</button>';
    if (!S.ordemSheets.length) return head + '<p class="muted">Nenhuma ficha ainda. Crie a primeira!</p>';
    return head + '<div class="l3-grid">' + S.ordemSheets.map(function (sh) {
      var d = ordemNormalize(ordemDataOf(sh));
      return '<div class="l3-card"><h3>' + E(d.name) + '</h3>' +
        '<span class="l3-badge">' + E(d.className) + '</span><span class="l3-badge">NEX ' + E(d.nex) + '%</span>' +
        (d.origin ? '<span class="l3-badge">' + E(d.origin) + '</span>' : '') +
        '<div><b>PV</b> ' + E(d.hp.cur) + '/' + E(d.hp.max) + ' · <b>PE</b> ' + E(d.pe.cur) + '/' + E(d.pe.max) +
        ' · <b>SAN</b> ' + E(d.san.cur) + '/' + E(d.san.max) + ' · <b>Defesa</b> ' + E(d.defense) + '</div>' +
        '<div class="l3-row" style="margin-top:8px"><button type="button" class="small" data-l3="ordem-open" data-id="' + E(sh.id) + '">Abrir ficha</button>' +
        '<button type="button" class="small ghost" data-l3="ordem-del" data-id="' + E(sh.id) + '">Apagar</button></div></div>';
    }).join('') + '</div>';
  }
  function meterHtml(key, label, icon) {
    var m = S.ordemDraft[key];
    var pct = m.max > 0 ? clamp(Math.round(m.cur / m.max * 100), 0, 100) : 0;
    return '<div class="l3-meter"><div class="l3-row"><b class="l3-grow">' + icon + ' ' + label + '</b>' +
      '<span class="l3-cur" id="l3MeterCur-' + key + '">' + E(m.cur) + '</span><span class="muted">/ ' + E(m.max) + '</span></div>' +
      '<div class="l3-bar ' + key + '"><i id="l3MeterBar-' + key + '" style="width:' + pct + '%"></i></div>' +
      '<div class="l3-step"><button type="button" class="small ghost" data-l3="ordem-meter" data-key="' + key + '" data-d="-5">−5</button>' +
      '<button type="button" class="small ghost" data-l3="ordem-meter" data-key="' + key + '" data-d="-1">−1</button>' +
      '<input type="number" data-ordem-meter-cur="' + key + '" value="' + E(m.cur) + '" aria-label="' + label + ' atual">' +
      '<button type="button" class="small ghost" data-l3="ordem-meter" data-key="' + key + '" data-d="1">+1</button>' +
      '<button type="button" class="small ghost" data-l3="ordem-meter" data-key="' + key + '" data-d="5">+5</button>' +
      '<label style="margin:0">máx <input type="number" min="0" data-ordem-meter-max="' + key + '" value="' + E(m.max) + '" style="width:70px" aria-label="' + label + ' máximo"></label></div></div>';
  }
  function rollBannerHtml() {
    var r = S.lastRoll;
    if (!r) return '';
    var dice = (r.dice || []).map(function (v) {
      return '<span class="l3-die' + (v === r.kept ? ' kept' : '') + '">' + E(v) + '</span>';
    }).join('');
    return '<div class="l3-bigroll" id="l3RollBanner" role="status"><div><b>' + E(r.label || 'Rolagem') + '</b></div>' +
      '<div class="l3-total">' + E(r.total) + '</div>' +
      (dice ? '<div class="l3-dice">' + dice + '</div>' : '') +
      (r.detail ? '<div>' + E(r.detail) + '</div>' : '') + '</div>';
  }
  function ordemEditorHtml() {
    var d = S.ordemDraft;
    var attrs = ORDEM_ATTRS.map(function (a) {
      var v = d.attributes[a];
      return '<div class="l3-attr"><span class="l3-attr-name">' + a + ' · ' + ORDEM_ATTR_NAMES[a] + '</span>' +
        '<b>' + E(v) + '</b><span class="muted">' + (v === 0 ? '2#d20, fica o menor' : v + '#d20, fica o maior') + '</span>' +
        '<div class="l3-step" style="justify-content:center;margin-top:6px">' +
        '<button type="button" class="small ghost" data-l3="ordem-attr" data-attr="' + a + '" data-d="-1" aria-label="Diminuir ' + a + '">−</button>' +
        '<button type="button" class="small" data-l3="ordem-roll-attr" data-attr="' + a + '">🎲 Rolar</button>' +
        '<button type="button" class="small ghost" data-l3="ordem-attr" data-attr="' + a + '" data-d="1" aria-label="Aumentar ' + a + '">+</button></div></div>';
    }).join('');
    var skills = d.skills.map(function (s, i) {
      return '<div class="l3-row" style="flex-wrap:nowrap"><button type="button" class="l3-skill l3-grow" data-l3="ordem-roll-skill" data-idx="' + i + '">' +
        '<span class="l3-skill-name">' + E(s.name) + '</span>' +
        '<span class="l3-skill-attr">' + E(s.attribute) + ' ' + E(d.attributes[s.attribute]) + '</span>' +
        '<span aria-hidden="true">🎲</span></button>' +
        '<button type="button" class="l3-degree d' + s.degree + '" data-l3="ordem-degree" data-idx="' + i + '" ' +
        'title="Toque pra mudar o grau (' + DEGREE_LABEL[s.degree] + ')">' +
        (s.degree ? '+' + s.degree : '—') + '</button></div>';
    }).join('');
    var rituals = d.rituals.length ? d.rituals.map(function (r, i) {
      return '<div class="l3-line"><div class="l3-grow"><b>' + E(r.name) + '</b> ' +
        '<span class="l3-badge">' + E(r.circle || 1) + 'º círculo</span>' +
        (r.element ? '<span class="l3-badge">' + E(r.element) + '</span>' : '') +
        '<span class="l3-badge">' + E(num(r.pe, 0)) + ' PE</span>' +
        (r.description ? '<div class="l3-desc">' + E(r.description) + '</div>' : '') + '</div>' +
        '<button type="button" class="small" data-l3="ordem-roll-ritual" data-idx="' + i + '">🎲 Conjurar</button>' +
        '<button type="button" class="small ghost" data-l3="ordem-ritual-del" data-idx="' + i + '">×</button></div>';
    }).join('') : '<p class="muted">Nenhum ritual. Ocultistas conjuram com teste de Ocultismo (INT) gastando PE.</p>';
    var powers = d.powers.length ? d.powers.map(function (p, i) {
      return '<div class="l3-line"><div class="l3-grow"><b>' + E(p.name) + '</b>' +
        (p.description ? '<div class="l3-desc">' + E(p.description) + '</div>' : '') + '</div>' +
        '<button type="button" class="small ghost" data-l3="ordem-power-del" data-idx="' + i + '">×</button></div>';
    }).join('') : '<p class="muted">Nenhum poder registrado.</p>';
    var inv = d.inventory.length ? d.inventory.map(function (it, i) {
      return '<div class="l3-line"><div class="l3-grow"><b>' + E(it.name) + '</b> ×' + E(num(it.qty, 1)) + '</div>' +
        '<button type="button" class="small ghost" data-l3="ordem-inv-qty" data-idx="' + i + '" data-d="-1">−</button>' +
        '<button type="button" class="small ghost" data-l3="ordem-inv-qty" data-idx="' + i + '" data-d="1">+</button>' +
        '<button type="button" class="small ghost" data-l3="ordem-inv-del" data-idx="' + i + '">×</button></div>';
    }).join('') : '<p class="muted">Inventário vazio.</p>';
    var camps = myCamps();
    return '<div class="l3-row"><button type="button" class="small ghost" data-l3="ordem-back">← Fichas de Ordem</button>' +
      '<span class="l3-save-state" id="l3OrdemSaveState">' + E(S.ordemSaveState) + '</span>' +
      '<span class="l3-grow"></span>' +
      '<button type="button" class="small" data-l3="ordem-save">Salvar ficha</button>' +
      (S.ordemId ? '<button type="button" class="small ghost" data-l3="ordem-del" data-id="' + E(S.ordemId) + '">Apagar</button>' : '') +
      '</div>' + rollBannerHtml() +
      '<div class="l3-cols" style="margin-top:10px">' +
      '<div><label>Nome do agente</label><input data-ordem="name" value="' + E(d.name) + '" placeholder="Nome"></div>' +
      '<div><label>Classe</label><select data-ordem="className">' +
        ['Combatente', 'Especialista', 'Ocultista'].map(function (c) {
          return '<option' + (d.className === c ? ' selected' : '') + '>' + c + '</option>';
        }).join('') + '</select></div>' +
      '<div><label>Origem</label><input data-ordem="origin" value="' + E(d.origin) + '" placeholder="Acadêmico, Militar..."></div>' +
      '<div><label>NEX (%)</label><input type="number" min="0" max="99" data-ordem="nex" value="' + E(d.nex) + '"></div>' +
      '<div><label>Defesa</label><input type="number" data-ordem="defense" value="' + E(d.defense) + '">' +
        '<span class="muted">base 10 + AGI (' + (10 + d.attributes.AGI) + ') + equipamento</span></div>' +
      '<div><label>Campanha (rolagens vão pro feed dela)</label><select data-ordem="campaignId">' +
        '<option value="">nenhuma</option>' + camps.map(function (c) {
          return '<option value="' + E(c.id) + '"' + (String(d.campaignId) === String(c.id) ? ' selected' : '') + '>' + E(c.name) + '</option>';
        }).join('') + '</select></div></div>' +
      '<h3>Atributos</h3><div class="l3-attrs">' + attrs + '</div>' +
      '<h3>PV · PE · Sanidade</h3><div class="l3-cols">' +
      meterHtml('hp', 'Pontos de Vida', '❤️') + meterHtml('pe', 'Pontos de Esforço', '🔮') +
      meterHtml('san', 'Sanidade', '🧠') + '</div>' +
      '<h3>Perícias <span class="muted">(toque pra rolar; toque no grau pra mudar)</span></h3>' + skills +
      '<div class="l3-row" style="margin-top:8px"><input class="l3-grow" id="l3SkillName" placeholder="Perícia personalizada...">' +
      '<select id="l3SkillAttr" style="max-width:110px">' + ORDEM_ATTRS.map(function (a) { return '<option>' + a + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="small ghost" data-l3="ordem-skill-add">＋ Perícia</button></div>' +
      '<h3>🔮 Rituais</h3>' + rituals +
      '<div class="l3-form"><div class="l3-cols">' +
      '<div><label>Nome do ritual</label><input id="l3RitName" placeholder="Amaldiçoar Arma..."></div>' +
      '<div><label>Círculo</label><input id="l3RitCircle" type="number" min="1" max="4" value="1"></div>' +
      '<div><label>Elemento</label><select id="l3RitElement">' +
        ['Conhecimento', 'Energia', 'Morte', 'Sangue', 'Medo'].map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Custo em PE</label><input id="l3RitPe" type="number" min="0" value="1"></div></div>' +
      '<label>Descrição</label><textarea id="l3RitDesc" rows="2"></textarea>' +
      '<div class="l3-row" style="margin-top:8px"><button type="button" class="small" data-l3="ordem-ritual-add">＋ Adicionar ritual</button></div></div>' +
      '<h3>⭐ Poderes</h3>' + powers +
      '<div class="l3-row"><input class="l3-grow" id="l3PowName" placeholder="Nome do poder...">' +
      '<input class="l3-grow" id="l3PowDesc" placeholder="O que ele faz...">' +
      '<button type="button" class="small ghost" data-l3="ordem-power-add">＋ Poder</button></div>' +
      '<h3>🎒 Inventário</h3>' + inv +
      '<div class="l3-row"><input class="l3-grow" id="l3InvName" placeholder="Item...">' +
      '<input id="l3InvQty" type="number" min="1" value="1" style="max-width:90px" aria-label="Quantidade">' +
      '<button type="button" class="small ghost" data-l3="ordem-inv-add">＋ Item</button></div>' +
      '<h3>📝 Notas</h3><textarea data-ordem="notes" rows="4" placeholder="Investigações, pistas, traumas...">' + E(d.notes) + '</textarea>';
  }
  function ordemSetSaveState(t) {
    S.ordemSaveState = t;
    var n = el('l3OrdemSaveState');
    if (n) n.textContent = t;
  }
  async function ordemSaveNow() {
    if (!S.ordemDraft) return null;
    ordemSetSaveState('salvando...');
    var body = { data: S.ordemDraft };
    if (S.ordemId) body.id = S.ordemId;
    var r = await apiCall('/api/ordem', body);
    var sheet = r && (r.sheet || (r.id ? r : null));
    if (sheet && sheet.id) S.ordemId = sheet.id;
    else if (!S.ordemId) {
      await loadOrdem();
      var match = S.ordemSheets.filter(function (sh) {
        return ordemDataOf(sh).name === S.ordemDraft.name;
      }).pop();
      if (match) S.ordemId = match.id;
    }
    ordemSetSaveState('salvo ✓');
    return r;
  }
  function ordemQueueSave() {
    ordemSetSaveState('alterações pendentes...');
    clearTimeout(ordemSaveTimer);
    ordemSaveTimer = setTimeout(function () {
      ordemSaveNow().catch(function (e) { ordemSetSaveState('erro ao salvar: ' + e.message); });
    }, 800);
  }
  async function ordemRoll(label, attribute, bonus, peCost) {
    if (!S.ordemDraft) return;
    clearTimeout(ordemSaveTimer);
    await ordemSaveNow();
    if (!S.ordemId) throw new Error('Salve a ficha antes de rolar (o servidor não devolveu o id dela).');
    var body = { sheetId: S.ordemId, label: label, attribute: attribute, bonus: bonus || 0 };
    if (peCost) body.peCost = peCost;
    if (S.ordemDraft.campaignId) body.campaignId = S.ordemDraft.campaignId;
    var r = await apiCall('/api/ordem/roll', body);
    S.lastRoll = { label: label, dice: r.dice || [], kept: r.kept, total: r.total, detail: r.detail || '' };
    if (r.sheet) {
      var fresh = ordemNormalize(ordemDataOf(r.sheet));
      // Servidor é a verdade pros contadores (PE gasto etc.); o resto do rascunho fica.
      S.ordemDraft.hp = fresh.hp; S.ordemDraft.pe = fresh.pe; S.ordemDraft.san = fresh.san;
    } else if (peCost) {
      S.ordemDraft.pe.cur = Math.max(0, S.ordemDraft.pe.cur - peCost);
    }
    setMsg('');
    render();
    var banner = el('l3RollBanner');
    if (banner) banner.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------- eventos (delegação na seção) ----------
  function onClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-l3]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-l3');
    var id = btn.getAttribute('data-id');
    var idx = num(btn.getAttribute('data-idx'), -1);
    var run = function (p) { Promise.resolve(p).catch(fail); };
    switch (act) {
      case 'view':
        S.view = btn.getAttribute('data-view'); setMsg(''); render();
        if (S.view === 'ordem' && !S.ordemLoaded) loadOrdem().then(render);
        if (S.view !== 'ordem' && !S.hbLoaded) loadHomebrew().then(render);
        if (S.view === 'community') loadCommunity().then(render);
        break;
      case 'com-kind':
        S.comKind = btn.getAttribute('data-kind') || '';
        S.comLoaded = false; render();
        loadCommunity().then(render);
        break;
      case 'com-reload':
        S.comLoaded = false; render();
        loadCommunity().then(render);
        break;
      case 'hb-publish': {
        var pub = S.hbItems.find(function (x) { return String(x.id) === String(id); }) ||
          S.comItems.find(function (x) { return String(x.id) === String(id); });
        var want = btn.getAttribute('data-published') === '1';
        if (pub) run(apiCall('/api/homebrew/publish', { id: pub.id, published: want })
          .then(function () { return Promise.all([loadHomebrew(), loadCommunity()]); })
          .then(function () {
            setMsg(want
              ? '🌐 “' + pub.name + '” publicado na comunidade — todo mundo pode encontrar, pegar e usar com seu crédito.'
              : '“' + pub.name + '” despublicado: saiu da comunidade e continua seu, na sua Oficina.');
            render();
          }));
        break;
      }
      case 'com-copy': {
        var src = S.comItems.find(function (x) { return String(x.id) === String(id); });
        if (src) run(apiCall('/api/homebrew/copy', { id: src.id }).then(function (r) {
          return loadHomebrew().then(function () {
            setMsg(r.already
              ? '📥 “' + src.name + '” já está na sua Oficina (crédito: ' +
                (src.ownerName || 'criador original') + ').'
              : '📥 “' + src.name + '” copiado pra sua Oficina (' +
                HB_KIND_PLURAL[src.kind] + ' ' + hbCount(src.kind) + '/' + S.hbLimit +
                '), com crédito a ' + (src.ownerName || 'criador original') +
                '. Já dá pra usar na criação guiada e no ＋ ficha.');
            render();
          });
        }));
        break;
      }
      case 'com-guided': {
        var guided = S.comItems.find(function (x) { return String(x.id) === String(id); });
        if (guided && window.Wizard && Wizard.open) {
          Wizard.open({ homebrewItem: clone(guided) });
        } else if (guided) {
          setMsg('Criação guiada não carregou — pegue a cópia pra Oficina e use por lá.', 'err');
          render();
        }
        break;
      }
      case 'com-add': {
        var addCom = S.comItems.find(function (x) { return String(x.id) === String(id); });
        if (addCom) run(hbAddToSheet(addCom));
        break;
      }
      case 'hb-kind': S.hbKind = btn.getAttribute('data-kind') || ''; render(); break;
      case 'hb-reload': S.hbLoaded = false; render(); loadHomebrew().then(render); break;
      case 'hb-new': {
        if (S.hbKind && hbFull(S.hbKind)) {
          setMsg(hbLimitMsg(S.hbKind) + ' Ou escolha outra categoria acima.', 'err');
          render();
          break;
        }
        var firstFree = Object.keys(HB_KINDS).find(function (k) { return !hbFull(k); });
        if (!firstFree) {
          setMsg('Todas as categorias estão no limite de ' + S.hbLimit +
            ' por conta. Apague algum homebrew pra criar outro.', 'err');
          render();
          break;
        }
        S.hbDraft = { kind: S.hbKind || firstFree, name: '', description: '', data: {}, campaignIds: [], published: false };
        setMsg(''); render();
        if (el('l3HbName')) el('l3HbName').focus();
        break;
      }
      case 'hb-edit': {
        var it = S.hbItems.find(function (x) { return String(x.id) === String(id); }) ||
          S.comItems.find(function (x) { return String(x.id) === String(id) && x.mine; });
        if (it) { S.hbDraft = clone(it); S.view = 'homebrew'; render(); }
        break;
      }
      case 'hb-cancel': S.hbDraft = null; render(); break;
      case 'hb-save': run(hbSave()); break;
      case 'hb-del': {
        var del = S.hbItems.find(function (x) { return String(x.id) === String(id); });
        if (del && confirm('Apagar o homebrew “' + del.name + '”? Quem já colocou na ficha mantém a cópia.')) {
          run(apiCall('/api/homebrew/delete', { id: del.id }).then(loadHomebrew).then(function () {
            setMsg('Homebrew apagado (' + HB_KIND_PLURAL[del.kind] + ' ' +
              hbCount(del.kind) + '/' + S.hbLimit + ').'); render();
          }));
        }
        break;
      }
      case 'hb-add': {
        var add = S.hbItems.find(function (x) { return String(x.id) === String(id); });
        if (add) run(hbAddToSheet(add));
        break;
      }
      case 'hb-to-multi': {
        var cls = S.hbItems.find(function (x) { return String(x.id) === String(id); });
        S.view = 'multi'; render();
        if (cls && S.mcDraft && !S.mcDraft.classes.some(function (c) { return c.name === cls.name; })) {
          S.mcDraft.classes.push({ name: cls.name, level: 1, subclass: '' });
          S.mcDirty = true;
          setMsg('🧬 Classe “' + cls.name + '” adicionada abaixo — ajuste o nível e salve.');
          render();
        } else if (cls) { setMsg('A classe “' + cls.name + '” já está nesta ficha.'); render(); }
        break;
      }
      case 'mc-add': {
        var sel = el('l3McAdd');
        if (sel && sel.value) {
          S.mcDraft.classes.push({ name: sel.value, level: 1, subclass: '' });
          S.mcDirty = true; render();
        }
        break;
      }
      case 'mc-del':
        S.mcDraft.classes.splice(idx, 1); S.mcDirty = true; render(); break;
      case 'mc-reset': mcInit(S.mcCharId, true); setMsg(''); render(); break;
      case 'mc-save': run(mcSave()); break;
      case 'mc-res-add': {
        var key = btn.getAttribute('data-key');
        var inp = el('l3Res-' + key);
        var val = inp ? inp.value.trim() : '';
        if (val && S.mcDraft[key].indexOf(val) < 0) {
          S.mcDraft[key].push(val); S.mcDirty = true; render();
          var again = el('l3Res-' + key); if (again) again.focus();
        }
        break;
      }
      case 'mc-res-del':
        S.mcDraft[btn.getAttribute('data-key')].splice(idx, 1);
        S.mcDirty = true; render(); break;
      case 'ordem-reload': S.ordemLoaded = false; render(); loadOrdem().then(render); break;
      case 'ordem-new':
        S.ordemId = null; S.ordemDraft = ordemNewDraft(); S.lastRoll = null;
        S.ordemSaveState = 'ficha nova — salve pra guardar';
        setMsg(''); render();
        break;
      case 'ordem-open': {
        var sh = S.ordemSheets.find(function (x) { return String(x.id) === String(id); });
        if (sh) {
          S.ordemId = sh.id; S.ordemDraft = ordemNormalize(ordemDataOf(sh));
          S.lastRoll = null; S.ordemSaveState = ''; setMsg(''); render();
        }
        break;
      }
      case 'ordem-back':
        clearTimeout(ordemSaveTimer);
        var finish = function () {
          S.ordemDraft = null; S.ordemId = null; S.lastRoll = null;
          loadOrdem().then(render); render();
        };
        if (S.ordemDraft && S.ordemSaveState.indexOf('pendentes') >= 0) {
          ordemSaveNow().then(finish).catch(fail);
        } else finish();
        break;
      case 'ordem-save':
        run(ordemSaveNow().then(function () {
          setMsg('👁️ Ficha de ' + (S.ordemDraft.name || 'agente') + ' salva.');
          render();
        }));
        break;
      case 'ordem-del': {
        var target = S.ordemSheets.find(function (x) { return String(x.id) === String(id); });
        var nm = target ? ordemDataOf(target).name : (S.ordemDraft && S.ordemDraft.name);
        if (confirm('Apagar a ficha de Ordem “' + (nm || '') + '” pra sempre?')) {
          run(apiCall('/api/ordem/delete', { id: id }).then(function () {
            if (String(S.ordemId) === String(id)) { S.ordemDraft = null; S.ordemId = null; }
            return loadOrdem();
          }).then(function () { setMsg('Ficha apagada.'); render(); }));
        }
        break;
      }
      case 'ordem-attr': {
        var a = btn.getAttribute('data-attr');
        S.ordemDraft.attributes[a] = clamp(S.ordemDraft.attributes[a] + num(btn.getAttribute('data-d'), 0), 0, 10);
        ordemQueueSave(); render();
        break;
      }
      case 'ordem-meter': {
        var mk = btn.getAttribute('data-key');
        var m = S.ordemDraft[mk];
        m.cur = clamp(m.cur + num(btn.getAttribute('data-d'), 0), 0, Math.max(m.max, m.cur));
        ordemQueueSave(); render();
        break;
      }
      case 'ordem-degree': {
        var sk = S.ordemDraft.skills[idx];
        if (sk) {
          sk.degree = sk.degree === 0 ? 5 : sk.degree === 5 ? 10 : sk.degree === 10 ? 15 : 0;
          ordemQueueSave(); render();
        }
        break;
      }
      case 'ordem-roll-attr': {
        var ra = btn.getAttribute('data-attr');
        run(ordemRoll(ORDEM_ATTR_NAMES[ra] + ' (' + ra + ')', ra, 0, 0));
        break;
      }
      case 'ordem-roll-skill': {
        var rs = S.ordemDraft.skills[idx];
        if (rs) run(ordemRoll(rs.name, rs.attribute, rs.degree, 0));
        break;
      }
      case 'ordem-roll-ritual': {
        var rit = S.ordemDraft.rituals[idx];
        if (rit) {
          var occ = S.ordemDraft.skills.find(function (s) { return s.name === 'Ocultismo'; });
          run(ordemRoll('🔮 ' + rit.name, 'INT', occ ? occ.degree : 0, num(rit.pe, 0)));
        }
        break;
      }
      case 'ordem-skill-add': {
        var sn = el('l3SkillName') ? el('l3SkillName').value.trim() : '';
        if (sn) {
          S.ordemDraft.skills.push({ name: sn, attribute: el('l3SkillAttr').value, degree: 0 });
          ordemQueueSave(); render();
        }
        break;
      }
      case 'ordem-ritual-add': {
        var rn = el('l3RitName') ? el('l3RitName').value.trim() : '';
        if (!rn) { setMsg('Dê um nome pro ritual.', 'err'); render(); break; }
        S.ordemDraft.rituals.push({ name: rn, circle: clamp(num(el('l3RitCircle').value, 1), 1, 4),
          element: el('l3RitElement').value, pe: Math.max(0, num(el('l3RitPe').value, 0)),
          description: el('l3RitDesc').value.trim() });
        ordemQueueSave(); render();
        break;
      }
      case 'ordem-ritual-del': S.ordemDraft.rituals.splice(idx, 1); ordemQueueSave(); render(); break;
      case 'ordem-power-add': {
        var pn = el('l3PowName') ? el('l3PowName').value.trim() : '';
        if (pn) {
          S.ordemDraft.powers.push({ name: pn, description: el('l3PowDesc').value.trim() });
          ordemQueueSave(); render();
        }
        break;
      }
      case 'ordem-power-del': S.ordemDraft.powers.splice(idx, 1); ordemQueueSave(); render(); break;
      case 'ordem-inv-add': {
        var iname = el('l3InvName') ? el('l3InvName').value.trim() : '';
        if (iname) {
          S.ordemDraft.inventory.push({ name: iname, qty: Math.max(1, num(el('l3InvQty').value, 1)) });
          ordemQueueSave(); render();
        }
        break;
      }
      case 'ordem-inv-qty': {
        var item = S.ordemDraft.inventory[idx];
        if (item) {
          item.qty = Math.max(0, num(item.qty, 1) + num(btn.getAttribute('data-d'), 0));
          if (!item.qty) S.ordemDraft.inventory.splice(idx, 1);
          ordemQueueSave(); render();
        }
        break;
      }
      case 'ordem-inv-del': S.ordemDraft.inventory.splice(idx, 1); ordemQueueSave(); render(); break;
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === 'l3HbSearch') {
      S.hbSearch = t.value;
      var list = el('l3HbList');
      if (list) list.innerHTML = hbListHtml();
      return;
    }
    if (t.id === 'l3ComSearch') {
      S.comSearch = t.value;
      clearTimeout(comSearchTimer);
      comSearchTimer = setTimeout(function () {
        loadCommunity().then(function () {
          var box = el('l3ComList');
          if (box) box.innerHTML = communityListHtml();
        });
      }, 300);
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-mc-level')) {
      var i = num(t.getAttribute('data-mc-level'), -1);
      if (S.mcDraft && S.mcDraft.classes[i]) {
        S.mcDraft.classes[i].level = clamp(num(t.value, 1), 1, 20);
        S.mcDirty = true;
        var sum = el('l3McSummary');
        if (sum) sum.innerHTML = mcSummaryHtml();
      }
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-mc-sub')) {
      var j = num(t.getAttribute('data-mc-sub'), -1);
      if (S.mcDraft && S.mcDraft.classes[j]) {
        S.mcDraft.classes[j].subclass = t.value;
        S.mcDirty = true;
        var sum2 = el('l3McSummary');
        if (sum2) sum2.innerHTML = mcSummaryHtml();
      }
      return;
    }
    if (S.ordemDraft && t.hasAttribute && t.hasAttribute('data-ordem')) {
      var k = t.getAttribute('data-ordem');
      if (k === 'nex' || k === 'defense') S.ordemDraft[k] = num(t.value, 0);
      else if (k === 'campaignId') {
        var camp = myCamps().find(function (c) { return String(c.id) === String(t.value); });
        S.ordemDraft.campaignId = camp ? camp.id : null;
      } else S.ordemDraft[k] = t.value;
      ordemQueueSave();
      return;
    }
    if (S.ordemDraft && t.hasAttribute && t.hasAttribute('data-ordem-meter-cur')) {
      var mk = t.getAttribute('data-ordem-meter-cur');
      S.ordemDraft[mk].cur = num(t.value, 0);
      ordemQueueSave();
      return;
    }
    if (S.ordemDraft && t.hasAttribute && t.hasAttribute('data-ordem-meter-max')) {
      var mk2 = t.getAttribute('data-ordem-meter-max');
      S.ordemDraft[mk2].max = Math.max(0, num(t.value, 0));
      ordemQueueSave();
    }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === 'l3HbMine') { S.hbMineOnly = t.checked; render(); return; }
    if (t.id === 'l3Target') {
      var ch = gChars().find(function (c) { return String(c.id) === String(t.value); });
      S.targetCharId = ch ? ch.id : null;
      return;
    }
    if (t.id === 'l3HbKind' && S.hbDraft) {
      hbReadForm();
      S.hbDraft.data = {}; // campos específicos mudam com o tipo
      render();
      return;
    }
    if (t.id === 'l3McChar') {
      var mc = gChars().find(function (c) { return String(c.id) === String(t.value); });
      S.targetCharId = mc ? mc.id : S.targetCharId;
      mcInit(mc ? mc.id : null, true);
      setMsg(''); render();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-mc-class')) {
      var i = num(t.getAttribute('data-mc-class'), -1);
      if (S.mcDraft && S.mcDraft.classes[i]) {
        S.mcDraft.classes[i].name = t.value;
        S.mcDirty = true; render();
      }
    }
  }
  function onKeydown(e) {
    if (e.key !== 'Enter') return;
    var t = e.target;
    if (t.id && t.id.indexOf('l3Res-') === 0) {
      e.preventDefault();
      var key = t.id.slice(6);
      var val = t.value.trim();
      if (val && S.mcDraft && S.mcDraft[key].indexOf(val) < 0) {
        S.mcDraft[key].push(val); S.mcDirty = true; render();
        var again = el(t.id); if (again) again.focus();
      }
    }
  }

  // ---------- barra injetada na ficha aberta ----------
  function sheetBarHtml(ch) {
    var classes = Array.isArray(ch.classes) && ch.classes.length
      ? ch.classes.map(function (c) { return c.name + ' ' + c.level; }).join(' / ')
      : (ch.className || '') + ' ' + (ch.level || 1);
    var defs = [];
    if ((ch.resistances || []).length) defs.push('🛡️ resistência: ' + ch.resistances.join(', '));
    if ((ch.vulnerabilities || []).length) defs.push('💥 vulnerável: ' + ch.vulnerabilities.join(', '));
    if ((ch.immunities || []).length) defs.push('🚫 imune: ' + ch.immunities.join(', '));
    return '<span class="l3-grow"><b>🧪 Oficina:</b> ' + E(classes) +
      (defs.length ? '<br><span class="muted">' + E(defs.join(' · ')) + '</span>' : '') + '</span>' +
      '<button type="button" class="small ghost" data-l3-sheet="multi">⚔️ Multiclasse</button>' +
      '<button type="button" class="small ghost" data-l3-sheet="homebrew">🧪 Homebrew</button>';
  }
  var sheetBarQueued = false;
  function injectSheetBar() {
    if (sheetBarQueued) return;
    sheetBarQueued = true;
    setTimeout(function () {
      sheetBarQueued = false;
      var ch = gCurrent();
      var card = document.querySelector('#sheet .sheet-card');
      if (!ch || !card || ch.npcSheet || ch.readonly) return;
      if (card.querySelector('.l3-sheetbar')) return;
      var bar = document.createElement('div');
      bar.className = 'l3-sheetbar';
      bar.innerHTML = sheetBarHtml(ch);
      var top = card.querySelector('.sheet-top');
      if (top && top.nextSibling) card.insertBefore(bar, top.nextSibling);
      else card.insertBefore(bar, card.firstChild);
      bar.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-l3-sheet]') : null;
        if (!b) return;
        S.targetCharId = ch.id;
        if (b.getAttribute('data-l3-sheet') === 'multi') {
          mcInit(ch.id, !S.mcDirty);
          openOficina('multi');
        } else openOficina('homebrew');
      });
    }, 60);
  }

  // ---------- instalação da aba ----------
  function install() {
    if (el('l3TabBtn')) return;
    var tabs = document.querySelector('.tabs');
    var app = el('app');
    if (!tabs || !app) return;
    var style = document.createElement('style');
    style.id = 'l3Style';
    style.textContent = CSS;
    document.head.appendChild(style);

    var section = document.createElement('section');
    section.id = 'tab-oficina';
    section.className = 'hidden';
    section.innerHTML = '<div class="l3-wrap" id="l3Root"></div>';
    app.appendChild(section);
    section.addEventListener('click', onClick);
    section.addEventListener('input', onInput);
    section.addEventListener('change', onChange);
    section.addEventListener('keydown', onKeydown);

    // Anexa no FIM das abas: Alt+1..6 existentes não mudam de alvo
    // (a Oficina ganha Alt+7, sem roubar tecla de quem digita).
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'l3TabBtn';
    btn.className = 'l3-tabbtn';
    btn.setAttribute('data-tab', 'oficina');
    btn.textContent = '🧪 Oficina';
    tabs.appendChild(btn);

    btn.addEventListener('click', function () {
      document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.remove('on'); });
      btn.classList.add('on');
      app.querySelectorAll('section[id^="tab-"]').forEach(function (s) {
        s.classList.toggle('hidden', s.id !== 'tab-oficina');
      });
      setMsg('');
      render();
      loadHomebrew().then(render);
      if (S.view === 'community') loadCommunity().then(render);
      if (!S.ordemLoaded || S.view === 'ordem') loadOrdem().then(render);
    });
    // As outras abas (app.js) não conhecem a nossa seção: esconde aqui.
    tabs.querySelectorAll('button:not(#l3TabBtn)').forEach(function (b) {
      b.addEventListener('click', function () {
        section.classList.add('hidden');
        btn.classList.remove('on');
      });
    });
    document.addEventListener('keydown', function (e) {
      var typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
      if (e.altKey && !typing && e.key === '7' && !app.classList.contains('hidden')) {
        e.preventDefault();
        btn.click();
      }
    });
    if (window.MutationObserver) {
      new MutationObserver(injectSheetBar).observe(document.body, { childList: true, subtree: true });
    }
    injectSheetBar();
    render();
  }

  window.Leva3 = { open: openOficina, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
