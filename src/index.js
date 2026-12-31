import { admin } from './admin.js';
import { CORS, json, serve, TYPES } from './http.js';

// Each ad shown promotes one of these, with equal chance.
const ADVERTISERS = [
  { advertiser: 'Bro app', clickUrl: 'https://bro-app.adsmopaiv.workers.dev' },
  { advertiser: 'Hi', clickUrl: 'https://hi.tnwsk.cyou/' },
  { advertiser: 'tnwsk-geo', clickUrl: 'https://geo.tnwsk.cyou' },
  { advertiser: 'AlterFive GDPS', clickUrl: 'https://altr5.x10.network' },
  { advertiser: 'Ho Seh Bo', clickUrl: 'https://roblox.tnwsk.cyou' },
  { advertiser: 'Google', clickUrl: 'https://www.google.com' },
];
const CLOSE_AFTER_MS = 5000;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

async function inventory(env, origin) {
  const { results } = await env.DB.prepare(
    'SELECT id, kind, ext FROM items WHERE enabled = 1 ORDER BY created',
  ).all();
  const link = (item) => `${origin}/media/${item.id}.${item.ext}`;
  const music = results.filter((i) => i.kind === 'music').map(link);
  return results.filter((i) => i.kind !== 'music').map((i) => ({
    id: i.id,
    type: i.kind,
    mediaUrl: link(i),
    musicUrl: (i.kind === 'image' && pick(music)) || null,
    ...pick(ADVERTISERS),
    buttonText: 'Get now',
    closeAfterMs: CLOSE_AFTER_MS,
  }));
}

async function roll(url, env) {
  const type = url.searchParams.get('type') || 'any';
  if (!['any', 'image', 'video'].includes(type)) {
    return json({ error: 'type must be any, image or video' }, 400);
  }
  const exclude = (url.searchParams.get('exclude') || '').split(',');
  const pool = (await inventory(env, url.origin)).filter((ad) => type === 'any' || ad.type === type);
  if (!pool.length) return json({ error: 'no ads available' }, 404);
  const fresh = pool.filter((ad) => !exclude.includes(ad.id));
  return json(pick(fresh.length ? fresh : pool));
}

async function media(request, env, url) {
  const [, id, ext] = /^\/media\/([\w-]+)\.(\w+)$/.exec(url.pathname) || [];
  const item = id && await env.DB.prepare('SELECT ext FROM items WHERE id = ?').bind(id).first();
  if (!item || item.ext !== ext) return json({ error: 'not found' }, 404);
  const bytes = await env.MEDIA.get(id, { type: 'arrayBuffer', cacheTtl: 86400 });
  return bytes ? serve(request, bytes, TYPES[ext]) : json({ error: 'not found' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/secret/')) return await admin(request, env, url);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'method not allowed' }, 405);
      if (url.pathname === '/') {
        return new Response('{"online": true}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
      if (url.pathname.startsWith('/media/')) return await media(request, env, url);
      if (url.pathname === '/v1/ad') return await roll(url, env);
      if (url.pathname === '/v1/ads') return json({ ads: await inventory(env, url.origin) });
      return json({ error: 'not found' }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: 'server error' }, 500);
    }
  },
};
