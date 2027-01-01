#!/usr/bin/env node
// What one picture of the game costs the graphics card and the processor, view by view. Run it in the folder of the game. It opens a visible window.
// node measure.mjs [view,view@2000 ...] [--keys KeyW,ShiftLeft] [--size 2560x1440] [--limit 11] [--query off=grain] [--out shots/measure] [--url http://...] [--against http://...] [--rounds 4]
//   [--list 20] names the 20 dearest things of one picture: how often each is drawn, in which pass, with how many triangles. three.js only. All of them stand in measure.json.
//   [--run 10] plays on for 10 s after each view, with the --keys held: garbage for each picture and in a minute, and the longest gap between two pictures, of the page (longestMs) and of the card (cardStoodMs).
//   The counter of the page goes on while the card stands still over a new shader or picture, so only the second shows that. [--longest 50] fails when one of the two is above it.
//   For the first shot or the first explosion take a scenario() that starts just before it. [--slow 6] makes the processor six times slower.
// --against is the old build and --url the new one: both are opened by turns, old, new, old, new, so heat and other programs hit both alike.
//   To time one switch give the same address twice: --url 'http://localhost:5173/?off=ao' --against http://localhost:5173
// A view is `start` or a scenario() of the game; `@2000` plays on for 2000 ms with the --keys held. Then the world stands still.
// Before each visit it waits up to a minute until other programs leave the processor alone, and writes down what was left.
// It times every pass from outside, with WebGPU and with WebGL 2. A game with the hook window.__GAME__ is measured from the same state each time.
//   A game without one is measured as it runs, in the one view `start`, so two runs see different moments. The hook: references/existing-game.md.
import { execFile } from 'node:child_process';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { eye, projectHere, serve } from './eye.mjs';

/** Below this share of its highest clock the card saves power, and the same picture takes longer. */
const AWAKE = 0.7, TRIES = 3;
/** So many times of the card make a middle value. A slow game gets up to PATIENCE ms to show them. */
const ENOUGH = 10, PATIENCE = 30_000;
/** Above this percent of all cores other programs disturb: most of all the time until a game is ready. */
const QUIET = 15;
/** A page that has drawn so many pictures for so many ms and still has no hook will not get one. A template sets it only when everything is loaded. */
const ALONE = { pictures: 60, ms: 8000 }, GIVE_UP = 90_000;

