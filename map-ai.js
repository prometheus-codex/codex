// CODEX — gerador de imagens de mapa com IA (lado do servidor).
// Sem chave: Pollinations Classic (image.pollinations.ai/prompt/...) —
// grátis, sem cadastro; limites do serviço: 1 imagem a cada ~45s por IP e
// saída reduzida para caber em ~768×768 (proporção mantida), com marca
// d'água pequena do serviço.
// Com POLLINATIONS_API_KEY no ambiente: API nova (gen.pollinations.ai),
// modelo POLLINATIONS_MODEL (padrão flux), 1536×1024, sem a redução.
// MAP_AI_URL (opcional): rota própria/mock que recebe GET ?prompt=&width=&height=
// e devolve os bytes da imagem — útil para trocar de provedor ou testar.
// Nenhuma chave sai do servidor: o navegador só fala com o CODEX.
'use strict';

const STYLES = {
  masmorra: 'ancient stone dungeon interior, rooms and corridors, torches, treasure, traps, pillars and rubble',
  floresta: 'dense fantasy forest clearing, trees, undergrowth, a winding dirt path, rocks and a small stream',
  taverna: 'cozy medieval tavern interior, wooden tables and benches, fireplace, bar counter, barrels and rugs',
  cidade: 'medieval town square and streets, market stalls, stone buildings, fountain and cobblestone roads',
  caverna: 'dark natural cavern, stalactites, underground lake, glowing crystals and rocky passages',
  navio: 'wooden sailing ship deck, masts, cannons, crates, barrels, ropes and hatches',
  neve: 'snowy tundra battlefield, pine trees, frozen pond, rocks and a ruined stone circle',
  deserto: 'desert ruins, sand dunes, broken columns, oasis palm trees and ancient stone slabs'
};

function buildPrompt(description, style) {
  const styleText = STYLES[style] || STYLES.masmorra;
  const desc = String(description || '').trim().slice(0, 400);
  return [
    'top-down battlemap for a tabletop role-playing game, strict orthographic overhead view looking straight down',
    styleText,
    desc,
    'subtle square grid overlay aligned to the scene',
    'detailed terrain, furniture and props, clear readable layout for miniature movement',
    'digital painting, rich colors, soft shadows',
    'no characters, no people, no creatures, no text, no labels, no letters, no watermark, no border, no frame'
  ].filter(Boolean).join(', ');
}

// Dimensões a partir do cabeçalho (PNG/JPEG/WebP), sem biblioteca.
function parseImageSize(buf) {
  try {
    if (buf.length > 24 && buf.toString('ascii', 1, 4) === 'PNG') {
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), mime: 'image/png' };
    }
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) { // JPEG: procura SOF0/SOF2
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker === 0xc0 || marker === 0xc2) {
          return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), mime: 'image/jpeg' };
        }
        const len = buf.readUInt16BE(i + 2);
        i += 2 + len;
      }
      return { w: 0, h: 0, mime: 'image/jpeg' };
    }
    if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const kind = buf.toString('ascii', 12, 16);
      if (kind === 'VP8X') {
        return { w: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
                 h: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)), mime: 'image/webp' };
      }
      if (kind === 'VP8 ') {
        return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, mime: 'image/webp' };
      }
      if (kind === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff), mime: 'image/webp' };
      }
      return { w: 0, h: 0, mime: 'image/webp' };
    }
  } catch (e) { /* cai no padrão abaixo */ }
  return null;
}

// Lê o corpo com teto DURANTE a leitura: resposta gigante é cortada
// no limite, sem baixar tudo pra memória primeiro.
async function readLimited(res, maxBytes) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > maxBytes) throw new Error('grande demais');
    return buffer;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (e) { /* já fechou */ }
      throw new Error('grande demais');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

async function fetchImage(url, headers, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 120000);
  let res, buffer;
  try {
    res = await fetch(url, { headers: headers || {}, signal: ctrl.signal, redirect: 'follow' });
    if (res.status === 429 || res.status === 402) {
      throw new Error('O serviço de IA gratuito está no limite agora (1 imagem a cada ~45s). Espere um pouco e tente de novo.');
    }
    if (!res.ok) {
      throw new Error('O serviço de IA respondeu erro ' + res.status + '. Tente de novo em instantes.');
    }
    try {
      buffer = await readLimited(res, 8 * 1024 * 1024);
    } catch (e) {
      if (e.message === 'grande demais') throw new Error('A imagem gerada veio grande demais. Tente gerar outra.');
      throw e;
    }
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('O serviço de IA demorou demais e a geração foi cancelada. Tente de novo.');
    if (/^O serviço de IA|^A imagem gerada/.test(e.message)) throw e;
    throw new Error('Não consegui falar com o serviço de IA (' + e.message + '). Tente de novo em instantes.');
  } finally { clearTimeout(timer); }
  const mime = String(res.headers.get('content-type') || '').split(';')[0].trim();
  const parsed = parseImageSize(buffer);
  if (!parsed || !mime.startsWith('image/')) {
    throw new Error('O serviço de IA não devolveu uma imagem válida. Tente de novo.');
  }
  return { buffer, mime: parsed.mime, w: parsed.w || 1536, h: parsed.h || 1024 };
}

// Gera a imagem do mapa. Retorna {buffer,mime,w,h,provider,prompt}.
async function generateMapImage({ description, style }) {
  const prompt = buildPrompt(description, style);
  const seed = Math.floor(Math.random() * 1000000000);
  const custom = process.env.MAP_AI_URL;
  if (custom) {
    const sep = custom.includes('?') ? '&' : '?';
    const url = custom + sep + 'prompt=' + encodeURIComponent(prompt) +
      '&width=1536&height=1024&seed=' + seed;
    const img = await fetchImage(url, {}, 120000);
    return Object.assign(img, { provider: 'custom', prompt });
  }
  const key = process.env.POLLINATIONS_API_KEY;
  if (key) {
    const model = process.env.POLLINATIONS_MODEL || 'flux';
    const url = 'https://gen.pollinations.ai/image/' + encodeURIComponent(prompt) +
      '?model=' + encodeURIComponent(model) + '&width=1536&height=1024&seed=' + seed;
    const img = await fetchImage(url, { Authorization: 'Bearer ' + key }, 120000);
    return Object.assign(img, { provider: 'pollinations-key', prompt });
  }
  // Classic sem chave: pede 1536×1024, o serviço reduz p/ caber em ~768×768.
  const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
    '?width=1536&height=1024&seed=' + seed + '&nologo=true';
  const img = await fetchImage(url, {}, 150000);
  return Object.assign(img, { provider: 'pollinations-classic', prompt });
}

module.exports = { STYLES, buildPrompt, parseImageSize, generateMapImage };
