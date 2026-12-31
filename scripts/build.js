// Builds dist/: static files, and the homepage + llms.txt from guide.md.
import { gzipSync } from 'node:zlib';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Marked } from 'marked';

const HOST = 'https://bro-app-ads.adsmopaiv.workers.dev';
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

const guide = readFileSync('guide.md', 'utf8').replaceAll('{{HOST}}', HOST);
writeFileSync('dist/llms.txt', `# Bro Ads integration guide\n\n${guide}`);

const nav = [];
const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      nav.push(`<a href="#${id}">${text}</a>`);
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    },
    table(token) {
      const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`;
      return `<div class="scroll"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>\n`;
    },
  },
});
const body = marked.parse(guide);
const page = readFileSync('dist/index.html', 'utf8')
  .replace('<!--NAV-->', () => nav.join('\n'))
  .replace('<!--GUIDE-->', () => body);
writeFileSync('dist/index.html', page);
