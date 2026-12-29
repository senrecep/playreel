// The race in the page. shell.spec.ts of the web template asks for a player that is moved in pixels in "a second finger works": here that is "two thumbs drive, steer and brake".
import { expect, test, type Page } from '@playwright/test';
import { ACTIONS } from '../src/input.ts';
import { advance, deadKeys, late, lateShaders, open, start, state } from './page.ts';

const scenario = (page: Page, name: string) => page.evaluate((n) => window.__GAME__!.scenario(n), name);

test('waits for the lamps, drives and steers with held keys, and has no console errors', async ({ page }) => {
  const errors = await open(page);
  await page.screenshot({ path: 'shots/01-title.png' });
  await start(page);
  await page.keyboard.down('ArrowUp');
  const grid = await advance(page, 1500);
  expect(grid.phase).toBe('playing');
  expect(grid.lamps).toBeGreaterThan(0);
  expect(grid.cars[0].u).toBe(0);
  await page.screenshot({ path: 'shots/02-lamps.png' });
  const after = await advance(page, 4500);
  expect(after.lamps).toBe(-1);
  expect(after.cars[0].s).toBeGreaterThan(grid.cars[0].s + 10);
  await page.keyboard.down('ArrowRight');
  const right = await advance(page, 700);
  await page.screenshot({ path: 'shots/03-play.png' });
  expect(right.cars[0].d).toBeGreaterThan(after.cars[0].d + 0.1);
  await page.evaluate((r) => window.__GAME__!.replay(r), await page.evaluate(() => window.__GAME__!.recording()));
  expect((await state(page)).cars[0].d).toBeCloseTo(right.cars[0].d, 6);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  expect((await advance(page, 700)).cars[0].u).toBeLessThan(right.cars[0].u);
  await page.keyboard.up('ArrowDown');
  expect(errors).toEqual([]);
});

test('every key of the list in the menu does something', async ({ page }) => {
  await open(page);
  expect(await deadKeys(page, ACTIONS, () => scenario(page, 'at-1200'))).toEqual([]);
});

test('the words can be stepped through while the race runs on', async ({ page }) => {
  const errors = await open(page);
  await scenario(page, 'at-1200');
  await page.keyboard.down('ArrowUp');
  const word = page.locator('#word'), seen: number[] = [];
  for (let i = 9; i >= 0; i--) { await page.keyboard.press('b'); seen.push((await advance(page, 60)).cars[0].s); await expect(word).toHaveText(new RegExp(`^${i} `)); }
  await advance(page, 1000);
  await page.screenshot({ path: 'shots/04-boxes.png' });
  for (let i = 1; i < 11; i++) { await page.keyboard.press('n'); seen.push((await advance(page, 60)).cars[0].s); }
  await expect(word).toHaveText('');
  await page.keyboard.up('ArrowUp');
  expect(seen.every((s, i) => !i || s > seen[i - 1])).toBe(true);
  expect(errors).toEqual([]);
});

for (const [name, scene, phase] of [['lost, then restarted', 'about-to-lose', 'lost'], ['won', 'nearly-won', 'won']]) test(`can be ${name}`, async ({ page }) => {
  await page.addInitScript(late);
  await open(page);
  await scenario(page, scene);
  await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 90 && (await state(page)).phase === 'playing'; i++) await advance(page, 200);
  await page.keyboard.up('ArrowUp');
  expect((await state(page)).phase).toBe(phase);
  await page.screenshot({ path: `shots/05-${phase}.png` });
  await advance(page, 1000); // confetti and whatever else an end brings
  expect(await lateShaders(page), 'made at the end of the round. Draw it once behind the loading screen: "Compile before play" in fast.md').toEqual([]);
  await start(page);
  expect(await state(page)).toMatchObject({ phase: 'playing', race: 0 });
});

test('pauses, and plays a saved round again, step by step the same', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.down('ArrowUp');
  await advance(page, 4500);
  for (const key of ['ArrowRight', 'ArrowLeft']) { await page.keyboard.down(key); await advance(page, 500); await page.keyboard.up(key); }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Escape');
  const before = await state(page);
  expect(await advance(page, 500)).toEqual(before);
  const saved = await page.evaluate(() => window.__GAME__!.recording());
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.ready);
  expect(await page.evaluate((r) => window.__GAME__!.replay(r), saved)).toEqual(before);
});

