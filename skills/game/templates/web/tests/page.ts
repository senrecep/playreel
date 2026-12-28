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

/** The keys of `ACTIONS` in input.ts that do nothing. `begin` makes the same moment again before each key, and `beside` names a key to hold for an action that means nothing alone. */
export async function deadKeys(page: Page, { start: starts, ...actions }: Record<string, string[]>, begin: () => Promise<unknown>, beside: Record<string, string> = {}): Promise<string[]> {
  const after = async (...keys: string[]) => {
    await begin();
    for (const key of keys) await page.keyboard.down(key);
    const seen = JSON.stringify(await advance(page, 300));
    for (const key of keys) await page.keyboard.up(key);
    return seen;
  };
  const dead: string[] = [];
  for (const [action, keys] of Object.entries(actions)) {
    const held = beside[action] ? [beside[action]] : [], without = await after(...held);
    for (const key of keys) if (await after(...held, key) === without) dead.push(key);
  }
  for (const key of starts) {
    await page.evaluate(() => window.__GAME__!.seed(1));
    await page.keyboard.press(key);
    if ((await advance(page, 17)).phase !== 'playing') dead.push(key);
  }
  return dead;
}
