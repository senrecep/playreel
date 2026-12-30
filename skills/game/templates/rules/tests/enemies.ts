// Checks that guards are fair, that they hear and that weapons keep their numbers. Run: node tests/enemies.ts
import assert from 'node:assert/strict';
import { fire, GUARD, makeGuard, MODES, RULES, stepGuards, timeToKill, type Guard, type GuardEvent, type Spot, type Weapon } from '../src/enemies.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';

type Entry = GuardEvent & { time: number };
/** Lets a player walk along `where` for some seconds and writes down what the guards do. */
function watch(seed: number, count: number, seconds: number, where: (t: number) => Spot, clear = (_: Spot, to: Spot) => to.y > -100): Entry[] {
  const random = makeRng(seed), log: Entry[] = [];
  const guards = Array.from({ length: count }, (_, i) => makeGuard(i, 0, i, 0, random));
  for (let t = 0; t < seconds; t += STEP) stepGuards(guards, where(t), clear, (e) => log.push({ ...e, time: t }));
  return log;
}

const waits: number[] = [];
for (let seed = 1; seed <= 100; seed++) {
  // The player steps out from behind a wall at 5 m after one second.
  const log = watch(seed, 5, 10, (t) => ({ x: 5, y: t < 1 ? -200 : 0 }));
  const shots = log.filter((e) => e.type === 'shot');
  waits.push(shots[0].time - 1);
  for (const id of new Set(shots.map((e) => e.id))) {
    assert.deepEqual(shots.filter((e) => e.id === id).slice(0, 3).map((e) => e.miss), [true, true, false]);
  }
  assert.equal(new Set(shots.map((e) => e.id)).size, GUARD.attackers, 'only some may shoot at the same time');
  assert.deepEqual(log, watch(seed, 5, 10, (t) => ({ x: 5, y: t < 1 ? -200 : 0 })), 'the same seed, the same fight');

  // At each of the two borders the player steps in and out all the time.
  for (const border of [GUARD.see, GUARD.lose]) {
    const near = watch(seed, 1, 20, (t) => ({ x: t < 1 ? 9 : border + Math.sin(t * 9) * 0.3, y: 0 })).filter((e) => !['shot', 'aim'].includes(e.type));
    near.forEach((e, i) => assert(i === 0 || e.time - near[i - 1].time >= GUARD.stay - 1e-6, `guard flickers at ${border} m`));
  }
}
console.log(JSON.stringify({ sightToFirstShot: [Math.min(...waits), Math.max(...waits)].map((n) => +n.toFixed(2)) }));
assert(Math.min(...waits) >= GUARD.notice + GUARD.windUp - STEP);
assert(!watch(1, 1, 5, () => ({ x: -5, y: 0 })).length, 'a guard has no eyes in the back');

// The table of states has no hole: from everywhere a guard gets everywhere, and each state has a line of its own that leads away. A line from 'any' is no such way: without the player it never fits.
for (const start of MODES) {
  assert(RULES.some(([from, to]) => from === start && to !== start), `no way out of ${start}`);
  const seen = new Set<(typeof MODES)[number]>([start]);
  for (const mode of seen) for (const [from, to] of RULES) if (from === mode || from === 'any') seen.add(to);
  assert.deepEqual(MODES.filter((mode) => !seen.has(mode)), [], `no way from ${start}`);
}

