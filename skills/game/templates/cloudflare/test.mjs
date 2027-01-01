// Starts the server on this computer, without an account, and plays against it. Run: npm run check
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { joinRoom } from './client/online.ts';
import { friend } from './friend.mjs';
import { DOOR, FIRST, TRIES } from './src/lobby.ts';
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
function d1(...args) {
  const r = spawnSync(process.execPath, [...wrangler, 'd1', ...args, ...local], { cwd: here, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
}
d1('migrations', 'apply', 'DB');
// One account, signed in on two devices. How one signs in: account.test.mjs.
const kept = (key) => `('${createHash('sha256').update(key).digest('base64url')}', 'ann', ${Date.now()})`;
d1('execute', 'DB', '--command', `INSERT INTO accounts (id, born) VALUES ('ann', 0); INSERT INTO sessions (id, account, born) VALUES ${kept('phone')}, ${kept('desk')}`);
let server;
async function start() {
  server = spawn(process.execPath, [...wrangler, 'dev', '--ip', '127.0.0.1', '--port', new URL(base).port, '--inspector-port', String(await free()),
    '--assets', join(work, 'dist'), '--var', 'KEEP_ROOM_HOURS:0.001', '--var', 'HUMAN_SITE:site', '--var', 'HUMAN_SECRET:secret', '--show-interactive-dev-session=false', ...local], { cwd: here, env, detached: !windows });
  for (const out of [server.stdout, server.stderr]) out.on('data', (d) => { log += d; });
  for (let i = 0; !await fetch(base).then((r) => r.ok, () => false); i++) {
    if (i > 240 || server.exitCode !== null) throw new Error(`the server did not start\n${log}`);
    await sleep(250);
  }
}
const stop = () => {
  if (windows) spawnSync('taskkill', ['/pid', String(server.pid), '/t', '/f']);
  else try { process.kill(-server.pid); } catch { /* it has already ended */ }
};

/** All that the rooms and the hall have stored. */
const stored = () => readdirSync(join(work, 'state'), { recursive: true }).filter((f) => /(Room|Hall).*\.sqlite$/.test(f)).map((f) => {
  const db = new DatabaseSync(join(work, 'state', f), { readOnly: true });
  try { return db.prepare('SELECT key, value FROM _cf_KV').all().map((row) => `${row.key} ${Buffer.from(row.value).toString('latin1')}`).join('\n'); } catch { return ''; } finally { db.close(); }
}).join('\n');
const sha = (text) => createHash('sha256').update(text).digest('hex');

/** A player with their own cookie. */
async function guest() {
  const first = await fetch(`${base}/api/save`);
  const cookie = first.headers.get('set-cookie').split(';')[0];
  const call = (method, body, headers = {}) => fetch(`${base}/api/save`, { method, headers: { cookie, origin: base, ...headers }, body });
  return { cookie, first, call, put: (rev, data) => call('PUT', JSON.stringify({ rev, data })) };
}
/** A bare socket, to send what the real client never would. */
async function socket(code, headers, query = `?v=${RULES.protocol}`, door = `room/${code}`) {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/${door}${query}`, { headers: { origin: base, ...headers } });
  const got = [];
  ws.addEventListener('message', (e) => got.push(e.data === 'pong' ? { t: 'pong' } : JSON.parse(e.data)));
  ws.addEventListener('error', () => got.push({ t: 'end', why: 'no socket' }));
  return { ws, got, say: (m) => ws.send(JSON.stringify(m)), move: (x, y) => ws.send(JSON.stringify({ x, y })), until: (test, what, seconds) => until(() => got.find(test), what, seconds) };
}
const is = (t) => (m) => m.t === t;
async function enter(code, { cookie }) {
  const s = await socket(code, { cookie });
  return Object.assign(s, { me: await s.until(is('welcome'), 'a seat') });
}
const why = async (...args) => (await (await socket(...args)).until(is('end'), 'a refusal')).why;
async function until(test, what, seconds = 5) {
  for (let i = 0; i < seconds * 40; i++) { const found = test(); if (found) return found; await sleep(25); }
  throw new Error(`waited ${seconds} s for: ${what}`);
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
    const from = async (site) => (await fetch(`${base}/api/save`, { headers: { 'sec-fetch-site': site } })).headers.has('set-cookie');
    assert.deepEqual([await from('same-origin'), await from('cross-site')], [true, false], 'a link on another site takes no cookie away');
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
  async 'who is signed in has one save and one place on all devices'() {
    const on = async (key) => {
      const g = await guest(), cookie = `${g.cookie}; __Host-session=${key}`, call = (method, body) => g.call(method, body && JSON.stringify(body), { cookie });
      return { guest: g, cookie, call };
    };
    const phone = await on('phone'), desk = await on('desk'), data = { level: 2, coins: 5 };
    assert.equal((await phone.call('PUT', { rev: 0, data })).status, 401, 'a page that still takes itself for a guest');
    assert.equal((await phone.guest.call('PUT', JSON.stringify({ who: 'ann', rev: 0, data }))).status, 401, 'a guest who says he is Ann');
    assert.equal((await phone.call('PUT', { who: 'ann', rev: 0, data })).status, 200);
    assert.deepEqual(await (await desk.call('GET')).json(), { who: 'ann', rev: 1, data });
    assert.deepEqual(await (await phone.guest.call('GET')).json(), { rev: 0, data: null }, 'the guest of this browser has his own');
    const one = await enter('account', phone), two = await enter('account', desk);
    assert.equal((await one.until(is('end'), 'the first device ends')).why, 'opened elsewhere');
    two.ws.close();
    assert.equal((await (await fetch(`${base}/api/account/me`, { headers: { cookie: desk.cookie } })).json()).me.sessions.length, 2);
    assert.equal((await fetch(`${base}/api/feedback/send`, { method: 'POST', headers: { origin: base }, body: '{}' })).status, 400, 'an empty feedback');
  },
  async 'two players share a room and the room refuses a jump'() {
    const a = await guest(), b = await guest();
    const one = await enter('room1', a), { seat } = one.me, two = await enter('room1', b);
    assert.deepEqual(two.me.others, [[seat, X, Y]]);
    one.move(X + 1, Y);
    await two.until(at(seat, X + 1), 'the honest move');
    for (const [x, y] of [[X + 40, Y], [-1, Y], ['51', Y], [null, Y]]) {
      one.got.length = 0;
      one.move(x, y);
      assert.deepEqual(await one.until(is('back'), `an answer: impossible move to ${x}`), { t: 'back', x: X + 1, y: Y });
    }
    assert.ok(!two.got.some(at(seat, X + 40)), 'nobody saw the jump');
    // Many small steps are a jump too: 20 steps of 0.9 in one moment are 18 units, and a second of walking is 4.
    one.got.length = 0;
    for (let i = 1; i <= 20; i++) one.move(X + 1 + i * 0.9, Y);
    await one.until(is('back'), 'an impossible move in small steps is refused');
    one.ws.send('ping');
    await one.until(is('pong'), 'pong');
    const flood = (x) => { for (let i = 0; i < 200; i++) two.move(x, Y); };
    flood(X + 0.5);
    await one.until(at(two.me.seat, X + 0.5), 'a line that hung for 20 s');
    await sleep(200);
    assert.ok(!two.got.some(is('end')));
    flood(X);
    assert.equal((await two.until(is('end'), 'the flood ends')).why, 'too many messages');
    await one.until(is('left'), 'the others hear it');
    one.ws.close();
  },
  async 'a room turns away strangers, old pages and a ninth player'() {
    const a = await guest();
    assert.equal(await why('room2', {}), 'no socket', 'no cookie');
    assert.equal(await why('room2', { cookie: a.cookie, origin: 'https://evil.example' }), 'no socket', 'another site');
    assert.equal(await why('room2', { cookie: a.cookie }, '?v=0'), 'new version');
    const all = [];
    for (let i = 0; i < RULES.players; i++) all.push(await enter('room2', await guest()));
    assert.equal(await why('room2', { cookie: a.cookie }), 'full');
    for (const s of all) s.ws.close();
  },
  async 'leaving empties no limit'() {
    const a = await guest();
    for (const [x, answer] of [[X + RULES.reach, 'moves'], [X + 2 * RULES.reach, 'back']]) {
      const s = await enter('limits', a);
      s.move(x, Y);
      await s.until((m) => m.t === answer && (answer === 'back' || m.moves[0][1] === x), `${answer} (an impossible move after coming back)`);
      s.ws.close();
    }
  },
  async 'a room with a password stands in the hall, and friends are asked in'() {
    const a = await guest(), b = await guest(), c = await guest();
    const hall = (who, name) => socket('', { cookie: who.cookie }, `?v=${RULES.protocol}&name=${name}`, 'hall');
    const host = await enter('closed', a);
    host.say({ t: 'set', ...FIRST, title: 'Open', listed: true, word: 'abc' });
    await sleep(200);
    host.say({ t: 'set', ...FIRST, title: 'Tea', listed: true, seats: 2, word: 'sesame' });
    const ann = await hall(a, 'Ann'), bob = await hall(b, 'Bob');
    const { people, rooms } = await bob.until((m) => m.people?.length === 2 && m.rooms.length, 'the lists');
    assert.deepEqual(rooms, [{ code: 'closed', title: 'Tea', game: 'coins', people: 1, seats: 2, locked: true, open: true }]);
    for (let i = 0; i <= TRIES.own; i++) {   // each time on a new line
      const s = await socket('closed', { cookie: c.cookie }), last = i === TRIES.own;
      await s.until(is('word'), 'the question');
      s.move(X, Y);   // is no try
      s.say({ t: 'word', word: last ? 'sesame' : 'wrong' });
      await until(() => last ? s.got[1]?.why === 'too many tries' : is('word')(s.got[1] ?? {}), 'an answer');
      s.ws.close();
    }
    const call = async (from, to) => {
      from.got.length = 0;
      from.say({ to: people.find((p) => p.name === to).id, code: 'closed' });
      return (await from.until(is('called'), 'an answer')).ok;
    };
    assert.deepEqual([await call(bob, 'Ann'), await call(ann, 'Bob'), await call(ann, 'Bob')], [false, true, false], 'only who is inside, and once in a minute');
    assert.deepEqual(bob.got.filter(is('call')), [{ t: 'call', from: 'Ann', code: 'closed' }]);
    assert.ok(!host.got.some((m) => m.title === 'Open'), 'a word too short sets nothing');
    const inside = await enter('closed', b);
    await bob.until((m) => m.rooms?.[0]?.open === false, 'the row of a full room');
    inside.say({ t: 'set', ...FIRST, word: null });
    await sleep(200);
    assert.ok(inside.got.findLast(is('room')).locked, 'only the host opens the lock');
    for (const s of [host, inside]) s.ws.close();
    await bob.until((m) => m.rooms?.length === 0, 'no row for an empty room');
  },
  async 'the second room of one address stands behind the first of all others'() {   // or one guest fills the hall
    const spam = await guest(), all = [];
    for (const [code, title, { cookie }] of [['zoo1', 'Honest', await guest()], ['a001', 'Spam', spam], ['a002', 'Spam', spam]]) {
      const s = await socket(code, { cookie, 'cf-connecting-ip': title === 'Spam' ? '203.0.113.50' : '203.0.113.51' });
      await s.until(is('welcome'), 'a seat');
      s.say({ t: 'set', ...FIRST, title, listed: true });
      all.push(s);
    }
    const hall = await socket('', { cookie: spam.cookie }, `?v=${RULES.protocol}&name=Ann`, 'hall'), { rooms } = await hall.until((m) => m.rooms?.length === 3, 'the list');
    assert.deepEqual(rooms.map((r) => r.title), ['Spam', 'Honest', 'Spam']);
    for (const s of [hall, ...all]) s.ws.close();
  },
  async 'a crowd at the door and its wrong words keep out no friend'() {
    const host = await enter('crowd', await guest()), door = [];
    host.say({ t: 'set', ...FIRST, word: 'sesame' });
    await host.until((m) => m.locked, 'the lock');
    for (let i = 0; i <= DOOR.home; i++) {   // a new cookie each time, all from one address
      door.push(await socket('crowd', { cookie: `__Host-player=${randomBytes(32).toString('hex')}`, 'cf-connecting-ip': '203.0.113.1' }));
      await door[i].until(is('word'), 'the question');
    }
    assert.equal((await door[0].until(is('end'), 'the longest wait ends')).why, 'full');
    for (const s of door.slice(1, 6)) for (let i = 0; i < TRIES.own; i++) s.say({ t: 'word', word: 'wrong' });
    await door[5].until(is('end'), 'the share of this address is used up');
    const friend = await socket('crowd', { cookie: (await guest()).cookie });
    await friend.until(is('word'), 'the question');
    friend.say({ t: 'word', word: 'sesame' });
    await friend.until(is('welcome'), 'a friend with the right word');
    for (const s of [host, friend, ...door]) s.ws.close();
  },
  async 'two small games in one room, and a match outlives a lost line and a fallen server'() {
    const ann = await friend(base, 'friends', 'Ann'), bob = await friend(base, 'friends', 'Bob'), cem = await friend(base, 'friends', 'Cem');
    await until(() => ann.room?.people.length === 3, 'three people');
    ann.set({ ...FIRST, game: 'lamps', late: false });
    await until(() => cem.room?.match?.you.lamp0, 'the first lamp', 20);
    cem.leave();
    assert.equal(await why('friends', { cookie: (await guest()).cookie }), 'begun');
    const late = await enter('friends', cem);
    await until(() => ann.room.match.phase === 'result', 'the open door', 20);
    assert.deepEqual(ann.room.match.table.map(([, points]) => points), [1, 1, 1]);
    ann.set({ ...FIRST, game: 'coins' });
    await late.until((m) => m.game === 'coins', 'the next game');
    late.say({ t: 'ready', on: true });   // then nothing more, as a hidden tab
    await until(() => bob.room.match.you.coins?.some((c) => c.by), 'somebody takes a coin', 20);
    assert.deepEqual([...late.got.findLast(is('room')).match.seats, ...Object.keys(ann.room.match.you.wish)], [1, 2, 3, String(ann.seat)], 'each knows one wish');
    stop();
    await until(() => !ann.room && !bob.room, 'the end of the line');
    await start();
    await until(() => ann.room && bob.room, 'the way back', 20);
    assert.ok(bob.room.match.phase === 'round' && bob.room.match.you.coins.some((c) => c.by), 'the round goes on');
    for (const f of [ann, bob]) f.leave();
  },
  async 'the client comes back to its place after a lost line'() {
    const me = await guest(), { cookie } = me, Plain = WebSocket, sockets = [], got = [];
    let lost = 0;
    globalThis.location = { origin: base };
    globalThis.WebSocket = class extends Plain { constructor(url) { super(url, { headers: { cookie, origin: base } }); sockets.push(this); } };
    const room = joinRoom('room3', { message: (m) => got.push(m), lost: () => lost++ });
    await until(() => got.some(is('welcome')), 'the first welcome');
    const { seat } = got[0];
    room.move(X + 2, Y);
    await until(() => got.some(at(seat, X + 2)), 'the move');
    got.length = 0;
    sockets[0].close();
    const again = await until(() => got.find(is('welcome')), 'the second welcome');
    assert.deepEqual([lost, again.seat, again.x], [1, seat, X + 2]);
    globalThis.WebSocket = Plain;
    const tab = await enter('room3', me);   // the same player in a second tab
    assert.equal(tab.me.x, X + 2);
    assert.equal((await until(() => got.find(is('end')), 'the first tab ends')).why, 'opened elsewhere');
    tab.ws.close();
    await sleep(6500);   // the check keeps an empty room for 3.6 s, the real one for a day
    const later = await enter('room3', me);
    assert.equal(sockets.length, 2, 'the first tab does not fight for the seat');
    assert.equal(later.me.x, X, 'an empty room is deleted');
    later.ws.close();
  },
  async 'the time of an empty room begins when the last player leaves'() {
    const me = await guest(), long = await enter('room4', me);
    long.move(X + 1, Y);
    await long.until(at(long.me.seat, X + 1), 'the move');
    await sleep(6000);   // the alarm of the join has come once and stands at 7.2 s now
    long.ws.close();
    await sleep(2200);
    const back = await enter('room4', me);
    assert.equal(back.me.x, X + 1, 'the room was deleted although it was empty only for a moment');
    back.ws.close();
  },
  async 'a minute later nobody can read who asked whom, or from where a word was tried'() {
    const a = await guest(), b = await guest(), id = sha(b.cookie.split('=')[1]), ip = '203.0.113.7', address = sha(`secret ${ip}`);
    const host = await socket('quiet', { cookie: a.cookie, 'cf-connecting-ip': ip }), hall = (who, name) => socket('', { cookie: who.cookie }, `?v=${RULES.protocol}&name=${name}`, 'hall');
    await host.until(is('welcome'), 'a seat');
    host.say({ t: 'set', ...FIRST, word: 'sesame' });
    await host.until((m) => m.locked, 'the lock');
    const thief = await socket('quiet', { cookie: (await guest()).cookie, 'cf-connecting-ip': ip });
    await thief.until(is('word'), 'the question');
    thief.say({ t: 'word', word: 'wrong' });
    const ann = await hall(a, 'Ann'), bob = await hall(b, 'Bob'), { people } = await ann.until((m) => m.people?.length === 2, 'the list');
    ann.say({ to: people.find((p) => p.name === 'Bob').id, code: 'quiet' });
    await bob.until(is('call'), 'the invitation');
    const kept = () => { const all = stored(); return [all.includes(`>${id}`), all.includes(address), all.includes(sha(ip))]; };
    await until(() => String(kept()) === 'true,true,false', 'the book and the try, and no address without the secret');
    await sleep(62_000);
    assert.deepEqual(kept(), [false, false, false]);
    for (const s of [host, thief, ann, bob]) s.ws.close();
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
  await start();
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
