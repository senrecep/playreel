// The walk in the page: keys, mouse, two thumbs and a gamepad. In shell.spec.ts of the web template "a second finger works" asks for a player that moves in pixels: here that is "two thumbs".
import { expect, test, type Page } from '@playwright/test';
import { wrap } from '../src/follow.ts';
import { advance, deadKeys, late, lateShaders, open, start, state } from './page.ts';

const scenario = (page: Page, name: string) => page.evaluate((n) => window.__GAME__!.scenario(n), name);
const hold = async (page: Page, key: string, ms: number) => { await page.keyboard.down(key); const s = await advance(page, ms); await page.keyboard.up(key); return s; };
/** Real fingers. Playwright alone has only one, and that one only taps. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page), down = new Map<number, { x: number; y: number; id: number }>();
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints = [...down.values()]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    down: (id: number, x: number, y: number) => { down.set(id, { x, y, id }); return send('touchStart'); },
    move: async (id: number, x: number, y: number) => { down.set(id, { x, y, id }); await send('touchMove'); await advance(page, 0); }, // The browser hands a move on with the next picture.
    up: (id: number) => { const left = down.get(id)!; down.delete(id); return send('touchEnd', [left]); },
  };
}

test('starts, walks and hops with keys, and has no console errors', async ({ page }) => {
  const errors = await open(page);
  await page.screenshot({ path: 'shots/01-title.png' });
  await start(page);
  const before = await state(page), after = await hold(page, 'KeyW', 900);
  expect(before.phase).toBe('playing');
  expect(before.player.ground).toBe(true); // The press that starts the round is no hop.
  expect(after.player.z).toBeLessThan(before.player.z - 2.5);
  await page.keyboard.down('Space');
  expect((await advance(page, 200)).player.y).toBeGreaterThan(after.player.y + 0.5);
  await page.keyboard.up('Space');
  await page.screenshot({ path: 'shots/02-play.png' });
  const now = await advance(page, 800);
  expect(now.player.ground).toBe(true);
  const saved = await page.evaluate(() => window.__GAME__!.recording());
  expect(await page.evaluate((r) => window.__GAME__!.replay(r), saved)).toEqual(now);
  expect(errors).toEqual([]);
});

test('every key of the list in the menu does something', async ({ page }) => {
  test.skip(!!process.env.PLAYREEL_BUILD, 'the module is inside the page');
  await open(page);
  const actions = await page.evaluate(async () => (await import('/src/input.ts' as string)).ACTIONS);
  expect(await deadKeys(page, actions, async () => { await page.evaluate(() => window.__GAME__!.seed(1)); await start(page); }, { slow: 'KeyW' })).toEqual([]);
});

test('the mouse turns the camera, and nothing else does for a second', async ({ page }) => {
  await open(page);
  await start(page);
  await page.mouse.move(640, 400);
  await page.mouse.down();
  await page.mouse.move(840, 400, { steps: 4 });
  await page.mouse.up();
  const turned = (await advance(page, 50)).eye.yaw;
  expect(turned).toBeLessThan(-0.2); // To the right.
  const straight = (await hold(page, 'KeyD', 800)).eye.yaw;
  expect(straight).toBe(turned);
  expect((await hold(page, 'KeyD', 1200)).eye.yaw).toBeLessThan(turned - 0.05);
  await page.keyboard.press('Escape');
  await page.getByText('More settings').click();
  await page.getByLabel('Camera turns by itself').uncheck();
  await page.getByRole('button', { name: 'Continue' }).click();
  const { yaw } = (await advance(page, 1100)).eye;
  expect((await hold(page, 'KeyA', 1000)).eye.yaw).toBe(yaw);
});

test('a gamepad walks, looks and hops, and its dead zone is round', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [null, pad as unknown as Gamepad];
  });
  await open(page);
  const pad = (axes: number[], ...pressed: number[]) => page.evaluate(async ([a, b]) => {
    const { pad } = window as unknown as { pad: { axes: number[]; buttons: { pressed: boolean }[] } };
    pad.axes = a; pad.buttons.forEach((button, i) => { button.pressed = b.includes(i); });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, [axes, pressed] as const);
  await pad([0, 0, 0, 0], 0);
  expect((await advance(page, 17)).phase).toBe('playing');
  await pad([0.1, 0.1, 0, 0]);
  expect(await advance(page, 300)).toMatchObject({ player: { x: 0, z: 0 } });
  await pad([0, -0.5, 0, 0]);
  const slow = await advance(page, 500), speed = (s: typeof slow) => Math.hypot(s.player.vx, s.player.vz);
  expect(speed(slow)).toBeGreaterThan(1.5);
  await pad([0, -1, 0.8, 0]);
  const fast = await advance(page, 500);
  expect(speed(fast)).toBeGreaterThan(speed(slow) * 1.6);
  expect(fast.eye.yaw).toBeLessThan(-0.3);
  await pad([0, 0, 0, 0], 0);
  expect((await advance(page, 150)).player.ground).toBe(false);
  await pad([0, 0, 0, 0], 9);
  await expect(page.locator('#menu')).toBeVisible();
  await pad([0, 0, 0, 0]);
  await pad([0, 0, 0, 0], 9);
  await expect(page.locator('#menu')).toBeHidden();
});

test('of two gamepads the one in use counts, and pulling it out pauses', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = (index: number, ahead: number) => ({ index, connected: true, mapping: 'standard', axes: [0, ahead, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) });
    const pads = [pad(0, 0), pad(1, -1)];
    Object.assign(window, { pads });
    navigator.getGamepads = () => pads as unknown as Gamepad[];
  });
  await open(page);
  await start(page);
  expect((await advance(page, 500)).player.z).toBeLessThan(-1);
  const pull = (index: number) => page.evaluate((i) => {
    const { pads } = window as unknown as { pads: { connected: boolean }[] };
    pads[i].connected = false;
    dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: pads[i] }));
  }, index);
  await pull(0); // Nobody plays with that one.
  await expect(page.locator('#menu')).toBeHidden();
  await pull(1);
  await expect(page.locator('#menu')).toBeVisible();
});

test('pauses, can be lost and starts again', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.press('Escape');
  const before = await state(page);
  expect(await advance(page, 500)).toEqual(before);
  await page.keyboard.press('Escape');
  await scenario(page, 'about-to-lose');
  expect((await advance(page, 700)).phase).toBe('lost');
  await page.screenshot({ path: 'shots/03-lost.png' });
  await start(page);
  expect(await state(page)).toMatchObject({ phase: 'playing', score: 0 });
});

test('can be won, with the camera at its seat', async ({ page }) => {
  await page.addInitScript(late);
  await open(page);
  await scenario(page, 'nearly-won');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 40 && (await state(page)).phase === 'playing'; i++) {
    const { player, lamps } = await state(page), side = lamps[5].x - player.x > 0.4 ? 'KeyD' : lamps[5].x - player.x < -0.4 ? 'KeyA' : '';
    if (side) await page.keyboard.down(side);
    await advance(page, 100);
    if (side) await page.keyboard.up(side);
  }
  await page.keyboard.up('KeyW');
  const s = await state(page);
  expect(s.phase).toBe('won');
  expect(s.eye.stay).toBeGreaterThan(0.5);
  await page.screenshot({ path: 'shots/04-won.png' });
  await advance(page, 1000); // confetti and whatever else an end brings
  expect(await lateShaders(page), 'made at the end of the round. Draw it once behind the loading screen: "Compile before play" in fast.md').toEqual([]);
});

test('records the doorway for a contact sheet', async ({ page }) => {
  await open(page);
  await scenario(page, 'at-32.5');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 12; i++) {
    await advance(page, 150);
    await page.screenshot({ path: `shots/burst_${String(i).padStart(3, '0')}.png` });
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 744, height: 340 }, hasTouch: true, isMobile: true });
  test('two thumbs walk, look and hop at the same time', async ({ page }) => {
    await open(page);
    const touch = await fingers(page), stick = page.locator('.stick i').first();
    await expect(stick).toBeHidden();
    await touch.down(1, 170, 220); // Anywhere on the left half: the stick comes to the thumb.
    await advance(page, 34);
    await expect(stick).toBeVisible();
    expect((await advance(page, 300)).player).toMatchObject({ x: 0, z: 0 });
    await touch.move(1, 170, 165);
    const ahead = await advance(page, 600);
    expect(ahead.player.z).toBeLessThan(-1.5);
    await touch.down(2, 500, 150);
    await touch.move(2, 560, 150);
    const turned = await advance(page, 100);
    expect(wrap(turned.eye.yaw - ahead.eye.yaw)).toBeCloseTo(-60 * 0.006, 1);
    await page.screenshot({ path: 'shots/05-thumbs.png' });
    expect((await advance(page, 1500)).eye.yaw).toBe(turned.eye.yaw); // The finger rests there: the camera waits for it.
    await touch.up(2);
    const hop = (await page.getByRole('button', { name: 'Hop' }).boundingBox())!;
    await touch.down(2, hop.x + hop.width / 2, hop.y + hop.height / 2);
    const up = await advance(page, 200);
    expect(up.player.ground).toBe(false);
    expect(Math.hypot(up.player.vx, up.player.vz)).toBeGreaterThan(3.5); // He goes on running.
    await touch.up(2);
    await touch.up(1);
    await expect(stick).toBeHidden();
    const { vx, vz } = (await advance(page, 1200)).player;
    expect(Math.hypot(vx, vz)).toBeLessThan(0.05);
  });
});

for (const [name, viewport] of Object.entries({ phone: { width: 390, height: 844 }, 'sideways phone': { width: 744, height: 340 }, desktop: { width: 1440, height: 900 } })) {
  test(`fits the ${name} screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await page.screenshot({ path: `shots/06-${name.replace(' ', '-')}.png` });
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    await start(page);
    await hold(page, 'KeyW', 500);
    expect(await page.evaluate(() => window.__GAME__!.audit())).toEqual([]);
    for (const button of await page.locator('body > button:visible').all()) await expect(button).toBeInViewport({ ratio: 1 });
  });
}
