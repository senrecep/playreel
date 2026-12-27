// The race in the page. shell.spec.ts of the web template asks for a player that is moved in pixels in "a second finger works": here that is "two thumbs drive, steer and brake".
import { expect, test, type Page } from '@playwright/test';
import { advance, open, start, state } from './page.ts';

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
  await open(page);
  await scenario(page, scene);
  await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 90 && (await state(page)).phase === 'playing'; i++) await advance(page, 200);
  await page.keyboard.up('ArrowUp');
  expect((await state(page)).phase).toBe(phase);
  await page.screenshot({ path: `shots/05-${phase}.png` });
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
