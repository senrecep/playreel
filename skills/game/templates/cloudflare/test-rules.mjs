// The rules of playing together, without the server and npm install. Run: node test-rules.mjs
import assert from 'node:assert/strict';
import { shareWorld } from './client/coop.ts';
import { joinRoom } from './client/online.ts';
import { createOther, createSelf } from './client/smooth.ts';
import { GAMES, LAMPS } from './src/games.ts';
import { addressOf, allow } from './src/limits.ts';
import { FIRST, lockOf, opens, readSetup, readText, startOf } from './src/lobby.ts';
import { begin, dueAt, pause, resume, seenBy, step } from './src/match.ts';
import { makeRng } from './src/rng.ts';

const checks = {
  'a limit stops one person, and one home'() {
    const book = {};
    assert.deepEqual([1, 2, 3, 1002].map((now) => allow(book, 'a', now, 2, 1000)), [true, true, false, true]);
    assert.deepEqual(['2001:db8::1', '2001:db8:0:0:ffff::2', '2001:db8:0:1::1', '192.0.2.7'].map(addressOf), ['2001:db8:0:0', '2001:db8:0:0', '2001:db8:0:1', '192.0.2.7']);
  },
  async 'a room keeps no password, and begins when enough are ready'() {
    const a = await lockOf('sesame'), b = await lockOf('sesame');
    assert.ok(a.hash !== b.hash && !JSON.stringify(a).includes('sesame'));
    assert.deepEqual([await opens(a, 'sesame'), await opens(a, 'Sesame'), await opens(a, null)], [true, false, false]);
    for (const bad of [{ seats: 9 }, { game: 'toString' }, { game: ['coins'] }, { title: '<b>' }, { late: 1 }]) assert.equal(readSetup({ ...FIRST, ...bad }), null);
    assert.deepEqual([readText('Zoë 2'), readText('a\u202eb')], ['Zoë 2', null]);
    const some = startOf(null, [1, 2], [1, 2, 3], 2, 0), all = startOf(some, [1, 2, 3], [1, 2, 3], 2, 1000);
    assert.deepEqual([some.at, all.at, startOf(all, [1, 2, 3], [1, 2, 3], 2, 2000).at, startOf(all, [1], [1], 2, 3000)], [30_000, 4000, 4000, null]);
  },
  'a match has an end, and its clock stands while nobody is there'() {
    const here = [1, 2, 3], m = begin('coins', here, 0, 7), left = begin('coins', here, 0, 7), night = 9e6;
    GAMES.coins.moved(m.state, 1, m.state.coins[0]);
    pause(m, 59_999);
    assert.equal(dueAt(m), Infinity);
    resume(m, night);
    step(m, here, night);
    assert.equal(m.phase, 'round', 'the last millisecond is still there');
    step(m, here, night + 1);
    assert.deepEqual([m.phase, seenBy(m, 1).table[0][0]], ['break', 1]);
    let wakes = 0;   // a tab that was forgotten
    while (dueAt(m) < Infinity) { step(m, here, dueAt(m)); wakes++; }
    assert.deepEqual([m.phase, wakes], ['result', 4], 'and then the room sleeps');
    step(left, [1], 10);
    assert.equal(left.phase, 'result', 'nobody waits for the last one');
  },
  'nobody is told what the others wish for, in no way'() {
    const here = [1, 2], m = begin('coins', here, 0, 1), { coins, wish } = m.state, other = structuredClone(m), best = coins.find((c) => c.kind === wish[2]);
    other.state.wish[2] = (wish[2] + 1) % 3;
    for (const match of [m, other]) {
      GAMES.coins.moved(match.state, 2, best);
      step(match, here, 1);
    }
    assert.deepEqual(seenBy(m, 1), seenBy(other, 1), 'not by the points either');
    for (const match of [m, other]) step(match, here, 60_000);
    assert.deepEqual([m.points[2] > other.points[2], seenBy(m, 1).you.wish], [true, wish], 'after the round all may see');
  },
  'others glide over a bad line, and a mistake is taken back softly'() {
    const random = makeRng(3), other = createOther({ x: 0, y: 0 }), sent = [], FRAME = 1000 / 60, walk = 0.004 * FRAME;
    // A WebSocket keeps the order: a late message holds back all behind it. Delays drawn one by one are no real line.
    for (let at = 0, arrives = 0; at < 20_000; at += at === 7900 ? 2000 : 100) {   // stands still for two seconds, and nothing is sent
      arrives = Math.max(arrives, at + 60 + random() * 60 + (random() < 0.03 ? 250 : 0));
      sent.push({ at: 5e6 + at, arrives, x: (Math.min(at, 7900) + Math.max(0, at - 9800)) * 0.004, y: 0 });
    }
    let raw = 0, drawn = 0, rawStep = 0, step = 0;
    for (let now = 0; now < 20_000; now += FRAME) {
      let x = raw;
      while (sent[0]?.arrives <= now) { const m = sent.shift(); other.hear(m.at, m, now); x = m.x; }
      const p = other.place(now).x;
      assert.ok(p >= drawn - 1e-9 && x - p < 2, 'never backwards and never far behind');
      [rawStep, step, raw, drawn] = [Math.max(rawStep, x - raw), Math.max(step, p - drawn), x, p];
    }
    console.log(`     longest step, 1 is walking: ${(rawStep / walk).toFixed(1)} as it arrives, ${(step / walk).toFixed(1)} smoothed`);
    assert.ok(step < 2 * walk);
    const self = createSelf(), zero = { x: 0, y: 0 };
    self.back({ x: 2, y: 0 }, zero, 1000);
    assert.deepEqual([0, 70, 1e6].map((t) => self.place(zero, 1000 + t).x), [2, 1, 0]);
  },
  'two browsers with the rules for one player stay in one world'() {
    // The game for one: who stands at a lamp lights it, and three open the door.
    const play = (w) => { if (w.at) w[w.at] = true; w.door = w.lamp0 && w.lamp1 && w.lamp2; };
    const parts = { at: 'own', lamp0: 'room', lamp1: 'room', lamp2: 'room', door: 'room', cart: 'closed' };
    const room = GAMES.lamps.start(), post = [], LATE = 12;   // steps each way
    let now = 0, asked = 0;
    const two = ['lamp0', 'lamp1'].map((at, i) => {
      const world = { at, lamp0: false, lamp1: false, lamp2: false, door: false, cart: 0 };
      return { world, share: shareWorld(parts, (key, value) => {
        if (key === 'lamp0') asked++;
        post.push({ at: now + LATE, run() { GAMES.lamps.act(room, i, { key, value }, LAMPS[world.at]); } });
      }) };
    });
    for (; now < 600; now++) {
      if (now === 100) two[1].world.lamp2 = true;   // a changed page lights a lamp from afar
      if (now === 299) assert.deepEqual(two.map(({ world: w }) => [w.lamp0, w.lamp1, w.lamp2, w.door]), Array(2).fill([true, true, false, false]), 'both lamps, and not the false one');
      if (now === 300) two[0].world.at = 'lamp2';
      const copy = structuredClone(room);
      post.push({ at: now + LATE, run() { for (const t of two) t.share.hear(copy); } });
      for (const p of post.splice(0)) if (p.at <= now) p.run(); else post.push(p);
      for (const t of two) { play(t.world); t.share.after(t.world); }
    }
    assert.deepEqual([...two.map((t) => t.world.door), asked], [true, true, 1], 'one lamp was one wish');
    assert.throws(() => two[0].share.hear({ lamp0: true }), /does not know lamp1/);
  },
  'a hidden tab with one timer a minute keeps its line'() {
    const real = [globalThis.WebSocket, globalThis.setInterval, Date.now];
    let beat, line, now = 1e6, lost = 0;
    globalThis.location = { origin: 'http://localhost' };
    globalThis.WebSocket = class { readyState = 1; constructor() { line = this; } send() {} close() {} };
    globalThis.setInterval = (run) => { beat = run; };
    Date.now = () => now;
    try {
      const room = joinRoom('room1', { message() {}, lost: () => lost++ });
      for (let i = 0; i < 9; i++) { now += 60_000; beat(); line.onmessage({ data: 'pong' }); }
      assert.equal(lost, 0);
      for (let i = 0; i < 4; i++) { now += 10_000; beat(); }   // seen again, and the line is dead
      assert.equal(lost, 1);
      room.leave();
    } finally { [globalThis.WebSocket, globalThis.setInterval, Date.now] = real; delete globalThis.location; }
  },
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try { await check(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
}
process.exit(failed ? 1 : 0);
