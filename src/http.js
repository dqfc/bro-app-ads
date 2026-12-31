export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
};

export const TYPES = { png: 'image/png', mp4: 'video/mp4', m4a: 'audio/mp4', mp3: 'audio/mpeg' };

export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { ...CORS, 'cache-control': 'no-store' } });

/** Sends bytes, honouring a single Range. */
export function serve(request, bytes, type) {
  const size = bytes.byteLength;
  const headers = new Headers({
    ...CORS,
    'content-type': type,
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=86400',
    'x-content-type-options': 'nosniff',
  });
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (request.method !== 'GET' || !range || !(range[1] || range[2])) {
    headers.set('content-length', String(size));
    return new Response(request.method === 'HEAD' ? null : bytes, { headers });
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    headers.set('content-range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', `bytes ${start}-${end}/${size}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
