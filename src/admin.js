import { json } from './http.js';

const MAX_BYTES = 10_000_000;
const KINDS = {
  'image/png': { kind: 'image', ext: 'png' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'audio/mp4': { kind: 'music', ext: 'm4a' },
};

const sha = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function allowed(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  let given = '';
  try {
    given = decodeURIComponent((request.headers.get('authorization') || '').replace(/^Bearer /, ''));
  } catch { return false; }
  return crypto.subtle.timingSafeEqual(await sha(given), await sha(env.ADMIN_PASSWORD));
}

const looksRight = (b, ext) =>
  ext === 'png'
    ? [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v)
    : String.fromCharCode(...b.slice(4, 8)) === 'ftyp';

async function upload(request, env, url) {
  const type = KINDS[request.headers.get('content-type')];
  if (!type) return json({ error: 'Send a PNG, MP4 or M4A. The /secret page converts other files.' }, 415);
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return json({ error: 'File is over 10 MB' }, 413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return json({ error: 'File is over 10 MB' }, 413);
  if (!looksRight(new Uint8Array(bytes, 0, Math.min(8, bytes.byteLength)), type.ext)) {
    return json({ error: 'File contents do not match its type' }, 400);
  }
  const prefix = type.kind === 'music' ? 'music' : 'ad';
  const { last } = await env.DB.prepare('UPDATE counters SET last = last + 1 WHERE prefix = ? RETURNING last')
    .bind(prefix).first();
  const id = `${prefix}${last}`;
  const original = (url.searchParams.get('name') || '').slice(0, 120);
  await env.MEDIA.put(id, bytes);
  await env.DB.prepare('INSERT INTO items (id, kind, ext, original, size, created) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, type.kind, type.ext, original, bytes.byteLength, Date.now()).run();
  return json({ id, name: `${id}.${type.ext}` }, 201);
}

/** Everything under /secret/. The page itself is static and holds nothing private. */
export async function admin(request, env, url) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (!(await env.ADMIN_LIMIT.limit({ key: ip })).success) {
    return json({ error: 'Too many requests. Wait a minute.' }, 429);
  }
  if (!(await allowed(request, env))) return json({ error: 'Wrong password' }, 401);

  const [, id] = /^\/secret\/items(?:\/([\w-]+))?$/.exec(url.pathname) || [null, null];
  const route = `${request.method} ${id ? 'one' : url.pathname === '/secret/items' ? 'all' : ''}`;
  if (route === 'GET all') {
    const { results } = await env.DB.prepare('SELECT id, kind, ext, original, size, enabled FROM items ORDER BY created DESC, rowid DESC').all();
    return json({ items: results });
  }
  if (route === 'POST all') return upload(request, env, url);
  if (route === 'PATCH one') {
    const { enabled } = await request.json().catch(() => ({}));
    if (typeof enabled !== 'boolean') return json({ error: 'enabled must be true or false' }, 400);
    const { meta } = await env.DB.prepare('UPDATE items SET enabled = ? WHERE id = ?').bind(enabled ? 1 : 0, id).run();
    return meta.changes ? json({ ok: true }) : json({ error: 'not found' }, 404);
  }
  if (route === 'DELETE one') {
    const item = await env.DB.prepare('DELETE FROM items WHERE id = ? RETURNING id').bind(id).first();
    if (!item) return json({ error: 'not found' }, 404);
    await env.MEDIA.delete(id);
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}
