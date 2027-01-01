// What surrounds the rules: loading screen, menu, settings and the saved round.
import { expect, test, type Page } from '@playwright/test';
import { createSaves } from '../src/saves.ts';
import { advance, open, start, state } from './page.ts';

const build = !!process.env.PLAYREEL_BUILD;
const stored = (page: Page, more = '') => page.evaluate((key) => localStorage.getItem(key), `round:/${more}`);
/** As when the tab is closed or hidden. */
const leave = (page: Page) => page.evaluate(() => { dispatchEvent(new Event('pagehide')); });
/** Real fingers. Playwright alone has only one, and that one only taps. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page), down = new Map<number, { x: number; y: number; id: number }>();
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints = [...down.values()]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    down: (id: number, x: number, y: number) => { down.set(id, { x, y, id }); return send('touchStart'); },
    move: (id: number, x: number, y: number) => { down.set(id, { x, y, id }); return send('touchMove'); },
    up: (id: number) => { const left = down.get(id)!; down.delete(id); return send('touchEnd', [left]); }, // Here the list names those that leave.
  };
}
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
  await page.waitForFunction(() => window.__GAME__?.ready); // The round waits in the open menu.
  await expect(volume).toHaveValue('0.7');
  await expect(page.locator('#rate')).toBeVisible();
  await page.getByText('More settings').click();
  await page.getByRole('button', { name: 'Default settings' }).click();
  await expect(volume).toHaveValue('0.8');
  await expect(page.locator('#rate')).toBeHidden();
  expect(errors).toEqual([]);
});

test('every word comes from text.ts, and the language of the page too', async ({ page }) => {
  test.skip(build, 'the module is inside the page');
  await page.route('**/src/text.ts*', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: `${await answer.text()}
      const x = (o) => { for (const [k, v] of Object.entries(o)) o[k] = typeof v === 'string' ? v && 'x' : typeof v === 'function' ? () => 'x' : (x(v), v); }; x(TEXT);` });
  });
  await open(page);
  await page.keyboard.press('p');
  await page.route('**/version.json', (route) => route.fulfill({ json: { version: '2' } }));
  await page.evaluate(async () => { document.documentElement.dataset.version = '1'; (await import('/src/update.ts?once' as string)).watchForUpdate(() => {}); });
  await expect(page.locator('#update button')).toHaveCount(2);
  const words = () => page.evaluate(() => [...document.querySelectorAll('body *:not(script, style, #load, #load *, #panel, #panel *)')]
    .flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!).concat(e.getAttribute('aria-label') ?? '', e.getAttribute('placeholder') ?? ''))
    .filter((text) => /\p{L}{2,}/u.test(text)));
  expect(await words()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('x');
  await page.keyboard.press('p');
  await start(page);
  await advance(page, 100);
  expect(await words()).toEqual([]);
});

/** Plays on the real clock with these settings and says how many seconds the game counted. */
async function played(page: Page, settings: object, seconds: number): Promise<number> {
  await page.addInitScript((data) => { localStorage.clear(); localStorage.setItem('settings:/', JSON.stringify({ version: 1, data })); }, settings);
  await page.goto('/');
  await expect(page.locator('#load')).toHaveClass('gone', { timeout: 90_000 });
  await page.keyboard.press('Space');
  await page.waitForTimeout(seconds * 1000);
  await leave(page);
  return JSON.parse((await stored(page))!).data.state.time;
}

test('half the game speed counts half the time', async ({ page }) => {
  const whole = await played(page, { speed: '100 %' }, 3), half = await played(page, { speed: '50 %' }, 3);
  expect(half).toBeGreaterThan(0);
  expect(half / whole).toBeLessThan(0.65);
});

test('30 pictures a second are 30, where the view asks for the setting', async ({ page }) => {
  await played(page, { pictures: '30', frameRate: true }, 2);
  const rate = parseInt(await page.locator('#rate').innerText());
  await page.keyboard.press('p');
  await page.getByText('More settings').click();
  test.skip(!await page.getByLabel('Pictures per second').count(), 'a 2D view has no such setting');
  expect(rate).toBeLessThan(34);
});

test('asks the browser once to keep the save, and a refusal does no harm', async ({ page }) => {
  await page.addInitScript(() => { (window as any).asked = 0; Object.defineProperty(navigator, 'storage', { value: { persist: () => { (window as any).asked += 1; return Promise.reject(new TypeError('no')); } } }); });
  const errors = await open(page), asked = () => page.evaluate(() => (window as any).asked);
  expect(await asked()).toBe(0);
  await start(page);
  for (let i = 0; i < 2; i++) { await advance(page, 200); await leave(page); }
  expect(await asked()).toBe(1);
  expect(errors).toEqual([]);
});

test('thirty hits in one second stay below the loudest a loudspeaker can play, and a quiet tone stays as it is', async ({ page }) => {
  test.skip(build, 'the module is inside the page');
  await open(page);
  const peak = (limited: boolean, hits: number, loud: number) => page.evaluate(async ([limited, hits, loud]) => {
    const { limiter } = await import('/src/sound.ts' as string), to = new OfflineAudioContext(1, 48000 * 2, 48000), end = limited ? limiter(to) : to.destination;
    for (let i = 0; i < hits; i++) {
      const at = 0.4 + i / hits, wave = new OscillatorNode(to, { type: 'sawtooth', frequency: 90 }), fade = new GainNode(to, { gain: 0 }); // The first moments of a compressor are too quiet.
      fade.gain.setValueAtTime(loud, at); fade.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      wave.connect(fade).connect(end); wave.start(at); wave.stop(at + 0.4);
    }
    return (await to.startRendering()).getChannelData(0).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  }, [limited, hits, loud] as const);
  expect(await peak(false, 30, 0.5)).toBeGreaterThan(1);
  expect(await peak(true, 30, 0.5)).toBeLessThan(1);
  expect(await peak(true, 1, 0.1) / await peak(false, 1, 0.1)).toBeCloseTo(1, 0.7);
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
  // As after an update that changed the shape and forgot the upgrade.
  const old = '{"version":1,"data":{"state":{"phase":"playing","score":17}}}';
  await page.addInitScript((text) => { for (const key of ['round:/', 'round:/.bak']) if (!localStorage.getItem(`${key}.broken`)) localStorage.setItem(key, text); }, old);
  await page.goto('/');
  await expect(page.locator('#menu')).toBeVisible({ timeout: 60_000 }); // a large world needs longer than the usual 5 s
  await expect(page.locator('#menu')).toContainText('could not be read');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForTimeout(11_000); // Longer than two autosaves, on the title.
  expect(await stored(page)).toBe(old);
  await page.keyboard.press('Space');
  await page.waitForTimeout(11_000);
  expect(await stored(page)).not.toBe(old);
  expect(await stored(page, '.broken')).toBe(old);
});

test('an idle tab keeps its hands off the round of another one, and goes on from there', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  await open(a);
  await start(a);
  await advance(a, 300);
  await leave(a);
  await b.goto('/?test=1');
  await b.waitForFunction(() => window.__GAME__?.ready);
  const early = (await state(b)).time;
  await advance(a, 1000);
  await leave(a);
  const best = await stored(a), { time } = await state(a);
  expect(time).toBeGreaterThan(early + 0.9);
  await leave(b);
  expect(await stored(a)).toBe(best);
  await expect(b.locator('#menu')).toContainText('another tab');
  expect((await state(b)).time).toBe(time);
  await b.getByRole('button', { name: 'Continue' }).click();
  await advance(b, 500);
  await leave(b);
  // Now the first tab is the old one. It waits, and does not write its own round over the newer one.
  await expect(a.locator('#menu')).toContainText('another tab');
  expect((await state(a)).time).toBe((await state(b)).time);
  expect((await state(a)).time).toBeGreaterThan(time + 0.4);
});

test('two tabs that change settings in turn keep both changes', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  for (const page of [a, b]) { await open(page); await page.keyboard.press('Escape'); }
  await a.getByRole('slider', { name: 'Volume' }).press('ArrowLeft');
  await b.getByRole('slider', { name: 'Music' }).press('ArrowLeft');
  await a.getByRole('slider', { name: 'Effects' }).press('ArrowLeft');
  expect(JSON.parse((await a.evaluate(() => localStorage.getItem('settings:/')))!).data).toMatchObject({ volume: 0.75, music: 0.55, effects: 0.95 });
  await expect(a.getByRole('slider', { name: 'Music' })).toHaveValue('0.55'); // The open menu shows it too.
});

test('the same save twice is written once, so the backup stays the older one', () => {
  const kept = new Map<string, string>();
  let writes = 0;
  const saves = createSaves<number>({ key: 'k', version: 1, upgrades: {}, valid: (d): d is number => typeof d === 'number' },
    () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { writes += 1; kept.set(k, v); } }));
  for (const n of [1, 2]) expect(saves.save(n)).toBe(true);
  const before = writes;
  expect(saves.save(2)).toBe(true);
  expect(writes).toBe(before);
  expect(JSON.parse(kept.get('k.bak')!).data).toBe(1);
});

test('the Escape that ends a pointer lock does not close the menu it opened', async ({ page }) => {
  await open(page);
  await start(page);
  await page.evaluate(() => { // In one go: on a slow page more than the 300 ms could pass between two calls.
    const events = [new Event('pointerlockchange'), ...[1, 2].map(() => new KeyboardEvent('keydown', { code: 'Escape' }))];
    document.dispatchEvent(events[0]);
    for (const key of events.slice(1)) dispatchEvent(key);
  });
  await expect(page.locator('#menu')).toBeVisible();
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  // The same on a page that is busy between the two events.
  await page.evaluate(() => {
    const unlock = new Event('pointerlockchange'), key = new KeyboardEvent('keydown', { code: 'Escape' });
    document.dispatchEvent(unlock);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); // The first person view pauses here.
    for (const end = performance.now() + 400; performance.now() < end;);
    dispatchEvent(key);
  });
  await expect(page.locator('#menu')).toBeVisible();
});

test('P is a letter in a list and in the feedback, and the feedback carries the settings', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.press('Escape');
  await page.getByText('More settings').click();
  await page.getByRole('combobox', { name: /^Picture(?!s)/ }).press('p');
  await page.getByText('Feedback', { exact: true }).click();
  const words = page.getByRole('textbox', { name: 'Feedback' });
  await words.pressSequentially('Stop! A rock hit me.');
  await page.getByRole('button', { name: 'Copy with details' }).click();
  expect(await words.inputValue()).toMatch(/^Stop! A rock hit me\.\n\n\{"settings":\{"volume":0\.8,.*"browser":/);
  await expect(page.locator('#menu')).toBeVisible();
  await words.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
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

  test('a second finger works while the first one holds', async ({ page }) => {
    await open(page);
    const touch = await fingers(page), x = async () => (await advance(page, 200)).player.x;
    const middle = async (name: string) => { const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
    await touch.down(1, 60, 600);
    const start = await x(), left = await x();
    expect(left).toBeLessThan(start - 50);
    await touch.down(2, 330, 600);
    const right = await x();
    expect(right).toBeGreaterThan(left + 50);
    await touch.up(2);
    expect(await x()).toBeLessThan(right - 50); // The first one still steers.
    await touch.down(2, ...await middle('Menu'));
    await expect(page.locator('#menu')).toBeVisible(); // At once, not when the finger leaves.
    await touch.up(2);
    await expect(page.locator('#menu')).toBeVisible();
    await touch.down(2, ...await middle('Continue'));
    await touch.up(2);
    await expect(page.locator('#menu')).toBeHidden();
    await touch.up(1);
  });

  test('the phone is turned while the game loads and again in play', async ({ page }) => {
    const sizes = { lying: { width: 744, height: 340 }, upright: { width: 390, height: 844 } };
    await page.route(/\/src\/main\.ts/, async (route) => { await page.setViewportSize(sizes.lying); await route.continue(); });
    const opens = open(page);
    if (build) await page.setViewportSize(sizes.lying); // the game is inside the page, so nothing can hold it
    const errors = await opens;
    await start(page);
    for (const way of ['lying', 'upright', 'lying'] as const) {
      await page.setViewportSize(sizes[way]);
      // It touches two sides of the screen at least, hangs over none, and its pixels are square.
      await expect.poll(() => page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!, b = canvas.getBoundingClientRect(), fills = Math.max(b.width / innerWidth, b.height / innerHeight);
        return { fills: Math.round(fills * 50) / 50, square: Math.abs(canvas.width / canvas.height / (b.width / b.height) - 1) < 0.02, hangs: Math.min(b.left, b.top, innerWidth - b.right, innerHeight - b.bottom) < -1 };
      }), { message: way }).toEqual({ fills: 1, square: true, hangs: false });
      await advance(page, 100);
      expect(await page.evaluate(() => window.__GAME__!.audit()), way).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('two fingers zoom nowhere', async ({ page }) => {
    await open(page);
    // Fingers made by a script zoom nothing in Chromium, so this reads what the browser would allow.
    const loose = () => page.evaluate(() => [...document.querySelectorAll('body, body *')].filter((e) => /auto|manipulation|pinch/.test(getComputedStyle(e).touchAction)).map((e) => e.outerHTML.slice(0, 80)));
    expect(await loose()).toEqual([]);
    await start(page);
    await page.keyboard.press('t');
    await page.keyboard.press('Escape');
    await page.locator('#menu details').evaluateAll((all) => { for (const d of all) (d as HTMLDetailsElement).open = true; });
    expect(await loose()).toEqual([]);
    // An iPhone zooms by itself to a text field with smaller letters.
    expect(await page.locator('input:not([type=range], [type=checkbox], [type=color]), textarea, select').evaluateAll((all) => all.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length)).toBe(0);
    expect(await page.evaluate(() => { const e = new Event('gesturestart', { bubbles: true, cancelable: true }); document.querySelector('#menu')!.dispatchEvent(e); return e.defaultPrevented; })).toBe(true);
  });
});

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: 744, height: 340 }, hasTouch: true, isMobile: true }); // With the bars of the browser.
  test('a swipe that begins on a slider or a button moves the list and nothing else', async ({ page }) => {
    await open(page);
    await start(page);
    await page.getByRole('button', { name: 'Menu' }).tap();
    const touch = await fingers(page), menu = page.locator('#menu'), volume = page.getByRole('slider', { name: 'Volume' });
    const swipe = async (from: { x: number; y: number }, dx: number, dy: number) => {
      await touch.down(1, from.x, from.y);
      for (let i = 1; i <= 8; i++) { await touch.move(1, from.x + (dx * i) / 8, from.y + (dy * i) / 8); await page.waitForTimeout(16); }
      await touch.up(1);
      await page.waitForTimeout(300);
    };
    const at = async (part: number, node = volume) => { const b = (await node.boundingBox())!; return { x: b.x + b.width * part, y: b.y + b.height / 2 }; };
    const { time } = await state(page);
    await swipe(await at(0.5, page.getByRole('button', { name: 'Start again' })), 4, -60);
    expect(await menu.evaluate((m) => m.scrollTop)).toBeGreaterThan(20);
    expect((await state(page)).time).toBe(time);
    await expect(menu).toBeVisible();
    const before = await menu.evaluate((m) => m.scrollTop);
    await swipe(await at(0.2), 10, -60);
    expect(await menu.evaluate((m) => m.scrollTop)).toBeGreaterThan(before + 20);
    await expect(volume).toHaveValue('0.8');
    await swipe(await at(0.8), -80, 5);
    const chosen = await volume.inputValue();
    expect(Number(chosen)).toBeLessThan(0.7);
    // The browser takes the other thumb away later. The slider was let go and keeps its value.
    await page.evaluate(() => { document.body.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 99, pointerType: 'touch', bubbles: true })); });
    await expect(volume).toHaveValue(chosen);
  });
});

test('gets ready and can be played on a slow processor', async ({ page }) => {
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto('/');
  await expect(page.locator('#load')).toHaveClass('gone', { timeout: 90_000 });
  await page.keyboard.press('Space');
  await expect.poll(async () => { await leave(page); return JSON.parse((await stored(page)) ?? '{}').data?.state.time; }, { timeout: 20_000 }).toBeGreaterThan(0.2);
});

test('the loading bar goes on where no picture is drawn', async ({ page }) => {
  test.skip(build, 'the module is inside the page');
  await open(page);
  const waits = page.evaluate(async () => {
    window.requestAnimationFrame = () => 0; // As in a tab in the background.
    const { progress } = await import('/src/loading.ts' as string);
    await progress(0.5, '3 s');
    return [document.querySelector('#load .bar')!.getAttribute('aria-valuenow'), document.querySelector('#load .bar + span')!.textContent];
  });
  expect(await waits).toEqual(['55', '3 s']);
});

test('a part that the graphics card refuses is told once, and WebGL 2 is one press away', async ({ page }) => {
  test.skip(build, 'the module is not in a 2D game');
  await open(page);
  const refuse = () => page.evaluate(async () => {
    const { refused, watchCard } = await import('/src/card.ts' as string), card = (window as any).card ??= { own: 0, onError() { card.own++; } };
    if (!card.own) { history.replaceState(null, '', '?test=1&off=rain'); watchCard(card); }
    for (let i = 0; i < 3; i++) card.onError({ api: 'WebGPU', type: 'GPUValidationError', message: 'no such format' });
    return [card.own, refused];
  });
  expect(await refuse()).toEqual([3, ['GPUValidationError: no such format']]); // three.js still writes each one to the console
  const notice = page.locator('#card');
  await expect(notice).toContainText('cannot draw');
  await notice.getByRole('button', { name: 'Go on' }).click();
  await refuse();
  await expect(notice).toBeHidden();
  await notice.getByRole('button', { name: 'another way', includeHidden: true }).evaluate((b: HTMLButtonElement) => b.click());
  await expect(page).toHaveURL(/off=rain%2Cwebgpu/);
});

test('says so when the game cannot start, and why', async ({ page }) => {
  await page.addInitScript(() => { window.matchMedia = () => { throw new Error('broken on purpose'); }; });
  await page.goto('/?test=1');
  await expect(message(page)).toContainText('could not start');
  await expect(page.locator('#load small')).toContainText('broken on purpose');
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
  await expect(page.locator('#load small')).toContainText('/src/main.ts');
});

test('still says so when the graphics card stopped while the game was loading', async ({ page }) => {
  // "interactive" comes after the script of index.html and before the game.
  await page.addInitScript(() => document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') dispatchEvent(new Event('webglcontextlost')); }));
  await open(page);
  await expect(message(page)).toBeVisible();
  await expect(message(page)).toContainText('stopped drawing');
  await page.evaluate(() => dispatchEvent(new Event('webglcontextrestored')));
  await expect(message(page)).toBeHidden();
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
