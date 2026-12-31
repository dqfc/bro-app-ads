// Builds dist/: static files, the vendored libraries /secret loads, and llms.txt from guide.md.
import { gzipSync } from 'node:zlib';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
cpSync('static', 'dist', { recursive: true });
cpSync('node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2', 'dist/display.woff2');
mkdirSync('dist/vendor');
cpSync('node_modules/mediabunny/dist/bundles/mediabunny.min.mjs', 'dist/vendor/mediabunny.mjs');
cpSync('node_modules/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.min.mjs', 'dist/vendor/aac-encoder.mjs');
// Workers assets are limited to 25 MB each, so the page downloads ffmpeg gzipped and unpacks it.
cpSync('node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js', 'dist/vendor/ffmpeg/core.js');
writeFileSync('dist/vendor/ffmpeg/core.wasm.bin', gzipSync(readFileSync('node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm'), { level: 9 }));
for (const f of readdirSync('node_modules/@ffmpeg/ffmpeg/dist/esm').filter((f) => f.endsWith('.js'))) {
  cpSync(`node_modules/@ffmpeg/ffmpeg/dist/esm/${f}`, `dist/vendor/ffmpeg/${f}`);
}

const guide = readFileSync('guide.md', 'utf8').replaceAll('{{HOST}}', 'https://bro-app-ads.adsmopaiv.workers.dev');
writeFileSync('dist/llms.txt', `# Bro Ads integration guide\n\n${guide}`);
