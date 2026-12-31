import { ffmpeg } from '/ffmpeg.js';

// Turns any image, video or audio file into an ad-ready file under 10 MB, in the browser.
const MAX = 9_950_000; // the server rejects anything over 10,000,000 bytes
const W = 720, H = 1280;
const MUSIC_SECONDS = 90;

async function image(file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This browser cannot read that image'); });
  for (let scale = 1; scale > 0.2; scale *= 0.88) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((W * scale) / 2) * 2;
    canvas.height = Math.round((H * scale) / 2) * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillRect(0, 0, canvas.width, canvas.height); // black behind transparency
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (blob && blob.size <= MAX) return blob;
  }
  throw new Error('Could not get this image under 10 MB');
}

// Low-bitrate AAC is copied as is. Safari cannot decode HE-AAC (common in Instagram videos), and
// re-encoding it would only lose quality.
async function sound(track, bitrate, copyBelow) {
  if ((await track.getCodec()) === 'aac') {
    const { averageBitrate } = await track.computePacketStats();
    if (averageBitrate <= copyBelow) return { bits: averageBitrate, options: {} };
  }
  return { bits: bitrate, options: { codec: 'aac', bitrate, numberOfChannels: 2, sampleRate: 48000, forceTranscode: true } };
}

// Fast path: the browser's own codecs.
async function convert(file, mime, makeOptions, onStatus, signal) {
  onStatus('Loading converter');
  const mb = await import('mediabunny');
  for (let shrink = 1; shrink > 0.3; shrink *= 0.8) {
    onStatus('Reading file');
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    const output = new mb.Output({
      format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }),
      target: new mb.BufferTarget(),
    });
    const options = await makeOptions(input, mb, shrink);
    if (options.audio?.codec && !(await mb.canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
    const run = await mb.Conversion.init({ input, output, tracks: 'primary', tags: {}, showWarnings: false, copy: { shiftTolerance: 1 }, ...options });
    const lost = run.discardedTracks.find((t) => t.reason !== 'discarded_by_user' && ['video', 'audio'].includes(t.track.type));
    if (!run.isValid || lost) throw new Error(`This browser cannot convert that file${lost ? ` (${lost.reason})` : ''}.`);
    signal.throwIfAborted();
    signal.addEventListener('abort', () => run.cancel().catch(() => {}));
    onStatus('Starting');
    run.onProgress = (p) => onStatus(`Compressing ${Math.round(p * 100)}%`);
    await run.execute();
    if (output.target.buffer.byteLength <= MAX) return new Blob([output.target.buffer], { type: mime });
  }
  throw new Error('Could not get this file under 10 MB');
}

// A phone-shaped H.264 video that is already small enough only needs repacking, not re-encoding.
async function ready(file, track) {
  if (file.size > MAX * 0.98 || (await track.getCodec()) !== 'avc' || (await track.getRotation())) return false;
  const width = await track.getDisplayWidth(), shape = width / (await track.getDisplayHeight());
  return width <= 1080 && shape > 0.45 && shape < 0.6;
}

// Picture size and bitrates that fit the size limit.
function plan(seconds, shrink, audioBits) {
  const total = (MAX * 8 * 0.94 * shrink) / Math.max(seconds, 1);
  const audio = total > 500_000 ? 96_000 : total > 150_000 ? 48_000 : 24_000;
  const bitrate = Math.round(Math.max(10_000, Math.min(2_500_000, total - (audioBits?.(total, audio) ?? audio))));
  const width = bitrate >= 900_000 ? 720 : bitrate >= 350_000 ? 540 : 360;
  return { audio, bitrate, width, height: (width * 16) / 9 };
}

