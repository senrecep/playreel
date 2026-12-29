// The car in the page. shell.spec.ts of the web template asks for a player that is moved in pixels in "a second finger works": here that is "two thumbs drive, steer and brake".
import { expect, test, type Page } from '@playwright/test';
import { ACTIONS } from '../src/input.ts';
import { advance, deadKeys, late, lateShaders, open, start, state } from './page.ts';

const pace = (s: { car: { speed: number[] } }) => Math.hypot(...s.car.speed);
/** From the middle of the track, to the right. */
const across = async (page: Page) => (await state(page)).car.at[0];

test('starts, drives and steers with held keys, and has no console errors', async ({ page }) => {
  const errors = await open(page);
  await page.screenshot({ path: 'shots/01-title.png' });
  await start(page);
  const before = await state(page);
  expect(before.phase).toBe('playing');
  await page.keyboard.down('ArrowUp');
  const after = await advance(page, 2500);
  expect(-after.car.at[2]).toBeGreaterThan(-before.car.at[2] + 6);
  const straight = await across(page);
  await page.keyboard.down('ArrowRight');
  await advance(page, 700);
  const right = await across(page);
  await page.screenshot({ path: 'shots/02-play.png' });
  await page.evaluate((r) => window.__GAME__!.replay(r), await page.evaluate(() => window.__GAME__!.recording()));
  expect(await across(page)).toBeCloseTo(right, 6);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowUp');
  expect(right).toBeGreaterThan(straight + 0.3);
  await page.keyboard.down('ArrowDown');
  expect(pace(await advance(page, 700))).toBeLessThan(pace(after) + 1);
  await page.keyboard.up('ArrowDown');
  expect(errors).toEqual([]);
});

test('wheels leave marks, sink into mud and dirty the car', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('at-1005'));
  await page.keyboard.down('KeyW');
  const s = await advance(page, 2500);
  await page.keyboard.up('KeyW');
  expect(Math.max(...s.car.wheels.map((w) => w.sink))).toBeGreaterThan(0.02);
  expect(s.car.dirt).toBeGreaterThan(0.03);
  await page.screenshot({ path: 'shots/03-mud.png' });
});

test('every key of the list in the menu does something', async ({ page }) => {
  await open(page);
  expect(await deadKeys(page, ACTIONS, () => page.evaluate(() => window.__GAME__!.scenario('at-1005')))).toEqual([]);
});

test('can be lost, then restarted', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('about-to-lose'));
  expect((await advance(page, 1500)).phase).toBe('lost');
  await page.screenshot({ path: 'shots/03-lost.png' });
  await start(page);
  expect(await state(page)).toMatchObject({ phase: 'playing', score: 0 });
});

test('can be won', async ({ page }) => {
  await page.addInitScript(late);
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('nearly-won'));
  await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 60 && (await state(page)).phase === 'playing'; i++) await advance(page, 200);
  await page.keyboard.up('ArrowUp');
  expect((await state(page)).phase).toBe('won');
  await page.screenshot({ path: 'shots/04-won.png' });
  await advance(page, 1000); // confetti and whatever else an end brings
  expect(await lateShaders(page), 'made at the end of the round. Draw it once behind the loading screen: "Compile before play" in fast.md').toEqual([]);
});

test('pauses, and plays a saved round again, step by step the same', async ({ page }) => {
  await open(page);
  await start(page);
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowLeft']) { await page.keyboard.down(key); await advance(page, 700); if (key !== 'ArrowUp') await page.keyboard.up(key); }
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
    await page.evaluate(() => window.__GAME__!.scenario('at-24'));
    await page.keyboard.down('ArrowUp');
    const s = await advance(page, 2000);
    await page.keyboard.up('ArrowUp');
    return pace(s);
  };
  const strong = await go();
  await page.keyboard.press('t');
  const pull = page.locator('#panel label[title=pull] input[type=number]');
  await pull.fill('3000'); await pull.press('Enter');
  expect(await go()).toBeLessThan(strong * 0.7);
  expect(errors).toEqual([]);
});

test('records a burst of one second for a contact sheet', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('at-1005'));
  await page.keyboard.down('ArrowUp');
  await advance(page, 1000);
  for (let i = 0; i < 12; i++) { await advance(page, 83); await page.screenshot({ path: `shots/burst_${String(i).padStart(3, '0')}.png` }); }
  await page.keyboard.up('ArrowUp');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('two thumbs drive, steer and brake', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__GAME__!.scenario('at-24'));
    const cdp = await page.context().newCDPSession(page), left = { x: 60, y: 600, id: 1 }, right = { x: 330, y: 600, id: 2 };
    const touch = (type: 'touchStart' | 'touchEnd', touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
    await touch('touchStart', [right]);
    const driving = await advance(page, 1200);
    expect(pace(driving)).toBeGreaterThan(2);
    expect(driving.car.steer).toBeGreaterThan(0.1);
    await touch('touchStart', [left, right]);
    expect(pace(await advance(page, 700))).toBeLessThan(pace(driving) * 0.6);
    await touch('touchEnd', [left]); await touch('touchEnd', [right]);
  });
});

for (const [name, viewport] of Object.entries({ phone: { width: 390, height: 844 }, 'sideways phone': { width: 744, height: 340 }, desktop: { width: 1440, height: 900 } })) {
  test(`fits the ${name} screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await page.screenshot({ path: `shots/05-${name.replace(' ', '-')}.png` });
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    await start(page);
    await advance(page, 500);
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    for (const button of await page.locator('body > button:visible').all()) await expect(button).toBeInViewport({ ratio: 1 });
  });
}