// Hearing, behind a wall along x = 0: the guard at its left, the player at its right, 4 to 7 m apart. Metres that running, walking and crouching carry.
const NOISE = { run: 14, walk: 6, crouch: 2 };
const wall = (from: Spot, to: Spot) => from.x < 0 === to.x < 0;
/** One guard that stands, or walks to the place it knows while it searches. */
function listen(seed: number, seconds: number, noise: (t: number) => number, walks = false, where?: (t: number) => Spot) {
  const random = makeRng(seed), log: Entry[] = [];
  const g = makeGuard(0, -2 - random() * 1.8, 0, random() * 2 * Math.PI, random), player = { x: 2 + random(), y: random() * 2 - 1 };
  for (let t = 0; t < seconds; t += STEP) {
    stepGuards([g], where?.(t) ?? player, wall, (e) => log.push({ ...e, time: t }), noise(t));
    const dx = g.known.x - g.x, dy = g.known.y - g.y, left = Math.hypot(dx, dy);
    if (walks && g.mode === 'search' && left > 0.1) { g.x += (dx / left) * 2 * STEP; g.y += (dy / left) * 2 * STEP; }
  }
  return { g, player, log, types: log.map((e) => e.type) };
}
for (let seed = 1; seed <= 200; seed++) {
  assert(listen(seed, 6, () => NOISE.run, true).types.includes('attack'), `seed ${seed}: the runner was not found`);
  for (const noise of [NOISE.walk, NOISE.crouch]) assert.deepEqual(listen(seed, 6, () => noise, true).types, [], `seed ${seed}: heard at ${noise} m through a wall`);
  const { g, player, types } = listen(seed, 6, () => NOISE.run);
  assert.deepEqual(types, ['search'], 'a sound alone is no reason to attack');
  assert.deepEqual([g.known, g.facing], [player, Math.atan2(player.y - g.y, player.x - g.x)], 'it looks to where the sound was');
}
// In and out at the border of hearing, 7 m through the wall: one change and no flicker.
const post = listen(1, 0, () => 0).g.x;
assert.deepEqual(listen(1, 20, () => NOISE.run, false, (t) => ({ x: post + NOISE.run / 2 + Math.sin(t * 9) * 0.3, y: 0 })).types, ['search']);
// The search lasts from the last sound on. A single bang is enough, also between two looks.
for (const [noise, last] of [[(t: number) => (t < 3 ? NOISE.run : 0), 3], [(t: number) => (Math.abs(t - 1) < STEP / 2 ? NOISE.run : 0), 1]] as const) {
  const { log, types } = listen(1, 12, noise);
  assert.deepEqual(types, ['search', 'patrol']);
  assert(Math.abs(log[1].time - last - GUARD.search) < 0.1, `back on patrol at ${log[1].time.toFixed(2)} s`);
}
// In the open the whole range counts: 14 m are heard at 13 m and not at 15 m.
for (const [away, types] of [[13, ['search']], [15, []]] as const) {
  assert.deepEqual(listen(1, 3, () => NOISE.run, false, () => ({ x: post - away, y: 0 })).types, types, `${away} m away in the open`);
}
/** The player, 5 m in front of the guard, is in view for some seconds, then behind a wall. */
function lost(g: Guard, inView: number, noise: (t: number) => number): string[] {
  const types: string[] = [];
  for (let t = 0; t < 15; t += STEP) stepGuards([g], { x: 5, y: 0 }, () => t < inView, (e) => types.push(e.type), noise(t));
  return types;
}
// Seen for a moment, then heard behind the wall: from alert it goes to look, and not back on patrol first.
assert.deepEqual(lost(makeGuard(0, 0, 0, 0, () => 0), 0.2, (t) => (t < 6 ? NOISE.run : 0)), ['alert', 'search', 'patrol']);
assert.deepEqual(lost(makeGuard(0, 0, 0, 0, () => 0), 0.2, () => 0), ['alert', 'patrol']);
// A guard from a save that is older than the hearing also finds back.
const { heard: _, ...old } = makeGuard(0, 0, 0, 0, () => 0);
assert.deepEqual(lost(old as Guard, 1, () => 0).slice(-2), ['search', 'patrol']);

for (const rate of [9.75, 11, 13, 90]) {
  const clock = { cooldown: 0 };
  let shots = 0;
  for (let i = 0; i < 600; i++) shots += fire(clock, rate, true);
  assert(Math.abs(shots - rate * 10) <= 1, `${shots} shots in 10 s at ${rate} per second`);
}

const weapons: Record<string, Weapon> = {
  pistol: { damage: 34, rate: 4, near: 20, far: 50, least: 0.6 },
  rifle: { damage: 26, rate: 10, near: 30, far: 60, least: 0.7 },
};
console.table(Object.fromEntries(Object.entries(weapons).map(([name, w]) =>
  [name, Object.fromEntries([60, 100, 200].flatMap((hp) => [0, 50].map((m) => [`${hp} hp, ${m} m`, +timeToKill(w, hp, m).toFixed(2)])))])));
