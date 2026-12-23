// CODEX — armazenamento hospedado das imagens de mapa.
// Os bytes NÃO ficam no JSON do estado: vão para uma tabela própria no
// Postgres (codex_images, criada automaticamente) ou, sem DATABASE_URL,
// para a pasta codex-images/ ao lado do data.json (um arquivo por imagem
// + sidecar .json com os metadados). O canal do mapa guarda só a
// referência {id,w,h,name}; a rota /api/map-image/:id serve com
// ETag/Cache-Control para o celular baixar uma vez e reusar do cache.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIME_EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

function createImageStore(getPool, dataFile) {
  const dir = path.join(path.dirname(dataFile), 'codex-images');
  const safeId = id => /^[a-zA-Z0-9_-]{6,64}$/.test(String(id || '')) ? String(id) : null;

  async function init() {
    const pool = getPool();
    if (pool) {
      await pool.query(`CREATE TABLE IF NOT EXISTS codex_images (
        id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL,
        width INT, height INT, name TEXT, owner_id INT, source TEXT,
        etag TEXT, created_at BIGINT)`);
    } else {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  // Guarda os bytes e devolve a referência que o canal salva.
  async function put({ buffer, mime, w, h, name, ownerId, source }) {
    if (!MIME_EXT[mime]) throw new Error('Formato de imagem não suportado (use WebP, JPEG ou PNG).');
    const id = 'img_' + crypto.randomBytes(12).toString('hex');
    const etag = crypto.createHash('sha256').update(buffer).digest('hex');
    const dim = v => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(8192, Math.round(n))) : 0; };
    const meta = { id, mime, w: dim(w), h: dim(h), name: String(name || '').slice(0, 80),
      ownerId: ownerId || null, source: String(source || 'upload').slice(0, 40),
      bytes: buffer.length, etag, createdAt: Date.now() };
    const pool = getPool();
    if (pool) {
      await pool.query(
        'INSERT INTO codex_images(id,mime,data,width,height,name,owner_id,source,etag,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [id, mime, buffer, meta.w, meta.h, meta.name, meta.ownerId, meta.source, etag, meta.createdAt]);
    } else {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, id + '.' + MIME_EXT[mime]), buffer);
      fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(meta));
    }
    return { id, w: meta.w, h: meta.h, name: meta.name, bytes: meta.bytes, mime, source: meta.source };
  }

  async function get(id) {
    id = safeId(id);
    if (!id) return null;
    const pool = getPool();
    if (pool) {
      const r = await pool.query(
        'SELECT mime,data,width,height,name,owner_id,source,etag FROM codex_images WHERE id=$1', [id]);
      if (!r.rows.length) return null;
      const row = r.rows[0];
      return { buffer: row.data, mime: row.mime, w: row.width, h: row.height,
        name: row.name || '', ownerId: row.owner_id, source: row.source || '',
        etag: row.etag || crypto.createHash('sha256').update(row.data).digest('hex') };
    }
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
      const buffer = fs.readFileSync(path.join(dir, id + '.' + (MIME_EXT[meta.mime] || 'bin')));
      return { buffer, mime: meta.mime, w: meta.w, h: meta.h, name: meta.name || '',
        ownerId: meta.ownerId, source: meta.source || '', etag: meta.etag };
    } catch (e) { return null; }
  }

  async function remove(id) {
    id = safeId(id);
    if (!id) return;
    const pool = getPool();
    if (pool) { await pool.query('DELETE FROM codex_images WHERE id=$1', [id]); return; }
    for (const ext of ['webp', 'jpg', 'png', 'json']) {
      try { fs.unlinkSync(path.join(dir, id + '.' + ext)); } catch (e) { /* já sumiu */ }
    }
  }

  return { init, put, get, remove };
}

module.exports = { createImageStore };
