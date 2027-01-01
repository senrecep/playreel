// The platform game in the page. "two thumbs" stands in for the test of a second finger in shell.spec.ts, which steers in another way.
import { expect, test } from '@playwright/test';
import { ACTIONS } from '../src/input.ts';
import { advance, deadKeys, late, lateShaders, open, start, state } from './page.ts';

test('runs, jumps and collects with keys, can be won and lost, and makes no shader on the way', async ({ page }) => {
  await page.addInitScript(late);
  const errors = await open(page), scenario = (name: string) => page.evaluate((n) => window.__GAME__!.scenario(n), name);
  await page.screenshot({ path: 'shots/01-title.png' });
  await start(page);
  const { player } = await state(page);
  expect(player.ground).toBe(true); // The press that starts the round is no jump.
  await page.keyboard.down('ArrowRight');
  expect((await advance(page, 1500)).score).toBe(1);
  await page.keyboard.down('Space');
  expect((await advance(page, 250)).player.y).toBeLessThan(player.y - 50);
  await page.screenshot({ path: 'shots/02-play.png' });
  for (const key of ['Space', 'ArrowRight']) await page.keyboard.up(key);
  await scenario('about-to-lose');
  expect((await advance(page, 1000)).phase).toBe('lost');
  await page.screenshot({ path: 'shots/03-lost.png' });
  await start(page);
  expect(await state(page)).toMatchObject({ phase: 'playing', score: 0, lives: 3 });
  await scenario('nearly-won');
  await page.keyboard.down('ArrowRight');
  expect((await advance(page, 500)).phase).toBe('won');
  await page.screenshot({ path: 'shots/04-won.png' });
  await page.keyboard.up('ArrowRight');
  expect(await lateShaders(page)).toEqual([]);
  expect(await deadKeys(page, ACTIONS, async () => { await scenario('nearly-won'); await advance(page, 100); })).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: 744, height: 340 }, hasTouch: true, isMobile: true });
  test('two thumbs: one runs, the other jumps', async ({ page }) => {
    await open(page);
    await start(page);
    const cdp = await page.context().newCDPSession(page), press = (...points: number[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points.map((x, id) => ({ x, y: 250, id })) });
    await press(260);
    const { x, y } = (await advance(page, 400)).player;
    expect(x).toBeGreaterThan(80);
    await press(260, 600);
    const after = (await advance(page, 250)).player;
    expect(after.x).toBeGreaterThan(x + 50); // The first thumb still runs.
    expect(after.y).toBeLessThan(y - 50);
    await page.screenshot({ path: 'shots/05-phone.png' });
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
  });
});
