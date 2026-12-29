// Holds the game to src/budget.ts. It counts draws, triangles and shaders made during play, which are the same on every machine. Time is not: for that run scripts/measure.mjs.
import { expect, test } from '@playwright/test';
import { BUDGET } from '../src/budget.ts';
import { advance, late, lateShaders, open, start, state } from './page.ts';

/** Runs in the page before the game: counts what each picture hands to the graphics card, shadow maps and mirrors included. */
function count(): void {
  const seen = { draws: 0, triangles: 0 }, worst = (window as any).__worst = { ...seen };
  const wrap = (owner: any, name: string, corners: (a: any[]) => number) => {
    const own = owner?.[name];
    if (own) owner[name] = function (...a: any[]) { seen.draws++; seen.triangles += corners(a) / 3; return own.apply(this, a); };
  };
  const gl = window.WebGL2RenderingContext?.prototype as any, gpu = (window as any).GPURenderPassEncoder?.prototype, faces = (a: any[], n: number, copies = 1) => (a[0] === 4 ? n : a[0] === 5 ? (n - 2) * 3 : 0) * copies; // 4 is gl.TRIANGLES, 5 a strip of them
  for (const any of [gl, window.WebGLRenderingContext?.prototype]) { // Phaser takes the older one
    wrap(any, 'drawArrays', (a) => faces(a, a[2]));
    wrap(any, 'drawElements', (a) => faces(a, a[1]));
  }
  wrap(gl, 'drawRangeElements', (a) => faces(a, a[3]));
  wrap(gl, 'drawArraysInstanced', (a) => faces(a, a[2], a[3]));
  wrap(gl, 'drawElementsInstanced', (a) => faces(a, a[1], a[4]));
  for (const name of ['draw', 'drawIndexed']) wrap(gpu, name, (a) => a[0] * (a[1] ?? 1));
  const tools = gl?.getExtension; // a BatchedMesh of three.js draws many things with one call of this one
  if (gl) gl.getExtension = function (name: string) {
    const tool = tools.call(this, name);
    if (name === 'WEBGL_multi_draw' && tool && !tool.counted) { tool.counted = true; wrap(tool, 'multiDrawElementsWEBGL', (a) => faces(a, a[1].slice(a[2], a[2] + a[6]).reduce((sum: number, n: number) => sum + n, 0))); }
    return tool;
  };
  requestAnimationFrame(function next() {
    worst.draws = Math.max(worst.draws, seen.draws); worst.triangles = Math.max(worst.triangles, Math.round(seen.triangles));
    seen.draws = seen.triangles = 0;
    requestAnimationFrame(next);
  });
}

test('every picture of the first seconds stays within the budget', async ({ page }) => {
  await page.addInitScript(count);
  await open(page);
  await advance(page, 0); // the loading screen drew everything there is, once
  await page.evaluate(() => { (window as any).__worst.draws = (window as any).__worst.triangles = 0; });
  await page.keyboard.down('ArrowUp'); // where a game has a way, go along it
  for (let i = 0; i < 24; i++) {
    if ((await state(page)).phase !== 'playing') await start(page);
    await advance(page, 500);
  }
  const { draws, triangles } = await page.evaluate(() => (window as any).__worst);
  console.log(`The dearest picture: ${draws} draws of ${BUDGET.draws}, ${triangles} triangles of ${BUDGET.triangles}`);
  const flat = await page.evaluate(() => !!document.querySelector('canvas')?.getContext('2d')); // without a card Phaser paints on a plain canvas, which has no draws
  expect(draws > 0 || flat, 'nothing was counted').toBe(true);
  expect(draws, 'draws').toBeLessThanOrEqual(BUDGET.draws);
  expect(triangles, 'triangles').toBeLessThanOrEqual(BUDGET.triangles);
});

/** Where something is seen for the first time: a burst, an end. Add a scenario() for each shot, enemy, lamp and place of your game. The win has to be played: "can be won" in play.spec.ts looks for the same. */
const FIRST = ['about-to-lose'];

test('nothing that is seen for the first time makes a shader, because the game would stand still for it', async ({ page }) => {
  await page.addInitScript(late);
  await open(page);
  await page.keyboard.down('ArrowUp');
  for (const view of ['', ...FIRST]) {
    if (view) await page.evaluate((name) => window.__GAME__!.scenario(name), view);
    for (let i = 0; i < (view ? 10 : 24); i++) {
      if ((await state(page)).phase !== 'playing') await start(page);
      await advance(page, view ? 100 : 500);
    }
    expect(await lateShaders(page), `made during play${view && `, in "${view}"`}. Draw it once behind the loading screen: "Compile before play" in fast.md`).toEqual([]);
  }
});

if (process.env.PLAYREEL_BUILD) test('the page is no larger than the budget', async ({ request }) => {
  const megabytes = (await (await request.get('/')).body()).length / 1e6;
  console.log(`The page: ${megabytes.toFixed(2)} MB of ${BUDGET.megabytes}`);
  expect(megabytes).toBeLessThanOrEqual(BUDGET.megabytes);
});