test('has sliders that change the car while it drives', async ({ page }) => {
  const errors = await open(page);
  const go = async () => {
    await page.evaluate(() => window.__GAME__!.seed(1));
    await start(page);
    await page.keyboard.down('ArrowUp');
    const s = await advance(page, 5500);
    await page.keyboard.up('ArrowUp');
    return s.cars[0].u;
  };
  const strong = await go();
  await page.keyboard.press('t');
  const pull = page.locator('#panel label[title=pull] input[type=number]');
  await pull.fill('4'); await pull.press('Enter');
  expect(await go()).toBeLessThan(strong - 2);
  expect(errors).toEqual([]);
});

// Test mode draws the same moment many times, and that hides a fault of a single picture. So this one looks at the race as it runs, like a player.
test('no picture flashes while the race runs live', async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto('/?film=1&words=4&off=grain'); // no rain and no spray, which are new in every picture
  await page.waitForFunction(() => /^4 /.test(document.querySelector('#word')?.textContent ?? ''), null, { timeout: 60_000 });
  const cdp = await context.newCDPSession(page), film: { data: string; at: number }[] = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { film.push({ data, at: metadata.timestamp ?? 0 }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80 });
  await page.waitForTimeout(12_000);
  await cdp.send('Page.stopScreencast');
  await page.goto('about:blank'); // the race would take the time that the pictures need
  test.skip(film.length < 180, `only ${film.length} pictures in 12 s, too slow to judge`);
  film.sort((a, b) => a.at - b.at); // some arrive after the next one, and out of its place a picture looks like a flash
  const small: number[][] = [];
  for (let i = 0; i < film.length; i += 40) small.push(...await page.evaluate(async (list) => {
    const pen = new OffscreenCanvas(320, 90).getContext('2d', { willReadFrequently: true })!, out: number[][] = [];
    for (const data of list) {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      pen.drawImage(image, 0, 0, image.width, image.height * 0.42, 0, 0, 320, 90);
      const { data: rgba } = pen.getImageData(0, 0, 320, 90);
      out.push(Array.from({ length: 320 * 90 }, (_, k) => rgba[k * 4 + 1]));
    }
    return out;
  }, film.slice(i, i + 40).map((picture) => picture.data)));
  const apart = (a: number[], b: number[]) => a.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0) / a.length;
  // A flash differs from the picture before and from the one after, while those two are alike.
  const flashes = small.slice(1, -1).filter((now, i) => Math.min(apart(now, small[i]), apart(now, small[i + 2])) - apart(small[i], small[i + 2]) > 0.5).length;
  console.log(`${flashes} flashes in ${small.length} pictures`);
  expect(flashes).toBeLessThan(small.length * 0.01); // 0 in eight runs, some on a busy machine. The fault itself gave 2 to 7 %
});

test('records a burst of one second for a contact sheet', async ({ page }) => {
  await open(page);
  await scenario(page, 'at-1200');
  await page.keyboard.down('ArrowUp');
  await advance(page, 1000);
  for (let i = 0; i < 12; i++) { await advance(page, 83); await page.screenshot({ path: `shots/burst_${String(i).padStart(3, '0')}.png` }); }
  await page.keyboard.up('ArrowUp');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('two thumbs drive, steer and brake', async ({ page }) => {
    await open(page);
    await scenario(page, 'at-300');
    const cdp = await page.context().newCDPSession(page), left = { x: 60, y: 600, id: 1 }, right = { x: 330, y: 600, id: 2 };
    const touch = (type: 'touchStart' | 'touchEnd', touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
    const before = (await state(page)).cars[0];
    await touch('touchStart', [right]);
    const driving = (await advance(page, 400)).cars[0];
    expect(driving.steer).toBeGreaterThan(0.005);
    expect(driving.u).toBeGreaterThan(before.u);
    await touch('touchStart', [left, right]);
    expect((await advance(page, 700)).cars[0].u).toBeLessThan(driving.u - 3);
    await touch('touchEnd', [left]); await touch('touchEnd', [right]);
  });
});

for (const [name, viewport] of Object.entries({ phone: { width: 390, height: 844 }, 'sideways phone': { width: 744, height: 340 }, desktop: { width: 1440, height: 900 } })) {
  test(`fits the ${name} screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await page.screenshot({ path: `shots/06-${name.replace(' ', '-')}.png` });
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    await start(page);
    await advance(page, 500);
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    for (const button of await page.locator('body > button:visible').all()) await expect(button).toBeInViewport({ ratio: 1 });
  });
}
