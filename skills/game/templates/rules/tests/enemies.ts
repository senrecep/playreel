// Checks that guards are fair and that weapons keep their numbers. Run: node tests/enemies.ts
import assert from 'node:assert/strict';
import { fire, GUARD, makeGuard, MODES, RULES, stepGuards, timeToKill, type GuardEvent, type Spot, type Weapon } from '../src/enemies.ts';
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
