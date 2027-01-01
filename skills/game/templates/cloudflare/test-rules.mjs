// The rules of playing together, without the server and npm install. Run: node test-rules.mjs
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { shareWorld } from './client/coop.ts';
import { joinRoom } from './client/online.ts';
import { createOther, createSelf } from './client/smooth.ts';
import { GAMES, LAMPS } from './src/games.ts';
import { addressOf, allow } from './src/limits.ts';
import { DOOR, FIRST, lockOf, opens, readPlayer, readSetup, readText, shownOf, startOf, whoGoes } from './src/lobby.ts';
import { begin, dueAt, pause, resume, seenBy, step } from './src/match.ts';

const dice = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;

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
    for (const good of ['Zoë 2', 'DJ Вася', 'Παρέα', 'Tối nay', 'हिन्दी']) assert.equal(readText(good), good);
    // Turned, rude, rude in wide letters, a Cyrillic letter in a Latin word, a pile of marks.
    for (const bad of ['a\u202eb', 'Sh1t, all in!', '\uff46\uff55\uff43\uff4b', 'fu\u0441k you', `z${'\u0301'.repeat(10)}`]) assert.equal(readText(bad), null, bad);
    for (const good of ['Zoë 2', 'J', 'Maximilian Schneider', 'Əli', 'Вася', 'Αλέξης', '李雷', 'さくら', 'محمد', 'हिन्दी']) assert.equal(readPlayer(good), good);
    // As if from the game, in small capitals, with a Cyrillic letter, a letter that is not seen.
    for (const bad of ['admin', 'The Official Game Support', '\u1d00\u1d05\u1d0d\u026a\u0274', '\u0410dmin', 'cock69', '<b>', '...', '\u3164', 'x'.repeat(29), '', null]) assert.equal(readPlayer(bad), '', bad);
    const some = startOf(null, [1, 2], [1, 2, 3], 2, 0), all = startOf(some, [1, 2, 3], [1, 2, 3], 2, 1000);
    assert.deepEqual([some.at, all.at, startOf(all, [1, 2, 3], [1, 2, 3], 2, 2000).at, startOf(all, [1], [1], 2, 3000)], [30_000, 4000, 4000, null]);
  },
  'one address with many rooms leaves the others their place in the hall'() {
    const room = (from, people, open = true) => ({ from, people, open }), many = Array.from({ length: 60 }, () => room('a', 2));
    assert.deepEqual(shownOf([...many, room('b', 1), room('c', 8, false), room('b', 3)], 50).slice(0, 4).map((r) => r.people), [3, 2, 2, 1]);
    assert.equal(shownOf([...many], 50).length, 50, 'a school alone may fill it');
    assert.ok(!JSON.stringify(shownOf(many, 50)).includes('from'), 'no address goes out');
  },
  'nobody holds the door shut by standing in it'() {
    const door = [], come = (player, address, at) => { const me = { player, address, at }, go = whoGoes(door, me); for (const w of go) door.splice(door.indexOf(w), 1); door.push(me); return go.map((w) => w.player); };
    for (let i = 0; i < 100; i++) come(`same`, 'a', i);
    assert.equal(door.length, 1, 'one line for one person');
    for (let i = 0; i < 100; i++) come(`a${i}`, 'a', 100 + i);
    assert.deepEqual([door.length, come('friend', 'b', 200)], [DOOR.home, []], 'a crowd of one address sends away only its own');
    for (const home of 'cdef') for (let i = 0; i < 9; i++) come(home + i, home, 300 + i);
    assert.equal(door.length, DOOR.all);
    assert.deepEqual(come('late', 'g', 1).length, 1, 'there is a place for the next one');
  },
  'a match has an end, and its clock stands while nobody is there'() {
    const here = [1, 2, 3], m = begin('coins', here, 0, dice(7)), left = begin('coins', here, 0), night = 9e6;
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
  'who comes late plays at once with friends, later with rivals'() {
    const lamps = begin('lamps', [1], 0), coins = begin('coins', [1, 2], 0);
    step(lamps, [1, 2], 10);
    assert.deepEqual([lamps.seats, lamps.points], [[1, 2], { 1: 0, 2: 0 }]);
    step(coins, [1, 3, 4], 10);
    assert.equal(coins.phase, 'break', 'one is left of the round');
    step(coins, [1, 3, 4], dueAt(coins));
    assert.deepEqual(coins.seats, [1, 3, 4]);
  },
  'nobody is told what the others wish for'() {
    const here = [1, 2], m = begin('coins', here, 0, dice(1)), { coins, wish } = m.state, other = structuredClone(m), best = coins.find((c) => c.kind === wish[2]);
    other.state.wish[2] = (wish[2] + 1) % 3;
    for (const match of [m, other]) {
      GAMES.coins.moved(match.state, 2, best);
      step(match, here, 1);
    }
    assert.deepEqual(seenBy(m, 1), seenBy(other, 1), 'not by the points either');
    for (const match of [m, other]) step(match, here, 60_000);
    assert.deepEqual([m.points[2] > other.points[2], seenBy(m, 1).you.wish], [true, wish], 'after the round all may see');
  },
  'others glide over a bad line, and back is soft'() {
    const random = dice(3), other = createOther({ x: 0, y: 0 }), sent = [], FRAME = 1000 / 60, walk = 0.004 * FRAME;
    // A WebSocket keeps the order: a late message holds back all behind it.
    for (let at = 0, arrives = 0; at < 20_000; at += at === 7900 ? 2000 : 100) {   // stands still for two seconds
      arrives = Math.max(arrives, at + 60 + random() * 60 + (random() < 0.03 ? 250 : 0));
      sent.push({ at: 5e6 + at, arrives, x: (Math.min(at, 7900) + Math.max(0, at - 9800)) * 0.004, y: 0 });
    }
    for (let now = 0, heard = 0, drawn = 0; now < 20_000; now += FRAME) {
      while (sent[0]?.arrives <= now) { const m = sent.shift(); other.hear(m.at, m, now); heard = m.x; }
      const { x } = other.place(now);
      assert.ok(x >= drawn - 1e-9 && x - drawn < 1.6 * walk && heard - x < 2, 'never backwards, no jump, never far behind');
      drawn = x;
    }
    const draw = (from, to) => { for (let now = from; now < to; now += FRAME) other.place(now); };
    draw(20_000, 30_060);
    other.hear(5.03e6, { x: 500, y: 0 }, 30_060);   // a new place, and two messages in one moment
    other.hear(5.0301e6, { x: 500.4, y: 0 }, 30_060);
    draw(30_060, 30_500);
    assert.equal(other.place(30_500).x, 500.4, 'a rest before a jump costs no time');
    const self = createSelf(), zero = { x: 0, y: 0 };
    self.back({ x: 2, y: 0 }, zero, 1000);
    assert.deepEqual([0, 70, 1e6].map((t) => self.place(zero, 1000 + t).x), [2, 1, 0]);
  },
  'two browsers stay in one world'() {
    // The game for one: who stands at a lamp lights it, and three open the door.
    const play = (w) => { if (w.at) w[w.at] = true; w.door = w.lamp0 && w.lamp1 && w.lamp2; };
    const parts = { at: 'own', lamp0: 'room', lamp1: 'room', lamp2: 'room', door: 'room', cart: 'closed' };
    const room = GAMES.lamps.start(), post = [];
    let now = 0, asked = 0;
    const later = (run) => post.push({ at: now + 12, run });   // steps each way
    const two = ['lamp0', 'lamp1'].map((at, i) => {
      const world = { at, ...room, cart: 0 };
      return { world, share: shareWorld(parts, (key, value) => {
        if (key === 'lamp0') asked++;
        later(() => GAMES.lamps.act(room, i, { key, value }, LAMPS[world.at]));
      }) };
    });
    for (; now < 600; now++) {
      if (now === 100) two[1].world.lamp2 = true;   // a changed page lights a lamp from afar
      if (now === 299) for (const { world: w } of two) assert.deepEqual([w.lamp0, w.lamp1, w.lamp2, w.door], [true, true, false, false], 'not the false lamp');
      if (now === 300) two[0].world.at = 'lamp2';
      const copy = { ...room };
      later(() => two.forEach((t) => t.share.hear(copy)));
      while (post[0].at <= now) post.shift().run();
      for (const { world, share } of two) { play(world); share.after(world); }
    }
    assert.deepEqual([...two.map((t) => t.world.door), asked], [true, true, 1], 'one lamp was one wish');
    assert.throws(() => two[0].share.hear({ lamp0: true }), /does not know lamp1/);
  },
  async 'who stands still sends nothing, until the room has him elsewhere'() {
    const { WebSocket } = globalThis, sent = [];
    let line;
    Object.assign(globalThis, { location: { origin: '' }, WebSocket: class { readyState = 1; constructor() { line = this; } send(text) { sent.push(JSON.parse(text)); } close() {} } });
    try {
      const room = joinRoom('room1', { message() {}, lost() {} }), stand = async (x) => { for (let i = 0; i < 20; i++) { room.move(x, 50); await sleep(16); } return sent.splice(0).map((m) => m.x); };
      assert.deepEqual([await stand(50), await stand(51), await stand(51)], [[50], [51], []]);
      line.onmessage({ data: '{"t":"back","x":50,"y":50}' });
      assert.deepEqual(await stand(51), [51]);
      line.readyState = 3;   // the line is down: it was not said
      await stand(52);
      line.readyState = 1;
      assert.deepEqual(await stand(52), [52]);
      room.leave();
    } finally { globalThis.WebSocket = WebSocket; }
  },
  'a hidden tab with one timer a minute keeps its line'() {
    const { WebSocket, setInterval } = globalThis, clock = Date.now;
    let beat, line, now = 1e6, lost = 0;
    Object.assign(globalThis, { location: { origin: '' }, setInterval(run) { beat = run; }, WebSocket: class { readyState = 1; constructor() { line = this; } send() {} close() {} } });
    Date.now = () => now;
    try {
      const room = joinRoom('room1', { message() {}, lost: () => lost++ });
      for (let i = 0; i < 9; i++) { now += 60_000; beat(); line.onmessage({ data: 'pong' }); }
      assert.equal(lost, 0);
      for (let i = 0; i < 4; i++) { now += 10_000; beat(); }   // seen again, and the line is dead
      assert.equal(lost, 1);
      room.leave();
    } finally { Object.assign(globalThis, { WebSocket, setInterval }); Date.now = clock; }
  },
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try { await check(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
}
process.exit(failed ? 1 : 0);
