// CODEX — Leva 2 na sala da campanha: música/ambiente sincronizada,
// tabelas aleatórias + tesouro, loja, handout privado e sessões.
// Ambientes são gerados no aparelho (WebAudio, sem arquivo protegido);
// o mestre também pode colar URL direta de áudio livre. Volume/mudo
// são individuais e ficam no aparelho de cada jogador.
(function () {
  'use strict';
  var campId = null, isOwner = false, data = null, tab = 'musica';
  var editingTableId = '', editingItemId = '', editingSessionId = '';
  var lastResult = '', lastTreasure = '';
  var pollTimer = null;
  var loadGen = 0; // troca de campanha invalida load em voo

  function el(id) { return document.getElementById(id); }
  function fmtKg(n) { return (Math.round((Number(n) || 0) * 100) / 100).toString().replace('.', ',') + ' kg'; }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) +
      ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function countdown(iso) {
    var ms = new Date(iso).getTime() - Date.now();
    if (ms <= -3 * 3600000) return 'já passou';
    if (ms <= 0) return 'acontecendo agora';
    var min = Math.round(ms / 60000);
    if (min < 60) return 'em ' + min + ' min';
    var h = Math.floor(min / 60), m = min % 60;
    if (h < 48) return 'em ' + h + 'h' + (m ? ' ' + m + 'min' : '');
    return 'em ' + Math.round(h / 24) + ' dias';
  }
  async function act(body) {
    body.campaignId = campId;
    var r = await api('/api/leva2', body);
    await load(true);
    return r;
  }
  function fail(e) { alert(e.message); }

  // ---------- painel na sala ----------
  async function load(force) {
    if (!campId || !el('leva2Panel')) return;
    var gen = loadGen, id = campId;
    try {
      var fresh = await api('/api/leva2?campaignId=' + id);
      if (gen !== loadGen || campId !== id) return;
      data = fresh;
      isOwner = !!data.isOwner;
      if (data.lastTreasure && !lastTreasure) lastTreasure = data.lastTreasure.text;
      render();
      Music.apply(data.music, id, data.campaignName);
    } catch (e) {
      if (force && gen === loadGen) fail(e);
    }
  }
  function mount(id, owner) {
    loadGen++;
    campId = id; isOwner = !!owner; data = null;
    editingTableId = ''; editingItemId = ''; editingSessionId = '';
    lastResult = ''; lastTreasure = '';
    var host = el('leva2Panel');
    if (host) host.innerHTML = '<div class="card"><h2>🎵 Mesa viva</h2><p class="muted">Carregando música, loja, sessões...</p></div>';
    load(false);
    clearInterval(pollTimer);
    pollTimer = setInterval(function () {
      if (!campId || document.hidden || !el('leva2Panel')) return;
      var active = document.activeElement;
      // Não apaga o que a pessoa está digitando num formulário do painel.
      if (active && el('leva2Panel').contains(active) &&
          /INPUT|TEXTAREA|SELECT/.test(active.tagName)) return;
      load(false);
    }, 10000);
  }
  function close() { loadGen++; campId = null; data = null; clearInterval(pollTimer); }
  function nextSession() {
    if (!data) return null;
    var now = Date.now();
    return data.sessions.find(function (s) {
      return new Date(s.startsAt).getTime() + (s.durationMin || 180) * 60000 >= now;
    }) || null;
  }
  function tabsHtml() {
    var tabs = [['musica', '🎵 Música'], ['tabelas', '🎲 Tabelas e tesouro'],
      ['loja', '🛒 Loja'], ['handout', '✉️ Handout'], ['sessoes', '📅 Sessões']];
    return '<div class="notes-tabs" role="tablist" aria-label="Mesa viva">' + tabs.map(function (t) {
      return '<button type="button" class="' + (tab === t[0] ? 'on' : '') +
        '" onclick="Leva2.setTab(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('') + '</div>';
  }
  function render() {
    var host = el('leva2Panel');
    if (!host || !data) return;
    var next = nextSession();
    var banner = next
      ? '<div class="leva2-next"><b>📅 Próxima sessão:</b> ' + esc(next.title) + ' · ' +
        esc(when(next.startsAt)) + ' (' + esc(countdown(next.startsAt)) + ')' +
        (next.place ? ' · ' + esc(next.place) : '') +
        ' <button class="small ghost" onclick="Leva2.setTab(\'sessoes\')">Confirmar presença</button></div>'
      : '';
    var body = tab === 'musica' ? musicHtml()
      : tab === 'tabelas' ? tablesHtml()
      : tab === 'loja' ? shopHtml()
      : tab === 'handout' ? handoutHtml()
      : sessionsHtml();
    host.innerHTML = '<div class="card" aria-label="Mesa viva"><h2>🎵 Mesa viva</h2>' +
      banner + tabsHtml() + body + '</div>';
  }

  // ---------- música ----------
  function musicHtml() {
    var m = data.music || {};
    var now = m.playing
      ? '<p><b>Tocando pra mesa:</b> ' + esc(m.title || 'Ambiente') +
        (m.byName ? ' <span class="muted">(mestre: ' + esc(m.byName) + ')</span>' : '') + '</p>'
      : '<p class="muted">Nenhum ambiente tocando agora.</p>';
    var controls = '<div class="row"><button class="small" onclick="Leva2.musicEnable()">' +
      (Music.enabled() ? '🔊 Som ligado neste aparelho' : '🔈 Ouvir neste aparelho') + '</button>' +
      '<label style="margin:0">Volume <input type="range" min="0" max="100" value="' +
      Math.round(Music.volume() * 100) + '" style="width:120px" oninput="Leva2.musicVolume(this.value)"></label>' +
      '<button class="small ghost" onclick="Leva2.musicMute()">' +
      (Music.muted() ? 'Desmutar' : 'Mutar') + '</button></div>' +
      '<p class="muted">Volume e mudo são só seus. O navegador pode pedir um toque em “Ouvir” antes de liberar o som.</p>';
    if (!isOwner) return now + controls;
    var presets = data.musicPresets.map(function (p) {
      return '<button class="small' + (m.playing && m.presetId === p.id ? '' : ' ghost') +
        '" title="' + esc(p.hint) + '" onclick="Leva2.musicPreset(\'' + p.id + '\')">' + esc(p.label) + '</button>';
    }).join(' ');
    return now + controls +
      '<h3>Ambientes gerados (sem custo)</h3><div class="row" style="flex-wrap:wrap">' + presets + '</div>' +
      '<h3>Faixa livre por URL</h3>' +
      '<div class="row"><input id="l2MusicUrl" placeholder="https://.../ambiente.mp3" style="flex:2;min-width:200px" value="' + esc(m.customUrl || '') + '">' +
      '<input id="l2MusicTitle" placeholder="Nome da faixa" style="flex:1;min-width:130px" value="' + esc(m.customUrl ? m.title || '' : '') + '">' +
      '<button class="small" onclick="Leva2.musicCustom()">Tocar pra mesa</button></div>' +
      '<p class="muted">Use só áudio livre ou seu. Todos ouvem sincronizado a partir do mesmo ponto.</p>' +
      '<div class="row"><button class="small ghost" onclick="Leva2.musicStop()">⏹ Parar pra mesa</button></div>';
  }

  // ---------- tabelas e tesouro ----------
  function entriesText(t) {
    return (t.entries || []).map(function (e) {
      return (e.weight && e.weight !== 1 ? e.weight + ' | ' : '') + e.text;
    }).join('\n');
  }
  function tablesHtml() {
    var html = '';
    if (lastResult) html += '<div class="leva2-result">🎲 ' + esc(lastResult) +
      (isOwner ? ' <button class="small ghost" onclick="Leva2.shareLast()">Enviar pro chat da mesa</button>' : '') + '</div>';
    if (!data.tables.length) {
      html += '<p class="muted">' + (isOwner
        ? 'Nenhuma tabela ainda. Crie a primeira abaixo (nomes, encontros, clima, rumores...).'
        : 'O mestre ainda não compartilhou tabelas com a mesa.') + '</p>';
    } else {
      html += data.tables.map(function (t) {
        return '<div class="skill"><span><b>' + esc(t.name) + '</b> <span class="muted">' +
          t.entries.length + ' entrada(s)' + (t.shared ? ' · compartilhada' : ' · só do mestre') + '</span>' +
          (t.lastRoll ? '<br><span class="muted">Último: ' + esc(t.lastRoll.text) + '</span>' : '') + '</span>' +
          '<span>' + (isOwner
            ? '<button class="small" onclick="Leva2.tableRoll(\'' + t.id + '\')">Rolar</button> ' +
              '<button class="small ghost" onclick="Leva2.tableEdit(\'' + t.id + '\')">Editar</button> ' +
              '<button class="small ghost" onclick="Leva2.tableDelete(\'' + t.id + '\')">×</button>'
            : '') + '</span></div>';
      }).join('');
    }
    if (isOwner) {
      var t = data.tables.find(function (x) { return x.id === editingTableId; });
      html += '<h3>' + (t ? 'Editar tabela' : 'Nova tabela do mestre') + '</h3>' +
        '<label>Nome</label><input id="l2TableName" maxlength="100" value="' + esc(t ? t.name : '') + '" placeholder="Ex.: Rumores da taverna">' +
        '<label>Entradas (uma por linha; peso opcional: <code>3 | texto raro</code>)</label>' +
        '<textarea id="l2TableEntries" rows="6" placeholder="Um corvo segue o grupo\n3 | O sino toca sozinho">' +
        esc(t ? entriesText(t) : '') + '</textarea>' +
        '<label style="display:block;font-weight:normal"><input type="checkbox" id="l2TableShared" style="width:auto" ' +
        (t && t.shared ? 'checked' : '') + '> Compartilhar a tabela com os jogadores (eles leem; rolar continua do mestre)</label>' +
        '<div class="row"><button class="small" onclick="Leva2.tableSave()">' + (t ? 'Salvar tabela' : 'Criar tabela') + '</button>' +
        (t ? '<button class="small ghost" onclick="Leva2.tableEdit(\'\')">Cancelar edição</button>' : '') + '</div>' +
        '<h3>💰 Gerador de tesouro</h3>' +
        '<div class="row"><label style="margin:0">ND <input id="l2TreasureCr" type="number" min="0" max="30" step="0.5" value="5" style="width:76px"></label>' +
        '<select id="l2TreasureKind"><option value="individual">Individual</option><option value="hoard">Tesouro acumulado</option></select>' +
        '<button class="small" onclick="Leva2.treasure()">Gerar tesouro</button></div>' +
        (lastTreasure ? '<div class="leva2-result" style="white-space:pre-wrap">' + esc(lastTreasure) +
          '<br><button class="small ghost" onclick="Leva2.shareTreasure()">Enviar pro chat da mesa</button></div>' : '');
    }
    return html;
  }

  // ---------- loja ----------
  function myLinkedChars() {
    var mePart = data.participants.find(function (p) { return p.mine; });
    return mePart ? mePart.characters : [];
  }
  function shopHtml() {
    var shop = data.shop;
    var mine = myLinkedChars();
    var html = '<h3 style="margin-top:0">🛒 ' + esc(shop.name) + (shop.open ? '' : ' · fechada') + '</h3>';
    if (mine.length) {
      html += '<div class="row"><label style="margin:0">Comprar com ' +
        '<select id="l2BuyChar">' + mine.map(function (c) {
          return '<option value="' + c.id + '">' + esc(c.name) + ' · ' + c.gold + ' PO · ' +
            fmtKg(c.weightKg) + '/' + fmtKg(c.capacityKg) + '</option>';
        }).join('') + '</select></label></div>';
    } else {
      html += '<p class="muted">Ligue um personagem seu a esta campanha pra comprar com o ouro dele.</p>';
    }
    html += shop.items.length ? shop.items.map(function (it) {
      var soldOut = it.stock === 0;
      return '<div class="skill"><span><b>' + esc(it.name) + '</b>' +
        (it.category ? ' <span class="muted">· ' + esc(it.category) + '</span>' : '') +
        '<br><span class="muted">' + it.priceGp + ' PO · ' + fmtKg(it.weightKg) +
        ' · ' + (it.stock < 0 ? 'estoque livre' : soldOut ? 'esgotado' : 'estoque ' + it.stock) + '</span>' +
        (it.description ? '<br>' + esc(it.description) : '') + '</span>' +
        '<span><input id="l2Qty-' + it.id + '" type="number" min="1" max="100" value="1" style="width:58px" aria-label="Quantidade"> ' +
        '<button class="small" ' + (!shop.open || soldOut || !mine.length ? 'disabled' : '') +
        ' onclick="Leva2.buy(\'' + it.id + '\')">Comprar</button>' +
        (isOwner ? ' <button class="small ghost" onclick="Leva2.itemEdit(\'' + it.id + '\')">Editar</button>' +
          ' <button class="small ghost" onclick="Leva2.itemDelete(\'' + it.id + '\')">×</button>' : '') +
        '</span></div>';
    }).join('') : '<p class="muted">A loja ainda não tem itens.</p>';
    if (isOwner) {
      var it = shop.items.find(function (x) { return x.id === editingItemId; });
      html += '<h3>Configurar loja (mestre)</h3>' +
        '<div class="row"><input id="l2ShopName" maxlength="100" value="' + esc(shop.name) + '" style="flex:2;min-width:160px">' +
        '<label style="margin:0;font-weight:normal"><input type="checkbox" id="l2ShopOpen" style="width:auto" ' +
        (shop.open ? 'checked' : '') + '> aberta</label>' +
        '<button class="small" onclick="Leva2.shopSettings()">Salvar loja</button></div>' +
        '<h3>' + (it ? 'Editar item' : 'Novo item') + '</h3>' +
        '<div class="grid g2"><div><label>Nome</label><input id="l2ItemName" maxlength="100" value="' + esc(it ? it.name : '') + '"></div>' +
        '<div><label>Categoria</label><input id="l2ItemCategory" maxlength="50" value="' + esc(it ? it.category : '') + '" placeholder="Poções, armas..."></div>' +
        '<div><label>Preço (PO)</label><input id="l2ItemPrice" type="number" min="0" value="' + (it ? it.priceGp : 10) + '"></div>' +
        '<div><label>Peso (kg)</label><input id="l2ItemWeight" type="number" min="0" step="0.1" value="' + (it ? it.weightKg : 0.5) + '"></div>' +
        '<div><label>Estoque (-1 = livre)</label><input id="l2ItemStock" type="number" min="-1" value="' + (it ? it.stock : -1) + '"></div>' +
        '<div><label>Descrição</label><input id="l2ItemDesc" maxlength="500" value="' + esc(it ? it.description : '') + '"></div></div>' +
        '<div class="row" style="margin-top:8px"><button class="small" onclick="Leva2.itemSave()">' +
        (it ? 'Salvar item' : 'Adicionar item') + '</button>' +
        (it ? '<button class="small ghost" onclick="Leva2.itemEdit(\'\')">Cancelar</button>' : '') + '</div>';
    }
    return html;
  }

  // ---------- handout ----------
  function handoutHtml() {
    var html = '';
    var mine = data.handouts.filter(function (h) { return !isOwner || true; });
    html += mine.length ? mine.map(function (h) {
      return '<div class="skill"><span><b>✉️ ' + esc(h.title) + '</b> <span class="muted">pra ' +
        esc(h.targetName) + ' · ' + esc(when(h.createdAt)) + (h.readAt ? ' · lido' : ' · não lido') + '</span>' +
        (h.text ? '<br>' + esc(h.text) : '') +
        (h.imageId ? '<br><img class="leva2-handout-img" src="/api/image/' + esc(h.imageId) + '" alt="">' : '') +
        '</span>' + (isOwner
          ? '<span class="row" style="margin:0">' +
            (h.imageId && window.presentButtonHtml ? presentButtonHtml({
              campaignId: campId, imageId: h.imageId, title: h.title,
              caption: h.text || '', label: '📣 Apresentar pra mesa' }) : '') +
            '<button class="small ghost" onclick="Leva2.handoutDelete(\'' + h.id + '\')">Apagar</button></span>' : '') +
        '</div>';
    }).join('') : '<p class="muted">' + (isOwner
      ? 'Nenhum handout enviado ainda.'
      : 'Nenhum handout privado pra você ainda. Quando o mestre mandar um, ele aparece em pop-up só na sua tela.') + '</p>';
    if (isOwner) {
      var targets = data.participants.filter(function (p) { return !p.mine; });
      html += '<h3>Enviar handout pra um jogador só</h3>' +
        (targets.length
          ? '<label>Jogador</label><select id="l2HandoutTarget">' + targets.map(function (p) {
              return '<option value="' + p.id + '">' + esc(p.username) +
                (p.characters.length ? ' (' + esc(p.characters.map(function (c) { return c.name; }).join(', ')) + ')' : '') +
                '</option>';
            }).join('') + '</select>' +
            '<label>Título</label><input id="l2HandoutTitle" maxlength="120" placeholder="Ex.: A carta que só você leu">' +
            '<label>Texto (opcional se enviar imagem)</label><textarea id="l2HandoutText" rows="4"></textarea>' +
            '<div class="row"><button class="small" onclick="Leva2.handoutSend()">Enviar texto</button>' +
            '<label class="btnlike small" style="cursor:pointer;margin:0">🖼 Enviar com imagem' +
            '<input type="file" accept="image/*" class="hidden" onchange="Leva2.handoutSendImage(this)"></label></div>' +
            '<p class="muted">Só o jogador escolhido recebe — os outros nem ficam sabendo.</p>'
          : '<p class="muted">Nenhum jogador entrou na campanha ainda.</p>');
    }
    return html;
  }

  // ---------- sessões ----------
  function rsvpLabel(s) {
    var groups = { yes: [], maybe: [], no: [] };
    Object.keys(s.rsvps || {}).forEach(function (uid) {
      var r = s.rsvps[uid];
      if (groups[r.status]) groups[r.status].push(r.name || '?');
    });
    return '✅ ' + (groups.yes.join(', ') || 'ninguém') +
      ' · 🤔 ' + (groups.maybe.join(', ') || '—') +
      ' · ❌ ' + (groups.no.join(', ') || '—');
  }
  function sessionsHtml() {
    var html = data.sessions.length ? data.sessions.map(function (s) {
      var past = new Date(s.startsAt).getTime() + (s.durationMin || 180) * 60000 < Date.now();
      return '<div class="skill" style="' + (past ? 'opacity:.65' : '') + '"><span><b>📅 ' + esc(s.title) +
        '</b><br>' + esc(when(s.startsAt)) + ' · ' + esc(countdown(s.startsAt)) +
        ' · ' + Math.round((s.durationMin || 180) / 60 * 10) / 10 + 'h' +
        (s.place ? '<br><span class="muted">' + esc(s.place) + '</span>' : '') +
        (s.notes ? '<br>' + esc(s.notes) : '') +
        '<br><span class="muted">' + esc(rsvpLabel(s)) + '</span></span>' +
        '<span><button class="small' + (s.myRsvp === 'yes' ? '' : ' ghost') + '" onclick="Leva2.rsvp(\'' + s.id + '\',\'yes\')">✅ Vou</button> ' +
        '<button class="small' + (s.myRsvp === 'maybe' ? '' : ' ghost') + '" onclick="Leva2.rsvp(\'' + s.id + '\',\'maybe\')">🤔 Talvez</button> ' +
        '<button class="small' + (s.myRsvp === 'no' ? '' : ' ghost') + '" onclick="Leva2.rsvp(\'' + s.id + '\',\'no\')">❌ Não vou</button>' +
        (isOwner ? '<br><button class="small ghost" onclick="Leva2.sessionEdit(\'' + s.id + '\')">Editar</button> ' +
          '<button class="small ghost" onclick="Leva2.sessionDelete(\'' + s.id + '\')">×</button>' : '') +
        '</span></div>';
    }).join('') : '<p class="muted">Nenhuma sessão agendada.</p>';
    if (isOwner) {
      var s = data.sessions.find(function (x) { return x.id === editingSessionId; });
      var local = '';
      if (s) {
        var d = new Date(s.startsAt);
        local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
      html += '<h3>' + (s ? 'Editar sessão' : 'Agendar sessão (mestre)') + '</h3>' +
        '<div class="grid g2"><div><label>Título</label><input id="l2SessionTitle" maxlength="120" value="' +
        esc(s ? s.title : 'Sessão') + '"></div>' +
        '<div><label>Data e hora</label><input id="l2SessionWhen" type="datetime-local" value="' + local + '"></div>' +
        '<div><label>Duração (horas)</label><input id="l2SessionHours" type="number" min="0.5" max="24" step="0.5" value="' +
        (s ? (s.durationMin || 180) / 60 : 3) + '"></div>' +
        '<div><label>Local / chamada</label><input id="l2SessionPlace" maxlength="200" value="' + esc(s ? s.place : '') +
        '" placeholder="Discord, casa do mestre..."></div></div>' +
        '<label>Recado</label><textarea id="l2SessionNotes" rows="2">' + esc(s ? s.notes : '') + '</textarea>' +
        '<div class="row"><button class="small" onclick="Leva2.sessionSave()">' +
        (s ? 'Salvar sessão' : 'Agendar e avisar na sala') + '</button>' +
        (s ? '<button class="small ghost" onclick="Leva2.sessionEdit(\'\')">Cancelar</button>' : '') + '</div>';
    }
    return html;
  }

  // ---------- motor de áudio gerado + URL sincronizada ----------
  var Music = (function () {
    var ctx = null, master = null, nodes = [], noteNodes = [], timer = null, currentKey = '';
    var audioEl = null, enabled = false, audioError = '';
    var volume = 0.7, muted = false;
    try {
      volume = Math.min(1, Math.max(0, Number(localStorage.getItem('codexMusicVolume') || 0.7)));
      muted = localStorage.getItem('codexMusicMuted') === '1';
      enabled = localStorage.getItem('codexMusicEnabled') === '1';
    } catch (e) {}
    var PRESETS = {
      taverna: { root: 196, scale: [0, 2, 4, 7, 9, 12], stepMs: 420, wave: 'triangle', noise: 0.012, noiseFreq: 900, density: 0.72, drone: 0.015 },
      floresta: { root: 523.25, scale: [0, 4, 7, 12, 16], stepMs: 900, wave: 'sine', noise: 0.018, noiseFreq: 2400, density: 0.34, drone: 0 },
      chuva: { root: 174.61, scale: [0, 3, 7, 10], stepMs: 1600, wave: 'sine', noise: 0.11, noiseFreq: 5200, density: 0.18, drone: 0.008 },
      masmorra: { root: 65.41, scale: [0, 1, 6, 12], stepMs: 1800, wave: 'sine', noise: 0.012, noiseFreq: 420, density: 0.22, drone: 0.07 },
      misterio: { root: 220, scale: [0, 3, 7, 11, 14], stepMs: 1100, wave: 'sine', noise: 0.006, noiseFreq: 1200, density: 0.42, drone: 0.025 },
      batalha: { root: 98, scale: [0, 3, 5, 7, 10], stepMs: 300, wave: 'sawtooth', noise: 0.02, noiseFreq: 700, density: 0.62, drone: 0.035, drums: true },
      cidade: { root: 261.63, scale: [0, 2, 4, 7, 9], stepMs: 760, wave: 'triangle', noise: 0.035, noiseFreq: 1100, density: 0.38, drone: 0.008 },
      mar: { root: 146.83, scale: [0, 4, 7, 11], stepMs: 1400, wave: 'sine', noise: 0.075, noiseFreq: 650, density: 0.24, drone: 0.018 }
    };
    function savePrefs() {
      try {
        localStorage.setItem('codexMusicVolume', String(volume));
        localStorage.setItem('codexMusicMuted', muted ? '1' : '0');
        localStorage.setItem('codexMusicEnabled', enabled ? '1' : '0');
      } catch (e) {}
    }
    function ensureCtx() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.connect(ctx.destination);
      }
      master.gain.value = muted ? 0 : volume * 0.9;
      if (audioEl) { audioEl.volume = volume; audioEl.muted = muted; }
      return ctx;
    }
    function stopNodes() {
      clearInterval(timer); timer = null;
      nodes.concat(noteNodes).forEach(function (n) {
        try { if (n.stop) n.stop(); } catch (e) {}
        try { n.disconnect(); } catch (e) {}
      });
      nodes = []; noteNodes = [];
      if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); }
    }
    function noiseBuffer() {
      var len = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        ch[i] = last * 3.2;
      }
      return buf;
    }
    function pseudo(step, salt) {
      var x = Math.sin(step * 127.1 + salt * 311.7) * 43758.5453;
      return x - Math.floor(x);
    }
    function note(freq, at, dur, wave, gain) {
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = wave; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g); g.connect(master);
      osc.start(at); osc.stop(at + dur + 0.05);
      noteNodes.push(osc, g);
    }
    function drum(at, deep) {
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(deep ? 110 : 170, at);
      osc.frequency.exponentialRampToValueAtTime(48, at + 0.16);
      g.gain.setValueAtTime(deep ? 0.5 : 0.28, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      osc.connect(g); g.connect(master); osc.start(at); osc.stop(at + 0.25);
      noteNodes.push(osc, g);
    }
    function startPreset(presetId, startedAt) {
      var p = PRESETS[presetId];
      if (!p || !ensureCtx()) return;
      stopNodes();
      if (p.drone) {
        [p.root / 2, p.root * 0.75].forEach(function (f) {
          var osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = 'sine'; osc.frequency.value = f; g.gain.value = p.drone;
          osc.connect(g); g.connect(master); osc.start(); nodes.push(osc, g);
        });
      }
      if (p.noise) {
        var src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
        var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = p.noiseFreq;
        var g2 = ctx.createGain(); g2.gain.value = p.noise;
        var lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
        lfo.frequency.value = presetId === 'mar' ? 0.09 : 0.05;
        lfoGain.gain.value = p.noise * 0.45;
        lfo.connect(lfoGain); lfoGain.connect(g2.gain);
        src.connect(filter); filter.connect(g2); g2.connect(master);
        src.start(); lfo.start(); nodes.push(src, filter, g2, lfo, lfoGain);
      }
      var step = Math.max(0, Math.floor((Date.now() - (startedAt || Date.now())) / p.stepMs));
      var schedule = function () {
        if (!ctx || ctx.state !== 'running') return;
        var ahead = ctx.currentTime + 0.35;
        var targetStep = Math.max(step, Math.floor((Date.now() - (startedAt || Date.now())) / p.stepMs));
        while (step <= targetStep) {
          var at = ctx.currentTime + 0.03;
          if (pseudo(step, 1) < p.density) {
            var semi = p.scale[Math.floor(pseudo(step, 2) * p.scale.length)];
            var octave = pseudo(step, 3) > 0.82 ? 2 : 1;
            note(p.root * Math.pow(2, semi / 12) * octave, at,
              Math.min(2.4, p.stepMs / 1000 * 1.8), p.wave, presetId === 'batalha' ? 0.055 : 0.09);
          }
          if (p.drums) drum(at, step % 4 === 0);
          if (presetId === 'masmorra' && pseudo(step, 4) > 0.72) {
            note(880 + pseudo(step, 5) * 500, at, 0.35, 'sine', 0.045);
          }
          step++;
          if (step > targetStep + 4) break;
        }
        noteNodes = noteNodes.slice(-80);
      };
      schedule();
      timer = setInterval(schedule, Math.min(500, p.stepMs));
    }
    function startCustom(url, startedAt) {
      stopNodes();
      audioError = '';
      if (!audioEl) { audioEl = new Audio(); audioEl.loop = true; audioEl.preload = 'auto'; }
      audioEl.onerror = function () {
        audioError = '⚠️ Não consegui tocar esse áudio (link quebrado ou formato não suportado).';
        clearInterval(timer); timer = null;
        renderMini();
      };
      audioEl.src = url; audioEl.volume = volume; audioEl.muted = muted;
      var sync = function () {
        if (audioEl.duration && isFinite(audioEl.duration)) {
          var elapsed = Math.max(0, (Date.now() - (startedAt || Date.now())) / 1000);
          var pos = elapsed % audioEl.duration;
          if (Math.abs(audioEl.currentTime - pos) > 2.5) {
            try { audioEl.currentTime = pos; } catch (e) {}
          }
        }
      };
      audioEl.onloadedmetadata = function () { audioError = ''; sync(); renderMini(); };
      audioEl.play().then(sync).catch(function () {
        if (!audioError) {
          audioError = '🔈 Toque em “Ouvir” pra liberar o som neste aparelho.';
        }
        renderMini();
      });
      timer = setInterval(sync, 5000);
    }
    var active = null; // {music, campaignId, campaignName}
    function apply(music, cid, cname) {
      if (!music || !music.playing) {
        if (active && (cid == null || active.campaignId === cid)) {
          active = null; currentKey = ''; stopNodes(); renderMini();
        }
        return;
      }
      active = { music: music, campaignId: cid, campaignName: cname || '' };
      var key = cid + '|' + (music.presetId || music.customUrl) + '|' + music.startedAt;
      renderMini();
      if (!enabled || key === currentKey) return;
      currentKey = key;
      if (!ensureCtx()) return;
      ctx.resume().then(function () {
        if (music.customUrl) startCustom(music.customUrl, music.startedAt);
        else startPreset(music.presetId, music.startedAt);
        renderMini();
      }).catch(function () { renderMini(); });
    }
    var miniSig = '';
    function renderMini() {
      var host = el('leva2MusicMini');
      if (!host) {
        host = document.createElement('div');
        host.id = 'leva2MusicMini';
        document.body.appendChild(host);
        miniSig = '';
      }
      if (!active) {
        if (miniSig !== 'off') {
          host.innerHTML = ''; host.className = 'hidden'; miniSig = 'off';
        }
        return;
      }
      // Não reconstrói a cada poll: interrompia quem arrastava o
      // volume. Só redesenha se algo visível mudou (e nunca com o
      // slider em uso).
      var sig = [active.music.title, active.campaignName,
        enabled && ctx && ctx.state === 'running', muted,
        Math.round(volume * 100), audioError].join('|');
      if (sig === miniSig) return;
      var ae = document.activeElement;
      if (ae && host.contains(ae) && ae.type === 'range') return;
      miniSig = sig;
      host.className = 'leva2-music-mini';
      host.innerHTML = '<span>🎵 <b>' + esc(active.music.title || 'Ambiente') + '</b>' +
        (active.campaignName ? ' <span class="muted">' + esc(active.campaignName) + '</span>' : '') +
        (audioError ? ' <span class="err">' + esc(audioError) + '</span>' : '') + '</span>' +
        '<button class="small" onclick="Leva2.musicEnable()">' +
        (enabled && ctx && ctx.state === 'running' ? '🔊' : '🔈 Ouvir') + '</button>' +
        '<input type="range" min="0" max="100" value="' + Math.round(volume * 100) +
        '" aria-label="Volume da música" oninput="Leva2.musicVolume(this.value)">' +
        '<button class="small ghost" onclick="Leva2.musicMute()">' + (muted ? 'Desmutar' : 'Mutar') + '</button>';
    }
    return {
      apply: apply,
      enabled: function () { return enabled; },
      volume: function () { return volume; },
      muted: function () { return muted; },
      enable: function () {
        enabled = true; savePrefs();
        if (ensureCtx()) ctx.resume().catch(function () {});
        currentKey = '';
        if (active) apply(active.music, active.campaignId, active.campaignName);
        renderMini();
        if (data && tab === 'musica') render();
      },
      setVolume: function (v) {
        volume = Math.min(1, Math.max(0, Number(v) / 100));
        if (volume > 0) muted = false;
        savePrefs(); ensureCtx();
      },
      toggleMute: function () {
        muted = !muted; savePrefs(); ensureCtx(); renderMini();
        if (data && tab === 'musica') render();
      }
    };
  })();

  // ---------- handout em pop-up + música ao vivo ----------
  var handoutQueue = [], handoutCurrent = null, handoutMinimized = false;
  function renderHandout() {
    var host = el('leva2HandoutPop');
    if (!host) {
      host = document.createElement('div');
      host.id = 'leva2HandoutPop';
      document.body.appendChild(host);
    }
    if (!handoutCurrent) { host.innerHTML = ''; host.className = 'hidden'; return; }
    var h = handoutCurrent;
    if (handoutMinimized) {
      host.className = 'present-chip leva2-handout-chip';
      host.innerHTML = '<button type="button" onclick="Leva2.handoutReopen()"><span>✉️ ' +
        esc(h.title) + '</span></button>';
      return;
    }
    host.className = 'present-overlay';
    host.innerHTML = '<div class="present-card" role="dialog" aria-label="Handout privado">' +
      '<div class="present-head"><b>✉️ ' + esc(h.title) + '</b>' +
      '<span class="muted">só pra você · ' + esc(h.campaignName || '') + '</span><span style="flex:1"></span>' +
      '<button class="small ghost" onclick="Leva2.handoutMinimize()">— Minimizar</button>' +
      '<button class="small ghost" onclick="Leva2.handoutClose()">✕ Fechar</button></div>' +
      (h.imageId ? '<img class="present-img" src="/api/image/' + esc(h.imageId) + '" alt="">' : '') +
      (h.text ? '<p class="present-caption" style="white-space:pre-wrap">' + esc(h.text) + '</p>' : '') +
      '<p class="muted">Handout privado do mestre — os outros jogadores não receberam.</p></div>';
  }
  var pollLiveBusy = false;
  async function pollLive() {
    if (pollLiveBusy) return;
    var app = el('app');
    var t20app = document.getElementById('tormentaApp');
    if ((!app || app.classList.contains('hidden')) &&
        !(t20app && !t20app.classList.contains('hidden'))) return;
    if (document.hidden) return;
    pollLiveBusy = true;
    try {
      var d = await api('/api/leva2/live');
      var playing = (d.campaigns || []).filter(function (c) { return c.music && c.music.playing; });
      playing.sort(function (a, b) { return (b.music.startedAt || 0) - (a.music.startedAt || 0); });
      if (playing.length) Music.apply(playing[0].music, playing[0].campaignId, playing[0].campaignName);
      else Music.apply({ playing: false }, null, '');
      var fresh = [];
      (d.campaigns || []).forEach(function (c) { fresh = fresh.concat(c.handouts || []); });
      fresh.forEach(function (h) {
        if ((!handoutCurrent || handoutCurrent.id !== h.id) &&
            !handoutQueue.some(function (x) { return x.id === h.id; })) handoutQueue.push(h);
      });
      if (!handoutCurrent && handoutQueue.length) {
        handoutCurrent = handoutQueue.shift();
        handoutMinimized = false;
        renderHandout();
      }
    } catch (e) { /* tenta no próximo ciclo */ }
    finally { pollLiveBusy = false; }
  }
  window.addEventListener('codex-rt-campaign', function () { pollLive(); });
  var liveTick = 0;
  setInterval(function () {
    if (document.hidden) return;
    liveTick++;
    if (window.CodexRealtime && CodexRealtime.connected() && liveTick % 8) return;
    pollLive();
  }, 4000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pollLive(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pollLive);
  else pollLive();

  window.Leva2 = {
    mount: mount, close: close,
    setTab: function (t) { tab = t; render(); },
    musicEnable: function () { Music.enable(); },
    musicVolume: function (v) { Music.setVolume(v); },
    musicMute: function () { Music.toggleMute(); },
    musicPreset: async function (id) {
      Music.enable();
      try { await act({ action: 'music.set', presetId: id }); } catch (e) { fail(e); }
    },
    musicCustom: async function () {
      Music.enable();
      try {
        await act({ action: 'music.set', customUrl: el('l2MusicUrl').value.trim(),
          title: el('l2MusicTitle').value.trim() });
      } catch (e) { fail(e); }
    },
    musicStop: async function () {
      try { await act({ action: 'music.stop' }); Music.apply({ playing: false }, campId, ''); }
      catch (e) { fail(e); }
    },
    tableEdit: function (id) { editingTableId = id; render(); },
    tableSave: async function () {
      var entries = el('l2TableEntries').value.split('\n').map(function (line) {
        var m = line.match(/^\s*(\d+(?:[.,]\d+)?)\s*\|\s*(.+)$/);
        return m ? { weight: Number(m[1].replace(',', '.')), text: m[2].trim() }
          : { weight: 1, text: line.trim() };
      }).filter(function (e) { return e.text; });
      try {
        await act({ action: 'table.save', id: editingTableId || undefined,
          name: el('l2TableName').value, entries: entries,
          shared: el('l2TableShared').checked });
        editingTableId = ''; render();
      } catch (e) { fail(e); }
    },
    tableDelete: async function (id) {
      if (!confirm('Apagar esta tabela?')) return;
      try { await act({ action: 'table.delete', id: id }); } catch (e) { fail(e); }
    },
    tableRoll: async function (id) {
      try {
        var r = await act({ action: 'table.roll', id: id });
        lastResult = r.tableName + ': ' + r.result;
        render();
      } catch (e) { fail(e); }
    },
    treasure: async function () {
      try {
        var r = await act({ action: 'treasure.generate',
          cr: Number(el('l2TreasureCr').value), kind: el('l2TreasureKind').value });
        lastTreasure = r.treasure.title + '\n' + r.treasure.text;
        render();
      } catch (e) { fail(e); }
    },
    shareLast: async function () {
      try {
        await api('/api/chat', { campaignId: campId, text: '🎲 ' + lastResult });
        alert('Enviado pro chat da mesa.');
        if (window.RollHistory) RollHistory.refresh();
      } catch (e) { fail(e); }
    },
    shareTreasure: async function () {
      try {
        await api('/api/chat', { campaignId: campId, text: '💰 ' + lastTreasure.slice(0, 950) });
        alert('Enviado pro chat da mesa.');
        if (window.RollHistory) RollHistory.refresh();
      } catch (e) { fail(e); }
    },
    shopSettings: async function () {
      try {
        await act({ action: 'shop.settings', name: el('l2ShopName').value,
          open: el('l2ShopOpen').checked });
      } catch (e) { fail(e); }
    },
    itemEdit: function (id) { editingItemId = id; render(); },
    itemSave: async function () {
      try {
        await act({ action: 'shop.item.save', id: editingItemId || undefined, item: {
          name: el('l2ItemName').value, category: el('l2ItemCategory').value,
          priceGp: Number(el('l2ItemPrice').value), weightKg: Number(el('l2ItemWeight').value),
          stock: Number(el('l2ItemStock').value), description: el('l2ItemDesc').value
        } });
        editingItemId = ''; render();
      } catch (e) { fail(e); }
    },
    itemDelete: async function (id) {
      if (!confirm('Apagar este item da loja?')) return;
      try { await act({ action: 'shop.item.delete', id: id }); } catch (e) { fail(e); }
    },
    buy: async function (itemId) {
      var charSel = el('l2BuyChar');
      if (!charSel) return alert('Ligue um personagem seu a esta campanha.');
      try {
        var r = await act({ action: 'shop.buy', itemId: itemId,
          characterId: Number(charSel.value),
          qty: Number((el('l2Qty-' + itemId) || {}).value || 1) });
        alert('Comprado: ' + r.bought.qty + '× ' + r.bought.item + ' por ' + r.bought.totalGp +
          ' PO. ' + r.bought.characterName + ' ficou com ' + r.bought.gold + ' PO e ' +
          fmtKg(r.bought.weightKg) + ' de carga.');
        if (typeof refresh === 'function') refresh();
      } catch (e) { fail(e); }
    },
    handoutSend: async function () {
      try {
        await act({ action: 'handout.create', targetUserId: Number(el('l2HandoutTarget').value),
          title: el('l2HandoutTitle').value, text: el('l2HandoutText').value });
        alert('Handout enviado — só aquele jogador recebe.');
      } catch (e) { fail(e); }
    },
    handoutSendImage: async function (input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      try {
        var image = await PresentPanel.compressImage(file, 1600,
          { title: 'Imagem do handout', defaultRatio: 'original' });
        if (!image) return; // cancelou no ajustador de proporção
        await act({ action: 'handout.create', targetUserId: Number(el('l2HandoutTarget').value),
          title: el('l2HandoutTitle').value, text: el('l2HandoutText').value, image: image });
        alert('Handout enviado — só aquele jogador recebe.');
      } catch (e) { fail(e); }
    },
    handoutDelete: async function (id) {
      if (!confirm('Apagar este handout?')) return;
      try { await act({ action: 'handout.delete', id: id }); } catch (e) { fail(e); }
    },
    handoutMinimize: function () { handoutMinimized = true; renderHandout(); },
    handoutReopen: function () { handoutMinimized = false; renderHandout(); },
    handoutClose: async function () {
      var h = handoutCurrent;
      handoutCurrent = null; handoutMinimized = false; renderHandout();
      if (h) {
        try { await api('/api/leva2', { campaignId: h.campaignId, action: 'handout.read', id: h.id }); }
        catch (e) {}
      }
      if (handoutQueue.length) {
        handoutCurrent = handoutQueue.shift(); renderHandout();
      }
      if (campId && data) load(false);
    },
    rsvp: async function (id, status) {
      try { await act({ action: 'session.rsvp', id: id, status: status }); }
      catch (e) { fail(e); }
    },
    sessionEdit: function (id) { editingSessionId = id; render(); },
    sessionSave: async function () {
      var whenVal = el('l2SessionWhen').value;
      if (!whenVal) return alert('Escolha data e hora da sessão.');
      try {
        await act({ action: 'session.save', id: editingSessionId || undefined, session: {
          title: el('l2SessionTitle').value,
          startsAt: new Date(whenVal).toISOString(),
          durationMin: Math.round(Number(el('l2SessionHours').value || 3) * 60),
          place: el('l2SessionPlace').value, notes: el('l2SessionNotes').value
        } });
        editingSessionId = ''; render();
      } catch (e) { fail(e); }
    },
    sessionDelete: async function (id) {
      if (!confirm('Apagar esta sessão agendada?')) return;
      try { await act({ action: 'session.delete', id: id }); } catch (e) { fail(e); }
    }
  };
})();
