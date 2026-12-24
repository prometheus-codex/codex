// CODEX — Mapa da campanha estilo Owlbear Rodeo, feito para celular.
// Canvas único, devicePixelRatio limitado a 2, redesenho só quando algo
// muda (requestAnimationFrame sob demanda), imagem comprimida no cliente
// e sincronização por polling leve enviando só operações (ops).
(function () {
  'use strict';

  // ---------- helpers puros (testáveis fora do navegador) ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // Plano de compressão: maior lado no máximo 2048px, proporção mantida.
  function planCompression(w, h, maxSide) {
    maxSide = maxSide || 2048;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scaled: scale < 1 };
  }
  // Simplifica traço: descarta pontos colados e quase colineares.
  function simplifyPoints(points, minDist) {
    minDist = minDist || 4;
    if (points.length < 3) return points.slice();
    const out = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const last = out[out.length - 1], p = points[i], next = points[i + 1];
      const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
      if (d < minDist) continue;
      const cross = Math.abs((p[0] - last[0]) * (next[1] - last[1]) - (p[1] - last[1]) * (next[0] - last[0]));
      const len = Math.hypot(next[0] - last[0], next[1] - last[1]) || 1;
      if (cross / len < 1.2 && d < minDist * 4) continue;
      out.push(p);
    }
    out.push(points[points.length - 1]);
    return out;
  }
  // Revelar névoa: subtrai um retângulo da lista, fatiando os que cruzam.
  function subtractRect(rects, cut) {
    const out = [];
    for (const r of rects) {
      const ix = Math.max(r.x, cut.x), iy = Math.max(r.y, cut.y);
      const ix2 = Math.min(r.x + r.w, cut.x + cut.w), iy2 = Math.min(r.y + r.h, cut.y + cut.h);
      if (ix >= ix2 || iy >= iy2) { out.push(r); continue; }
      const parts = [
        { x: r.x, y: r.y, w: ix - r.x, h: r.h },
        { x: ix2, y: r.y, w: r.x + r.w - ix2, h: r.h },
        { x: ix, y: r.y, w: ix2 - ix, h: iy - r.y },
        { x: ix, y: iy2, w: ix2 - ix, h: r.y + r.h - iy2 }
      ];
      for (const p of parts) if (p.w >= 4 && p.h >= 4) out.push(Object.assign({ id: uid('f') }, p));
    }
    return out;
  }
  function measureInfo(a, b, cell) {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const squares = dist / cell;
    return { squares, meters: squares * 1.5, label: squares.toFixed(1).replace('.', ',') + ' quadrados · ' + (squares * 1.5).toFixed(1).replace('.', ',') + ' m' };
  }
  // Régua com caminho: soma os trechos (waypoints). Trecho em terreno
  // difícil custa o dobro de movimento. 1 quadrado = 1,5 m.
  function measurePathInfo(points, cell) {
    const pts = (points || []).filter(Boolean);
    let squares = 0, costSquares = 0;
    const segments = [];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / cell;
      const difficult = !!pts[i].difficult;
      segments.push({ squares: d, meters: d * 1.5, difficult,
        costMeters: d * 1.5 * (difficult ? 2 : 1) });
      squares += d; costSquares += d * (difficult ? 2 : 1);
    }
    const fmt = n => (Math.round(n * 10) / 10).toString().replace('.', ',');
    return { squares, meters: squares * 1.5, costSquares, costMeters: costSquares * 1.5,
      segments, label: fmt(squares) + ' quadrados · ' + fmt(squares * 1.5) + ' m' +
        (costSquares !== squares ? ' · custo ' + fmt(costSquares * 1.5) + ' m (terreno difícil)' : '') };
  }
  function strokeBBox(points) {
    let x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of points) { if (p[0] < x) x = p[0]; if (p[1] < y) y = p[1]; if (p[0] > x2) x2 = p[0]; if (p[1] > y2) y2 = p[1]; }
    return { x, y, x2, y2 };
  }

  // ---------- modelos de área + condições (helpers puros) ----------
  // Medidas em quadrados (1 quadrado = 1,5 m). Cone/linha: origem na
  // ponta/início, size = comprimento na direção de angle (graus); o cone
  // abre como no D&D (largura na ponta = comprimento). Esfera/cilindro:
  // origem no centro, size = raio (cilindro tem height = altura). Cubo:
  // origem no centro, size = lado, girável por angle.
  const TEMPLATE_DEFS = {
    cone: { label: 'Cone', icon: '🔺', sizeName: 'comprimento', defSize: 6 },
    sphere: { label: 'Esfera', icon: '⭕', sizeName: 'raio', defSize: 4 },
    cube: { label: 'Cubo', icon: '⬛', sizeName: 'lado', defSize: 3 },
    line: { label: 'Linha', icon: '➖', sizeName: 'comprimento', defSize: 12 },
    cylinder: { label: 'Cilindro', icon: '🛢', sizeName: 'raio', defSize: 2 }
  };
  const CONDITION_ICONS = {
    'Agarrado': '🪢', 'Amedrontado': '😱', 'Atordoado': '💫', 'Caído': '🛌',
    'Cego': '🙈', 'Contido': '⛓️', 'Enfeitiçado': '💘', 'Envenenado': '🤢',
    'Exausto': '😩', 'Incapacitado': '🚫', 'Inconsciente': '😴',
    'Invisível': '👻', 'Paralisado': '🧊', 'Petrificado': '🗿', 'Surdo': '🙉'
  };
  const fmtNum = n => (Math.round(n * 10) / 10).toString().replace('.', ',');
  function templateLabel(t) {
    const def = TEMPLATE_DEFS[t.kind] || TEMPLATE_DEFS.sphere;
    const m = q => fmtNum(q * 1.5) + ' m';
    let core;
    if (t.kind === 'line') core = def.label + ' ' + m(t.size) + '×' + m(t.width || 1) +
      ' (' + fmtNum(t.size) + '×' + fmtNum(t.width || 1) + ' quad.)';
    else if (t.kind === 'cylinder') core = def.label + ' raio ' + m(t.size) +
      ' · alt. ' + m(t.height || 8) + ' (' + fmtNum(t.size) + ' · ' + fmtNum(t.height || 8) + ' quad.)';
    else if (t.kind === 'sphere') core = def.label + ' raio ' + m(t.size) + ' (' + fmtNum(t.size) + ' quad.)';
    else core = def.label + ' ' + m(t.size) + ' (' + fmtNum(t.size) + ' quad.)';
    return (t.label ? t.label + ' · ' : '') + core;
  }
  // Ponto do mundo dentro do modelo? pad em px de mundo (folga do toque).
  function pointInTemplate(t, w, cell, pad) {
    pad = pad || 0;
    const dx = w.x - t.x, dy = w.y - t.y;
    const a = -(t.angle || 0) * Math.PI / 180;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    const L = t.size * cell;
    if (t.kind === 'sphere' || t.kind === 'cylinder') return Math.hypot(dx, dy) <= L + pad;
    if (t.kind === 'cube') return Math.abs(lx) <= L / 2 + pad && Math.abs(ly) <= L / 2 + pad;
    if (t.kind === 'line') return lx >= -pad && lx <= L + pad && Math.abs(ly) <= (t.width || 1) * cell / 2 + pad;
    // cone: largura cresce com a distância (na ponta, largura = comprimento)
    return lx >= -pad && lx <= L + pad && Math.abs(ly) <= Math.max(lx, 0) / 2 + pad;
  }
  // Alça de girar (cone/linha/cubo): um pouco além da ponta/borda, na
  // direção de angle. Esfera/cilindro não giram (são redondos de cima).
  function templateHandlePos(t, cell) {
    if (t.kind === 'sphere' || t.kind === 'cylinder') return null;
    const dist = (t.kind === 'cube' ? t.size / 2 : t.size) * cell + cell * 0.65;
    const a = (t.angle || 0) * Math.PI / 180;
    return { x: t.x + Math.cos(a) * dist, y: t.y + Math.sin(a) * dist };
  }
  function conditionIcons(conditions) {
    return (conditions || []).filter(c => CONDITION_ICONS[c]).map(c => CONDITION_ICONS[c]);
  }
  // Parede bloqueia visão? (porta fechada sim, aberta/janela não)
  function wallBlocksVision(w) {
    return !!w && (w.kind === 'wall' || (w.kind === 'door' && !w.open));
  }
  // Polígono de visão simplificado (mesma regra do servidor): raios em
  // leque + cantos das paredes, parando na parede ou no raio de visão.
  function visibilityPolygon(x, y, radius, walls) {
    const blockers = (walls || []).filter(wallBlocksVision);
    const angles = [];
    for (let i = 0; i < 72; i++) angles.push(i / 72 * Math.PI * 2);
    for (const w of blockers) {
      for (const pt of [[w.x1, w.y1], [w.x2, w.y2]]) {
        if (Math.hypot(pt[0] - x, pt[1] - y) > radius * 1.5) continue;
        const a = Math.atan2(pt[1] - y, pt[0] - x);
        angles.push(a - 0.0015, a, a + 0.0015);
      }
    }
    angles.sort((a, b) => a - b);
    return angles.map(a => {
      const dx = Math.cos(a), dy = Math.sin(a);
      let best = radius;
      for (const w of blockers) {
        const ex = w.x2 - w.x1, ey = w.y2 - w.y1;
        const den = dx * ey - dy * ex;
        if (!den) continue;
        const t = ((w.x1 - x) * ey - (w.y1 - y) * ex) / den;
        const u = ((w.x1 - x) * dy - (w.y1 - y) * dx) / den;
        if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
      }
      return [x + dx * best, y + dy * best];
    });
  }
  // Assistente de grade (cliente): imagem + colunas/linhas -> célula.
  function alignGrid(imageW, imageH, cols, rows) {
    const c = Math.max(1, Math.round(+cols || 1));
    const r = Math.max(1, Math.round(+rows || 1));
    const cell = Math.round(((imageW / c + imageH / r) / 2) * 10) / 10;
    return { cell: clamp(cell || 70, 24, 200), offsetX: 0, offsetY: 0, cols: c, rows: r };
  }
  function gridFromPoints(p1, p2, squaresX, squaresY) {
    const sx = Math.max(1, +squaresX || 1), sy = Math.max(1, +squaresY || sx);
    const cellX = Math.abs(p2.x - p1.x) / sx, cellY = Math.abs(p2.y - p1.y) / sy;
    const cell = clamp(Math.round(((cellX || cellY) + (cellY || cellX)) / 2 * 10) / 10 || 70, 24, 200);
    const mod = v => ((v % cell) + cell) % cell;
    return { cell, offsetX: Math.round(mod(p1.x) * 10) / 10,
      offsetY: Math.round(mod(p1.y) * 10) / 10 };
  }

  // ---------- iluminação dinâmica + dano (helpers puros) ----------
  // Tipos de dano em português minúsculo (contrato com o servidor).
  const DAMAGE_TYPES = ['cortante', 'perfurante', 'contundente', 'fogo', 'frio',
    'elétrico', 'ácido', 'veneno', 'necrótico', 'radiante', 'psíquico',
    'trovejante', 'força'];
  // "fogo, Frio" ou ['fogo'] -> ['fogo', 'frio'] (sem repetir/vazio).
  function parseDamageTypes(v) {
    const parts = Array.isArray(v) ? v : String(v == null ? '' : v).split(',');
    const out = [];
    for (const p of parts) {
      const s = String(p || '').trim().toLowerCase().slice(0, 30);
      if (s && !out.includes(s)) out.push(s);
      if (out.length >= 20) break;
    }
    return out;
  }
  // Círculos que furam a escuridão (px de mundo): visão dos tokens do
  // jogador (mestre: visão de todos os tokens de personagem, pra ver o
  // que o grupo enxerga) + luz de qualquer token visível. Raio do token
  // é em quadrados; 0 = sem visão/luz própria.
  function lightCircles(tokens, cell, opts) {
    opts = opts || {};
    const myChars = new Set((opts.myCharIds || []).map(String));
    const out = [];
    for (const t of tokens || []) {
      const mine = (t.ownerId != null && opts.myUserId != null &&
          String(t.ownerId) === String(opts.myUserId)) ||
        (t.charId != null && myChars.has(String(t.charId)));
      const seesVision = opts.isOwner ? (t.charId != null || mine) : mine;
      if (seesVision && +t.vision > 0) {
        out.push({ x: t.x, y: t.y, r: +t.vision * cell, kind: 'vision', tokenId: t.id });
      }
      if (!t.hidden && +t.light > 0) {
        out.push({ x: t.x, y: t.y, r: +t.light * cell, kind: 'light', tokenId: t.id });
      }
    }
    return out;
  }

  // Paleta do canvas por tema (Configurações): só fundo/tabuleiro/
  // grade/rótulos mudam — cor de token, desenho e área é do jogador.
  const MAP_THEMES = {
    comic: { outside: '#2b2b3a', board: '#fff6d8', border: '#141414',
      gridImg: 'rgba(20,20,20,.35)', grid: 'rgba(20,20,20,.22)',
      labelBg: 'rgba(255,246,216,.94)', labelInk: '#141414', accent: '#ffd60a',
      dark: '18,16,42' },
    paper: { outside: '#dfe7ee', board: '#ffffff', border: '#263238',
      gridImg: 'rgba(38,50,56,.32)', grid: 'rgba(36,90,143,.2)',
      labelBg: 'rgba(255,255,255,.95)', labelInk: '#263238', accent: '#245a8f',
      dark: '28,40,62' },
    parchment: { outside: '#4a3018', board: '#ecd3a0', border: '#3b2414',
      gridImg: 'rgba(59,36,20,.34)', grid: 'rgba(96,58,24,.3)',
      labelBg: 'rgba(243,226,187,.95)', labelInk: '#3b2414', accent: '#c99a3c',
      dark: '34,20,8' },
    neon: { outside: '#02040d', board: '#07122e', border: '#00f5ff',
      gridImg: 'rgba(0,245,255,.34)', grid: 'rgba(0,245,255,.24)',
      labelBg: 'rgba(7,18,46,.94)', labelInk: '#e9fbff', accent: '#00f5ff',
      dark: '2,4,18' }
  };
  function mapTheme(opts) {
    const name = (opts && opts.theme) ||
      (typeof document !== 'undefined' && document.documentElement.dataset.theme) || 'comic';
    return MAP_THEMES[name] || MAP_THEMES.comic;
  }

  // ---------- render (um canvas, culling por viewport) ----------
  // view: {x,y} = mundo no canto superior esquerdo; scale = px de tela / px de mundo.
  function renderScene(ctx, scene, view, opts) {
    opts = opts || {};
    const W = view.w, H = view.h, s = view.scale;
    const cell = scene.grid.cell;
    const sx = wx => (wx - view.x) * s;
    const sy = wy => (wy - view.y) * s;
    const viewX2 = view.x + W / s, viewY2 = view.y + H / s;
    const inView = (x, y, pad) => x > view.x - pad && x < viewX2 + pad && y > view.y - pad && y < viewY2 + pad;

    const theme = mapTheme(opts);
    ctx.fillStyle = theme.outside;
    ctx.fillRect(0, 0, W, H);

    // Mapa (imagem em cache) ou tabuleiro quadriculado padrão 30×20
    const img = scene.image;
    const boardW = img ? img.w : cell * 30;
    const boardH = img ? img.h : cell * 20;
    if (img && img.el) {
      ctx.drawImage(img.el, sx(0), sy(0), img.w * s, img.h * s);
    } else {
      ctx.fillStyle = theme.board;
      ctx.fillRect(sx(0), sy(0), boardW * s, boardH * s);
    }
    ctx.strokeStyle = theme.border; ctx.lineWidth = 3;
    ctx.strokeRect(sx(0), sy(0), boardW * s, boardH * s);

    // Grade (só o visível), com offset do alinhamento e forma hexágono
    if (scene.grid.on && cell * s >= 8) {
      ctx.strokeStyle = img ? theme.gridImg : theme.grid;
      ctx.lineWidth = 1;
      const ox = ((scene.grid.offsetX || 0) % cell + cell) % cell;
      const oy = ((scene.grid.offsetY || 0) % cell + cell) % cell;
      ctx.beginPath();
      if (scene.grid.shape === 'hex') {
        // Hexágonos de topo chato, raio = meia célula, só os visíveis.
        const R = cell / 2, wStep = R * 1.5, hStep = Math.sqrt(3) * R;
        const col0 = Math.max(0, Math.floor((view.x - ox) / wStep) - 1);
        const col1 = Math.min(Math.ceil(boardW / wStep) + 1, Math.ceil((viewX2 - ox) / wStep) + 1);
        const row0 = Math.max(0, Math.floor((view.y - oy) / hStep) - 1);
        const row1 = Math.min(Math.ceil(boardH / hStep) + 1, Math.ceil((viewY2 - oy) / hStep) + 1);
        for (let col = col0; col <= col1; col++) {
          for (let row = row0; row <= row1; row++) {
            const cx = ox + col * wStep, cy = oy + row * hStep + (col % 2 ? hStep / 2 : 0);
            for (let k = 0; k < 6; k++) {
              const a = Math.PI / 3 * k;
              const px = sx(cx + R * Math.cos(a)), py = sy(cy + R * Math.sin(a));
              if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
            }
            ctx.closePath();
          }
        }
      } else {
        const gx0 = ox + Math.floor((Math.max(0, view.x) - ox) / cell) * cell;
        const gy0 = oy + Math.floor((Math.max(0, view.y) - oy) / cell) * cell;
        for (let x = gx0; x <= Math.min(boardW, viewX2); x += cell) { ctx.moveTo(sx(x), sy(Math.max(0, view.y))); ctx.lineTo(sx(x), sy(Math.min(boardH, viewY2))); }
        for (let y = gy0; y <= Math.min(boardH, viewY2); y += cell) { ctx.moveTo(sx(Math.max(0, view.x)), sy(y)); ctx.lineTo(sx(Math.min(boardW, viewX2)), sy(y)); }
      }
      ctx.stroke();
    }

    // Traços
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const st of scene.strokes) {
      const bb = st.bbox || (st.bbox = strokeBBox(st.points));
      if (bb.x2 < view.x || bb.x > viewX2 || bb.y2 < view.y || bb.y > viewY2) continue;
      ctx.strokeStyle = st.color; ctx.lineWidth = Math.max(1, st.width * s);
      ctx.beginPath();
      st.points.forEach((p, i) => i ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1])));
      ctx.stroke();
    }
    if (opts.draftStroke && opts.draftStroke.points.length > 1) {
      const st = opts.draftStroke;
      ctx.strokeStyle = st.color; ctx.lineWidth = Math.max(1, st.width * s);
      ctx.beginPath();
      st.points.forEach((p, i) => i ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1])));
      ctx.stroke();
    }

    // Modelos de área (cone/esfera/cubo/linha/cilindro), sob os tokens
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of scene.templates || []) {
      const L = t.size * cell;
      if (!inView(t.x, t.y, L + cell * 2)) continue;
      const cx = sx(t.x), cy = sy(t.y);
      const a = (t.angle || 0) * Math.PI / 180;
      const dirx = Math.cos(a), diry = Math.sin(a);
      const selected = opts.selectedTemplateId === t.id;
      ctx.beginPath();
      if (t.kind === 'sphere' || t.kind === 'cylinder') {
        ctx.arc(cx, cy, L * s, 0, Math.PI * 2);
      } else if (t.kind === 'cube') {
        const h = L / 2 * s, px = -diry, py = dirx;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => {
          const X = cx + (dirx * u + px * v) * h, Y = cy + (diry * u + py * v) * h;
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        });
        ctx.closePath();
      } else if (t.kind === 'line') {
        const len = L * s, hw = (t.width || 1) * cell / 2 * s, px = -diry, py = dirx;
        [[0, -1], [1, -1], [1, 1], [0, 1]].forEach(([u, v], i) => {
          const X = cx + dirx * len * u + px * hw * v, Y = cy + diry * len * u + py * hw * v;
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        });
        ctx.closePath();
      } else { // cone: meia-abertura atan(1/2) — largura na ponta = comprimento
        const half = Math.atan(0.5), R = Math.hypot(L, L / 2) * s;
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, a - half, a + half);
        ctx.closePath();
      }
      ctx.globalAlpha = 0.3; ctx.fillStyle = t.color || '#d62828'; ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = t.color || '#d62828'; ctx.lineWidth = selected ? 4 : 3;
      ctx.stroke();
      if (selected) { ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (t.kind === 'cylinder') { // círculo interno sugere o topo/altura
        ctx.beginPath(); ctx.arc(cx, cy, L * s * 0.72, 0, Math.PI * 2);
        ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = t.color || '#d62828';
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
      // rótulo de medida (m + quadrados) no miolo do modelo
      const along = t.kind === 'cone' ? L * 0.58 : t.kind === 'line' ? L * 0.5 : 0;
      const lx = cx + dirx * along * s, ly = cy + diry * along * s;
      const label = templateLabel(t);
      const fs = clamp(14 * s, 11, 18);
      ctx.font = '700 ' + fs + 'px "Comic Neue", sans-serif';
      const lw = ctx.measureText(label).width + 14;
      ctx.fillStyle = theme.labelBg;
      ctx.fillRect(lx - lw / 2, ly - fs * 0.8, lw, fs * 1.6);
      ctx.strokeStyle = theme.border; ctx.lineWidth = 2;
      ctx.strokeRect(lx - lw / 2, ly - fs * 0.8, lw, fs * 1.6);
      ctx.fillStyle = theme.labelInk;
      ctx.fillText(label, lx, ly);
      // alça de girar do selecionado
      if (selected) {
        const hp = templateHandlePos(t, cell);
        if (hp) {
          ctx.strokeStyle = '#141414'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx(hp.x), sy(hp.y)); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = theme.accent;
          ctx.beginPath(); ctx.arc(sx(hp.x), sy(hp.y), 13, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#141414'; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = '#141414'; ctx.font = '700 15px sans-serif';
          ctx.fillText('↻', sx(hp.x), sy(hp.y) + 1);
        }
      }
    }

    // Textos/notas
    for (const t of scene.texts) {
      if (!inView(t.x, t.y, 200)) continue;
      const fs = clamp(18 * s, 11, 30);
      ctx.font = '700 ' + fs + 'px "Comic Neue", sans-serif';
      const w = ctx.measureText(t.label).width + 14;
      ctx.fillStyle = theme.labelBg;
      ctx.fillRect(sx(t.x) - w / 2, sy(t.y) - fs * 0.75, w, fs * 1.5);
      ctx.strokeStyle = theme.border; ctx.lineWidth = 2;
      ctx.strokeRect(sx(t.x) - w / 2, sy(t.y) - fs * 0.75, w, fs * 1.5);
      ctx.fillStyle = t.color || theme.labelInk;
      ctx.fillText(t.label, sx(t.x), sy(t.y));
    }

    // Tokens
    for (const t of scene.tokens) {
      const r = cell * t.size / 2;
      if (!inView(t.x, t.y, r + cell)) continue;
      const cx = sx(t.x), cy = sy(t.y), rr = Math.max(8, r * 0.92 * s);
      if (opts.selectedId === t.id) {
        ctx.strokeStyle = theme.accent; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, rr + 5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = t.hidden ? 0.55 : 1;
      ctx.fillStyle = t.color;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
      const tokenImg = t.imageId && opts.tokenImages ? opts.tokenImages[t.imageId] : null;
      if (tokenImg && tokenImg.complete && tokenImg.naturalWidth) {
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(tokenImg, cx - rr, cy - rr, rr * 2, rr * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#fff';
        ctx.font = '700 ' + clamp(rr * 0.95, 12, 44) + 'px "Comic Neue", sans-serif';
        ctx.fillText(t.icon || (t.name || '?').trim().charAt(0).toUpperCase(), cx, cy + 1);
      }
      ctx.strokeStyle = '#141414'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      // nome
      const nfs = clamp(14 * s, 10, 20);
      ctx.font = '700 ' + nfs + 'px "Comic Neue", sans-serif';
      const nw = ctx.measureText(t.name).width + 10;
      ctx.fillStyle = 'rgba(20,20,20,.78)';
      ctx.fillRect(cx - nw / 2, cy + rr + 3, nw, nfs + 6);
      ctx.fillStyle = '#fff';
      ctx.fillText(t.name, cx, cy + rr + 3 + (nfs + 6) / 2);
      // condições: fileira(s) de ícones sob o nome, sem cobrir o token
      const condIcons = conditionIcons(t.conditions);
      if (condIcons.length) {
        const isz = clamp(17 * s, 13, 22), perRow = 6;
        ctx.font = Math.round(isz * 0.92) + 'px sans-serif';
        condIcons.forEach((icon, i) => {
          const row = Math.floor(i / perRow);
          const inRow = Math.min(perRow, condIcons.length - row * perRow);
          const ix = cx + (i % perRow - (inRow - 1) / 2) * (isz + 3);
          const iy = cy + rr + 3 + (nfs + 6) + 4 + isz / 2 + row * (isz + 3);
          ctx.fillStyle = 'rgba(20,20,20,.78)';
          ctx.beginPath(); ctx.arc(ix, iy, isz * 0.62, 0, Math.PI * 2); ctx.fill();
          ctx.fillText(icon, ix, iy + 1);
        });
      }
      // barrinha de PV
      if (t.hpMax > 0 && t.hp != null) {
        const bw = rr * 2, frac = clamp(t.hp / t.hpMax, 0, 1);
        ctx.fillStyle = '#141414'; ctx.fillRect(cx - bw / 2 - 1, cy - rr - 11, bw + 2, 8);
        ctx.fillStyle = frac > 0.5 ? '#2a9d3f' : frac > 0.25 ? '#ff8500' : '#d62828';
        ctx.fillRect(cx - bw / 2, cy - rr - 10, bw * frac, 6);
      }
      if (t.locked || t.hidden) {
        ctx.fillStyle = '#141414';
        ctx.beginPath(); ctx.arc(cx + rr * 0.78, cy - rr * 0.78, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme.accent; ctx.font = '700 11px sans-serif';
        ctx.fillText(t.locked ? '🔒' : '👁', cx + rr * 0.78, cy - rr * 0.78);
      }
      const roundsLeft = Object.values(t.conditionRounds || {})
        .filter(n => n > 0);
      if (roundsLeft.length) {
        ctx.fillStyle = '#141414';
        ctx.beginPath(); ctx.arc(cx - rr * 0.78, cy - rr * 0.78, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme.accent; ctx.font = '700 10px sans-serif';
        ctx.fillText('⏳' + Math.min.apply(null, roundsLeft), cx - rr * 0.78, cy - rr * 0.78);
      }
    }

    // Névoa por cima dos tokens (jogador: opaca; mestre: translúcida)
    for (const r of scene.fog) {
      if (r.x + r.w < view.x || r.x > viewX2 || r.y + r.h < view.y || r.y > viewY2) continue;
      ctx.fillStyle = opts.isOwner ? 'rgba(30,27,75,.45)' : 'rgba(24,22,48,.96)';
      ctx.fillRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
      if (opts.isOwner) {
        ctx.strokeStyle = 'rgba(255,214,10,.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        ctx.strokeRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
        ctx.setLineDash([]);
      }
    }
    if (opts.fogPreview) {
      const r = opts.fogPreview;
      ctx.fillStyle = opts.fogMode === 'reveal' ? 'rgba(42,157,63,.35)' : 'rgba(30,27,75,.55)';
      ctx.fillRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
      ctx.strokeRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
    }

    // Telhado/copa: cobre o que está embaixo (mestre vê translúcido;
    // jogador com token dentro nem recebe o retângulo do servidor).
    for (const r of scene.roofs || []) {
      if (r.x + r.w < view.x || r.x > viewX2 || r.y + r.h < view.y || r.y > viewY2) continue;
      ctx.globalAlpha = opts.isOwner ? 0.45 : 0.97;
      ctx.fillStyle = r.color || '#5b3a1e';
      ctx.fillRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = theme.border; ctx.lineWidth = 2;
      if (opts.isOwner) ctx.setLineDash([7, 5]);
      ctx.strokeRect(sx(r.x), sy(r.y), r.w * s, r.h * s);
      ctx.setLineDash([]);
      if (r.label) {
        ctx.fillStyle = '#fff'; ctx.font = '700 ' + clamp(15 * s, 11, 20) + 'px "Comic Neue", sans-serif';
        ctx.fillText('🏠 ' + r.label, sx(r.x + r.w / 2), sy(r.y + r.h / 2));
      }
    }
    if (opts.wallDraft) {
      const d = opts.wallDraft;
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 5; ctx.setLineDash([8, 5]);
      ctx.beginPath(); ctx.moveTo(sx(d.x1), sy(d.y1)); ctx.lineTo(sx(d.x2), sy(d.y2)); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Paredes/portas/janelas
    for (const w of scene.walls || []) {
      if (!inView((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2,
        Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 2 + cell)) continue;
      const isDoor = w.kind === 'door', isWindow = w.kind === 'window';
      ctx.lineCap = 'round';
      ctx.strokeStyle = w.secret ? '#7b2cbf' : isWindow ? '#4cc9f0'
        : isDoor ? (w.open ? '#2a9d3f' : '#b5651d') : '#141414';
      ctx.lineWidth = clamp(cell * 0.14 * s, 3, 10);
      ctx.setLineDash(w.secret ? [7, 5] : isWindow ? [3, 6] : []);
      ctx.beginPath(); ctx.moveTo(sx(w.x1), sy(w.y1));
      if (isDoor && w.open) {
        // Porta aberta: folha girada a partir da dobradiça (x1,y1).
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const a = Math.atan2(w.y2 - w.y1, w.x2 - w.x1) + Math.PI / 2.4;
        ctx.lineTo(sx(w.x1 + Math.cos(a) * len), sy(w.y1 + Math.sin(a) * len));
      } else ctx.lineTo(sx(w.x2), sy(w.y2));
      ctx.stroke(); ctx.setLineDash([]);
      if (isDoor) {
        const mx = sx((w.x1 + w.x2) / 2), my = sy((w.y1 + w.y2) / 2);
        ctx.fillStyle = theme.labelBg;
        ctx.beginPath(); ctx.arc(mx, my, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = theme.border; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = theme.labelInk; ctx.font = '700 12px sans-serif';
        ctx.fillText(w.open ? '🚪' : '🔒', mx, my + 1);
      }
    }
    // Pins (oculto só chega pro mestre; marca 🔒 pra ele lembrar)
    for (const p of scene.pins || []) {
      if (!inView(p.x, p.y, cell)) continue;
      const cx = sx(p.x), cy = sy(p.y);
      const selected = opts.selectedPinId === p.id;
      ctx.fillStyle = p.color || '#d62828';
      ctx.beginPath(); ctx.arc(cx, cy - 14, selected ? 16 : 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 6); ctx.lineTo(cx + 8, cy - 6); ctx.lineTo(cx, cy + 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = selected ? theme.accent : '#141414'; ctx.lineWidth = selected ? 3.5 : 2;
      ctx.beginPath(); ctx.arc(cx, cy - 14, selected ? 16 : 13, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.fillText(p.icon || '📌', cx, cy - 13);
      if (p.hidden) {
        ctx.fillStyle = '#141414'; ctx.font = '700 11px sans-serif';
        ctx.fillText('🔒', cx + 14, cy - 24);
      }
      if (s >= 0.45 && p.title) {
        ctx.font = '700 12px "Comic Neue", sans-serif';
        const tw = ctx.measureText(p.title).width + 10;
        ctx.fillStyle = theme.labelBg;
        ctx.fillRect(cx - tw / 2, cy + 10, tw, 18);
        ctx.strokeStyle = theme.border; ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - tw / 2, cy + 10, tw, 18);
        ctx.fillStyle = theme.labelInk; ctx.fillText(p.title, cx, cy + 19);
      }
    }

    // Iluminação dinâmica: escurece tudo fora da união visão+ luz.
    // Um path só com evenodd (retângulo furado pelos círculos), em 3
    // passadas pra penumbra suave — barato no celular, sem offscreen.
    // Mestre vê tudo com véu leve; jogador, escuro de verdade.
    if (opts.dynamicLight) {
      const circles = lightCircles(scene.tokens, cell, opts)
        .filter(c => inView(c.x, c.y, c.r + cell));
      // Brilho quente dentro do raio de luz (tocha/lanterna/magia).
      for (const c of circles) {
        if (c.kind !== 'light') continue;
        const cx = sx(c.x), cy = sy(c.y), r = c.r * s;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(255,190,80,.20)');
        g.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      const steps = opts.isOwner
        ? [[0.6, 0.10], [0.3, 0.20], [0, 0.34]]
        : [[0.6, 0.32], [0.3, 0.58], [0, 0.94]];
      // Com paredes, a visão vira polígono (raios até as paredes);
      // luz continua círculo. Sem paredes, círculo como antes.
      const hasWalls = (scene.walls || []).some(wallBlocksVision);
      const polys = hasWalls ? circles.filter(c => c.kind === 'vision')
        .map(c => visibilityPolygon(c.x, c.y, c.r, scene.walls)) : [];
      const lightCirclesOnly = hasWalls
        ? circles.filter(c => c.kind === 'light') : circles;
      for (const [pad, alpha] of steps) {
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        for (const c of lightCirclesOnly) {
          const r = (c.r + pad * cell) * s;
          ctx.moveTo(sx(c.x) + r, sy(c.y));
          ctx.arc(sx(c.x), sy(c.y), r, 0, Math.PI * 2);
        }
        for (const poly of polys) {
          poly.forEach((pt, i) => i ? ctx.lineTo(sx(pt[0]), sy(pt[1]))
            : ctx.moveTo(sx(pt[0]), sy(pt[1])));
          ctx.closePath();
        }
        ctx.fillStyle = 'rgba(' + (theme.dark || '10,10,30') + ',' + alpha + ')';
        ctx.fill('evenodd');
      }
      // Área já explorada (lembrada): véu claro sobre a escuridão.
      if (!opts.isOwner && (scene.explored || []).length) {
        ctx.fillStyle = 'rgba(255,240,200,.16)';
        for (const key of scene.explored) {
          const parts = key.split(',');
          const ex = +parts[0] * cell, ey = +parts[1] * cell;
          if (ex + cell < view.x || ex > viewX2 || ey + cell < view.y || ey > viewY2) continue;
          ctx.fillRect(sx(ex), sy(ey), cell * s, cell * s);
        }
      }
      // Contorno tracejado discreto: ajuda a ajustar visão/luz.
      ctx.save();
      ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.45;
      for (const c of circles) {
        ctx.strokeStyle = c.kind === 'light' ? 'rgba(255,170,60,.8)' : theme.accent;
        ctx.beginPath(); ctx.arc(sx(c.x), sy(c.y), c.r * s, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // Alvos: mira colorida + nome de quem está mirando, sobre a névoa
    // (o servidor só manda alvo de token visível pra este usuário).
    for (const tg of scene.targets || []) {
      const t = scene.tokens.find(x => x.id === tg.tokenId);
      if (!t || !inView(t.x, t.y, cell * 2)) continue;
      const cx = sx(t.x), cy = sy(t.y);
      const rr = Math.max(12, cell * t.size / 2 * 0.92 * s) + 10;
      ctx.strokeStyle = tg.color || '#d62828'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([ux, uy]) => {
        ctx.moveTo(cx + ux * (rr - 7), cy + uy * (rr - 7));
        ctx.lineTo(cx + ux * (rr + 8), cy + uy * (rr + 8));
      });
      ctx.stroke();
      const label = '🎯 ' + (tg.username || '');
      ctx.font = '700 12px "Comic Neue", sans-serif';
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = tg.color || '#d62828';
      ctx.fillRect(cx - tw / 2, cy - rr - 24, tw, 18);
      ctx.strokeStyle = '#141414'; ctx.lineWidth = 2;
      ctx.strokeRect(cx - tw / 2, cy - rr - 24, tw, 18);
      ctx.fillStyle = '#fff'; ctx.fillText(label, cx, cy - rr - 15);
    }

    // Medição com caminho (waypoints) e custo de movimento
    if (opts.measure) {
      const pts = (opts.measure.points && opts.measure.points.length)
        ? opts.measure.points.concat(opts.measure.current ? [Object.assign({}, opts.measure.current,
            { difficult: opts.measure.difficult })] : [])
        : [opts.measure.a, opts.measure.b].filter(Boolean);
      if (pts.length) {
        ctx.lineWidth = 3.5;
        for (let i = 1; i < pts.length; i++) {
          ctx.strokeStyle = pts[i].difficult ? '#7b2cbf' : '#d62828';
          ctx.setLineDash(pts[i].difficult ? [3, 5] : [8, 5]);
          ctx.beginPath(); ctx.moveTo(sx(pts[i - 1].x), sy(pts[i - 1].y));
          ctx.lineTo(sx(pts[i].x), sy(pts[i].y)); ctx.stroke();
        }
        ctx.setLineDash([]);
        pts.forEach((pt, i) => {
          ctx.fillStyle = i === 0 ? '#2a9d3f' : pt.difficult ? '#7b2cbf' : '#d62828';
          ctx.beginPath(); ctx.arc(sx(pt.x), sy(pt.y), i === 0 ? 6 : 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        });
        if (pts.length > 1) {
          const info = measurePathInfo(pts, cell);
          const speed = opts.measure.speed || 9;
          const label = info.label + (info.costMeters > speed
            ? ' · passa de ' + speed.toString().replace('.', ',') + ' m' : '');
          ctx.font = '700 15px "Comic Neue", sans-serif';
          const w = ctx.measureText(label).width + 16;
          const last = pts[pts.length - 1];
          const mx = clamp(sx(last.x), w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4));
          const my = clamp(sy(last.y) - 24, 18, H - 18);
          ctx.fillStyle = info.costMeters > speed ? '#ffd6d6' : theme.labelBg;
          ctx.fillRect(mx - w / 2, my - 13, w, 26);
          ctx.strokeStyle = theme.border; ctx.lineWidth = 2; ctx.strokeRect(mx - w / 2, my - 13, w, 26);
          ctx.fillStyle = info.costMeters > speed ? '#7f1d1d' : theme.labelInk; ctx.fillText(label, mx, my);
        }
      }
    }

    // Clima do canal (visual): partículas determinísticas pelo relógio,
    // teto baixo pra não pesar no celular. Imagem animada (gif/webp)
    // já anima sozinha no drawImage acima.
    if (scene.weather) {
      const tNow = (opts.now || Date.now()) / 1000;
      const N = 80;
      const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
      ctx.save();
      if (scene.weather === 'chuva') {
        ctx.strokeStyle = 'rgba(120,180,255,.55)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const x = ((rnd(i) + tNow * 0.06) % 1) * W;
          const y = ((rnd(i + 99) + tNow * 0.55) % 1) * H;
          ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14);
        }
        ctx.stroke();
      } else if (scene.weather === 'neve' || scene.weather === 'brasas' ||
          scene.weather === 'vagalumes') {
        for (let i = 0; i < N; i++) {
          const fall = scene.weather === 'neve' ? 0.05 : -0.03;
          const x = ((rnd(i) + Math.sin(tNow * 0.7 + i) * 0.012 + 1) % 1) * W;
          const y = (((rnd(i + 99) + tNow * fall) % 1) + 1) % 1 * H;
          const blink = scene.weather === 'vagalumes'
            ? 0.25 + 0.75 * Math.abs(Math.sin(tNow * 1.6 + i * 2.1)) : 0.85;
          ctx.globalAlpha = blink;
          ctx.fillStyle = scene.weather === 'neve' ? '#ffffff'
            : scene.weather === 'brasas' ? '#ff9f43' : '#d8f26e';
          ctx.beginPath();
          ctx.arc(x, y, scene.weather === 'neve' ? 2.4 : 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (scene.weather === 'nevoa') {
        for (let i = 0; i < 7; i++) {
          const y = ((rnd(i + 7) + tNow * 0.008) % 1) * H;
          const x = ((rnd(i + 31) + tNow * 0.015) % 1.4 - 0.2) * W;
          const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.32);
          g.addColorStop(0, 'rgba(220,228,240,.20)');
          g.addColorStop(1, 'rgba(220,228,240,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // Pings (anel expandindo, somem em ~3s)
    const now = opts.now || Date.now();
    for (const p of scene.pings) {
      const age = (now - p.at) / 1000;
      if (age < 0 || age > 3 || !inView(p.x, p.y, 100)) continue;
      const frac = age / 3;
      ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - frac; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 10 + frac * 55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 5, 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill();
      if (p.name) {
        ctx.globalAlpha = 1 - frac * 0.6;
        ctx.font = '700 13px "Comic Neue", sans-serif';
        ctx.fillStyle = '#fff'; ctx.fillText(p.name, sx(p.x), sy(p.y) - 22 - frac * 12);
      }
      ctx.globalAlpha = 1;
    }
  }

  const api_ = { clamp, planCompression, simplifyPoints, subtractRect, measureInfo, measurePathInfo, strokeBBox, renderScene,
    TEMPLATE_DEFS, CONDITION_ICONS, templateLabel, pointInTemplate, templateHandlePos, conditionIcons,
    DAMAGE_TYPES, parseDamageTypes, lightCircles,
    wallBlocksVision, visibilityPolygon, alignGrid, gridFromPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api_;
  if (typeof document === 'undefined') return;
  window.CodexMap = api_;

  // ---------- estado do cliente ----------
  const COLORS = ['#d62828', '#1d7fd1', '#2a9d3f', '#ff8500', '#7b2cbf', '#ef476f', '#0aa6a6', '#141414'];
  const M = {
    open: false, campaignId: null, campaignName: '', isOwner: false,
    version: 0, imageVersion: -1,
    channelId: null, channelName: '', channels: [], activeChannelId: null,
    channelsVersion: 0, following: true, queueChannelId: null,
    ai: { style: 'masmorra', description: '', busy: false, preview: null, error: '' },
    grid: { cell: 70, on: true, offsetX: 0, offsetY: 0, shape: 'square' },
    tokens: [], fog: [], strokes: [], texts: [], pings: [], templates: [], targets: [],
    pins: [], walls: [], roofs: [], weather: '', explored: [], turn: null,
    selectedPinId: null, wallKind: 'wall', wallSecret: false, roofMode: false,
    wallDraft: null, alignPick: null, condRounds: 0,
    mass: { dc: 15, attr: 'dex', damage: '8d6', damageType: 'fogo',
      onSuccess: 'half', label: '', busy: false, result: null, error: '' },
    image: null, imageEl: null, characters: [],
    view: { x: 0, y: 0, scale: 1, w: 300, h: 300 },
    tool: 'token', color: COLORS[1], fogMode: 'cover', snap: true,
    tplKind: 'sphere', tplSize: 4, tplWidth: 1, tplHeight: 8, tplLabel: '', tplAngle: 0,
    selectedId: null, selectedTemplateId: null, queue: [], flushing: false, flushTimer: null,
    flushPromise: null, flushFailures: 0, gen: 0, channelSelSig: '',
    pollTimer: null, dirty: true, raf: 0, pointers: new Map(),
    gesture: null, measure: null, measureDifficult: false, measureSpeed: 9, fogPreview: null, draftStroke: null,
    pendingRemote: null, lastMoveSent: 0, panel: '', panelPos: null, panelDismissed: '', sheetPos: null,
    topOpen: false, dynamicLight: false, pollTick: 0, realtimeBound: false,
    // Ataque mirado: estado do formulário sobrevive ao re-render do painel.
    atk: { attackerId: '', weaponIdx: '', mode: 'normal', label: '', bonus: '',
      damage: '', damageType: '', busy: false, result: null, error: '' }
  };
  let overlay, canvas, ctx, statusEl, panelEl, titleEl, sheetEl;
  // No celular a barra de cima do mapa vira gaveta recolhível (só a
  // abinha fica sobre o mapa limpo); no PC ela continua fixa no topo.
  const mapTopMq = window.matchMedia('(max-width:760px)');
  function syncMapTopInert() {
    if (!overlay) return;
    const panel = overlay.querySelector('#mapTop');
    if (!panel) return;
    const hiddenMobile = mapTopMq.matches && !M.topOpen;
    panel.setAttribute('aria-hidden', hiddenMobile ? 'true' : 'false');
    if ('inert' in panel) panel.inert = hiddenMobile;
  }
  function setMapTop(open) {
    M.topOpen = !!open;
    if (!overlay) return;
    const bar = overlay.querySelector('#mapTopbar');
    const tab = overlay.querySelector('#mapTopTab');
    if (bar) bar.classList.toggle('open', M.topOpen);
    if (tab) {
      tab.setAttribute('aria-expanded', M.topOpen ? 'true' : 'false');
      tab.title = M.topOpen ? 'Recolher as opções do mapa' : 'Puxar as opções do mapa';
      const label = tab.querySelector('.map-top-label');
      if (label) label.textContent = M.topOpen ? 'Recolher' : 'Mapa';
      const chev = tab.querySelector('.map-top-chev');
      if (chev) chev.textContent = M.topOpen ? '▴' : '▾';
    }
    syncMapTopInert();
  }
  if (mapTopMq.addEventListener) mapTopMq.addEventListener('change', syncMapTopInert);
  else if (mapTopMq.addListener) mapTopMq.addListener(syncMapTopInert);
  const tokenImageCache = {};
  function ensureTokenImages() {
    for (const t of M.tokens) {
      if (!t.imageId || tokenImageCache[t.imageId]) continue;
      const img = new Image();
      img.onload = () => requestDraw();
      img.onerror = () => { img.dataset.failed = '1'; };
      img.src = '/api/image/' + t.imageId;
      tokenImageCache[t.imageId] = img;
    }
  }

  function buildOverlay() {
    overlay = document.createElement('div');
    overlay.id = 'mapOverlay'; overlay.className = 'hidden';
    overlay.innerHTML = `
      <div class="map-topbar" id="mapTopbar">
      <button type="button" class="map-top-tab" id="mapTopTab" aria-controls="mapTop"
        aria-expanded="false" title="Puxar as opções do mapa">
        <span aria-hidden="true">🗺</span><span class="map-top-label">Mapa</span>
        <span class="map-top-chev" aria-hidden="true">▾</span>
      </button>
      <div class="map-top" id="mapTop">
        <button class="small ghost" id="mapBack">← Voltar</button>
        <span class="map-title" id="mapTitle">Mapa</span>
        <span class="map-status" id="mapStatus"></span>
        <span class="map-channel-box">
          <select id="mapChannelSel" aria-label="Canal do mapa"></select>
          <button class="small ghost hidden" id="mapFollow">Seguir mestre</button>
          <button class="small ghost" id="mapChannelAdd" title="Novo canal">+ Canal</button>
          <button class="small ghost" id="mapChannelRename" title="Renomear canal">✎</button>
          <button class="small ghost" id="mapChannelHide" title="Ocultar/mostrar canal pros jogadores">🙈</button>
          <button class="small ghost" id="mapChannelDelete" title="Apagar canal">🗑</button>
        </span>
        <span class="map-top-btns">
          <label class="btnlike small hidden" id="mapImageBtn" style="cursor:pointer;margin:0" title="Importar uma imagem do aparelho como fundo deste canal do mapa">🖼 Imagem<input id="mapImageFile" type="file" accept="image/*" class="hidden"></label>
          <button class="small ghost hidden" id="mapPresentImage" title="Mostrar a imagem deste canal em pop-up pra todos da campanha">📣 Apresentar</button>
          <button class="small ghost" data-mappanel="ai">✨ Mapa IA</button>
          <button class="small ghost" data-mappanel="add">+ Token</button>
          <button class="small ghost" data-mappanel="settings">Grade</button>
          <button class="small ghost hidden" id="mapLightBtn" aria-pressed="false" title="Iluminação dinâmica: jogador só enxerga na visão do token dele e nas luzes">💡 Luz: desligada</button>
          <button class="small ghost" id="mapFit">Ajustar</button>
          <button class="small ghost" id="mapZoomOut">−</button>
          <button class="small ghost" id="mapZoomIn">+</button>
        </span>
      </div>
      </div>
      <canvas id="mapCanvas"></canvas>
      <div class="map-panel hidden" id="mapPanel" role="dialog" aria-label="Configurações do mapa"></div>
      <div class="map-panel token-sheet hidden" id="tokenSheet" role="dialog" aria-label="Ficha do token"></div>
      <div class="map-dock" id="mapDock" role="toolbar" aria-label="Ferramentas do mapa">
        <button data-tool="hand"><span>✋</span>Mão</button>
        <button data-tool="token" class="on"><span>♟</span>Token</button>
        <button data-tool="fog"><span>🌫</span>Névoa</button>
        <button data-tool="draw"><span>✏️</span>Desenhar</button>
        <button data-tool="measure"><span>📏</span>Medir</button>
        <button data-tool="area"><span>📐</span>Área</button>
        <button data-tool="target"><span>🎯</span>Alvo</button>
        <button data-tool="ping"><span>📍</span>Ponteiro</button>
        <button data-tool="text"><span>💬</span>Texto</button>
        <button data-tool="pin"><span>📌</span>Pin</button>
        <button data-tool="wall"><span>🧱</span>Parede</button>
      </div>
      <div id="mapTurnBanner" role="status" aria-live="polite" class="hidden"
        style="position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:30;
        max-width:92%;padding:7px 14px;border:3px solid var(--ink);border-radius:999px;
        background:var(--yellow-soft,#fff3bf);color:var(--ink);font-weight:700;
        font-size:14px;text-align:center;box-shadow:2px 2px 0 var(--ink);
        pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>`;
    document.body.appendChild(overlay);
    canvas = overlay.querySelector('#mapCanvas');
    ctx = canvas.getContext('2d');
    statusEl = overlay.querySelector('#mapStatus');
    panelEl = overlay.querySelector('#mapPanel');
    sheetEl = overlay.querySelector('#tokenSheet');
    titleEl = overlay.querySelector('#mapTitle');
    overlay.querySelector('#mapBack').onclick = closeMap;
    // Abinha da gaveta de cima (celular): toque abre/recolhe, arrastar
    // pra baixo abre e pra cima recolhe — igual à gaveta da campanha.
    const topTab = overlay.querySelector('#mapTopTab');
    const topPanel = overlay.querySelector('#mapTop');
    let topDrag = null, topSuppressClickUntil = 0;
    topTab.addEventListener('click', () => {
      if (Date.now() < topSuppressClickUntil) return;
      setMapTop(!M.topOpen);
    });
    topTab.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      topDrag = {
        id: e.pointerId, startY: e.clientY, moved: false,
        height: Math.max(80, topPanel.getBoundingClientRect().height || 220),
        base: M.topOpen ? 1 : 0, progress: M.topOpen ? 1 : 0
      };
      try { topTab.setPointerCapture(e.pointerId); } catch (err) { /* clique ainda funciona */ }
    });
    topTab.addEventListener('pointermove', e => {
      if (!topDrag || e.pointerId !== topDrag.id) return;
      const dy = e.clientY - topDrag.startY;
      if (Math.abs(dy) > 5) topDrag.moved = true;
      if (!topDrag.moved) return;
      topDrag.progress = Math.max(0, Math.min(1, topDrag.base + dy / topDrag.height));
      overlay.querySelector('#mapTopbar').classList.add('dragging');
      topPanel.style.visibility = 'visible';
      topPanel.style.transform = 'translateY(' + (-(1 - topDrag.progress) * 105) + '%)';
      e.preventDefault();
    });
    const finishTopDrag = e => {
      if (!topDrag || e.pointerId !== topDrag.id) return;
      const wasDrag = topDrag.moved, progress = topDrag.progress;
      topDrag = null;
      overlay.querySelector('#mapTopbar').classList.remove('dragging');
      topPanel.style.transform = '';
      topPanel.style.visibility = '';
      if (wasDrag) {
        topSuppressClickUntil = Date.now() + 350;
        setMapTop(progress > 0.45);
      }
    };
    topTab.addEventListener('pointerup', finishTopDrag);
    topTab.addEventListener('pointercancel', finishTopDrag);
    // Ação escolhida devolve o mapa limpo (zoom fica, pra repetir).
    overlay.querySelector('#mapFit').onclick = () => { fitView(); requestDraw(); setMapTop(false); };
    overlay.querySelector('#mapZoomIn').onclick = () => zoomAt(M.view.w / 2, M.view.h / 2, 1.3);
    overlay.querySelector('#mapZoomOut').onclick = () => zoomAt(M.view.w / 2, M.view.h / 2, 1 / 1.3);
    overlay.querySelectorAll('[data-mappanel]').forEach(b => b.onclick = () => {
      setMapTop(false); togglePanel(b.dataset.mappanel);
    });
    overlay.querySelector('#mapLightBtn').onclick = () => {
      setMapTop(false); window.mapToggleDynamicLight();
    };
    const mapFile = overlay.querySelector('#mapImageFile');
    if (mapFile) mapFile.onchange = () => { if (mapFile.files[0]) uploadMapImage(mapFile.files[0]); mapFile.value = ''; };
    overlay.querySelector('#mapImageBtn').addEventListener('click', () => setMapTop(false));
    overlay.querySelector('#mapPresentImage').onclick = () => {
      setMapTop(false);
      if (M.image && M.image.id && window.PresentPanel) {
        PresentPanel.presentTopic(M.campaignId, M.image.id,
          M.channelName || 'Mapa', 'Imagem do canal ' + (M.channelName || '') + '.');
      }
    };
    overlay.querySelector('#mapChannelSel').onchange = e => { setMapTop(false); switchChannel(e.target.value); };
    overlay.querySelector('#mapFollow').onclick = () => { setMapTop(false); switchChannel(M.activeChannelId, true); };
    overlay.querySelector('#mapChannelAdd').onclick = () => { setMapTop(false); channelCreate(); };
    overlay.querySelector('#mapChannelRename').onclick = () => { setMapTop(false); channelRename(); };
    overlay.querySelector('#mapChannelDelete').onclick = () => { setMapTop(false); channelDelete(); };
    overlay.querySelector('#mapChannelHide').onclick = () => { setMapTop(false); channelToggleHidden(); };
    overlay.querySelectorAll('#mapDock button').forEach(b => b.onclick = () => setTool(b.dataset.tool));
    // Tocar no mapa recolhe a gaveta de cima (mapa limpo de novo).
    canvas.addEventListener('pointerdown', () => { if (M.topOpen) setMapTop(false); });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', e => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    window.addEventListener('resize', () => { if (M.open) { resizeCanvas(); requestDraw(); } });
    if (window.ResizeObserver) new ResizeObserver(() => { if (M.open) { resizeCanvas(); requestDraw(); } }).observe(canvas);
    document.addEventListener('keydown', e => {
      if (!M.open || e.key !== 'Escape') return;
      if (sheetEl && !sheetEl.classList.contains('hidden')) closeTokenSheet();
      else if (panelEl && !panelEl.classList.contains('hidden')) window.mapClosePanel();
      else if (M.topOpen && mapTopMq.matches) setMapTop(false);
      else closeMap();
    });
  }

  function setStatus(t) { if (statusEl) statusEl.textContent = t; }
  function scene() {
    return {
      grid: M.grid, tokens: M.tokens, fog: M.fog, strokes: M.strokes,
      texts: M.texts, pings: M.pings, templates: M.templates, targets: M.targets,
      pins: M.pins, walls: M.walls, roofs: M.roofs, weather: M.weather,
      explored: M.explored,
      dynamicLight: M.dynamicLight,
      image: M.image ? { w: M.image.w, h: M.image.h, el: M.imageEl } : null
    };
  }
  // Personagens meus: os da campanha marcados mine + os da minha conta
  // (global characters do app.js). Serve pra visão e pro ataque mirado.
  function myCharIds() {
    const ids = new Set();
    for (const c of M.characters || []) if (c.mine) ids.add(c.id);
    if (typeof characters !== 'undefined') for (const c of characters || []) ids.add(c.id);
    return [...ids];
  }
  function requestDraw() {
    M.dirty = true;
    if (!M.raf) M.raf = requestAnimationFrame(frame);
  }
  function frame() {
    M.raf = 0;
    if (!M.open) return;
    const now = Date.now();
    M.pings = M.pings.filter(p => now - p.at < 3200);
    if (M.dirty || M.pings.length || M.weather) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ensureTokenImages();
      renderScene(ctx, scene(), M.view, {
        isOwner: M.isOwner, selectedId: M.selectedId, selectedTemplateId: M.selectedTemplateId,
        selectedPinId: M.selectedPinId, wallDraft: M.wallDraft,
        dynamicLight: M.dynamicLight, myUserId: myId(), myCharIds: myCharIds(),
        measure: M.measure,
        tokenImages: tokenImageCache,
        fogPreview: M.fogPreview, fogMode: M.fogMode, draftStroke: M.draftStroke, now
      });
      M.dirty = false;
    }
    // Anima só ping/clima; parado, não redesenha (celular agradece).
    if (M.pings.length || M.weather) M.raf = requestAnimationFrame(frame);
  }
  function resizeCanvas() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    M.view.w = Math.max(50, r.width); M.view.h = Math.max(50, r.height);
    canvas.width = Math.round(M.view.w * dpr);
    canvas.height = Math.round(M.view.h * dpr);
  }
  function boardSize() {
    return M.image ? { w: M.image.w, h: M.image.h } : { w: M.grid.cell * 30, h: M.grid.cell * 20 };
  }
  function fitView() {
    const b = boardSize();
    M.view.scale = clamp(Math.min(M.view.w / b.w, M.view.h / b.h) * 0.98, 0.05, 3);
    M.view.x = (b.w - M.view.w / M.view.scale) / 2;
    M.view.y = (b.h - M.view.h / M.view.scale) / 2;
  }
  function zoomAt(px, py, factor) {
    const before = screenToWorld(px, py);
    M.view.scale = clamp(M.view.scale * factor, 0.05, 4);
    M.view.x = before.x - px / M.view.scale;
    M.view.y = before.y - py / M.view.scale;
    requestDraw();
  }
  function screenToWorld(px, py) {
    return { x: M.view.x + px / M.view.scale, y: M.view.y + py / M.view.scale };
  }
  function eventPos(e) {
    const r = canvas.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  }
  function snapPos(p, size) {
    if (!M.snap) return p;
    const cell = M.grid.cell, off = (size % 2 === 0) ? 0 : cell / 2;
    const ox = M.grid.offsetX || 0, oy = M.grid.offsetY || 0;
    return {
      x: Math.round((p.x - ox - off) / cell) * cell + ox + off,
      y: Math.round((p.y - oy - off) / cell) * cell + oy + off
    };
  }
  function pinAt(w) {
    for (let i = M.pins.length - 1; i >= 0; i--) {
      const p = M.pins[i];
      if (Math.hypot(w.x - p.x, w.y - (p.y - 14 / M.view.scale)) <= 30 / M.view.scale) return p;
    }
    return null;
  }
  function doorAt(w) {
    for (let i = M.walls.length - 1; i >= 0; i--) {
      const wall = M.walls[i];
      if (wall.kind !== 'door') continue;
      const mx = (wall.x1 + wall.x2) / 2, my = (wall.y1 + wall.y2) / 2;
      if (Math.hypot(w.x - mx, w.y - my) <= 32 / M.view.scale) return wall;
    }
    return null;
  }
  // Banner de turno + aviso "sua vez" (a partir da iniciativa postada).
  let lastTurnSeq = null;
  function updateTurnBanner(turn) {
    M.turn = turn || null;
    const el = overlay && overlay.querySelector('#mapTurnBanner');
    if (!el) return;
    if (!turn || !turn.current) { el.classList.add('hidden'); el.textContent = ''; return; }
    const mine = turn.current.charId != null &&
      myCharIds().map(String).includes(String(turn.current.charId));
    el.textContent = (mine ? '⭐ SUA VEZ, ' : '⚔ Vez de ') + turn.current.name +
      ' · rodada ' + turn.round +
      (turn.next ? ' · próximo: ' + turn.next.name : '');
    el.style.background = mine ? '#ffe066' : '';
    el.classList.remove('hidden');
    if (mine && turn.seq !== lastTurnSeq) {
      setStatus('⭐ sua vez! (' + turn.current.name + ', rodada ' + turn.round + ')');
      if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) {} }
    }
    lastTurnSeq = turn.seq;
  }
  function tokenAt(w) {
    for (let i = M.tokens.length - 1; i >= 0; i--) {
      const t = M.tokens[i], r = M.grid.cell * t.size / 2;
      if (Math.hypot(w.x - t.x, w.y - t.y) <= Math.max(r, 26 / M.view.scale)) return t;
    }
    return null;
  }

  // ---------- sincronização: ops com debounce + polling leve ----------
  function queueOp(op) {
    // Cada op carrega campanha+canal de origem: trocar de canal com
    // flush em voo/offline nunca manda op pro canal errado.
    M.queue.push({ campaignId: M.campaignId, channelId: M.channelId, op });
    M.queueChannelId = M.channelId;
    setStatus('salvando…');
    clearTimeout(M.flushTimer);
    M.flushTimer = setTimeout(flushOps, 350);
  }
  function flushOps() {
    if (M.flushPromise) return M.flushPromise; // quem troca espera o voo
    if (!M.queue.length) return Promise.resolve();
    M.flushing = true;
    M.flushPromise = (async () => {
      try {
        while (M.queue.length) {
          const head = M.queue[0];
          const batch = [];
          while (M.queue.length &&
              M.queue[0].campaignId === head.campaignId &&
              M.queue[0].channelId === head.channelId) {
            batch.push(M.queue.shift().op);
          }
          try {
            const r = await api('/api/campaign-map/ops',
              { campaignId: head.campaignId, channelId: head.channelId, ops: batch });
            M.flushFailures = 0;
            if (head.campaignId === M.campaignId &&
                r.channelId === M.channelId) M.version = r.version;
            if (M.open && head.campaignId === M.campaignId) {
              setStatus(r.rejected && r.rejected.length
                ? r.rejected[0] : 'sincronizado');
            }
            if (r.rejected && r.rejected.length &&
                head.channelId === M.channelId) poll(true);
          } catch (e) {
            // Volta pra frente da fila e tenta com backoff — só com
            // o mapa aberto; fechado, para (retoma ao reabrir).
            M.queue = batch.map(op => ({ campaignId: head.campaignId,
              channelId: head.channelId, op })).concat(M.queue);
            M.flushFailures++;
            if (M.open) {
              setStatus('sem conexão — tentando de novo');
              clearTimeout(M.flushTimer);
              const wait = Math.min(15000,
                600 * Math.pow(2, M.flushFailures - 1));
              M.flushTimer = setTimeout(flushOps, wait);
            }
            break;
          }
        }
      } finally {
        M.flushing = false;
        M.flushPromise = null;
        if (!M.queue.length && M.pendingRemote && !M.gesture && M.open) {
          const d = M.pendingRemote; M.pendingRemote = null;
          if (d.channelId === M.channelId && d.version !== M.version) {
            applyRemote(d);
          } else if (d.channelId === M.channelId) poll(true);
        }
      }
    })();
    return M.flushPromise;
  }
  // Tempo real (SSE do app.js, quando existir): evento 'map' puxa o
  // poll na hora; o poll periódico vira só rede de segurança.
  function realtimeConnected() {
    try {
      return !!(window.CodexRealtime && window.CodexRealtime.connected &&
        window.CodexRealtime.connected());
    } catch (e) { return false; }
  }
  function bindRealtime() {
    if (M.realtimeBound || !window.CodexRealtime || !window.CodexRealtime.on) return;
    M.realtimeBound = true;
    window.CodexRealtime.on('map', () => { if (M.open) poll(false); });
  }
  async function poll(force) {
    if (!M.open || document.hidden) return;
    bindRealtime();
    const gen = M.gen, campId = M.campaignId, chanId = M.channelId;
    try {
      const q = '/api/campaign-map?campaignId=' + campId +
        '&channelId=' + encodeURIComponent(chanId || '') +
        (force ? '' : '&since=' + M.version + '&channelsVersion=' + M.channelsVersion);
      const d = await api(q);
      // Poll em voo de canal/campanha antiga não aplica por cima.
      if (!M.open || gen !== M.gen || campId !== M.campaignId ||
          chanId !== M.channelId) return;
      if (d.unchanged) {
        updateChannels(d);
        updateTurnBanner(d.turn);
        if (!M.queue.length) setStatus('sincronizado');
        maybeFollowMaster(d);
        return;
      }
      if (M.gesture || M.queue.length) { M.pendingRemote = d; return; } // não puxa o tapete de quem está arrastando
      applyRemote(d);
    } catch (e) { setStatus('sem conexão'); }
  }
  function updateChannels(d) {
    if (d.channels) M.channels = d.channels;
    if (d.activeChannelId) M.activeChannelId = d.activeChannelId;
    if (d.channelsVersion) M.channelsVersion = d.channelsVersion;
    const sel = overlay && overlay.querySelector('#mapChannelSel');
    if (sel) {
      // Reconstruir a cada poll fechava o dropdown aberto: só
      // reconstrói se a lista (id/nome/oculto/ativo) mudou.
      const sig = M.channels.map(c =>
        c.id + '|' + c.name + '|' + (c.hidden ? 1 : 0)).join(';') +
        '#' + M.activeChannelId;
      if (sig !== M.channelSelSig) {
        M.channelSelSig = sig;
        sel.innerHTML = M.channels.map(c =>
          `<option value="${esc(c.id)}">${c.hidden ? '🔒 ' : ''}${esc(c.name)}${c.id === M.activeChannelId ? ' ★' : ''}</option>`).join('');
      }
      if (document.activeElement !== sel) sel.value = M.channelId;
    }
    const followBtn = overlay && overlay.querySelector('#mapFollow');
    if (followBtn) followBtn.classList.toggle('hidden', M.following || M.channelId === M.activeChannelId);
    const ownerOnly = ['#mapChannelAdd', '#mapChannelRename', '#mapChannelDelete', '#mapChannelHide', '#mapImageBtn'];
    const hideBtn = overlay && overlay.querySelector('#mapChannelHide');
    if (hideBtn) {
      const cur = M.channels.find(c => c.id === M.channelId);
      const hidden = M.channelHidden || (cur && cur.hidden);
      hideBtn.textContent = hidden ? '👁 Liberar' : '🙈 Ocultar';
      hideBtn.title = hidden ? 'Liberar este canal pros jogadores' : 'Ocultar este canal dos jogadores (preparar cenário)';
    }
    ownerOnly.forEach(q => { const b = overlay && overlay.querySelector(q); if (b) b.classList.toggle('hidden', !M.isOwner); });
    const presentBtn = overlay && overlay.querySelector('#mapPresentImage');
    if (presentBtn) presentBtn.classList.toggle('hidden', !(M.isOwner && M.image && M.image.id));
    const lightBtn = overlay && overlay.querySelector('#mapLightBtn');
    if (lightBtn) {
      lightBtn.classList.toggle('hidden', !M.isOwner);
      lightBtn.classList.toggle('ghost', !M.dynamicLight);
      lightBtn.setAttribute('aria-pressed', M.dynamicLight ? 'true' : 'false');
      lightBtn.textContent = M.dynamicLight ? '💡 Luz: ligada' : '💡 Luz: desligada';
    }
    titleEl.textContent = 'Mapa · ' + M.campaignName + (M.channelName ? ' · ' + M.channelName : '');
  }
  function maybeFollowMaster(d) {
    if (M.following && !M.isOwner && d.activeChannelId && d.activeChannelId !== M.channelId) {
      switchChannel(d.activeChannelId, true);
    }
  }
  function applyRemote(d) {
    M.version = d.version; M.isOwner = d.isOwner;
    M.dynamicLight = !!d.dynamicLight;
    M.channelId = d.channelId; M.channelName = d.channelName || ''; M.channelHidden = !!d.channelHidden;
    updateChannels(d);
    M.grid = d.grid; M.tokens = d.tokens; M.fog = d.fog;
    M.strokes = d.strokes; M.texts = d.texts; M.templates = d.templates || []; M.targets = d.targets || [];
    M.pins = d.pins || []; M.walls = d.walls || []; M.roofs = d.roofs || [];
    M.weather = d.weather || ''; M.explored = d.explored || [];
    updateTurnBanner(d.turn);
    const known = new Set(M.pings.map(p => p.id));
    for (const p of d.pings || []) if (!known.has(p.id)) { p.at = Date.now(); M.pings.push(p); } // anima a partir da chegada (polling atrasa)
    if (d.characters) M.characters = d.characters;
    if (d.imageVersion !== M.imageVersion || (d.image && (!M.image || d.image.id !== M.image.id))) {
      M.imageVersion = d.imageVersion;
      M.image = d.image || null;
      M.imageEl = null;
      if (M.image && M.image.url) {
        const img = new Image();
        img.onload = () => { if (M.image && img.src.endsWith(M.image.url)) { M.imageEl = img; requestDraw(); } };
        img.onerror = () => setStatus('não consegui baixar a imagem do mapa');
        img.src = M.image.url; // hospedada no servidor, cache forte no aparelho
      }
    } else if (d.image) M.image = d.image;
    if (M.selectedId && !M.tokens.find(t => t.id === M.selectedId)) M.selectedId = null;
    if (M.selectedTemplateId && !M.templates.find(t => t.id === M.selectedTemplateId)) M.selectedTemplateId = null;
    setStatus('sincronizado');
    updateChannels({}); // botão 📣 acompanha a imagem atual do canal
    // Não puxa o tapete de quem está digitando no painel (visão, ataque
    // manual…): o canvas atualiza, o formulário fica até sair do campo.
    const ae = document.activeElement;
    const typing = ae && panelEl && panelEl.contains(ae) &&
      /INPUT|SELECT|TEXTAREA/.test(ae.tagName);
    if (!typing) renderPanel();
    requestDraw();
  }

  // ---------- abrir/fechar ----------
  async function openMap(campaignId) {
    if (!overlay) buildOverlay();
    const camp = (typeof campaigns !== 'undefined' ? campaigns : []).find(c => c.id === campaignId);
    M.gen++;
    const gen = M.gen;
    M.campaignId = campaignId;
    M.campaignName = camp ? camp.name : 'Campanha';
    M.version = 0; M.imageVersion = -1;
    // Ops offline da mesma campanha sobrevivem; de outra, descartam.
    M.queue = M.queue.filter(q => q.campaignId === campaignId);
    M.channelSelSig = '';
    M.selectedId = null; M.selectedTemplateId = null;
    M.channelId = null; M.channelName = ''; M.channels = []; M.activeChannelId = null;
    M.channelsVersion = 0; M.following = true; M.ai.preview = null; M.ai.error = ''; M.ai.busy = false;
    M.tokens = []; M.fog = []; M.strokes = []; M.texts = []; M.pings = []; M.templates = []; M.targets = [];
    M.pins = []; M.walls = []; M.roofs = []; M.weather = ''; M.explored = []; M.selectedPinId = null; M.wallDraft = null; M.image = null; M.imageEl = null;
    updateTurnBanner(null);
    M.dynamicLight = false; M.atk.result = null; M.atk.error = ''; M.atk.busy = false;
    titleEl.textContent = 'Mapa · ' + M.campaignName;
    setMapTop(false); // entra no mapa limpo: gaveta de cima recolhida
    overlay.classList.remove('hidden');
    document.body.classList.add('map-open');
    document.body.style.overflow = 'hidden';
    M.open = true;
    resizeCanvas();
    setStatus('carregando…');
    try {
      const d = await api('/api/campaign-map?campaignId=' + campaignId); // canal ativo
      if (gen !== M.gen || !M.open) return;
      applyRemote(d);
      fitView(); requestDraw();
      if (M.queue.length) flushOps();
    } catch (e) { if (gen === M.gen) setStatus(e.message); }
    bindRealtime();
    clearInterval(M.pollTimer);
    // Sem realtime: poll a cada 2,5s. Com realtime conectado: só 1 em
    // cada 6 ciclos (~15s), como rede de segurança.
    M.pollTimer = setInterval(() => {
      if (document.hidden) return;
      M.pollTick++;
      if (realtimeConnected() && M.pollTick % 6 !== 0) return;
      poll(false);
    }, 2500);
  }
  function closeMap() {
    if (!overlay) return;
    const campaignId = M.campaignId;
    const wasOpen = M.open;
    M.gen++;
    flushOps(); // última tentativa; se falhar, sem retry fechado
    M.open = false;
    clearTimeout(M.flushTimer);
    clearInterval(M.pollTimer);
    closeTokenSheet();
    setMapTop(false);
    overlay.classList.add('hidden');
    document.body.classList.remove('map-open');
    document.body.style.overflow = '';
    // O mapa é a tela principal da campanha: voltar dele sai dela
    // (app.js recolhe a gaveta e volta pras pastas). Quem fecha por
    // dentro da saída da campanha é ignorado lá pela trava de saída.
    if (wasOpen && campaignId && window.__campaignMapClosed) {
      window.__campaignMapClosed(campaignId);
    }
  }
  window.openCampaignMap = openMap;
  window.closeCampaignMap = closeMap;
  // Trocar o tema nas configurações redesenha o canvas na hora.
  document.addEventListener('codex-theme-change', () => { if (M.open) requestDraw(); });

  // ---------- canais/cenas ----------
  async function switchChannel(channelId, follow, opts) {
    if (!channelId || channelId === M.channelId) { updateChannels({}); return; }
    const gen = ++M.gen;
    await flushOps(); // espera o flush em voo (ops têm canal próprio)
    if (gen !== M.gen || !M.open) return;
    M.following = follow !== false && (follow === true || M.isOwner);
    const target = M.channels.find(c => c.id === channelId);
    const preparing = opts && opts.prepare || (target && target.hidden);
    if (M.isOwner && !preparing) {
      // Mestre trocando pra canal liberado torna ele o ativo: o grupo segue.
      // Canal oculto é preparo: abrir não libera nem arrasta o grupo.
      try {
        const r = await api('/api/campaign-map/channels',
          { campaignId: M.campaignId, action: 'activate', channelId });
        M.activeChannelId = r.activeChannelId; M.channelsVersion = r.channelsVersion; M.channels = r.channels;
      } catch (e) { if (gen === M.gen) setStatus(e.message); }
      if (gen !== M.gen || !M.open) return;
    }
    M.channelId = channelId;
    M.version = 0; M.imageVersion = -1; M.selectedId = null; M.selectedTemplateId = null; M.panel = '';
    M.tokens = []; M.fog = []; M.strokes = []; M.texts = []; M.pings = []; M.templates = []; M.targets = [];
    M.pins = []; M.walls = []; M.roofs = []; M.weather = ''; M.explored = []; M.selectedPinId = null; M.wallDraft = null;
    M.image = null; M.imageEl = null; M.ai.preview = null; M.ai.error = '';
    M.dynamicLight = false; M.atk.result = null; M.atk.error = '';
    setStatus('carregando canal…');
    try {
      const d = await api('/api/campaign-map?campaignId=' + M.campaignId +
        '&channelId=' + encodeURIComponent(channelId));
      if (gen !== M.gen || !M.open) return;
      applyRemote(d);
      fitView(); renderPanel(); requestDraw();
    } catch (e) { if (gen === M.gen) setStatus(e.message); }
  }
  window.mapSwitchChannel = switchChannel;
  async function channelCreate() {
    const name = prompt('Nome do novo canal (ex.: Masmorra, Taverna, Floresta):');
    if (!name || !name.trim()) return;
    try {
      const r = await api('/api/campaign-map/channels',
        { campaignId: M.campaignId, action: 'create', name: name.trim() });
      M.channels = r.channels; M.channelsVersion = r.channelsVersion; M.activeChannelId = r.activeChannelId;
      setStatus('canal criado oculto 🔒 — prepare e libere quando quiser');
      await switchChannel(r.channel.id, true, { prepare: true });
    } catch (e) { setStatus(e.message); }
  }
  async function channelRename() {
    const name = prompt('Novo nome do canal:', M.channelName);
    if (!name || !name.trim()) return;
    try {
      const r = await api('/api/campaign-map/channels',
        { campaignId: M.campaignId, action: 'rename', channelId: M.channelId, name: name.trim() });
      M.channelName = r.channel.name; M.channels = r.channels; M.channelsVersion = r.channelsVersion;
      updateChannels({}); setStatus('canal renomeado');
    } catch (e) { setStatus(e.message); }
  }
  async function channelDelete() {
    if (M.channels.length <= 1) { setStatus('a campanha precisa de pelo menos um canal'); return; }
    if (!confirm('Apagar o canal "' + M.channelName + '" com mapa, tokens e névoa dele?')) return;
    try {
      const r = await api('/api/campaign-map/channels',
        { campaignId: M.campaignId, action: 'delete', channelId: M.channelId });
      M.channels = r.channels; M.channelsVersion = r.channelsVersion; M.activeChannelId = r.activeChannelId;
      M.channelId = null;
      await switchChannel(r.activeChannelId, true);
    } catch (e) { setStatus(e.message); }
  }

  async function channelToggleHidden() {
    const cur = M.channels.find(c => c.id === M.channelId);
    const hidden = M.channelHidden || (cur && cur.hidden);
    try {
      const r = await api('/api/campaign-map/channels',
        { campaignId: M.campaignId, action: hidden ? 'show' : 'hide', channelId: M.channelId });
      M.channels = r.channels; M.channelsVersion = r.channelsVersion;
      M.channelHidden = !hidden;
      updateChannels({});
      setStatus(hidden ? 'canal liberado pros jogadores 👁' : 'canal oculto dos jogadores 🙈');
    } catch (e) { setStatus(e.message); }
  }

  // ---------- gerador de mapa com IA ----------
  const AI_STYLES = [['masmorra', '🏰 Masmorra'], ['floresta', '🌲 Floresta'], ['taverna', '🍺 Taverna'],
    ['cidade', '🏘 Cidade'], ['caverna', '🕳 Caverna'], ['navio', '⛵ Navio'], ['neve', '❄️ Neve'], ['deserto', '🏜 Deserto']];
  window.mapAiStyle = style => { M.ai.style = style; renderPanel(); };
  window.mapAiGenerate = async () => {
    const descEl = document.getElementById('maiDesc');
    M.ai.description = descEl ? descEl.value : M.ai.description;
    M.ai.busy = true; M.ai.error = ''; M.ai.preview = null;
    renderPanel();
    setStatus('gerando mapa com IA… pode levar até ~1 min');
    try {
      const r = await api('/api/campaign-map/generate', {
        campaignId: M.campaignId, channelId: M.channelId,
        description: M.ai.description, style: M.ai.style
      });
      M.ai.preview = r;
      setStatus('prévia pronta · ' + r.w + '×' + r.h + ' · ' + Math.round(r.bytes / 1024) + ' KB');
    } catch (e) {
      M.ai.error = e.message;
      setStatus('a IA falhou — tente de novo');
    } finally {
      M.ai.busy = false;
      renderPanel();
    }
  };
  window.mapAiUse = async () => {
    if (!M.ai.preview) return;
    setStatus('aplicando mapa gerado neste canal…');
    try {
      const r = await api('/api/campaign-map/image', {
        campaignId: M.campaignId, channelId: M.channelId, imageId: M.ai.preview.imageId
      });
      M.version = r.version; M.imageVersion = r.imageVersion;
      M.image = r.image; M.imageEl = null;
      if (r.image && r.image.url) {
        const img = new Image();
        img.onload = () => { M.imageEl = img; fitView(); requestDraw(); };
        img.src = r.image.url;
      }
      M.ai.preview = null; M.panel = '';
      setStatus('mapa do canal atualizado com a imagem gerada');
      updateChannels({}); renderPanel(); requestDraw();
    } catch (e) { M.ai.error = e.message; renderPanel(); }
  };

  // ---------- ferramentas e painéis ----------
  function setTool(tool) {
    M.panelDismissed = '';
    if (tool === 'fog' && !M.isOwner) { setStatus('névoa é só do mestre'); }
    M.tool = tool;
    overlay.querySelectorAll('#mapDock button').forEach(b => {
      const on = b.dataset.tool === tool;
      b.classList.toggle('on', on);
      // Dock rolável no celular: a ferramenta escolhida entra inteira
      // na vista (rótulo sem corte), sem rolar a página junto.
      if (on && mapTopMq.matches && b.scrollIntoView) {
        b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    });
    if (tool !== 'measure') M.measure = null;
    M.fogPreview = null;
    renderPanel(); requestDraw();
  }
  function togglePanel(name) {
    M.panel = M.panel === name ? '' : name;
    M.panelDismissed = '';
    renderPanel();
  }
  // Pop-up arrastável (configurações e ficha do token): arrasta pela
  // barrinha do título, fecha no ✕, nunca atrás do histórico/bandeja
  // porque a área do mapa já encolhe pra fora deles (CSS).
  function makePopupDraggable(el, head, posKey) {
    if (!head) return;
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button,input,select,a,label')) return;
      const r = el.getBoundingClientRect(), o = overlay.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      head.setPointerCapture(e.pointerId);
      const move = ev => {
        const x = clamp(ev.clientX - o.left - dx, 0, Math.max(0, o.width - 90));
        const y = clamp(ev.clientY - o.top - dy, 0, Math.max(0, o.height - 50));
        el.style.left = x + 'px'; el.style.top = y + 'px';
        el.style.right = 'auto'; el.style.bottom = 'auto';
        M[posKey] = { x, y };
      };
      const up = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
    });
  }
  function applyPopupPos(el, posKey) {
    const p = M[posKey];
    if (!p) { el.style.left = ''; el.style.top = ''; el.style.right = ''; el.style.bottom = ''; return; }
    const o = overlay.getBoundingClientRect();
    el.style.left = clamp(p.x, 0, Math.max(0, o.width - 90)) + 'px';
    el.style.top = clamp(p.y, 0, Math.max(0, o.height - 50)) + 'px';
    el.style.right = 'auto'; el.style.bottom = 'auto';
  }
  function panelKey(sel) {
    if (M.panel) return M.panel;
    if (M.tool === 'area') return 'area:' + (M.selectedTemplateId || 'novo');
    return sel && (M.tool === 'token' || M.tool === 'hand') ? 'token:' + sel.id : M.tool;
  }
  function myId() { return (typeof me !== 'undefined' && me) ? me.id : null; }
  function canEditTemplate(t) { return M.isOwner || (t && t.ownerId != null && t.ownerId === myId()); }
  function canEditConditions(t) {
    if (M.isOwner || (t.ownerId != null && t.ownerId === myId())) return true;
    const ch = t.charId && M.characters.find(c => c.id === t.charId);
    return !!(ch && ch.mine);
  }
  function conditionChipsHtml(t) {
    const active = t.conditions || [];
    const editable = canEditConditions(t);
    const desc = (typeof RULES !== 'undefined' && RULES.CONDITIONS) || {};
    const rounds = t.conditionRounds || {};
    const chips = Object.keys(CONDITION_ICONS).map(name =>
      `<button class="small${active.includes(name) ? '' : ' ghost'}" ${editable ? '' : 'disabled'}
        title="${esc(desc[name] || name)}" onclick="mapToggleCondition('${name}')">${CONDITION_ICONS[name]} ${name}${rounds[name] ? ' ⏳' + rounds[name] : ''}</button>`).join('');
    return `<div style="margin-top:8px"><span class="muted">Condições${editable ? '' : ' (só o mestre ou o dono do token marca)'}</span>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${chips}</div>
      ${editable ? `<div class="row" style="margin-top:6px;flex-wrap:wrap">
        <label style="margin:0">Duração ao aplicar
          <input type="number" min="0" max="100" value="${M.condRounds || 0}" style="width:64px"
            onchange="mapCondRounds(this.value)"> rodadas (0 = até tirar na mão)</label>
        ${M.isOwner ? '<button class="small ghost" onclick="mapConditionsTick()">⏭ Avançar 1 rodada (condições)</button>' : ''}
      </div>
      <p class="muted" style="margin:4px 0 0">Com duração, a condição expira sozinha quando a rodada
        da iniciativa vira (ou no botão acima).</p>` : ''}</div>`;
  }
  // ---------- visão/luz/defesa + ataque mirado (painel do token) ----------
  function isMyToken(t) {
    if (!t) return false;
    if (t.ownerId != null && myId() != null && String(t.ownerId) === String(myId())) return true;
    if (t.charId != null && myCharIds().map(String).includes(String(t.charId))) return true;
    const ch = t.charId != null && M.characters.find(c => c.id === t.charId);
    return !!(ch && ch.mine);
  }
  // Ataques da ficha ligada ao token, quando a ficha está na minha conta
  // (personagem meu ou NPC do mestre). Token de outro jogador/monstro:
  // sem ficha aqui, o ataque vai no manual.
  function sheetAttacks(t) {
    const sheetId = t && (t.charId != null ? t.charId : t.npcSheetId);
    if (sheetId == null || typeof characters === 'undefined') return [];
    const ch = (characters || []).find(c => c.id === sheetId);
    return (ch && ch.attacks) || [];
  }
  function visionDefenseHtml(t) {
    // CA/resistência de monstro não vaza: só quem pode editar o token vê.
    if (!canEditConditions(t)) return '';
    const list = a => esc((a || []).join(', '));
    const typeField = (id, label, val, ph) =>
      `<label style="margin:0;flex:1;min-width:150px">${label}
        <input id="${id}" value="${list(val)}" placeholder="${ph}" style="width:100%"></label>`;
    return `<div style="margin-top:10px;border-top:2px dashed var(--ink);padding-top:8px">
      <div class="map-panel-title">👁 Visão, luz e defesa</div>
      <div class="row" style="flex-wrap:wrap">
        <label style="margin:0">Visão <input id="mtVision" type="number" min="0" max="60" step="1"
          value="${+t.vision || 0}" style="width:64px"> quad.</label>
        <label style="margin:0">Luz <input id="mtLight" type="number" min="0" max="60" step="1"
          value="${+t.light || 0}" style="width:64px"> quad.</label>
        <label style="margin:0">CA <input id="mtAc" type="number" min="0" max="40" step="1"
          value="${t.ac == null ? '' : t.ac}" placeholder="—" style="width:64px"></label>
      </div>
      <div class="row" style="margin-top:6px;flex-wrap:wrap">
        ${typeField('mtRes', 'Resistências', t.resistances, 'ex.: fogo, frio')}
        ${typeField('mtVul', 'Vulnerabilidades', t.vulnerabilities, 'ex.: radiante')}
        ${typeField('mtImm', 'Imunidades', t.immunities, 'ex.: veneno')}
      </div>
      <p class="muted" style="margin:6px 0 0">Visão/luz em quadrados (0 = nenhuma; ex.: visão no escuro 12, tocha luz 6).
        Tipos de dano separados por vírgula. Toque em <b>Salvar</b> pra aplicar.</p>
    </div>`;
  }
  // Alvo do ataque: o alvo marcado 🎯 meu, senão o token selecionado.
  function attackTarget(sel) {
    const mine = M.targets.find(tg => tg.userId === myId());
    const marked = mine && M.tokens.find(t => t.id === mine.tokenId);
    return marked || sel || null;
  }
  function attackResultHtml() {
    const r = M.atk.result;
    if (!r) return M.atk.error
      ? `<p style="margin:8px 0 0"><b>⚠ ${esc(M.atk.error)}</b></p>` : '';
    const head = r.crit ? '💥 CRÍTICO!' : r.fumble ? '💀 Falha crítica!'
      : r.hit ? '✅ Acertou!' : '❌ Errou';
    let lines = `<b>${head}</b> ${esc(r.attackerName || '')} · ${esc(r.label || 'Ataque')} → ${esc(r.targetName || '')}` +
      `<br>Ataque <b>${r.attackTotal}</b> vs CA <b>${r.targetAc == null ? '—' : r.targetAc}</b>`;
    if (r.hit) {
      lines += `<br>Dano aplicado: <b>${r.damage}</b>` +
        (r.damageRaw != null && r.damageRaw !== r.damage
          ? ` (rolado ${r.damageRaw}${r.mitigation ? ', ' + esc(r.mitigation) : ''})`
          : (r.mitigation ? ` (${esc(r.mitigation)})` : '')) +
        (r.targetHp != null
          ? ` · PV do alvo: <b>${r.targetHp}${r.targetHpMax != null ? '/' + r.targetHpMax : ''}</b>` : '');
    }
    if (r.concentrationDc != null) {
      lines += `<br>🧠 CD de concentração: <b>${r.concentrationDc}</b>`;
    }
    if (r.detail) lines += `<br><span class="muted">${esc(r.detail)}</span>`;
    return `<div role="status" style="margin-top:8px;border:3px solid var(--ink);border-radius:8px;
      background:var(--yellow-soft);color:var(--ink);padding:8px 10px">${lines}</div>`;
  }
  function attackHtml(sel) {
    const target = attackTarget(sel);
    if (!target) return '';
    const attackers = M.tokens.filter(t => t.id !== target.id && (M.isOwner || isMyToken(t)));
    const head = `<div style="margin-top:10px;border-top:2px dashed var(--ink);padding-top:8px">
      <div class="map-panel-title">⚔ Ataque mirado</div>`;
    if (!attackers.length) {
      return head + `<p class="muted" style="margin:0">Sem token seu pra atacar com ele.
        Adicione seu personagem ao mapa (ou marque outro token como alvo 🎯).</p></div>`;
    }
    const attacker = attackers.find(t => t.id === M.atk.attackerId) ||
      attackers.find(isMyToken) || attackers[0];
    M.atk.attackerId = attacker.id;
    const attacks = sheetAttacks(attacker);
    let weaponIdx = M.atk.weaponIdx;
    if (weaponIdx !== 'manual' && !attacks[+weaponIdx]) {
      weaponIdx = attacks.length ? '0' : 'manual';
    }
    M.atk.weaponIdx = weaponIdx;
    const weapon = weaponIdx === 'manual' ? null : attacks[+weaponIdx];
    const modes = [['normal', 'Normal'], ['adv', 'Vantagem'], ['dis', 'Desvantagem']]
      .map(([m, label]) => `<button class="small${M.atk.mode === m ? '' : ' ghost'}"
        aria-pressed="${M.atk.mode === m}" onclick="mapAtkMode('${m}')">${label}</button>`).join(' ');
    const manual = weapon ? '' : `
      <div class="row" style="margin-top:6px;flex-wrap:wrap">
        <label style="margin:0;flex:2;min-width:130px">Nome
          <input value="${esc(M.atk.label)}" placeholder="ex.: Espada longa" style="width:100%"
            oninput="mapAtkField('label',this.value)"></label>
        <label style="margin:0">Bônus
          <input type="number" value="${esc(M.atk.bonus)}" placeholder="+5" style="width:70px"
            oninput="mapAtkField('bonus',this.value)"></label>
        <label style="margin:0;flex:1;min-width:100px">Dano
          <input value="${esc(M.atk.damage)}" placeholder="ex.: 1d8+3" style="width:100%"
            oninput="mapAtkField('damage',this.value)"></label>
        <label style="margin:0;flex:1;min-width:110px">Tipo
          <input value="${esc(M.atk.damageType)}" placeholder="ex.: cortante" list="mtDamageTypes" style="width:100%"
            oninput="mapAtkField('damageType',this.value)"></label>
        <datalist id="mtDamageTypes">${DAMAGE_TYPES.map(d => `<option value="${d}">`).join('')}</datalist>
      </div>`;
    return head + `
      <p class="muted" style="margin:0">Alvo: <b>${esc(target.name)}</b>${target.id === sel.id ? '' : ' (seu alvo marcado 🎯)'}.
        O servidor rola, aplica o PV e posta no feed.</p>
      <div class="row" style="margin-top:6px;flex-wrap:wrap">
        <label style="margin:0;flex:1;min-width:140px">Atacante
          <select style="width:100%" onchange="mapAtkAttacker(this.value)">
            ${attackers.map(t => `<option value="${esc(t.id)}" ${t.id === attacker.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
          </select></label>
        <label style="margin:0;flex:1;min-width:160px">Arma/ataque
          <select style="width:100%" onchange="mapAtkWeapon(this.value)">
            ${attacks.map((a, i) => `<option value="${i}" ${weaponIdx === String(i) ? 'selected' : ''}>${esc(a.name)} ${(+a.bonus || 0) >= 0 ? '+' : ''}${+a.bonus || 0} · ${esc(a.damage || '')}${a.damageType ? ' ' + esc(a.damageType) : ''}</option>`).join('')}
            <option value="manual" ${weaponIdx === 'manual' ? 'selected' : ''}>✏️ Manual…</option>
          </select></label>
      </div>
      ${weapon ? '' : (attacks.length ? '' :
        '<p class="muted" style="margin:6px 0 0">Sem ataques da ficha deste token aqui — preencha no manual.</p>')}
      ${manual}
      <div class="row" style="margin-top:8px;flex-wrap:wrap">${modes}
        <button class="small" onclick="mapAttack()" ${M.atk.busy ? 'disabled' : ''}>
          ${M.atk.busy ? 'Rolando…' : '⚔ Atacar ' + esc(target.name)}</button>
      </div>
      ${attackResultHtml()}
    </div>`;
  }
  // Resistência em massa na área do modelo selecionado (só mestre):
  // servidor rola cada token contra a CD e aplica metade/inteiro.
  function massSaveHtml(tpl) {
    const inside = M.tokens.filter(t => pointInTemplate(tpl, t.x, t.y, M.grid.cell));
    const m = M.mass;
    const attrs = [['str', 'FOR'], ['dex', 'DES'], ['con', 'CON'],
      ['int', 'INT'], ['wis', 'SAB'], ['cha', 'CAR']];
    let result = '';
    if (m.error) result = `<p style="margin:8px 0 0"><b>⚠ ${esc(m.error)}</b></p>`;
    else if (m.result) {
      result = `<div role="status" style="margin-top:8px;border:3px solid var(--ink);
        border-radius:8px;background:var(--yellow-soft);color:var(--ink);padding:8px 10px">
        <b>${esc(m.result.label)}</b> · CD ${m.result.dc} ${esc(m.result.attr.toUpperCase())}
        · dano rolado <b>${m.result.damageRolled}</b> (${esc(m.result.damageDetail)})<br>` +
        m.result.rows.map(r => `${r.success ? '✅' : '❌'} <b>${esc(r.name)}</b>
          d20 [${r.die}]${r.bonus >= 0 ? '+' : ''}${r.bonus} = ${r.total} ·
          dano <b>${r.damage}</b>${r.mitigation ? ' (' + esc(r.mitigation) + ')' : ''}
          ${r.hp != null ? '· PV ' + r.hp + (r.hpMax != null ? '/' + r.hpMax : '') : ''}`)
          .join('<br>') + '</div>';
    }
    return `<div style="margin-top:10px;border-top:2px dashed var(--ink);padding-top:8px">
      <div class="map-panel-title">💥 Resistência em massa nesta área</div>
      <p class="muted" style="margin:0">${inside.length} token(s) dentro:
        ${inside.length ? inside.map(t => esc(t.name)).join(', ') : 'nenhum — mova o modelo sobre os tokens'}.</p>
      <div class="row" style="margin-top:6px;flex-wrap:wrap">
        <label style="margin:0;flex:1;min-width:120px">Nome
          <input value="${esc(m.label)}" placeholder="ex.: Bola de Fogo" style="width:100%"
            oninput="mapMassField('label',this.value)"></label>
        <label style="margin:0">CD <input type="number" min="1" max="40" value="${m.dc}"
          style="width:64px" oninput="mapMassField('dc',this.value)"></label>
        <label style="margin:0">Atributo <select onchange="mapMassField('attr',this.value)">
          ${attrs.map(([v, l]) => `<option value="${v}" ${m.attr === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
        <label style="margin:0">Dano <input value="${esc(m.damage)}" placeholder="8d6"
          style="width:76px" oninput="mapMassField('damage',this.value)"></label>
        <label style="margin:0">Tipo <input value="${esc(m.damageType)}" placeholder="fogo"
          list="mtDamageTypes" style="width:90px" oninput="mapMassField('damageType',this.value)"></label>
        <label style="margin:0">No sucesso <select onchange="mapMassField('onSuccess',this.value)">
          <option value="half" ${m.onSuccess === 'half' ? 'selected' : ''}>metade</option>
          <option value="none" ${m.onSuccess === 'none' ? 'selected' : ''}>nada</option>
          </select></label>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="small" onclick="mapMassSave()" ${m.busy || !inside.length ? 'disabled' : ''}>
          ${m.busy ? 'Rolando…' : '🎲 Rolar resistência de todos'}</button>
        <span class="muted">bônus da ficha/token; PV aplicado na hora</span>
      </div>${result}</div>`;
  }
  function templateAt(w) {
    for (let i = M.templates.length - 1; i >= 0; i--) {
      if (pointInTemplate(M.templates[i], w, M.grid.cell, 12 / M.view.scale)) return M.templates[i];
    }
    return null;
  }
  window.mapClosePanel = () => {
    if (M.panel) { M.panel = ''; renderPanel(); return; } // botão reabre
    const sel = M.tokens.find(t => t.id === M.selectedId);
    M.panelDismissed = panelKey(sel);
    if (panelEl) panelEl.classList.add('hidden');
  };
  function colorSwatches(current, fn) {
    return COLORS.map(c => `<button class="map-swatch${c === current ? ' on' : ''}" style="background:${c}" onclick="${fn}('${c}')" aria-label="cor ${c}"></button>`).join('');
  }
  window.mapSetColor = c => { M.color = c; renderPanel(); };
  window.mapSetFogMode = m => { M.fogMode = m; renderPanel(); };
  function renderPanel() {
    if (!panelEl) return;
    let html = '';
    const sel = M.tokens.find(t => t.id === M.selectedId);
    if (M.panel === 'ai') {
      if (!M.isOwner) {
        html = '<p class="muted" style="margin:0">Gerar mapa com IA é do mestre.</p>';
      } else {
        const chips = AI_STYLES.map(([id, label]) =>
          `<button class="small${M.ai.style === id ? '' : ' ghost'}" onclick="mapAiStyle('${id}')">${label}</button>`).join(' ');
        html = `<div class="map-panel-title">✨ Gerar mapa com IA — canal ${esc(M.channelName)}</div>
          <div class="row">${chips}</div>
          <div class="row" style="margin-top:8px">
            <input id="maiDesc" placeholder="Descreva em português (ex.: sala do trono com pilares quebrados e um fosso)" value="${esc(M.ai.description)}" style="flex:1">
          </div>
          <div class="row" style="margin-top:8px">
            <button class="small" onclick="mapAiGenerate()" ${M.ai.busy ? 'disabled' : ''}>${M.ai.busy ? 'Gerando… aguarde' : 'Gerar prévia'}</button>
            <span class="muted">vista de cima, grade sutil, sem personagens/texto. Grátis sem chave pode levar ~1 min e sai em até ~768px.</span>
          </div>
          ${M.ai.error ? `<p class="map-ai-error">${esc(M.ai.error)} <button class="small ghost" onclick="mapAiGenerate()">Tentar de novo</button></p>` : ''}
          ${M.ai.preview ? `<div class="map-ai-preview">
            <img src="${esc(M.ai.preview.url)}" alt="Prévia do mapa gerado">
            <div class="row" style="margin-top:8px">
              <button class="small" onclick="mapAiUse()">Usar como mapa deste canal</button>
              ${M.ai.preview.imageId && window.presentButtonHtml ? presentButtonHtml({
                campaignId: M.campaignId, imageId: M.ai.preview.imageId,
                title: M.channelName || 'Mapa gerado', caption: M.ai.description || '',
                label: '📣 Apresentar pra mesa' }) : ''}
              <button class="small ghost" onclick="mapAiGenerate()">Gerar outra</button>
              <span class="muted">${M.ai.preview.w}×${M.ai.preview.h} · ${Math.round(M.ai.preview.bytes / 1024)} KB</span>
            </div></div>` : ''}`;
      }
    } else if (M.panel === 'add') {
      const chars = M.characters.length
        ? M.characters.map(ch => `<button class="small ghost" onclick="mapAddCharToken(${ch.id})">${esc(ch.name)}${ch.mine ? '' : ' (' + nickHtml(ch.ownerName || '', ch.ownerNickStyle) + ')'}</button>`).join(' ')
        : '<span class="muted">Nenhum personagem ligado a esta campanha.</span>';
      html = `<div class="map-panel-title">Adicionar token</div>
        <div class="row">${chars}</div>
        <div class="row" style="margin-top:8px">
          <input id="mtName" placeholder="Token livre (ex.: Goblin)" style="flex:2">
          <select id="mtSize" style="flex:1"><option value="1">1×1</option><option value="2">2×2</option><option value="3">3×3</option></select>
          <input id="mtHp" type="number" placeholder="PV" style="flex:1">
        </div>
        <div class="row" style="margin-top:8px">${colorSwatches(M.color, 'mapSetColor')}
          <button class="small" onclick="mapAddFreeToken()">Adicionar</button></div>
        ${M.isOwner ? '' : '<p class="muted">Jogador adiciona o token do próprio personagem; tokens livres são do mestre.</p>'}`;
    } else if (M.panel === 'settings') {
      html = `<div class="map-panel-title">Grade e mapa</div>
        <div class="row">
          <label style="margin:0">Célula <input id="mgCell" type="range" min="30" max="140" step="2" value="${M.grid.cell}" style="width:130px" ${M.isOwner ? '' : 'disabled'}> <b id="mgCellVal">${M.grid.cell}</b>px</label>
          <label style="margin:0"><input type="checkbox" id="mgOn" style="width:auto" ${M.grid.on ? 'checked' : ''} ${M.isOwner ? '' : 'disabled'}> grade</label>
          <label style="margin:0"><input type="checkbox" id="mgSnap" style="width:auto" ${M.snap ? 'checked' : ''}> encaixar na grade</label>
        </div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap">
          ${M.isOwner
            ? `<button class="small${M.dynamicLight ? '' : ' ghost'}" aria-pressed="${M.dynamicLight}"
                onclick="mapToggleDynamicLight()">💡 Iluminação dinâmica: ${M.dynamicLight ? 'ligada' : 'desligada'}</button>
               <span class="muted">jogador só enxerga na visão do token dele + luzes do mapa; você vê tudo com véu leve.
               Defina visão/luz no painel de cada token (ex.: visão 12, tocha luz 6) antes de ligar.</span>`
            : `<span class="muted">💡 Iluminação dinâmica ${M.dynamicLight
                ? 'ligada — você enxerga na visão do seu token e nas luzes do mapa'
                : 'desligada'} (quem liga é o mestre).</span>`}
        </div>
        ${M.isOwner ? `<div class="row" style="margin-top:8px;flex-wrap:wrap">
          <label style="margin:0">Forma <select onchange="mapGridShape(this.value)">
            <option value="square" ${M.grid.shape !== 'hex' ? 'selected' : ''}>Quadrada</option>
            <option value="hex" ${M.grid.shape === 'hex' ? 'selected' : ''}>Hexagonal</option></select></label>
          <label style="margin:0">Clima <select onchange="mapWeather(this.value)">
            ${[['', 'Nenhum'], ['chuva', '🌧 Chuva'], ['neve', '❄️ Neve'],
              ['nevoa', '🌫 Névoa'], ['brasas', '🔥 Brasas'], ['vagalumes', '✨ Vagalumes']]
              .map(([v, l]) => `<option value="${v}" ${M.weather === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select></label>
          <label style="margin:0">Offset X <input id="mgOffX" type="number" value="${M.grid.offsetX || 0}" style="width:64px"></label>
          <label style="margin:0">Y <input id="mgOffY" type="number" value="${M.grid.offsetY || 0}" style="width:64px"></label>
          <button class="small ghost" onclick="mapGridOffset()">Aplicar offset</button>
        </div>
        <div style="margin-top:8px;border-top:2px dashed var(--ink);padding-top:8px">
          <div class="map-panel-title">🎯 Alinhar grade à imagem</div>
          <div class="row" style="flex-wrap:wrap">
            <label style="margin:0">Colunas <input id="mgCols" type="number" min="1" max="500" value="30" style="width:70px"></label>
            <label style="margin:0">Linhas <input id="mgRows" type="number" min="1" max="500" value="20" style="width:70px"></label>
            <button class="small" onclick="mapAlignGrid()" ${M.image ? '' : 'disabled'}>Alinhar pela imagem</button>
          </div>
          <div class="row" style="margin-top:6px;flex-wrap:wrap">
            <label style="margin:0">Quadrados entre 2 pontos
              <input id="mgAlignSquares" type="number" min="1" max="500" value="10" style="width:70px"></label>
            <button class="small ghost" onclick="mapAlignPick()">${M.alignPick ? 'Toque no 2º ponto…' : '📍 Marcar 2 pontos no mapa'}</button>
          </div>
          <p class="muted" style="margin:6px 0 0">Informe quantos quadrados a imagem tem, ou toque em dois
            cantos conhecidos da grade desenhada na imagem. Célula e offset são calculados e salvos.</p>
        </div>` : ''}
        ${M.isOwner ? `<div class="row" style="margin-top:8px">
          <label class="btnlike" style="cursor:pointer;margin:0">🖼 ${M.image ? 'Trocar' : 'Importar'} imagem do mapa<input id="mgFile" type="file" accept="image/*" class="hidden"></label>
          ${M.image ? '<button class="small ghost" onclick="mapRemoveImage()">Remover imagem</button>' : ''}
          ${M.image && M.image.id && window.presentButtonHtml ? presentButtonHtml({
            campaignId: M.campaignId, imageId: M.image.id,
            title: M.channelName || 'Mapa',
            caption: 'Imagem do canal ' + (M.channelName || '') + '.',
            label: '📣 Apresentar imagem pra mesa' }) : ''}
          <span class="muted">a imagem é comprimida no celular (máx. 2048px) antes de enviar</span></div>`
        : '<p class="muted">Grade e imagem são do mestre; o encaixe é preferência sua.</p>'}`;
    } else if (M.tool === 'area') {
      const tpl = M.templates.find(t => t.id === M.selectedTemplateId) || null;
      const cur = tpl || { kind: M.tplKind, size: M.tplSize, width: M.tplWidth,
        height: M.tplHeight, label: M.tplLabel, color: M.color, angle: M.tplAngle };
      const def = TEMPLATE_DEFS[cur.kind];
      const editable = !tpl || canEditTemplate(tpl);
      const kinds = Object.keys(TEMPLATE_DEFS).map(k =>
        `<button class="small${cur.kind === k ? '' : ' ghost'}" onclick="mapTplKind('${k}')">${TEMPLATE_DEFS[k].icon} ${TEMPLATE_DEFS[k].label}</button>`).join(' ');
      const numField = (field, label, val, max) =>
        `<label style="margin:0">${label} <input type="number" min="0.5" max="${max}" step="0.5" value="${val}"
          style="width:64px" ${editable ? '' : 'disabled'}
          oninput="document.getElementById('mtpl-${field}-m').textContent='= '+(this.value*1.5).toString().replace('.',',')+' m'"
          onchange="mapTplField('${field}',this.value)"> quad.
          <span class="muted" id="mtpl-${field}-m">= ${fmtNum(val * 1.5)} m</span></label>`;
      html = `<div class="row" style="flex-wrap:wrap">${kinds}</div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap">
          ${numField('size', def.sizeName, cur.size, 40)}
          ${cur.kind === 'line' ? numField('width', 'largura', cur.width || 1, 10) : ''}
          ${cur.kind === 'cylinder' ? numField('height', 'altura', cur.height || 8, 40) : ''}
          <input placeholder="Nome (ex.: Bola de Fogo)" value="${esc(cur.label || '')}" maxlength="40"
            style="flex:1;min-width:130px" ${editable ? '' : 'disabled'} onchange="mapTplField('label',this.value)">
        </div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap">${colorSwatches(cur.color, 'mapTplColor')}
          ${cur.kind !== 'sphere' && cur.kind !== 'cylinder' && editable
            ? `<button class="small ghost" onclick="mapTplRotate(-15)">⟲ 15°</button>
               <button class="small ghost" onclick="mapTplRotate(15)">⟳ 15°</button>` : ''}
          ${tpl
            ? (editable ? '<button class="small ghost" onclick="mapTplDelete()">Apagar modelo</button>' : '')
            : '<button class="small" onclick="mapTplPlaceCenter()">Colocar no centro</button>'}
          <button class="small ghost" onclick="mapTplClear(false)">Apagar meus modelos</button>
          ${M.isOwner ? '<button class="small ghost" onclick="mapTplClear(true)">Apagar todos</button>' : ''}
        </div>
        ${M.isOwner && tpl ? massSaveHtml(tpl) : ''}
        <p class="muted" style="margin:6px 0 0">${tpl
          ? (editable ? 'Arraste o modelo pra mover' + (cur.kind === 'sphere' || cur.kind === 'cylinder' ? '.' : '; arraste a alça ↻ pra girar.')
            : 'Modelo de outro jogador — só ele ou o mestre mexe/apaga. Toque numa área vazia pra colocar o seu.')
          : 'Toque no mapa pra colocar o modelo (1 quadrado = 1,5 m); depois arraste pra mover' +
            (cur.kind === 'sphere' || cur.kind === 'cylinder' ? '.' : ' e use a alça ↻ pra girar.')}</p>`;
    } else if (sel && (M.tool === 'token' || M.tool === 'hand')) {
      html = `<div class="map-panel-title">${esc(sel.name)}${sel.locked ? ' · travado' : ''}${sel.hidden ? ' · oculto' : ''}</div>
        <div class="row">
          <input id="mtEditName" value="${esc(sel.name)}" style="flex:2">
          <select id="mtEditSize" style="flex:1">${[1, 2, 3].map(n => `<option value="${n}" ${sel.size === n ? 'selected' : ''}>${n}×${n}</option>`).join('')}</select>
          <label style="margin:0">PV <input id="mtEditHp" type="number" value="${sel.hp == null ? '' : sel.hp}" style="width:64px"> /
          <input id="mtEditHpMax" type="number" value="${sel.hpMax == null ? '' : sel.hpMax}" style="width:64px"></label>
        </div>
        ${visionDefenseHtml(sel)}
        <div class="row" style="margin-top:8px">${colorSwatches(sel.color, 'mapTokenColor')}
          <button class="small" onclick="mapOpenTokenSheet('${sel.id}')">📋 Abrir ficha</button>
          ${window.presentButtonHtml && sel.charId &&
            (M.isOwner || (M.characters.find(c => c.id === sel.charId) || {}).mine)
            ? presentButtonHtml({ campaignId: M.campaignId, characterId: sel.charId,
                title: sel.name, label: '📣 Apresentar' })
            : window.presentButtonHtml && sel.imageId &&
              (M.isOwner || sel.ownerId === myId())
              ? presentButtonHtml({ campaignId: M.campaignId, imageId: sel.imageId,
                  title: sel.name, label: '📣 Apresentar' }) : ''}
          <button class="small ghost" onclick="mapSetTarget('${sel.id}')">🎯 Mirar neste</button>
          <button class="small" onclick="mapSaveToken()">Salvar</button>
          ${M.isOwner && (sel.monsterEn || sel.npcId) ? `<button class="small ghost" onclick="mapToggleTokenRevealed('${sel.id}')">${sel.revealed ? '🙈 Esconder ficha' : '👁 Revelar ficha'}</button>` : ''}
          ${M.isOwner ? `<button class="small ghost" onclick="mapToggleTokenFlag('locked')">${sel.locked ? 'Destravar' : 'Travar'}</button>
          <button class="small ghost" onclick="mapToggleTokenFlag('hidden')">${sel.hidden ? 'Mostrar' : 'Esconder'}</button>` : ''}
          <button class="small ghost" onclick="mapDeleteToken()">Apagar</button></div>
        ${conditionChipsHtml(sel)}
        ${attackHtml(sel)}
        ${M.isOwner && sel.monsterEn ? `<div class="row" style="margin-top:8px">
          <label class="btnlike small" style="cursor:pointer;margin:0">🖼 ${sel.imageId ? 'Trocar imagem do monstro' : 'Enviar imagem do monstro'}<input type="file" accept="image/*" class="hidden" onchange="mapMonsterImage('${sel.id}', this)"></label>
          ${sel.imageId ? `<button class="small ghost" onclick="mapMonsterImageRemove('${sel.id}')">Remover imagem</button>` : ''}
          <span class="muted">vale pra todos os tokens deste monstro e pro bestiário</span></div>` : ''}`;
    } else if (M.tool === 'pin') {
      const pin = M.pins.find(p => p.id === M.selectedPinId);
      html = M.isOwner
        ? `<p class="muted" style="margin:0">Toque no mapa pra colocar um pin ligado a tópico do mundo,
            NPC, handout ou texto. Toque num pin pra abrir/editar. Pin oculto só você vê.</p>
          <div class="row" style="margin-top:8px;flex-wrap:wrap">
            <span class="muted">${M.pins.length} pin(s) neste canal</span>
            ${pin ? `<button class="small ghost" onclick="mapPinEdit('${pin.id}')">✏️ Editar “${esc(pin.title)}”</button>
              <button class="small ghost" onclick="mapPinToggleHidden('${pin.id}')">${pin.hidden ? '👁 Mostrar' : '🙈 Ocultar'}</button>
              <button class="small ghost" onclick="mapPinDelete('${pin.id}')">Apagar pin</button>` : ''}
          </div>`
        : '<p class="muted" style="margin:0">Toque num pin 📌 pra ver o que o mestre marcou aqui.</p>';
    } else if (M.tool === 'wall') {
      html = M.isOwner
        ? `<div class="row" style="flex-wrap:wrap">
            ${[['wall', '🧱 Parede'], ['door', '🚪 Porta'], ['window', '🪟 Janela']]
              .map(([k, l]) => `<button class="small${!M.roofMode && M.wallKind === k ? '' : ' ghost'}"
                onclick="mapWallKind('${k}')">${l}</button>`).join('')}
            <button class="small${M.roofMode ? '' : ' ghost'}" onclick="mapRoofMode()">🏠 Telhado</button>
            <label style="margin:0;font-weight:normal"><input type="checkbox" style="width:auto"
              ${M.wallSecret ? 'checked' : ''} onchange="mapWallSecret(this.checked)"> secreta (só você vê)</label>
          </div>
          <div class="row" style="margin-top:8px;flex-wrap:wrap">
            <span class="muted">${M.walls.length} parede(s) · ${M.roofs.length} telhado(s)</span>
            <button class="small ghost" onclick="mapWallsClear()">Apagar paredes</button>
            <button class="small ghost" onclick="mapRoofsClear()">Apagar telhados</button>
          </div>
          <p class="muted" style="margin:6px 0 0">${M.roofMode
            ? 'Arraste um retângulo: o telhado cobre o mapa e some pro jogador com token dentro.'
            : 'Arraste pra desenhar o segmento (encaixa na grade). Com a iluminação dinâmica ligada, ' +
              'parede e porta fechada bloqueiam a visão; janela não. Toque numa porta pra abrir/fechar.'}</p>`
        : '<p class="muted" style="margin:0">Toque numa porta 🚪 pra abrir/fechar. Paredes são do mestre.</p>';
    } else if (M.tool === 'fog') {
      html = M.isOwner
        ? `<div class="row"><button class="small${M.fogMode === 'cover' ? '' : ' ghost'}" onclick="mapSetFogMode('cover')">Cobrir</button>
           <button class="small${M.fogMode === 'reveal' ? '' : ' ghost'}" onclick="mapSetFogMode('reveal')">Revelar</button>
           <button class="small ghost" onclick="mapClearFog()">Limpar névoa</button>
           <span class="muted">arraste um retângulo no mapa</span></div>`
        : '<p class="muted" style="margin:0">A névoa é controlada pelo mestre.</p>';
    } else if (M.tool === 'draw') {
      html = `<div class="row">${colorSwatches(M.color, 'mapSetColor')}
        <button class="small ghost" onclick="mapClearStrokes(false)">Apagar meus desenhos</button>
        ${M.isOwner ? '<button class="small ghost" onclick="mapClearStrokes(true)">Apagar todos</button>' : ''}</div>`;
    } else if (M.tool === 'measure') {
      const pts = M.measure && M.measure.points ? M.measure.points : [];
      const info = pts.length > 1 ? measurePathInfo(pts, M.grid.cell) : null;
      html = `<p class="muted" style="margin:0">Toque ou arraste pra marcar o caminho, ponto a ponto (curva em L conta certo). 1 quadrado = 1,5 m.</p>
        <div class="row" style="margin-top:8px;flex-wrap:wrap">
          <label style="margin:0;font-weight:normal"><input type="checkbox" style="width:auto" ${M.measureDifficult ? 'checked' : ''}
            onchange="mapMeasureDifficult(this.checked)"> próximo trecho em terreno difícil (custa o dobro)</label>
          <label style="margin:0">Deslocamento <input type="number" min="1" max="60" step="1.5" value="${M.measureSpeed}"
            style="width:70px" onchange="mapMeasureSpeed(this.value)"> m</label>
          <button class="small ghost" onclick="mapMeasureUndo()" ${pts.length ? '' : 'disabled'}>Desfazer ponto</button>
          <button class="small ghost" onclick="mapMeasureFinish()" ${pts.length > 1 ? '' : 'disabled'}>Terminar caminho</button>
          <button class="small ghost" onclick="mapMeasureClear()" ${pts.length ? '' : 'disabled'}>Limpar</button>
        </div>
        ${info ? `<p style="margin:8px 0 0"><b>${esc(info.label)}</b>${info.costMeters > M.measureSpeed ? ' · <b>passa do deslocamento</b>' : ' · dentro do deslocamento'}</p>` : ''}`;
    } else if (M.tool === 'target') {
      const mine = M.targets.find(tg => tg.userId === myId());
      const mineToken = mine && M.tokens.find(t => t.id === mine.tokenId);
      html = `<p class="muted" style="margin:0">Toque num token pra marcar seu alvo 🎯 — todo mundo vê quem está mirando em quem. Toque em área vazia pra tirar.</p>
        ${mineToken ? `<p style="margin:8px 0 0">Seu alvo: <b>${esc(mineToken.name)}</b></p>` : ''}
        <div class="row" style="margin-top:8px;flex-wrap:wrap">${colorSwatches(M.color, 'mapSetColor')}
          <button class="small ghost" onclick="mapClearTarget(false)">Tirar meu alvo</button>
          ${M.isOwner ? '<button class="small ghost" onclick="mapClearTarget(true)">Tirar todos os alvos</button>' : ''}
        </div>
        ${M.targets.length ? '<p class="muted" style="margin:8px 0 0">' + M.targets.map(tg => {
          const t = M.tokens.find(x => x.id === tg.tokenId);
          return esc(tg.username) + ' → ' + esc(t ? t.name : '?');
        }).join(' · ') + '</p>' : ''}`;
    } else if (M.tool === 'ping') {
      html = '<p class="muted" style="margin:0">Toque no mapa para apontar — todo mundo vê.</p>';
    } else if (M.tool === 'text') {
      html = '<p class="muted" style="margin:0">Toque no mapa para escrever uma nota. Toque numa nota para apagar.</p>';
    }
    if (html && M.panelDismissed === panelKey(sel)) html = '';
    if (html) {
      const titles = { ai: '✨ Mapa IA', add: '♟ Novo token', settings: '⚙️ Grade e mapa',
        fog: '🌫 Névoa', draw: '✏️ Desenhar', measure: '📏 Medir', area: '📐 Modelo de área',
        ping: '📍 Ponteiro', text: '💬 Texto', target: '🎯 Alvo',
        pin: '📌 Pins', wall: '🧱 Paredes e telhado' };
      const selTpl = M.tool === 'area' && M.templates.find(t => t.id === M.selectedTemplateId);
      const title = M.panel ? (titles[M.panel] || 'Mapa')
        : selTpl ? '📐 ' + templateLabel(selTpl)
        : (sel && (M.tool === 'token' || M.tool === 'hand') ? '♟ ' + sel.name : (titles[M.tool] || 'Mapa'));
      html = `<div class="map-panel-head"><span aria-hidden="true">⠿</span>
        <span class="map-panel-title">${esc(title)}</span>
        <button type="button" class="map-panel-close" onclick="mapClosePanel()" aria-label="Fechar">✕</button></div>` + html;
    }
    panelEl.innerHTML = html;
    panelEl.classList.toggle('hidden', !html);
    if (html) { applyPopupPos(panelEl, 'panelPos'); makePopupDraggable(panelEl, panelEl.querySelector('.map-panel-head'), 'panelPos'); }
    const cellInput = panelEl.querySelector('#mgCell');
    if (cellInput) {
      cellInput.oninput = () => { panelEl.querySelector('#mgCellVal').textContent = cellInput.value; M.grid.cell = +cellInput.value; requestDraw(); };
      cellInput.onchange = () => queueOp({ type: 'grid.set', cell: +cellInput.value, on: M.grid.on });
    }
    const onInput = panelEl.querySelector('#mgOn');
    if (onInput) onInput.onchange = () => { M.grid.on = onInput.checked; queueOp({ type: 'grid.set', cell: M.grid.cell, on: M.grid.on }); requestDraw(); };
    const snapInput = panelEl.querySelector('#mgSnap');
    if (snapInput) snapInput.onchange = () => { M.snap = snapInput.checked; };
    const fileInput = panelEl.querySelector('#mgFile');
    if (fileInput) fileInput.onchange = () => { if (fileInput.files[0]) uploadMapImage(fileInput.files[0]); };
  }

  function centerWorld() { return screenToWorld(M.view.w / 2, M.view.h / 2); }
  window.mapAddCharToken = charId => {
    const ch = M.characters.find(c => c.id === charId);
    if (!ch) return;
    const p = snapPos(centerWorld(), 1);
    const token = {
      id: uid('t'), name: ch.name, x: p.x, y: p.y, size: 1,
      color: COLORS[Math.abs(charId) % COLORS.length], charId,
      hp: ch.hpCurrent, hpMax: ch.hpMax, hidden: false, locked: false,
      // Visão padrão generosa pra iluminação dinâmica não nascer cega;
      // ajusta no painel do token (0 = sem visão própria).
      vision: 12, light: 0, ac: null,
      resistances: [], vulnerabilities: [], immunities: []
    };
    M.tokens.push(token); M.selectedId = token.id; M.panel = '';
    queueOp({ type: 'token.add', token });
    renderPanel(); requestDraw();
  };
  window.mapAddFreeToken = () => {
    const name = (document.getElementById('mtName').value || '').trim() || 'Token';
    const size = +document.getElementById('mtSize').value || 1;
    const hp = document.getElementById('mtHp').value;
    const p = snapPos(centerWorld(), size);
    const token = {
      id: uid('t'), name, x: p.x, y: p.y, size, color: M.color, charId: null,
      hp: hp === '' ? null : +hp, hpMax: hp === '' ? null : +hp, hidden: false, locked: false,
      vision: 0, light: 0, ac: null,
      resistances: [], vulnerabilities: [], immunities: []
    };
    M.tokens.push(token); M.selectedId = token.id; M.panel = '';
    queueOp({ type: 'token.add', token });
    renderPanel(); requestDraw();
  };
  window.mapTokenColor = c => {
    const t = M.tokens.find(x => x.id === M.selectedId);
    if (!t) return;
    t.color = c;
    queueOp({ type: 'token.update', id: t.id, patch: { color: c } });
    renderPanel(); requestDraw();
  };
  window.mapSaveToken = () => {
    const t = M.tokens.find(x => x.id === M.selectedId);
    if (!t) return;
    const hp = document.getElementById('mtEditHp').value;
    const hpMax = document.getElementById('mtEditHpMax').value;
    const patch = {
      name: document.getElementById('mtEditName').value.trim() || t.name,
      size: +document.getElementById('mtEditSize').value || 1,
      hp: hp === '' ? null : +hp, hpMax: hpMax === '' ? null : +hpMax
    };
    // Visão/luz/defesa (só existem no painel de quem pode editar).
    const visionEl = document.getElementById('mtVision');
    if (visionEl) {
      const ac = document.getElementById('mtAc').value;
      patch.vision = clamp(parseFloat(visionEl.value) || 0, 0, 60);
      patch.light = clamp(parseFloat(document.getElementById('mtLight').value) || 0, 0, 60);
      patch.ac = ac === '' ? null : clamp(Math.round(+ac) || 0, 0, 40);
      patch.resistances = parseDamageTypes(document.getElementById('mtRes').value);
      patch.vulnerabilities = parseDamageTypes(document.getElementById('mtVul').value);
      patch.immunities = parseDamageTypes(document.getElementById('mtImm').value);
    }
    Object.assign(t, patch);
    queueOp({ type: 'token.update', id: t.id, patch });
    renderPanel(); requestDraw();
  };
  // ---------- iluminação dinâmica: liga/desliga (só mestre) ----------
  window.mapToggleDynamicLight = () => {
    if (!M.isOwner) return;
    M.dynamicLight = !M.dynamicLight;
    queueOp({ type: 'light.set', on: M.dynamicLight });
    setStatus(M.dynamicLight
      ? '💡 iluminação dinâmica ligada — jogador só vê visão + luzes'
      : '💡 iluminação dinâmica desligada');
    updateChannels({});
    renderPanel(); requestDraw();
  };
  // ---------- ataque mirado ----------
  window.mapAtkAttacker = id => {
    M.atk.attackerId = id; M.atk.weaponIdx = ''; M.atk.result = null; M.atk.error = '';
    renderPanel();
  };
  window.mapAtkWeapon = v => { M.atk.weaponIdx = v; renderPanel(); };
  window.mapAtkMode = m => {
    if (['normal', 'adv', 'dis'].includes(m)) M.atk.mode = m;
    renderPanel();
  };
  window.mapAtkField = (field, value) => {
    if (['label', 'bonus', 'damage', 'damageType'].includes(field)) M.atk[field] = value;
  };
  window.mapAttack = async () => {
    if (M.atk.busy) return;
    const sel = M.tokens.find(t => t.id === M.selectedId);
    const target = attackTarget(sel);
    const attacker = M.tokens.find(t => t.id === M.atk.attackerId);
    if (!target || !attacker || attacker.id === target.id) {
      M.atk.error = 'Escolha um atacante diferente do alvo.';
      renderPanel(); return;
    }
    const attacks = sheetAttacks(attacker);
    const weapon = M.atk.weaponIdx === 'manual' ? null : attacks[+M.atk.weaponIdx];
    const label = (weapon ? weapon.name : M.atk.label || '').trim() || 'Ataque';
    const attackBonus = weapon ? (+weapon.bonus || 0)
      : (parseInt(M.atk.bonus, 10) || 0);
    const damageExpr = (weapon ? weapon.damage : M.atk.damage || '').trim();
    const damageType = (weapon ? weapon.damageType : M.atk.damageType || '')
      .trim().toLowerCase();
    if (!damageExpr) {
      M.atk.error = 'Preencha o dano (ex.: 1d8+3) antes de atacar.';
      renderPanel(); return;
    }
    M.atk.busy = true; M.atk.error = ''; M.atk.result = null;
    renderPanel();
    try {
      const r = await api('/api/combat/attack', {
        campaignId: M.campaignId, channelId: M.channelId,
        attackerTokenId: attacker.id, targetTokenId: target.id,
        label, attackBonus, damageExpr, damageType, mode: M.atk.mode
      });
      M.atk.result = Object.assign({}, r, {
        attackerName: attacker.name, targetName: target.name, label });
      const tt = M.tokens.find(t => t.id === target.id);
      if (tt && r.targetHp != null) {
        tt.hp = r.targetHp;
        if (r.targetHpMax != null) tt.hpMax = r.targetHpMax;
      }
      setStatus(r.crit ? '💥 crítico em ' + target.name
        : r.hit ? '✅ acertou ' + target.name + ' (' + r.damage + ' de dano)'
        : '❌ errou ' + target.name);
      if (window.RollHistory && window.RollHistory.refresh) window.RollHistory.refresh();
      poll(true); // realinha PV/versão com o servidor (resultado fica no painel)
    } catch (e) {
      M.atk.error = e.message || 'Não consegui rolar o ataque.';
    } finally {
      M.atk.busy = false;
      renderPanel(); requestDraw();
    }
  };
  window.mapToggleTokenFlag = flag => {
    const t = M.tokens.find(x => x.id === M.selectedId);
    if (!t) return;
    t[flag] = !t[flag];
    queueOp({ type: 'token.update', id: t.id, patch: { [flag]: t[flag] } });
    renderPanel(); requestDraw();
  };
  window.mapDeleteToken = () => {
    const t = M.tokens.find(x => x.id === M.selectedId);
    if (!t || !confirm('Apagar o token ' + t.name + '?')) return;
    M.tokens = M.tokens.filter(x => x.id !== t.id);
    M.targets = M.targets.filter(tg => tg.tokenId !== t.id);
    M.selectedId = null;
    queueOp({ type: 'token.remove', id: t.id });
    renderPanel(); requestDraw();
  };
  window.mapClearFog = () => {
    if (!confirm('Limpar toda a névoa do mapa?')) return;
    M.fog = [];
    queueOp({ type: 'fog.clear' });
    requestDraw();
  };
  window.mapToggleCondition = name => {
    const t = M.tokens.find(x => x.id === M.selectedId);
    if (!t || !CONDITION_ICONS[name] || !canEditConditions(t)) return;
    const conds = (t.conditions || []).slice();
    const rounds = Object.assign({}, t.conditionRounds || {});
    const i = conds.indexOf(name);
    if (i >= 0) { conds.splice(i, 1); delete rounds[name]; }
    else {
      conds.push(name);
      if (M.condRounds > 0) rounds[name] = M.condRounds;
      else delete rounds[name];
    }
    t.conditions = conds; t.conditionRounds = rounds;
    queueOp({ type: 'token.update', id: t.id,
      patch: { conditions: conds, conditionRounds: rounds } });
    renderPanel(); requestDraw();
  };
  window.mapCondRounds = v => { M.condRounds = clamp(parseInt(v, 10) || 0, 0, 100); };
  window.mapConditionsTick = async () => {
    try {
      const r = await api('/api/campaign-map/ops', { campaignId: M.campaignId,
        channelId: M.channelId, ops: [{ type: 'conditions.tick' }] });
      const expired = (r.results && r.results[0] && r.results[0].expired) || [];
      setStatus(expired.length
        ? '⏳ expirou: ' + expired.map(e => e.condition + ' de ' + e.token).join(', ')
        : '⏭ rodada avançada nas condições');
      poll(true);
    } catch (e) { setStatus(e.message); }
  };
  // ---------- pins / paredes / telhado / clima / grade ----------
  window.mapWeather = v => {
    M.weather = v;
    queueOp({ type: 'weather.set', weather: v });
    renderPanel(); requestDraw();
  };
  window.mapGridShape = v => {
    M.grid.shape = v === 'hex' ? 'hex' : 'square';
    queueOp({ type: 'grid.set', shape: M.grid.shape });
    renderPanel(); requestDraw();
  };
  window.mapGridOffset = () => {
    M.grid.offsetX = parseFloat(document.getElementById('mgOffX').value) || 0;
    M.grid.offsetY = parseFloat(document.getElementById('mgOffY').value) || 0;
    queueOp({ type: 'grid.set', offsetX: M.grid.offsetX, offsetY: M.grid.offsetY });
    requestDraw();
  };
  window.mapAlignGrid = () => {
    if (!M.image) return;
    const cols = parseInt(document.getElementById('mgCols').value, 10) || 30;
    const rows = parseInt(document.getElementById('mgRows').value, 10) || 20;
    const a = alignGrid(M.image.w, M.image.h, cols, rows);
    M.grid.cell = a.cell; M.grid.offsetX = 0; M.grid.offsetY = 0;
    queueOp({ type: 'grid.set', align: { cols, rows } });
    setStatus('🎯 grade alinhada: célula ' + a.cell + 'px (' + cols + '×' + rows + ')');
    renderPanel(); requestDraw();
  };
  window.mapAlignPick = () => {
    M.alignPick = M.alignPick ? null : { squares:
      parseInt((document.getElementById('mgAlignSquares') || {}).value, 10) || 10,
      p1: null };
    M.panel = '';
    setStatus(M.alignPick
      ? '📍 toque no 1º canto conhecido da grade na imagem'
      : 'alinhamento por pontos cancelado');
    renderPanel();
  };
  function pinForm(pin, w) {
    const title = prompt('Título do pin:', pin ? pin.title : '');
    if (!title || !title.trim()) return null;
    const text = prompt('Texto do pin (o que aparece ao clicar):', pin ? pin.text || '' : '');
    if (text === null) return null;
    const link = prompt('Ligar a (opcional): world:ID, npc:ID ou handout:ID — deixe vazio pra só texto:',
      pin ? (pin.worldTopicId ? 'world:' + pin.worldTopicId
        : pin.npcId ? 'npc:' + pin.npcId
        : pin.handoutId ? 'handout:' + pin.handoutId : '') : '');
    if (link === null) return null;
    const out = { title: title.trim().slice(0, 80), text: (text || '').slice(0, 2000),
      worldTopicId: '', npcId: '', handoutId: '' };
    const m = String(link || '').trim().match(/^(world|npc|handout):(.+)$/i);
    if (m) {
      if (m[1].toLowerCase() === 'world') out.worldTopicId = m[2].trim();
      else if (m[1].toLowerCase() === 'npc') out.npcId = m[2].trim();
      else out.handoutId = m[2].trim();
    }
    if (w) { out.x = w.x; out.y = w.y; }
    return out;
  }
  function placePin(w) {
    const data = pinForm(null, w);
    if (!data) return;
    const pin = Object.assign({ id: uid('pin'), icon: '📌', color: M.color,
      hidden: false }, data);
    M.pins.push(pin); M.selectedPinId = pin.id;
    queueOp({ type: 'pin.add', pin });
    renderPanel(); requestDraw();
  }
  window.mapPinEdit = id => {
    const pin = M.pins.find(p => p.id === id);
    if (!pin || !M.isOwner) return;
    const data = pinForm(pin, null);
    if (!data) return;
    Object.assign(pin, data);
    queueOp({ type: 'pin.update', id: pin.id, patch: data });
    renderPanel(); requestDraw();
  };
  window.mapPinToggleHidden = id => {
    const pin = M.pins.find(p => p.id === id);
    if (!pin || !M.isOwner) return;
    pin.hidden = !pin.hidden;
    queueOp({ type: 'pin.update', id: pin.id, patch: { hidden: pin.hidden } });
    setStatus(pin.hidden ? '📌 pin oculto (só você vê)' : '📌 pin visível pra mesa');
    renderPanel(); requestDraw();
  };
  window.mapPinDelete = id => {
    const pin = M.pins.find(p => p.id === id);
    if (!pin || !confirm('Apagar o pin "' + pin.title + '"?')) return;
    M.pins = M.pins.filter(p => p.id !== id);
    if (M.selectedPinId === id) M.selectedPinId = null;
    queueOp({ type: 'pin.delete', id });
    closeTokenSheet();
    renderPanel(); requestDraw();
  };
  async function openPin(pin) {
    M.selectedPinId = pin.id;
    let extra = '';
    if (pin.worldTopicId) {
      extra = '<p class="muted">Carregando tópico do mundo…</p>';
      showTokenSheet('📌 ' + pin.title,
        (pin.text ? '<p style="white-space:pre-wrap">' + esc(pin.text) + '</p>' : '') + extra +
        pinFooter(pin));
      try {
        const d = await api('/api/world?campaignId=' + M.campaignId);
        const topic = (d.topics || []).find(t => t.id === pin.worldTopicId);
        extra = topic
          ? '<h4 style="margin:8px 0 4px">' + esc(topic.title) + '</h4>' +
            (topic.imageId ? '<p><img src="/api/image/' + esc(topic.imageId) +
              '" alt="" style="max-width:100%;border:3px solid var(--ink);border-radius:8px"></p>' : '') +
            '<p style="white-space:pre-wrap">' + esc(topic.text || '') + '</p>'
          : '<p class="muted">Tópico ligado não está visível pra você.</p>';
      } catch (e) { extra = '<p class="muted">' + esc(e.message) + '</p>'; }
      if (M.selectedPinId === pin.id) {
        showTokenSheet('📌 ' + pin.title,
          (pin.text ? '<p style="white-space:pre-wrap">' + esc(pin.text) + '</p>' : '') +
          extra + pinFooter(pin));
      }
      return;
    }
    const linkLine = pin.npcId ? '<p class="muted">👤 NPC ligado (veja no Escudo/Revelado).</p>'
      : pin.handoutId ? '<p class="muted">🖼 Handout ligado (veja nos handouts da campanha).</p>' : '';
    showTokenSheet('📌 ' + pin.title,
      (pin.text ? '<p style="white-space:pre-wrap">' + esc(pin.text) + '</p>' : '') +
      linkLine + pinFooter(pin));
  }
  function pinFooter(pin) {
    if (!M.isOwner) return '';
    return `<div class="row" style="margin-top:10px">
      <button class="small ghost" onclick="mapPinEdit('${pin.id}')">✏️ Editar</button>
      <button class="small ghost" onclick="mapPinToggleHidden('${pin.id}')">${pin.hidden ? '👁 Mostrar' : '🙈 Ocultar'}</button>
      <button class="small ghost" onclick="mapPinDelete('${pin.id}')">Apagar</button></div>`;
  }
  window.mapWallKind = k => { M.wallKind = k; M.roofMode = false; renderPanel(); };
  window.mapRoofMode = () => { M.roofMode = !M.roofMode; renderPanel(); };
  window.mapWallSecret = v => { M.wallSecret = !!v; };
  window.mapWallsClear = () => {
    if (!confirm('Apagar todas as paredes/portas/janelas deste canal?')) return;
    M.walls = [];
    queueOp({ type: 'walls.clear' });
    renderPanel(); requestDraw();
  };
  window.mapRoofsClear = () => {
    if (!confirm('Apagar todos os telhados deste canal?')) return;
    M.roofs = [];
    queueOp({ type: 'roofs.clear' });
    renderPanel(); requestDraw();
  };
  window.mapToggleDoor = id => {
    const wall = M.walls.find(w => w.id === id);
    if (!wall) return;
    wall.open = !wall.open;
    queueOp({ type: 'door.toggle', id: wall.id, open: wall.open });
    setStatus(wall.open ? '🚪 porta aberta' : '🔒 porta fechada');
    requestDraw();
  };
  // ---------- resistência em massa (área selecionada) ----------
  window.mapMassField = (field, value) => {
    if (['label', 'attr', 'damage', 'damageType', 'onSuccess'].includes(field)) {
      M.mass[field] = value;
    } else if (field === 'dc') M.mass.dc = clamp(parseInt(value, 10) || 10, 1, 40);
  };
  window.mapMassSave = async () => {
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    if (!tpl || M.mass.busy) return;
    M.mass.busy = true; M.mass.error = ''; M.mass.result = null;
    renderPanel();
    try {
      const r = await api('/api/campaign-map/ops', { campaignId: M.campaignId,
        channelId: M.channelId, ops: [{ type: 'combat.save',
          templateId: tpl.id, dc: M.mass.dc, attr: M.mass.attr,
          damage: M.mass.damage, damageType: M.mass.damageType,
          onSuccess: M.mass.onSuccess, label: M.mass.label || tpl.label || '' }] });
      if (r.rejected && r.rejected.length) throw new Error(r.rejected[0]);
      M.mass.result = r.results && r.results[0];
      setStatus('💥 resistência rolada pra ' +
        (M.mass.result ? M.mass.result.rows.length : 0) + ' token(s)');
      if (window.RollHistory && window.RollHistory.refresh) window.RollHistory.refresh();
      poll(true);
    } catch (e) { M.mass.error = e.message; }
    finally { M.mass.busy = false; renderPanel(); requestDraw(); }
  };
  // ---------- alvo + régua com caminho ----------
  window.mapSetTarget = tokenId => {
    const t = M.tokens.find(x => x.id === tokenId);
    if (!t) return;
    M.targets = M.targets.filter(tg => tg.userId !== myId());
    M.targets.push({ id: uid('tg'), userId: myId(),
      username: (typeof me !== 'undefined' && me) ? me.username : '',
      tokenId, color: M.color, at: Date.now() });
    queueOp({ type: 'target.set', tokenId, color: M.color });
    setStatus('alvo marcado: ' + t.name);
    renderPanel(); requestDraw();
  };
  window.mapClearTarget = all => {
    M.targets = all && M.isOwner ? [] : M.targets.filter(tg => tg.userId !== myId());
    queueOp({ type: 'target.clear', all: !!all });
    renderPanel(); requestDraw();
  };
  window.mapMeasureDifficult = v => { M.measureDifficult = !!v; renderPanel(); requestDraw(); };
  window.mapMeasureSpeed = v => { M.measureSpeed = clamp(Number(v) || 9, 1, 60); renderPanel(); requestDraw(); };
  window.mapMeasureUndo = () => {
    if (M.measure && M.measure.points.length) M.measure.points.pop();
    if (M.measure && !M.measure.points.length) M.measure = null;
    else if (M.measure) M.measure.done = false;
    renderPanel(); requestDraw();
  };
  window.mapMeasureFinish = () => {
    if (M.measure) { M.measure.done = true; M.measure.current = null; }
    renderPanel(); requestDraw();
  };
  window.mapMeasureClear = () => { M.measure = null; renderPanel(); requestDraw(); };
  // ---------- modelos de área: criar/editar ----------
  function placeTemplate(w) {
    const p = snapPos(w, 1);
    const tpl = {
      id: uid('a'), kind: M.tplKind, x: p.x, y: p.y, angle: M.tplAngle,
      size: M.tplSize, width: M.tplWidth, height: M.tplHeight,
      color: M.color, label: M.tplLabel, ownerId: myId()
    };
    M.templates.push(tpl);
    M.selectedTemplateId = tpl.id; M.panelDismissed = '';
    queueOp({ type: 'template.add', template: tpl });
    renderPanel(); requestDraw();
    return tpl;
  }
  window.mapTplPlaceCenter = () => placeTemplate(centerWorld());
  window.mapTplKind = kind => {
    if (!TEMPLATE_DEFS[kind]) return;
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    if (tpl && canEditTemplate(tpl)) {
      tpl.kind = kind;
      queueOp({ type: 'template.update', id: tpl.id, patch: { kind } });
    } else {
      M.selectedTemplateId = null;
      M.tplKind = kind; M.tplSize = TEMPLATE_DEFS[kind].defSize;
    }
    renderPanel(); requestDraw();
  };
  window.mapTplColor = c => {
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    if (tpl && canEditTemplate(tpl)) {
      tpl.color = c;
      queueOp({ type: 'template.update', id: tpl.id, patch: { color: c } });
    } else M.color = c;
    renderPanel(); requestDraw();
  };
  window.mapTplField = (field, value) => {
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    const patch = {};
    if (field === 'label') patch.label = String(value || '').slice(0, 40);
    else {
      const max = field === 'width' ? 10 : 40;
      patch[field] = clamp(parseFloat(String(value).replace(',', '.')) || 0.5, 0.5, max);
    }
    if (tpl && canEditTemplate(tpl)) {
      Object.assign(tpl, patch);
      queueOp({ type: 'template.update', id: tpl.id, patch });
    } else if (!tpl) {
      if (field === 'size') M.tplSize = patch.size;
      else if (field === 'width') M.tplWidth = patch.width;
      else if (field === 'height') M.tplHeight = patch.height;
      else if (field === 'label') M.tplLabel = patch.label;
    }
    renderPanel(); requestDraw();
  };
  window.mapTplRotate = deg => {
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    if (tpl && canEditTemplate(tpl)) {
      tpl.angle = ((tpl.angle + deg) % 360 + 360) % 360;
      queueOp({ type: 'template.move', id: tpl.id, x: tpl.x, y: tpl.y, angle: tpl.angle });
    } else if (!tpl) M.tplAngle = ((M.tplAngle + deg) % 360 + 360) % 360;
    renderPanel(); requestDraw();
  };
  window.mapTplDelete = () => {
    const tpl = M.templates.find(t => t.id === M.selectedTemplateId);
    if (!tpl || !canEditTemplate(tpl)) return;
    M.templates = M.templates.filter(t => t.id !== tpl.id);
    M.selectedTemplateId = null;
    queueOp({ type: 'template.remove', id: tpl.id });
    renderPanel(); requestDraw();
  };
  window.mapTplClear = all => {
    if (!confirm(all ? 'Apagar TODOS os modelos de área do mapa?' : 'Apagar os seus modelos de área?')) return;
    M.templates = all && M.isOwner ? [] : M.templates.filter(t => t.ownerId !== myId());
    if (!M.templates.find(t => t.id === M.selectedTemplateId)) M.selectedTemplateId = null;
    queueOp({ type: 'templates.clear', all: !!all });
    renderPanel(); requestDraw();
  };
  window.mapClearStrokes = all => {
    M.strokes = all ? [] : M.strokes; // servidor decide o que é "meu"; realinha no poll
    queueOp({ type: 'strokes.clear', all: !!all });
    setTimeout(() => poll(true), 700);
    requestDraw();
  };
  window.mapRemoveImage = async () => {
    if (!confirm('Remover a imagem e voltar ao tabuleiro quadriculado?')) return;
    try {
      const r = await api('/api/campaign-map/image', { campaignId: M.campaignId, channelId: M.channelId, image: null });
      M.version = r.version; M.imageVersion = r.imageVersion;
      M.image = null; M.imageEl = null;
      updateChannels({}); fitView(); renderPanel(); requestDraw();
    } catch (e) { setStatus(e.message); }
  };

  // ---------- proporção/recorte + compressão no cliente ----------
  // Padrão Mapa 3:2 (tabuleiro 30×20), maior lado 2048px, teto ~1,8 MB.
  // Cancelar no ajustador devolve null e nada é enviado.
  async function compressImage(file) {
    if (window.ImageRatio) {
      return ImageRatio.pick(file, { title: 'Imagem do mapa', defaultRatio: 'mapa',
        maxSide: 2048, quality: 0.8, maxBytes: 1800000 });
    }
    let bmp = null;
    if (window.createImageBitmap) { try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; } }
    let srcW, srcH, draw;
    if (bmp) { srcW = bmp.width; srcH = bmp.height; draw = (c, w, h) => c.drawImage(bmp, 0, 0, w, h); }
    else {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      srcW = img.naturalWidth; srcH = img.naturalHeight;
      draw = (c, w, h) => c.drawImage(img, 0, 0, w, h);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    let plan = planCompression(srcW, srcH, 2048);
    let quality = 0.8, blob = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const c = document.createElement('canvas');
      c.width = plan.w; c.height = plan.h;
      draw(c.getContext('2d'), plan.w, plan.h);
      blob = await new Promise(res => c.toBlob(res, 'image/webp', quality));
      if (!blob || blob.type !== 'image/webp') blob = await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
      if (blob && blob.size <= 1800000) break;
      if (quality > 0.5) quality -= 0.12;
      else plan = planCompression(plan.w, plan.h, Math.round(Math.max(plan.w, plan.h) * 0.75));
    }
    if (!blob) throw new Error('Não consegui comprimir essa imagem.');
    if (blob.size > 1900000) throw new Error('Imagem continua grande demais (' + Math.round(blob.size / 1024) + ' KB). Tente uma menor.');
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob);
    });
    return { dataUrl, w: plan.w, h: plan.h, bytes: blob.size, type: blob.type, originalBytes: file.size };
  }
  window.CodexMap.compressImage = compressImage;
  async function uploadMapImage(file) {
    setStatus('ajustando a proporção da imagem…');
    try {
      const img = await compressImage(file);
      if (!img) { setStatus('envio da imagem cancelado'); return; }
      setStatus('enviando ' + Math.round(img.bytes / 1024) + ' KB (original ' + Math.round(img.originalBytes / 1024) + ' KB)…');
      const r = await api('/api/campaign-map/image', {
        campaignId: M.campaignId, channelId: M.channelId,
        image: { dataUrl: img.dataUrl, w: img.w, h: img.h, name: file.name }
      });
      M.version = r.version; M.imageVersion = r.imageVersion;
      M.image = r.image || { w: img.w, h: img.h, name: file.name };
      const el = new Image();
      el.onload = () => { M.imageEl = el; fitView(); requestDraw(); };
      el.src = img.dataUrl;
      M.panel = '';
      setStatus('mapa atualizado · ' + img.w + '×' + img.h + ' · ' + Math.round(img.bytes / 1024) + ' KB');
      updateChannels({}); renderPanel(); requestDraw();
    } catch (e) { setStatus(e.message); }
  }

  // ---------- ficha do token: toque abre o pop-up ----------
  let bestiaryPromise = null;
  function loadMonsterData() {
    if (bestiaryPromise) return bestiaryPromise;
    if ((window.LIBDATA || []).some(e => e[0] === 'Monstro') && window.MONSTER_STATS) {
      bestiaryPromise = Promise.resolve((window.LIBDATA || []).filter(e => e[0] === 'Monstro')
        .map(e => ({ pt: e[1], en: e[2], summary: e[3], tag: e[4], path: e[5] })));
      return bestiaryPromise;
    }
    bestiaryPromise = Promise.all(['libdata-monsters.js', 'libdata-monster-stats.js'].map(file =>
      new Promise(res => {
        const sc = document.createElement('script');
        sc.src = file; sc.onload = res; sc.onerror = res;
        document.head.appendChild(sc);
      }))).then(() => (window.LIBDATA || []).filter(e => e[0] === 'Monstro')
        .map(e => ({ pt: e[1], en: e[2], summary: e[3], tag: e[4], path: e[5] })));
    return bestiaryPromise;
  }
  function closeTokenSheet() { if (sheetEl) { sheetEl.classList.add('hidden'); sheetEl.innerHTML = ''; } }
  window.mapCloseTokenSheet = closeTokenSheet;
  function showTokenSheet(title, bodyHtml) {
    if (!sheetEl) return;
    sheetEl.innerHTML = `<div class="map-panel-head"><span aria-hidden="true">⠿</span>
      <span class="map-panel-title">${esc(title)}</span>
      <button type="button" class="map-panel-close" onclick="mapCloseTokenSheet()" aria-label="Fechar ficha">✕</button></div>` + bodyHtml;
    sheetEl.classList.remove('hidden');
    applyPopupPos(sheetEl, 'sheetPos');
    makePopupDraggable(sheetEl, sheetEl.querySelector('.map-panel-head'), 'sheetPos');
  }
  function tokenImageHtml(t, size) {
    return t.imageId ? `<p style="margin:6px 0"><img src="/api/image/${esc(t.imageId)}" alt="Imagem de ${esc(t.name)}" style="width:${size || 96}px;height:${size || 96}px;object-fit:cover;border-radius:50%;border:3px solid var(--ink)"></p>` : '';
  }
  function tokenSheetFooter(t) {
    const linked = t.charId && M.characters.find(c => c.id === t.charId);
    const mine = (typeof me !== 'undefined' && me && t.ownerId === me.id) ||
      !!(linked && linked.mine);
    const conds = (t.conditions || []).filter(c => CONDITION_ICONS[c]);
    const condHtml = conds.length
      ? `<p style="margin:8px 0 0"><b>Condições:</b> ${conds.map(c => CONDITION_ICONS[c] + ' ' + esc(c)).join(' · ')}</p>` : '';
    const presentBtn = window.presentButtonHtml && t.charId && (M.isOwner || mine)
      ? presentButtonHtml({ campaignId: M.campaignId, characterId: t.charId,
          title: t.name, label: '📣 Apresentar pra mesa' })
      : window.presentButtonHtml && t.imageId && (M.isOwner || mine)
        ? presentButtonHtml({ campaignId: M.campaignId, imageId: t.imageId,
            title: t.name, label: '📣 Apresentar pra mesa' }) : '';
    if (!M.isOwner && !mine) return condHtml;
    return condHtml + `<div class="row" style="margin-top:10px">
      ${presentBtn}
      <button class="small ghost" onclick="mapEditToken('${t.id}')">✏️ Editar token</button>
      ${M.isOwner && (t.monsterEn || t.npcId) ? `<button class="small ghost" onclick="mapToggleTokenRevealed('${t.id}')">${t.revealed ? '🙈 Esconder ficha dos jogadores' : '👁 Revelar ficha pros jogadores'}</button>` : ''}
      ${M.isOwner && t.monsterEn ? `<label class="btnlike small" style="cursor:pointer;margin:0">🖼 ${t.imageId ? 'Trocar imagem do monstro' : 'Enviar imagem do monstro'}<input type="file" accept="image/*" class="hidden" onchange="mapMonsterImage('${t.id}', this)"></label>
      ${t.imageId ? `<button class="small ghost" onclick="mapMonsterImageRemove('${t.id}')">Remover imagem</button>` : ''}` : ''}
    </div>`;
  }
  async function setMonsterImage(t, image) {
    let gmToken = '';
    try { gmToken = sessionStorage.getItem('gmToken:' + M.campaignId) || ''; } catch (e) {}
    const r = await api('/api/gm/monster-image', {
      campaignId: M.campaignId, monsterEn: t.monsterEn, image, gmToken });
    for (const token of M.tokens) {
      if (token.monsterEn === t.monsterEn) token.imageId = r.imageId || '';
    }
    ensureTokenImages(); renderPanel(); requestDraw();
    if (sheetEl && !sheetEl.classList.contains('hidden')) openTokenSheet(t);
    setStatus(r.imageId ? 'imagem do monstro atualizada 🖼' : 'imagem removida; voltou o ícone do tipo');
    return r;
  }
  window.mapMonsterImage = async (id, input) => {
    const t = M.tokens.find(x => x.id === id);
    const file = input.files && input.files[0];
    input.value = '';
    if (!t || !file) return;
    try {
      const image = await window.compressPortrait(file,
        { title: 'Imagem do monstro', defaultRatio: '1:1' });
      if (!image) return; // cancelou no ajustador de proporção
      await setMonsterImage(t, image);
    } catch (e) {
      alert(e.status === 423 ? 'Desbloqueie o Escudo do mestre pra trocar a imagem do monstro.' : e.message);
    }
  };
  window.mapMonsterImageRemove = async id => {
    const t = M.tokens.find(x => x.id === id);
    if (!t || !confirm('Remover a imagem personalizada deste monstro? Volta o ícone do tipo.')) return;
    try { await setMonsterImage(t, null); }
    catch (e) {
      alert(e.status === 423 ? 'Desbloqueie o Escudo do mestre pra remover a imagem do monstro.' : e.message);
    }
  };
  window.mapEditToken = id => {
    closeTokenSheet();
    M.selectedId = id; M.panel = ''; M.panelDismissed = '';
    if (M.tool !== 'token' && M.tool !== 'hand') setTool('token');
    renderPanel(); requestDraw();
  };
  window.mapToggleTokenRevealed = id => {
    const t = M.tokens.find(x => x.id === id);
    if (!t) return;
    t.revealed = !t.revealed;
    queueOp({ type: 'token.update', id: t.id, patch: { revealed: t.revealed } });
    setStatus(t.revealed ? 'ficha revelada pros jogadores 👁' : 'ficha escondida dos jogadores 🙈');
    renderPanel();
    if (sheetEl && !sheetEl.classList.contains('hidden')) openTokenSheet(t);
  };
  async function openTokenSheet(t) {
    if (!t) return;
    M.selectedId = t.id;
    // Personagem próprio: ficha-janela completa, editável, por cima do mapa.
    const own = t.charId && (typeof characters !== 'undefined' ? characters : []).find(c => c.id === t.charId);
    if (own && window.SheetWindows) { closeTokenSheet(); SheetWindows.open(own.id); requestDraw(); return; }
    showTokenSheet(t.name, '<p class="muted">Carregando ficha…</p>');
    let d;
    try {
      d = await api('/api/campaign-map/token-sheet?campaignId=' + M.campaignId +
        '&channelId=' + encodeURIComponent(M.channelId || '') +
        '&tokenId=' + encodeURIComponent(t.id));
    } catch (e) {
      showTokenSheet(t.name, '<p class="muted">' + esc(e.message) + '</p>' + tokenSheetFooter(t));
      return;
    }
    if (d.kind === 'npc-sheet' && d.character && window.SheetWindows) {
      closeTokenSheet();
      try { activeCampaign = M.campaignId; } catch (e) {}
      SheetWindows.openData(d.character, { readonly: false });
      requestDraw();
      return;
    }
    if (d.kind === 'character' && d.character && window.SheetWindows) {
      // Mestre vendo ficha de jogador: janela em só leitura.
      closeTokenSheet();
      SheetWindows.openData(d.character);
      requestDraw();
      return;
    }
    if (d.kind === 'character') {
      showTokenSheet(d.name, `<div class="ts-stats">
        ${d.className ? `<span>${esc(d.className)} nível ${d.level}</span>` : ''}
        ${d.ownerName ? `<span>jogador: ${nickHtml(d.ownerName, d.ownerNickStyle)}</span>` : ''}
        ${d.hpMax != null ? `<span>PV ${d.hp == null ? '?' : d.hp}/${d.hpMax}</span>` : ''}</div>
        <p class="muted">A ficha completa é do jogador e do mestre.</p>` + tokenSheetFooter(t));
      return;
    }
    if (d.kind === 'npc' && d.npc) {
      const n = d.npc;
      showTokenSheet(n.name, `<div class="ts-stats">
        <span>CA ${n.armorClass}</span><span>PV ${n.hpCurrent}/${n.hpMax}</span>
        <span>Iniciativa ${n.initiativeBonus >= 0 ? '+' : ''}${n.initiativeBonus}</span>
        ${n.attackName ? `<span>${esc(n.attackName)} ${n.attackBonus >= 0 ? '+' : ''}${n.attackBonus} · ${esc(n.damageExpr || '')}</span>` : ''}
        <span>${n.revealed ? '👁 revelado' : '🤫 secreto'}</span></div>
        ${n.notes ? `<p><b>Segredos:</b> ${esc(n.notes)}</p>` : ''}
        ${n.publicNotes ? `<p><b>Descrição pública:</b> ${esc(n.publicNotes)}</p>` : ''}
        <p class="muted">PV do token no mapa: ${t.hp == null ? '—' : t.hp}/${t.hpMax == null ? '—' : t.hpMax}. Rolar ataque/dano secreto continua no Escudo do mestre.</p>` + tokenSheetFooter(t));
      return;
    }
    if (d.kind === 'npc-revealed') {
      showTokenSheet(d.name, `<div class="ts-stats"><span>${esc(d.status)}</span>
        ${d.hpMax != null ? `<span>PV ${d.hp == null ? '?' : d.hp}/${d.hpMax}</span>` : ''}</div>
        ${d.description ? `<p>${esc(d.description)}</p>` : '<p class="muted">Revelado pelo mestre.</p>'}` + tokenSheetFooter(t));
      return;
    }
    if (d.kind === 'monster') {
      const list = await loadMonsterData();
      const m = list.find(x => x.en === d.monsterEn);
      const st = (window.MONSTER_STATS || {})[d.monsterEn];
      if (!m || !st) {
        showTokenSheet(d.name, `<p class="muted">Monstro ${esc(d.monsterEn)} — ficha não encontrada na biblioteca.</p>` + tokenSheetFooter(t));
        return;
      }
      const sizes = { T: 'Minúsculo', S: 'Pequeno', M: 'Médio', L: 'Grande', H: 'Enorme', G: 'Imenso' };
      const ab = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'].map((a, i) => {
        const v = st[4 + i], mod = Math.floor((v - 10) / 2);
        return a + ' ' + v + ' (' + (mod >= 0 ? '+' : '') + mod + ')';
      }).join(' · ');
      const actions = (st[11] || []).map(a =>
        esc(a[0]) + (a[1] != null ? ' +' + a[1] : '') + (a[2] != null ? ' CD ' + a[2] : '') +
        (a[3] ? ' · ' + esc(a[3]) : '')).join(' · ');
      showTokenSheet(m.pt, tokenImageHtml(t) + `<p style="margin:4px 0"><span class="muted">${esc(m.tag)}</span></p>
        <div class="ts-stats"><span>CA ${st[0]}</span>
        <span>PV do token ${t.hp == null ? st[1] : t.hp}/${t.hpMax == null ? st[1] : t.hpMax}</span>
        <span>${sizes[st[2]] || st[2]}</span>
        <span>Iniciativa ${st[3] >= 0 ? '+' : ''}${st[3]}</span>
        <span>Deslocamento ${Math.round(st[10] * 0.3)} m</span></div>
        <p style="margin:4px 0">${ab}</p>
        ${actions ? `<p style="margin:4px 0"><b>Ações:</b> ${actions}</p>` : ''}
        <p style="margin:4px 0">${esc(m.summary)}</p>
        <div class="row"><a class="small" target="_blank" rel="noopener" href="https://5e.tools/${esc(m.path)}">Ficha completa ↗</a></div>` + tokenSheetFooter(t));
      return;
    }
    showTokenSheet(d.name || t.name, tokenImageHtml(t) + `<div class="ts-stats">
      ${d.hpMax != null ? `<span>PV ${d.hp == null ? '?' : d.hp}/${d.hpMax}</span>` : ''}</div>
      <p class="muted">${M.isOwner ? 'Token livre, sem ficha ligada. Monstros do bestiário e NPCs do escudo já nascem com ficha.' : 'Sem ficha revelada pra este token.'}</p>` + tokenSheetFooter(t));
  }
  window.mapOpenTokenSheet = id => openTokenSheet(M.tokens.find(t => t.id === id));

  // ---------- toque/mouse: pan, pinça, arrastar ----------
  function onPointerDown(e) {
    canvas.setPointerCapture(e.pointerId);
    const { px, py } = eventPos(e);
    M.pointers.set(e.pointerId, { px, py });
    if (M.pointers.size === 2) {
      const pts = [...M.pointers.values()];
      M.gesture = {
        kind: 'pinch',
        dist: Math.hypot(pts[0].px - pts[1].px, pts[0].py - pts[1].py),
        mid: { px: (pts[0].px + pts[1].px) / 2, py: (pts[0].py + pts[1].py) / 2 },
        scale: M.view.scale, viewX: M.view.x, viewY: M.view.y
      };
      if (M.gesture && M.gesture.longTimer) clearTimeout(M.gesture.longTimer);
      M.draftStroke = null; M.fogPreview = null;
      return;
    }
    const w = screenToWorld(px, py);
    const tool = M.tool;
    if (M.alignPick) {
      if (!M.alignPick.p1) {
        M.alignPick.p1 = { x: w.x, y: w.y };
        setStatus('📍 1º ponto marcado — toque no 2º (' +
          M.alignPick.squares + ' quadrados de distância)');
      } else {
        const squares = M.alignPick.squares;
        const g = gridFromPoints(M.alignPick.p1, w, squares, squares);
        M.grid.cell = g.cell; M.grid.offsetX = g.offsetX; M.grid.offsetY = g.offsetY;
        queueOp({ type: 'grid.set', alignPoints: {
          p1: M.alignPick.p1, p2: { x: w.x, y: w.y },
          squaresX: squares, squaresY: squares } });
        M.alignPick = null;
        setStatus('🎯 grade alinhada pelos pontos: célula ' + g.cell +
          'px, offset ' + g.offsetX + ',' + g.offsetY);
        renderPanel(); requestDraw();
      }
      M.gesture = { kind: 'none' };
      return;
    }
    if (tool === 'pin') {
      const hit = pinAt(w);
      if (hit) { openPin(hit); renderPanel(); requestDraw(); }
      else if (M.isOwner) placePin(w);
      else setStatus('pins são colocados pelo mestre — toque num pin pra ler');
      M.gesture = { kind: 'none' };
      return;
    }
    if (tool === 'wall') {
      const door = doorAt(w);
      if (door && !M.roofMode) { window.mapToggleDoor(door.id); M.gesture = { kind: 'none' }; return; }
      if (!M.isOwner) {
        M.gesture = { kind: 'pan', px, py, viewX: M.view.x, viewY: M.view.y };
        return;
      }
      if (M.roofMode) {
        M.gesture = { kind: 'roof', start: w };
        M.fogPreview = { x: w.x, y: w.y, w: 0, h: 0 };
        return;
      }
      const start = snapPos(w, 2); // canto da grade (parede na borda)
      M.wallDraft = { x1: start.x, y1: start.y, x2: start.x, y2: start.y };
      M.gesture = { kind: 'wall' };
      return;
    }
    if (tool === 'ping') {
      const ping = { id: uid('p'), x: w.x, y: w.y, color: M.color, name: (typeof me !== 'undefined' && me) ? me.username : '', at: Date.now() };
      M.pings.push(ping);
      queueOp({ type: 'ping', id: ping.id, x: w.x, y: w.y, color: M.color });
      requestDraw();
      M.gesture = { kind: 'none' };
      return;
    }
    if (tool === 'text') {
      const hit = M.texts.find(t => Math.hypot(t.x - w.x, t.y - w.y) < 40 / M.view.scale + 20);
      if (hit) {
        if (confirm('Apagar a nota "' + hit.label + '"?')) {
          M.texts = M.texts.filter(t => t.id !== hit.id);
          queueOp({ type: 'text.remove', id: hit.id });
          requestDraw();
        }
      } else {
        const label = prompt('Texto da nota:');
        if (label && label.trim()) {
          const t = { id: uid('x'), label: label.trim().slice(0, 80), x: w.x, y: w.y, color: M.color };
          M.texts.push(t);
          queueOp({ type: 'text.add', text: t });
          requestDraw();
        }
      }
      M.gesture = { kind: 'none' };
      return;
    }
    if (tool === 'draw') {
      M.draftStroke = { color: M.color, width: 4, points: [[Math.round(w.x), Math.round(w.y)]] };
      M.gesture = { kind: 'draw' };
      return;
    }
    if (tool === 'target') {
      const t = tokenAt(w);
      if (t) window.mapSetTarget(t.id);
      else window.mapClearTarget(false);
      M.gesture = { kind: 'none' };
      return;
    }
    if (tool === 'measure') {
      if (!M.measure || M.measure.done) {
        M.measure = { points: [{ x: w.x, y: w.y }], current: null,
          difficult: M.measureDifficult, speed: M.measureSpeed, done: false };
        M.gesture = { kind: 'measure', start: w, px, py, fresh: true };
      } else {
        M.measure.current = { x: w.x, y: w.y };
        M.measure.difficult = M.measureDifficult;
        M.measure.speed = M.measureSpeed;
        M.gesture = { kind: 'measure', start: w, px, py, fresh: false };
      }
      renderPanel(); requestDraw();
      return;
    }
    if (tool === 'area') {
      const selTpl = M.templates.find(t => t.id === M.selectedTemplateId);
      const hp = selTpl && canEditTemplate(selTpl) ? templateHandlePos(selTpl, M.grid.cell) : null;
      if (hp && Math.hypot(w.x - hp.x, w.y - hp.y) <= 30 / M.view.scale) {
        M.gesture = { kind: 'tplRotate', id: selTpl.id };
        return;
      }
      const hit = templateAt(w);
      if (hit) {
        M.selectedTemplateId = hit.id; M.panelDismissed = '';
        M.gesture = { kind: 'template', id: hit.id, dx: hit.x - w.x, dy: hit.y - w.y,
          moved: false, px, py, warned: false };
        renderPanel(); requestDraw();
        return;
      }
      const tpl = placeTemplate(w); // toque em área vazia coloca e já dá pra arrastar
      M.gesture = { kind: 'template', id: tpl.id, dx: tpl.x - w.x, dy: tpl.y - w.y,
        moved: false, px, py, warned: false };
      return;
    }
    if (tool === 'fog') {
      if (!M.isOwner) { M.gesture = { kind: 'pan', px, py, viewX: M.view.x, viewY: M.view.y }; return; }
      M.gesture = { kind: 'fog', start: w };
      M.fogPreview = { x: w.x, y: w.y, w: 0, h: 0 };
      return;
    }
    if (tool === 'token' || tool === 'hand') {
      const pin = pinAt(w);
      if (pin) {
        openPin(pin); renderPanel(); requestDraw();
        M.gesture = { kind: 'none' };
        return;
      }
      const door = doorAt(w);
      if (door) {
        window.mapToggleDoor(door.id);
        M.gesture = { kind: 'none' };
        return;
      }
      const t = tokenAt(w);
      if (t) {
        M.selectedId = t.id; M.panel = '';
        const g = { kind: tool === 'token' ? 'token' : 'tokenTap', id: t.id,
          dx: t.x - w.x, dy: t.y - w.y, moved: false, px, py, at: Date.now(),
          viewX: M.view.x, viewY: M.view.y, longPressed: false };
        // Segurar o token abre a edição; toque rápido abre a ficha.
        g.longTimer = setTimeout(() => {
          if (M.gesture !== g || g.moved) return;
          g.longPressed = true;
          M.panelDismissed = '';
          renderPanel();
          setStatus('editando token — toque rápido abre a ficha');
        }, 550);
        M.gesture = g;
        requestDraw();
        return;
      }
      if (tool === 'token') { M.selectedId = null; renderPanel(); }
    }
    // mão (ou token em área vazia): pan com um dedo
    M.gesture = { kind: 'pan', px, py, viewX: M.view.x, viewY: M.view.y };
  }
  function onPointerMove(e) {
    if (!M.pointers.has(e.pointerId)) return;
    const { px, py } = eventPos(e);
    M.pointers.set(e.pointerId, { px, py });
    const g = M.gesture;
    if (!g) return;
    if (g.kind === 'pinch' && M.pointers.size >= 2) {
      const pts = [...M.pointers.values()];
      const dist = Math.hypot(pts[0].px - pts[1].px, pts[0].py - pts[1].py);
      const mid = { px: (pts[0].px + pts[1].px) / 2, py: (pts[0].py + pts[1].py) / 2 };
      const worldAtMid = { x: g.viewX + g.mid.px / g.scale, y: g.viewY + g.mid.py / g.scale };
      M.view.scale = clamp(g.scale * (dist / (g.dist || dist)), 0.05, 4);
      M.view.x = worldAtMid.x - mid.px / M.view.scale;
      M.view.y = worldAtMid.y - mid.py / M.view.scale;
      requestDraw();
      return;
    }
    const w = screenToWorld(px, py);
    if (g.kind === 'pan') {
      M.view.x = g.viewX - (px - g.px) / M.view.scale;
      M.view.y = g.viewY - (py - g.py) / M.view.scale;
      requestDraw();
    } else if (g.kind === 'tokenTap') {
      if (Math.hypot(px - g.px, py - g.py) > 8) {
        clearTimeout(g.longTimer);
        M.gesture = { kind: 'pan', px: g.px, py: g.py, viewX: g.viewX, viewY: g.viewY };
        M.view.x = g.viewX - (px - g.px) / M.view.scale;
        M.view.y = g.viewY - (py - g.py) / M.view.scale;
        requestDraw();
      }
    } else if (g.kind === 'token') {
      const t = M.tokens.find(x => x.id === g.id);
      if (!t) return;
      if (t.locked && !M.isOwner) { if (!g.warned) { g.warned = true; setStatus('token travado pelo mestre — toque abre a ficha'); } return; }
      if (!g.moved && Math.hypot(px - g.px, py - g.py) <= 8) return; // ainda é toque
      if (!g.moved) clearTimeout(g.longTimer);
      t.x = w.x + g.dx; t.y = w.y + g.dy; g.moved = true;
      const now = Date.now();
      if (now - M.lastMoveSent > 700) { // os outros veem o arrasto andando
        M.lastMoveSent = now;
        queueOp({ type: 'token.move', id: t.id, x: t.x, y: t.y });
      }
      requestDraw();
    } else if (g.kind === 'draw' && M.draftStroke) {
      const pts = M.draftStroke.points, last = pts[pts.length - 1];
      if (Math.hypot(w.x - last[0], w.y - last[1]) >= 4 / M.view.scale) {
        pts.push([Math.round(w.x), Math.round(w.y)]);
        requestDraw();
      }
    } else if (g.kind === 'measure' && M.measure) {
      M.measure.current = { x: w.x, y: w.y };
      M.measure.difficult = M.measureDifficult;
      M.measure.speed = M.measureSpeed;
      requestDraw();
    } else if (g.kind === 'fog' || g.kind === 'roof') {
      M.fogPreview = {
        x: Math.min(g.start.x, w.x), y: Math.min(g.start.y, w.y),
        w: Math.abs(w.x - g.start.x), h: Math.abs(w.y - g.start.y)
      };
      requestDraw();
    } else if (g.kind === 'wall' && M.wallDraft) {
      const end = snapPos(w, 2);
      // Parede reta: trava no eixo dominante se perto dele.
      M.wallDraft.x2 = end.x; M.wallDraft.y2 = end.y;
      if (Math.abs(end.x - M.wallDraft.x1) > Math.abs(end.y - M.wallDraft.y1) * 3) {
        M.wallDraft.y2 = M.wallDraft.y1;
      } else if (Math.abs(end.y - M.wallDraft.y1) > Math.abs(end.x - M.wallDraft.x1) * 3) {
        M.wallDraft.x2 = M.wallDraft.x1;
      }
      requestDraw();
    } else if (g.kind === 'template') {
      const tpl = M.templates.find(x => x.id === g.id);
      if (!tpl) return;
      if (!canEditTemplate(tpl)) {
        if (!g.warned) { g.warned = true; setStatus('modelo de outro jogador — só ele ou o mestre mexe'); }
        return;
      }
      if (!g.moved && Math.hypot(px - g.px, py - g.py) <= 8) return;
      tpl.x = w.x + g.dx; tpl.y = w.y + g.dy; g.moved = true;
      const now = Date.now();
      if (now - M.lastMoveSent > 700) {
        M.lastMoveSent = now;
        queueOp({ type: 'template.move', id: tpl.id, x: tpl.x, y: tpl.y, angle: tpl.angle });
      }
      requestDraw();
    } else if (g.kind === 'tplRotate') {
      const tpl = M.templates.find(x => x.id === g.id);
      if (!tpl || !canEditTemplate(tpl)) return;
      let deg = Math.atan2(w.y - tpl.y, w.x - tpl.x) * 180 / Math.PI;
      if (M.snap) deg = Math.round(deg / 15) * 15; // encaixa de 15 em 15°
      tpl.angle = ((deg % 360) + 360) % 360;
      g.moved = true;
      const now = Date.now();
      if (now - M.lastMoveSent > 700) {
        M.lastMoveSent = now;
        queueOp({ type: 'template.move', id: tpl.id, x: tpl.x, y: tpl.y, angle: tpl.angle });
      }
      requestDraw();
    }
  }
  function onPointerUp(e) {
    M.pointers.delete(e.pointerId);
    const g = M.gesture;
    if (M.pointers.size > 0) return; // ainda tem dedo na pinça
    M.gesture = null;
    if (g) {
      if (g.longTimer) clearTimeout(g.longTimer);
      if ((g.kind === 'token' || g.kind === 'tokenTap') && !g.moved && !g.longPressed) {
        const t = M.tokens.find(x => x.id === g.id);
        if (t) openTokenSheet(t);
      } else if (g.kind === 'token' && g.moved) {
        const t = M.tokens.find(x => x.id === g.id);
        if (t) {
          const p = snapPos(t, t.size);
          t.x = p.x; t.y = p.y;
          queueOp({ type: 'token.move', id: t.id, x: t.x, y: t.y });
        }
      } else if (g.kind === 'draw' && M.draftStroke) {
        const points = simplifyPoints(M.draftStroke.points, 4 / M.view.scale);
        if (points.length > 1) {
          const stroke = { id: uid('s'), color: M.draftStroke.color, width: M.draftStroke.width, points };
          stroke.bbox = strokeBBox(points);
          M.strokes.push(stroke);
          queueOp({ type: 'stroke.add', stroke: { id: stroke.id, color: stroke.color, width: stroke.width, points } });
        }
        M.draftStroke = null;
      } else if (g.kind === 'fog' && M.fogPreview && M.fogPreview.w >= 4 && M.fogPreview.h >= 4) {
        if (M.fogMode === 'cover') {
          const rect = Object.assign({ id: uid('f') }, M.fogPreview);
          M.fog.push(rect);
          queueOp({ type: 'fog.add', rect });
        } else {
          M.fog = subtractRect(M.fog, M.fogPreview);
          queueOp({ type: 'fog.set', rects: M.fog });
        }
        M.fogPreview = null;
      } else if (g.kind === 'wall' && M.wallDraft) {
        const d = M.wallDraft;
        M.wallDraft = null;
        if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 4) {
          const wall = { id: uid('w'), kind: M.wallKind, x1: d.x1, y1: d.y1,
            x2: d.x2, y2: d.y2, open: false, secret: M.wallSecret };
          M.walls.push(wall);
          queueOp({ type: 'wall.add', wall });
          setStatus(M.wallKind === 'door' ? '🚪 porta colocada (toque nela pra abrir)'
            : M.wallKind === 'window' ? '🪟 janela colocada' : '🧱 parede colocada');
          renderPanel();
        }
      } else if (g.kind === 'roof' && M.fogPreview && M.fogPreview.w < 4) {
        M.fogPreview = null;
      } else if (g.kind === 'roof' && M.fogPreview &&
          M.fogPreview.w >= 4 && M.fogPreview.h >= 4) {
        const label = prompt('Nome do telhado/copa (opcional):', '') || '';
        const roof = Object.assign({ id: uid('roof'), label: label.slice(0, 60),
          color: '#5b3a1e' }, M.fogPreview);
        M.roofs.push(roof);
        queueOp({ type: 'roof.add', roof });
        M.fogPreview = null;
        setStatus('🏠 telhado colocado — some pro jogador com token dentro');
        renderPanel();
      } else if (g.kind === 'measure' && M.measure) {
        const moved = Math.hypot(e.clientX - (canvas.getBoundingClientRect().left + g.px),
          e.clientY - (canvas.getBoundingClientRect().top + g.py)) > 8;
        const end = M.measure.current || g.start;
        if (moved || !g.fresh) {
          const last = M.measure.points[M.measure.points.length - 1];
          if (!last || Math.hypot(end.x - last.x, end.y - last.y) > M.grid.cell * 0.2) {
            M.measure.points.push({ x: end.x, y: end.y, difficult: M.measureDifficult });
          }
        }
        M.measure.current = null;
        renderPanel();
      } else if (g.kind === 'template' && g.moved) {
        const tpl = M.templates.find(x => x.id === g.id);
        if (tpl && canEditTemplate(tpl)) {
          const p = snapPos(tpl, 1);
          tpl.x = p.x; tpl.y = p.y;
          queueOp({ type: 'template.move', id: tpl.id, x: tpl.x, y: tpl.y, angle: tpl.angle });
        }
      } else if (g.kind === 'tplRotate' && g.moved) {
        const tpl = M.templates.find(x => x.id === g.id);
        if (tpl && canEditTemplate(tpl)) {
          queueOp({ type: 'template.move', id: tpl.id, x: tpl.x, y: tpl.y, angle: tpl.angle });
          renderPanel();
        }
      }
    }
    if (M.pendingRemote && !M.queue.length) { const d = M.pendingRemote; M.pendingRemote = null; applyRemote(d); }
    requestDraw();
  }
})();
