// Starts the server on this computer, without an account, and plays against it. Run: npm run check
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { joinRoom } from './client/online.ts';
import { RULES } from './src/rules.ts';

const here = import.meta.dirname, windows = process.platform === 'win32';
const work = mkdtempSync(join(tmpdir(), 'game-server-'));
const wrangler = [join(here, 'node_modules/wrangler/bin/wrangler.js')];
const local = ['--local', '--persist-to', join(work, 'state')];
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1', WRANGLER_LOG_PATH: join(work, 'logs') };

mkdirSync(join(work, 'dist/assets'), { recursive: true });
writeFileSync(join(work, 'dist/index.html'), '<title>game</title>');
writeFileSync(join(work, 'dist/assets/app-1a2b3c.js'), 'export {}');
writeFileSync(join(work, 'dist/_headers'), '/assets/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n');

const free = () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const base = `http://127.0.0.1:${await free()}`;
let log = '';
const migrate = spawnSync(process.execPath, [...wrangler, 'd1', 'migrations', 'apply', 'DB', ...local], { cwd: here, env, encoding: 'utf8' });
assert.equal(migrate.status, 0, migrate.stdout + migrate.stderr);
const server = spawn(process.execPath, [...wrangler, 'dev', '--ip', '127.0.0.1', '--port', new URL(base).port, '--inspector-port', String(await free()),
  '--assets', join(work, 'dist'), '--var', 'KEEP_ROOM_HOURS:0.001', '--show-interactive-dev-session=false', ...local], { cwd: here, env, detached: !windows });
for (const out of [server.stdout, server.stderr]) out.on('data', (d) => { log += d; });
const stop = () => {
  if (windows) spawnSync('taskkill', ['/pid', String(server.pid), '/t', '/f']);
  else try { process.kill(-server.pid); } catch { /* it has already ended */ }
};

