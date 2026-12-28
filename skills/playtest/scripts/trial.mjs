#!/usr/bin/env node
// Lets somebody who does not know the game play it from pictures alone: real keys in, one picture back. The world stands still while the player thinks.
// Run it in a folder with Playwright, against a game with the hook of the web template (window.__GAME__). It opens a visible window.
// node trial.mjs start <address> -o trial/1 --track trial-1.jsonl --task "Get to the top of the tower" [--minutes 8] [--where player] [--seed 1] [--scenario name] [--size 1280x720] [--headless]
// node trial.mjs do trial/1 "hold KeyW+ShiftLeft 2000; press Space; turn 200 0; wait 500"        what the player calls
// node trial.mjs end trial/1
// The player gets the folder and nothing else. Where he went lies outside it, in --track: one line for each 50 ms of play.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SLICE = 50, IDLE = 30 * 60_000;
const usage = 'Usage: node trial.mjs start <address> -o <folder of the player> --track <file outside that folder> --task <what to reach> [--minutes 8] [--where player] [--seed 1] [--scenario name] [--size 1280x720] [--headless]\n       node trial.mjs do <folder> "hold KeyW 1000; press Space"\n       node trial.mjs end <folder>';
const HOW = `hold KeyW 1000            hold a key for that many milliseconds. Several: hold KeyW+ShiftLeft 1000
press Space               a short press
turn 200 -50              move the mouse by so many points to the right and down
drag 200 0                the same with the left button held
click 640 360             click at a place of the picture. In a game that hides the mouse and turns the view with it, the place does not count
wait 500                  do nothing`;
const FORMS = { hold: /^[A-Za-z0-9]+(\+[A-Za-z0-9]+)* \d+$/, press: /^[A-Za-z0-9]+$/, turn: /^-?\d+ -?\d+$/, drag: /^-?\d+ -?\d+$/, click: /^\d+ \d+$/, wait: /^\d+$/ };

/** The commands of one line. All of them are read before the first one is played. */
export function read(line) {
  const list = line.split(';').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean).map((text) => {
    const [, name, rest] = text.match(/^(\w+) ?(.*)$/) ?? [];
    if (!Object.hasOwn(FORMS, name ?? '') || !FORMS[name].test(rest)) throw new Error(`Not a command: ${text}\n${HOW}`);
    return { name, words: rest.split(' ') };
  });
  if (!list.length) throw new Error(`No command.\n${HOW}`);
  return list;
}

/** `note` gets each place with its second of play. The player is never told what stands in it. */
export function createTrial({ page, minutes, size: [width, height], note }) {
  const whole = Math.round(minutes * 60_000);
  let played = 0, mouse = [width / 2, height / 2];
  const first = {}; // The second in which each key, and turn, drag and click, was used for the first time. What is missing here nobody found.
  const pass = async (ms) => {
    for (let left = Math.min(ms, whole - played); left > 0; left -= SLICE) {
      const now = Math.min(left, SLICE), state = await page.evaluate((n) => window.__GAME__.advance(n), now);
      played += now;
      note(played / 1000, state);
    }
  };
  /** A locked mouse has no place: every move turns the view, also the one to the place of a click. */
  const goTo = async (to) => {
    if (await page.evaluate(() => !!document.pointerLockElement)) return;
    mouse = to;
    await page.mouse.move(...mouse);
  };
  const move = async ([x, y]) => { mouse = [mouse[0] + Number(x), mouse[1] + Number(y)]; await page.mouse.move(...mouse, { steps: 8 }); };
  const does = {
    async hold([names, ms]) {
      const keys = names.split('+');
      try { for (const key of keys) await page.keyboard.down(key); await pass(Number(ms)); } finally { for (const key of keys) await page.keyboard.up(key).catch(() => {}); }
    },
    press: ([key]) => does.hold([key, SLICE]),
    async turn(by) { await move(by); await pass(SLICE); },
    async drag(by) {
      await goTo([width / 2, height / 2]); await page.mouse.down();
      try { await move(by); await pass(SLICE); } finally { await page.mouse.up(); }
    },
    async click([x, y]) { await goTo([Number(x), Number(y)]); await page.mouse.down(); await pass(SLICE); await page.mouse.up(); },
    wait: ([ms]) => pass(Number(ms)),
  };
  return {
    first,
    /** Plays the line until its end or the end of the time. */
    async play(line) {
      for (const { name, words } of read(line)) {
        if (played >= whole) break;
        for (const used of name === 'hold' ? words[0].split('+') : name === 'press' ? words : name === 'wait' ? [] : [name]) first[used] ??= played / 1000;
        await does[name](words);
      }
      return { played: played / 1000, left: (whole - played) / 1000 };
    },
  };
}

const session = (folder) => join(folder, 'session.json');
async function call(folder, path, body = '') {
  let port;
  try { ({ port } = JSON.parse(readFileSync(session(folder), 'utf8'))); } catch { throw new Error(`No trial in ${folder}`); }
  const answer = await fetch(`http://127.0.0.1:${port}/${path}`, { method: 'POST', body }).catch(() => { throw new Error('This trial is over.'); });
  const text = await answer.text();
  if (!answer.ok) throw new Error(text);
  console.log(text);
}

