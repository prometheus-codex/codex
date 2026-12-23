// CODEX — proporção/recorte de imagem no aparelho, antes de subir.
// Todo envio de imagem (retrato de ficha/NPC, monstro, mapa, World
// Building, apresentar, handout) passa por aqui: a pessoa escolhe a
// proporção (original, 1:1, 3:4, 16:9 ou mapa 3:2), arrasta pra
// enquadrar e usa o zoom — o recorte é feito no canvas, sem distorcer
// (nunca estica: corta o excesso) e já sai comprimido em WebP/JPEG.
// Cancelar devolve null e quem chamou simplesmente não envia nada.
(function () {
  'use strict';

  var PRESETS = [
    { id: 'original', label: 'Original', ratio: null },
    { id: '1:1', label: 'Quadrada 1:1', ratio: 1 },
    { id: '3:4', label: 'Retrato 3:4', ratio: 3 / 4 },
    { id: '16:9', label: 'Paisagem 16:9', ratio: 16 / 9 },
    { id: 'mapa', label: 'Mapa 3:2', ratio: 3 / 2 }
  ];

  function presetRatio(id, srcW, srcH) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) {
        return PRESETS[i].ratio == null ? srcW / srcH : PRESETS[i].ratio;
      }
    }
    return srcW / srcH;
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Maior retângulo com a proporção pedida dentro da imagem, dividido
  // pelo zoom (zoom > 1 aproxima), centrado em (cx, cy) relativos
  // 0..1 e preso dentro da imagem. Sem distorção: só recorta.
  function cropRect(srcW, srcH, ratio, zoom, cx, cy) {
    zoom = clamp(Number(zoom) || 1, 1, 4);
    var w = srcW, h = srcW / ratio;
    if (h > srcH) { h = srcH; w = srcH * ratio; }
    w /= zoom; h /= zoom;
    var x = clamp((cx == null ? 0.5 : cx) * srcW - w / 2, 0, srcW - w);
    var y = clamp((cy == null ? 0.5 : cy) * srcH - h / 2, 0, srcH - h);
    return { x: x, y: y, w: w, h: h };
  }

  // Tamanho final: recorte reduzido pra caber no maior lado permitido,
  // sem ampliar imagem pequena. Arredonda mantendo a proporção.
  function outputSize(cropW, cropH, maxSide) {
    var scale = Math.min(1, (maxSide || 1600) / Math.max(cropW, cropH));
    return {
      w: Math.max(1, Math.round(cropW * scale)),
      h: Math.max(1, Math.round(cropH * scale))
    };
  }

  var api = { PRESETS: PRESETS, presetRatio: presetRatio, cropRect: cropRect, outputSize: outputSize };

  // Fora do navegador (teste em Node) só as contas puras interessam.
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    return;
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  async function loadImage(file) {
    var bmp = null;
    if (window.createImageBitmap) {
      try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
      catch (e) {
        try { bmp = await createImageBitmap(file); } catch (e2) { bmp = null; }
      }
    }
    if (bmp) return { source: bmp, w: bmp.width, h: bmp.height, url: null };
    var url = URL.createObjectURL(file);
    var img = await new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = function () { rej(new Error('Não consegui abrir essa imagem.')); };
      i.src = url;
    });
    return { source: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, url: url };
  }

  function blobToDataUrl(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }

  // Codifica o recorte; se passar do teto de bytes, baixa qualidade e
  // depois o tamanho, como a compressão antiga do mapa já fazia.
  async function encode(loaded, rect, opts) {
    var size = outputSize(rect.w, rect.h, opts.maxSide);
    var quality = opts.quality;
    var blob = null;
    for (var attempt = 0; attempt < 7; attempt++) {
      var cv = document.createElement('canvas');
      cv.width = size.w; cv.height = size.h;
      cv.getContext('2d').drawImage(loaded.source,
        rect.x, rect.y, rect.w, rect.h, 0, 0, size.w, size.h);
      blob = await new Promise(function (res) { cv.toBlob(res, 'image/webp', quality); });
      if (!blob || blob.type !== 'image/webp') {
        blob = await new Promise(function (res) { cv.toBlob(res, 'image/jpeg', quality); });
      }
      if (!blob) break;
      if (!opts.maxBytes || blob.size <= opts.maxBytes) break;
      if (quality > 0.5) quality -= 0.12;
      else size = outputSize(size.w, size.h, Math.round(Math.max(size.w, size.h) * 0.75));
    }
    if (!blob) throw new Error('Não consegui preparar essa imagem.');
    if (opts.maxBytes && blob.size > opts.maxBytes * 1.06) {
      throw new Error('Imagem continua grande demais (' + Math.round(blob.size / 1024) + ' KB). Tente uma menor.');
    }
    return { blob: blob, w: size.w, h: size.h };
  }

  var queue = Promise.resolve();

  // Abre o ajustador. Resolve com {dataUrl,w,h,name,bytes,type,
  // originalBytes,ratio} ou null se a pessoa cancelar.
  function pick(file, options) {
    var run = function () { return pickNow(file, options || {}); };
    var result = queue.then(run, run);
    queue = result.then(function () {}, function () {});
    return result;
  }

  async function pickNow(file, options) {
    var opts = {
      title: options.title || 'Proporção da imagem',
      defaultRatio: options.defaultRatio || 'original',
      maxSide: options.maxSide || 1600,
      quality: options.quality || 0.85,
      maxBytes: options.maxBytes || 0
    };
    var loaded = await loadImage(file);
    try {
      return await new Promise(function (resolve, reject) {
        var state = { ratioId: opts.defaultRatio, zoom: 1, cx: 0.5, cy: 0.5 };
        if (!PRESETS.some(function (p) { return p.id === state.ratioId; })) state.ratioId = 'original';

        var overlay = document.createElement('div');
        overlay.className = 'ratio-overlay';
        overlay.innerHTML =
          '<div class="ratio-card" role="dialog" aria-modal="true" aria-label="' + escHtml(opts.title) + '">' +
          '<h3 class="ratio-title">🖼 ' + escHtml(opts.title) + '</h3>' +
          '<p class="muted">Escolha a proporção e arraste a imagem pra enquadrar. ' +
          'O excesso é cortado — nada fica esticado ou distorcido.</p>' +
          '<div class="ratio-presets" role="group" aria-label="Proporção">' +
          PRESETS.map(function (p) {
            return '<button type="button" class="small ghost ratio-preset" data-ratio="' + p.id + '">' +
              escHtml(p.label) + '</button>';
          }).join('') + '</div>' +
          '<canvas class="ratio-preview" aria-label="Pré-visualização do recorte. Arraste pra enquadrar."></canvas>' +
          '<label class="ratio-zoom-label">Zoom ' +
          '<input type="range" class="ratio-zoom" min="1" max="3" step="0.01" value="1" aria-label="Zoom do recorte"></label>' +
          '<p class="muted ratio-out"></p>' +
          '<div class="row ratio-actions">' +
          '<button type="button" class="ratio-confirm">Usar esta imagem</button>' +
          '<button type="button" class="ghost ratio-cancel">Cancelar</button>' +
          '</div></div>';
        document.body.appendChild(overlay);

        var canvas = overlay.querySelector('.ratio-preview');
        var zoomInput = overlay.querySelector('.ratio-zoom');
        var outEl = overlay.querySelector('.ratio-out');
        var confirmBtn = overlay.querySelector('.ratio-confirm');
        var done = false;

        function currentRect() {
          return cropRect(loaded.w, loaded.h,
            presetRatio(state.ratioId, loaded.w, loaded.h),
            state.zoom, state.cx, state.cy);
        }

        function draw() {
          var rect = currentRect();
          var ratio = rect.w / rect.h;
          var maxW = Math.min(560, window.innerWidth - 64);
          var maxH = Math.max(180, Math.min(420, window.innerHeight * 0.42));
          var pw = maxW, ph = pw / ratio;
          if (ph > maxH) { ph = maxH; pw = ph * ratio; }
          var dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.round(pw * dpr);
          canvas.height = Math.round(ph * dpr);
          canvas.style.width = Math.round(pw) + 'px';
          canvas.style.height = Math.round(ph) + 'px';
          canvas.getContext('2d').drawImage(loaded.source,
            rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
          var out = outputSize(rect.w, rect.h, opts.maxSide);
          outEl.textContent = 'Vai subir com ' + out.w + '×' + out.h + ' px · ' +
            (state.ratioId === 'original' ? 'proporção original' :
              PRESETS.filter(function (p) { return p.id === state.ratioId; })[0].label);
          overlay.querySelectorAll('.ratio-preset').forEach(function (b) {
            var on = b.getAttribute('data-ratio') === state.ratioId;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
        }

        function finish(value) {
          if (done) return;
          done = true;
          document.removeEventListener('keydown', onKey, true);
          window.removeEventListener('resize', draw);
          overlay.remove();
          resolve(value);
        }
        function onKey(e) {
          if (e.key === 'Escape') { e.preventDefault(); finish(null); }
        }
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', draw);

        overlay.querySelectorAll('.ratio-preset').forEach(function (b) {
          b.addEventListener('click', function () {
            state.ratioId = b.getAttribute('data-ratio');
            draw();
          });
        });
        zoomInput.addEventListener('input', function () {
          state.zoom = Number(zoomInput.value) || 1;
          draw();
        });

        // Arrastar enquadra: mover o dedo/mouse pra um lado traz a
        // imagem junto (o centro do recorte anda pro outro lado).
        var drag = null;
        canvas.addEventListener('pointerdown', function (e) {
          drag = { x: e.clientX, y: e.clientY, cx: state.cx, cy: state.cy };
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
        });
        canvas.addEventListener('pointermove', function (e) {
          if (!drag) return;
          var rect = currentRect();
          var box = canvas.getBoundingClientRect();
          if (!box.width || !box.height) return;
          state.cx = clamp(drag.cx - (e.clientX - drag.x) / box.width * (rect.w / loaded.w), 0, 1);
          state.cy = clamp(drag.cy - (e.clientY - drag.y) / box.height * (rect.h / loaded.h), 0, 1);
          draw();
        });
        ['pointerup', 'pointercancel'].forEach(function (ev) {
          canvas.addEventListener(ev, function () { drag = null; });
        });
        canvas.addEventListener('wheel', function (e) {
          e.preventDefault();
          state.zoom = clamp(state.zoom * (e.deltaY < 0 ? 1.08 : 0.93), 1, 3);
          zoomInput.value = String(state.zoom);
          draw();
        }, { passive: false });

        overlay.addEventListener('pointerdown', function (e) {
          if (e.target === overlay) finish(null);
        });
        overlay.querySelector('.ratio-cancel').addEventListener('click', function () { finish(null); });
        confirmBtn.addEventListener('click', async function () {
          if (done) return;
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Preparando…';
          try {
            var enc = await encode(loaded, currentRect(), opts);
            var dataUrl = await blobToDataUrl(enc.blob);
            finish({
              dataUrl: dataUrl, w: enc.w, h: enc.h, name: file.name,
              bytes: enc.blob.size, type: enc.blob.type,
              originalBytes: file.size, ratio: state.ratioId
            });
          } catch (err) {
            done = true;
            document.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', draw);
            overlay.remove();
            reject(err);
          }
        });

        draw();
        confirmBtn.focus();
      });
    } finally {
      if (loaded.url) URL.revokeObjectURL(loaded.url);
      if (loaded.source && loaded.source.close) {
        try { loaded.source.close(); } catch (e) {}
      }
    }
  }

  api.pick = pick;
  window.ImageRatio = api;
})();
