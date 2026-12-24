// What every test of the page needs.
import type { Page } from '@playwright/test';
import { existsSync } from 'node:fs';

/** Headless Chromium on Linux draws with the processor unless it is told to use the graphics card. */
const card = process.platform === 'linux' && ['/dev/dri/renderD128', '/dev/nvidia0'].some((path) => existsSync(path));
export const args = card ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : [];

export async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url().slice(0, 200)}`); });
  await page.goto('/?test=1');
  await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 60_000 })
    .catch(() => { throw new Error(`The game never got ready: ${errors.join('; ') || 'no error in the console'}`); });
  await page.evaluate(() => window.__GAME__!.seed(1));
  return errors;
}
export const advance = (page: Page, ms: number) => page.evaluate((t) => window.__GAME__!.advance(t), ms);
export const state = (page: Page) => page.evaluate(() => window.__GAME__!.state());

export async function start(page: Page): Promise<void> {
  await page.keyboard.down('Space');
  await advance(page, 17);
  await page.keyboard.up('Space');
}
