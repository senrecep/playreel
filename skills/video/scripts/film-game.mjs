#!/usr/bin/env node
// Films a running game, one picture per rule step, so a slow computer drops no frame and the same seed gives the same film. No sound.
// Run it in the folder of a game with the test hook of the web template (window.__GAME__ with ready, seed, state, advance). It opens a visible window.
// node film-game.mjs <route.mjs | seconds> [-o out/take.mp4] [--fps 60] [--size 1280x720] [--seed 1] [--scenario name] [--query off=grain] [--url http://...] [--headless]
// --fps 60, 30, 20 or 15: the rules of the template run 60 times a second, and other numbers give uneven steps.
// The route is a file: export default async ({ page, film, until, mark }) => { ... }. See references/film-a-game.md.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/**
 * Runs in the page before the game does. Random numbers follow the seed at once. Time is real while the game loads, and stands still after `__film.start()`:
 * then only `__film.step(ms)` moves it, for the draw loop, performance.now(), Date and animations of the page.
 * shortcut: setTimeout and setInterval keep real time. An effect that uses them needs the clock of the draw loop.
 */
export function clock(seed) {
  let random = seed, now = null, id = 0, calls = new Map();
  const g = globalThis, realFrame = g.requestAnimationFrame.bind(g), realNow = performance.now.bind(performance), realDate = Date.now, rates = new WeakMap();
  const today = Date.UTC(2026, 0, 1); // any fixed day
  Math.random = () => { // mulberry32
    random = (random + 0x6d2b79f5) >>> 0;
    let t = Math.imul(random ^ (random >>> 15), 1 | random);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  performance.now = () => now ?? realNow();
  Date.now = () => (now === null ? realDate() : Math.round(today + now));
  g.Date = new Proxy(Date, {
    apply: () => new g.Date().toString(), // Date() without new is a text
    construct: (Real, args, as) => Reflect.construct(Real, args.length ? args : [Real.now()], as),
  });
  g.Date.prototype.constructor = g.Date;
  const frame = (time) => {
    const due = calls;
    calls = new Map();
    for (const [key, call] of due) { due.delete(key); try { call(time); } catch (e) { g.reportError?.(e); } }
  };
  const load = (time) => { if (now === null) { frame(time); realFrame(load); } };
  g.requestAnimationFrame = (call) => { calls.set(++id, call); return id; };
  g.cancelAnimationFrame = (key) => { calls.delete(key); };
  realFrame(load);
  let looked = -Infinity; // real time of the last look at the animations
  /**
   * Moves the animations of the page. Rate 0 holds them between two pictures and leaves the rest as it is: a paused one stays paused, one that has ended stays
   * at its end, and onfinish comes once. A new one starts at its beginning, because the real time since then differs from take to take.
   */
  const animate = (ms) => {
    const timeline = g.document?.timeline, gap = timeline?.currentTime - looked;
    looked = timeline?.currentTime;
    for (const a of g.document?.getAnimations?.() ?? []) {
      if (a.timeline !== timeline || !a.effect || a.playState === 'finished' || a.playState === 'idle') continue; // another timeline is the scroll position
      const end = a.effect.getComputedTiming().endTime;
      if (!rates.has(a) || a.playbackRate !== 0) { // new, started again, or the game changed its rate
        const rate = a.playbackRate, first = rate < 0 ? end : 0, near = a.pending ? 0 : gap * Math.abs(rate);
        rates.set(a, rate);
        a.playbackRate = 0;
        if (a.playState === 'running' && Math.abs(a.currentTime - first) <= near) a.currentTime = first;
      } else if (a.playState === 'running') {
        const rate = rates.get(a), at = a.currentTime + ms * rate;
        if (rate > 0 ? at >= end : rate < 0 && at <= 0) { a.playbackRate = rate; rates.delete(a); a.finish(); } else a.currentTime = at;
      } else a.currentTime += 0.001; // Chromium draws a held animation that is then paused without its effect, until its time changes. This adds 0.06 ms in a second
    }
  };
  g.__film = {
    start() { now = 1e6; random = seed; animate(0); }, // the same moment in every take, however long the loading took
    /** One picture: `rules` first, then the draw loop, then a real frame, so the browser has shown it. */
    step: (ms, rules) => new Promise((done) => realFrame(() => {
      now += ms;
      rules?.();
      frame(now);
      animate(ms);
      realFrame(() => done());
    })),
  };
}

/** A film from PNG pictures. It has its name only when it is whole: until then it lies beside it as `.part`. */
export function writer(out, fps) {
  const part = out.replace(/(\.[^.]*)$/, '.part$1');
  mkdirSync(dirname(resolve(out)), { recursive: true });
  // ffmpeg turns pictures into video with the old matrix bt601 unless it is told otherwise, and leaves the tags empty.
  const child = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv',
    '-c:v', 'libx264', '-crf', '16', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', part], { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '', gone = false;
  child.stderr.on('data', (text) => { said = (said + text).slice(-2000); });
  child.stdin.on('error', () => {}); // the exit code tells why
  const end = new Promise((done) => { child.on('error', (e) => { said = e.message; done(1); }); child.on('close', (code) => done(code ?? 1)); }).then((code) => { gone = true; return code; });
  const broken = () => new Error(`ffmpeg failed: ${said.trim()}`);
  return {
    async add(png) {
      if (gone) throw broken();
      if (!child.stdin.write(png)) await Promise.race([once(child.stdin, 'drain').catch(() => {}), end]);
    },
    async finish() {
      child.stdin.end();
      if (await end !== 0) { rmSync(part, { force: true }); throw broken(); }
      renameSync(part, out);
    },
    async cancel() {
      child.kill('SIGKILL'); // after a softer signal ffmpeg waits for the next picture, for ever
      await end;
      rmSync(part, { force: true });
    },
  };
}

async function main() {
  const text = { type: 'string' }, usage = 'Usage: node film-game.mjs <route.mjs | seconds> [-o take.mp4] [--fps 60, 30, 20 or 15] [--size 1280x720, even numbers] [--seed 1] [--scenario name] [--query a=b] [--url http://...] [--headless]';
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: {
    out: { ...text, short: 'o', default: 'out/take.mp4' }, fps: { ...text, default: '60' }, size: { ...text, default: '1280x720' }, seed: { ...text, default: '1' },
    scenario: text, query: { ...text, default: '' }, url: text, headless: { type: 'boolean' },
  } }); } catch (e) { console.error(`${e.message}\n${usage}`); return 2; }
  const { values: o, positionals } = parsed;
  const [plan] = positionals, fps = Number(o.fps), [width, height] = o.size.split('x').map(Number), seed = Number(o.seed), even = (n) => n > 0 && n % 2 === 0;
  if (positionals.length !== 1 || !(fps > 0) || !even(width) || !even(height) || !Number.isInteger(seed) || !extname(o.out) || !(Number(plan) > 0 || existsSync(plan))) {
    console.error(usage);
    return 2;
  }
  const route = Number(plan) > 0 ? ({ film }) => film(Number(plan)) : (await import(pathToFileURL(resolve(plan)))).default;
  const project = createRequire(join(process.cwd(), 'package.json'));
  let chromium, server, browser, take, home = o.url;
  try { ({ chromium } = project('@playwright/test')); } catch { console.error('No Playwright here. Run this in the folder of the game, after npm install.'); return 2; }
  const errors = [], marks = [];
  let pictures = 0;
  try {
    if (!home) {
      const { createServer } = await import(pathToFileURL(project.resolve('vite')));
      server = await createServer({ server: { host: '127.0.0.1', port: 5391, watch: null, hmr: false }, logLevel: 'error' }); // takes the next free port
      await server.listen();
      home = server.resolvedUrls.local[0];
    }
    // Headless Chromium on Linux draws WebGPU in software, so the window is visible unless --headless asks for less. A covered window would stop drawing.
    browser = await chromium.launch({ headless: !!o.headless, channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : [])] });
    const page = await browser.newPage({ viewport: { width, height } }), camera = await page.context().newCDPSession(page);
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    await page.addInitScript(clock, seed);
    const address = new URL(home);
    address.search = new URLSearchParams([['test', '1'], ...new URLSearchParams(o.query)]).toString();
    await page.goto(address.href);
    if (!await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 90_000 }).then(() => true, () => false)) {
      throw new Error(`The game never got ready: ${errors.join('; ') || 'window.__GAME__ is missing. It needs the dev server or a playtest build.'}`);
    }
    await page.evaluate(async ([n, scenario, ms]) => {
      __film.start();
      __GAME__.seed(n);
      if (scenario) __GAME__.scenario(scenario);
      for (let i = 0; i < 30; i++) await __film.step(ms); // engines average the last frames, and those of the loading differ
    }, [seed, o.scenario, 1000 / fps]);

    const state = () => page.evaluate(() => __GAME__.state());
    const mark = (name) => { marks.push({ name, at: +(pictures / fps).toFixed(3) }); };
    const one = async () => {
      // advance() resolves after the next paint, and that comes from this step: do not wait for it.
      await page.evaluate((ms) => __film.step(ms, () => { __GAME__.advance(ms); }), 1000 / fps);
      const { data } = await camera.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      await take.add(Buffer.from(data, 'base64'));
      pictures++;
    };
    const film = async (seconds) => { for (let i = Math.round(seconds * fps); i > 0; i--) await one(); };
    /** Films until the state of the game fits. Throws after `most` seconds, or a changed game would be filmed for ever. */
    const until = async (fits, most = 20) => {
      for (let i = Math.round(most * fps); i > 0; i--) { const now = await state(); if (fits(now)) return now; await one(); }
      throw new Error(`After ${most} s of film the state that the route waits for has not come: ${fits}`);
    };
    take = writer(o.out, fps);
    await route({ page, film, until, mark, state });
    if (!pictures) throw new Error('The route filmed nothing.');
    await take.finish();
    take = null;
  } finally { await take?.cancel(); await browser?.close(); await server?.close(); }
  console.log(JSON.stringify({ ok: !errors.length, file: o.out, seconds: +(pictures / fps).toFixed(3), pictures, fps, seed, marks, errors: [...new Set(errors)] }, null, 1));
  return errors.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 1; });
}
