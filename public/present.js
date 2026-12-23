// Apresentação de imagem do mestre: pop-up rápido na tela de todos os
// jogadores da campanha (personagem, local, item...). Só o mestre envia
// (upload ou imagem já hospedada). Fechar/minimizar é local: não afeta
// os outros jogadores nem tira a imagem do ar — quem tira é o mestre.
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
        '<span>' + esc(p.title || 'Imagem do mestre') + '</span></button>';
      return;
    }
    el.className = 'present-overlay';
    el.innerHTML =
      '<div class="present-card" role="dialog" aria-label="Imagem apresentada pelo mestre">' +
      '<div class="present-head"><b>' + esc(p.title || 'Imagem do mestre') + '</b>' +
      '<span class="muted">' + esc(p.campaignName || '') + '</span>' +
      '<span style="flex:1"></span>' +
      '<button class="small ghost" onclick="PresentPanel.minimize()" aria-label="Minimizar">— Minimizar</button>' +
      '<button class="small ghost" onclick="PresentPanel.close()" aria-label="Fechar">✕ Fechar</button></div>' +
      '<img class="present-img" src="/api/image/' + esc(p.imageId) + '" alt="' + esc(p.title || 'Imagem apresentada') + '">' +
      (p.caption ? '<p class="present-caption">' + esc(p.caption) + '</p>' : '') +
      (p.isOwner
        ? '<div class="row"><button class="small" onclick="PresentPanel.clear()">Tirar do ar pra todo mundo</button>' +
          '<span class="muted">Fechar/minimizar aqui só afeta a sua tela.</span></div>'
        : '') +
      '</div>';
  }
  async function poll() {
    if (document.visibilityState === 'hidden') return;
    if (!window.me && !document.getElementById('app')) return;
    var app = document.getElementById('app');
    if (app && app.classList.contains('hidden')) return; // deslogado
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
    timer = setInterval(poll, 4000);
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

  window.PresentPanel = {
    start: start,
    compressImage: compressImage,
    // Caixa do mestre na sala da campanha: enviar imagem pra mesa toda.
    senderHtml: function (campId) {
      return '<div class="card" aria-label="Apresentar imagem">' +
        '<h2>📣 Apresentar imagem pra mesa</h2>' +
        '<p class="muted">Envie uma imagem (personagem, local, item...) e ela aparece em pop-up ' +
        'na tela de todos os jogadores da campanha. Cada um pode fechar ou minimizar na própria tela.</p>' +
        '<label>Título (opcional)</label><input id="presentTitle" maxlength="120" placeholder="Ex.: A taverna do Corvo">' +
        '<label>Legenda (opcional)</label><input id="presentCaption" maxlength="500" placeholder="Ex.: É aqui que vocês acordam.">' +
        '<div class="row" style="margin-top:8px">' +
        '<label class="btnlike">🖼 Escolher imagem e apresentar' +
        '<input type="file" accept="image/*" class="hidden" onchange="PresentPanel.sendUpload(' + campId + ', this)"></label>' +
        '<button class="ghost" onclick="PresentPanel.clearCamp(' + campId + ')">Tirar imagem do ar</button></div>' +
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
    // Imagem já hospedada (tópico do World Building, retrato de NPC/monstro...).
    presentTopic: async function (campId, imageId, title) {
      try {
        await api('/api/present', { campaignId: campId, imageId: imageId, title: title || '', caption: '' });
        poll();
      } catch (e) { alert(e.message); }
    },
    presentImage: async function (campId, imageId, title, caption) {
      await api('/api/present', { campaignId: campId, imageId: imageId,
        title: title || '', caption: caption || '' });
      poll();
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else start();
})();