/** Runs in the page before the game does. Collects into window.__measure while `on` is true. */
export function probe() {
  const PASSES = 256;
  const M = globalThis.__measure = { on: false, card: '', gpu: [], cpu: [], frame: [], draws: 0, triangles: 0, passes: 0, missed: 0, pictures: 0, since: 0, playing: false, ended: 0, stood: 0 };
  let device, gl, timer, counting = false, used = 0, draws = 0, corners = 0, last = 0, waiting = null, busy = false, tools, stove, hot = false;

  const adapter = globalThis.GPUAdapter?.prototype, plain = adapter?.requestDevice;
  if (plain) adapter.requestDevice = async function (wish = {}) {
    const extra = this.features.has('timestamp-query') ? ['timestamp-query'] : [];
    device = await plain.call(this, { ...wish, requiredFeatures: [...new Set([...(wish.requiredFeatures ?? []), ...extra])] });
    M.card = [this.info?.vendor, this.info?.architecture, this.info?.description].filter(Boolean).join(' ');
    return device;
  };
  const CORNERS = { drawArrays: (a) => a[2], drawElements: (a) => a[1], drawArraysInstanced: (a) => a[2] * a[3], drawElementsInstanced: (a) => a[1] * a[4], drawRangeElements: (a) => a[3] };
  const before = (type, names, each) => {
    for (const name of names) {
      const own = type?.prototype[name];
      if (own) type.prototype[name] = function (...args) { return each.call(this, own, args, name); };
    }
  };
  before(globalThis.GPUCommandEncoder, ['beginRenderPass', 'beginComputePass'], function (own, args) {
    if (!counting || !tools) return own.apply(this, args);
    if (used >= PASSES) { M.missed++; return own.apply(this, args); }
    const plan = args[0] ?? {}, theirs = plan.timestampWrites;
    plan.timestampWrites = { querySet: tools.set, beginningOfPassWriteIndex: used * 2, endOfPassWriteIndex: used * 2 + 1 };
    used++;
    try { return own.call(this, plan); } finally { plan.timestampWrites = theirs; }
  });
  before(globalThis.GPURenderPassEncoder, ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect'], function (own, args) { draws++; if (typeof args[0] === 'number') corners += args[0] * (args[1] ?? 1); return own.apply(this, args); }); // indirect draws keep their size to themselves
  before(globalThis.WebGL2RenderingContext, Object.keys(CORNERS), function (own, args, name) {
    draws++;
    if (args[0] === 4) corners += CORNERS[name](args); // 4 is gl.TRIANGLES
    if (gl !== this && !device) {
      gl = this; timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const names = gl.getExtension('WEBGL_debug_renderer_info');
      M.card = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    }
    return own.apply(this, args);
  });

  // A BatchedMesh of three draws many things with one call of this extension.
  before(globalThis.WebGL2RenderingContext, ['getExtension'], function (own, args) {
    const tool = own.apply(this, args), plain = tool?.multiDrawElementsWEBGL;
    if (args[0] === 'WEBGL_multi_draw' && plain && !tool.counted) {
      tool.counted = true;
      tool.multiDrawElementsWEBGL = function (...a) { draws++; if (a[0] === 4) for (let i = 0; i < a[6]; i++) corners += a[1][a[2] + i]; return plain.apply(this, a); };
    }
    return tool;
  });

  const begin = () => {
    used = draws = corners = 0;
    if (waiting && gl.getQueryParameter(waiting, gl.QUERY_RESULT_AVAILABLE)) {
      if (M.on && !gl.getParameter(timer.GPU_DISJOINT_EXT)) M.gpu.push(gl.getQueryParameter(waiting, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(waiting); waiting = null;
    }
    if (!M.on) return;
    if (device?.features.has('timestamp-query')) {
      const bytes = PASSES * 16;
      tools ??= { set: device.createQuerySet({ type: 'timestamp', count: PASSES * 2 }), near: device.createBuffer({ size: bytes, usage: 0x0200 | 0x0004 }), out: device.createBuffer({ size: bytes, usage: 0x0008 | 0x0001 }) }; // QUERY_RESOLVE | COPY_SRC, COPY_DST | MAP_READ
      counting = !busy;
    } else if (timer && !waiting) { waiting = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, waiting); counting = true; }
  };
  const end = () => {
    if (!counting) return;
    counting = false;
    if (!device) return gl.endQuery(timer.TIME_ELAPSED_EXT);
    if (!used) return;
    M.passes = used;
    const count = used, { set, near, out } = tools, pen = device.createCommandEncoder();
    pen.resolveQuerySet(set, 0, count * 2, near, 0);
    pen.copyBufferToBuffer(near, 0, out, 0, count * 16);
    device.queue.submit([pen.finish()]);
    busy = true;
    out.mapAsync(1).then(() => {
      const t = new BigUint64Array(out.getMappedRange(0, count * 16));
      let sum = 0;
      for (let i = 0; i < count; i++) if (t[i * 2 + 1] > t[i * 2]) sum += Number(t[i * 2 + 1] - t[i * 2]);
      out.unmap(); busy = false;
      if (M.on && sum) M.gpu.push(sum / 1e6);
    }, () => { busy = false; });
  };
  /** A card that waits for us half of the time lowers its clock. Work of our own between the pictures keeps it awake, and no time contains it. */
  const heat = async () => {
    if (hot || !device) return;
    hot = true;
    const d = device;
    if (!stove) {
      const line = d.createComputePipeline({ layout: 'auto', compute: { entryPoint: 'main', module: d.createShaderModule({ code: `
        @group(0) @binding(0) var<storage, read_write> a: array<f32>;
        @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { var x = a[g.x]; for (var i = 0u; i < 1500u; i++) { x = sin(x + f32(i)); } a[g.x] = x; }` }) } });
      const buffer = d.createBuffer({ size: 1 << 20, usage: 0x0080 }); // STORAGE
      stove = { line, bind: d.createBindGroup({ layout: line.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }) };
    }
    const pen = d.createCommandEncoder(), pass = pen.beginComputePass();
    pass.setPipeline(stove.line); pass.setBindGroup(0, stove.bind);
    for (let i = 0; i < 30; i++) pass.dispatchWorkgroups(4096);
    pass.end(); d.queue.submit([pen.finish()]);
    await d.queue.onSubmittedWorkDone(); // never more than one at a time, so a slow card does not choke
    hot = false;
  };

  /** When the card is through with a picture. The gap between two such moments is how long it stood, whatever the page counted. */
  const ended = () => { const now = performance.now(); if (M.ended) M.stood = Math.max(M.stood, now - M.ended); M.ended = now; };
  let fence = null;
  const follow = () => {
    if (device) return void device.queue.onSubmittedWorkDone().then(ended, () => {});
    if (!gl || fence) return;
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const ask = () => { if (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return setTimeout(ask, 2); gl.deleteSync(fence); fence = null; ended(); };
    setTimeout(ask, 2);
  };

  // All callbacks of the page run inside one of ours, so one picture is one measurement.
  const real = globalThis.requestAnimationFrame.bind(globalThis);
  let next = new Map(), now = new Map(), id = 0, booked = false;
  const frame = (time) => {
    booked = false; now = next; next = new Map();
    begin();
    const from = performance.now();
    for (const [key, call] of now) { now.delete(key); try { call(time); } catch (e) { globalThis.reportError?.(e); } }
    const spent = performance.now() - from;
    end();
    if (draws && !M.pictures++) M.since = from;
    if (M.playing && draws) follow();
    if (!M.on) { last = 0; return; }
    if (draws) { M.cpu.push(spent); M.draws = draws; M.triangles = Math.round(corners / 3); }
    if (last) M.frame.push(time - last);
    last = time;
    heat().catch(() => {});
  };
  globalThis.requestAnimationFrame = (call) => { next.set(++id, call); if (!booked) { booked = true; real(frame); } return id; };
  globalThis.cancelAnimationFrame = (key) => { next.delete(key); now.delete(key); };
}

/** Runs in the page of a game without a hook. Such a game plays on by itself, so there is only time to wait for. */
export function standIn() {
  globalThis.__GAME__ = { alone: true, ready: true, seed() {}, advance: (ms) => new Promise((done) => {
    const end = performance.now() + ms;
    requestAnimationFrame(function next() { if (performance.now() < end) requestAnimationFrame(next); else done(); });
  }) };
}

/** What the page has: 'hook', 'alone' for a game that draws and has none, or '' as long as nobody can tell. */
export function found({ pictures, ms }) {
  const { __GAME__: hook, __measure: M } = globalThis;
  if (hook) return hook.ready ? 'hook' : '';
  return M.pictures >= pictures && performance.now() - M.since >= ms ? 'alone' : '';
}

/** Why a page cannot be measured. The errors come last: often they are only a missing icon. */
export const refusal = ({ hook, pictures }, errors) => `${hook ? 'window.__GAME__ is there, but its `ready` never became true.' : `window.__GAME__ is missing${pictures ? '' : ', and the page drew nothing with WebGPU or WebGL 2 in requestAnimationFrame'}.`} A game made with the templates has it on the dev server and in a playtest build. For any other game: references/existing-game.md.${errors.length ? `\nErrors in the page:\n${[...new Set(errors)].join('\n')}` : ''}`;

/** Runs in the page: lets the game go on in real time. Memory that grows is garbage to come, and memory that falls is the collector at work. */
async function playOn(ms) {
  const heap = () => performance.memory?.usedJSHeapSize ?? 0, next = () => new Promise(requestAnimationFrame);
  let last = await next(), before = heap(), made = 0, longest = 0, pictures = 0;
  const from = last;
  Object.assign(__measure, { playing: true, ended: 0, stood: 0 });
  while (last - from < ms) {
    if (!__GAME__.alone) void __GAME__.advance(Math.min(100, Math.max(0, performance.now() - last)));
    const time = await next(), now = heap();
    made += Math.max(0, now - before); before = now;
    longest = Math.max(longest, time - last); last = time; pictures++;
  }
  __measure.playing = false;
  const stood = Math.max(__measure.stood, __measure.ended ? performance.now() - __measure.ended : 0); // it may stand still now
  return { stood: +stood.toFixed(1), garbage: performance.memory ? +((made / 1e6) * (60_000 / (last - from))).toFixed(1) : null, each: performance.memory ? +(made / 1e3 / pictures).toFixed(1) : null, longest: +longest.toFixed(1) };
}
/** Runs in the page: every draw of one picture. Between two of these calls the game draws once. */
const oneList = () => new Promise((done) => requestAnimationFrame(() => { __eye.list = []; requestAnimationFrame(() => { const { list } = __eye; __eye.list = null; done(list); }); }));
/** The draws of one picture by name and pass, the most draws first. */
export function tally(list) {
  const all = new Map();
  for (const { name, pass, triangles } of list) {
    const key = `${pass}|${name}`, row = all.get(key) ?? { name, pass, draws: 0, triangles: 0 };
    row.draws++; row.triangles += Math.round(triangles); all.set(key, row);
  }
  return [...all.values()].sort((a, b) => b.draws - a.draws || b.triangles - a.triangles);
}
const at = (list, q) => (list.length ? +[...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))].toFixed(2) : null);

/** The lines of the table, and what is wrong with them. `blank` is the time between two pictures of an empty page. */
export function judge(views, { blank, limit = Infinity, longest = Infinity }) {
  const rows = [], problems = [], notes = [];
  for (const v of views) {
    const row = { view: v.view, gpuMs: at(v.gpu, 0.5), p10: at(v.gpu, 0.1), p90: at(v.gpu, 0.9), cpuMs: at(v.cpu, 0.5), frameMs: at(v.frame, 0.5), longestMs: v.run?.longest ?? null, cardStoodMs: v.run?.stood ?? null, 'garbage kB/picture': v.run?.each ?? null, 'garbage MB/min': v.run?.garbage ?? null, draws: v.draws, triangles: v.triangles ?? null, passes: v.passes || null, MHz: v.mhz ?? null, 'load %': v.load ?? null, 'cpu before %': v.before ?? null };
    rows.push(row);
    if (/swiftshader|llvmpipe|software|basic render/i.test(v.card)) problems.push(`${v.view}: drawn in software (${v.card}), so the times say nothing about a graphics card`);
    else if (v.gpu.length < ENOUGH && v.gpu.length && v.frame.length < ENOUGH * 3) notes.push(`${v.view}: the game shows only ${+(1000 / row.frameMs).toFixed(1)} pictures a second, so the card was timed only ${v.gpu.length} times`);
    else if (v.gpu.length < ENOUGH) problems.push(`${v.view}: only ${v.gpu.length} times came from the card. Does the browser have timer queries, and does the game draw in requestAnimationFrame?`);
    else if (row.gpuMs > limit) problems.push(`${v.view}: ${row.gpuMs} ms, the limit is ${limit}`);
    if (row.longestMs > longest) problems.push(`${v.view}: one picture stood for ${row.longestMs} ms, the limit is ${longest}`);
    if (row.cardStoodMs > longest) problems.push(`${v.view}: the card finished no picture for ${row.cardStoodMs} ms, the limit is ${longest}`);
    if (v.before > QUIET) notes.push(`${v.view}: other programs kept ${v.before} % of the processor busy. Trust draws and triangles, and measure the times again`);
    if (v.missed) problems.push(`${v.view}: ${v.missed} passes were not timed`);
    if (v.mhz < v.most * AWAKE) notes.push(`${v.view}: the card ran at ${v.mhz} of ${v.most} MHz, so the real time is shorter`);
  }
  if (blank > 20) notes.push(`An empty page shows only ${Math.round(1000 / blank)} pictures a second in this window. Trust gpuMs and not the frame rate.`);
  return { rows, problems, notes };
}

/** Old against new, from builds that were opened by turns. A difference counts only when every number of one side is above every number of the other. */
export function versus(turns) {
  const middle = (list) => { const s = [...list].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const row = (what, of) => {
    const [old, fresh] = ['old', 'new'].map((side) => turns.filter((t) => t.side === side).map(of));
    if ([...old, ...fresh].some((v) => !Number.isFinite(v))) return { what, old: null, new: null, change: null, verdict: 'not measured' };
    const [a, b] = [middle(old), middle(fresh)], slower = Math.min(...fresh) > Math.max(...old), faster = Math.max(...fresh) < Math.min(...old);
    return { what, old: +a.toFixed(2), new: +b.toFixed(2), change: +(b - a).toFixed(2), verdict: slower ? 'new is slower' : faster ? 'new is faster' : 'no difference shown' };
  };
  return [...Object.keys(turns[0].views).map((view) => row(`${view}, gpuMs`, (t) => t.views[view])), row('until it is ready, ms', (t) => t.ready)];
}

/** Clock now, highest clock and load of the card. null without nvidia-smi. */
const card = () => new Promise((done) => execFile('nvidia-smi', ['--query-gpu=clocks.gr,clocks.max.gr,utilization.gpu,name', '--format=csv,noheader,nounits'], (error, text) => {
  if (error) return done(null);
  const [mhz, most, load, name] = text.split('\n')[0].split(', ');
  done({ mhz: +mhz, most: +most, load: +load, name });
}));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Percent of all cores that worked in the next `ms`, for whomever. */
async function load(ms) {
  const read = () => cpus().reduce(([work, all], { times }) => { const sum = Object.values(times).reduce((a, b) => a + b); return [work + sum - times.idle, all + sum]; }, [0, 0]);
  const before = read(); await wait(ms); const after = read();
  return Math.round((100 * (after[0] - before[0])) / Math.max(1, after[1] - before[1]));
}
/** Waits until the processor is quiet, for `tries` looks at most, and says what was left of the noise. */
export async function quiet(look = () => load(1500), tries = 40) {
  let seen = await look();
  for (let n = 1; seen > QUIET && n < tries; n++) { if (n === 1) console.log(`Other programs keep ${seen} % of the processor busy. Waiting for quiet, a minute at most.`); seen = await look(); }
  return seen;
}
async function watch(ms) {
  const seen = [], end = Date.now() + ms;
  while (Date.now() < end) { const c = await card(); if (!c) { await wait(end - Date.now()); break; } seen.push(c); await wait(Math.min(400, Math.max(0, end - Date.now()))); }
  const middle = (key) => seen.map((c) => c[key]).sort((a, b) => a - b)[seen.length >> 1];
  return seen.length ? { mhz: middle('mhz'), load: middle('load'), most: seen[0].most, name: seen[0].name } : {};
}

async function main() {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
    keys: { type: 'string', default: '' }, size: { type: 'string', default: '2560x1440' }, limit: { type: 'string' }, query: { type: 'string', default: '' },
    out: { type: 'string', default: 'shots/measure' }, url: { type: 'string' }, against: { type: 'string' }, rounds: { type: 'string', default: '4' },
    run: { type: 'string', default: '0' }, longest: { type: 'string' }, slow: { type: 'string', default: '1' }, list: { type: 'string', default: '0' }, help: { type: 'boolean', short: 'h' },
  } });
  const views = (positionals.join(',') || 'start').split(',').map((v) => v.split('@')), [width, height] = o.size.split('x').map(Number), limit = o.limit === undefined ? undefined : Number(o.limit);
  const rounds = Number(o.rounds), run = Number(o.run), longest = o.longest === undefined ? undefined : Number(o.longest), slow = Number(o.slow), most = Number(o.list);
  if (o.help || !(width > 0 && height > 0) || (limit !== undefined && !(limit > 0)) || (longest !== undefined && !(longest > 0 && run > 0)) || !(rounds >= 4) || (o.against && !o.url) || !(run >= 0) || !(slow >= 1) || !(most >= 0) || views.some(([name, ms = 0]) => !/^[\w-]+$/.test(name) || !(+ms >= 0))) {
    console.error('node measure.mjs [start,scenario@2000 ...] [--keys KeyW] [--size 2560x1440] [--limit 11] [--query off=grain] [--list 20] [--run 10] [--longest 50, needs --run] [--slow 6] [--out shots/measure] [--url http://new] [--against http://old, needs --url] [--rounds 4 or more: with fewer, equal builds differ too often by chance]');
    return o.help ? 0 : 2;
  }
  const project = projectHere();
  let chromium, server, browser, home = o.url;
  try { ({ chromium } = project('@playwright/test')); } catch { console.error('No Playwright here. Run this in the folder of the game, after npm install.'); return 2; }
  mkdirSync(o.out, { recursive: true });
  const measured = [], turns = [];
  let blank, idle, asItRuns = false;
  try {
    if (!home) {
      try { server = await serve(project); } catch (e) { console.error(e.message); return 2; }
      ({ home } = server);
    }
    // Headless Chromium on Linux draws WebGPU in software. Without the developer features a time is rounded to 0.1 ms.
    browser = await chromium.launch({ headless: false, channel: 'chromium', args: ['--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--ignore-gpu-blocklist', '--enable-precise-memory-info', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : [])] });
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text().slice(0, 300)} ${m.location().url}`.trim()); });
    const empty = page.evaluate(() => new Promise((done) => {
      const times = [], end = performance.now() + 2000;
      let last;
      requestAnimationFrame(function next(t) { if (last) times.push(t - last); last = t; if (performance.now() < end) requestAnimationFrame(next); else done(times); });
    }));
    idle = await watch(1800);
    blank = at(await empty, 0.5);

    await page.close();

    /** Opens the game in a fresh browser profile and measures every view. */
    const visit = async (home) => {
      const before = await quiet();
      const page = await browser.newPage({ viewport: { width, height } }), measured = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text().slice(0, 300)} ${m.location().url}`.trim()); });
      const tools = await page.context().newCDPSession(page), brake = (rate) => tools.send('Emulation.setCPUThrottlingRate', { rate });
      await page.addInitScript(probe);
      if (most) await page.addInitScript(eye);
      const address = new URL(home);
      address.search = new URLSearchParams([['test', '1'], ...address.searchParams, ...new URLSearchParams(o.query)]).toString();
      const from = performance.now();
      await page.goto(address.href);
      const kind = await page.waitForFunction(found, ALONE, { timeout: GIVE_UP }).then((h) => h.jsonValue(), () => page.evaluate(found, { pictures: 1, ms: 0 })); // a very slow game never reaches the 60
      if (!kind) throw new Error(refusal(await page.evaluate(() => ({ hook: !!window.__GAME__, pictures: __measure.pictures })), errors));
      const alone = kind === 'alone', other = views.find(([name]) => name !== 'start');
      if (alone && other) throw new Error(`${other[0]}: window.__GAME__ is missing, so only the view "start" can be measured. The hook: references/existing-game.md.`);
      if (alone) { asItRuns = true; await page.evaluate(standIn); }
      const ready = alone ? null : Math.round(performance.now() - from);
      for (const [name, ms = 0] of views) {
        await page.evaluate(async (v) => { __GAME__.seed?.(1); if (v !== 'start') await __GAME__.scenario(v); }, name);
        const keys = o.keys.split(',').filter(Boolean);
        for (const key of keys) await page.keyboard.down(key);
        await page.evaluate(async (n) => { for (; n > 0; n -= 50) await __GAME__.advance(Math.min(n, 50)); }, +ms);
        for (const key of keys) await page.keyboard.up(key);
        await page.evaluate(async () => { for (let i = 0; i < 12; i++) await __GAME__.advance(0); }); // the picture settles
        await page.screenshot({ path: join(o.out, `${home === o.against ? 'old-' : ''}${name}.png`) });
        let best;
        if (slow > 1) await brake(slow);
        for (let go = 0; go < TRIES; go++) {
          await page.evaluate(() => { __measure.on = true; });
          await wait(2000); // the card wakes up
          await page.evaluate(() => { __measure.gpu = []; __measure.cpu = []; __measure.frame = []; __measure.missed = 0; });
          const c = await watch(3000);
          await page.waitForFunction((n) => __measure.gpu.length >= n || (!__measure.gpu.length && __measure.frame.length > 20), ENOUGH, { timeout: PATIENCE, polling: 200 }).catch(() => {}); // a slow game needs longer than that
          const got = await page.evaluate(() => { __measure.on = false; return structuredClone(__measure); });
          if (!best || c.mhz > best.mhz) best = { view: ms ? `${name}@${ms}` : name, ...got, ...c };
          if (!c.mhz || c.mhz >= c.most * AWAKE) break;
        }
        best.before = before;
        if (most) best.list = tally(await page.evaluate(oneList));
        if (run) {
          for (const key of keys) await page.keyboard.down(key);
          best.run = await page.evaluate(playOn, run * 1000);
          for (const key of keys) await page.keyboard.up(key);
        }
        if (slow > 1) await brake(1);
        measured.push(best);
      }
      await page.close();
      return { ready, measured };
    };
    if (o.against) {
      for (let round = 1; round <= rounds; round++) for (const [side, home] of [['old', o.against], ['new', o.url]]) {
        const { ready, measured: list } = await visit(home);
        for (const v of list) measured.push({ ...v, view: `${side} ${round} ${v.view}` });
        turns.push({ side, ready, views: Object.fromEntries(list.map((v) => [v.view, at(v.gpu, 0.5)])) });
      }
    } else measured.push(...(await visit(home)).measured);
    if (errors.length) console.log(`Errors in the page:\n${[...new Set(errors)].join('\n')}`);
  } finally { await browser?.close(); await server?.close(); }

  const { rows, problems, notes } = judge(measured, { blank, limit, longest });
  console.log(`${idle.name ?? measured[0]?.card}, ${o.size}. Empty page: ${blank} ms between two pictures. Load from other programs: ${idle.load ?? 'not known'}${idle.load === undefined ? '' : ' %'}.`);
  console.table(rows);
  if (asItRuns) notes.unshift('The game has no window.__GAME__, so it was measured as it ran, and two runs see different moments. A release build of a template has none either.');
  for (const v of measured) if (v.list) {
    console.log(`${v.view}: ${v.list.length} things in one picture${v.list.length ? '' : '. Nothing was named: is it a game with three.js?'}`);
    console.table(v.list.slice(0, most));
  }
  const change = turns.length ? versus(turns) : null;
  if (change) console.table(change);
  for (const line of [...notes, ...problems.map((p) => `PROBLEM ${p}`)]) console.log(line);
  writeFileSync(join(o.out, 'measure.json'), JSON.stringify({ card: idle.name ?? measured[0]?.card, size: o.size, blankMs: blank, loadBefore: idle.load ?? null, rows, lists: Object.fromEntries(measured.filter((v) => v.list).map((v) => [v.view, v.list])), problems, notes, change }, null, 1));
  return problems.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 1; });
}
