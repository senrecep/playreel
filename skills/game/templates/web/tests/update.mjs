// The whole way of an update: two releases at the same address, and the round goes on in the new one. Run: npm run update
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { build } from 'vite';
import { args } from './page.ts';

// Two copies inside this folder, so that they find node_modules. The second one has a changed number.
const out = 'dist-update', versions = {};
rmSync(out, { recursive: true, force: true });
for (const name of ['old', 'new']) {
  const root = join(out, `${name}-source`);
  for (const f of ['src', 'index.html', 'vite.config.ts', 'package.json', ...(existsSync('public') ? ['public'] : [])]) cpSync(f, join(root, f), { recursive: true });
  if (name === 'new') writeFileSync(join(root, 'src/tuning.ts'), `${readFileSync('src/tuning.ts', 'utf8')}Object.assign(TUNING, { release: 2 });\n`);
  await build({ root, configFile: join(root, 'vite.config.ts'), mode: 'release', logLevel: 'warn', build: { outDir: join(process.cwd(), out, name) } });
  versions[name] = JSON.parse(readFileSync(join(out, name, 'version.json'), 'utf8')).version;
}
assert.notEqual(versions.old, versions.new);
assert.match(readFileSync(join(out, 'new', '_headers'), 'utf8'), /\/assets\/\*\n {2}Cache-Control: .*immutable/);

let live = 'old';
const asked = [], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'), file = join(out, live, path);
  asked.push([live, path]);
  if (!existsSync(file)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  r.setHeader('cache-control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate');
  r.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ channel: 'chromium', args });
try {
  const page = await browser.newPage(), problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  const version = () => page.evaluate(() => document.documentElement.dataset.version);
  const playing = () => page.waitForSelector('#load.gone', { state: 'attached' });
  const round = () => page.evaluate(() => JSON.parse(localStorage.getItem('round:/')).data.state);
  /** As when somebody reads a mail and comes back to the tab. */
  const comeBack = async () => { await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(300); };

  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await playing();
  assert.equal(await version(), versions.old);
  await page.keyboard.press('Space');
  // Until the saved round is old enough. Not one second by the clock: with pictures of more than 100 ms the game runs slower than that.
  await page.waitForFunction(() => { dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('round:/') ?? 'null')?.data.state.time > 0.8; }, null, { polling: 100 });
  await comeBack();
  assert(await page.locator('#update').isHidden(), 'the same version is no news');

  live = 'new';
  await comeBack();
  await page.waitForSelector('#update:visible');
  assert(await page.locator('#menu').isHidden(), 'the notice interrupts nothing');
  await page.screenshot({ path: 'shots/12-update.png' });
  await page.getByRole('button', { name: 'Later' }).click();
  await comeBack();
  assert(await page.locator('#update').isHidden(), '"Later" holds for this version');

  await page.reload(); // A new visit gets the new version by itself. Go back to the old one for the button.
  assert.equal(await version(), versions.new);
  live = 'old';
  await page.reload();
  await playing();
  live = 'new';
  await comeBack();
  asked.length = 0;
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Update' }).click()]);
  await playing();
  assert.equal(await version(), versions.new);
  assert(asked.every(([from]) => from === 'new'), 'only files of the new version');
  const before = await round();
  assert(before.phase === 'playing' && before.time > 0.8, 'the round is still there');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForTimeout(500);
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  assert((await round()).time > before.time, 'and it goes on');
  assert.deepEqual(problems, []);
  console.log(`updated ${versions.old} to ${versions.new}, the round went on at ${before.time.toFixed(1)} s`);
} finally {
  await browser.close();
  server.close();
  rmSync(out, { recursive: true, force: true });
}
