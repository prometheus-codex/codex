// CODEX — ficha como janela flutuante (estilo Foundry): barra de título,
// arrastar, redimensionar, minimizar para caixinha arrastável, várias fichas.
(function () {
  const wins = new Map(); // charId -> {el, chip, minimized, x,y,w,h}
  const extraChars = new Map(); // fichas de outros (mestre vendo, só leitura)
  let zTop = 300, focusedId = null;

  const layer = document.createElement('div');
  layer.id = 'sheetLayer';
  document.body.appendChild(layer);

  function savePos(id) {
    const w = wins.get(id); if (!w) return;
    try { sessionStorage.setItem('codex-win-' + id, JSON.stringify({ x: w.x, y: w.y, w: w.w, h: w.h, cx: w.cx, cy: w.cy })); } catch (e) {}
  }
  function loadPos(id) {
    try { return JSON.parse(sessionStorage.getItem('codex-win-' + id) || 'null'); } catch (e) { return null; }
  }
  function charOf(id) {
    return (typeof characters !== 'undefined' ? characters : []).find(c => c.id === id) ||
      extraChars.get(id) || null;
  }

  function chipLabel(c) {
    const img = window.portraitImg ? portraitImg(c, 'portrait-img portrait-chip') : '';
    return `${img}<span class="chip-name">${esc(c.name)}</span><span class="chip-stats">PV ${c.hpCurrent}/${c.hpMax} · CA ${c.armorClass}</span>`;
  }
  function refreshChips() {
    wins.forEach((w, id) => {
      const c = charOf(id); if (!c) return;
      if (w.chip) w.chip.querySelector('.chip-body').innerHTML = chipLabel(c);
      const t = w.el.querySelector('.win-title-text');
      if (t) t.textContent = c.name + ' — ' + c.className + ' ' + c.level;
    });
  }

  // Espaço ocupado embaixo pela faixa de rolagens + bandeja de dados
  // (medido em history.js): janela e caixinha nunca nascem nem são
  // arrastadas pra trás delas.
  function bottomReserve() {
    const cs = getComputedStyle(document.documentElement);
    const n = v => parseFloat(cs.getPropertyValue(v)) || 0;
    return n('--history-h') + n('--tray-h') +
      (document.body.classList.contains('map-open') ? 68 : 0);
  }

  function makeDraggable(handle, target, opts) {
    opts = opts || {};
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button,select,input,a')) return;
      const startX = e.clientX, startY = e.clientY;
      const rect = target.getBoundingClientRect();
      const origX = rect.left, origY = rect.top;
      let moved = false;
      handle.setPointerCapture(e.pointerId);
      const move = ev => {
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        if (!moved) return;
        const x = Math.max(-rect.width + 90, Math.min(window.innerWidth - 70, origX + dx));
        const y = Math.max(0, Math.min(Math.max(0, window.innerHeight - bottomReserve() - 46), origY + dy));
        target.style.left = x + 'px'; target.style.top = y + 'px';
        target.style.right = 'auto'; target.style.bottom = 'auto';
        if (opts.onMove) opts.onMove(x, y);
      };
      const finish = cancelled => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', cancel);
        if (!cancelled && !moved && opts.onClick) opts.onClick();
        if (opts.onDrop) opts.onDrop(moved);
      };
      const up = () => finish(false);
      const cancel = () => finish(true);
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', cancel);
    });
  }

  function focus(id) {
    const w = wins.get(id); if (!w) return;
    window.__sheetWindowEver = true;
    const stale = document.getElementById('sheet');
    if (stale && stale.innerHTML) stale.innerHTML = '';
    focusedId = id;
    w.el.style.zIndex = ++zTop;
    wins.forEach((other, oid) => other.el.classList.toggle('focused', oid === id));
    const c = charOf(id); if (!c) return;
    current = c;
    window.__sheetBody = w.el.querySelector('.win-body');
    showTray(!w.readonly); if (!w.readonly) restoreTray();
    renderSheet();
    refreshChips();
  }
  function unfocusBodies(exceptId) {
    // Só a janela focada mantém a ficha completa (evita IDs duplicados);
    // as outras mostram um resumo clicável.
    wins.forEach((w, id) => {
      if (id === exceptId || w.minimized) return;
      const c = charOf(id); if (!c) return;
      w.el.querySelector('.win-body').innerHTML =
        `<div class="card char-card" style="margin:8px">${window.portraitImg ? portraitImg(c, 'portrait-img portrait-list') : ''}
         <div class="char-card-body"><h3>${esc(c.name)}</h3>
         <p class="muted">${esc(c.className)} nível ${c.level} · PV ${c.hpCurrent}/${c.hpMax} · CA ${c.armorClass}</p>
         <div class="row"><button class="small" onclick="SheetWindows.focus(${id})">Focar esta ficha</button>
         ${window.presentButtonHtml && (c.portraitId || c.portrait) && c.npcSheet
           ? presentButtonHtml({ campaignId: c.npcCampaignId, npcSheetId: c.id,
               title: c.name, label: '📣 Apresentar NPC' })
           : window.presentButtonHtml && (c.portraitId || c.portrait) &&
             ((typeof characters !== 'undefined' ? characters : []).some(x => x.id === c.id) ||
              ((typeof campaigns !== 'undefined' ? campaigns : [])
                .find(x => x.id === (typeof activeCampaign !== 'undefined' ? activeCampaign : null)) || {})
                .mine === true)
             ? presentButtonHtml({ campaignId: typeof activeCampaign !== 'undefined' ? activeCampaign : null,
                 characterId: c.id, title: c.name, label: '📣 Apresentar' }) : ''}
         </div></div></div>`;
    });
  }

  function open(id, opts) {
    opts = opts || {};
    const c = charOf(id); if (!c) return;
    window.__sheetWindowEver = true;
    const stale = document.getElementById('sheet');
    if (stale && stale.innerHTML) stale.innerHTML = '';
    if (wins.has(id)) {
      const w = wins.get(id);
      if (w.minimized) restore(id); else { unfocusBodies(id); focus(id); }
      return;
    }
    const pos = loadPos(id) || {};
    const el = document.createElement('section');
    el.className = 'sheet-win';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Ficha de ' + c.name);
    const mobile = window.matchMedia('(max-width:640px)').matches;
    const wdt = Math.min(pos.w || 860, window.innerWidth - 16);
    const hgt = Math.min(pos.h || 760,
      Math.max(300, window.innerHeight - bottomReserve() - 70));
    el.style.width = wdt + 'px'; el.style.height = hgt + 'px';
    el.style.left = Math.max(0, Math.min(pos.x != null ? pos.x : (window.innerWidth - wdt) / 2,
      Math.max(0, window.innerWidth - wdt))) + 'px';
    el.style.top = Math.max(0, Math.min(pos.y != null ? pos.y : 54,
      Math.max(0, window.innerHeight - bottomReserve() - 60))) + 'px';
    el.innerHTML = `
      <div class="win-title">
        <span class="win-grip" aria-hidden="true">⠿</span>
        <span class="win-title-text"></span>
        <span class="win-btns">
          <button type="button" class="win-btn" data-act="min" title="Minimizar" aria-label="Minimizar ficha">▁</button>
          <button type="button" class="win-btn" data-act="max" title="Maximizar/restaurar" aria-label="Maximizar ficha">▢</button>
          <button type="button" class="win-btn" data-act="close" title="Fechar" aria-label="Fechar ficha">✕</button>
        </span>
      </div>
      <div class="win-body"></div>`;
    layer.appendChild(el);
    const rec = { el, chip: null, minimized: false, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: wdt, h: hgt, cx: pos.cx, cy: pos.cy, maxed: false, readonly: !!opts.readonly };
    if (rec.readonly) {
      el.classList.add('readonly');
      const note = document.createElement('div');
      note.className = 'readonly-note';
      note.textContent = '👁 Ficha de ' + (c.ownerName || 'outro jogador') + ' — só leitura';
      el.insertBefore(note, el.querySelector('.win-body'));
    }
    wins.set(id, rec);
    el.querySelector('[data-act="min"]').onclick = () => minimize(id);
    el.querySelector('[data-act="close"]').onclick = () => close(id);
    el.querySelector('[data-act="max"]').onclick = () => toggleMax(id);
    el.addEventListener('pointerdown', () => { if (focusedId !== id && !rec.minimized) { unfocusBodies(id); focus(id); } }, true);
    makeDraggable(el.querySelector('.win-title'), el, {
      onMove: (x, y) => { rec.x = x; rec.y = y; },
      onDrop: () => savePos(id),
    });
    rec.ro = new ResizeObserver(() => {
      if (!rec.maxed && !rec.minimized) { rec.w = el.offsetWidth; rec.h = el.offsetHeight; savePos(id); }
    });
    rec.ro.observe(el);
    if (mobile) toggleMax(id, true);
    unfocusBodies(id);
    focus(id);
  }
  function toggleMax(id, force) {
    const w = wins.get(id); if (!w) return;
    w.maxed = force === true ? true : !w.maxed;
    w.el.classList.toggle('maxed', w.maxed);
    if (!w.maxed) {
      // Restaurar nunca devolve a janela pra fora da tela (posição
      // salva de outra largura não pode espremer/cortar a ficha).
      const wdt = Math.min(w.w || 860, window.innerWidth - 16);
      const hgt = Math.min(w.h || 760,
        Math.max(300, window.innerHeight - bottomReserve() - 70));
      w.w = wdt; w.h = hgt;
      w.el.style.width = wdt + 'px'; w.el.style.height = hgt + 'px';
      w.x = Math.max(0, Math.min(w.x || 0, Math.max(0, window.innerWidth - wdt)));
      w.y = Math.max(0, Math.min(w.y || 0,
        Math.max(0, window.innerHeight - bottomReserve() - 60)));
      w.el.style.left = w.x + 'px'; w.el.style.top = w.y + 'px';
      savePos(id);
    }
  }
  function minimize(id) {
    const w = wins.get(id); if (!w || w.minimized) return;
    const c = charOf(id);
    w.minimized = true;
    w.el.classList.add('hidden');
    const chip = document.createElement('div');
    chip.className = 'sheet-chip';
    chip.setAttribute('role', 'button');
    chip.setAttribute('aria-label', 'Reabrir ficha de ' + (c ? c.name : ''));
    chip.innerHTML = `<span class="chip-grip" aria-hidden="true">⠿</span><span class="chip-body">${c ? chipLabel(c) : ''}</span>`;
    const idx = [...wins.values()].filter(x => x.minimized).length - 1;
    chip.style.left = (w.cx != null ? w.cx : 12 + idx * 16) + 'px';
    chip.style.top = Math.max(8, Math.min(
      w.cy != null ? w.cy : window.innerHeight - bottomReserve() - 64 - idx * 58,
      Math.max(8, window.innerHeight - bottomReserve() - 56))) + 'px';
    chip.style.zIndex = ++zTop;
    layer.appendChild(chip);
    w.cx = Math.max(8, Math.min(parseFloat(chip.style.left) || 8,
      Math.max(8, window.innerWidth - chip.offsetWidth - 8)));
    chip.style.left = w.cx + 'px';
    w.chip = chip;
    makeDraggable(chip, chip, {
      onMove: (x, y) => { w.cx = x; w.cy = y; },
      onClick: () => restore(id),
      onDrop: () => savePos(id),
    });
    if (focusedId === id) {
      focusedId = null; window.__sheetBody = null;
      const next = [...wins.entries()].find(([, x]) => !x.minimized);
      if (next) focus(next[0]); else showTray(false);
    }
  }
  function restore(id) {
    const w = wins.get(id); if (!w) return;
    w.minimized = false;
    if (w.chip) { w.chip.remove(); w.chip = null; }
    w.el.classList.remove('hidden');
    unfocusBodies(id);
    focus(id);
  }
  function close(id) {
    const w = wins.get(id); if (!w) return;
    if (w.ro) { w.ro.disconnect(); w.ro = null; }
    w.el.remove(); if (w.chip) w.chip.remove();
    wins.delete(id);
    extraChars.delete(id);
    if (focusedId === id) {
      focusedId = null; window.__sheetBody = null; current = null;
      const next = [...wins.entries()].find(([, x]) => !x.minimized);
      if (next) focus(next[0]); else showTray(false);
    }
  }
  // Mestre abre a ficha de um personagem que não é dele (dados vindos do
  // servidor já conferidos): janela em só leitura, fora da lista própria.
  function openData(data, opts) {
    if (!data || data.id == null) return;
    const own = (typeof characters !== 'undefined' ? characters : []).find(c => c.id === data.id);
    if (own) { open(data.id); return; }
    extraChars.set(data.id, data);
    if (wins.has(data.id)) { const w = wins.get(data.id); if (w.minimized) restore(data.id); else { unfocusBodies(data.id); focus(data.id); } return; }
    open(data.id, Object.assign({ readonly: true }, opts || {}));
  }
  window.SheetWindows = { open, openData, close, minimize, restore, focus, refreshChips,
    isOpen: id => wins.has(id), focused: () => focusedId };
  // Abrir ficha = abrir janela (substitui a rolagem até a ficha na página)
  window.openSheet = id => open(id);
})();
