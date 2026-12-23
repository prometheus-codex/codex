// Escudo do mestre de Tormenta 20 (cliente): notas secretas,
// NPCs/monstros com PV/PM/Defesa/ataques, iniciativa, rolagens
// secretas e dano/cura/PM no grupo T20 — por campanha, separado do
// Escudo D&D. O servidor filtra tudo: segredo só chega se a conta for
// dona/admin da campanha e o escudo estiver desbloqueado (mesma senha
// e mesmo token gmToken do Escudo D&D, via POST /api/gm/unlock).
// Jogador comum só vê o revelado filtrado (renderRevealed, ou render
// cai pra ele sozinho ao receber 403).
//
// Integração: <script src="/t20-gm.js"> depois de app.js e
//   T20GM.render(container, campaignId, helpers?)
//   T20GM.renderRevealed(container, campaignId, helpers?)
// helpers (todos opcionais): { api(path, body?), esc(s), onClose(),
//   onError(err) } — sem helpers usa window.api/window.esc do app.js.
(function () {
  'use strict';
  var S = null; // { container, campId, helpers, data, mode }
  var loadGen = 0; // troca de campanha invalida load em voo

  function esc(s) {
    if (S && S.helpers && S.helpers.esc) return S.helpers.esc(s);
    if (window.esc) return window.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function api(path, body) {
    if (S && S.helpers && S.helpers.api) return S.helpers.api(path, body);
    return window.api(path, body);
  }
  function fail(e) {
    if (S && S.helpers && S.helpers.onError) S.helpers.onError(e);
    else alert(e.message || 'Erro inesperado.');
  }
  // Mesmo token do Escudo D&D: desbloquear um abre os dois.
  function gmToken() {
    try { return sessionStorage.getItem('gmToken:' + S.campId) || ''; }
    catch (e) { return ''; }
  }
  function setGmToken(t) {
    try {
      if (t) sessionStorage.setItem('gmToken:' + S.campId, t);
      else sessionStorage.removeItem('gmToken:' + S.campId);
    } catch (e) {}
  }
  function apiGm(path, body) {
    var p = body
      ? api(path, Object.assign({}, body,
          { campaignId: S.campId, gmToken: gmToken() }))
      : api(path + '?campaignId=' + encodeURIComponent(S.campId) +
          '&gmToken=' + encodeURIComponent(gmToken()));
    return p.catch(function (e) {
      if (e.status === 423 && S && S.mode === 'gm') {
        setGmToken(''); renderLocked(e.data || {});
      }
      throw e;
    });
  }

  function injectStyle() {
    if (document.getElementById('t20gm-style')) return;
    var st = document.createElement('style');
    st.id = 't20gm-style';
    st.textContent =
      '.t20gm .t20-bar{height:12px;background:rgba(127,127,127,.25);' +
      'border:2px solid var(--ink,#333);border-radius:999px;overflow:hidden;margin:4px 0 8px}' +
      '.t20gm .t20-bar>span{display:block;height:100%;background:#4ade80}' +
      '.t20gm .t20-bar.pm>span{background:#60a5fa}' +
      '.t20gm .t20-turn{outline:3px solid var(--red,#c0392b);font-weight:700}' +
      '.t20gm .t20-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}' +
      '.t20gm textarea{width:100%;box-sizing:border-box}' +
      '.t20gm input{box-sizing:border-box;max-width:100%}' +
      '.t20gm .t20-amt{width:76px}';
    document.head.appendChild(st);
  }
  function show(html) {
    injectStyle();
    S.container.innerHTML = '<div class="t20gm">' + html + '</div>';
  }
  // Edições não salvas sobrevivem ao reload (mesmo padrão do gm.js):
  // captura campo mexido (valor != renderizado) e restaura + foco.
  function fieldKey(el, idx) {
    var card = el.closest('[data-npc],[data-note],[data-sheet],[data-ini]');
    var cardId = card ? (card.getAttribute('data-npc') ||
      card.getAttribute('data-note') || card.getAttribute('data-sheet') ||
      card.getAttribute('data-ini')) : '';
    return cardId + '|' + el.className + '|' +
      (cardId ? '' : idx) + '|' +
      (el.type === 'checkbox' ? el.value : '');
  }
  function captureDrafts() {
    var drafts = {};
    if (!S || !S.container) return drafts;
    S.container.querySelectorAll('input,textarea,select')
      .forEach(function (el, idx) {
        if (el.type === 'file' || el.dataset.gmInit == null) return;
        var val = el.type === 'checkbox' ? String(el.checked) : el.value;
        if (val !== el.dataset.gmInit) drafts[fieldKey(el, idx)] = val;
      });
    var ae = document.activeElement;
    if (ae && S.container.contains(ae) &&
        /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) {
      var all = S.container.querySelectorAll('input,textarea,select');
      drafts.__focus = fieldKey(ae, Array.prototype.indexOf.call(all, ae));
      try { drafts.__sel = ae.selectionStart; } catch (e) {}
    }
    return drafts;
  }
  function restoreDrafts(drafts) {
    if (!S || !S.container) return;
    var target = null;
    S.container.querySelectorAll('input,textarea,select')
      .forEach(function (el, idx) {
        if (el.type === 'file') return;
        el.dataset.gmInit = el.type === 'checkbox'
          ? String(el.checked) : el.value;
        var key = fieldKey(el, idx);
        if (drafts && drafts[key] != null) {
          if (el.type === 'checkbox') el.checked = drafts[key] === 'true';
          else el.value = drafts[key];
        }
        if (drafts && drafts.__focus === key) target = el;
      });
    if (target) {
      target.focus();
      try { target.setSelectionRange(drafts.__sel, drafts.__sel); }
      catch (e) {}
    }
  }
  function head(title, sub) {
    return '<div class="row"><h2 style="flex:1;margin:0">' + esc(title) + '</h2>' +
      (S.helpers && S.helpers.onClose
        ? '<button class="small ghost" data-act="close">Fechar</button>' : '') +
      '</div>' + (sub ? '<p class="muted">' + esc(sub) + '</p>' : '');
  }
  function pct(cur, max) {
    return max > 0 ? Math.max(0, Math.min(100, Math.round(100 * cur / max))) : 0;
  }
  function signed(n) { return (n >= 0 ? '+' : '') + n; }

  // ---------- Tela de senha (mesma do Escudo D&D) ----------
  function renderLocked(info) {
    show(head('🛡️ Escudo do mestre — Tormenta 20' +
        (info.campaignName ? ' · ' + info.campaignName : ''),
        'Este escudo é protegido pela mesma senha do Escudo do mestre. ' +
        'Desbloqueie para abrir: ele fica aberto enquanto você estiver ' +
        'usando o site e só tranca após 1 hora sem mexer em nada.') +
      '<div class="card"><label>Senha do escudo</label>' +
      '<input class="t20-unlock-pass" type="password" autocomplete="current-password">' +
      '<p><button class="small" data-act="unlock">🔓 Desbloquear escudo</button></p></div>');
    var i = S.container.querySelector('.t20-unlock-pass');
    if (i) i.focus();
  }
  function unlock() {
    var i = S.container.querySelector('.t20-unlock-pass');
    return api('/api/gm/unlock',
        { campaignId: S.campId, password: i ? i.value : '' })
      .then(function (r) { setGmToken(r.token); return load(); })
      .catch(fail);
  }

  // ---------- Vista do jogador: só o revelado ----------
  function renderRevealedData(d) {
    var notes = (d.notes || []).map(function (n) {
      return '<div class="card"><h3>📜 ' + esc(n.title) + '</h3>' +
        '<p style="white-space:pre-wrap;margin:0">' + esc(n.text) + '</p></div>';
    }).join('');
    var npcs = (d.npcs || []).map(function (n) {
      return '<div class="card"><h3>👤 ' + esc(n.name) +
        ' <span class="feat-badge">' + esc(n.status) + '</span></h3>' +
        (n.description
          ? '<p style="white-space:pre-wrap;margin:0">' + esc(n.description) + '</p>'
          : '') + '</div>';
    }).join('');
    var ini = '';
    if (d.initiative && d.initiative.entries.length) {
      ini = '<div class="card"><h3>⚔ Iniciativa — rodada ' + d.initiative.round +
        '</h3>' + d.initiative.entries.map(function (e) {
          return '<div class="skill' + (e.current ? ' t20-turn' : '') + '"><span>' +
            (e.current ? '▶ ' : '') + '<b>' + (e.total == null ? '?' : e.total) +
            '</b> · ' + esc(e.name) + '</span></div>';
        }).join('') + '</div>';
    }
    show(head('Revelado pelo mestre — ' + d.campaignName,
        'Só aparece aqui o que o mestre publicou para o grupo.') +
      (ini + notes + npcs || '<p class="muted">Nada revelado ainda.</p>'));
  }
  function loadRevealed() {
    var gen = loadGen, id = S.campId;
    return api('/api/tormenta-gm/revealed?campaignId=' +
        encodeURIComponent(id))
      .then(function (d) {
        if (S && S.mode === 'revealed' && gen === loadGen &&
            S.campId === id) renderRevealedData(d);
      });
  }

  // ---------- Área do mestre ----------
  function load() {
    var gen = loadGen, id = S.campId;
    var keepScroll = window.scrollY;
    return apiGm('/api/tormenta-gm').then(function (d) {
      if (!S || S.mode !== 'gm' || gen !== loadGen || S.campId !== id) {
        return;
      }
      var drafts = captureDrafts();
      S.data = d;
      renderGm();
      restoreDrafts(drafts);
      window.scrollTo(0, keepScroll);
    });
  }
  function mutate(path, body) {
    return apiGm(path, body).then(function (r) {
      return load().then(function () { return r; });
    }).catch(function (e) { if (e.status !== 423) fail(e); throw e; });
  }

  function partyHtml(d) {
    if (!d.party.length) {
      return '<p class="muted">Nenhuma ficha de Tormenta 20 ligada a esta ' +
        'campanha ainda. O jogador liga a ficha dele à campanha na tela ' +
        'de Tormenta 20.</p>';
    }
    var rows = d.party.map(function (p) {
      return '<div class="card" data-sheet="' + p.sheetId + '">' +
        '<div class="row"><b style="flex:1">' + esc(p.name) + '</b>' +
        '<span class="feat-badge">' + esc(p.className) + ' ' + p.level + '</span></div>' +
        '<p class="muted" style="margin:2px 0">' +
          esc([p.race, p.ownerName].filter(Boolean).join(' · ')) + '</p>' +
        '<p style="margin:4px 0"><b>PV ' + p.hpCur + '/' + p.hpMax + '</b> · ' +
          '<b>PM ' + p.pmCur + '/' + p.pmMax + '</b> · Defesa ' + p.defense +
          ' · Iniciativa ' + signed(p.initiativeBonus) + '</p>' +
        '<div class="t20-bar"><span style="width:' + pct(p.hpCur, p.hpMax) + '%"></span></div>' +
        '<div class="t20-bar pm"><span style="width:' + pct(p.pmCur, p.pmMax) + '%"></span></div>' +
        '<div class="row"><input class="t20-amt" type="number" min="1" placeholder="Qtd.">' +
        '<button class="small" data-act="party" data-kind="damage">Dano</button>' +
        '<button class="small ghost" data-act="party" data-kind="heal">Curar</button>' +
        '<button class="small ghost" data-act="party" data-kind="pmSpend">−PM</button>' +
        '<button class="small ghost" data-act="party" data-kind="pmRestore">+PM</button></div></div>';
    }).join('');
    return '<div class="card"><div class="row">' +
      '<b style="flex:1">Grupo inteiro</b>' +
      '<input class="t20-amt t20-party-all-amt" type="number" min="1" placeholder="Qtd.">' +
      '<button class="small" data-act="party-all" data-kind="damage">Dano em todos</button>' +
      '<button class="small ghost" data-act="party-all" data-kind="heal">Curar todos</button>' +
      '</div></div>' + rows;
  }

  function initiativeHtml(d) {
    var ini = d.initiative;
    var order = ini.entries.length
      ? ini.entries.slice(ini.turnIndex).concat(ini.entries.slice(0, ini.turnIndex))
      : [];
    var list = order.map(function (e, i) {
      return '<div class="skill' + (i === 0 ? ' t20-turn' : '') +
        '" data-ini="' + esc(e.id) + '"><span>' + (i === 0 ? '▶ ' : '') +
        '<b>' + e.total + '</b> · ' + esc(e.name) +
        ' <span class="muted">(' + signed(e.bonus) + ')</span>' +
        (e.secret ? ' <span class="feat-badge">secreto</span>' : '') + '</span>' +
        '<span class="row" style="gap:4px">' +
        (e.kind !== 'sheet'
          ? '<button class="small ghost" data-act="ini-secret">' +
            (e.secret ? 'Mostrar' : 'Ocultar') + '</button>' : '') +
        '<button class="small ghost" data-act="ini-remove">Remover</button>' +
        '</span></div>';
    }).join('');
    return '<div class="card"><div class="row"><b style="flex:1">⚔ Iniciativa' +
      (ini.entries.length ? ' — rodada ' + ini.round : '') + '</b>' +
      (ini.posted ? '<span class="feat-badge on">postada pros jogadores</span>' : '') +
      '</div>' +
      '<div class="row">' +
      '<button class="small" data-act="ini-build">🎲 Montar (grupo + NPCs vivos)</button>' +
      '<button class="small ghost" data-act="ini-prev">◀ Anterior</button>' +
      '<button class="small" data-act="ini-next">Próximo ▶</button>' +
      '<button class="small ghost" data-act="ini-sort">Ordenar</button>' +
      (ini.posted
        ? '<button class="small ghost" data-act="ini-unpost">Despostar</button>'
        : '<button class="small ghost" data-act="ini-post">👁 Postar pros jogadores</button>') +
      '<button class="small ghost" data-act="ini-clear">Limpar</button></div>' +
      '<div class="row"><input class="t20-ini-name" placeholder="Participante livre" style="flex:1">' +
      '<input class="t20-amt t20-ini-bonus" type="number" placeholder="Bônus">' +
      '<label class="muted"><input class="t20-ini-secret" type="checkbox"> secreto</label>' +
      '<button class="small ghost" data-act="ini-add">Adicionar</button></div>' +
      (list || '<p class="muted">Iniciativa vazia. Monte com o grupo e os ' +
        'NPCs vivos, ou adicione participantes livres.</p>') + '</div>';
  }

  function attacksText(attacks) {
    return (attacks || []).map(function (a) {
      return [a.name, signed(a.bonus),
        a.damage + (a.damageBonus ? signed(a.damageBonus) : ''),
        a.crit || '20/x2', a.range || ''].join(' | ').replace(/\s*\|\s*$/, '');
    }).join('\n');
  }
  function parseAttacks(text) {
    return String(text || '').split('\n').map(function (line) {
      var parts = line.split('|').map(function (x) { return x.trim(); });
      if (!parts[0]) return null;
      // Dano pode vir "1d8+5": separa o bônus final pro servidor.
      var dmg = parts[2] || '1d6';
      var m = dmg.match(/^(.*?)([+-]\d+)$/);
      return {
        name: parts[0],
        bonus: parseInt(parts[1], 10) || 0,
        damage: m ? m[1] : dmg,
        damageBonus: m ? parseInt(m[2], 10) : 0,
        crit: parts[3] || '20/x2',
        range: parts[4] || ''
      };
    }).filter(Boolean);
  }

  function npcCard(n) {
    var atkButtons = (n.attacks || []).map(function (a, i) {
      return '<div class="row"><span style="flex:1">⚔ <b>' + esc(a.name) + '</b> ' +
        signed(a.bonus) + ' · ' + esc(a.damage) +
        (a.damageBonus ? signed(a.damageBonus) : '') +
        ' · ' + esc(a.crit || '20/x2') +
        (a.range ? ' · ' + esc(a.range) : '') + '</span>' +
        '<button class="small" data-act="npc-attack" data-idx="' + i + '">🎲 Ataque secreto</button>' +
        '<button class="small ghost" data-act="npc-damage-roll" data-idx="' + i + '">🎲 Dano</button></div>';
    }).join('');
    return '<div class="card" data-npc="' + esc(n.id) + '">' +
      '<div class="row"><input class="t20-npc-name" value="' + esc(n.name) +
        '" placeholder="Nome do NPC/monstro" style="flex:1">' +
        (n.revealed ? '<span class="feat-badge on">revelado</span>'
                    : '<span class="feat-badge">secreto</span>') + '</div>' +
      '<p style="margin:6px 0"><b>PV ' + n.hpCur + '/' + n.hpMax + '</b> · ' +
        '<b>PM ' + n.pmCur + '/' + n.pmMax + '</b> · Defesa ' + n.defense +
        ' · Iniciativa ' + signed(n.initiativeBonus) +
        (n.label ? ' · ' + esc(n.label) : '') + '</p>' +
      '<div class="t20-bar"><span style="width:' + pct(n.hpCur, n.hpMax) + '%"></span></div>' +
      '<div class="row"><input class="t20-amt" type="number" min="1" placeholder="Qtd.">' +
      '<button class="small" data-act="npc-hp" data-kind="damage">Dano</button>' +
      '<button class="small ghost" data-act="npc-hp" data-kind="heal">Curar</button>' +
      '<button class="small ghost" data-act="npc-hp" data-kind="pmSpend">−PM</button>' +
      '<button class="small ghost" data-act="npc-hp" data-kind="pmRestore">+PM</button>' +
      '<button class="small ghost" data-act="npc-hp" data-kind="restoreFull">Restaurar tudo</button></div>' +
      atkButtons +
      '<div class="t20-grid">' +
      '<div><label>Rótulo</label><input class="t20-npc-label" value="' + esc(n.label || '') + '" placeholder="ameaça, papel..."></div>' +
      '<div><label>PV atual</label><input class="t20-npc-hp" type="number" value="' + n.hpCur + '"></div>' +
      '<div><label>PV máx.</label><input class="t20-npc-hpmax" type="number" value="' + n.hpMax + '"></div>' +
      '<div><label>PM atual</label><input class="t20-npc-pm" type="number" value="' + n.pmCur + '"></div>' +
      '<div><label>PM máx.</label><input class="t20-npc-pmmax" type="number" value="' + n.pmMax + '"></div>' +
      '<div><label>Defesa</label><input class="t20-npc-def" type="number" value="' + n.defense + '"></div>' +
      '<div><label>Iniciativa</label><input class="t20-npc-ini" type="number" value="' + n.initiativeBonus + '"></div>' +
      '</div>' +
      '<label>Ataques — um por linha: Nome | bônus | dano | crítico | alcance</label>' +
      '<textarea class="t20-npc-attacks" rows="3" placeholder="Espada longa | +8 | 1d8+5 | 19/x2">' +
        esc(attacksText(n.attacks)) + '</textarea>' +
      '<label>Notas secretas (só o mestre)</label>' +
      '<textarea class="t20-npc-notes" rows="3">' + esc(n.notes || '') + '</textarea>' +
      '<label>Descrição pública (vai no revelado, sem números)</label>' +
      '<textarea class="t20-npc-public" rows="2">' + esc(n.publicNotes || '') + '</textarea>' +
      '<div class="row"><button class="small" data-act="npc-save">Salvar</button>' +
      '<button class="small ghost" data-act="npc-reveal">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" data-act="npc-delete">Apagar</button></div></div>';
  }

  function noteCard(n) {
    return '<div class="card" data-note="' + esc(n.id) + '">' +
      '<div class="row"><input class="t20-note-title" value="' + esc(n.title) +
        '" placeholder="Título do tópico" style="flex:1">' +
        (n.revealed ? '<span class="feat-badge on">revelada</span>'
                    : '<span class="feat-badge">secreta</span>') + '</div>' +
      '<textarea class="t20-note-text" rows="4" ' +
        'placeholder="Segredo, gancho, verdade da cena...">' + esc(n.text) + '</textarea>' +
      '<div class="row"><button class="small" data-act="note-save">Salvar</button>' +
      '<button class="small ghost" data-act="note-reveal">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" data-act="note-delete">Apagar</button></div></div>';
  }

  function secretRollHtml(d) {
    var hist = (d.secretRolls || []).slice(0, 30).map(function (r) {
      return '<div class="skill"><span>🎲 <b>' + r.total + '</b> · ' +
        esc(r.label) + (r.characterName ? ' — ' + esc(r.characterName) : '') +
        ' <span class="muted">' + esc(r.detail) + '</span></span></div>';
    }).join('');
    return '<div class="card"><b>🎲 Rolagem secreta</b>' +
      '<p class="muted" style="margin:2px 0">Só o mestre vê — não entra no ' +
      'feed nem no histórico dos jogadores.</p>' +
      '<div class="row"><input class="t20-roll-label" placeholder="Rótulo (ex.: Percepção do vigia)" style="flex:1">' +
      '<input class="t20-amt t20-roll-bonus" type="number" placeholder="Bônus d20">' +
      '<input class="t20-roll-expr" placeholder="ou expressão: 2d6+3" style="width:130px">' +
      '<button class="small" data-act="secret-roll">Rolar em segredo</button></div>' +
      (hist || '<p class="muted">Nenhuma rolagem secreta ainda.</p>') + '</div>';
  }

  function renderGm() {
    var d = S.data;
    show(head('🛡️ Escudo do mestre — Tormenta 20 · ' + d.campaignName,
        'Segredos desta campanha: só você (dono/admin) vê. Revelar manda ' +
        'a versão filtrada pros jogadores, sem PV/PM/Defesa exatos.') +
      '<h3>Grupo de Tormenta 20</h3>' + partyHtml(d) +
      '<h3>Iniciativa</h3>' + initiativeHtml(d) +
      '<h3>NPCs e monstros secretos</h3>' +
      '<div class="card"><div class="row">' +
      '<input class="t20-new-npc-name" placeholder="Nome do novo NPC/monstro" style="flex:1">' +
      '<button class="small" data-act="npc-create">+ Criar NPC</button></div>' +
      '<p class="muted" style="margin:4px 0 0">Nasce secreto, com PV/PM/' +
      'Defesa/ataques editáveis no cartão.</p></div>' +
      (d.npcs.map(npcCard).join('') ||
        '<p class="muted">Nenhum NPC secreto ainda.</p>') +
      '<h3>Notas secretas</h3>' +
      '<div class="card"><div class="row">' +
      '<input class="t20-new-note-title" placeholder="Título da nova nota" style="flex:1">' +
      '<button class="small" data-act="note-create">+ Criar nota</button></div></div>' +
      (d.notes.map(noteCard).join('') ||
        '<p class="muted">Nenhuma nota secreta ainda.</p>') +
      '<h3>Rolagens secretas</h3>' + secretRollHtml(d));
  }

  // ---------- Ações (delegação no container) ----------
  function val(root, sel) {
    var el = root.querySelector(sel);
    return el ? el.value : '';
  }
  function numVal(root, sel) { return parseInt(val(root, sel), 10) || 0; }
  function closestCard(el, attr) {
    var node = el;
    while (node && node !== S.container) {
      if (node.getAttribute && node.getAttribute(attr)) return node;
      node = node.parentNode;
    }
    return null;
  }

  function onClick(ev) {
    var btn = ev.target;
    while (btn && btn !== S.container &&
        !(btn.getAttribute && btn.getAttribute('data-act'))) {
      btn = btn.parentNode;
    }
    if (!btn || btn === S.container) return;
    var act = btn.getAttribute('data-act');
    var card, id;
    if (act === 'close') {
      if (S.helpers && S.helpers.onClose) S.helpers.onClose();
    } else if (act === 'unlock') {
      unlock();
    } else if (act === 'party' || act === 'party-all') {
      card = closestCard(btn, 'data-sheet');
      var amount = act === 'party-all'
        ? numVal(S.container, '.t20-party-all-amt')
        : numVal(card, '.t20-amt');
      if (!amount || amount <= 0) {
        return fail(new Error('Informe uma quantidade maior que zero.'));
      }
      mutate('/api/tormenta-gm/party', {
        action: btn.getAttribute('data-kind'), amount: amount,
        sheetIds: act === 'party' && card
          ? [Number(card.getAttribute('data-sheet'))] : undefined
      }).catch(function () {});
    } else if (act.indexOf('ini-') === 0) {
      var iniAction = act.slice(4);
      var body = { action: iniAction };
      if (iniAction === 'add') {
        body.name = val(S.container, '.t20-ini-name');
        body.bonus = numVal(S.container, '.t20-ini-bonus');
        var sec = S.container.querySelector('.t20-ini-secret');
        body.secret = !!(sec && sec.checked);
      }
      if (iniAction === 'remove' || iniAction === 'secret') {
        card = closestCard(btn, 'data-ini');
        id = card && card.getAttribute('data-ini');
        if (iniAction === 'secret') {
          var entry = (S.data.initiative.entries || [])
            .filter(function (e) { return e.id === id; })[0];
          body = { action: 'update', id: id, secret: !(entry && entry.secret) };
        } else body.id = id;
      }
      if (iniAction === 'clear' &&
          !confirm('Limpar a iniciativa desta cena?')) return;
      mutate('/api/tormenta-gm/initiative', body).catch(function () {});
    } else if (act === 'npc-create') {
      mutate('/api/tormenta-gm/npcs', { npc: {
        name: val(S.container, '.t20-new-npc-name') || 'NPC sem nome',
        hpMax: 10, hpCur: 10, pmMax: 0, pmCur: 0, defense: 10,
        initiativeBonus: 0, attacks: []
      } }).catch(function () {});
    } else if (act.indexOf('npc-') === 0) {
      card = closestCard(btn, 'data-npc');
      id = card && card.getAttribute('data-npc');
      if (act === 'npc-save') {
        mutate('/api/tormenta-gm/npcs', { npc: {
          id: id,
          name: val(card, '.t20-npc-name'),
          label: val(card, '.t20-npc-label'),
          hpCur: numVal(card, '.t20-npc-hp'),
          hpMax: numVal(card, '.t20-npc-hpmax'),
          pmCur: numVal(card, '.t20-npc-pm'),
          pmMax: numVal(card, '.t20-npc-pmmax'),
          defense: numVal(card, '.t20-npc-def'),
          initiativeBonus: numVal(card, '.t20-npc-ini'),
          attacks: parseAttacks(val(card, '.t20-npc-attacks')),
          notes: val(card, '.t20-npc-notes'),
          publicNotes: val(card, '.t20-npc-public')
        } }).catch(function () {});
      } else if (act === 'npc-hp') {
        var kind = btn.getAttribute('data-kind');
        var amt = numVal(card, '.t20-amt');
        if (kind !== 'restoreFull' && (!amt || amt <= 0)) {
          return fail(new Error('Informe uma quantidade maior que zero.'));
        }
        mutate('/api/tormenta-gm/npcs',
          { action: kind, id: id, amount: amt }).catch(function () {});
      } else if (act === 'npc-reveal') {
        var npc = (S.data.npcs || []).filter(function (n) {
          return n.id === id; })[0];
        mutate('/api/tormenta-gm/npcs',
          { action: npc && npc.revealed ? 'hide' : 'reveal', id: id })
          .catch(function () {});
      } else if (act === 'npc-delete') {
        if (confirm('Apagar este NPC/monstro do escudo?')) {
          mutate('/api/tormenta-gm/npcs', { action: 'delete', id: id })
            .catch(function () {});
        }
      } else if (act === 'npc-attack' || act === 'npc-damage-roll') {
        mutate('/api/tormenta-gm/roll', {
          npcId: id, attackIndex: Number(btn.getAttribute('data-idx')),
          kind: act === 'npc-attack' ? 'attack' : 'damage'
        }).catch(function () {});
      }
    } else if (act === 'note-create') {
      mutate('/api/tormenta-gm/notes', { note: {
        title: val(S.container, '.t20-new-note-title') || 'Sem título',
        text: ''
      } }).catch(function () {});
    } else if (act.indexOf('note-') === 0) {
      card = closestCard(btn, 'data-note');
      id = card && card.getAttribute('data-note');
      if (act === 'note-save') {
        mutate('/api/tormenta-gm/notes', { note: {
          id: id, title: val(card, '.t20-note-title'),
          text: val(card, '.t20-note-text')
        } }).catch(function () {});
      } else if (act === 'note-reveal') {
        var note = (S.data.notes || []).filter(function (n) {
          return n.id === id; })[0];
        mutate('/api/tormenta-gm/notes',
          { action: note && note.revealed ? 'hide' : 'reveal', id: id })
          .catch(function () {});
      } else if (act === 'note-delete') {
        if (confirm('Apagar esta nota secreta?')) {
          mutate('/api/tormenta-gm/notes', { action: 'delete', id: id })
            .catch(function () {});
        }
      }
    } else if (act === 'secret-roll') {
      var expr = val(S.container, '.t20-roll-expr').trim();
      mutate('/api/tormenta-gm/roll', {
        label: val(S.container, '.t20-roll-label'),
        expr: expr || undefined,
        bonus: expr ? undefined : numVal(S.container, '.t20-roll-bonus')
      }).catch(function () {});
    }
  }
  function onKeydown(ev) {
    if (ev.key === 'Enter' && ev.target.classList &&
        ev.target.classList.contains('t20-unlock-pass')) unlock();
  }

  function setup(container, campaignId, helpers, mode) {
    loadGen++;
    if (S && S.container && S.container !== container) destroy();
    S = { container: container, campId: campaignId,
      helpers: helpers || {}, data: null, mode: mode };
    container.removeEventListener('click', onClick);
    container.removeEventListener('keydown', onKeydown);
    container.addEventListener('click', onClick);
    container.addEventListener('keydown', onKeydown);
    show('<p class="muted">Carregando o escudo de Tormenta 20…</p>');
  }
  function destroy() {
    loadGen++;
    if (!S) return;
    S.container.removeEventListener('click', onClick);
    S.container.removeEventListener('keydown', onKeydown);
    S.container.innerHTML = '';
    S = null;
  }

  window.T20GM = {
    // Escudo do mestre. Se a conta não for dona/admin (403), cai
    // sozinho pra vista do revelado — seguro plugar pra todo mundo.
    render: function (container, campaignId, helpers) {
      setup(container, campaignId, helpers, 'gm');
      return load().catch(function (e) {
        if (e.status === 423) return; // tela de senha já mostrada
        if (e.status === 403 && S) {
          S.mode = 'revealed';
          return loadRevealed().catch(fail);
        }
        fail(e);
      });
    },
    // Só o revelado filtrado (jogador comum).
    renderRevealed: function (container, campaignId, helpers) {
      setup(container, campaignId, helpers, 'revealed');
      return loadRevealed().catch(fail);
    },
    refresh: function () {
      if (!S) return Promise.resolve();
      return S.mode === 'gm' ? load().catch(fail) : loadRevealed().catch(fail);
    },
    destroy: destroy
  };
})();
