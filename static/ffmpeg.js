// ffmpeg compiled to WebAssembly. Slow, but it needs no codec support from the browser.
const SIZE = 12_200_000; // compressed download, for the percentage
let wasm;

async function download(onStatus) {
  if (wasm) return wasm;
  const res = await fetch('/vendor/ffmpeg/core.wasm.bin');
  if (!res.ok) throw new Error('Could not download the converter');
  let got = 0;
  const count = new TransformStream({
    transform(chunk, out) {
      got += chunk.byteLength;
      onStatus(`Downloading converter ${Math.min(99, Math.round((got / SIZE) * 100))}%`);
      out.enqueue(chunk);
    },
  });
  const plain = res.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'));
  const bytes = await new Response(plain).arrayBuffer();
  return (wasm = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' })));
}

/** makeArgs(info, shrink) returns ffmpeg output options. info: { seconds, hasVideo, hasAudio } */
export async function ffmpeg(file, { mime, max, limitSeconds = Infinity, makeArgs, onStatus, signal }) {
  const wasmURL = await download(onStatus);
  const { FFmpeg } = await import('/vendor/ffmpeg/index.js');
  const ff = new FFmpeg();
  signal.addEventListener('abort', () => ff.terminate());
  try {
    onStatus('Starting converter');
    await ff.load({ coreURL: new URL('/vendor/ffmpeg/core.js', location.href).href, wasmURL });
    signal.throwIfAborted();
    let log = '';
    ff.on('log', ({ message }) => { log = (log + message + '\n').slice(-20000); });
    await ff.createDir('/in');
    await ff.mount('WORKERFS', { blobs: [{ name: 'file', data: file }] }, '/in');
    await ff.exec(['-hide_banner', '-i', '/in/file']);
    const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(log) || [];
    if (!s) throw new Error('That file could not be read');
    const seconds = Math.min(limitSeconds, h * 3600 + m * 60 + Number(s));
    const info = { seconds, hasVideo: /Stream #.*Video:/.test(log), hasAudio: /Stream #.*Audio:/.test(log) };
    ff.on('progress', ({ time }) => {
      const done = Math.max(0, Math.min(1, time / 1e6 / seconds));
      onStatus(`Compressing ${(done * 100).toFixed(1)}% (slower method)`);
    });
    for (let shrink = 1, tries = 0; tries < 4; tries++) {
      onStatus('Compressing 0% (slower method)');
      const code = await ff.exec(['-y', '-i', '/in/file', ...makeArgs(info, shrink), '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4', '/out']);
      if (code !== 0) throw new Error('That file could not be converted');
      const out = await ff.readFile('/out');
      if (out.byteLength <= max) return new Blob([out], { type: mime });
      shrink *= Math.min(0.9, (max / out.byteLength) * 0.93);
    }
    throw new Error('Could not get this file under 10 MB');
  } finally {
    ff.terminate();
  }
}
