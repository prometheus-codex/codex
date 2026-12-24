// CODEX — CampaignPlus: a campanha como história viva entre sessões.
// Painel auto-contido (CSS próprio injetado, só variáveis de tema já
// existentes: --ink/--panel/--card/--yellow-soft/--blue/...), pensado
// pro celular sem sobrepor e pros 4 temas (paper/parchment/comic/neon).
//
// Integração: <script src="campaign-plus.js"></script> depois de app.js
// e CampaignPlus.mount(campaignId, isOwner) ao abrir a campanha.
// O painel mora em #campaignPlusPanel se existir; senão cria a div
// depois de #leva2Panel/#worldPanel (ou no fim do <main>/<body>).
// CampaignPlus.refresh() recarrega a view sem perder o que foi digitado.
//
// Contrato com o servidor:
//   GET  /api/campaign-plus?campaignId=ID  -> view (ver normalizeView)
//   POST /api/campaign-plus {campaignId, action, ...}
// Ações: upsert/delete {collection,item|id}, partyAdd/partyRemove/
// partyCoins/splitLoot/transferItem, setRole, presetSave/presetApply/
// presetDelete, sceneMeta, snapshotCreate/snapshotRestore,
// calendarSet/calendarAdvance, inviteRotate, pushSubscribe/
// pushUnsubscribe, search {q} -> {results}, recurringSet,
// templateApply, houseRulesSet, sessionZeroSet, sessionDraft {id}.
// Resposta de POST pode ser a view nova, {view}, {draft}/{text} ou só
// {ok:true}; nos dois últimos casos recarregamos a view (menos search
// e sessionDraft, que mostram o resultado na hora).
// Erro nenhum some em silêncio: banner visível no topo do painel.
(function () {
  'use strict';

  var campId = null, ownerHint = false, view = null, tab = 'hoje';
  var loadGen = 0, busy = false, banner = null; // {kind:'err'|'ok', text}
  var searchResults = null, draftBox = null; // {sessionId, text}
  var keep = {}; // valores de inputs preservados entre renders
  var openSecs = { missoes: true, relogios: true, faccoes: true, segredos: true };

  // ---------- globais do app (com reserva se app.js não carregou) ----------
  function E(s) {
    try { if (typeof esc === 'function') return esc(s); } catch (e) { /* segue */ }
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  async function API(path, body) {
    try { if (typeof api === 'function') return await api(path, body); } catch (e) {
      if (e && e.message) throw e;
    }
    var r = await fetch(path, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    } : {});
    var data = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(data.error || 'Erro ' + r.status);
    return data;
  }
  function myName() {
    try { if (typeof me !== 'undefined' && me) return me.username || me.name || ''; }
    catch (e) { /* sem app.js */ }
    return '';
  }

  // ---------- utilidades defensivas de formato ----------
  function arr(v) { return Array.isArray(v) ? v : []; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function pick(o, keys, def) {
    o = obj(o);
    for (var i = 0; i < keys.length; i++) {
      var v = o[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return def;
  }
  function idOf(o) { return String(pick(o, ['id', '_id', 'key', 'username', 'name', 'title'], '')); }
  function titleOf(o) {
    return String(pick(o, ['title', 'name', 'label', 'username'], 'Sem título'));
  }
  function textOf(o) {
    return String(pick(o, ['text', 'description', 'desc', 'notes', 'note', 'summary', 'body'], ''));
  }
  function isHidden(o) {
    return !!(o && (o.hidden || o.secret || o.visibility === 'hidden' ||
      o.visibility === 'gm' || o.published === false));
  }
  function fmtDate(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function paras(text) {
    return String(text || '').split(/\n{2,}/).filter(Boolean).map(function (p) {
      return '<p>' + E(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function num(v, def) { var n = Number(v); return isFinite(n) ? n : (def || 0); }
  function lines(v) {
    if (Array.isArray(v)) return v.map(String).filter(Boolean);
    return String(v || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function normalizeView(d) {
    d = obj(d && d.view ? d.view : d);
    return {
      role: d.role || (d.isOwner ? 'owner' : d.isCoGm ? 'coGm' : d.isSpectator ? 'spectator' : 'player'),
      isOwner: !!d.isOwner, isCoGm: !!d.isCoGm, isSpectator: !!d.isSpectator,
      members: arr(d.members), today: obj(d.today), sessions: arr(d.sessions),
      quests: arr(d.quests), clocks: arr(d.clocks), factions: arr(d.factions),
      secrets: arr(d.secrets), party: obj(d.party), recurring: obj(d.recurring),
      presets: arr(d.presets), sceneMeta: obj(d.sceneMeta), assets: arr(d.assets),
      snapshots: arr(d.snapshots), template: obj(d.template),
      houseRules: obj(d.houseRules), sessionZero: obj(d.sessionZero),
      calendar: obj(d.calendar), timeline: arr(d.timeline), graph: obj(d.graph),
      invite: (typeof d.invite === 'string' ? { link: d.invite } : obj(d.invite)),
      push: obj(d.push), unified: obj(d.unified)
    };
  }
  function canGM() { return !!(view && (view.isOwner || view.isCoGm)); }
  function canEdit() { return !!(view && !view.isSpectator); }

  // ---------- CSS injetado (só variáveis de tema existentes) ----------
  function injectCss() {
    if (document.getElementById('cp-css')) return;
    var st = document.createElement('style');
    st.id = 'cp-css';
    st.textContent = [
      '.cp{box-sizing:border-box;max-width:100%;color:var(--ink)}',
      '.cp *{box-sizing:border-box;min-width:0}',
      '.cp h2{margin:2px 0 8px}.cp h3{margin:14px 0 6px}.cp p{margin:6px 0;overflow-wrap:anywhere}',
      '.cp .cp-muted{opacity:.78;font-size:14px}',
      '.cp-banner{border:3px solid var(--ink);border-radius:6px;padding:9px 12px;margin:10px 0;font-weight:700;overflow-wrap:anywhere;background:var(--yellow-soft);color:var(--ink)}',
      '.cp-banner.err{background:var(--panel);color:var(--red);border-color:var(--red)}',
      '.cp-banner.ok{border-color:var(--green)}',
      '.cp-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}',
      '.cp-tabs button{flex:1 1 auto;background:var(--panel);color:var(--ink);border:3px solid var(--ink);border-radius:6px;box-shadow:var(--shadow-sm);padding:7px 10px 5px;font-size:15px;cursor:pointer;text-transform:none;letter-spacing:.02em;opacity:.75}',
      '.cp-tabs button.on{background:var(--yellow-soft);opacity:1;outline:2px solid var(--blue);outline-offset:1px}',
      '.cp-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}',
      '.cp-card{background:var(--card);color:var(--ink);border:3px solid var(--ink);border-radius:6px;box-shadow:var(--shadow-sm);padding:12px;margin:10px 0;overflow-wrap:anywhere}',
      '.cp-grid .cp-card{margin:0}',
      '.cp-card h3{margin-top:0}',
      '.cp-badge{display:inline-block;border:2px solid var(--ink);border-radius:999px;padding:0 8px;font-size:12px;font-weight:700;background:var(--yellow-soft);color:var(--ink);vertical-align:2px;margin-left:6px}',
      '.cp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}',
      '.cp-row>*{flex:0 1 auto}',
      '.cp button.cp-btn{background:var(--blue);color:#fff;border:3px solid var(--ink);border-radius:6px;box-shadow:var(--shadow-sm);padding:6px 12px 4px;font-size:15px;cursor:pointer;text-transform:none;letter-spacing:.02em}',
      '.cp button.cp-btn.ghost{background:var(--panel);color:var(--ink)}',
      '.cp button.cp-btn.danger{background:var(--red);color:#fff}',
      '.cp button.cp-btn.small{padding:3px 9px 2px;font-size:14px}',
      '.cp button:disabled{opacity:.5;cursor:not-allowed}',
      '.cp input,.cp select,.cp textarea{width:100%;max-width:100%;font:inherit;font-weight:700;padding:8px 10px;background:var(--panel);color:var(--ink);border:3px solid var(--ink);border-radius:5px}',
      '.cp textarea{font-weight:400;line-height:1.45;min-height:76px}',
      '.cp label{display:block;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:10px 0 4px}',
      '.cp label.cp-check{text-transform:none;letter-spacing:0;font-size:15px;display:flex;gap:8px;align-items:flex-start}',
      '.cp label.cp-check input{width:auto;margin-top:3px;flex:0 0 auto}',
      '.cp .cp-grow{flex:1 1 160px}',
      '.cp details.cp-sec{border:3px solid var(--ink);border-radius:6px;background:var(--panel);color:var(--ink);box-shadow:var(--shadow-sm);margin:12px 0;padding:4px 12px 12px}',
      '.cp details.cp-sec>summary{cursor:pointer;font-weight:700;font-size:18px;padding:9px 0 5px;overflow-wrap:anywhere}',
      '.cp-clock{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}',
      '.cp-clock i{width:22px;height:22px;border:3px solid var(--ink);border-radius:50%;background:var(--panel);display:inline-block}',
      '.cp-clock i.on{background:var(--red)}',
      '.cp-bar{height:14px;border:3px solid var(--ink);border-radius:999px;background:var(--panel);overflow:hidden;margin:6px 0}',
      '.cp-bar i{display:block;height:100%;background:var(--green)}',
      '.cp-list{list-style:none;margin:8px 0;padding:0}',
      '.cp-list li{border-top:2px dashed var(--ink);padding:8px 0;overflow-wrap:anywhere}',
      '.cp-list li:first-child{border-top:0}',
      '.cp-thumb{max-width:100%;height:auto;border:3px solid var(--ink);border-radius:6px;display:block;margin:8px 0}',
      '.cp-graph{width:100%;height:auto;display:block;background:var(--panel);border:3px solid var(--ink);border-radius:6px}',
      '.cp-graph circle{fill:var(--card);stroke:var(--ink);stroke-width:2}',
      '.cp-graph line{stroke:var(--blue);stroke-width:2;opacity:.7}',
      '.cp-graph text{fill:var(--ink);font-size:11px;font-weight:700;text-anchor:middle}',
      '.cp-mono{font-family:monospace;overflow-wrap:anywhere;word-break:break-all}',
      '@media(max-width:640px){.cp-tabs button{flex:1 1 30%;font-size:14px;padding:7px 6px 5px}.cp-card{padding:10px}.cp button.cp-btn{flex:1 1 auto}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function host() {
    var el = document.getElementById('campaignPlusPanel') ||
      document.getElementById('campaign-plus') ||
      document.getElementById('campaignPlus');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'campaignPlusPanel';
    el.setAttribute('aria-label', 'Campanha viva');
    var anchor = document.getElementById('leva2Panel') || document.getElementById('worldPanel');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor.nextSibling);
    else (document.querySelector('main') || document.body).appendChild(el);
    return el;
  }

  // ---------- estado / rede ----------
  function fail(e) {
    banner = { kind: 'err', text: '⚠️ ' + ((e && e.message) || String(e) || 'Algo deu errado.') };
    render();
  }
  function ok(text) { banner = { kind: 'ok', text: text }; }
  async function load() {
    if (!campId) return;
    var gen = loadGen, id = campId;
    var d = await API('/api/campaign-plus?campaignId=' + encodeURIComponent(id));
    if (gen !== loadGen || campId !== id) return;
    view = normalizeView(d);
    if (ownerHint && !view.isOwner && view.role === 'player') {
      // Dica do mount só vale até o servidor responder; não inventa papel.
    }
    render();
  }
  function looksLikeView(d) {
    return d && typeof d === 'object' && ('today' in d || 'sessions' in d ||
      'quests' in d || 'party' in d || 'members' in d || 'view' in d);
  }
  async function act(body, opts) {
    opts = opts || {};
    if (busy) throw new Error('Espera a ação anterior terminar.');
    busy = true;
    try {
      var payload = Object.assign({ campaignId: campId }, body);
      var r = await API('/api/campaign-plus', payload);
      if (looksLikeView(r)) { view = normalizeView(r); render(); }
      else if (!opts.noReload) await load();
      return r || {};
    } finally { busy = false; }
  }
  function guard(fn) {
    return function () {
      var args = arguments;
      Promise.resolve().then(function () { return fn.apply(null, args); }).catch(fail);
    };
  }
  function ask(label, def) {
    var v = window.prompt(label, def == null ? '' : String(def));
    return v === null ? null : v.trim();
  }
  function askNum(label, def) {
    var v = ask(label, def == null ? '' : def);
    if (v === null) return null;
    if (v === '') return 0;
    var n = Number(String(v).replace(',', '.'));
    if (!isFinite(n)) throw new Error('"' + v + '" não é um número.');
    return n;
  }
  function clearKeep(prefixes) {
    Object.keys(keep).forEach(function (k) {
      if (prefixes.some(function (p) { return k.indexOf(p) === 0; })) delete keep[k];
    });
  }

  // ---------- peças comuns ----------
  function badge(text) { return text ? '<span class="cp-badge">' + E(text) + '</span>' : ''; }
  function hiddenBadge(o) { return isHidden(o) ? badge('🔒 oculto') : ''; }
  function emptyMsg(text) { return '<p class="cp-muted">' + E(text) + '</p>'; }
  function btn(label, actName, data, cls) {
    var attrs = ' data-act="' + E(actName) + '"';
    Object.keys(data || {}).forEach(function (k) {
      attrs += ' data-' + k + '="' + E(data[k]) + '"';
    });
    return '<button type="button" class="cp-btn' + (cls ? ' ' + cls : '') + '"' +
      attrs + (busy ? ' disabled' : '') + '>' + label + '</button>';
  }
  function itemTools(collection, item) {
    if (!canGM()) return '';
    return '<div class="cp-row">' +
      btn('✏️ Editar', 'edit', { collection: collection, id: idOf(item) }, 'ghost small') +
      btn('Apagar', 'del', { collection: collection, id: idOf(item) }, 'ghost small') +
      '</div>';
  }
  function addBtn(collection, label) {
    return canGM() ? '<div class="cp-row">' +
      btn('＋ ' + label, 'add', { collection: collection }, 'small') + '</div>' : '';
  }
  function memberKey(m) { return String(pick(m, ['id', 'username', 'name'], '')); }
  function memberLabel(m) {
    var name = String(pick(m, ['name', 'username', 'displayName'], 'Membro'));
    var ch = pick(m, ['characterName', 'character', 'charName'], '');
    return name + (ch && ch !== name ? ' (' + ch + ')' : '');
  }
  function memberOptions(selected) {
    return view.members.map(function (m) {
      var k = memberKey(m);
      return '<option value="' + E(k) + '"' + (k === selected ? ' selected' : '') +
        '>' + E(memberLabel(m)) + '</option>';
    }).join('');
  }
  function genericLine(o) {
    if (typeof o === 'string') return '<li>' + E(o) + '</li>';
    var when = pick(o, ['at', 'date', 'startsAt', 'when', 'createdAt'], '');
    var sub = pick(o, ['subtitle', 'detail', 'status', 'type', 'kind'], '');
    return '<li><b>' + E(titleOf(o)) + '</b>' + badge(sub) + hiddenBadge(o) +
      (when ? ' <span class="cp-muted">' + E(fmtDate(when)) + '</span>' : '') +
      (textOf(o) ? paras(textOf(o)) : '') + '</li>';
  }
  function genericList(list, empty) {
    return list.length ? '<ul class="cp-list">' + list.map(genericLine).join('') + '</ul>'
      : emptyMsg(empty);
  }

  // ---------- aba: Hoje na mesa ----------
  function todayHtml() {
    var t = view.today;
    var next = obj(t.nextSession || t.next || null);
    if (!Object.keys(next).length) {
      var now = Date.now();
      next = view.sessions.filter(function (s) {
        var when = new Date(pick(s, ['startsAt', 'date', 'at'], '')).getTime();
        return isFinite(when) && when + 4 * 3600000 >= now;
      })[0] || {};
    }
    var recap = t.lastRecap || t.recap || t.lastSession || null;
    var openQuests = arr(t.openQuests).length ? arr(t.openQuests)
      : view.quests.filter(function (q) {
          return !/conclu|fechad|done|closed/i.test(String(pick(q, ['status'], 'aberta')));
        });
    var pending = arr(t.pending || t.pendingRequests || t.requests);
    var recent = arr(t.recent || t.activity || t.recentActivity);
    var announce = pick(t, ['announcement', 'message', 'note', 'recado'], '');

    var html = '';
    if (announce) html += '<div class="cp-card"><h3>📌 Recado do mestre</h3>' + paras(announce) + '</div>';
    html += '<div class="cp-grid">';
    html += '<div class="cp-card"><h3>📅 Próxima sessão</h3>' + (Object.keys(next).length
      ? '<p><b>' + E(titleOf(next)) + '</b>' +
        (pick(next, ['number', 'numero'], '') !== '' ? badge('Sessão ' + pick(next, ['number', 'numero'], '')) : '') + '</p>' +
        '<p>' + E(fmtDate(pick(next, ['startsAt', 'date', 'at'], ''))) + '</p>' +
        (pick(next, ['place', 'location', 'local'], '') ? '<p class="cp-muted">📍 ' + E(pick(next, ['place', 'location', 'local'], '')) + '</p>' : '') +
        attendanceHtml(next)
      : emptyMsg(view.recurring && (view.recurring.weekday !== undefined || view.recurring.day)
          ? 'Sem sessão marcada; a recorrente está na aba Sessões.'
          : 'Nenhuma sessão marcada ainda.')) + '</div>';

    html += '<div class="cp-card"><h3>📖 Último recap</h3>' + (recap
      ? (typeof recap === 'string' ? paras(recap)
        : '<p><b>' + E(titleOf(recap)) + '</b></p>' +
          paras(pick(recap, ['recap', 'text', 'summary', 'description'], '')))
      : emptyMsg('Nenhum recap publicado ainda.')) + '</div>';

    html += '<div class="cp-card"><h3>🧭 Missões abertas (' + openQuests.length + ')</h3>' +
      genericList(openQuests.slice(0, 6), 'Nenhuma missão aberta.') + '</div>';

    html += '<div class="cp-card"><h3>⏳ Pedidos pendentes (' + pending.length + ')</h3>' +
      genericList(pending, 'Nada pendente.') + '</div>';
    html += '</div>';

    if (recent.length) {
      html += '<div class="cp-card"><h3>🕘 Atividade recente</h3>' +
        genericList(recent.slice(0, 10), '') + '</div>';
    }
    html += '<h3>Atalhos</h3><div class="cp-row">' +
      [['sessoes', '📅 Sessões'], ['historia', '🧭 História'], ['bolso', '🎒 Bolso do grupo'],
       ['buscar', '🔎 Buscar'], ['mundo', '🌍 Mundo']]
        .map(function (x) { return btn(x[1], 'tab', { tab: x[0] }, 'ghost small'); }).join('') +
      '</div>';
    return html;
  }
  function attendanceHtml(s) {
    var att = arr(s.attendance || s.attendees || s.present || s.rsvp);
    if (!att.length) return '';
    return '<ul class="cp-list">' + att.map(function (a) {
      if (typeof a === 'string') return '<li>' + E(a) + '</li>';
      var st = String(pick(a, ['status', 'response', 'answer'], ''));
      var icon = /sim|yes|confirm|present/i.test(st) ? '✅'
        : /n[aã]o|no|absent|falta/i.test(st) ? '❌' : '❔';
      return '<li>' + icon + ' ' + E(memberLabel(a)) +
        (st ? ' <span class="cp-muted">' + E(st) + '</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  // ---------- aba: Sessões ----------
  var WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function recurringHtml() {
    var r = view.recurring;
    var has = r && (r.weekday !== undefined || r.day !== undefined || r.time || r.enabled);
    var html = '<div class="cp-card"><h3>🔁 Sessão recorrente</h3>';
    if (has) {
      var wd = r.weekday !== undefined ? WEEKDAYS[num(r.weekday)] || r.weekday
        : (r.day || '');
      html += '<p><b>' + E(wd) + (r.time ? ' às ' + E(r.time) : '') + '</b>' +
        (r.enabled === false ? badge('pausada') : badge('ativa')) +
        (r.durationMin ? ' <span class="cp-muted">(' + E(r.durationMin) + ' min)</span>' : '') +
        (r.place ? '<br><span class="cp-muted">📍 ' + E(r.place) + '</span>' : '') + '</p>';
    } else html += emptyMsg('Nenhuma sessão recorrente definida (ex.: sexta 19h30).');
    if (canGM()) {
      var curWd = r.weekday !== undefined ? String(num(r.weekday)) : '5';
      html += '<div class="cp-row">' +
        '<span class="cp-grow"><label>Dia da semana</label><select id="cp-rec-weekday" data-keep="rec-weekday">' +
        WEEKDAYS.map(function (w, i) {
          return '<option value="' + i + '"' + (String(i) === curWd ? ' selected' : '') + '>' + w + '</option>';
        }).join('') + '</select></span>' +
        '<span class="cp-grow"><label>Hora</label><input id="cp-rec-time" data-keep="rec-time" type="time" value="' + E(r.time || '19:30') + '"></span>' +
        '<span class="cp-grow"><label>Duração (min)</label><input id="cp-rec-dur" data-keep="rec-dur" type="number" min="15" step="15" value="' + E(r.durationMin || 180) + '"></span>' +
        '</div><div class="cp-row">' +
        '<span class="cp-grow"><label>Local / link</label><input id="cp-rec-place" data-keep="rec-place" value="' + E(r.place || '') + '" placeholder="Discord, casa do mestre..."></span>' +
        '<label class="cp-check"><input id="cp-rec-enabled" data-keep="rec-enabled" type="checkbox"' +
        (r.enabled === false ? '' : ' checked') + '> Ativa (com lembrete no site)</label></div>' +
        '<div class="cp-row">' + btn('Salvar recorrente', 'recurringSet', {}, 'small') + '</div>';
    }
    return html + '</div>';
  }
  function sessionsHtml() {
    var html = recurringHtml();
    html += '<h3>📓 Diário de sessões</h3>' + addBtn('sessions', 'Nova sessão');
    if (!view.sessions.length) {
      return html + emptyMsg(canGM()
        ? 'Nenhuma sessão registrada. Crie a primeira: prep secreto, recap publicado, XP e butim da noite.'
        : 'O mestre ainda não registrou sessões aqui.');
    }
    html += view.sessions.map(function (s) {
      var when = pick(s, ['startsAt', 'date', 'at'], '');
      var prep = pick(s, ['prep', 'preparation'], '');
      var recap = pick(s, ['recap', 'summary'], '');
      var xp = pick(s, ['xp', 'experience'], '');
      var loot = pick(s, ['loot', 'butim', 'rewards'], '');
      var out = '<div class="cp-card"><h3>' +
        (pick(s, ['number', 'numero'], '') !== '' ? 'Sessão ' + E(pick(s, ['number', 'numero'], '')) + ' — ' : '') +
        E(titleOf(s)) + badge(pick(s, ['status'], '')) + hiddenBadge(s) + '</h3>';
      if (when) out += '<p class="cp-muted">📅 ' + E(fmtDate(when)) +
        (pick(s, ['place', 'location'], '') ? ' · 📍 ' + E(pick(s, ['place', 'location'], '')) : '') + '</p>';
      if (textOf(s)) out += paras(textOf(s));
      if (prep && canGM()) out += '<p><b>🔒 Prep do mestre</b></p>' + paras(prep);
      if (recap) out += '<p><b>📖 Recap</b></p>' + paras(recap);
      if (xp !== '' || loot) {
        out += '<p>' + (xp !== '' ? '⭐ XP/marco: <b>' + E(xp) + '</b> ' : '') +
          (loot ? '🎁 Butim: ' + E(typeof loot === 'string' ? loot : JSON.stringify(loot)) : '') + '</p>';
      }
      out += attendanceHtml(s);
      if (draftBox && draftBox.sessionId === idOf(s)) {
        out += '<div class="cp-card"><h3>✍️ Rascunho do recap (do feed)</h3>' + paras(draftBox.text) +
          '<p class="cp-muted">Confira e edite: o rascunho não inventa o que aconteceu.</p>' +
          '<div class="cp-row">' +
          btn('Usar como recap', 'draftUse', { id: idOf(s) }, 'small') +
          btn('Descartar', 'draftDrop', {}, 'ghost small') + '</div></div>';
      }
      out += '<div class="cp-row">' +
        (canGM() ? btn('✍️ Rascunhar recap do feed', 'sessionDraft', { id: idOf(s) }, 'ghost small') : '') +
        '</div>' + itemTools('sessions', s) + '</div>';
      return out;
    }).join('');
    return html;
  }

  // ---------- aba: História ----------
  function section(id, title, inner) {
    return '<details class="cp-sec" data-sec="' + E(id) + '"' + (openSecs[id] ? ' open' : '') +
      '><summary>' + title + '</summary>' + inner + '</details>';
  }
  function questsHtml() {
    var html = addBtn('quests', 'Nova missão');
    if (!view.quests.length) return html + emptyMsg('Nenhuma missão/thread aberta registrada.');
    return html + view.quests.map(function (q) {
      var status = String(pick(q, ['status'], 'aberta'));
      var out = '<div class="cp-card"><h3>🧭 ' + E(titleOf(q)) + badge(status) + hiddenBadge(q) + '</h3>';
      if (textOf(q)) out += paras(textOf(q));
      var giver = pick(q, ['giver', 'from', 'npc'], '');
      var reward = pick(q, ['reward', 'recompensa'], '');
      if (giver || reward) out += '<p class="cp-muted">' +
        (giver ? 'De: ' + E(giver) + ' ' : '') + (reward ? '· Recompensa: ' + E(reward) : '') + '</p>';
      if (canGM()) {
        out += '<div class="cp-row"><span class="cp-grow"><label>Status</label>' +
          '<select data-change="questStatus" data-id="' + E(idOf(q)) + '">' +
          ['aberta', 'em andamento', 'concluída', 'falhou', 'pausada'].map(function (st) {
            return '<option' + (st === status ? ' selected' : '') + '>' + st + '</option>';
          }).join('') + '</select></span></div>';
      }
      return out + itemTools('quests', q) + '</div>';
    }).join('');
  }
  function clocksHtml() {
    var html = addBtn('clocks', 'Novo relógio de ameaça');
    if (!view.clocks.length) return html + emptyMsg('Nenhum relógio. Ex.: “O culto avança” 3/6.');
    return html + view.clocks.map(function (c) {
      var max = Math.max(1, num(pick(c, ['max', 'segments', 'total', 'size'], 6), 6));
      var cur = Math.min(max, Math.max(0, num(pick(c, ['current', 'filled', 'value', 'progress'], 0))));
      var dots = '';
      for (var i = 0; i < max; i++) dots += '<i class="' + (i < cur ? 'on' : '') + '"></i>';
      var out = '<div class="cp-card"><h3>⏰ ' + E(titleOf(c)) + badge(cur + '/' + max) + hiddenBadge(c) + '</h3>' +
        '<div class="cp-clock" aria-label="' + cur + ' de ' + max + '">' + dots + '</div>';
      if (textOf(c)) out += paras(textOf(c));
      if (canGM()) {
        out += '<div class="cp-row">' +
          btn('−1', 'clockStep', { id: idOf(c), delta: -1 }, 'ghost small') +
          btn('+1 avançar', 'clockStep', { id: idOf(c), delta: 1 }, 'small') + '</div>';
      }
      return out + itemTools('clocks', c) + '</div>';
    }).join('');
  }
  function factionsHtml() {
    var html = addBtn('factions', 'Nova facção');
    if (!view.factions.length) return html + emptyMsg('Nenhuma facção registrada.');
    return html + view.factions.map(function (f) {
      var rep = num(pick(f, ['reputation', 'rep', 'standing'], 0));
      var pct = Math.max(0, Math.min(100, (rep + 5) * 10)); // escala -5..+5
      var mood = rep >= 3 ? 'aliada' : rep >= 1 ? 'favorável' : rep <= -3 ? 'hostil'
        : rep <= -1 ? 'desconfiada' : 'neutra';
      var out = '<div class="cp-card"><h3>🏳️ ' + E(titleOf(f)) +
        badge('reputação ' + (rep > 0 ? '+' : '') + rep + ' · ' + mood) + hiddenBadge(f) + '</h3>' +
        '<div class="cp-bar"><i style="width:' + pct + '%"></i></div>';
      if (textOf(f)) out += paras(textOf(f));
      if (canGM()) {
        out += '<div class="cp-row">' +
          btn('−1 reputação', 'factionStep', { id: idOf(f), delta: -1 }, 'ghost small') +
          btn('+1 reputação', 'factionStep', { id: idOf(f), delta: 1 }, 'small') + '</div>';
      }
      return out + itemTools('factions', f) + '</div>';
    }).join('');
  }
  function secretsHtml() {
    var html = addBtn('secrets', 'Novo segredo/pista');
    if (!view.secrets.length) {
      return html + emptyMsg(canGM()
        ? 'Nenhum segredo/pista. Marque o que já foi revelado pra mesa.'
        : 'Nenhuma pista revelada ainda.');
    }
    return html + view.secrets.map(function (s) {
      var revealed = !!(s.revealed || s.discovered || s.known);
      var checks = arr(s.checklist || s.clues || s.steps);
      var out = '<div class="cp-card"><h3>' + (revealed ? '🔓' : '🔒') + ' ' + E(titleOf(s)) +
        badge(revealed ? 'revelado' : 'oculto da mesa') + '</h3>';
      if (textOf(s)) out += paras(textOf(s));
      if (checks.length) {
        out += '<ul class="cp-list">' + checks.map(function (c) {
          var done = typeof c === 'object' && !!(c.done || c.revealed || c.checked);
          return '<li>' + (done ? '✅' : '⬜') + ' ' + E(typeof c === 'string' ? c : titleOf(c)) + '</li>';
        }).join('') + '</ul>';
      }
      if (canGM()) {
        out += '<div class="cp-row">' + btn(revealed ? '🙈 Esconder de novo' : '👁 Revelar pra mesa',
          'secretToggle', { id: idOf(s) }, 'ghost small') + '</div>';
      }
      return out + itemTools('secrets', s) + '</div>';
    }).join('');
  }
  function historiaHtml() {
    return section('missoes', '🧭 Missões e threads (' + view.quests.length + ')', questsHtml()) +
      section('relogios', '⏰ Relógios de ameaça (' + view.clocks.length + ')', clocksHtml()) +
      section('faccoes', '🏳️ Facções e reputação (' + view.factions.length + ')', factionsHtml()) +
      section('segredos', '🔒 Segredos e pistas (' + view.secrets.length + ')', secretsHtml());
  }

  // ---------- aba: Bolso do grupo ----------
  var COIN_LABELS = {
    platinum: 'PL (platina)', pp: 'PL', gold: 'PO (ouro)', gp: 'PO', po: 'PO',
    electrum: 'PE (electro)', pe: 'PE', silver: 'PP (prata)', sp: 'PP',
    copper: 'PC (cobre)', cp: 'PC', coins: 'moedas', total: 'moedas'
  };
  function coinDenoms() {
    var c = view.party.coins;
    if (c && typeof c === 'object' && Object.keys(c).length) return Object.keys(c);
    return ['gold', 'silver', 'copper'];
  }
  function bolsoHtml() {
    var p = view.party;
    var items = arr(p.items || p.inventory);
    var coins = p.coins;
    var denoms = coinDenoms();
    var html = '<div class="cp-card"><h3>🪙 Fundo comum</h3>';
    if (typeof coins === 'number') html += '<p><b>' + E(coins) + ' moedas</b> no fundo do grupo.</p>';
    else if (coins && Object.keys(obj(coins)).length) {
      html += '<p>' + denoms.map(function (d) {
        return '<b>' + E(num(coins[d])) + '</b> ' + E(COIN_LABELS[d] || d);
      }).join(' · ') + '</p>';
    } else html += emptyMsg('Fundo comum vazio por enquanto.');
    if (canEdit()) {
      html += '<div class="cp-row">' + denoms.map(function (d) {
        var val = coins && typeof coins === 'object' ? num(coins[d]) : '';
        return '<span class="cp-grow"><label>' + E(COIN_LABELS[d] || d) + '</label>' +
          '<input id="cp-coin-' + E(d) + '" data-keep="coin-' + E(d) + '" type="number" value="' + E(val) + '"></span>';
      }).join('') + '</div><div class="cp-row">' +
        btn('Salvar fundo (valor exato)', 'partyCoinsSet', {}, 'small') +
        btn('Somar / tirar moedas…', 'partyCoinsDelta', {}, 'ghost small') + '</div>' +
        '<p class="cp-muted">“Salvar” grava o valor exato dos campos; “Somar/tirar” pede um ajuste (+50, −20…).</p>';
    }
    html += '</div>';

    html += '<div class="cp-card"><h3>🎁 Dividir butim</h3>';
    if (canEdit()) {
      html += '<div class="cp-row">' +
        '<span class="cp-grow"><label>Quantidade</label><input id="cp-split-amount" data-keep="split-amount" type="number" min="0" placeholder="Ex.: 120"></span>' +
        '<span class="cp-grow"><label>Moeda</label><select id="cp-split-denom" data-keep="split-denom">' +
        denoms.map(function (d) {
          return '<option value="' + E(d) + '">' + E(COIN_LABELS[d] || d) + '</option>';
        }).join('') + '</select></span></div>';
      if (view.members.length) {
        html += '<label>Dividir entre</label>' + view.members.map(function (m) {
          return '<label class="cp-check"><input type="checkbox" class="cp-split-rec" value="' +
            E(memberKey(m)) + '" checked> ' + E(memberLabel(m)) + '</label>';
        }).join('');
      }
      html += '<div class="cp-row">' + btn('Dividir igualmente', 'splitLoot', {}, 'small') + '</div>' +
        '<p class="cp-muted">O resto da divisão fica no fundo comum (o servidor confirma no resultado).</p>';
    } else html += emptyMsg('Espectador só acompanha o bolso do grupo.');
    html += '</div>';

    html += '<h3>🎒 Inventário do grupo (' + items.length + ')</h3>';
    if (canEdit()) {
      html += '<div class="cp-row">' +
        '<span class="cp-grow"><label>Item novo</label><input id="cp-party-name" data-keep="party-name" placeholder="Ex.: Chave de bronze, poção de cura"></span>' +
        '<span><label>Qtd.</label><input id="cp-party-qty" data-keep="party-qty" type="number" min="1" value="1" style="width:84px"></span>' +
        '</div><div class="cp-row"><span class="cp-grow"><label>Nota (opcional)</label>' +
        '<input id="cp-party-notes" data-keep="party-notes" placeholder="Onde achou, pra que serve..."></span></div>' +
        '<div class="cp-row">' + btn('＋ Guardar no bolso do grupo', 'partyAdd', {}, 'small') + '</div>';
    }
    if (!items.length) return html + emptyMsg('Nada guardado em comum. Item de missão não some mais na ficha de quem faltou.');
    html += items.map(function (it, idx) {
      var qty = pick(it, ['qty', 'quantity', 'count'], '');
      var out = '<div class="cp-card"><h3>' + E(titleOf(it)) +
        (qty !== '' && num(qty) !== 1 ? badge('×' + qty) : '') + hiddenBadge(it) + '</h3>';
      if (textOf(it)) out += paras(textOf(it));
      var holder = pick(it, ['holder', 'owner', 'with'], '');
      if (holder) out += '<p class="cp-muted">Com: ' + E(holder) + '</p>';
      if (canEdit()) {
        out += '<div class="cp-row">' +
          (view.members.length
            ? '<span class="cp-grow"><label>Transferir pra</label><select id="cp-to-' + idx + '">' +
              memberOptions('') + '</select></span>' +
              btn('Transferir', 'transferItem', { id: idOf(it), idx: idx }, 'ghost small')
            : '') +
          btn('Tirar do bolso', 'partyRemove', { id: idOf(it) }, 'ghost small') + '</div>';
      }
      return out + '</div>';
    }).join('');
    return html;
  }

  // ---------- aba: Buscar ----------
  function buscarHtml() {
    var q = keep['search-q'] || '';
    var html = '<div class="cp-card"><h3>🔎 Busca única da campanha</h3>' +
      '<p class="cp-muted">Notas, mundo, NPCs, handouts, sessões, missões e chat — respeitando o que cada um pode ver.</p>' +
      '<div class="cp-row"><span class="cp-grow"><label>Buscar</label>' +
      '<input id="cp-search-q" data-keep="search-q" value="' + E(q) + '" placeholder="Ex.: culto, Aurelian, chave de bronze"></span></div>' +
      '<div class="cp-row">' + btn('Buscar', 'search', {}, 'small') + '</div></div>';
    if (searchResults === null) return html + emptyMsg('Digite um termo e toque em Buscar.');
    if (!searchResults.length) return html + emptyMsg('Nada encontrado pra "' + q + '" no que você pode ver.');
    return html + '<h3>Resultados (' + searchResults.length + ')</h3>' +
      '<ul class="cp-list">' + searchResults.map(function (r) {
        if (typeof r === 'string') return '<li>' + E(r) + '</li>';
        var kind = pick(r, ['type', 'kind', 'source', 'collection'], '');
        var snippet = pick(r, ['snippet', 'excerpt', 'text', 'description'], '');
        return '<li><b>' + E(titleOf(r)) + '</b>' + badge(kind) + hiddenBadge(r) +
          (snippet ? paras(snippet) : '') + '</li>';
      }).join('') + '</ul>';
  }

  // ---------- aba: Mestre ----------
  function presetsHtml() {
    var html = '<p class="cp-muted">Canal + música + imagem apresentada + encontro, salvos pra abrir em um toque.</p>';
    if (canGM()) html += '<div class="cp-row">' + btn('＋ Salvar cena pronta…', 'presetSave', {}, 'small') + '</div>';
    if (!view.presets.length) return html + emptyMsg('Nenhuma cena pronta salva.');
    return html + view.presets.map(function (p) {
      var bits = [['channel', 'Canal'], ['music', 'Música'], ['image', 'Imagem'],
        ['encounter', 'Encontro'], ['scene', 'Cena']].map(function (x) {
          return p[x[0]] ? x[1] + ': ' + p[x[0]] : '';
        }).filter(Boolean);
      var out = '<div class="cp-card"><h3>🎬 ' + E(titleOf(p)) + hiddenBadge(p) + '</h3>';
      if (textOf(p)) out += paras(textOf(p));
      if (bits.length) out += '<p class="cp-muted">' + E(bits.join(' · ')) + '</p>';
      if (canGM()) {
        out += '<div class="cp-row">' +
          btn('▶ Aplicar cena', 'presetApply', { id: idOf(p) }, 'small') +
          btn('Apagar', 'presetDelete', { id: idOf(p) }, 'ghost small') + '</div>';
      }
      return out + '</div>';
    }).join('');
  }
  function sceneMetaHtml() {
    var sm = view.sceneMeta;
    var folders = lines(sm.folders);
    var scenes = arr(sm.scenes || sm.channels);
    var landing = pick(sm, ['landingSceneId', 'landingId', 'landing', 'homeSceneId'], '');
    var filter = String(keep['scene-filter'] || '').toLowerCase();
    var shown = scenes.filter(function (s) {
      return !filter || titleOf(s).toLowerCase().indexOf(filter) >= 0 ||
        String(pick(s, ['folder'], '')).toLowerCase().indexOf(filter) >= 0;
    });
    var html = '';
    if (folders.length) html += '<p>📁 Pastas: ' + folders.map(function (f) {
      return '<span class="cp-badge">' + E(f) + '</span>';
    }).join(' ') + '</p>';
    if (landing) {
      var land = scenes.filter(function (s) { return idOf(s) === String(landing); })[0];
      html += '<p>🏠 Cena de pouso: <b>' + E(land ? titleOf(land) : landing) + '</b></p>';
    }
    if (scenes.length) {
      html += '<div class="cp-row"><span class="cp-grow"><label>Buscar cena</label>' +
        '<input id="cp-scene-filter" data-keep="scene-filter" value="' + E(keep['scene-filter'] || '') +
        '" placeholder="Nome ou pasta"></span>' +
        btn('Filtrar', 'sceneFilter', {}, 'ghost small') + '</div>' +
        '<ul class="cp-list">' + shown.map(function (s) {
          return '<li><b>' + E(titleOf(s)) + '</b>' +
            badge(pick(s, ['folder'], '')) +
            (idOf(s) === String(landing) ? badge('🏠 pouso') : '') + hiddenBadge(s) + '</li>';
        }).join('') + '</ul>' +
        (shown.length ? '' : emptyMsg('Nenhuma cena bate com esse filtro.'));
    } else html += emptyMsg('Nenhuma cena listada pelo servidor ainda.');
    if (canGM()) {
      html += '<label>Pastas de cena (uma por linha)</label>' +
        '<textarea id="cp-scene-folders" data-keep="scene-folders" placeholder="Cidade&#10;Masmorra&#10;Viagem">' +
        E(folders.join('\n')) + '</textarea>' +
        '<label>Cena de pouso (fora de combate)</label>' +
        (scenes.length
          ? '<select id="cp-scene-landing" data-keep="scene-landing"><option value="">— nenhuma —</option>' +
            scenes.map(function (s) {
              return '<option value="' + E(idOf(s)) + '"' +
                (idOf(s) === String(landing) ? ' selected' : '') + '>' + E(titleOf(s)) + '</option>';
            }).join('') + '</select>'
          : '<input id="cp-scene-landing" data-keep="scene-landing" value="' + E(landing) +
            '" placeholder="Nome ou id da cena de pouso">') +
        '<div class="cp-row">' + btn('Salvar pastas e pouso', 'sceneMeta', {}, 'small') + '</div>';
    }
    return html;
  }
  function assetsHtml() {
    var html = '<p class="cp-muted">Tokens, mapas e sons reutilizáveis da campanha.</p>' +
      addBtn('assets', 'Novo asset');
    if (!view.assets.length) return html + emptyMsg('Biblioteca de assets vazia.');
    var filter = String(keep['asset-filter'] || '').toLowerCase();
    var shown = view.assets.filter(function (a) {
      return !filter || (titleOf(a) + ' ' + pick(a, ['kind', 'type', 'folder'], ''))
        .toLowerCase().indexOf(filter) >= 0;
    });
    html += '<div class="cp-row"><span class="cp-grow"><label>Buscar asset</label>' +
      '<input id="cp-asset-filter" data-keep="asset-filter" value="' + E(keep['asset-filter'] || '') +
      '" placeholder="Nome, tipo ou pasta"></span>' +
      btn('Filtrar', 'assetFilter', {}, 'ghost small') + '</div>';
    if (!shown.length) return html + emptyMsg('Nenhum asset bate com esse filtro.');
    return html + shown.map(function (a) {
      var url = String(pick(a, ['url', 'src', 'href'], ''));
      var kind = String(pick(a, ['kind', 'type'], ''));
      var out = '<div class="cp-card"><h3>' + E(titleOf(a)) + badge(kind) +
        badge(pick(a, ['folder'], '')) + hiddenBadge(a) + '</h3>';
      if (url && (/^https?:\/\//.test(url) || url.charAt(0) === '/')) {
        if (/imagem|image|token|mapa|map/i.test(kind) || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) {
          out += '<img class="cp-thumb" src="' + E(url) + '" alt="' + E(titleOf(a)) + '" loading="lazy">';
        }
        out += '<p><a href="' + E(url) + '" target="_blank" rel="noopener">Abrir asset</a></p>';
      }
      if (textOf(a)) out += paras(textOf(a));
      return out + itemTools('assets', a) + '</div>';
    }).join('');
  }
  function snapshotsHtml() {
    var html = '<p class="cp-muted">Foto da campanha pra restaurar se algo quebrar. Restaurar substitui o estado atual.</p>';
    if (canGM()) html += '<div class="cp-row">' +
      btn('📸 Criar snapshot agora', 'snapshotCreate', {}, 'small') + '</div>';
    if (!view.snapshots.length) return html + emptyMsg('Nenhum snapshot ainda.');
    return html + '<ul class="cp-list">' + view.snapshots.map(function (s) {
      var when = pick(s, ['createdAt', 'at', 'date'], '');
      return '<li><b>' + E(titleOf(s)) + '</b>' +
        (when ? ' <span class="cp-muted">' + E(fmtDate(when)) + '</span>' : '') +
        (pick(s, ['auto', 'automatic'], '') ? badge('automático') : '') +
        (canGM() ? '<div class="cp-row">' +
          btn('↩ Restaurar', 'snapshotRestore', { id: idOf(s) }, 'ghost small') + '</div>' : '') +
        '</li>';
    }).join('') + '</ul>';
  }
  function templateHtml() {
    var t = view.template;
    var available = arr(t.available || t.options || t.templates);
    var current = pick(t, ['current', 'applied', 'id', 'name'], '');
    var html = '';
    if (current) html += '<p>Modelo atual: <b>' + E(typeof current === 'object' ? titleOf(current) : current) + '</b></p>';
    if (!available.length) {
      available = [
        { id: 'one-shot', name: 'One-shot', description: 'Sessão única: personagens prontos, cena de abertura e fechamento rápido.' },
        { id: 'campanha-longa', name: 'Campanha longa', description: 'Missões, facções, relógios e diário de sessões desde o começo.' },
        { id: 'horror', name: 'Horror', description: 'Segredos, relógios de ameaça e sessão zero com linhas/velos em destaque.' }
      ];
    }
    html += available.map(function (m) {
      return '<div class="cp-card"><h3>' + E(titleOf(m)) + '</h3>' +
        (textOf(m) ? paras(textOf(m)) : '') +
        (canGM() ? '<div class="cp-row">' +
          btn('Aplicar modelo', 'templateApply', { id: idOf(m) }, 'ghost small') + '</div>' : '') +
        '</div>';
    }).join('');
    return html + '<p class="cp-muted">Aplicar modelo prepara estrutura (missões, regras, sessão zero); não apaga o que já existe sem o servidor confirmar.</p>';
  }
  var RULE_LABELS = {
    milestone: 'Marco de nível (sem XP)', milestoneLeveling: 'Marco de nível (sem XP)',
    flanking: 'Flanco dá vantagem', flank: 'Flanco dá vantagem',
    critical: 'Crítico especial da casa', crit: 'Crítico especial da casa',
    heroPoints: 'Pontos de heroísmo', inspiration: 'Inspiração',
    deathSaves: 'Testes de morte abertos', grittyRest: 'Descanso longo é uma semana',
    encumbrance: 'Peso/inventário rigoroso', friendlyFire: 'Fogo amigo em área'
  };
  function houseRulesHtml() {
    var rules = Object.assign({}, view.houseRules);
    if (!Object.keys(rules).length) {
      rules = { milestone: false, flanking: false, critical: false };
    }
    var html = Object.keys(rules).map(function (k) {
      var v = rules[k];
      var label = RULE_LABELS[k] || k;
      if (typeof v === 'boolean' || v === 'true' || v === 'false') {
        var on = v === true || v === 'true';
        return '<label class="cp-check"><input type="checkbox" class="cp-rule" data-rule="' +
          E(k) + '" data-keep="rule-' + E(k) + '"' + (on ? ' checked' : '') +
          (canGM() ? '' : ' disabled') + '> ' + E(label) + '</label>';
      }
      return '<label>' + E(label) + '</label><input class="cp-rule-text" data-rule="' + E(k) +
        '" data-keep="rule-' + E(k) + '" value="' + E(v) + '"' + (canGM() ? '' : ' readonly') + '>';
    }).join('');
    if (canGM()) {
      html += '<div class="cp-row"><span class="cp-grow"><label>Regra nova (nome curto)</label>' +
        '<input id="cp-rule-new" data-keep="rule-new" placeholder="Ex.: heroPoints"></span></div>' +
        '<div class="cp-row">' + btn('Salvar regras da casa', 'houseRulesSet', {}, 'small') + '</div>';
    }
    return html;
  }
  function sessionZeroHtml() {
    var z = view.sessionZero;
    var ro = canGM() ? '' : ' readonly';
    var html = '<p class="cp-muted">Combinados de segurança da mesa: o que não entra, o que fica fora de cena e como pausar.</p>' +
      '<label>Linhas (não aparece, um por linha)</label>' +
      '<textarea id="cp-z-lines" data-keep="z-lines"' + ro + ' placeholder="Ex.: tortura detalhada">' +
      E(lines(z.lines).join('\n')) + '</textarea>' +
      '<label>Velos (acontece fora de cena, um por linha)</label>' +
      '<textarea id="cp-z-veils" data-keep="z-veils"' + ro + ' placeholder="Ex.: romance explícito">' +
      E(lines(z.veils).join('\n')) + '</textarea>' +
      '<label>Sinal de pausa</label>' +
      '<input id="cp-z-pause" data-keep="z-pause"' + ro + ' value="' +
      E(pick(z, ['pauseSignal', 'pause', 'signal'], '')) + '" placeholder="Ex.: levantar a mão / escrever X no chat">' +
      '<label>Outros combinados</label>' +
      '<textarea id="cp-z-notes" data-keep="z-notes"' + ro + '>' + E(textOf(z)) + '</textarea>';
    if (canGM()) html += '<div class="cp-row">' +
      btn('Salvar sessão zero', 'sessionZeroSet', {}, 'small') + '</div>';
    return html;
  }
  var ROLE_LABELS = {
    owner: 'Mestre (dono)', gm: 'Mestre', coGm: 'Co-mestre', 'co-gm': 'Co-mestre',
    player: 'Jogador', spectator: 'Espectador'
  };
  function rolesHtml() {
    if (!view.members.length) return emptyMsg('Nenhum membro listado pelo servidor.');
    return '<ul class="cp-list">' + view.members.map(function (m) {
      var role = String(pick(m, ['role'], 'player'));
      var out = '<li><b>' + E(memberLabel(m)) + '</b>' + badge(ROLE_LABELS[role] || role) +
        (memberKey(m) === myName() ? badge('você') : '');
      if (view.isOwner && role !== 'owner') {
        out += '<div class="cp-row"><span class="cp-grow"><label>Papel</label>' +
          '<select data-change="setRole" data-id="' + E(memberKey(m)) + '">' +
          [['player', 'Jogador'], ['coGm', 'Co-mestre (vê o Escudo)'], ['spectator', 'Espectador (só assiste)']]
            .map(function (r) {
              return '<option value="' + r[0] + '"' + (r[0] === role ? ' selected' : '') + '>' + r[1] + '</option>';
            }).join('') + '</select></span></div>';
      }
      return out + '</li>';
    }).join('') + '</ul>' +
      '<p class="cp-muted">Co-mestre enxerga o que o mestre enxerga; espectador não altera nada. “Ver como jogador” continua sendo sair do Escudo e olhar a mesa.</p>';
  }
  function inviteHtml() {
    var inv = view.invite;
    var link = String(pick(inv, ['link', 'url', 'href'], ''));
    var code = String(pick(inv, ['code', 'token'], ''));
    var html = '';
    if (link) {
      html += '<label>Link de convite (copiável)</label>' +
        '<input id="cp-invite-link" readonly value="' + E(link) + '">' +
        '<div class="cp-row">' + btn('📋 Copiar link', 'copyInvite', {}, 'small') + '</div>' +
        '<p class="cp-muted">Quem abrir entra como espectador/convidado conforme o servidor permitir; mostre este link num QR do próprio aparelho se quiser.</p>';
    } else if (code) {
      html += '<label>Código de convite</label>' +
        '<input id="cp-invite-link" readonly value="' + E(code) + '">' +
        '<div class="cp-row">' + btn('📋 Copiar código', 'copyInvite', {}, 'small') + '</div>';
    } else html += emptyMsg('Nenhum link de convite ativo. O código + aprovação de sempre continua valendo.');
    if (pick(inv, ['expiresAt', 'expires'], '')) {
      html += '<p class="cp-muted">Expira em ' + E(fmtDate(pick(inv, ['expiresAt', 'expires'], ''))) + '.</p>';
    }
    if (canGM()) {
      html += '<div class="cp-row">' +
        btn('🔄 Gerar novo link (invalida o antigo)', 'inviteRotate', {}, 'ghost small') + '</div>';
    }
    return html;
  }
  function pushHtml() {
    var p = view.push;
    var perm = (typeof Notification !== 'undefined') ? Notification.permission : 'indisponível';
    var subscribed = !!(p.subscribed || p.enabled || p.hasSubscription);
    var html = '<p>Aviso com o site fechado: sessão começando, sua vez, pedido de entrada.</p>' +
      '<p class="cp-muted">Permissão neste aparelho: <b>' + E(perm) + '</b>' +
      (subscribed ? ' · inscrição ativa nesta campanha' : '') +
      (p.vapidPublicKey ? '' : ' · servidor ainda sem chave pública de push') + '</p>' +
      '<div class="cp-row">' +
      btn('🔔 Ativar avisos neste aparelho', 'pushSubscribe', {}, 'small') +
      btn('Desativar', 'pushUnsubscribe', {}, 'ghost small') + '</div>' +
      '<p class="cp-muted">Se o navegador bloquear, libere as notificações do site nas configurações dele e tente de novo.</p>';
    return html;
  }
  function mestreHtml() {
    if (!canGM()) {
      return '<div class="cp-card"><h3>🛡️ Bastidores do mestre</h3>' +
        emptyMsg('Cena pronta, snapshots, modelos e papéis são do mestre/co-mestre. Convite e avisos ficam abaixo.') +
        '</div>' +
        section('convite', '✉️ Convite', inviteHtml()) +
        section('push', '🔔 Avisos (Web Push)', pushHtml());
    }
    return section('presets', '🎬 Cena pronta em um toque (' + view.presets.length + ')', presetsHtml()) +
      section('cenas', '🗂️ Pastas de cena e cena de pouso', sceneMetaHtml()) +
      section('assets', '🧰 Biblioteca de assets (' + view.assets.length + ')', assetsHtml()) +
      section('snapshots', '📸 Snapshots e restaurar (' + view.snapshots.length + ')', snapshotsHtml()) +
      section('modelos', '🧩 Modelos de campanha', templateHtml()) +
      section('regras', '🏠 Regras da casa', houseRulesHtml()) +
      section('sessaozero', '🤝 Sessão zero (linhas, velos, pausa)', sessionZeroHtml()) +
      section('papeis', '👥 Papéis: co-mestre e espectador', rolesHtml()) +
      section('convite', '✉️ Convite por link', inviteHtml()) +
      section('push', '🔔 Avisos (Web Push)', pushHtml());
  }

  // ---------- aba: Mundo ----------
  function calendarHtml() {
    var c = view.calendar;
    var label = pick(c, ['label', 'dateLabel', 'currentLabel', 'today'], '');
    var parts = [];
    if (c.day !== undefined) parts.push('dia ' + c.day);
    if (c.month !== undefined) parts.push('mês ' + c.month);
    if (c.year !== undefined) parts.push('ano ' + c.year);
    if (c.season) parts.push(String(c.season));
    if (c.era) parts.push(String(c.era));
    var months = lines(c.months);
    var html = '<div class="cp-card"><h3>🗓️ Calendário do mundo</h3>' +
      (label || parts.length
        ? '<p><b>' + E(label || parts.join(' · ')) + '</b></p>'
        : emptyMsg('Data do mundo ainda não definida.')) +
      (months.length ? '<p>' + months.map(function (m) {
          return '<span class="cp-badge">' + E(m) + '</span>';
        }).join(' ') + '</p>' : '') +
      (textOf(c) ? paras(textOf(c)) : '');
    if (canGM()) {
      html += '<div class="cp-row">' +
        '<span class="cp-grow"><label>Data atual (texto livre)</label>' +
        '<input id="cp-cal-label" data-keep="cal-label" value="' + E(label) + '" placeholder="Ex.: 12 de Brumário, ano 341"></span></div>' +
        '<div class="cp-row">' +
        '<span class="cp-grow"><label>Dia</label><input id="cp-cal-day" data-keep="cal-day" type="number" value="' + E(c.day == null ? '' : c.day) + '"></span>' +
        '<span class="cp-grow"><label>Mês</label><input id="cp-cal-month" data-keep="cal-month" type="number" value="' + E(c.month == null ? '' : c.month) + '"></span>' +
        '<span class="cp-grow"><label>Ano</label><input id="cp-cal-year" data-keep="cal-year" type="number" value="' + E(c.year == null ? '' : c.year) + '"></span>' +
        '<span class="cp-grow"><label>Estação</label><input id="cp-cal-season" data-keep="cal-season" value="' + E(c.season || '') + '" placeholder="Outono"></span></div>' +
        '<label>Meses do ano (um por linha)</label>' +
        '<textarea id="cp-cal-months" data-keep="cal-months" placeholder="Brumário&#10;Nevário&#10;...">' +
        E(months.join('\n')) + '</textarea>' +
        '<div class="cp-row">' + btn('Salvar calendário', 'calendarSet', {}, 'small') + '</div>' +
        '<div class="cp-row"><span class="cp-grow"><label>Avançar o tempo (dias de viagem/downtime)</label>' +
        '<input id="cp-cal-advance" data-keep="cal-advance" type="number" value="1"></span>' +
        btn('⏩ Avançar', 'calendarAdvance', {}, 'ghost small') + '</div>';
    }
    return html + '</div>';
  }
  function timelineHtml() {
    var html = addBtn('timeline', 'Novo evento da linha do tempo');
    if (!view.timeline.length) return html + emptyMsg('Linha do tempo vazia: guerras, fundações, o que o grupo já mudou.');
    return html + '<ul class="cp-list">' + view.timeline.map(function (ev) {
      var when = pick(ev, ['dateLabel', 'when', 'date', 'at'], '');
      return '<li><b>' + E(when ? when + ' — ' : '') + E(titleOf(ev)) + '</b>' +
        badge(pick(ev, ['era', 'type', 'kind'], '')) + hiddenBadge(ev) +
        (textOf(ev) ? paras(textOf(ev)) : '') + itemTools('timeline', ev) + '</li>';
    }).join('') + '</ul>';
  }
  function graphHtml() {
    var g = view.graph;
    var nodes = arr(g.nodes || g.vertices).slice(0, 40);
    var edges = arr(g.edges || g.links || g.relations);
    var mentions = arr(g.mentions || g.backlinks);
    if (!nodes.length && !edges.length && !mentions.length) {
      return emptyMsg('Sem grafo ainda: quando NPCs, lugares e missões se citarem (@menções), as ligações aparecem aqui.');
    }
    var html = '';
    if (nodes.length) {
      var W = 640, H = 380, cx = W / 2, cy = H / 2;
      var rx = Math.min(270, 60 + nodes.length * 18), ry = 140;
      var pos = {};
      nodes.forEach(function (n, i) {
        var a = nodes.length === 1 ? -Math.PI / 2 : (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
        pos[idOf(n) || titleOf(n)] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, n: n };
      });
      var linesSvg = edges.map(function (e) {
        var from = String(pick(e, ['from', 'source', 'a'], ''));
        var to = String(pick(e, ['to', 'target', 'b'], ''));
        var p1 = pos[from], p2 = pos[to];
        if (!p1 || !p2) return '';
        return '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) +
          '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '"/>';
      }).join('');
      var nodesSvg = Object.keys(pos).map(function (k) {
        var p = pos[k];
        var label = titleOf(p.n);
        if (label.length > 18) label = label.slice(0, 17) + '…';
        return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="26"/>' +
          '<text x="' + p.x.toFixed(1) + '" y="' + (p.y + 4).toFixed(1) + '">' + E(label) + '</text>';
      }).join('');
      html += '<svg class="cp-graph" viewBox="0 0 ' + W + ' ' + H + '" role="img" ' +
        'aria-label="Grafo de relações da campanha">' + linesSvg + nodesSvg + '</svg>' +
        '<p class="cp-muted">' + nodes.length + ' ponto(s), ' + edges.length + ' ligação(ões). No celular, a lista abaixo é a leitura fácil.</p>';
    }
    if (edges.length) {
      var byId = {};
      nodes.forEach(function (n) { byId[idOf(n)] = titleOf(n); });
      html += '<h3>Ligações</h3><ul class="cp-list">' + edges.map(function (e) {
        var from = String(pick(e, ['from', 'source', 'a'], ''));
        var to = String(pick(e, ['to', 'target', 'b'], ''));
        var rel = pick(e, ['label', 'relation', 'type'], 'liga');
        return '<li><b>' + E(byId[from] || from) + '</b> — ' + E(rel) +
          ' → <b>' + E(byId[to] || to) + '</b></li>';
      }).join('') + '</ul>';
    }
    if (mentions.length) {
      html += '<h3>@Menções e quem cita quem</h3>' + genericList(mentions, '');
    }
    return html;
  }
  function mundoHtml() {
    return calendarHtml() +
      section('timeline', '⌛ Linha do tempo (' + view.timeline.length + ')', timelineHtml()) +
      section('grafo', '🕸️ Grafo de relações', graphHtml());
  }

  // ---------- aba: Sistemas ----------
  function sistemasHtml() {
    var u = view.unified;
    var systems = arr(u.systems);
    var chars = arr(u.characters || u.sheets || u.members);
    var html = '<p class="cp-muted">D&amp;D 2024, Tormenta 20 e Ordem na mesma mesa: fichas, tokens e iniciativa numa vista só.</p>';
    if (systems.length) {
      html += '<div class="cp-grid">' + systems.map(function (s) {
        var list = arr(s.characters || s.members || s.sheets);
        return '<div class="cp-card"><h3>' + E(titleOf(s)) + badge(list.length + ' ficha(s)') + '</h3>' +
          (textOf(s) ? paras(textOf(s)) : '') +
          (list.length ? '<ul class="cp-list">' + list.map(genericLine).join('') + '</ul>'
            : emptyMsg('Nenhuma ficha neste sistema.')) + '</div>';
      }).join('') + '</div>';
    }
    if (chars.length) {
      var groups = {};
      chars.forEach(function (c) {
        var sys = String(pick(c, ['system', 'sistema'], 'Sem sistema'));
        (groups[sys] = groups[sys] || []).push(c);
      });
      html += Object.keys(groups).map(function (sys) {
        return '<div class="cp-card"><h3>' + E(sys) + badge(groups[sys].length + '') + '</h3>' +
          '<ul class="cp-list">' + groups[sys].map(function (c) {
            var bits = [pick(c, ['class', 'classe', 'archetype'], ''),
              pick(c, ['level', 'nivel', 'nex'], '') !== '' ? 'nível/NEX ' + pick(c, ['level', 'nivel', 'nex'], '') : '',
              pick(c, ['hp', 'pv'], '') !== '' ? 'PV ' + pick(c, ['hp', 'pv'], '') : '',
              pick(c, ['ac', 'ca', 'defense', 'defesa'], '') !== '' ? 'CA/Def ' + pick(c, ['ac', 'ca', 'defense', 'defesa'], '') : '',
              pick(c, ['owner', 'player', 'username'], '')].filter(Boolean);
            return '<li><b>' + E(titleOf(c)) + '</b>' +
              (bits.length ? ' <span class="cp-muted">' + E(bits.join(' · ')) + '</span>' : '') + '</li>';
          }).join('') + '</ul></div>';
      }).join('');
    }
    if (!systems.length && !chars.length) {
      html += emptyMsg('O servidor ainda não mandou a vista unificada dos sistemas. As fichas de cada sistema continuam nas suas abas de sempre.');
    }
    if (textOf(u)) html += '<div class="cp-card">' + paras(textOf(u)) + '</div>';
    return html;
  }

  // ---------- render principal ----------
  var TABS = [
    ['hoje', '🏠 Hoje na mesa'], ['sessoes', '📅 Sessões'],
    ['historia', '🧭 História'], ['bolso', '🎒 Bolso do grupo'],
    ['buscar', '🔎 Buscar'], ['mestre', '🛡️ Mestre'],
    ['mundo', '🌍 Mundo'], ['sistemas', '🎲 Sistemas']
  ];
  function captureKeep(el) {
    el.querySelectorAll('[data-keep]').forEach(function (input) {
      keep[input.getAttribute('data-keep')] =
        input.type === 'checkbox' ? input.checked : input.value;
    });
    el.querySelectorAll('details.cp-sec').forEach(function (d) {
      openSecs[d.getAttribute('data-sec')] = d.open;
    });
  }
  function restoreKeep(el) {
    el.querySelectorAll('[data-keep]').forEach(function (input) {
      var k = input.getAttribute('data-keep');
      if (!(k in keep)) return;
      if (input.type === 'checkbox') input.checked = !!keep[k];
      else if (document.activeElement !== input) input.value = keep[k];
    });
  }
  function render() {
    var el = host();
    if (!el) return;
    injectCss();
    captureKeep(el);
    var roleNote = !view ? '' : view.isOwner ? 'Você é o mestre (dono).'
      : view.isCoGm ? 'Você é co-mestre.'
      : view.isSpectator ? 'Você está como espectador (só assiste).'
      : 'Você está como jogador.';
    var body;
    if (!view) {
      body = banner && banner.kind === 'err'
        ? '<p>Não consegui carregar a campanha viva.</p><div class="cp-row">' +
          btn('Tentar de novo', 'reload', {}, 'small') + '</div>'
        : '<p class="cp-muted">Carregando hoje na mesa, sessões, missões...</p>';
    } else if (tab === 'sessoes') body = sessionsHtml();
    else if (tab === 'historia') body = historiaHtml();
    else if (tab === 'bolso') body = bolsoHtml();
    else if (tab === 'buscar') body = buscarHtml();
    else if (tab === 'mestre') body = mestreHtml();
    else if (tab === 'mundo') body = mundoHtml();
    else if (tab === 'sistemas') body = sistemasHtml();
    else body = todayHtml();

    el.innerHTML = '<div class="card cp" aria-label="Campanha viva">' +
      '<h2>🏠 Campanha viva</h2>' +
      (roleNote ? '<p class="cp-muted">' + E(roleNote) + '</p>' : '') +
      (banner ? '<div class="cp-banner ' + banner.kind + '" role="' +
        (banner.kind === 'err' ? 'alert' : 'status') + '">' + E(banner.text) + '</div>' : '') +
      '<div class="cp-tabs" role="tablist" aria-label="Campanha viva">' +
      TABS.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) +
          '" class="' + (tab === t[0] ? 'on' : '') + '" data-act="tab" data-tab="' +
          t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>' + body + '</div>';
    restoreKeep(el);
  }

  // ---------- formulários genéricos por coleção (prompt) ----------
  var COLLECTIONS = {
    sessions: 'sessão', quests: 'missão', clocks: 'relógio',
    factions: 'facção', secrets: 'segredo/pista', assets: 'asset',
    timeline: 'evento'
  };
  function findItem(collection, id) {
    return arr(view && view[collection]).filter(function (x) {
      return idOf(x) === String(id);
    })[0] || null;
  }
  // Pergunta os campos da coleção; devolve item mesclado ou null (cancelou).
  function promptItem(collection, base) {
    var item = Object.assign({}, base || {});
    var isNew = !base;
    var title = ask('Título da ' + COLLECTIONS[collection] + ':', titleOf(item) === 'Sem título' ? '' : titleOf(item));
    if (title === null) return null;
    if (!title) throw new Error('Dê um título — sem título ninguém acha depois.');
    item.title = title; if ('name' in item && !item.name) item.name = title;

    if (collection === 'sessions') {
      var number = ask('Número da sessão (opcional):', pick(item, ['number'], ''));
      if (number === null) return null;
      if (number !== '') item.number = num(number, number);
      var when = ask('Data/hora (AAAA-MM-DD HH:MM, opcional):',
        String(pick(item, ['startsAt', 'date'], '')).slice(0, 16).replace('T', ' '));
      if (when === null) return null;
      if (when) {
        var d = new Date(when.replace(' ', 'T'));
        if (isNaN(d.getTime())) throw new Error('Data inválida: use AAAA-MM-DD HH:MM.');
        item.startsAt = d.toISOString();
      }
      var place = ask('Local/link (opcional):', pick(item, ['place'], ''));
      if (place === null) return null;
      item.place = place;
      var prep = ask('Prep do mestre (secreto, opcional):', pick(item, ['prep'], ''));
      if (prep === null) return null;
      item.prep = prep;
      var recap = ask('Recap publicado (opcional):', pick(item, ['recap'], ''));
      if (recap === null) return null;
      item.recap = recap;
      var xp = ask('XP ou marco da noite (opcional):', pick(item, ['xp'], ''));
      if (xp === null) return null;
      item.xp = xp;
      var loot = ask('Butim da noite (opcional):', typeof item.loot === 'string' ? item.loot : '');
      if (loot === null) return null;
      item.loot = loot;
    } else if (collection === 'clocks') {
      var max = askNum('Quantos segmentos? (4, 6, 8...)', pick(item, ['max', 'segments'], 6));
      if (max === null) return null;
      item.max = Math.max(1, Math.round(max)); item.segments = item.max;
      var cur = askNum('Quantos já avançaram?', pick(item, ['current', 'filled'], 0));
      if (cur === null) return null;
      item.current = Math.max(0, Math.min(item.max, Math.round(cur)));
    } else if (collection === 'factions') {
      var rep = askNum('Reputação do grupo (-5 hostil a +5 aliada):',
        pick(item, ['reputation', 'rep'], 0));
      if (rep === null) return null;
      item.reputation = Math.max(-5, Math.min(5, Math.round(rep)));
    } else if (collection === 'secrets') {
      var revealed = ask('Já revelado pra mesa? (sim/não)',
        item.revealed ? 'sim' : 'não');
      if (revealed === null) return null;
      item.revealed = /^s/i.test(revealed);
    } else if (collection === 'quests') {
      var status = ask('Status (aberta, em andamento, concluída, falhou, pausada):',
        pick(item, ['status'], 'aberta'));
      if (status === null) return null;
      item.status = status || 'aberta';
      var giver = ask('Quem deu a missão (opcional):', pick(item, ['giver'], ''));
      if (giver === null) return null;
      item.giver = giver;
      var reward = ask('Recompensa (opcional):', pick(item, ['reward'], ''));
      if (reward === null) return null;
      item.reward = reward;
    } else if (collection === 'assets') {
      var kind = ask('Tipo (token, mapa, som, imagem...):', pick(item, ['kind', 'type'], 'imagem'));
      if (kind === null) return null;
      item.kind = kind;
      var url = ask('URL do asset (https://... ou /api/image/...):', pick(item, ['url'], ''));
      if (url === null) return null;
      if (url && !/^https?:\/\//.test(url) && url.charAt(0) !== '/') {
        throw new Error('URL inválida: comece com https:// ou /.');
      }
      item.url = url;
      var folder = ask('Pasta (opcional):', pick(item, ['folder'], ''));
      if (folder === null) return null;
      item.folder = folder;
    } else if (collection === 'timeline') {
      var dateLabel = ask('Quando? (texto livre: “ano 341”, “antes da guerra”...)',
        pick(item, ['dateLabel', 'when'], ''));
      if (dateLabel === null) return null;
      item.dateLabel = dateLabel;
    }

    var text = ask('Descrição/notas (opcional):', textOf(item));
    if (text === null) return null;
    item.text = text;
    if (collection !== 'secrets') {
      var hidden = ask('Oculto da mesa por enquanto? (sim/não)',
        isHidden(item) ? 'sim' : 'não');
      if (hidden === null) return null;
      item.hidden = /^s/i.test(hidden);
    }
    if (isNew) delete item.id;
    return item;
  }
  async function upsert(collection, item, doneMsg) {
    await act({ action: 'upsert', collection: collection, item: item });
    ok(doneMsg);
    render();
  }

  // ---------- Web Push ----------
  function urlB64ToBytes(b64) {
    var pad = '='.repeat((4 - b64.length % 4) % 4);
    var raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  async function pushSubscribe() {
    if (!('serviceWorker' in navigator)) throw new Error('Este navegador não suporta service worker/push.');
    if (!('PushManager' in window)) throw new Error('Este navegador não suporta Web Push (no iPhone, instale o site na tela inicial).');
    if (typeof Notification === 'undefined') throw new Error('Notificações indisponíveis neste aparelho.');
    var perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      throw new Error('Permissão de notificação negada (' + perm + '). Libere nas configurações do navegador e tente de novo.');
    }
    var reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    var key = view && view.push && view.push.vapidPublicKey;
    var opts = { userVisibleOnly: true };
    if (key) opts.applicationServerKey = urlB64ToBytes(String(key));
    var sub = await reg.pushManager.getSubscription();
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe(opts);
      } catch (e) {
        throw new Error(key
          ? 'O navegador recusou a inscrição de push: ' + e.message
          : 'O servidor ainda não tem chave pública de push (vapidPublicKey), então o navegador recusou a inscrição: ' + e.message);
      }
    }
    await act({ action: 'pushSubscribe', subscription: sub.toJSON() });
    ok('🔔 Avisos ativados neste aparelho pra esta campanha.');
    render();
  }
  async function pushUnsubscribe() {
    var endpoint = '';
    if ('serviceWorker' in navigator) {
      var reg = await navigator.serviceWorker.getRegistration('/sw.js').catch(function () { return null; })
        || await navigator.serviceWorker.ready.catch(function () { return null; });
      var sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      if (sub) { endpoint = sub.endpoint; await sub.unsubscribe(); }
    }
    await act({ action: 'pushUnsubscribe', endpoint: endpoint });
    ok('Avisos desativados neste aparelho.');
    render();
  }

  // ---------- ações da interface ----------
  function field(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }
  var ACTIONS = {
    tab: function (d) { tab = d.tab; banner = null; render(); },
    reload: guard(async function () { banner = null; render(); await load(); }),
    sceneFilter: function () { render(); },
    assetFilter: function () { render(); },
    add: guard(async function (d) {
      var item = promptItem(d.collection, null);
      if (!item) return;
      await upsert(d.collection, item, '✅ ' + COLLECTIONS[d.collection] + ' criada.');
    }),
    edit: guard(async function (d) {
      var base = findItem(d.collection, d.id);
      if (!base) throw new Error('Item não encontrado — atualize o painel.');
      var item = promptItem(d.collection, base);
      if (!item) return;
      await upsert(d.collection, item, '✅ Alterações salvas.');
    }),
    del: guard(async function (d) {
      var item = findItem(d.collection, d.id);
      if (!window.confirm('Apagar "' + (item ? titleOf(item) : d.id) + '"?')) return;
      await act({ action: 'delete', collection: d.collection, id: d.id });
      ok('Apagado.');
      render();
    }),
    questStatus: guard(async function (d, el) {
      var q = findItem('quests', d.id);
      if (!q) throw new Error('Missão não encontrada — atualize o painel.');
      await upsert('quests', Object.assign({}, q, { status: el.value }),
        '✅ Missão agora está "' + el.value + '".');
    }),
    clockStep: guard(async function (d) {
      var c = findItem('clocks', d.id);
      if (!c) throw new Error('Relógio não encontrado — atualize o painel.');
      var max = Math.max(1, num(pick(c, ['max', 'segments'], 6), 6));
      var cur = Math.max(0, Math.min(max,
        num(pick(c, ['current', 'filled'], 0)) + num(d.delta)));
      await upsert('clocks', Object.assign({}, c, { current: cur, max: max }),
        '⏰ "' + titleOf(c) + '" agora está ' + cur + '/' + max + '.');
    }),
    factionStep: guard(async function (d) {
      var f = findItem('factions', d.id);
      if (!f) throw new Error('Facção não encontrada — atualize o painel.');
      var rep = Math.max(-5, Math.min(5,
        num(pick(f, ['reputation', 'rep'], 0)) + num(d.delta)));
      await upsert('factions', Object.assign({}, f, { reputation: rep }),
        '🏳️ Reputação com ' + titleOf(f) + ': ' + (rep > 0 ? '+' : '') + rep + '.');
    }),
    secretToggle: guard(async function (d) {
      var s = findItem('secrets', d.id);
      if (!s) throw new Error('Segredo não encontrado — atualize o painel.');
      var revealed = !(s.revealed || s.discovered || s.known);
      await upsert('secrets', Object.assign({}, s, { revealed: revealed, hidden: !revealed }),
        revealed ? '🔓 Revelado pra mesa.' : '🔒 Escondido de novo.');
    }),
    recurringSet: guard(async function () {
      var recurring = {
        weekday: num(field('cp-rec-weekday'), 5),
        time: field('cp-rec-time') || '19:30',
        durationMin: Math.max(15, num(field('cp-rec-dur'), 180)),
        place: field('cp-rec-place').trim(),
        enabled: !!(document.getElementById('cp-rec-enabled') || {}).checked
      };
      await act({ action: 'recurringSet', recurring: recurring });
      clearKeep(['rec-']);
      ok('🔁 Sessão recorrente salva: ' + WEEKDAYS[recurring.weekday] +
        ' às ' + recurring.time + (recurring.enabled ? '.' : ' (pausada).'));
      render();
    }),
    sessionDraft: guard(async function (d) {
      var r = await act({ action: 'sessionDraft', id: d.id }, { noReload: true });
      var text = pick(r, ['draft', 'text', 'recap', 'summary'], '');
      if (!text && r.session) text = pick(r.session, ['draft', 'recap'], '');
      if (!text) throw new Error('O servidor não devolveu rascunho (feed vazio pra essa sessão?).');
      draftBox = { sessionId: String(d.id), text: String(text) };
      ok('✍️ Rascunho pronto abaixo da sessão — confira antes de publicar.');
      render();
    }),
    draftUse: guard(async function (d) {
      var s = findItem('sessions', d.id);
      if (!s || !draftBox) throw new Error('Rascunho ou sessão não encontrados.');
      var recap = ask('Recap final (edite o rascunho):', draftBox.text);
      if (recap === null) return;
      draftBox = null;
      await upsert('sessions', Object.assign({}, s, { recap: recap }),
        '📖 Recap publicado no diário de sessões.');
    }),
    draftDrop: function () { draftBox = null; render(); },

    partyAdd: guard(async function () {
      var name = field('cp-party-name').trim();
      if (!name) throw new Error('Dê um nome ao item do bolso do grupo.');
      var item = {
        name: name, title: name,
        qty: Math.max(1, Math.round(num(field('cp-party-qty'), 1))),
        notes: field('cp-party-notes').trim(), text: field('cp-party-notes').trim()
      };
      await act({ action: 'partyAdd', item: item, name: name, qty: item.qty, notes: item.notes });
      clearKeep(['party-']);
      ok('🎒 "' + name + '" guardado no bolso do grupo.');
      render();
    }),
    partyRemove: guard(async function (d) {
      var items = arr(view.party.items || view.party.inventory);
      var it = items.filter(function (x) { return idOf(x) === String(d.id); })[0];
      if (!window.confirm('Tirar "' + (it ? titleOf(it) : d.id) + '" do bolso do grupo?')) return;
      await act({ action: 'partyRemove', id: d.id, itemId: d.id });
      ok('Item retirado do bolso do grupo.');
      render();
    }),
    partyCoinsSet: guard(async function () {
      var coins = {};
      coinDenoms().forEach(function (den) { coins[den] = num(field('cp-coin-' + den)); });
      await act({ action: 'partyCoins', coins: coins });
      clearKeep(['coin-']);
      ok('🪙 Fundo comum atualizado.');
      render();
    }),
    partyCoinsDelta: guard(async function () {
      var denoms = coinDenoms();
      var den = ask('Moeda (' + denoms.join(', ') + '):', denoms[0]);
      if (den === null) return;
      if (denoms.indexOf(den) < 0) throw new Error('Moeda desconhecida: use ' + denoms.join(', ') + '.');
      var delta = askNum('Somar quanto? (negativo tira, ex.: -20)', '');
      if (delta === null || delta === 0) return;
      var coins = {};
      coins[den] = delta;
      await act({ action: 'partyCoins', delta: coins, coins: coins, denomination: den, amount: delta });
      ok('🪙 Fundo comum ajustado em ' + (delta > 0 ? '+' : '') + delta + ' ' + den + '.');
      render();
    }),
    splitLoot: guard(async function () {
      var amount = num(field('cp-split-amount'));
      if (!(amount > 0)) throw new Error('Informe a quantidade do butim pra dividir.');
      var denom = field('cp-split-denom') || coinDenoms()[0];
      var recipients = [];
      host().querySelectorAll('.cp-split-rec').forEach(function (c) {
        if (c.checked) recipients.push(c.value);
      });
      if (view.members.length && !recipients.length) {
        throw new Error('Marque pelo menos uma pessoa pra receber a divisão.');
      }
      var r = await act({
        action: 'splitLoot', amount: amount, denomination: denom,
        recipients: recipients, memberIds: recipients
      });
      clearKeep(['split-amount']);
      var each = pick(r, ['each', 'perMember', 'share'], '');
      ok('🎁 Butim dividido: ' + amount + ' ' + denom +
        (recipients.length ? ' entre ' + recipients.length + ' pessoa(s)' : '') +
        (each !== '' ? ' — ' + each + ' pra cada.' : '.'));
      render();
    }),
    transferItem: guard(async function (d) {
      var to = field('cp-to-' + d.idx);
      if (!to) throw new Error('Escolha pra quem transferir.');
      var items = arr(view.party.items || view.party.inventory);
      var it = items.filter(function (x) { return idOf(x) === String(d.id); })[0];
      var member = view.members.filter(function (m) { return memberKey(m) === to; })[0];
      if (!window.confirm('Transferir "' + (it ? titleOf(it) : d.id) + '" pra ' +
          (member ? memberLabel(member) : to) + '?')) return;
      await act({
        action: 'transferItem', id: d.id, itemId: d.id,
        to: to, toMemberId: to, recipient: to
      });
      ok('🎒 Item transferido.');
      render();
    }),

    search: guard(async function () {
      var q = field('cp-search-q').trim();
      keep['search-q'] = q;
      if (!q) throw new Error('Digite um termo pra buscar na campanha.');
      var r = await act({ action: 'search', q: q }, { noReload: true });
      searchResults = arr(r.results || r.items || r.hits);
      banner = null;
      render();
    }),

    presetSave: guard(async function () {
      var name = ask('Nome da cena pronta:', '');
      if (name === null) return;
      if (!name) throw new Error('Dê um nome à cena pronta.');
      var channel = ask('Canal/cena do mapa (opcional):', '');
      if (channel === null) return;
      var music = ask('Música/ambiente (opcional):', '');
      if (music === null) return;
      var image = ask('Imagem pra apresentar (nome/URL, opcional):', '');
      if (image === null) return;
      var encounter = ask('Encontro posicionado (opcional):', '');
      if (encounter === null) return;
      var preset = { name: name, title: name, channel: channel, music: music,
        image: image, encounter: encounter };
      await act({ action: 'presetSave', preset: preset, item: preset });
      ok('🎬 Cena pronta "' + name + '" salva.');
      render();
    }),
    presetApply: guard(async function (d) {
      var p = view.presets.filter(function (x) { return idOf(x) === String(d.id); })[0];
      if (!window.confirm('Aplicar a cena pronta "' + (p ? titleOf(p) : d.id) +
          '" pra mesa agora?')) return;
      await act({ action: 'presetApply', id: d.id, presetId: d.id });
      ok('🎬 Cena aplicada pra mesa.');
      render();
    }),
    presetDelete: guard(async function (d) {
      var p = view.presets.filter(function (x) { return idOf(x) === String(d.id); })[0];
      if (!window.confirm('Apagar a cena pronta "' + (p ? titleOf(p) : d.id) + '"?')) return;
      await act({ action: 'presetDelete', id: d.id, presetId: d.id });
      ok('Cena pronta apagada.');
      render();
    }),
    sceneMeta: guard(async function () {
      var folders = lines(field('cp-scene-folders'));
      var landing = field('cp-scene-landing');
      var sceneMeta = Object.assign({}, view.sceneMeta,
        { folders: folders, landingSceneId: landing });
      await act({ action: 'sceneMeta', sceneMeta: sceneMeta,
        folders: folders, landingSceneId: landing });
      clearKeep(['scene-folders', 'scene-landing']);
      ok('🗂️ Pastas e cena de pouso salvas.');
      render();
    }),
    snapshotCreate: guard(async function () {
      var name = ask('Nome do snapshot:', 'Antes da sessão');
      if (name === null) return;
      await act({ action: 'snapshotCreate', name: name, label: name });
      ok('📸 Snapshot criado.');
      render();
    }),
    snapshotRestore: guard(async function (d) {
      var s = view.snapshots.filter(function (x) { return idOf(x) === String(d.id); })[0];
      if (!window.confirm('Restaurar o snapshot "' + (s ? titleOf(s) : d.id) +
          '"? Isso substitui o estado atual da campanha.')) return;
      await act({ action: 'snapshotRestore', id: d.id, snapshotId: d.id });
      ok('↩ Snapshot restaurado.');
      render();
    }),
    templateApply: guard(async function (d) {
      if (!window.confirm('Aplicar o modelo "' + d.id + '" nesta campanha?')) return;
      await act({ action: 'templateApply', id: d.id, templateId: d.id, template: d.id });
      ok('🧩 Modelo aplicado.');
      render();
    }),
    houseRulesSet: guard(async function () {
      var rules = {};
      host().querySelectorAll('.cp-rule').forEach(function (c) {
        rules[c.getAttribute('data-rule')] = c.checked;
      });
      host().querySelectorAll('.cp-rule-text').forEach(function (i) {
        rules[i.getAttribute('data-rule')] = i.value;
      });
      var fresh = field('cp-rule-new').trim();
      if (fresh) {
        if (!/^[A-Za-z][\w-]*$/.test(fresh)) {
          throw new Error('Nome de regra inválido: letras, números, - e _ (começando com letra).');
        }
        rules[fresh] = false;
      }
      await act({ action: 'houseRulesSet', houseRules: rules, rules: rules });
      clearKeep(['rule-']);
      ok('🏠 Regras da casa salvas.');
      render();
    }),
    sessionZeroSet: guard(async function () {
      var sessionZero = {
        lines: lines(field('cp-z-lines')),
        veils: lines(field('cp-z-veils')),
        pauseSignal: field('cp-z-pause').trim(),
        notes: field('cp-z-notes').trim(), text: field('cp-z-notes').trim()
      };
      await act({ action: 'sessionZeroSet', sessionZero: sessionZero });
      clearKeep(['z-']);
      ok('🤝 Sessão zero salva.');
      render();
    }),
    setRole: guard(async function (d, el) {
      var member = view.members.filter(function (m) {
        return memberKey(m) === String(d.id);
      })[0];
      var label = ROLE_LABELS[el.value] || el.value;
      if (!window.confirm('Mudar ' + (member ? memberLabel(member) : d.id) +
          ' pra ' + label + '?')) { render(); return; }
      await act({ action: 'setRole', memberId: d.id, username: d.id, role: el.value });
      ok('👥 Papel atualizado: ' + label + '.');
      render();
    }),
    inviteRotate: guard(async function () {
      if (!window.confirm('Gerar um link de convite novo? O link antigo para de funcionar.')) return;
      await act({ action: 'inviteRotate' });
      ok('✉️ Novo link de convite gerado.');
      render();
    }),
    copyInvite: guard(async function () {
      var input = document.getElementById('cp-invite-link');
      var text = input ? input.value : '';
      if (!text) throw new Error('Nada pra copiar ainda.');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (input) {
        input.focus(); input.select();
        if (!document.execCommand || !document.execCommand('copy')) {
          throw new Error('Não consegui copiar automaticamente — o texto está selecionado, copie manualmente.');
        }
      }
      ok('📋 Convite copiado.');
      render();
    }),
    pushSubscribe: guard(pushSubscribe),
    pushUnsubscribe: guard(pushUnsubscribe),

    calendarSet: guard(async function () {
      var calendar = Object.assign({}, view.calendar, {
        label: field('cp-cal-label').trim(),
        dateLabel: field('cp-cal-label').trim(),
        day: field('cp-cal-day') === '' ? null : num(field('cp-cal-day')),
        month: field('cp-cal-month') === '' ? null : num(field('cp-cal-month')),
        year: field('cp-cal-year') === '' ? null : num(field('cp-cal-year')),
        season: field('cp-cal-season').trim(),
        months: lines(field('cp-cal-months'))
      });
      await act({ action: 'calendarSet', calendar: calendar });
      clearKeep(['cal-']);
      ok('🗓️ Calendário do mundo salvo.');
      render();
    }),
    calendarAdvance: guard(async function () {
      var days = num(field('cp-cal-advance'));
      if (!days) throw new Error('Informe quantos dias avançar (pode ser negativo pra voltar).');
      await act({ action: 'calendarAdvance', days: days });
      clearKeep(['cal-advance']);
      ok('⏩ Tempo avançou ' + days + ' dia(s) no mundo.');
      render();
    })
  };

  // Delegação: um listener só no host (sobrevive aos re-renders).
  function bind(el) {
    if (!el || el.__cpBound) return;
    el.__cpBound = true;
    el.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!t || !el.contains(t)) return;
      var fn = ACTIONS[t.getAttribute('data-act')];
      if (fn) fn(t.dataset || {}, t);
    });
    el.addEventListener('change', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      var name = t.getAttribute('data-change');
      if (name && ACTIONS[name]) ACTIONS[name](t.dataset || {}, t);
    });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'cp-search-q') {
        ev.preventDefault();
        ACTIONS.search({}, ev.target);
      }
    });
    el.addEventListener('toggle', function (ev) {
      var d = ev.target;
      if (d && d.getAttribute && d.getAttribute('data-sec')) {
        openSecs[d.getAttribute('data-sec')] = d.open;
      }
    }, true);
  }

  window.CampaignPlus = {
    mount: function (campaignId, isOwner) {
      loadGen++;
      campId = campaignId;
      ownerHint = !!isOwner;
      view = null; tab = 'hoje'; banner = null;
      searchResults = null; draftBox = null; keep = {};
      var el = host();
      bind(el);
      render();
      load().catch(fail);
    },
    refresh: function () {
      if (!campId) return Promise.resolve();
      return load().catch(fail);
    },
    close: function () {
      loadGen++;
      campId = null; view = null;
    }
  };
})();
