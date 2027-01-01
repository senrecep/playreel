#!/usr/bin/env node
// Does the game draw in Firefox and Safari too? Opens it in Chromium, Firefox and WebKit of Playwright, plays the same seconds and shows what each of them refuses. Run it in the folder of a game with the hook, and give it a --mode playtest build or a dev server.
// node browsers.mjs [start,scenario@2000 ...] [--keys KeyW] [--only firefox,webkit] [--query off=webgpu] [--size 1280x720] [--out shots/browsers] [--url http://...]
// First once: npx playwright install firefox webkit
// A shader that a browser refuses stops nothing: the thing is missing in the picture and only the console says so. So every error fails, and the pictures have to be looked at side by side.
// It also reads each WebGPU shader for a call that Firefox was seen to refuse while Chromium takes it: smoothstep or mix with bare numbers in every place.
// WebKit of Playwright is not Safari: no iPhone and no graphics card of Apple. Chromium opens a window, because a hidden one had no WebGPU here. The way by which each browser drew stands in the table.
import { mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { projectHere, serve } from './eye.mjs';

/** Calls that get nothing but bare numbers. Naga, the compiler of Firefox, does not work these two out and finds no type for them. */
export function bare(code) {
  const found = [];
  for (const { index } of code.matchAll(/\b(?:smoothstep|mix)\s*\(/g)) {
    let end = code.indexOf('(', index), deep = 0;
    do { deep += code[end] === '(' ? 1 : code[end] === ')' ? -1 : 0; end++; } while (deep && end < code.length);
    const call = code.slice(index, end), rest = call.replace(/\b\d[\w.]*(?:[+-]\d+)?/g, '');
    // A name without a bracket behind it is a value, and vec3<f32>( or f32( give the numbers a type.
    if (!/[a-z_]\w*(?!\w*\s*\()/i.test(rest) && !/\b(?:vec|mat|f32|i32|u32)/.test(call)) found.push(call);
  }
  return found;
}

/** Runs in the page before the game: what draws, and the shaders that go to WebGPU. */
function listen() {
  const seen = globalThis.__browser = { way: new Set(), shaders: [] }, make = globalThis.GPUDevice?.prototype.createShaderModule, context = HTMLCanvasElement.prototype.getContext;
  if (make) GPUDevice.prototype.createShaderModule = function (plan) { seen.shaders.push(plan.code); return make.call(this, plan); };
  HTMLCanvasElement.prototype.getContext = function (kind, ...more) { const got = context.call(this, kind, ...more); if (got) seen.way.add(kind); return got; };
}

/** How each one starts so that it has WebGPU. */
const START = { chromium: { headless: false, channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : [])] }, firefox: { firefoxUserPrefs: { 'dom.webgpu.enabled': true } }, webkit: {} };

async function main() {
  const text = { type: 'string' }, { values: o, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['keys', 'only', 'query', 'size', 'out', 'url'].map((k) => [k, text])) });
  const [width, height] = (o.size ?? '1280x720').split('x').map(Number), names = o.only ? [...new Set(['chromium', ...o.only.split(',')])] : ['chromium', 'firefox', 'webkit'], out = o.out ?? 'shots/browsers';
  const views = (positionals.join(',') || 'start').split(',').map((v) => v.split('@')), keys = o.keys?.split(',') ?? [], project = projectHere(), tools = project('@playwright/test');
  if (!(width > 0 && height > 0) || names.some((n) => !['chromium', 'firefox', 'webkit'].includes(n)) || views.some(([name, ms = 0]) => !/^[\w-]+$/.test(name) || !(+ms >= 0))) throw new Error('node browsers.mjs [start,scenario@2000 ...] [--only firefox,webkit] [--size 1280x720]');
  const server = o.url ? null : await serve(project), rows = [], wrong = [];
  mkdirSync(out, { recursive: true });
  try {
    for (const name of names) {
      const browser = await tools[name].launch(START[name]).catch((e) => {
        rows.push({ browser: name, drew: 'did not start' });
        wrong.push(/Executable doesn't exist/.test(e.message) ? `No ${name} here: npx playwright install ${name}` : `${name} did not start: ${e.message.match(/error while loading.*/)?.[0] ?? e.message.split('\n')[0]}`);
      });
      if (!browser) continue;
      try {
        const page = await browser.newPage({ viewport: { width, height } }), errors = [], address = new URL(o.url ?? server.home);
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); });
        await page.addInitScript(listen);
        address.search = new URLSearchParams([['test', '1'], ...address.searchParams, ...new URLSearchParams(o.query ?? '')]).toString();
        await page.goto(address.href);
        const ready = await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 120_000 }).then(() => true, () => false);
        if (!ready) errors.push('The game never got ready');
        for (const [view, ms = 1000] of ready ? views : []) {
          await page.evaluate(async (v) => { __GAME__.seed(1); if (v !== 'start') await __GAME__.scenario(v); }, view);
          if (view === 'start') { await page.keyboard.down('Space'); await page.evaluate(() => __GAME__.advance(17)); await page.keyboard.up('Space'); }
          for (const key of keys) await page.keyboard.down(key);
          await page.evaluate(async (n) => { for (; n > 0; n -= 100) await __GAME__.advance(Math.min(n, 100)); }, +ms);
          for (const key of keys) await page.keyboard.up(key);
          await page.screenshot({ path: join(out, `${view}-${name}.png`) });
        }
        const { way, shaders } = await page.evaluate(() => ({ way: [...__browser.way], shaders: __browser.shaders })), calls = [...new Set(shaders.flatMap(bare))];
        rows.push({ browser: `${name} ${browser.version()}`, drew: way.join(', ') || 'nothing', 'WebGPU shaders': shaders.length, errors: errors.length });
        wrong.push(...[...new Set(errors)].map((e) => `${name}: ${e}`), ...calls.map((c) => `Firefox will refuse this call of bare numbers: ${c}`));
      } finally { await browser.close(); }
    }
  } finally { await server?.close(); }
  console.table(rows);
  for (const line of wrong) console.log(line);
  console.log(`Now look at the pictures of each view side by side: ${out}`);
  return wrong.length ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
