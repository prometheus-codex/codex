// World Building da campanha: mundo, deuses, lugares e personagens
// conhecidos. O mestre cria/modifica/apaga e pode deixar tópico oculto
// (rascunho); jogador só recebe do servidor o que foi publicado.
(function () {
  var campId = null, isOwner = false, topics = [], categories = [];
  var filterCat = 'Todas', search = '', editing = null; // null | 'new' | id
  var draft = null, loadedFor = null;

  function box() { return document.getElementById('worldPanel'); }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function paragraphs(text) {
    return String(text || '').split(/\n{2,}/).map(function (p) {
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function captureDraft() {
    if (!editing || !document.getElementById('worldTitle')) return;
    draft = {
      title: $('worldTitle').value, category: $('worldCategory').value,
      custom: $('worldCustom').value, text: $('worldText').value,
      hidden: $('worldHidden').checked,
      imageId: draft ? draft.imageId || '' : ''
    };
  }
  function editorHtml() {
    if (!editing) return '';
    var d = draft || { title: '', category: 'Mundo', custom: '', text: '', hidden: false, imageId: '' };
    var presets = ['Mundo', 'Deuses', 'Lugares', 'Personagens conhecidos'];
    var isCustom = d.category && presets.indexOf(d.category) < 0;
    var opts = presets.map(function (c) {
      return '<option' + (d.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('') + '<option value="__custom"' + (isCustom ? ' selected' : '') + '>Outra categoria (livre)…</option>';
    return '<div class="card world-editor">' +
      '<h3>' + (editing === 'new' ? 'Novo tópico' : 'Editar tópico') + '</h3>' +
      '<label>Título</label><input id="worldTitle" maxlength="120" value="' + esc(d.title) + '" placeholder="Ex.: A deusa do amanhecer">' +
      '<label>Categoria</label><select id="worldCategory" onchange="WorldPanel.categoryChange()">' + opts + '</select>' +
      '<div id="worldCustomWrap" class="' + (isCustom ? '' : 'hidden') + '">' +
      '<label>Nome da categoria livre</label><input id="worldCustom" maxlength="40" value="' + esc(isCustom ? d.category : d.custom || '') + '" placeholder="Ex.: Fações, Lendas, Itens famosos"></div>' +
      '<label>Descrição</label><textarea id="worldText" style="min-height:160px" placeholder="Descreva o mundo, o deus, o lugar ou o personagem conhecido...">' + esc(d.text) + '</textarea>' +
      '<label>Imagem do tópico (opcional)</label>' +
      (d.imageId ? '<p><img class="world-img" src="/api/image/' + esc(d.imageId) + '" alt="Imagem do tópico"></p>' : '') +
      '<div class="row"><label class="btnlike">🖼 ' + (d.imageId ? 'Trocar imagem' : 'Enviar imagem') +
      '<input type="file" accept="image/*" class="hidden" onchange="WorldPanel.uploadImage(this)"></label>' +
      (d.imageId ? '<button type="button" class="ghost small" onclick="WorldPanel.removeImage()">Remover imagem</button>' +
        (window.presentButtonHtml ? presentButtonHtml({ campaignId: campId,
          imageId: d.imageId, title: d.title || 'World Building',
          caption: String(d.text || '').slice(0, 500),
          label: '📣 Apresentar imagem pra mesa' }) : '') : '') + '</div>' +
      '<label style="font-weight:normal"><input type="checkbox" id="worldHidden" style="width:auto"' + (d.hidden ? ' checked' : '') +
      '> 🔒 Oculto / rascunho — jogadores não veem até você publicar</label>' +
      '<div class="row" style="margin-top:8px"><button onclick="WorldPanel.save()">Salvar tópico</button>' +
      '<button class="ghost" onclick="WorldPanel.cancelEdit()">Cancelar</button></div>' +
      '<p class="err" id="worldErr"></p></div>';
  }
  function topicHtml(t) {
    var tools = '';
    if (isOwner) {
      tools = '<div class="row" style="margin-top:8px">' +
        '<button class="small" onclick="WorldPanel.edit(\'' + t.id + '\')">✏️ Editar</button>' +
        '<button class="small ghost" onclick="WorldPanel.toggle(\'' + t.id + '\')">' +
          (t.hidden ? '👁 Publicar' : '🙈 Ocultar') + '</button>' +
        (t.imageId && window.presentButtonHtml
          ? presentButtonHtml({ campaignId: campId, imageId: t.imageId,
              title: t.title, caption: String(t.text || '').slice(0, 500),
              label: '📣 Apresentar imagem pra mesa' }) : '') +
        '<button class="small ghost" onclick="WorldPanel.del(\'' + t.id + '\')">Apagar</button></div>';
    }
    return '<article class="card world-topic' + (t.hidden ? ' world-hidden' : '') + '">' +
      '<h3>' + esc(t.title) + (t.hidden ? ' <span class="world-badge">🔒 oculto</span>' : '') + '</h3>' +
      (t.imageId ? '<img class="world-img" src="/api/image/' + esc(t.imageId) + '" alt="' + esc(t.title) + '">' : '') +
      (t.text ? paragraphs(t.text) : '<p class="muted">Sem descrição ainda.</p>') + tools + '</article>';
  }
  function render() {
    var el = box(); if (!el) return;
    captureDraft();
    var q = norm(search);
    var visible = topics.filter(function (t) {
      return (filterCat === 'Todas' || t.category === filterCat) &&
        (!q || norm(t.title + ' ' + t.category + ' ' + t.text).indexOf(q) >= 0);
    });
    var cats = ['Todas'].concat(categories.filter(function (c) {
      return isOwner || topics.some(function (t) { return t.category === c; });
    }));
    var chips = cats.map(function (c) {
      var n = c === 'Todas' ? topics.length : topics.filter(function (t) { return t.category === c; }).length;
      return '<button type="button" class="' + (filterCat === c ? 'on' : '') +
        '" onclick="WorldPanel.setCat(\'' + esc(c).replace(/'/g, "\\'") + '\')">' + esc(c) + ' (' + n + ')</button>';
    }).join('');
    var groups = '';
    var shownCats = filterCat === 'Todas'
      ? categories.filter(function (c) { return visible.some(function (t) { return t.category === c; }); })
      : [filterCat];
    shownCats.forEach(function (c) {
      var list = visible.filter(function (t) { return t.category === c; });
      if (!list.length) return;
      groups += '<h3 class="world-cat">' + esc(c) + '</h3>' + list.map(topicHtml).join('');
    });
    if (!visible.length) {
      groups = '<p class="muted">' + (topics.length
        ? 'Nenhum tópico bate com esse filtro/busca.'
        : isOwner
          ? 'Nada aqui ainda. Crie o primeiro tópico: o mundo, um deus, um lugar ou um personagem conhecido. Dá pra deixar oculto como rascunho e publicar quando quiser.'
          : 'O mestre ainda não publicou nada do mundo aqui.') + '</p>';
    }
    el.innerHTML =
      '<h2>🌍 World Building</h2>' +
      '<p class="muted">Descrições do mundo, de deuses, de lugares e de personagens já conhecidos.' +
      (isOwner ? ' Você cria, modifica e apaga; tópico oculto é rascunho só seu até publicar.'
               : ' O mestre publica aqui o que o grupo já conhece.') + '</p>' +
      '<div class="notes-tabs" role="tablist" aria-label="Categorias do World Building">' + chips + '</div>' +
      '<div class="row"><input id="worldSearch" placeholder="Buscar no mundo..." value="' + esc(search) +
      '" oninput="WorldPanel.search(this.value)" style="flex:1;min-width:180px">' +
      (isOwner ? '<button onclick="WorldPanel.newTopic()">＋ Novo tópico</button>' : '') + '</div>' +
      editorHtml() + groups;
    var s = $('worldSearch');
    if (s && search) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  }
  async function load() {
    var id = campId;
    var d = await api('/api/world?campaignId=' + id);
    if (campId !== id) return;
    topics = d.topics || []; categories = d.categories || [];
    isOwner = !!d.isOwner; loadedFor = id;
    render();
  }
  function fail(e) {
    var err = $('worldErr');
    if (err) err.textContent = e.message; else alert(e.message);
  }
  async function act(body) {
    var d = await api('/api/world', Object.assign({ campaignId: campId }, body));
    await load();
    return d;
  }

  window.WorldPanel = {
    mount: function (id, owner) {
      if (campId !== id) {
        campId = id; filterCat = 'Todas'; search = ''; editing = null; draft = null; topics = [];
      }
      isOwner = !!owner;
      render();
      // Atualiza em segundo plano sem apagar o editor aberto.
      if (!editing) load().catch(function () {});
      else if (loadedFor !== id) load().catch(function () {});
    },
    close: function () { campId = null; editing = null; draft = null; },
    setCat: function (c) { filterCat = c; render(); },
    search: function (v) { search = v; render(); },
    newTopic: function () {
      editing = 'new';
      draft = { title: '', category: filterCat !== 'Todas' ? filterCat : 'Mundo',
        custom: '', text: '', hidden: false, imageId: '' };
      render();
      if ($('worldTitle')) $('worldTitle').focus();
    },
    edit: function (id) {
      var t = topics.find(function (x) { return x.id === id; });
      if (!t) return;
      editing = id;
      draft = { title: t.title, category: t.category, custom: '', text: t.text,
        hidden: !!t.hidden, imageId: t.imageId || '' };
      render();
      if ($('worldTitle')) $('worldTitle').focus();
    },
    cancelEdit: function () { editing = null; draft = null; render(); },
    categoryChange: function () {
      captureDraft();
      var custom = $('worldCategory').value === '__custom';
      $('worldCustomWrap').classList.toggle('hidden', !custom);
      if (custom) $('worldCustom').focus();
    },
    uploadImage: async function (input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      captureDraft();
      try {
        var image = window.PresentPanel
          ? await PresentPanel.compressImage(file, 1400,
              { title: 'Imagem do tópico', defaultRatio: 'original' })
          : await compressPortrait(file, { title: 'Imagem do tópico', defaultRatio: 'original', maxSide: 1400 });
        if (!image) { render(); return; } // cancelou: rascunho continua como estava
        var r = await api('/api/world-image', { campaignId: campId, image: image });
        if (!draft) draft = { title: '', category: 'Mundo', custom: '', text: '', hidden: false, imageId: '' };
        draft.imageId = r.imageId;
        render();
      } catch (e) { fail(e); }
    },
    removeImage: function () { captureDraft(); if (draft) draft.imageId = ''; render(); },
    save: async function () {
      captureDraft();
      var category = draft.category === '__custom' ? draft.custom.trim() : draft.category;
      if (!draft.title.trim()) { fail(new Error('Dê um título ao tópico.')); return; }
      if (!category) { fail(new Error('Dê um nome à categoria livre.')); return; }
      try {
        await act({ action: editing === 'new' ? 'create' : 'update',
          id: editing === 'new' ? undefined : editing,
          title: draft.title, category: category, text: draft.text,
          imageId: draft.imageId || '', hidden: draft.hidden });
        editing = null; draft = null;
        render();
      } catch (e) { fail(e); }
    },
    toggle: async function (id) {
      try { await act({ action: 'toggle', id: id }); } catch (e) { fail(e); }
    },
    del: async function (id) {
      var t = topics.find(function (x) { return x.id === id; });
      if (!confirm('Apagar o tópico "' + (t ? t.title : '') + '" do World Building?')) return;
      try {
        if (editing === id) { editing = null; draft = null; }
        await act({ action: 'delete', id: id });
      } catch (e) { fail(e); }
    }
  };
})();
