import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The script goes behind the loading screen. In the head of a one-file page, the screen would wait for all of it. */
const scriptLast: Plugin = {
  name: 'script-last',
  transformIndexHtml: { order: 'post', handler: (html) => {
    const tag = html.match(/<script type="module"[^>]* src="[^"]*"><\/script>/)?.[0];
    return tag ? html.replace(tag, '').replace('</body>', `${tag}\n</body>`) : html;
  } },
};

/** For `npm run release`: a version in the page and in version.json, for src/update.ts, and how long browsers keep each file. */
const release: Plugin = {
  name: 'release', enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') throw new Error('index.html is missing');
    // The page names every file by its content, so the page alone tells whether anything changed.
    const version = createHash('sha256').update(page.source).digest('hex').slice(0, 10);
    page.source = String(page.source).replace('<html', `<html data-version="${version}"`);
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
    this.emitFile({ type: 'asset', fileName: '_headers', source: '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n' });
    for (const file of Object.values(bundle)) {
      if (Buffer.byteLength(file.type === 'asset' ? file.source : file.code) > 25 * 2 ** 20) this.warn(`${file.fileName} is over 25 MiB, too large for Cloudflare`);
    }
  },
};

// `vite build` makes one self-contained index.html. Files in public/ are not inlined: import assets from src/ instead.
export default defineConfig(({ mode }) => ({ base: './', plugins: [scriptLast, mode === 'release' ? release : viteSingleFile()] }));
