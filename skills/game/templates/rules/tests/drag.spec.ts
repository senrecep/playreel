// The page of drag.ts with a real finger, a mouse and the keys. Needs the dev server: npx playwright test drag
import { expect, test, type Page } from '@playwright/test';
import { PIECES, sizeOf } from '../src/drag.ts';

const PHONE = { width: 390, height: 844 };
async function open(page: Page): Promise<void> {
  await page.route('**/drag', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;background:#1a2030">
    <script type="module">import { createDrag } from '/src/drag-page.ts'; window.drag = createDrag(document.body, 1);</script>` }));
  await page.goto('/drag');
  await page.waitForFunction(() => (window as any).drag);
}
const look = (page: Page) => page.evaluate(() => (window as any).drag.look());
const slot = async (page: Page, n: number) => { const b = (await page.locator('#tray button').nth(n).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** Where the pointer has to be for a piece to lie with its corner on this cell. */
async function over(page: Page, n: number, x: number, y: number, lift = 0) {
  const b = (await page.locator('#board').boundingBox())!, [w, h] = sizeOf(PIECES[n]), cell = (b.width + 2) / 8;
  return { x: b.x + (x + w / 2) * cell, y: b.y + (y + h / 2 + lift) * cell };
}

test('a finger drags a piece, and it goes where the shadow was', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true })).newPage(), hand = await page.context().newCDPSession(page);
  const touch = (type: string, ...touchPoints: object[]) => hand.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
  await open(page);
  const n = (await look(page)).tray[0], [, h] = sizeOf(PIECES[n]);
  const carry = async (x: number, y: number) => { await touch('touchStart', await slot(page, 0)); await touch('touchMove', await over(page, n, x, y, 2)); return (await look(page)).spot; };
  expect((await carry(0, 0)).fits).toBe(true);
  await touch('touchCancel'); // a call comes in
  expect((await look(page)).put).toBe(0);
  expect((await carry(0.3, -4)).fits).toBe(false);
  await expect(page.locator('#carry')).toHaveClass(/no/);
  await touch('touchEnd');
  expect((await look(page)).put).toBe(0);
  expect(await carry(0.3, 8.2 - h)).toEqual({ x: 0, y: 8 - h, fits: true }); // the last row can be reached too
  await expect(page.locator('#board .way')).toHaveCount(PIECES[n].length);
  await page.screenshot({ path: 'shots/drag-phone.png' });
  await touch('touchEnd');
  const after = await look(page);
  expect(after.put).toBe(1);
  for (const [x, y] of PIECES[n]) expect(after.board.cells[(8 - h + y) * 8 + x]).toBeGreaterThan(0);
});

test('who stands still sees a piece and then its place, and can put it there with the keys', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize(PHONE);
  await open(page);
  await page.clock.runFor(11_000);
  expect((await look(page)).help).toBe(undefined);
  await page.clock.runFor(1500);
  const { help, tray } = await look(page), light = page.locator('#point'), inside = async (at: { x: number; y: number }) => {
    await page.clock.runFor(50);
    const b = (await light.boundingBox())!;
    return at.x > b.x && at.x < b.x + b.width && at.y > b.y && at.y < b.y + b.height;
  };
  expect(await inside(await slot(page, help.slot))).toBe(true);
  await expect(light.getByRole('status')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'shots/drag-hint.png' });
  await page.keyboard.press(`Digit${help.slot + 1}`);
  expect(await inside(await over(page, tray[help.slot], help.x, help.y))).toBe(true);
  await expect(light).toHaveText('It fits here');
  for (const [key, steps] of [['ArrowRight', help.x - 3], ['ArrowLeft', 3 - help.x], ['ArrowDown', help.y - 3], ['ArrowUp', 3 - help.y]] as const) for (let i = 0; i < steps; i++) await page.keyboard.press(key);
  expect((await look(page)).spot).toEqual({ x: help.x, y: help.y, fits: true });
  await page.keyboard.press('Space');
  expect((await look(page)).put).toBe(1);
  await page.clock.runFor(300);
  await expect(light).toHaveCount(0);
});

test('every shape of the screen holds all of it, also when it is turned in the middle of a round', async ({ page }) => {
  await open(page);
  for (const [name, width, height] of [['phone', 390, 844], ['sideways', 744, 340], ['desktop', 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const part of await page.locator('#board, #tray button, #drag > [role=status]').all()) await expect(part).toBeInViewport({ ratio: 1 });
    expect((await page.locator('#board').boundingBox())!.width / 8).toBeGreaterThan(36); // a cell for a finger
    for (const cell of await page.locator('#tray i').all()) expect((await cell.boundingBox())!.width).toBeGreaterThan(18); // the pieces to take are seen
    await page.screenshot({ path: `shots/shape-${name}.png` });
    const { tray, put } = await look(page), n = tray.findIndex((t: number | null) => t !== null), from = await slot(page, n), to = await over(page, tray[n], put * 3, 0);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y);
    await page.mouse.up();
    expect((await look(page)).put).toBe(put + 1);
  }
});
