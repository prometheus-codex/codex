// CODEX — service worker leve (PWA instalável).
// Regras: cache SÓ de estáticos, versionado; HTML e API sempre
// network-first (API nunca entra em cache — ficha/rolagem/chat são
// dados vivos). Ao publicar versão nova, troque CACHE_VERSION: o SW
// novo assume na hora (skipWaiting + clients.claim), apaga o cache
// velho e avisa as abas pra recarregar suave (sem prender versão velha).
'use strict';

const CACHE_VERSION = 'codex-v38';
const STATIC_CACHE = CACHE_VERSION + '-static';
const PRECACHE = [
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/theme.js',
  '/image-ratio.js',
  '/library.js',
  '/spell-details.js',
  '/rules.js',
  '/progression.js',
  '/choices.js',
  '/app.js',
  '/macros-backup.js',
  '/windows.js',
  '/wizard.js',
  '/map.js',
  '/history.js',
  '/gm.js',
  '/world.js',
  '/present.js',
  '/leva2.js',
  '/campaign-plus.js',
  '/social.js',
  '/call.js',
  '/leva3.js',
  '/t20-gm.js',
  '/t20-homebrew.js',
  '/tormenta.js'
  // t20-data.js (biblioteca T20) fora do precache, igual libdata-*:
  // entra no cache quando o modo Tormenta 20 é usado.
  // libdata-*.js e class-details.js NÃO entram no precache: são
  // ~390 KB que só quem abre a Biblioteca/Escudo usa. Eles entram
  // no cache em tempo de uso (cache-first abaixo), então cada
  // atualização do site não obriga todo aparelho a baixar tudo.
];

// cache.put pode rejeitar (resposta parcial 206, quota, etc.):
// nunca deixa isso derrubar a resposta nem virar rejeição solta.
async function safeCachePut(cache, key, res) {
  try {
    if (!res || !res.ok || res.status === 206) return;
    await cache.put(key, res);
  } catch (e) { /* cache é otimização, não requisito */ }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    // cache:'reload' fura o cache HTTP: a versão nova baixa os
    // estáticos fresquinhos do servidor, nunca os velhos do aparelho.
    await Promise.all(PRECACHE.map(async url => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        await safeCachePut(cache, url, res);
      } catch (e) { /* offline na instalação: entra no próximo uso */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k !== STATIC_CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
    // Avisa as abas abertas: tem versão nova assumindo. A página
    // recarrega suave (uma vez) pra não ficar com JS velho na tela.
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ type: 'codex-sw-updated', version: CACHE_VERSION }));
  })());
});

// Clique na notificação de mensagem: foca a aba/app aberto e pede
// pra página abrir a conversa certa; sem aba aberta, abre o site.

// Web Push (site fechado): sessão começando, recap publicado.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { /* texto puro */ }
  const title = data.title || 'CODEX';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Novidade na sua campanha.',
    icon: '/icon-192.png', badge: '/icon-192.png',
    tag: data.tag || 'codex-campanha',
    data: { url: data.url || '/' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const chatId = event.notification.data && event.notification.data.chatId;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) {
        await client.focus();
        if (chatId) client.postMessage({ type: 'codex-open-chat', chatId });
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow('/');
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return; // escrita: direto pra rede, sem SW no meio
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fontes etc.: rede normal
  if (url.pathname.startsWith('/api/')) return; // API: NUNCA cachear
  const isHtml = req.mode === 'navigate' || url.pathname === '/' ||
    url.pathname.endsWith('.html');
  if (isHtml) {
    // Network-first: HTML novo sempre que houver rede; cache só de
    // emergência offline (última cópia boa).
    event.respondWith((async () => {
      try {
        // Preserva a query da navegação (links com ?... não caem na
        // raiz sem parâmetros).
        const res = await fetch(req.url,
          { cache: 'no-cache', credentials: 'same-origin' });
        if (res.ok && !url.search) {
          const cache = await caches.open(STATIC_CACHE);
          await safeCachePut(cache, '/', res.clone());
        }
        return res;
      } catch (e) {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(req, { ignoreSearch: true }) ||
          await cache.match('/');
        if (cached) return cached;
        throw e;
      }
    })());
    return;
  }
  // Estáticos (JS/ícones/manifest): cache-first versionado, com
  // atualização em segundo plano pra próxima abertura.
  event.respondWith((async () => {
    const cache = await caches.open(STATIC_CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(async res => {
      await safeCachePut(cache, req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  })());
});
