// CODEX — Tempo real (SSE) + chamada de voz/vídeo da campanha.
//
// Dois clientes globais, sem dependência de build (script clássico,
// carregado depois de social.js):
//
//   window.CodexRealtime — EventSource('/api/realtime/stream').
//     .on(type, fn) / .off(type, fn) / .connected() / .connect() /
//     .disconnect(). Cada evento também vira
//     CustomEvent('codex-rt-' + type) no window, com detail = dados.
//     Tipos: hello, roll, chat, map, present, social, call, join,
//     campaign, heartbeat, call-signal (+ open/close locais).
//     Os eventos são só invalidação ({type, campaignId/chatId, at});
//     quem ouve busca o conteúdo nas rotas normais. Se o SSE falhar,
//     nada quebra: os polls existentes continuam valendo.
//
//   window.CodexCall — sala de chamada da campanha aberta (mesh
//     WebRTC, grupo pequeno ~4–6 pessoas). Botão flutuante discreto
//     "📞 Chamada" (e atalho na gaveta da campanha) abre um painel
//     que NÃO cobre bandeja de dados, histórico/chat nem dock do
//     mapa: ele para acima de --reserve-bottom + --map-dock-h.
//     .open() / .close() (minimiza, não sai) / .toggle() /
//     .join({video}) / .leave() / .inCall() / .state().
//
// Sinalização (contrato com o servidor):
//   POST /api/call/join    {campaignId} -> {peerId, peers, iceServers}
//   POST /api/call/signal  {campaignId, toPeerId, kind, payload}
//   POST /api/call/leave   {campaignId, peerId}
//   GET  /api/call/peers?campaignId= -> {peers, inCall, iceServers}
//   SSE 'call-signal': {fromPeerId, fromUserId, fromName, campaignId,
//                       kind: offer|answer|ice|bye|join|leave, payload}
// Quem já estava na chamada faz a oferta pra quem entra (join);
// quem entra espera a oferta (com reserva: se ela não chegar em
// ~5s, oferece também). Glare é resolvido com "perfect negotiation"
// (peer educado = menor peerId faz rollback). Se o SSE cair no meio,
// os sinais são buscados na fila GET /api/call/signals (reserva do
// servidor) até o fluxo voltar. O GET /api/call/peers periódico
// também é o keepalive do peer no servidor (expira em 90s sem sinal).
(function () {
  'use strict';
  if (window.CodexRealtime && window.CodexCall) return;

  var RT_TYPES = ['hello', 'roll', 'chat', 'map', 'present', 'social',
    'call', 'join', 'campaign', 'heartbeat', 'call-signal'];

  function loggedIn() {
    if (typeof me !== 'undefined' && me) return true;
    var app = document.getElementById('app');
    return !!(app && !app.classList.contains('hidden'));
  }
  function apiCall(path, body) {
    if (typeof api === 'function') return api(path, body);
    return fetch(path, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    } : {}).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || ('Erro ' + r.status));
        return d;
      });
    });
  }

  // ===================== Tempo real (SSE) =====================
  var rt = {
    es: null, isOpen: false, wantOpen: false, manualOff: false, lastAttempt: 0,
    backoff: 1000, reconnectTimer: null, watchTimer: null,
    lastAt: 0, handlers: {}
  };
  function rtEmit(type, data) {
    var detail = data && typeof data === 'object' ? data : { type: type };
    if (!detail.type) detail = Object.assign({ type: type }, detail);
    var list = (rt.handlers[type] || []).concat(rt.handlers['*'] || []);
    list.forEach(function (fn) {
      try { fn(detail); } catch (e) { /* ouvinte quebrado não derruba o fluxo */ }
    });
    try {
      window.dispatchEvent(new CustomEvent('codex-rt-' + type, { detail: detail }));
    } catch (e) { /* CustomEvent indisponível: os .on() já receberam */ }
  }
  function rtScheduleReconnect() {
    if (!rt.wantOpen || rt.reconnectTimer) return;
    var wait = rt.backoff + Math.floor(Math.random() * 400);
    rt.backoff = Math.min(rt.backoff * 2, 30000);
    rt.reconnectTimer = setTimeout(function () {
      rt.reconnectTimer = null;
      if (rt.wantOpen && loggedIn()) rtConnect();
      else if (rt.wantOpen) rtScheduleReconnect();
    }, wait);
  }
  function rtCloseSource() {
    if (rt.es) { try { rt.es.close(); } catch (e) {} rt.es = null; }
    if (rt.isOpen) { rt.isOpen = false; rtEmit('close', { type: 'close' }); }
  }
  function rtConnect() {
    if (rt.es || typeof EventSource === 'undefined') return;
    var es;
    try { es = new EventSource('/api/realtime/stream'); }
    catch (e) { rtScheduleReconnect(); return; }
    rt.es = es; rt.lastAttempt = Date.now();
    es.onopen = function () {
      rt.isOpen = true; rt.backoff = 1000; rt.lastAt = Date.now();
      rtEmit('open', { type: 'open' });
    };
    es.onerror = function () {
      // CONNECTING: o próprio navegador tenta de novo. CLOSED (ex.:
      // 401/404/servidor fora): reconecta aqui, com backoff.
      if (es.readyState === 2) { // CLOSED
        if (rt.es === es) rt.es = null;
        if (rt.isOpen) { rt.isOpen = false; rtEmit('close', { type: 'close' }); }
        rtScheduleReconnect();
      } else if (rt.isOpen) {
        rt.isOpen = false; rtEmit('close', { type: 'close' });
      }
    };
    RT_TYPES.forEach(function (type) {
      es.addEventListener(type, function (ev) {
        rt.lastAt = Date.now();
        if (!rt.isOpen) { rt.isOpen = true; rt.backoff = 1000; rtEmit('open', { type: 'open' }); }
        var data = null;
        try { data = JSON.parse(ev.data); } catch (e) { data = null; }
        rtEmit(type, data || { type: type });
      });
    });
    es.onmessage = function (ev) { // reserva: evento sem nome
      rt.lastAt = Date.now();
      var data = null;
      try { data = JSON.parse(ev.data); } catch (e) { data = null; }
      if (data && data.type) rtEmit(String(data.type), data);
    };
  }
  // Liga quando logado, desliga ao sair; vigia fluxo morto (sem
  // heartbeat há >70s o servidor/proxy provavelmente cortou).
  function rtWatch() {
    if (rt.manualOff) return;
    if (loggedIn()) {
      if (!rt.wantOpen) { rt.wantOpen = true; rt.backoff = 1000; }
      if (!rt.es && !rt.reconnectTimer) rtConnect();
      if (rt.es && Date.now() - Math.max(rt.lastAt, rt.lastAttempt) > 70000) {
        // Sem heartbeat há >70s (ou preso conectando): fluxo morto.
        rtCloseSource(); rtScheduleReconnect();
      }
    } else if (rt.wantOpen) {
      rt.wantOpen = false;
      if (rt.reconnectTimer) { clearTimeout(rt.reconnectTimer); rt.reconnectTimer = null; }
      rtCloseSource();
    }
  }
  window.CodexRealtime = {
    on: function (type, fn) {
      if (typeof fn !== 'function') return function () {};
      (rt.handlers[type] = rt.handlers[type] || []).push(fn);
      return function () { window.CodexRealtime.off(type, fn); };
    },
    off: function (type, fn) {
      var list = rt.handlers[type];
      if (list) rt.handlers[type] = list.filter(function (f) { return f !== fn; });
    },
    connected: function () { return rt.isOpen; },
    lastEventAt: function () { return rt.lastAt; },
    connect: function () { rt.manualOff = false; rt.wantOpen = true; rtWatch(); },
    disconnect: function () {
      rt.manualOff = true; rt.wantOpen = false;
      if (rt.reconnectTimer) { clearTimeout(rt.reconnectTimer); rt.reconnectTimer = null; }
      rtCloseSource();
    }
  };
  rt.watchTimer = setInterval(rtWatch, 2000);
  rtWatch();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) rtWatch();
  });
  window.addEventListener('online', rtWatch);

  // ===================== Chamada de voz/vídeo =====================
  var FALLBACK_ICE = [{ urls: ['stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302'] }];
  var S = {
    campaignId: null,        // campanha da chamada/painel atual
    panelOpen: false,
    joining: false, inCall: false, leaving: false,
    peerId: null, iceServers: FALLBACK_ICE,
    localStream: null, micOn: true, cameraOn: false, voiceOnly: false,
    peers: {},               // peerId -> peer
    knownPeers: null,        // última lista do servidor (fora da chamada)
    peersError: false,
    status: '', statusKind: '', // '', 'ok', 'err'
    joinToken: 0,
    lastPeersFetch: 0, peersFetchBusy: false,
    signalPollTimer: null,
    seenSignals: {}, seenOrder: [],
    beaconSentFor: null,
    tabId: 'tab' + Math.random().toString(36).slice(2, 10)
  };
  var els = {}; // fab, fabLabel, fabBadge, navBtn, navBadge, panel, ...

  function openCampaign() {
    if (typeof openCampaignId !== 'undefined' && openCampaignId) return openCampaignId;
    return null;
  }
  function campaignName(id) {
    if (typeof campaigns !== 'undefined' && Array.isArray(campaigns)) {
      var c = campaigns.find(function (x) { return String(x.id) === String(id); });
      if (c && c.name) return c.name;
    }
    return 'Campanha';
  }
  function myName() {
    if (typeof me !== 'undefined' && me) return (me.profile && (me.profile.nick || me.profile.displayName)) || me.username || 'Você';
    return 'Você';
  }
  function sameCampaign(a, b) {
    return a != null && b != null && String(a) === String(b);
  }
  function peerCount() { return Object.keys(S.peers).length; }
  function peopleInCall() {
    if (S.inCall) return peerCount() + 1;
    return S.knownPeers ? S.knownPeers.length : 0;
  }

  // ---------- Estilo (prefixo .codex-call-, variáveis dos 4 temas) ----------
  function injectStyle() {
    if (document.getElementById('codex-call-style')) return;
    var st = document.createElement('style');
    st.id = 'codex-call-style';
    st.textContent = [
      '.codex-call-fab{position:fixed;right:calc(12px + env(safe-area-inset-right,0px));',
      'bottom:calc(var(--reserve-bottom,0px) + var(--map-dock-h,68px) + 12px + env(safe-area-inset-bottom,0px));',
      'z-index:345;display:flex;align-items:center;gap:7px;min-height:48px;',
      'padding:8px 16px 6px;border:3px solid var(--ink,#141414);border-radius:999px;',
      'background:var(--yellow,#ffd60a);color:var(--ink,#141414);',
      'box-shadow:var(--shadow-sm,4px 4px 0 var(--ink,#141414));',
      'font-family:var(--font-display,inherit);font-size:17px;letter-spacing:.03em;cursor:pointer}',
      '.codex-call-fab[hidden],.codex-call-panel[hidden]{display:none!important}',
      '.codex-call-dot{flex:none;width:11px;height:11px;border-radius:50%;',
      'border:2px solid var(--ink,#141414);background:var(--panel,#fffdf4)}',
      '.codex-call-fab.codex-call-live .codex-call-dot{background:var(--green,#2a9d3f)}',
      '.codex-call-badge{flex:none;min-width:24px;text-align:center;padding:0 6px;',
      'border:2px solid var(--ink,#141414);border-radius:999px;',
      'background:var(--panel,#fffdf4);color:var(--ink,#141414);',
      'font-family:var(--font-body,inherit);font-size:13px;font-weight:700;line-height:1.5}',
      '.codex-call-badge[hidden]{display:none}',
      '.codex-call-panel{position:fixed;right:calc(10px + env(safe-area-inset-right,0px));',
      'bottom:calc(var(--reserve-bottom,0px) + var(--map-dock-h,68px) + 10px + env(safe-area-inset-bottom,0px));',
      'z-index:345;width:min(440px,calc(100vw - 20px));',
      'max-height:min(720px,calc(100dvh - var(--reserve-bottom,0px) - var(--map-dock-h,68px) - 24px));',
      'display:flex;flex-direction:column;overflow:hidden;',
      'background:var(--paper,#fff6d8);color:var(--ink,#141414);',
      'border:4px solid var(--ink,#141414);border-radius:12px;',
      'box-shadow:var(--shadow,7px 7px 0 var(--ink,#141414));',
      'font-family:var(--font-body,inherit)}',
      '.codex-call-head{flex:none;display:flex;align-items:center;gap:9px;',
      'background:var(--yellow,#ffd60a);border-bottom:4px solid var(--ink,#141414);',
      'padding:8px 10px}',
      '.codex-call-head-main{flex:1;min-width:0}',
      '.codex-call-title{display:block;font-family:var(--font-display,inherit);',
      'font-size:21px;line-height:1.05;letter-spacing:.03em;white-space:nowrap;',
      'overflow:hidden;text-overflow:ellipsis}',
      '.codex-call-sub{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;opacity:.85}',
      '.codex-call-rt{flex:none;width:10px;height:10px;border-radius:50%;',
      'border:2px solid var(--ink,#141414);background:var(--red,#d62828)}',
      '.codex-call-rt.codex-call-rt-on{background:var(--green,#2a9d3f)}',
      '.codex-call-min{flex:none;min-width:44px;min-height:44px;padding:2px 10px 0;',
      'background:var(--panel,#fffdf4);color:var(--ink,#141414);',
      'border:3px solid var(--ink,#141414);border-radius:8px;',
      'box-shadow:2px 2px 0 var(--ink,#141414);font-size:17px;cursor:pointer}',
      '.codex-call-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:10px}',
      '.codex-call-status{margin:0 0 9px;padding:8px 10px;font-weight:700;',
      'background:var(--yellow-soft,#ffe45e);border:3px solid var(--ink,#141414);border-radius:8px}',
      '.codex-call-status[hidden]{display:none}',
      '.codex-call-status.codex-call-err{background:var(--panel,#fffdf4);',
      'border-color:var(--red,#d62828);color:var(--red,#d62828)}',
      '.codex-call-who{margin:0 0 10px;font-weight:700}',
      '.codex-call-who ul{margin:5px 0 0;padding-left:20px;font-weight:400}',
      '.codex-call-note{margin:9px 0 0;font-size:13.5px;opacity:.85}',
      '.codex-call-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:9px}',
      '.codex-call-tile{position:relative;aspect-ratio:4/3;overflow:hidden;',
      'background:#111;border:3px solid var(--ink,#141414);border-radius:9px}',
      '.codex-call-tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#111}',
      '.codex-call-tile.codex-call-local video{transform:scaleX(-1)}',
      '.codex-call-avatar{position:absolute;inset:0;display:grid;place-items:center;',
      'background:var(--blue,#1d7fd1);color:#fff;',
      'font-family:var(--font-display,inherit);font-size:46px}',
      '.codex-call-avatar[hidden]{display:none}',
      '.codex-call-name{position:absolute;left:6px;bottom:6px;max-width:calc(100% - 12px);',
      'padding:1px 9px;border:2px solid var(--ink,#141414);border-radius:999px;',
      'background:var(--panel,#fffdf4);color:var(--ink,#141414);',
      'font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.codex-call-tile-state{position:absolute;right:6px;top:6px;padding:0 8px;',
      'border:2px solid var(--ink,#141414);border-radius:999px;',
      'background:var(--yellow-soft,#ffe45e);color:var(--ink,#141414);',
      'font-size:12px;font-weight:700}',
      '.codex-call-tile-state[hidden]{display:none}',
      '.codex-call-controls{flex:none;display:flex;flex-wrap:wrap;gap:8px;',
      'padding:10px;border-top:4px solid var(--ink,#141414);background:var(--panel,#fffdf4)}',
      '.codex-call-btn{flex:1 1 auto;min-height:52px;padding:8px 12px 6px;',
      'border:3px solid var(--ink,#141414);border-radius:10px;cursor:pointer;',
      'background:var(--panel,#fffdf4);color:var(--ink,#141414);',
      'box-shadow:3px 3px 0 var(--ink,#141414);',
      'font-family:var(--font-display,inherit);font-size:16.5px;letter-spacing:.02em}',
      '.codex-call-btn:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--ink,#141414)}',
      '.codex-call-btn[disabled]{opacity:.45;cursor:default}',
      '.codex-call-btn.codex-call-primary{background:var(--green,#2a9d3f);color:#fff}',
      '.codex-call-btn.codex-call-danger{background:var(--red,#d62828);color:#fff}',
      '.codex-call-btn.codex-call-off{background:var(--red,#d62828);color:#fff}',
      '.codex-call-btn.codex-call-on{background:var(--yellow,#ffd60a)}',
      '.codex-call-navbtn .codex-call-badge{margin-left:5px}',
      // Neon: tinta clara sobre ciano não lê; botões amarelos ganham texto escuro.
      'html[data-theme="neon"] .codex-call-fab,',
      'html[data-theme="neon"] .codex-call-head,',
      'html[data-theme="neon"] .codex-call-btn.codex-call-on{color:#031018}',
      'html[data-theme="neon"] .codex-call-panel{border-color:var(--yellow,#00f5ff)}',
      'html[data-theme="neon"] .codex-call-status{background:var(--yellow-soft,#122a55)}',
      'html[data-theme="neon"] .codex-call-status.codex-call-err{color:var(--red,#ff2e88)}',
      '@media(max-width:640px){',
      '.codex-call-panel{width:calc(100vw - 16px);right:8px;',
      'max-height:min(68dvh,calc(100dvh - var(--reserve-bottom,0px) - var(--map-dock-h,68px) - 16px))}',
      '.codex-call-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}',
      '.codex-call-tile{aspect-ratio:1/1}',
      '.codex-call-btn{flex:1 1 40%;font-size:16px}',
      '.codex-call-fab{font-size:16px;padding:7px 13px 5px}}',
      '@media(prefers-reduced-motion:reduce){.codex-call-btn:active{transform:none}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  // ---------- UI ----------
  function buildUi() {
    if (els.fab) return;
    injectStyle();
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'codex-call-fab';
    fab.hidden = true;
    fab.setAttribute('aria-label', 'Abrir a chamada de voz e vídeo da campanha');
    fab.innerHTML = '<span class="codex-call-dot" aria-hidden="true"></span>' +
      '<span class="codex-call-fab-label">📞 Chamada</span>' +
      '<span class="codex-call-badge" hidden></span>';
    fab.addEventListener('click', function () { openPanel(); });
    document.body.appendChild(fab);
    els.fab = fab;
    els.fabLabel = fab.querySelector('.codex-call-fab-label');
    els.fabBadge = fab.querySelector('.codex-call-badge');

    var panel = document.createElement('section');
    panel.className = 'codex-call-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Chamada de voz e vídeo da campanha');
    panel.innerHTML =
      '<div class="codex-call-head">' +
        '<div class="codex-call-head-main">' +
          '<span class="codex-call-title">📞 Chamada da mesa</span>' +
          '<span class="codex-call-sub"><span class="codex-call-rt" aria-hidden="true"></span>' +
          '<span class="codex-call-sub-text">fora da chamada</span></span>' +
        '</div>' +
        '<button type="button" class="codex-call-min" aria-label="Minimizar a chamada (continua na ligação)">▾</button>' +
      '</div>' +
      '<div class="codex-call-body">' +
        '<p class="codex-call-status" role="status" aria-live="polite" hidden></p>' +
        '<div class="codex-call-idle">' +
          '<div class="codex-call-who"></div>' +
          '<p class="codex-call-note">Sala de voz/vídeo só desta campanha, direto entre os ' +
          'navegadores da mesa. O navegador vai pedir microfone (e câmera, se entrar com vídeo). ' +
          'Funciona melhor com pouca gente (até umas 4–6 pessoas).</p>' +
        '</div>' +
        '<div class="codex-call-grid" hidden></div>' +
      '</div>' +
      '<div class="codex-call-controls"></div>';
    document.body.appendChild(panel);
    els.panel = panel;
    els.title = panel.querySelector('.codex-call-title');
    els.subText = panel.querySelector('.codex-call-sub-text');
    els.rtDot = panel.querySelector('.codex-call-rt');
    els.status = panel.querySelector('.codex-call-status');
    els.idle = panel.querySelector('.codex-call-idle');
    els.who = panel.querySelector('.codex-call-who');
    els.grid = panel.querySelector('.codex-call-grid');
    els.controls = panel.querySelector('.codex-call-controls');
    panel.querySelector('.codex-call-min').addEventListener('click', closePanel);
    panel.addEventListener('pointerdown', function () {
      panel.querySelectorAll('video').forEach(function (v) {
        if (v.paused && v.srcObject) {
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        }
      });
    });
    renderControls();
  }
  // Atalho também na gaveta da campanha (nav estática do index).
  function mountNavButton() {
    if (els.navBtn) return;
    var nav = document.querySelector('.campaign-drawer-nav');
    if (!nav) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'codex-call-navbtn';
    b.innerHTML = '📞 Chamada<span class="codex-call-badge" hidden></span>';
    b.addEventListener('click', function () { openPanel(); });
    nav.appendChild(b);
    els.navBtn = b;
    els.navBadge = b.querySelector('.codex-call-badge');
  }
  function setStatus(text, kind) {
    S.status = text || ''; S.statusKind = kind || '';
    if (!els.status) return;
    els.status.textContent = S.status;
    els.status.hidden = !S.status;
    els.status.classList.toggle('codex-call-err', S.statusKind === 'err');
  }
  function controlButton(label, cls, onClick, opts) {
    opts = opts || {};
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'codex-call-btn' + (cls ? ' ' + cls : '');
    b.textContent = label;
    if (opts.pressed != null) b.setAttribute('aria-pressed', opts.pressed ? 'true' : 'false');
    if (opts.label) b.setAttribute('aria-label', opts.label);
    if (opts.disabled) b.disabled = true;
    b.addEventListener('click', onClick);
    return b;
  }
  var controlsSig = null, whoSig = null;
  function renderControls() {
    if (!els.controls) return;
    var sig = [S.joining, S.inCall, S.micOn, S.cameraOn, S.voiceOnly].join('|');
    if (sig === controlsSig) return; // não rouba foco/toque a cada render
    controlsSig = sig;
    els.controls.innerHTML = '';
    if (S.joining) {
      els.controls.appendChild(controlButton('Entrando…', '', function () {},
        { disabled: true }));
      els.controls.appendChild(controlButton('Cancelar', 'codex-call-danger',
        function () { leaveCall('Você cancelou a entrada na chamada.'); }));
      return;
    }
    if (!S.inCall) {
      els.controls.appendChild(controlButton('🎥 Entrar com vídeo',
        'codex-call-primary', function () { joinCall(true); }));
      els.controls.appendChild(controlButton('🎙️ Entrar só voz', '',
        function () { joinCall(false); }));
      return;
    }
    els.controls.appendChild(controlButton(
      S.micOn ? '🎙️ Mudo' : '🔇 Desmutar',
      S.micOn ? '' : 'codex-call-off',
      function () { setMic(!S.micOn); },
      { pressed: !S.micOn, label: S.micOn ? 'Silenciar meu microfone' : 'Ligar meu microfone' }));
    els.controls.appendChild(controlButton(
      S.cameraOn ? '📷 Câmera desligar' : '📷 Câmera ligar',
      S.cameraOn ? '' : 'codex-call-off',
      function () { setCamera(!S.cameraOn); },
      { pressed: S.cameraOn, label: S.cameraOn ? 'Desligar minha câmera' : 'Ligar minha câmera' }));
    els.controls.appendChild(controlButton(
      S.voiceOnly ? '🎧 Só voz: ligado' : '🎧 Só voz',
      S.voiceOnly ? 'codex-call-on' : '',
      function () { setVoiceOnly(!S.voiceOnly); },
      { pressed: S.voiceOnly, label: 'Alternar modo só voz (sem câmera)' }));
    els.controls.appendChild(controlButton('📞 Sair', 'codex-call-danger',
      function () { leaveCall('Você saiu da chamada.'); },
      { label: 'Sair da chamada' }));
  }
  function renderWho() {
    if (!els.who) return;
    var sig = S.knownPeers == null ? ('?' + S.peersError)
      : S.knownPeers.map(function (p) { return p.peerId + ':' + p.name; }).join(',');
    if (sig === whoSig) return;
    whoSig = sig;
    els.who.innerHTML = '';
    var p = document.createElement('p');
    p.style.margin = '0';
    if (S.knownPeers == null) {
      p.textContent = S.peersError
        ? 'Não consegui ver quem está na chamada agora.'
        : 'Vendo quem está na chamada…';
      els.who.appendChild(p);
      return;
    }
    if (!S.knownPeers.length) {
      p.textContent = 'Ninguém na chamada ainda. Entre e chame a mesa!';
      els.who.appendChild(p);
      return;
    }
    p.textContent = 'Na chamada agora (' + S.knownPeers.length + '):';
    els.who.appendChild(p);
    var ul = document.createElement('ul');
    S.knownPeers.forEach(function (peer) {
      var li = document.createElement('li');
      li.innerHTML = window.nickHtml
        ? nickHtml(peer.name || 'Jogador', peer.nickStyle)
        : (peer.name || 'Jogador');
      ul.appendChild(li);
    });
    els.who.appendChild(ul);
  }
  function connectionSummary() {
    if (S.joining) return 'entrando…';
    if (!S.inCall) {
      var n = peopleInCall();
      return n ? n + (n === 1 ? ' pessoa na chamada' : ' pessoas na chamada')
        : 'fora da chamada';
    }
    var total = peerCount();
    if (!total) return 'na chamada · esperando a mesa';
    var connected = Object.keys(S.peers).filter(function (id) {
      return S.peers[id].state === 'connected';
    }).length;
    if (connected === total) return 'na chamada · ' + (total + 1) + ' pessoas · conectado';
    return 'na chamada · ' + (total + 1) + ' pessoas · conectando ' +
      connected + '/' + total + '…';
  }
  function render() {
    if (!els.fab) return;
    var camp = openCampaign();
    var showFab = !!camp && !S.panelOpen;
    els.fab.hidden = !showFab;
    els.panel.hidden = !S.panelOpen;
    var n = peopleInCall();
    els.fab.classList.toggle('codex-call-live', S.inCall);
    els.fabLabel.textContent = S.inCall ? '📞 Em chamada' : '📞 Chamada';
    [els.fabBadge, els.navBadge].forEach(function (badge) {
      if (!badge) return;
      badge.textContent = n || '';
      badge.hidden = !n;
    });
    els.title.textContent = '📞 ' + campaignName(S.campaignId || camp);
    els.subText.textContent = connectionSummary() +
      (window.CodexRealtime.connected() ? '' : ' · tempo real reconectando…');
    els.rtDot.classList.toggle('codex-call-rt-on', window.CodexRealtime.connected());
    els.idle.hidden = S.inCall || S.joining;
    els.grid.hidden = !(S.inCall || S.joining);
    if (!S.inCall && !S.joining) renderWho();
    renderControls();
  }
  function openPanel() {
    buildUi(); mountNavButton();
    if (!S.campaignId) S.campaignId = openCampaign();
    S.panelOpen = true;
    render();
    refreshPeers(true);
  }
  function closePanel() { // minimiza; a chamada continua
    S.panelOpen = false;
    render();
  }

  // ---------- Tiles de vídeo ----------
  function makeTile(name, isLocal, nickStyle) {
    var tile = document.createElement('div');
    tile.className = 'codex-call-tile' + (isLocal ? ' codex-call-local' : '');
    var avatar = document.createElement('div');
    avatar.className = 'codex-call-avatar';
    avatar.textContent = (name || '?').trim().slice(0, 1).toUpperCase() || '?';
    var video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    if (isLocal) { video.muted = true; video.setAttribute('muted', ''); }
    var state = document.createElement('span');
    state.className = 'codex-call-tile-state';
    state.hidden = true;
    var label = document.createElement('span');
    label.className = 'codex-call-name';
    label.innerHTML = window.nickHtml ? nickHtml(name, nickStyle) : name;
    tile.appendChild(video);
    tile.appendChild(avatar);
    tile.appendChild(state);
    tile.appendChild(label);
    return { tile: tile, video: video, avatar: avatar, state: state, label: label };
  }
  function updateTileVideo(parts, stream) {
    if (parts.video.srcObject !== stream) parts.video.srcObject = stream || null;
    var hasVideo = !!(stream && stream.getVideoTracks().some(function (t) {
      return t.readyState === 'live' && t.enabled && !t.muted;
    }));
    parts.avatar.hidden = hasVideo;
    // O <video> nunca some (display:none pode pausar o áudio no
    // celular): sem imagem, o avatar cobre ele por cima.
    if (stream && parts.video.paused) {
      var p = parts.video.play();
      if (p && p.catch) p.catch(function () {
        if (!parts.video.muted && S.inCall) {
          setStatus('Toque no painel da chamada pra liberar o som da mesa.');
        }
      });
    }
  }
  var localTile = null;
  function showLocalTile() {
    if (!localTile) {
      localTile = makeTile(myName() + ' (você)', true,
        me && me.profile && me.profile.nickStyle);
      els.grid.insertBefore(localTile.tile, els.grid.firstChild);
    }
    localTile.label.innerHTML = (window.nickHtml
      ? nickHtml(myName(), me && me.profile && me.profile.nickStyle)
      : myName()) + ' (você)' +
      (S.micOn ? '' : ' · mudo') + (S.voiceOnly ? ' · só voz' : '');
    updateTileVideo(localTile, S.localStream);
  }
  function dropLocalTile() {
    if (localTile) { localTile.tile.remove(); localTile = null; }
  }

  // ---------- Mídia local ----------
  function mediaErrorText(e, wantedVideo) {
    var name = e && e.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Microfone' + (wantedVideo ? '/câmera' : '') + ' bloqueado. ' +
        'Toque no cadeado (ou nas permissões do site) na barra do navegador, ' +
        'permita microfone' + (wantedVideo ? ' e câmera' : '') + ' e tente de novo.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'Não achei microfone neste aparelho. Conecte um fone/microfone e tente de novo.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Microfone/câmera ocupado por outro app. Feche o outro app e tente de novo.';
    }
    return 'Não consegui abrir o microfone' + (wantedVideo ? '/câmera' : '') +
      (e && e.message ? ' (' + e.message + ')' : '') + '.';
  }
  function getMedia(wantVideo) {
    if (!window.isSecureContext || !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error(
        'Chamada precisa de conexão segura (HTTPS) e de um navegador com ' +
        'suporte a microfone/câmera.'));
    }
    var audio = { echoCancellation: true, noiseSuppression: true,
      autoGainControl: true };
    var attempts = wantVideo ? [
      { audio: audio, video: { width: { ideal: 640 }, height: { ideal: 360 },
        frameRate: { ideal: 24 }, facingMode: 'user' } },
      { audio: audio, video: true },
      { audio: audio } // sem câmera/permissão de câmera: entra só voz
    ] : [{ audio: audio }];
    var lastErr = null;
    function tryNext(i) {
      if (i >= attempts.length) throw lastErr;
      return navigator.mediaDevices.getUserMedia(attempts[i])
        .catch(function (e) {
          lastErr = e;
          // Câmera negada: não pede de novo, cai direto pro só-voz.
          if ((e.name === 'NotAllowedError' || e.name === 'SecurityError') &&
              attempts[i].video && i < attempts.length - 1) {
            return tryNext(attempts.length - 1);
          }
          return tryNext(i + 1);
        });
    }
    return tryNext(0);
  }
  function localTrack(kind) {
    if (!S.localStream) return null;
    var tracks = kind === 'audio' ? S.localStream.getAudioTracks()
      : S.localStream.getVideoTracks();
    return tracks.find(function (t) { return t.readyState === 'live'; }) || null;
  }
  function setMic(on) {
    S.micOn = !!on;
    var t = localTrack('audio');
    if (t) t.enabled = S.micOn;
    showLocalTile(); render();
  }
  function senderFor(peer, kind) {
    var tr = peer.pc.getTransceivers().find(function (x) {
      return x.sender && ((x.sender.track && x.sender.track.kind === kind) ||
        (x.receiver && x.receiver.track && x.receiver.track.kind === kind));
    });
    return tr || null;
  }
  function setCamera(on) {
    if (!S.inCall) return Promise.resolve();
    if (!on) {
      var t = localTrack('video');
      if (t) { t.stop(); S.localStream.removeTrack(t); }
      Object.keys(S.peers).forEach(function (id) {
        var tr = senderFor(S.peers[id], 'video');
        if (tr) {
          tr.sender.replaceTrack(null).catch(function () {});
          if (tr.direction === 'sendrecv') tr.direction = 'recvonly';
          makeOffer(S.peers[id]); // avisa a mesa (some o vídeo, fica o avatar)
        }
      });
      S.cameraOn = false;
      showLocalTile(); render();
      return Promise.resolve();
    }
    if (localTrack('video')) {
      S.cameraOn = true; S.voiceOnly = false;
      showLocalTile(); render();
      return Promise.resolve();
    }
    return navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 360 },
        frameRate: { ideal: 24 }, facingMode: 'user' }
    }).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: true });
    }).then(function (stream) {
      var track = stream.getVideoTracks()[0];
      if (!track) throw new Error('Sem câmera disponível.');
      if (!S.inCall) { track.stop(); return; }
      S.localStream.addTrack(track);
      S.cameraOn = true; S.voiceOnly = false;
      Object.keys(S.peers).forEach(function (id) {
        var peer = S.peers[id];
        var tr = senderFor(peer, 'video');
        if (tr) {
          tr.direction = 'sendrecv';
          tr.sender.replaceTrack(track).catch(function () {});
        } else {
          peer.pc.addTrack(track, S.localStream);
        }
        makeOffer(peer);
      });
      setStatus('');
      showLocalTile(); render();
    }).catch(function (e) {
      setStatus(mediaErrorText(e, true), 'err');
      render();
    });
  }
  function setVoiceOnly(on) {
    S.voiceOnly = !!on;
    if (on) {
      return setCamera(false).then(function () {
        S.voiceOnly = true; showLocalTile(); render();
      });
    }
    return setCamera(true);
  }

  // ---------- Sinalização ----------
  function sendSignal(peerId, kind, payload) {
    if (!S.campaignId || !peerId) return Promise.resolve();
    return apiCall('/api/call/signal', {
      campaignId: S.campaignId, toPeerId: peerId, kind: kind,
      payload: payload == null ? null : payload
    }).catch(function () { /* peer saiu no meio: o peers/leave limpa */ });
  }
  // Fila por peer: oferta antes dos ICE dela, na ordem.
  function queueSignal(peer, kind, payload) {
    peer.signalChain = (peer.signalChain || Promise.resolve())
      .then(function () { return sendSignal(peer.peerId, kind, payload); });
    return peer.signalChain;
  }
  function signalFingerprint(msg) {
    try {
      return [msg.kind, msg.fromPeerId,
        JSON.stringify(msg.payload || null)].join('|');
    } catch (e) { return msg.kind + '|' + msg.fromPeerId; }
  }
  function alreadySeen(msg) {
    // SSE + fila de reserva podem entregar o mesmo sinal 2x.
    if (msg.kind === 'join' || msg.kind === 'leave') return false;
    var fp = signalFingerprint(msg);
    if (S.seenSignals[fp]) return true;
    S.seenSignals[fp] = Date.now();
    S.seenOrder.push(fp);
    if (S.seenOrder.length > 240) {
      S.seenOrder.splice(0, S.seenOrder.length - 240)
        .forEach(function (old) { delete S.seenSignals[old]; });
    }
    return false;
  }

  // ---------- Peers (mesh + perfect negotiation) ----------
  function ensureTransceivers(peer) {
    ['audio', 'video'].forEach(function (kind) {
      if (senderFor(peer, kind)) return;
      var track = localTrack(kind);
      if (track) peer.pc.addTrack(track, S.localStream);
      else peer.pc.addTransceiver(kind, { direction: 'recvonly' });
    });
  }
  function createPeer(info, initiator) {
    var existing = S.peers[info.peerId];
    if (existing) {
      if (info.name) {
        existing.name = info.name;
        if (info.nickStyle !== undefined) existing.nickStyle = info.nickStyle;
        existing.parts.label.innerHTML = window.nickHtml
          ? nickHtml(info.name, existing.nickStyle) : info.name;
      }
      return existing;
    }
    var pc = new RTCPeerConnection({ iceServers: S.iceServers });
    var peer = {
      peerId: info.peerId, userId: info.userId, name: info.name || 'Jogador',
      nickStyle: info.nickStyle || '',
      pc: pc, state: 'new', remoteStream: new MediaStream(),
      // Educado (polite) = menor peerId: é quem faz rollback no glare.
      polite: String(S.peerId) < String(info.peerId),
      makingOffer: false, ignoreOffer: false,
      suppressNegotiation: !initiator, // quem entra espera a oferta de quem já estava
      pendingIce: [], signalChain: Promise.resolve(),
      absentPolls: 0, restartTries: 0, fallbackTimer: null, parts: null
    };
    peer.parts = makeTile(peer.name, false, peer.nickStyle);
    peer.parts.state.textContent = 'conectando…';
    peer.parts.state.hidden = false;
    els.grid.appendChild(peer.parts.tile);
    S.peers[info.peerId] = peer;

    ensureTransceivers(peer);

    pc.onicecandidate = function (ev) {
      queueSignal(peer, 'ice',
        ev.candidate ? ev.candidate.toJSON() : null);
    };
    pc.ontrack = function (ev) {
      var stream = (ev.streams && ev.streams[0]) || peer.remoteStream;
      if (!stream.getTracks().includes(ev.track)) stream.addTrack(ev.track);
      peer.remoteStream = stream;
      ['mute', 'unmute', 'ended'].forEach(function (name) {
        ev.track.addEventListener(name, function () {
          updateTileVideo(peer.parts, peer.remoteStream);
        });
      });
      updateTileVideo(peer.parts, peer.remoteStream);
    };
    pc.onnegotiationneeded = function () {
      if (peer.suppressNegotiation) return;
      makeOffer(peer);
    };
    pc.onconnectionstatechange = function () {
      peer.state = pc.connectionState;
      if (peer.state === 'connected') {
        peer.restartTries = 0;
        peer.parts.state.hidden = true;
      } else if (peer.state === 'disconnected') {
        peer.parts.state.textContent = 'reconectando…';
        peer.parts.state.hidden = false;
        setTimeout(function () {
          if (S.peers[peer.peerId] === peer &&
              pc.connectionState === 'disconnected') restartPeer(peer);
        }, 3500);
      } else if (peer.state === 'failed') {
        peer.parts.state.textContent = 'falhou — tentando de novo…';
        peer.parts.state.hidden = false;
        restartPeer(peer);
      } else if (peer.state === 'closed') {
        peer.parts.state.textContent = 'saiu';
        peer.parts.state.hidden = false;
      } else {
        peer.parts.state.textContent = 'conectando…';
        peer.parts.state.hidden = false;
      }
      render();
    };
    if (!initiator) {
      // Reserva: se quem já estava não oferecer (sinal perdido),
      // oferece daqui mesmo assim — o glare é resolvido no polite.
      peer.fallbackTimer = setTimeout(function () {
        if (S.peers[peer.peerId] !== peer) return;
        peer.suppressNegotiation = false;
        if (!pc.remoteDescription && pc.signalingState === 'stable') {
          makeOffer(peer);
        }
      }, 5000);
    }
    render();
    return peer;
  }
  function dropPeer(peerId) {
    var peer = S.peers[peerId];
    if (!peer) return;
    delete S.peers[peerId];
    if (peer.fallbackTimer) clearTimeout(peer.fallbackTimer);
    try { peer.pc.onicecandidate = null; peer.pc.ontrack = null; } catch (e) {}
    try { peer.pc.close(); } catch (e) {}
    if (peer.parts) {
      peer.parts.video.srcObject = null;
      peer.parts.tile.remove();
    }
    render();
  }
  function setLocal(pc, isAnswer, iceRestart) {
    // setLocalDescription() sem argumento é o caminho moderno;
    // navegador antigo cai pra createOffer/createAnswer.
    if (!iceRestart) {
      try {
        var p = pc.setLocalDescription();
        if (p && p.catch) {
          return p.catch(function () { return setLocalExplicit(pc, isAnswer); });
        }
        return Promise.resolve();
      } catch (e) { return setLocalExplicit(pc, isAnswer); }
    }
    return setLocalExplicit(pc, false, true);
  }
  function setLocalExplicit(pc, isAnswer, iceRestart) {
    var make = isAnswer ? pc.createAnswer()
      : pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
    return make.then(function (desc) { return pc.setLocalDescription(desc); });
  }
  function makeOffer(peer, iceRestart) {
    var pc = peer.pc;
    if (!S.inCall || peer.makingOffer || pc.signalingState === 'closed' ||
        (peer.suppressNegotiation && !iceRestart)) {
      return Promise.resolve();
    }
    peer.makingOffer = true;
    var offer = setLocal(pc, false, iceRestart);
    return offer.then(function () {
      var desc = pc.localDescription;
      if (desc) return queueSignal(peer, 'offer',
        { type: desc.type, sdp: desc.sdp });
    }).catch(function () { /* renegociação disputa: o próximo evento resolve */ })
      .then(function () { peer.makingOffer = false; });
  }
  function restartPeer(peer) {
    if (!S.inCall || peer.restartTries >= 2) {
      if (peer.restartTries >= 2) {
        peer.parts.state.textContent = 'não conectou';
        peer.parts.state.hidden = false;
        setStatus('Não consegui conectar com ' + peer.name + '. Rede muito ' +
          'fechada (sem TURN) pode bloquear a chamada; sair e entrar de ' +
          'novo às vezes resolve.', 'err');
        render();
      }
      return;
    }
    peer.restartTries++;
    peer.suppressNegotiation = false;
    try { peer.pc.restartIce(); } catch (e) {}
    makeOffer(peer, true);
  }
  function flushIce(peer) {
    var queued = peer.pendingIce.splice(0);
    queued.forEach(function (cand) { addIce(peer, cand); });
  }
  function addIce(peer, payload) {
    var cand = payload;
    if (cand && cand.candidate && typeof cand.candidate === 'object') {
      cand = cand.candidate; // tolera {candidate: {...}}
    }
    if (!peer.pc.remoteDescription) { peer.pendingIce.push(payload); return; }
    peer.pc.addIceCandidate(cand || null).catch(function () {
      if (!peer.ignoreOffer) { /* candidato velho/duplicado: ignora */ }
    });
  }
  function descriptionOf(payload) {
    if (!payload) return null;
    if (payload.type && payload.sdp) return { type: payload.type, sdp: payload.sdp };
    if (payload.description) return descriptionOf(payload.description);
    return null;
  }
  function handleSignal(msg) {
    if (!msg || !msg.fromPeerId || msg.fromPeerId === S.peerId) return;
    if (S.campaignId && msg.campaignId != null &&
        !sameCampaign(msg.campaignId, S.campaignId)) return;
    if (msg.kind === 'join' || msg.kind === 'leave' || msg.kind === 'bye') {
      refreshPeers(true);
    }
    if (!S.inCall) return; // fora da chamada: só o selo/lista atualiza
    if (alreadySeen(msg)) return;
    var peer = S.peers[msg.fromPeerId];
    if (msg.kind === 'leave' || msg.kind === 'bye') {
      if (peer) dropPeer(msg.fromPeerId);
      return;
    }
    if (!peer) {
      // join/offer de quem eu ainda não conhecia: quem já estava
      // (eu) oferece; se veio oferta, só respondo.
      peer = createPeer({ peerId: msg.fromPeerId, userId: msg.fromUserId,
        name: msg.fromName, nickStyle: msg.fromNickStyle }, msg.kind === 'join');
      if (msg.kind === 'join') return; // onnegotiationneeded oferece
    }
    var pc = peer.pc;
    if (msg.kind === 'offer') {
      var desc = descriptionOf(msg.payload);
      if (!desc) return;
      var collision = peer.makingOffer || pc.signalingState !== 'stable';
      peer.ignoreOffer = !peer.polite && collision;
      if (peer.ignoreOffer) return;
      peer.suppressNegotiation = false;
      var chain = Promise.resolve();
      if (collision) {
        chain = pc.setLocalDescription({ type: 'rollback' }).catch(function () {});
      }
      chain.then(function () { return pc.setRemoteDescription(desc); })
        .then(function () {
          flushIce(peer);
          return setLocal(pc, true);
        })
        .then(function () {
          var answer = pc.localDescription;
          if (answer) return queueSignal(peer, 'answer',
            { type: answer.type, sdp: answer.sdp });
        })
        .catch(function () { /* oferta velha após rollback: a nova chega */ });
    } else if (msg.kind === 'answer') {
      var ans = descriptionOf(msg.payload);
      if (!ans || pc.signalingState !== 'have-local-offer') return;
      pc.setRemoteDescription(ans)
        .then(function () { flushIce(peer); })
        .catch(function () {});
    } else if (msg.kind === 'ice') {
      addIce(peer, msg.payload);
    }
  }

  // ---------- Quem está na chamada (lista + keepalive) ----------
  function refreshPeers(force) {
    var camp = S.inCall || S.joining ? S.campaignId : openCampaign();
    if (!camp || !loggedIn()) return Promise.resolve();
    var now = Date.now();
    if (S.peersFetchBusy || now - S.lastPeersFetch < (force ? 1200 : 12000)) {
      if (force && !S.peersTrailing) {
        S.peersTrailing = setTimeout(function () {
          S.peersTrailing = null; refreshPeers(true);
        }, 1600);
      }
      return Promise.resolve();
    }
    S.peersFetchBusy = true;
    S.lastPeersFetch = now;
    return apiCall('/api/call/peers?campaignId=' + encodeURIComponent(camp))
      .then(function (d) {
        S.peersError = false;
        if (S.inCall && sameCampaign(camp, S.campaignId) &&
            d.inCall === false) {
          rejoinCall(); // peer expirou no servidor (aba escondida etc.)
          return;
        }
        var list = Array.isArray(d.peers) ? d.peers : [];
        if (S.inCall && sameCampaign(camp, S.campaignId)) {
          // Descobre quem entrou sem sinal e limpa fantasma (saiu sem
          // avisar, expirou ou reentrou com outro peerId).
          var seen = {};
          list.forEach(function (info) {
            seen[info.peerId] = true;
            var peer = S.peers[info.peerId];
            if (peer) { peer.absentPolls = 0; return; }
            Object.keys(S.peers).forEach(function (id) {
              if (info.userId != null &&
                  String(S.peers[id].userId) === String(info.userId)) {
                dropPeer(id); // mesmo usuário, peer novo: o velho morreu
              }
            });
            createPeer(info, true);
          });
          Object.keys(S.peers).forEach(function (id) {
            if (seen[id]) return;
            var peer = S.peers[id];
            peer.absentPolls++;
            if (peer.absentPolls >= 2 || peer.state === 'failed' ||
                peer.state === 'disconnected' || peer.state === 'closed') {
              dropPeer(id);
            }
          });
          S.knownPeers = list;
        } else if (!S.inCall && !S.joining) {
          S.knownPeers = list;
        }
        render();
      })
      .catch(function () {
        S.peersError = true;
        if (!S.inCall) S.knownPeers = null;
        render();
      })
      .then(function () { S.peersFetchBusy = false; });
  }
  // Reserva sem SSE: busca os sinais na fila do servidor.
  function pollSignals() {
    if (!S.inCall || S.signalPollBusy ||
        window.CodexRealtime.connected()) return;
    S.signalPollBusy = true;
    apiCall('/api/call/signals?campaignId=' +
      encodeURIComponent(S.campaignId))
      .then(function (d) {
        (d.signals || []).forEach(handleSignal);
      })
      .catch(function () {})
      .then(function () { S.signalPollBusy = false; });
  }
  // O servidor expirou meu peer (90s sem sinal, ex.: aba escondida
  // com timer estrangulado): reentra com a mesma mídia, sem pedir
  // permissão de novo. Quem já estava oferece pro peer novo.
  function rejoinCall() {
    var now = Date.now();
    if (!S.inCall || S.rejoining || now - (S.lastRejoin || 0) < 30000) return;
    S.rejoining = true; S.lastRejoin = now;
    var camp = S.campaignId, token = S.joinToken;
    apiCall('/api/call/join', { campaignId: camp }).then(function (d) {
      S.rejoining = false;
      if (!S.inCall || token !== S.joinToken ||
          !sameCampaign(camp, S.campaignId)) return;
      Object.keys(S.peers).forEach(dropPeer);
      S.peerId = d.peerId;
      S.beaconSentFor = null;
      if (Array.isArray(d.iceServers) && d.iceServers.length) {
        S.iceServers = d.iceServers;
      }
      var peers = (Array.isArray(d.peers) ? d.peers : [])
        .filter(function (p) { return p.peerId !== S.peerId; });
      S.knownPeers = peers;
      peers.forEach(function (info) { createPeer(info, false); });
      setStatus('Reconectei você à chamada.', 'ok');
      render();
    }).catch(function () { S.rejoining = false; });
  }

  // ---------- Entrar / sair ----------
  var bc = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('codex-call');
      bc.onmessage = function (ev) {
        var d = ev.data || {};
        if (d.type === 'joined' && d.tabId !== S.tabId && S.inCall &&
            sameCampaign(d.campaignId, S.campaignId)) {
          leaveCall('Você entrou na chamada em outra aba deste navegador; ' +
            'esta aba saiu pra não duplicar o microfone.');
        }
      };
    }
  } catch (e) { bc = null; }

  function joinCall(wantVideo) {
    buildUi();
    var camp = openCampaign() || S.campaignId;
    if (!camp) {
      setStatus('Abra uma campanha primeiro pra entrar na chamada dela.', 'err');
      render(); return Promise.resolve();
    }
    if (S.inCall || S.joining) return Promise.resolve();
    if (typeof RTCPeerConnection === 'undefined') {
      setStatus('Este navegador não suporta chamada de voz/vídeo (WebRTC).', 'err');
      render(); return Promise.resolve();
    }
    S.campaignId = camp;
    S.joining = true;
    S.voiceOnly = !wantVideo;
    var token = ++S.joinToken;
    setStatus(wantVideo ? 'Pedindo microfone e câmera…' : 'Pedindo microfone…');
    render();
    return getMedia(wantVideo).then(function (stream) {
      if (token !== S.joinToken) { // cancelou enquanto pedia permissão
        stream.getTracks().forEach(function (t) { t.stop(); });
        return null;
      }
      S.localStream = stream;
      S.micOn = true;
      S.cameraOn = !!localTrack('video');
      S.voiceOnly = !S.cameraOn;
      showLocalTile();
      S.mediaNote = wantVideo && !S.cameraOn
        ? 'Sem câmera (ou sem permissão pra ela): você entrou só com voz.'
        : '';
      setStatus(S.mediaNote || 'Entrando na chamada…');
      render();
      return apiCall('/api/call/join', { campaignId: camp });
    }).then(function (d) {
      if (!d) return;
      if (token !== S.joinToken) { // cancelou no meio: avisa e limpa
        apiCall('/api/call/leave', { campaignId: camp, peerId: d.peerId })
          .catch(function () {});
        return;
      }
      S.peerId = d.peerId;
      S.iceServers = Array.isArray(d.iceServers) && d.iceServers.length
        ? d.iceServers : FALLBACK_ICE;
      S.joining = false;
      S.inCall = true;
      S.beaconSentFor = null;
      var peers = (Array.isArray(d.peers) ? d.peers : [])
        .filter(function (p) { return p.peerId !== S.peerId; });
      S.knownPeers = peers;
      showLocalTile();
      // Quem já estava oferece pra mim; eu só preparo os peers.
      peers.forEach(function (info) { createPeer(info, false); });
      if (bc) {
        try { bc.postMessage({ type: 'joined', tabId: S.tabId,
          campaignId: camp, peerId: S.peerId }); } catch (e) {}
      }
      if (!window.CodexRealtime.connected()) {
        setStatus('Tempo real desconectado: tentando reconectar. A chamada ' +
          'pode demorar pra conectar com a mesa.', 'err');
      } else if (S.mediaNote) {
        setStatus(S.mediaNote);
      } else if (!peers.length) {
        setStatus('Você é a primeira pessoa aqui. Quem entrar aparece ' +
          'automaticamente.', 'ok');
      } else {
        setStatus('');
      }
      if (peers.length >= 6) {
        setStatus('Chamada cheia (' + (peers.length + 1) + ' pessoas): em ' +
          'mesh o vídeo pode pesar; só voz ajuda.');
      }
      render();
      refreshPeers(true);
    }).catch(function (e) {
      if (token !== S.joinToken) return;
      S.joining = false;
      stopLocalMedia();
      dropLocalTile();
      // Erro do servidor (status) e o nosso de HTTPS já vêm claros;
      // erro de mídia do navegador vira instrução em português.
      var clear = e && (e.status ||
        /conexão segura|suporte a microfone/i.test(e.message || ''));
      setStatus(clear ? e.message : mediaErrorText(e, wantVideo), 'err');
      render();
    });
  }
  function stopLocalMedia() {
    if (S.localStream) {
      S.localStream.getTracks().forEach(function (t) { t.stop(); });
      S.localStream = null;
    }
    S.cameraOn = false;
  }
  function leaveCall(message) {
    var wasIn = S.inCall || S.joining;
    S.joinToken++; // cancela join em andamento
    var camp = S.campaignId, peerId = S.peerId;
    var peerIds = Object.keys(S.peers);
    S.inCall = false; S.joining = false; S.peerId = null;
    peerIds.forEach(dropPeer);
    stopLocalMedia();
    dropLocalTile();
    if (wasIn && camp && peerId) {
      peerIds.forEach(function (id) {
        apiCall('/api/call/signal', { campaignId: camp, toPeerId: id,
          kind: 'bye', payload: null }).catch(function () {});
      });
      apiCall('/api/call/leave', { campaignId: camp, peerId: peerId })
        .catch(function () {});
    }
    if (message) setStatus(message);
    render();
    refreshPeers(true);
    return Promise.resolve();
  }
  function beaconLeave() {
    if (!S.inCall || !S.campaignId || !S.peerId) return;
    if (S.beaconSentFor === S.peerId) return;
    S.beaconSentFor = S.peerId;
    var body = JSON.stringify({ campaignId: S.campaignId, peerId: S.peerId });
    try {
      var blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon &&
          navigator.sendBeacon('/api/call/leave', blob)) return;
    } catch (e) { /* cai no fetch keepalive */ }
    try {
      fetch('/api/call/leave', { method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: body })
        .catch(function () {});
    } catch (e) {}
  }
  window.addEventListener('beforeunload', beaconLeave);
  window.addEventListener('pagehide', beaconLeave);
  window.addEventListener('pageshow', function (ev) {
    // Voltou do bfcache depois do beacon: a chamada já foi encerrada
    // no servidor; limpa a UI em vez de fingir que continua.
    if (ev.persisted && S.inCall && S.beaconSentFor === S.peerId) {
      leaveCall('A chamada foi encerrada quando você saiu da página. ' +
        'Entre de novo se quiser voltar.');
    }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && S.panelOpen) closePanel();
  });

  // ---------- Acompanha campanha aberta / tempo real ----------
  window.CodexRealtime.on('call-signal', handleSignal);
  window.CodexRealtime.on('call', function (d) {
    if (!d || d.campaignId == null ||
        sameCampaign(d.campaignId, S.campaignId || openCampaign())) {
      refreshPeers(true);
    }
  });
  window.CodexRealtime.on('open', function () {
    render();
    refreshPeers(true);
  });
  window.CodexRealtime.on('close', function () { render(); });

  var lastCampaignSeen = null;
  function watchCampaign() {
    buildUi(); mountNavButton();
    var camp = openCampaign();
    if (!sameCampaign(camp, lastCampaignSeen)) {
      lastCampaignSeen = camp;
      if (S.inCall && !sameCampaign(camp, S.campaignId)) {
        leaveCall('Você saiu da campanha, então saiu da chamada também.');
      }
      if (!S.inCall) {
        S.campaignId = camp;
        S.knownPeers = null;
        S.peersError = false;
        whoSig = null;
        if (!camp) { S.panelOpen = false; setStatus(''); }
      }
      render();
      if (camp) refreshPeers(true);
      return;
    }
    // Keepalive/lista: na chamada a cada ~15s (peer expira em 90s);
    // fora, só com campanha aberta e aba visível.
    // Na chamada o keepalive vai mesmo com a aba escondida (o peer
    // expira em 90s no servidor); fora dela, só com a aba visível.
    if (camp && (S.inCall || !document.hidden)) refreshPeers(false);
    if (S.inCall) pollSignals();
    render();
  }
  setInterval(watchCampaign, 15000);
  setInterval(function () {
    // Vigia rápida só de troca de campanha (botão aparece/some na hora).
    var camp = openCampaign();
    if (!sameCampaign(camp, lastCampaignSeen)) watchCampaign();
    else if (S.inCall && !window.CodexRealtime.connected()) pollSignals();
  }, 900);
  watchCampaign();

  window.CodexCall = {
    open: openPanel,
    close: closePanel,
    toggle: function () { if (S.panelOpen) closePanel(); else openPanel(); },
    join: function (opts) { return joinCall(!(opts && opts.video === false)); },
    leave: function () { return leaveCall('Você saiu da chamada.'); },
    inCall: function () { return S.inCall; },
    state: function () {
      return {
        campaignId: S.campaignId, inCall: S.inCall, joining: S.joining,
        peerId: S.peerId, micOn: S.micOn, cameraOn: S.cameraOn,
        voiceOnly: S.voiceOnly, people: peopleInCall(),
        peers: Object.keys(S.peers).map(function (id) {
          var p = S.peers[id];
          return { peerId: p.peerId, userId: p.userId, name: p.name,
            state: p.state };
        }),
        realtime: window.CodexRealtime.connected()
      };
    }
  };
})();
