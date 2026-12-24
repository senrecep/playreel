// What surrounds the rules: loading screen, menu, settings and the saved round.
import { expect, test, type Page } from '@playwright/test';
import { advance, open, start, state } from './page.ts';

const build = !!process.env.PLAYREEL_BUILD;
const message = (page: Page) => page.locator('#load p');

test('the menu works with keys alone, and settings survive a reload', async ({ page }) => {
  const errors = await open(page);
  await start(page);
  await page.keyboard.press('Escape');
  const before = await state(page);
  const volume = page.getByRole('slider', { name: 'Volume' });
  await volume.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.getByText('More settings').press('Enter');
  await page.getByText('Keys', { exact: true }).press('Enter');
  await page.getByLabel('Show frame rate').press('Space');
  await expect(page.locator('#rate')).toHaveText(/\d+ fps/);
  await page.screenshot({ path: 'shots/08-settings.png' });
  expect(await state(page)).toEqual(before);
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.ready);
  await page.keyboard.press('Escape');
  await expect(volume).toHaveValue('0.7');
  await expect(page.locator('#rate')).toBeVisible();
  await page.getByText('More settings').click();
  await page.getByRole('button', { name: 'Default settings' }).click();
  await expect(volume).toHaveValue('0.8');
  await expect(page.locator('#rate')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the round goes on after a reload, paused, with the same future', async ({ page }) => {
  await open(page);
  await start(page);
  await advance(page, 1000);
  const before = await state(page);
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.ready);
  expect(await advance(page, 500)).toEqual(before);
  await page.getByRole('button', { name: 'Continue' }).press('Enter');
  const later = await advance(page, 1500);
  expect(later.time).toBeCloseTo(before.time + 1.5, 1);
  // The recording begins at the save and not at the seed.
  const saved = await page.evaluate(() => window.__GAME__!.recording());
  expect(await page.evaluate((r) => window.__GAME__!.replay(r), saved)).toEqual(later);
  // The same steps without a reload give the same picture.
  await page.evaluate(() => window.__GAME__!.seed(1));
  await start(page);
  await advance(page, 1000);
  expect(await advance(page, 1500)).toEqual(later);
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.ready);
  expect((await state(page)).phase).toBe('ready');
});

test('a broken save gives a new round and says so', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('round:/', '{"version":1,"data":{"state":'));
  const errors = await open(page);
  expect((await state(page)).phase).toBe('ready');
  await page.keyboard.press('p');
  await expect(page.locator('#menu')).toContainText('could not be read');
  expect(errors).toEqual([]);
});

test('plays without storage, and says that nothing is kept', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
  const errors = await open(page);
  await start(page);
  await page.keyboard.press('p');
  await page.getByRole('slider', { name: 'Volume' }).press('ArrowLeft');
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.keyboard.press('p');
  await expect(page.locator('#menu')).toContainText('does not keep');
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the menu opens and closes by touch', async ({ page }) => {
    await open(page);
    await start(page);
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByText('More settings').tap();
    await page.screenshot({ path: 'shots/09-phone-menu.png' });
    const small = await page.locator('#menu').evaluate((menu) => [...menu.querySelectorAll('button, summary, label')]
      .filter((e) => e.checkVisibility()).map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }))
      .filter(({ box }) => box.height < 44 || box.left < 0 || box.right > innerWidth).map(({ text }) => text));
    expect(small).toEqual([]);
    const before = await state(page);
    await page.getByRole('button', { name: 'Continue' }).tap();
    expect((await advance(page, 500)).time).toBeGreaterThan(before.time + 0.4);
  });
});

test('says so when the game cannot start', async ({ page }) => {
  await page.addInitScript(() => { window.matchMedia = () => { throw new Error('broken on purpose'); }; });
  await page.goto('/?test=1');
  await expect(message(page)).toContainText('could not start');
  await page.screenshot({ path: 'shots/10-failed.png' });
});

test('shows the loading screen first, and says so when the script does not arrive', async ({ page }) => {
  test.skip(build, 'the script is inside the page');
  let go = () => {};
  await page.route(/\/src\/main\.ts/, async (route) => { await new Promise<void>((done) => { go = done; }); await route.abort(); });
  await page.goto('/?test=1', { waitUntil: 'commit' });
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.screenshot({ path: 'shots/11-loading.png' });
  go();
  await expect(message(page)).toContainText('could not start');
});

test('says so when the graphics card stops, and goes on when it comes back', async ({ page }) => {
  await open(page);
  await start(page);
  await page.locator('#game canvas').evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const card = gl?.getExtension('WEBGL_lose_context');
    Object.assign(window, { back: () => card?.restoreContext() });
    card ? card.loseContext() : canvas.dispatchEvent(new Event('webglcontextlost'));
  });
  await expect(message(page)).toContainText('stopped drawing');
  await page.evaluate(() => (window as unknown as { back(): void }).back());
  await expect(message(page)).toBeHidden();
  await expect(page.locator('#menu')).toBeVisible();
});
