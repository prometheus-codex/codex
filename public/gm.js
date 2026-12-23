// Área do mestre: segredos por campanha (notas, NPCs, rolagens secretas,
// iniciativa e atalhos no grupo). O servidor filtra tudo: este painel só
// recebe segredo se a conta for dona/admin da campanha; jogador comum só
// abre a vista "Revelado pelo mestre", com o que foi publicado.
(function () {
  var campId = null;      // campanha aberta no painel
  var mode = null;        // 'gm' | 'revealed'
  var data = null;        // última resposta de /api/gm
  var revealedTimer = null;

  function panel() { return document.getElementById('gmPanel'); }
  function stopRevealedPoll() {
    if (revealedTimer) { clearInterval(revealedTimer); revealedTimer = null; }
  }
  function close() {
    stopRevealedPoll(); campId = null; mode = null; data = null;
    var p = panel(); if (p) { p.innerHTML = ''; p.classList.add('hidden'); }
  }
  function show(html) {
    var p = panel();
    p.innerHTML = html;
    p.classList.remove('hidden');
    p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function head(title, sub) {
    return '<div class="row"><h2 style="flex:1;margin:0">' + esc(title) + '</h2>' +
      '<button class="small ghost" onclick="GmPanel.close()">Fechar</button></div>' +
      (sub ? '<p class="muted">' + esc(sub) + '</p>' : '');
  }
  function fail(e) { alert(e.message); }

  // ---------- Vista do jogador: só o revelado ----------
  function renderRevealed(d) {
    var notes = (d.notes || []).map(function (n) {
      return '<div class="card gm-revealed-card"><h3>📜 ' + esc(n.title) + '</h3>' +
        '<p style="white-space:pre-wrap;margin:0">' + esc(n.text) + '</p></div>';
    }).join('');
    var npcs = (d.npcs || []).map(function (n) {
      return '<div class="card gm-revealed-card"><h3>👤 ' + esc(n.name) +
        ' <span class="feat-badge">' + esc(n.status) + '</span></h3>' +
        (n.description ? '<p style="white-space:pre-wrap;margin:0">' + esc(n.description) + '</p>' : '') + '</div>';
    }).join('');
    show(head('Revelado pelo mestre — ' + d.campaignName,
      'Só aparece aqui o que o mestre publicou para o grupo.') +
      (notes + npcs || '<p class="muted">Nada revelado ainda.</p>'));
  }
  function loadRevealed(scroll) {
    return api('/api/gm/revealed?campaignId=' + campId).then(function (d) {
      if (mode !== 'revealed') return;
      var keepScroll = window.scrollY;
      renderRevealed(d);
      if (!scroll) window.scrollTo(0, keepScroll);
    });
  }
  window.openRevealed = function (id) {
    campId = id; mode = 'revealed'; data = null;
    loadRevealed(true).catch(fail);
    stopRevealedPoll();
    revealedTimer = setInterval(function () {
      if (!document.hidden && mode === 'revealed') loadRevealed(false).catch(function () {});
    }, 5000);
  };

  // ---------- Área do mestre ----------
  window.openGm = function (id) {
    campId = id; mode = 'gm'; stopRevealedPoll();
    loadGm(true).catch(fail);
  };
  function loadGm(scroll) {
    return api('/api/gm?campaignId=' + campId).then(function (d) {
      if (mode !== 'gm') return;
      data = d;
      renderGm();
      if (scroll) panel().scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  function reload() { return loadGm(false); }

  function noteCard(n) {
    return '<div class="card gm-card" data-note="' + esc(n.id) + '">' +
      '<div class="row"><input class="gm-note-title" value="' + esc(n.title) + '" placeholder="Título do tópico" style="flex:1">' +
      (n.revealed ? '<span class="feat-badge on">revelada</span>' : '<span class="feat-badge">secreta</span>') + '</div>' +
      '<textarea class="gm-note-text" rows="4" placeholder="Segredo, gancho, verdade da cena...">' + esc(n.text) + '</textarea>' +
      '<div class="row"><button class="small" onclick="GmPanel.saveNote(this)">Salvar</button>' +
      '<button class="small ghost" onclick="GmPanel.noteAction(this,\'' + (n.revealed ? 'hide' : 'reveal') + '\')">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" onclick="GmPanel.noteAction(this,\'delete\')">Apagar</button></div></div>';
  }
  function npcCard(n) {
    var pct = n.hpMax > 0 ? Math.max(0, Math.min(100, Math.round(100 * n.hpCurrent / n.hpMax))) : 0;
    return '<div class="card gm-card" data-npc="' + esc(n.id) + '">' +
      '<div class="row"><input class="gm-npc-name" value="' + esc(n.name) + '" placeholder="Nome do NPC/monstro" style="flex:1">' +
      (n.revealed ? '<span class="feat-badge on">revelado</span>' : '<span class="feat-badge">secreto</span>') + '</div>' +
      '<p style="margin:6px 0"><b>PV ' + n.hpCurrent + '/' + n.hpMax + '</b> · CA ' + n.armorClass +
      ' · iniciativa ' + (n.initiativeBonus >= 0 ? '+' : '') + n.initiativeBonus + '</p>' +
      '<div class="gm-hpbar"><span style="width:' + pct + '%"></span></div>' +
      '<div class="grid g3">' +
        '<div><label>PV atual</label><input class="gm-npc-hp" type="number" value="' + n.hpCurrent + '"></div>' +
        '<div><label>PV máximo</label><input class="gm-npc-hpmax" type="number" value="' + n.hpMax + '"></div>' +
        '<div><label>CA</label><input class="gm-npc-ac" type="number" value="' + n.armorClass + '"></div>' +
        '<div><label>Bônus iniciativa</label><input class="gm-npc-init" type="number" value="' + n.initiativeBonus + '"></div>' +
        '<div><label>Ataque (nome)</label><input class="gm-npc-atkname" value="' + esc(n.attackName || '') + '" placeholder="Garra"></div>' +
        '<div><label>Bônus de ataque</label><input class="gm-npc-atk" type="number" value="' + n.attackBonus + '"></div>' +
        '<div><label>Dano</label><input class="gm-npc-dmg" value="' + esc(n.damageExpr || '1d6') + '" placeholder="2d6+3"></div>' +
      '</div>' +
      '<label>Notas secretas (só você)</label>' +
      '<textarea class="gm-npc-notes" rows="3" placeholder="Fraqueza, motivação, o que ele esconde...">' + esc(n.notes || '') + '</textarea>' +
      '<label>Descrição pública (vai junto ao revelar)</label>' +
      '<textarea class="gm-npc-public" rows="2" placeholder="O que os jogadores veem ao revelar. Sem PV/CA exatos.">' + esc(n.publicNotes || '') + '</textarea>' +
      '<div class="row"><button class="small" onclick="GmPanel.saveNpc(this)">Salvar</button>' +
      '<button class="small" onclick="GmPanel.npcRoll(this,\'attack\')">🎲 Atacar (secreto)</button>' +
      '<button class="small ghost" onclick="GmPanel.npcRoll(this,\'damage\')">Dano (secreto)</button>' +
      '<button class="small ghost" onclick="GmPanel.npcRoll(this,\'initiative\')">Iniciativa</button></div>' +
      '<div class="row"><input class="gm-npc-amt" type="number" value="1" min="0" style="width:80px">' +
      '<button class="small" onclick="GmPanel.npcHp(this,-1)">Dano</button>' +
      '<button class="small ghost" onclick="GmPanel.npcHp(this,1)">Cura</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'healFull\')">PV cheio</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'' + (n.revealed ? 'hide' : 'reveal') + '\')">' +
        (n.revealed ? 'Esconder dos jogadores' : '👁 Revelar pros jogadores') + '</button>' +
      '<button class="small ghost" onclick="GmPanel.npcAction(this,\'delete\')">Apagar</button></div></div>';
  }
  function partyHtml(d) {
    if (!d.party.length) return '<p class="muted">Nenhum personagem ligado a esta campanha ainda.</p>';
    return d.party.map(function (p) {
      return '<div class="skill"><span><label style="display:inline;font-weight:normal;margin:0">' +
        '<input type="checkbox" class="gm-party-check" value="' + p.id + '" checked style="width:auto"> ' +
        '<b>' + esc(p.name) + '</b></label> <span class="muted">' + esc(p.className || '') + ' nível ' + p.level +
        ' · ' + esc(p.ownerName) + '</span><br><span class="muted">PV ' + p.hpCurrent + '/' + p.hpMax +
        (p.hpTemp ? ' (+' + p.hpTemp + ' temp)' : '') + ' · CA ' + p.armorClass +
        (p.conditions.length ? ' · ' + esc(p.conditions.join(', ')) : '') +
        (p.concentration ? ' · concentrando: ' + esc(p.concentration) : '') + '</span></span></div>';
    }).join('') +
    '<div class="row"><input id="gmPartyAmt" type="number" value="1" min="0" style="width:90px" aria-label="Quantidade">' +
    '<button class="small" onclick="GmPanel.partyHp(\'damage\')">Dano em grupo</button>' +
    '<button class="small ghost" onclick="GmPanel.partyHp(\'heal\')">Cura em grupo</button></div>' +
    '<div class="row"><select id="gmPartyCond" style="flex:1">' +
      d.conditions.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<button class="small" onclick="GmPanel.partyCond(\'add\')">Aplicar condição</button>' +
    '<button class="small ghost" onclick="GmPanel.partyCond(\'remove\')">Tirar condição</button></div>' +
    '<p class="muted">Vale só pros personagens marcados. Dano respeita PV temporário; quem concentrava aparece no aviso pra rolar o teste.</p>';
  }
  function initiativeHtml(d) {
    var ini = d.initiative || { entries: [], turnIndex: 0, round: 1 };
    var list = ini.entries.length ? ini.entries.map(function (e, i) {
      return '<div class="skill' + (i === ini.turnIndex ? ' gm-turn' : '') + '"><span>' +
        (i === ini.turnIndex ? '▶ ' : '') + '<b>' + e.total + '</b> · ' + esc(e.name) +
        ' <span class="muted">(' + (e.bonus >= 0 ? '+' : '') + e.bonus + ')' +
        (e.secret ? ' · secreto' : '') + '</span></span>' +
        '<button class="small ghost" onclick="GmPanel.initiative(\'remove\',\'' + esc(e.id) + '\')">×</button></div>';
    }).join('') : '<p class="muted">Sem iniciativa montada.</p>';
    return '<p style="margin:4px 0"><b>Rodada ' + ini.round + '</b></p>' + list +
      '<div class="row"><button class="small" onclick="GmPanel.initiative(\'build\')">🎲 Montar (grupo + NPCs vivos)</button>' +
      '<button class="small" onclick="GmPanel.initiative(\'next\')">Próximo turno</button>' +
      '<button class="small ghost" onclick="GmPanel.initiative(\'clear\')">Limpar</button></div>' +
      '<div class="row"><input id="gmIniName" placeholder="Entrada manual" style="flex:1">' +
      '<input id="gmIniBonus" type="number" value="0" style="width:80px" aria-label="Bônus">' +
      '<button class="small ghost" onclick="GmPanel.initiativeAdd()">Adicionar rolando</button></div>';
  }
  function secretRollsHtml(d) {
    var list = (d.secretRolls || []).length ? d.secretRolls.map(function (r) {
      var when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return '<div class="rh-item"><span class="rh-total">' + r.total + '</span>' +
        '<span class="rh-body"><b>' + esc(r.characterName) + '</b> · ' + esc(r.label) +
        '<br><span class="muted">' + esc(r.detail) + ' = ' + r.total + ' · ' + when + '</span></span></div>';
    }).join('') : '<p class="muted">Nenhuma rolagem secreta ainda.</p>';
    return '<div class="row"><input id="gmRollLabel" placeholder="O quê (ex.: Percepção do cultista)" style="flex:2">' +
      '<input id="gmRollBonus" type="number" value="0" style="width:80px" aria-label="Bônus">' +
      '<select id="gmRollMode" style="width:auto"><option value="normal">Normal</option>' +
      '<option value="adv">Vantagem</option><option value="dis">Desvantagem</option></select>' +
      '<button class="small" onclick="GmPanel.secretRoll()">🎲 Rolar d20 secreto</button></div>' +
      '<div class="row"><input id="gmRollExpr" placeholder="Expressão secreta (ex.: 4d6+2)" style="flex:1">' +
      '<button class="small ghost" onclick="GmPanel.secretExpr()">Rolar expressão</button></div>' +
      '<p class="muted">Rolagem secreta não entra no feed nem no histórico dos jogadores — só aparece aqui.</p>' + list;
  }
  function renderGm() {
    var d = data;
    show(head('🤫 Segredos do mestre — ' + d.campaignName,
      'Só você (dono/admin) vê esta área. Jogador só recebe o que você revelar.') +
      '<h3>Notas secretas</h3>' +
      '<div class="card gm-card"><input id="gmNewNoteTitle" placeholder="Novo tópico (ex.: A verdade do prefeito)">' +
      '<textarea id="gmNewNoteText" rows="3" placeholder="Escreva o segredo..."></textarea>' +
      '<p><button class="small" onclick="GmPanel.newNote()">Adicionar nota secreta</button></p></div>' +
      d.notes.map(noteCard).join('') +
      '<h3>NPCs e monstros secretos</h3>' +
      '<div class="card gm-card"><div class="row"><input id="gmNewNpcName" placeholder="Nome do NPC/monstro" style="flex:1">' +
      '<button class="small" onclick="GmPanel.newNpc()">Adicionar NPC secreto</button></div>' +
      '<p class="muted">Depois ajuste PV, CA, ataque e notas no cartão dele. Rolagem dele é secreta.</p></div>' +
      d.npcs.map(npcCard).join('') +
      '<h3>Grupo ligado — atalhos</h3>' + partyHtml(d) +
      '<h3>Iniciativa da cena</h3>' + initiativeHtml(d) +
      '<h3>Rolagens secretas</h3>' + secretRollsHtml(d));
  }

  // ---------- Ações ----------
  function cardOf(btn, attr) {
    var el = btn.closest('[' + attr + ']');
    return { el: el, id: el ? el.getAttribute(attr) : null,
      val: function (cls) { var i = el && el.querySelector('.' + cls); return i ? i.value : ''; } };
  }
  window.GmPanel = {
    close: close,
    onCampaignChange: function (id) { if (campId && campId !== id) close(); },
    newNote: function () {
      api('/api/gm/notes', { campaignId: campId,
        note: { title: document.getElementById('gmNewNoteTitle').value,
                text: document.getElementById('gmNewNoteText').value } })
        .then(reload).catch(fail);
    },
    saveNote: function (btn) {
      var c = cardOf(btn, 'data-note');
      api('/api/gm/notes', { campaignId: campId,
        note: { id: c.id, title: c.val('gm-note-title'), text: c.val('gm-note-text') } })
        .then(reload).catch(fail);
    },
    noteAction: function (btn, action) {
      var c = cardOf(btn, 'data-note');
      if (action === 'delete' && !confirm('Apagar esta nota secreta?')) return;
      // Salva o texto atual antes de revelar, pra não publicar versão velha.
      var save = action === 'reveal'
        ? api('/api/gm/notes', { campaignId: campId,
            note: { id: c.id, title: c.val('gm-note-title'), text: c.val('gm-note-text') } })
        : Promise.resolve();
      save.then(function () {
        return api('/api/gm/notes', { campaignId: campId, action: action, id: c.id });
      }).then(reload).catch(fail);
    },
    newNpc: function () {
      var name = document.getElementById('gmNewNpcName').value.trim();
      api('/api/gm/npcs', { campaignId: campId, npc: { name: name || 'NPC sem nome' } })
        .then(reload).catch(fail);
    },
    saveNpc: function (btn) {
      var c = cardOf(btn, 'data-npc');
      api('/api/gm/npcs', { campaignId: campId, npc: {
        id: c.id, name: c.val('gm-npc-name'),
        hpCurrent: +c.val('gm-npc-hp'), hpMax: +c.val('gm-npc-hpmax'),
        armorClass: +c.val('gm-npc-ac'), initiativeBonus: +c.val('gm-npc-init'),
        attackName: c.val('gm-npc-atkname'), attackBonus: +c.val('gm-npc-atk'),
        damageExpr: c.val('gm-npc-dmg'), notes: c.val('gm-npc-notes'),
        publicNotes: c.val('gm-npc-public') } }).then(reload).catch(fail);
    },
    npcAction: function (btn, action) {
      var c = cardOf(btn, 'data-npc');
      if (action === 'delete' && !confirm('Apagar este NPC secreto?')) return;
      var save = action === 'reveal' ? Promise.resolve(GmPanel.saveNpcSilent(c)) : Promise.resolve();
      save.then(function () {
        return api('/api/gm/npcs', { campaignId: campId, action: action, id: c.id });
      }).then(reload).catch(fail);
    },
    saveNpcSilent: function (c) {
      return api('/api/gm/npcs', { campaignId: campId, npc: {
        id: c.id, name: c.val('gm-npc-name'),
        hpCurrent: +c.val('gm-npc-hp'), hpMax: +c.val('gm-npc-hpmax'),
        armorClass: +c.val('gm-npc-ac'), initiativeBonus: +c.val('gm-npc-init'),
        attackName: c.val('gm-npc-atkname'), attackBonus: +c.val('gm-npc-atk'),
        damageExpr: c.val('gm-npc-dmg'), notes: c.val('gm-npc-notes'),
        publicNotes: c.val('gm-npc-public') } });
    },
    npcHp: function (btn, sign) {
      var c = cardOf(btn, 'data-npc');
      var amt = Math.abs(parseInt(c.val('gm-npc-amt'), 10) || 0);
      api('/api/gm/npcs', { campaignId: campId, action: 'hp', id: c.id, amount: sign * amt })
        .then(reload).catch(fail);
    },
    npcRoll: function (btn, kind) {
      var c = cardOf(btn, 'data-npc');
      var name = c.val('gm-npc-name') || 'NPC';
      var payload = { campaignId: campId, characterName: name };
      if (kind === 'attack') {
        payload.label = 'Ataque: ' + (c.val('gm-npc-atkname') || 'ataque');
        payload.bonus = parseInt(c.val('gm-npc-atk'), 10) || 0;
      } else if (kind === 'damage') {
        payload.label = 'Dano: ' + (c.val('gm-npc-atkname') || 'ataque');
        payload.expr = c.val('gm-npc-dmg') || '1d6';
      } else {
        payload.label = 'Iniciativa';
        payload.bonus = parseInt(c.val('gm-npc-init'), 10) || 0;
      }
      api('/api/gm/roll', payload).then(function (r) {
        alert('🤫 Secreto — ' + name + ' · ' + r.roll.label + ': ' + r.roll.total +
          ' (' + r.roll.detail + ')');
        return reload();
      }).catch(fail);
    },
    partyIds: function () {
      return Array.prototype.map.call(
        document.querySelectorAll('.gm-party-check:checked'),
        function (i) { return +i.value; });
    },
    partyHp: function (action) {
      var amt = Math.abs(parseInt(document.getElementById('gmPartyAmt').value, 10) || 0);
      api('/api/gm/party', { campaignId: campId, action: action, amount: amt,
        characterIds: GmPanel.partyIds() }).then(function (r) {
        var lines = r.results.map(function (x) {
          return x.name + ': PV ' + x.before + ' → ' + x.hpCurrent + '/' + x.hpMax +
            (x.concentrationCheck ? ' · concentrando em ' + x.concentration +
              ' — teste CD ' + x.concentrationDc : '');
        });
        alert((action === 'damage' ? 'Dano' : 'Cura') + ' em grupo (' + amt + '):\n' + lines.join('\n'));
        return refresh().then(reload);
      }).catch(fail);
    },
    partyCond: function (mode) {
      var condition = document.getElementById('gmPartyCond').value;
      api('/api/gm/party', { campaignId: campId, action: 'condition',
        condition: condition, mode: mode, characterIds: GmPanel.partyIds() })
        .then(function () { return refresh().then(reload); }).catch(fail);
    },
    initiative: function (action, id) {
      api('/api/gm/initiative', { campaignId: campId, action: action, id: id })
        .then(reload).catch(fail);
    },
    initiativeAdd: function () {
      api('/api/gm/initiative', { campaignId: campId, action: 'add',
        name: document.getElementById('gmIniName').value,
        bonus: parseInt(document.getElementById('gmIniBonus').value, 10) || 0 })
        .then(reload).catch(fail);
    },
    secretRoll: function () {
      api('/api/gm/roll', { campaignId: campId,
        label: document.getElementById('gmRollLabel').value || 'Rolagem secreta',
        bonus: parseInt(document.getElementById('gmRollBonus').value, 10) || 0,
        mode: document.getElementById('gmRollMode').value })
        .then(function (r) {
          alert('🤫 Secreto — ' + r.roll.label + ': ' + r.roll.total + ' (' + r.roll.detail + ')');
          return reload();
        }).catch(fail);
    },
    secretExpr: function () {
      var expr = document.getElementById('gmRollExpr').value.trim();
      if (!expr) return;
      api('/api/gm/roll', { campaignId: campId,
        label: document.getElementById('gmRollLabel').value || 'Rolagem secreta', expr: expr })
        .then(function (r) {
          alert('🤫 Secreto — ' + r.roll.label + ': ' + r.roll.total + ' (' + r.roll.detail + ')');
          return reload();
        }).catch(fail);
    }
  };
})();