/** A player with their own cookie. */
async function guest() {
  const first = await fetch(`${base}/api/save`);
  const cookie = first.headers.get('set-cookie').split(';')[0];
  const call = (method, body, headers = {}) => fetch(`${base}/api/save`, { method, headers: { cookie, origin: base, ...headers }, body });
  return { cookie, first, call, put: (rev, data) => call('PUT', JSON.stringify({ rev, data })) };
}
/** A bare socket, to send what the real client never would. */
async function socket(code, headers, query = `?v=${RULES.protocol}`) {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/room/${code}${query}`, { headers: { origin: base, ...headers } });
  const got = [];
  ws.addEventListener('message', (e) => got.push(e.data === 'pong' ? { t: 'pong' } : JSON.parse(e.data)));
  ws.addEventListener('error', () => got.push({ t: 'end', why: 'no socket' }));
  return { ws, got, move: (x, y) => ws.send(JSON.stringify({ x, y })), until: (test, what) => until(() => got.find(test), what) };
}
async function until(test, what) {
  for (let i = 0; i < 200; i++) { const found = test(); if (found) return found; await sleep(25); }
  throw new Error(`waited 5 s for: ${what}`);
}
const { x: X, y: Y } = RULES.start;
const at = (seat, x) => (m) => m.t === 'moves' && m.moves.some((s) => s[0] === seat && Math.abs(s[1] - x) < 1e-9);

const checks = {
  async 'files are served with their headers'() {
    const page = await fetch(`${base}/`), file = await fetch(`${base}/assets/app-1a2b3c.js`);
    assert.match(await page.text(), /game/);
    assert.match(page.headers.get('cache-control'), /max-age=0/);
    assert.equal(file.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal((await fetch(`${base}/assets/app-0ld.js`)).status, 404);
    assert.equal((await fetch(`${base}/api/nothing`)).status, 404);
  },
  async 'a save is kept, checked and not overwritten'() {
    const a = await guest(), b = await guest();
    assert.match(a.first.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    assert.deepEqual(await a.first.json(), { rev: 0, data: null });
    assert.deepEqual(await (await a.put(0, { level: 3, coins: 7, admin: true })).json(), { rev: 1 });
    assert.deepEqual(await (await a.call('GET')).json(), { rev: 1, data: { level: 3, coins: 7 } }, 'unknown fields are dropped');
    assert.deepEqual(await (await b.call('GET')).json(), { rev: 0, data: null }, 'another player sees nothing');
    const old = await a.put(0, { level: 1, coins: 0 });
    assert.equal(old.status, 409, 'an older device does not overwrite');
    assert.equal((await old.json()).data.level, 3);
    for (const bad of [{ level: 0, coins: 0 }, { level: '3', coins: 0 }, { level: 3, coins: 1e9 }, null]) assert.equal((await a.put(1, bad)).status, 400);
    assert.equal((await a.call('PUT', 'no json')).status, 400);
    assert.equal((await a.call('PUT', 'x'.repeat(5000))).status, 413);
    assert.equal((await a.call('PUT', '{}', { origin: 'https://evil.example' })).status, 403);
    assert.equal((await a.call('PUT', '{}', { cookie: '' })).status, 401);
    assert.equal((await a.call('DELETE')).status, 200);
    assert.deepEqual(await (await a.call('GET')).json(), { rev: 0, data: null });
  },
  async 'two players share a room and the room refuses a jump'() {
    const a = await guest(), b = await guest();
    const one = await socket('room1', { cookie: a.cookie });
    const { seat } = await one.until((m) => m.t === 'welcome', 'the first welcome');
    const two = await socket('room1', { cookie: b.cookie });
    assert.deepEqual((await two.until((m) => m.t === 'welcome', 'the second welcome')).others, [[seat, X, Y]]);
    one.move(X + 1, Y);
    await two.until(at(seat, X + 1), 'the honest move');
    for (const [x, y] of [[X + 40, Y], [-1, Y], ['51', Y], [null, Y]]) {
      one.got.length = 0;
      one.move(x, y);
      assert.deepEqual(await one.until((m) => m.t === 'back', `an answer: impossible move to ${x}`), { t: 'back', x: X + 1, y: Y });
    }
    assert.ok(!two.got.some(at(seat, X + 40)), 'nobody saw the jump');
    // Many small steps are a jump too: 20 steps of 0.9 in one moment are 18 units, and a second of walking is 4.
    one.got.length = 0;
    for (let i = 1; i <= 20; i++) one.move(X + 1 + i * 0.9, Y);
    await one.until((m) => m.t === 'back', 'an impossible move in small steps is refused');
    one.ws.send('ping');
    await one.until((m) => m.t === 'pong', 'pong');
    for (let i = 0; i < 60; i++) two.move(X, Y);
    assert.equal((await two.until((m) => m.t === 'end', 'the flood ends')).why, 'too many messages');
    await one.until((m) => m.t === 'left', 'the others hear it');
    one.ws.close();
  },
  async 'a room turns away strangers, old pages and a ninth player'() {
    const a = await guest();
    const why = async (...args) => (await (await socket(...args)).until((m) => m.t === 'end', 'a refusal')).why;
    assert.equal(await why('room2', {}), 'no socket', 'no cookie');
    assert.equal(await why('room2', { cookie: a.cookie, origin: 'https://evil.example' }), 'no socket', 'another site');
    assert.equal(await why('room2', { cookie: a.cookie }, '?v=0'), 'new version');
    const all = [];
    for (let i = 0; i < RULES.players; i++) {
      all.push(await socket('room2', { cookie: (await guest()).cookie }));
      await all[i].until((m) => m.t === 'welcome', 'a seat');
    }
    assert.equal(await why('room2', { cookie: a.cookie }), 'full');
    for (const s of all) s.ws.close();
  },
  async 'the client comes back to its place after a lost line'() {
    const { cookie } = await guest(), Plain = WebSocket, sockets = [], got = [];
    let lost = 0;
    globalThis.location = { origin: base };
    globalThis.WebSocket = class extends Plain { constructor(url) { super(url, { headers: { cookie, origin: base } }); sockets.push(this); } };
    const room = joinRoom('room3', { message: (m) => got.push(m), lost: () => lost++ });
    await until(() => got.some((m) => m.t === 'welcome'), 'the first welcome');
    const { seat } = got[0];
    room.move(X + 2, Y);
    await until(() => got.some(at(seat, X + 2)), 'the move');
    got.length = 0;
    sockets[0].close();
    const again = await until(() => got.find((m) => m.t === 'welcome'), 'the second welcome');
    assert.deepEqual([lost, again.seat, again.x], [1, seat, X + 2]);
    globalThis.WebSocket = Plain;
    const tab = await socket('room3', { cookie });   // the same player in a second tab
    assert.equal((await tab.until((m) => m.t === 'welcome', 'the tab')).x, X + 2);
    assert.equal((await until(() => got.find((m) => m.t === 'end'), 'the first tab ends')).why, 'opened elsewhere');
    tab.ws.close();
    await sleep(6500);   // the check keeps an empty room for 3.6 s, the real one for a day
    const later = await socket('room3', { cookie });
    assert.equal(sockets.length, 2, 'the first tab does not fight for the seat');
    assert.equal((await later.until((m) => m.t === 'welcome', 'a clean room')).x, X, 'an empty room is deleted');
    later.ws.close();
  },
  async 'the time of an empty room begins when the last player leaves'() {
    const { cookie } = await guest();
    const long = await socket('room4', { cookie });
    const { seat } = await long.until((m) => m.t === 'welcome', 'the welcome');
    long.move(X + 1, Y);
    await long.until(at(seat, X + 1), 'the move');
    await sleep(6000);   // the alarm of the join has come once and stands at 7.2 s now
    long.ws.close();
    await sleep(2200);
    const back = await socket('room4', { cookie });
    assert.equal((await back.until((m) => m.t === 'welcome', 'the way back')).x, X + 1, 'the room was deleted although it was empty only for a moment');
    back.ws.close();
  },
  async 'too many calls are turned away'() {   // last, because it uses up the minute
    const burst = () => Promise.all(Array.from({ length: 150 }, () => fetch(`${base}/api/save`).then((r) => r.status)));
    // The local limit counts by the minute of the clock, so a burst across its turn is split. The next one is not.
    assert.ok((await burst()).includes(429) || (await burst()).includes(429), 'no 429 after 150 calls, twice');
    assert.equal((await fetch(`${base}/`)).status, 200, 'the game itself still loads');
  },
};

let failed = 0;
try {
  for (let i = 0; ; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    if (i > 240 || server.exitCode !== null) throw new Error(`the server did not start\n${log}`);
    await sleep(250);
  }
  for (const [name, check] of Object.entries(checks)) {
    try { await check(); console.log(`ok   ${name}`); }
    catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
  }
  if (failed) console.log(log.split('\n').filter((line) => /error|exception/i.test(line)).join('\n'));
} finally {
  stop();
  await sleep(500);
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
