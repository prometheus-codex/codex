// CODEX — World Building da campanha: descrições do mundo, de deuses,
// de lugares e de personagens já conhecidos, escritas pelo mestre.
// Segurança no servidor: só o dono/admin da campanha cria/modifica/apaga
// (mapServer.isOwner — o ADM entra como mestre, sem marca visível).
// Jogador da campanha só recebe tópico publicado; tópico oculto/rascunho
// nunca sai do servidor pra ele, nem o título.
'use strict';
const mapServer = require('./map-server');

const CATEGORIES = ['Mundo', 'Deuses', 'Lugares', 'Personagens conhecidos'];
const LIMITS = { topics: 500, title: 120, category: 40, text: 20000 };

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const newId = () => 'wt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Garante o campo sem tocar em dados existentes e saneia o que já houver.
function ensureWorld(campaign) {
  if (!Array.isArray(campaign.worldTopics)) campaign.worldTopics = [];
  campaign.worldTopics = campaign.worldTopics
    .filter(t => t && typeof t === 'object' && str(t.title, LIMITS.title).trim())
    .slice(0, LIMITS.topics)
    .map(t => ({
      id: str(t.id, 40) || newId(),
      title: str(t.title, LIMITS.title).trim(),
      category: str(t.category, LIMITS.category).trim() || 'Mundo',
      text: str(t.text, LIMITS.text),
      imageId: /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(t.imageId || '')) ? t.imageId : '',
      hidden: !!t.hidden,
      createdAt: t.createdAt || null,
      updatedAt: t.updatedAt || null
    }));
  return campaign;
}
function isOwner(campaign, user) { return mapServer.isOwner(campaign, user); }

// O que cada um recebe: mestre vê tudo (inclusive oculto, marcado);
// jogador só o publicado, sem campo de oculto e sem rastro dos rascunhos.
function view(campaign, user) {
  ensureWorld(campaign);
  const owner = isOwner(campaign, user);
  const topics = campaign.worldTopics
    .filter(t => owner || !t.hidden)
    .map(t => owner ? Object.assign({}, t)
      : { id: t.id, title: t.title, category: t.category, text: t.text,
          imageId: t.imageId || '', createdAt: t.createdAt, updatedAt: t.updatedAt });
  const custom = [...new Set(topics.map(t => t.category))]
    .filter(c => !CATEGORIES.includes(c)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { campaignId: campaign.id, isOwner: owner,
    categories: CATEGORIES.concat(custom), topics };
}

function cleanInput(body) {
  body = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const title = str(body.title, LIMITS.title).trim();
  if (!title) return { error: 'Dê um título ao tópico.', code: 400 };
  return {
    title,
    category: str(body.category, LIMITS.category).trim() || 'Mundo',
    text: str(body.text, LIMITS.text),
    imageId: /^img_[a-zA-Z0-9_-]{6,64}$/.test(String(body.imageId || '')) ? body.imageId : '',
    hidden: !!body.hidden
  };
}

// Criar/modificar/apagar/publicar-ocultar. Quem chama confere isOwner antes.
function action(campaign, body) {
  body = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  ensureWorld(campaign);
  const topics = campaign.worldTopics;
  const now = new Date().toISOString();
  if (body.action === 'create') {
    if (topics.length >= LIMITS.topics) {
      return { error: 'Limite de ' + LIMITS.topics + ' tópicos de World Building nesta campanha.', code: 400 };
    }
    const clean = cleanInput(body);
    if (clean.error) return clean;
    const topic = Object.assign({ id: newId(), createdAt: now, updatedAt: now }, clean);
    topics.push(topic);
    return { ok: true, topic };
  }
  const topic = topics.find(t => t.id === body.id);
  if (!topic) return { error: 'Tópico não encontrado.', code: 404 };
  if (body.action === 'update') {
    const clean = cleanInput(body);
    if (clean.error) return clean;
    Object.assign(topic, clean, { updatedAt: now });
    return { ok: true, topic };
  }
  if (body.action === 'toggle') {
    topic.hidden = body.hidden !== undefined ? !!body.hidden : !topic.hidden;
    topic.updatedAt = now;
    return { ok: true, topic };
  }
  if (body.action === 'delete') {
    campaign.worldTopics = topics.filter(t => t.id !== topic.id);
    return { ok: true, deleted: topic.id };
  }
  return { error: 'Ação inválida.', code: 400 };
}

module.exports = { CATEGORIES, LIMITS, ensureWorld, isOwner, view, action };
