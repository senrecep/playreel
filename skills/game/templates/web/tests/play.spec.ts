import { expect, test, type Page } from '@playwright/test';
import { ACTIONS } from '../src/input.ts';
import { advance, deadKeys, late, lateShaders, open, start, state } from './page.ts';

/** How much of the picture has the same colour. 1 is an empty picture. */
async function sameColour(page: Page): Promise<number> {
  const png = await page.locator('#game canvas').screenshot({ style: '#hud { display: none }' });
  return page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const pen = new OffscreenCanvas(160, 90).getContext('2d')!;
    pen.imageSmoothingEnabled = false;
    pen.drawImage(picture, 0, 0, 160, 90);
    const { data: p } = pen.getImageData(0, 0, 160, 90);
    const counts = new Map<number, number>();
    for (let i = 0; i < p.length; i += 4) {
      const colour = ((p[i] >> 4) << 8) | ((p[i + 1] >> 4) << 4) | (p[i + 2] >> 4);
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
    }
    return Math.max(...counts.values()) / (160 * 90);
  }, png.toString('base64'));
}

test('starts, reacts to held keys, and has no console errors', async ({ page }) => {
  const errors = await open(page);
  await page.screenshot({ path: 'shots/01-title.png' });
  await start(page);
  const before = await state(page);
  expect(before.phase).toBe('playing');
  await page.keyboard.down('ArrowRight');
  const after = await advance(page, 500);
  await page.keyboard.up('ArrowRight');
  expect(after.player.x).toBeGreaterThan(before.player.x + 100);
  await page.keyboard.press('ArrowRight'); // Down and up between two frames.
  expect((await advance(page, 17)).player.x).toBeGreaterThan(after.player.x);
  await advance(page, 1500);
  await page.screenshot({ path: 'shots/02-play.png' });
  expect(await sameColour(page)).toBeLessThan(0.995);
  expect(errors).toEqual([]);
});

test('every key of the list in the menu does something', async ({ page }) => {
  await open(page);
  expect(await deadKeys(page, ACTIONS, async () => { await page.evaluate(() => window.__GAME__!.seed(1)); await start(page); })).toEqual([]);
});

test('pauses and goes on', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.press('Escape');
  const before = await state(page);
  expect(await advance(page, 500)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
  await page.screenshot({ path: 'shots/06-paused.png' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  expect((await advance(page, 500)).time).toBeGreaterThan(before.time + 0.4);
});

test('can be lost, then restarted', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('about-to-lose'));
  expect((await advance(page, 1000)).phase).toBe('lost');
  await page.waitForTimeout(250); // The shake runs on the view's own clock.
  await page.screenshot({ path: 'shots/03-lost.png' });
  await start(page);
  expect(await state(page)).toMatchObject({ phase: 'playing', score: 0 });
});

test('can be won', async ({ page }) => {
  await page.addInitScript(late);
  await open(page);
  await page.evaluate(() => window.__GAME__!.scenario('nearly-won'));
  for (let i = 0; i < 120 && (await state(page)).phase === 'playing'; i++) {
    const s = await state(page);
    const coin = s.coins.at(0);
    const key = !coin || Math.abs(coin.x - s.player.x) < 10 ? null : coin.x > s.player.x ? 'ArrowRight' : 'ArrowLeft';
    if (key) await page.keyboard.down(key);
    await advance(page, 50);
    if (key) await page.keyboard.up(key);
  }
  expect((await state(page)).phase).toBe('won');
  await page.screenshot({ path: 'shots/04-won.png' });
  await advance(page, 1000); // confetti and whatever else an end brings
  expect(await lateShaders(page), 'made at the end of the round. Draw it once behind the loading screen: "Compile before play" in fast.md').toEqual([]);
});

test('plays a saved round again, step by step the same', async ({ page }) => {
  await open(page);
  await start(page);
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowRight']) {
    await page.keyboard.down(key);
    await advance(page, 700);
    await page.keyboard.up(key);
  }
  const before = await state(page);
  const saved = await page.evaluate(() => window.__GAME__!.recording());
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.ready);
  expect(await page.evaluate((r) => window.__GAME__!.replay(r), saved)).toEqual(before);
  expect((await page.evaluate((r) => window.__GAME__!.replay(r, 1), saved)).time).toBeCloseTo(1 - 1 / 60, 5);
});

test('has sliders that change the game while it runs', async ({ page }) => {
  const errors = await open(page);
  await start(page);
  await page.keyboard.press('t');
  const speed = page.locator('#panel label[title=playerSpeed]');
  await speed.locator('input[type=number]').fill('60');
  await speed.locator('input[type=number]').press('Enter');
  const walk = async () => {
    const x = (await state(page)).player.x;
    await page.keyboard.down('ArrowRight');
    const moved = (await advance(page, 500)).player.x - x;
    await page.keyboard.up('ArrowRight');
    return moved;
  };
  expect(await walk()).toBeCloseTo(30, 0);
  await page.getByRole('button', { name: 'Before' }).click();
  expect(await walk()).toBeCloseTo(210, 0);
  await page.getByRole('button', { name: 'Before' }).click();
  await page.getByRole('button', { name: 'Copy changes' }).click();
  expect(JSON.parse(await page.locator('#panel textarea').inputValue())).toEqual({ Rules: { playerSpeed: 60 } });
  await page.screenshot({ path: 'shots/07-panel.png' });
  expect(errors).toEqual([]);
});

test('records a burst of one second for a contact sheet', async ({ page }) => {
  await open(page);
  await start(page);
  await advance(page, 3000);
  for (let i = 0; i < 12; i++) {
    await advance(page, 100);
    await page.screenshot({ path: `shots/burst_${String(i).padStart(3, '0')}.png` });
  }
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
    const box = (await page.locator('#game canvas').boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.height).toBeLessThanOrEqual(viewport.height + 1);
  });
}