const fastVideo = (file, onStatus, signal) => convert(file, 'video/mp4', async (input, mb, shrink) => {
  const picture = await input.getPrimaryVideoTrack();
  if (!picture) throw new Error('No video found in that file');
  if (shrink === 1 && await ready(file, picture)) return {};
  const seconds = await input.computeDuration();
  const total = (MAX * 8 * 0.94 * shrink) / Math.max(seconds, 1);
  const track = await input.getPrimaryAudioTrack();
  const audio = track && await sound(track, plan(seconds, shrink).audio, Math.min(130_000, total * 0.4));
  const { bitrate, width, height } = plan(seconds, shrink, () => (audio ? audio.bits : 0));
  return {
    video: { width, height, fit: 'fill', codec: 'avc', bitrate, frameRate: 30, forceTranscode: true, allowTransformationMetadata: false },
    audio: audio ? audio.options : {},
  };
}, onStatus, signal);

const slowVideo = (file, onStatus, signal) => ffmpeg(file, {
  mime: 'video/mp4', max: MAX, onStatus, signal,
  makeArgs({ seconds, hasVideo, hasAudio }, shrink) {
    if (!hasVideo) throw new Error('No video found in that file');
    const { audio, bitrate, width, height } = plan(seconds, shrink, hasAudio ? undefined : () => 0);
    return ['-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=${width}:${height}:flags=bilinear,setsar=1`, '-fpsmax', '30',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-b:v', `${bitrate}`, '-maxrate', `${Math.round(bitrate * 1.5)}`, '-bufsize', `${bitrate * 3}`,
      '-c:a', 'aac', '-b:a', `${audio}`, '-ac', audio > 24_000 ? '2' : '1'];
  },
});

const fastMusic = (file, onStatus, signal) => convert(file, 'audio/mp4', async (input, mb, shrink) => {
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error('No sound found in that file');
  const seconds = await input.computeDuration();
  return {
    trim: { start: 0, end: Math.min(seconds, MUSIC_SECONDS) },
    video: { discard: true },
    audio: (await sound(track, Math.round(128_000 * shrink), 140_000 * shrink)).options,
  };
}, onStatus, signal);

const slowMusic = (file, onStatus, signal) => ffmpeg(file, {
  mime: 'audio/mp4', max: MAX, limitSeconds: MUSIC_SECONDS, onStatus, signal,
  makeArgs({ hasAudio }) {
    if (!hasAudio) throw new Error('No sound found in that file');
    return ['-t', `${MUSIC_SECONDS}`, '-map', '0:a:0', '-c:a', 'aac', '-b:a', '128k', '-ac', '2'];
  },
});

/** Runs a converter, and gives up when its status has not changed for `patience` seconds with the tab visible. */
function watch(convertFile, file, onStatus, patience) {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    let idle = 0, last = 'Reading file';
    const timer = setInterval(() => {
      if (document.hidden || ++idle < patience) return;
      clearInterval(timer);
      stop.abort();
      reject(new Error(`Stuck at "${last}". Reload the page and try again.`));
    }, 1000);
    const status = (text) => {
      if (stop.signal.aborted) return;
      if (text !== last) idle = 0;
      onStatus(last = text);
    };
    convertFile(file, status, stop.signal).then(resolve, reject).finally(() => clearInterval(timer));
  });
}

async function either(fast, slow, file, onStatus) {
  try {
    return await watch(fast, file, onStatus, 20);
  } catch (e) {
    console.warn('Built-in converter failed, using ffmpeg:', e);
    return watch(slow, file, onStatus, 90);
  }
}

/** Resolves to a Blob. */
export async function compress(file, onStatus) {
  const ext = file.name.split('.').pop().toLowerCase();
  const kind = file.type.split('/')[0];
  if (kind === 'image') return image(file);
  if (kind === 'video' || ['mov', 'mp4', 'mkv', 'webm', 'avi'].includes(ext)) return either(fastVideo, slowVideo, file, onStatus);
  if (kind === 'audio' || ['mp3', 'm4a', 'wav', 'ogg', 'flac'].includes(ext)) return either(fastMusic, slowMusic, file, onStatus);
  throw new Error('Choose an image, video or audio file');
}
