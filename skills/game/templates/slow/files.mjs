// Writes the town as files into public/slow/, as a game would deliver it that was not made by code, and weighs them.
// node tests/files.mjs           Needs the network once for gltf-transform. About 300 MB: do not put the folder into git.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { args } from './page.ts';

const out = join('public', 'slow'), npx = (...a) => execFileSync('npx', ['--yes', '@gltf-transform/cli@4.5.1', ...a], { stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 5391, watch: null, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args });
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls.local[0]}?test=1`);
  await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 120_000 });
  await page.evaluate(async () => { window.files = await __SLOW__.write(); });
  for (;;) {
    const saved = page.waitForEvent('download', { timeout: 300_000 }).catch(() => null);
    const name = await page.evaluate(async () => {
      const { value, done } = await window.files.next();
      if (done) return '';
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(value[1]), download: value[0] });
      link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      return value[0];
    });
    if (!name) break;
    await (await saved).saveAs(join(out, name));
  }
} finally { await browser.close(); await server.close(); }
// Whole numbers instead of fractions: 14 bits for a place, 10 for a normal, 12 for the picture coordinates. The second one also packs them with meshopt.
npx('quantize', join(out, 'town.glb'), join(out, 'town.small.glb'));
npx('meshopt', join(out, 'town.glb'), join(out, 'town.meshopt.glb'));
const mb = (n) => (n / 1e6).toFixed(2);
console.table(Object.fromEntries(readdirSync(out).map((name) => { const path = join(out, name); return [name, { MB: mb(statSync(path).size), 'MB gzip': mb(gzipSync(readFileSync(path)).length) }]; })));
