// The parts for speed, tried on the card itself: with WebGL 2, and with WebGPU in a window of its own, because Chromium without a window has no WebGPU on Linux.
import { chromium, expect, test, type Page } from '@playwright/test';

const screen = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
for (const webgpu of [false, true]) {
  const name = webgpu ? 'WebGPU' : 'WebGL 2';
  const go = async (page: Page, query: string, home = '') => {
    await page.goto(`${home}/?test=1&${query}${webgpu ? '' : '&off=webgpu'}`);
    await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 90_000 });
    test.skip(await page.evaluate(() => !(window as any).__SLOW__.renderer.backend.isWebGPUBackend) === webgpu, 'no WebGPU on this machine');
  };
  const open = async (page: Page, query: string, home: string, work: (page: Page) => Promise<void>) => {
    if (!webgpu) { await go(page, query); return work(page); }
    test.skip(!screen, 'WebGPU needs a screen here');
    const browser = await chromium.launch({ headless: false, channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : [])] });
    try { const own = await browser.newPage(); await go(own, query, home); await work(own); } finally { await browser.close(); }
  };
  test(`cards have no holes and no missing side, and baked light is the light, ${name}`, async ({ page, baseURL }) => open(page, 'at=130', baseURL!, async (view) => {
    const { cards, light, towers } = await view.evaluate(async () => (window as any).__SLOW__.check());
    for (const tower of towers) expect(Math.min(...tower), `every side of the tower: ${tower}`).toBeGreaterThan(0.1);
    expect(Math.min(...cards.views), `every side of the post: ${cards.views}`).toBeGreaterThan(0.1);
    expect([cards.holes, cards.stays]).toEqual([Array(9).fill(0), true]);
    expect(cards.width).toBeLessThan(6000);
    for (const [kind, { off, bright }] of Object.entries<{ off: number; bright: number }>(light)) { expect(bright, kind).toBeGreaterThan(60); expect(off, kind).toBeLessThan(6); }
  }));
  test(`the light of the tunnel comes from its map, ${name}`, async ({ page, baseURL }) => open(page, 'at=600', baseURL!, async (view) => {
    const [lit, dark] = await view.evaluate(async () => {
      const { scene, shine } = (window as any).__SLOW__, before = await shine();
      scene.traverse((o: any) => { if (o.material?.lightMap) o.material.lightMapIntensity = 0; });
      return [before, await shine()];
    });
    expect(lit).toBeGreaterThan(10);
    expect(dark, `${lit} with the map`).toBeLessThan(lit / 3);
  }));
}