async function start(address, o) {
  const [width, height] = o.size.split('x').map(Number), minutes = Number(o.minutes), seed = Number(o.seed);
  if (!address || !o.out || !o.track || !o.task || !(minutes > 0) || !(width > 0 && height > 0) || !Number.isInteger(seed)) { console.error(usage); return 2; }
  const way = relative(resolve(o.out), resolve(o.track));
  if (!isAbsolute(way) && !way.startsWith('..')) { console.error('The track must lie outside the folder that the player sees.'); return 2; }
  if (existsSync(o.track)) { console.error(`${o.track} exists. Give this trial another name.`); return 2; }
  if (existsSync(o.out) && readdirSync(o.out).length) { console.error(`${o.out} is not empty: the player would see another trial.`); return 2; }
  let chromium;
  try { ({ chromium } = createRequire(join(process.cwd(), 'package.json'))('@playwright/test')); } catch { console.error('No Playwright here. Run this in the folder of the game, after npm install.'); return 2; }
  // As in film-game.mjs: headless Chromium on Linux draws WebGPU in software, and a covered window would stop drawing.
  const browser = await chromium.launch({ headless: !!o.headless, channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : [])] });
  let server, idle, pictures = 0, first, last;
  try {
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.on('pageerror', (e) => { errors.push(String(e)); console.error(String(e)); });
    const home = new URL(address);
    home.searchParams.set('test', '1');
    await page.goto(home.href);
    await page.bringToFront();
    if (!await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 90_000 }).then(() => true, () => false)) throw new Error(`The game never got ready: ${errors.join('; ') || 'window.__GAME__ is missing. It needs the dev server or a playtest build.'}`);
    await page.evaluate(async ([n, scenario]) => { __GAME__.seed(n); if (scenario) await __GAME__.scenario(scenario); }, [seed, o.scenario]);
    mkdirSync(o.out, { recursive: true });
    mkdirSync(dirname(resolve(o.track)), { recursive: true });
    const note = (t, state) => {
      const at = o.where.split('.').reduce((value, key) => value?.[key], state);
      if (at === undefined) throw new Error(`The state has no ${o.where}. Give --where another name.`);
      last = { t, at }; first ??= last;
      appendFileSync(o.track, `${JSON.stringify(last)}\n`);
    };
    note(0, await page.evaluate(() => __GAME__.state()));
    const trial = createTrial({ page, minutes, size: [width, height], note });
    const picture = async () => { const file = join(o.out, `${String(++pictures).padStart(3, '0')}.png`); await page.screenshot({ path: file }); return resolve(file); };
    const me = `node "${fileURLToPath(import.meta.url)}" do "${resolve(o.out)}"`;
    writeFileSync(join(o.out, 'task.txt'), `You play a game that you do not know. ${o.task}\nYou have ${minutes} minutes of play. The game waits while you think.\n\nFirst look at 001.png. Then send one line of commands at a time, look at the picture that comes back, and go on:\n\n${me} "hold KeyW 1000; press Space"\n\n${HOW}\n\nUse only these pictures. Open no other file, and ask nobody. When you are there, or the time is over, or you give up, say what you saw, where you wanted to go and why, and what stopped you.\n`);
    await picture();
    let queue = Promise.resolve(), over;
    const done = new Promise((r) => { over = r; }), rest = () => { clearTimeout(idle); idle = setTimeout(over, IDLE); };
    server = createServer((q, r) => {
      let body = '';
      q.on('data', (part) => { body += part; });
      q.on('end', () => {
        rest();
        if (q.url === '/end') { r.end('The trial is over.'); return over(); }
        queue = queue.then(async () => { // one line at a time
          try {
            const { left } = await trial.play(body);
            r.end(`${await picture()}\n${left > 0 ? `${left.toFixed(1)} s of play left` : 'The time is over.'}`);
            if (left <= 0) over();
          } catch (e) { r.statusCode = 400; r.end(e.message); }
        });
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    writeFileSync(session(o.out), JSON.stringify({ port: server.address().port }));
    rest();
    console.log(`Ready. Give the player ${resolve(join(o.out, 'task.txt'))} and nothing else.`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, over);
    await done;
    await queue;
    console.log(JSON.stringify({ seconds: last.t, pictures, start: first.at, end: last.at, first: trial.first, track: o.track, errors }));
  } finally { clearTimeout(idle); server?.close(); await browser.close(); }
  return 0;
}

async function main() {
  const text = { type: 'string' };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { out: { ...text, short: 'o' }, track: text, task: text, minutes: { ...text, default: '8' }, where: { ...text, default: 'player' }, seed: { ...text, default: '1' }, scenario: text, size: { ...text, default: '1280x720' }, headless: { type: 'boolean' } } }); }
  catch (e) { console.error(`${e.message}\n${usage}`); return 2; }
  const { values, positionals: [what, where, line] } = parsed;
  if (what === 'start') return start(where, values);
  if (!where || (what === 'do' ? !line : what !== 'end')) { console.error(usage); return 2; }
  await call(where, what, line);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 1; });
}
