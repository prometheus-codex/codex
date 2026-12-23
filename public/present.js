// Apresentação de imagem pra mesa: pop-up rápido na tela de todos os
// jogadores da campanha (NPC, lugar, monstro, personagem...). O mestre
// apresenta upload ou qualquer imagem salva que ele pode ver; jogador
// apresenta a imagem do próprio personagem ligado à campanha (o
// servidor confere a posse). Fechar/minimizar é local: não afeta os
// outros nem tira do ar — tirar do ar é de quem enviou ou do mestre.
(function () {
  var current = null;      // apresentação exibida agora
  var minimized = false;
  var timer = null;

  function dismissed(id) {
    try { return localStorage.getItem('presentDismissed:' + id) === '1'; } catch (e) { return false; }
  }
  function dismiss(id) {
    try { localStorage.setItem('presentDismissed:' + id, '1'); } catch (e) {}
  }
  function root() {
    var el = document.getElementById('presentPop');
    if (!el) {
      el = document.createElement('div');
      el.id = 'presentPop';
      document.body.appendChild(el);
    }
    return el;
  }
  function render() {
    var el = root();
    if (!current) { el.innerHTML = ''; el.className = 'hidden'; return; }
    var p = current;
    if (minimized) {
      el.className = 'present-chip';
      el.innerHTML = '<button type="button" onclick="PresentPanel.reopen()" aria-label="Reabrir imagem apresentada">' +
        '<img src="/api/image/' + esc(p.imageId) + '" alt="">' +
        '<span>' + esc(p.title || 'Imagem apresentada') + '</span></button>';
      return;
    }
    el.className = 'present-overlay';
    el.innerHTML =
      '<div class="present-card" role="dialog" aria-label="Imagem apresentada pra mesa">' +
      '<div class="present-head"><b>' + esc(p.title || 'Imagem apresentada') + '</b>' +
      '<span class="muted">' + esc(p.campaignName || '') +
      (p.senderName ? ' · enviada por ' + esc(p.senderName) : '') + '</span>' +
      '<span style="flex:1"></span>' +
      '<button class="small ghost" onclick="PresentPanel.minimize()" aria-label="Minimizar">— Minimizar</button>' +
      '<button class="small ghost" onclick="PresentPanel.close()" aria-label="Fechar">✕ Fechar</button></div>' +
      '<img class="present-img" src="/api/image/' + esc(p.imageId) + '" alt="' + esc(p.title || 'Imagem apresentada') + '">' +
      (p.caption ? '<p class="present-caption">' + esc(p.caption) + '</p>' : '') +
      (p.canClear || p.isOwner
        ? '<div class="row"><button class="small" onclick="PresentPanel.clear()">Tirar do ar pra todo mundo</button>' +
          '<span class="muted">Fechar/minimizar aqui só afeta a sua tela.</span></div>'
        : '') +
      '</div>';
  }
  async function poll() {
    if (document.visibilityState === 'hidden') return;
    if (!window.me && !document.getElementById('app')) return;
    var app = document.getElementById('app');
    var t20 = document.getElementById('tormentaApp');
    if (app && app.classList.contains('hidden') &&
        !(t20 && !t20.classList.contains('hidden'))) return; // deslogado/divisão
    try {
      var d = await api('/api/present');
      var list = (d.presentations || []).filter(function (p) { return !dismissed(p.id); });
      list.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      var next = list[0] || null;
      if (!next) {
        if (current) { current = null; minimized = false; render(); }
        return;
      }
      if (!current || current.id !== next.id) {
        current = next; minimized = false; render();
      } else {
        current = next; // mantém título/legenda/isOwner frescos
      }
    } catch (e) { /* sem rede/sessão: tenta no próximo ciclo */ }
  }
  function start() {
    if (timer) return;
    // Aba escondida não gasta rede/bateria; ao voltar, confere na hora.
    window.addEventListener('codex-rt-present', function () { poll(); });
    var tick = 0;
    timer = setInterval(function () {
      if (document.hidden) return;
      tick++;
      if (window.CodexRealtime && CodexRealtime.connected() && tick % 8) return;
      poll();
    }, 4000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
    poll();
  }
  // Ajustador de proporção no aparelho (padrão: original da cena/local)
  // e compressão. Cancelar devolve null e nada é enviado.
  async function compressImage(file, maxSide, opts) {
    maxSide = maxSide || 1600;
    if (window.ImageRatio) {
      return ImageRatio.pick(file, Object.assign(
        { title: 'Imagem pra apresentar', defaultRatio: 'original', maxSide: maxSide, quality: 0.85 },
        opts || {}));
    }
    var bmp = null, img = null, w, h, draw;
    if (window.createImageBitmap) { try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; } }
    if (bmp) { w = bmp.width; h = bmp.height; draw = function (ctx, dw, dh) { ctx.drawImage(bmp, 0, 0, dw, dh); }; }
    else {
      var url = URL.createObjectURL(file);
      img = await new Promise(function (res, rej) {
        var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = url;
      });
      w = img.naturalWidth || img.width; h = img.naturalHeight || img.height;
      draw = function (ctx, dw, dh) { ctx.drawImage(img, 0, 0, dw, dh); };
    }
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var dw = Math.max(1, Math.round(w * scale)), dh = Math.max(1, Math.round(h * scale));
    var cv = document.createElement('canvas'); cv.width = dw; cv.height = dh;
    draw(cv.getContext('2d'), dw, dh);
    var blob = await new Promise(function (res) { cv.toBlob(res, 'image/webp', 0.85); });
    if (!blob || blob.type !== 'image/webp') {
      blob = await new Promise(function (res) { cv.toBlob(res, 'image/jpeg', 0.85); });
    }
    if (img) URL.revokeObjectURL(img.src);
    if (!blob) throw new Error('Não consegui preparar essa imagem.');
    var dataUrl = await new Promise(function (res, rej) {
      var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej;
      r.readAsDataURL(blob);
    });
    return { dataUrl: dataUrl, w: dw, h: dh, name: file.name };
  }

  function attr(v) { return esc(v == null ? '' : v); }
  // Botão 📣 reutilizável (data-* + clique delegado abaixo): título e
  // legenda com aspas não quebram o HTML/JS inline.
  function buttonHtml(opts) {
    opts = opts || {};
    if (!opts.campaignId && !opts.characterId && !opts.npcSheetId && !opts.npcId) return '';
    if (!opts.imageId && !opts.characterId && !opts.npcSheetId && !opts.npcId) return '';
    return '<button type="button" class="small ghost present-send"' +
      ' data-campaign-id="' + attr(opts.campaignId || '') + '"' +
      ' data-image-id="' + attr(opts.imageId || '') + '"' +
      ' data-character-id="' + attr(opts.characterId || '') + '"' +
      ' data-npc-sheet-id="' + attr(opts.npcSheetId || '') + '"' +
      ' data-npc-id="' + attr(opts.npcId || '') + '"' +
      ' data-title="' + attr(opts.title || '') + '"' +
      ' data-caption="' + attr(opts.caption || '') + '"' +
      ' title="Mostrar esta imagem em pop-up pra todos da campanha">' +
      esc(opts.label || '📣 Apresentar pra mesa') + '</button>';
  }
  function ownCharacter(charId) {
    try {
      return (typeof characters !== 'undefined' ? characters : [])
        .find(function (c) { return c.id === Number(charId); }) || null;
    } catch (e) { return null; }
  }
  function campaignName(campId) {
    try {
      var c = (typeof campaigns !== 'undefined' ? campaigns : [])
        .find(function (x) { return x.id === Number(campId); });
      return c ? c.name : ('campanha ' + campId);
    } catch (e) { return 'campanha ' + campId; }
  }
  // Personagem em várias campanhas: pergunta pra qual mesa enviar.
  // Sem campanha ligada: orienta a ligar antes (servidor também barra).
  function chooseCampaign(charId, preferred) {
    var ch = ownCharacter(charId);
    var ids = ch && Array.isArray(ch.campaignIds) ? ch.campaignIds.slice() : [];
    if (preferred && ids.indexOf(Number(preferred)) >= 0) return Number(preferred);
    if (preferred && !ch) return Number(preferred); // ficha do grupo (mestre)
    if (!ids.length) {
      alert('Ligue este personagem a uma campanha antes de mostrar a imagem dele pra mesa.');
      return null;
    }
    if (ids.length === 1) return ids[0];
    var lines = ids.map(function (id, i) { return (i + 1) + ' — ' + campaignName(id); });
    var answer = prompt('Mostrar a imagem de ' + (ch ? ch.name : 'personagem') +
      ' pra qual campanha?\n' + lines.join('\n'), '1');
    var n = parseInt(answer, 10);
    return n >= 1 && n <= ids.length ? ids[n - 1] : null;
  }
  async function sendPayload(payload) {
    await api('/api/present', payload);
    poll();
  }

  window.PresentPanel = {
    start: start,
    compressImage: compressImage,
    // Caixa na sala da campanha. Mestre: upload livre + tirar do ar.
    // Jogador (e mestre com personagem ligado): mostrar o próprio
    // personagem pra mesa, sem upload arbitrário.
    senderHtml: function (campId, opts) {
      opts = opts || {};
      var chars = (opts.characters || []).filter(function (ch) {
        return ch && (ch.portraitId || ch.portrait);
      });
      var charBtns = chars.length
        ? '<div class="row" style="margin-top:8px">' + chars.map(function (ch) {
            return buttonHtml({ campaignId: campId, characterId: ch.id,
              title: ch.name, label: '📣 Mostrar ' + ch.name + ' pra mesa' });
          }).join('') + '</div>'
        : (opts.isOwner ? '' :
          '<p class="muted">Ligue um personagem com foto a esta campanha pra poder mostrar a imagem dele pra mesa.</p>');
      if (!opts.isOwner) {
        return '<div class="card" aria-label="Mostrar meu personagem">' +
          '<h2>📣 Mostrar meu personagem pra mesa</h2>' +
          '<p class="muted">A imagem do seu personagem aparece em pop-up na tela de todos ' +
          'da campanha. Cada um pode fechar ou minimizar na própria tela.</p>' +
          charBtns + '</div>';
      }
      return '<div class="card" aria-label="Apresentar imagem">' +
        '<h2>📣 Apresentar imagem pra mesa</h2>' +
        '<p class="muted">Envie uma imagem (NPC, lugar, item...) ou use o botão 📣 em qualquer ' +
        'imagem salva — NPC, lugar do World Building, monstro, mapa, handout. Ela aparece em ' +
        'pop-up na tela de todos da campanha; cada um fecha ou minimiza na própria tela.</p>' +
        '<label>Título (opcional)</label><input id="presentTitle" maxlength="120" placeholder="Ex.: A taverna do Corvo">' +
        '<label>Legenda (opcional)</label><input id="presentCaption" maxlength="500" placeholder="Ex.: É aqui que vocês acordam.">' +
        '<div class="row" style="margin-top:8px">' +
        '<label class="btnlike">🖼 Escolher imagem e apresentar' +
        '<input type="file" accept="image/*" class="hidden" onchange="PresentPanel.sendUpload(' + campId + ', this)"></label>' +
        '<button class="ghost" onclick="PresentPanel.clearCamp(' + campId + ')">Tirar imagem do ar</button></div>' +
        charBtns +
        '<p class="err" id="presentErr"></p></div>';
    },
    sendUpload: async function (campId, input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      var err = $('presentErr');
      try {
        var image = await compressImage(file, 1600);
        if (!image) return; // cancelou no ajustador de proporção
        await api('/api/present', { campaignId: campId, image: image,
          title: $('presentTitle') ? $('presentTitle').value : '',
          caption: $('presentCaption') ? $('presentCaption').value : '' });
        if (err) err.textContent = '';
        poll();
      } catch (e) { if (err) err.textContent = e.message; else alert(e.message); }
    },
    buttonHtml: buttonHtml,
    // Imagem já hospedada (World Building, monstro, mapa, handout...).
    presentTopic: async function (campId, imageId, title, caption) {
      try {
        await sendPayload({ campaignId: campId, imageId: imageId,
          title: title || '', caption: caption || '' });
      } catch (e) { alert(e.message); }
    },
    presentImage: async function (campId, imageId, title, caption) {
      await sendPayload({ campaignId: campId, imageId: imageId,
        title: title || '', caption: caption || '' });
    },
    // Personagem: jogador só o próprio ligado; mestre também o do grupo.
    presentCharacter: async function (campId, characterId, title, caption) {
      var target = chooseCampaign(characterId, campId);
      if (!target) return;
      try {
        await sendPayload({ campaignId: target, characterId: Number(characterId),
          title: title || '', caption: caption || '' });
      } catch (e) { alert(e.message); }
    },
    presentNpcSheet: async function (campId, npcSheetId, title, caption) {
      try {
        await sendPayload({ campaignId: campId, npcSheetId: Number(npcSheetId),
          title: title || '', caption: caption || '' });
      } catch (e) { alert(e.message); }
    },
    presentNpc: async function (campId, npcId, title, caption) {
      try {
        await sendPayload({ campaignId: campId, npcId: String(npcId),
          title: title || '', caption: caption || '' });
      } catch (e) { alert(e.message); }
    },
    clearCamp: async function (campId) {
      try { await api('/api/present', { campaignId: campId, action: 'clear' }); poll(); }
      catch (e) { alert(e.message); }
    },
    clear: async function () {
      if (!current) return;
      try {
        await api('/api/present', { campaignId: current.campaignId, action: 'clear' });
        current = null; minimized = false; render();
      } catch (e) { alert(e.message); }
    },
    close: function () {
      if (current) dismiss(current.id);
      current = null; minimized = false; render();
      poll(); // pode haver outra apresentação de outra campanha
    },
    minimize: function () { minimized = true; render(); },
    reopen: function () { minimized = false; render(); }
  };
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.present-send') : null;
    if (!btn) return;
    var d = btn.dataset || {};
    if (d.characterId) {
      window.PresentPanel.presentCharacter(d.campaignId ? Number(d.campaignId) : null,
        Number(d.characterId), d.title || '', d.caption || '');
    } else if (d.npcSheetId) {
      window.PresentPanel.presentNpcSheet(Number(d.campaignId), Number(d.npcSheetId),
        d.title || '', d.caption || '');
    } else if (d.npcId) {
      window.PresentPanel.presentNpc(Number(d.campaignId), d.npcId,
        d.title || '', d.caption || '');
    } else if (d.imageId) {
      window.PresentPanel.presentTopic(Number(d.campaignId), d.imageId,
        d.title || '', d.caption || '');
    }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else start();
})();
