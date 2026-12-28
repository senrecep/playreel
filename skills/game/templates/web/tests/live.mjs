// Plays the built file as a stranger gets it: in a sandboxed iframe, with real keys and a real clock.
// Run after a build: node tests/live.mjs [keys to hold, for example ArrowUp ArrowRight] [--slow: also the seconds until play on a line of 9 Mbit/s]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { args } from './page.ts';

const html = readFileSync('dist/index.html'), keys = process.argv.slice(2).filter((a) => a !== '--slow');
const frame = '<body style="margin:0"><iframe sandbox="allow-scripts" src="/game" style="border:0;width:100vw;height:100vh"></iframe>';
const server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(q.url === '/' ? frame : html); });
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${server.address().port}/`;
mkdirSync('shots', { recursive: true });

const problems = [], head = String(html).match(/<head>[^]*?<\/head>/)?.[0] ?? '';
if (/<title>My game</.test(head) || /content="My game"/.test(head)) problems.push('index.html still calls it "My game"');
if (/(name="description"|og:description")\s+content=""/.test(head)) problems.push('index.html has no description');
const browser = await chromium.launch({ channel: 'chromium', args });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// The frame refuses the focus that Phaser asks for and the pointer lock of a first-person game. A game must go on without them.
const refused = /focus-without-user-activation|Blocked pointer lock/;
page.on('console', (m) => { if (m.type() === 'error' && !refused.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(String(e)));
page.on('request', (r) => { if (!r.url().startsWith(home) && !/^(blob|data):/.test(r.url())) problems.push(`asks the network for ${r.url()}`); });

await page.goto(home);
const game = page.frames()[1];
await game.waitForSelector('canvas', { timeout: 60000 });
await page.waitForTimeout(2000);
await page.screenshot({ path: 'shots/live-0.png' });
await page.mouse.click(640, 360);
await page.keyboard.press('Space');
for (const key of keys) await page.keyboard.down(key);
const frames = game.evaluate(() => new Promise((done) => {
  const times = [];
  let last = performance.now();
  const end = last + 5000;
  requestAnimationFrame(function next(now) {
    times.push(now - last); last = now;
    if (now < end) return requestAnimationFrame(next);
    times.sort((a, b) => a - b);
    done({ frames: times.length, medianMs: +times[times.length >> 1].toFixed(1), p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(1), longestMs: +times.at(-1).toFixed(1), over50: times.filter((t) => t > 50).length });
  });
}));
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/live-1.png' });
// Once more, because a gun that fires once for each press needs a new press.
for (const key of keys) { await page.keyboard.up(key); await page.keyboard.down(key); }
const speed = await frames;
await page.screenshot({ path: 'shots/live-2.png' });
if (await game.evaluate(() => '__GAME__' in window)) problems.push('the test hook is in the release build');
const gpu = await game.evaluate(async () => (await navigator.gpu?.requestAdapter())?.info?.architecture || 'no WebGPU');
let secondsUntilPlay;
if (process.argv.includes('--slow')) { // Without the frame, whose download would not be slowed down. Latency as on a phone.
  const other = await browser.newPage(), line = await other.context().newCDPSession(other);
  await line.send('Network.enable');
  await line.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
  const from = performance.now();
  await other.goto(`${home}game`);
  await other.waitForSelector('#load.gone', { state: 'attached', timeout: 120000 });
  secondsUntilPlay = +((performance.now() - from) / 1000).toFixed(1);
}
console.log(JSON.stringify({ ...speed, megabytes: +(html.length / 1e6).toFixed(2), secondsUntilPlay, gpu, problems }));
await browser.close();
server.close();
process.exitCode = problems.length ? 1 : 0;
