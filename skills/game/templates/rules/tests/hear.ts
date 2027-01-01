// How often somebody on his way is found. Run: node tests/hear.ts
import assert from 'node:assert/strict';
import { makeGuard, stepGuards } from '../src/enemies.ts';
import { giveAway, type Pace } from '../src/hear.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';

/** Seconds between meetings on 300 m at night, past 14 posts that turn slowly. A meeting is a guard who attacks, and 5 s later there can be another. */
function walk(seed: number, pace: Pace, speed: number, lamp: boolean): number[] {
  const random = makeRng(seed), guards = Array.from({ length: 14 }, (_, i) => makeGuard(i, random() * 300, random() * 50 - 25, random() * 6.28, random)), met = [0];
  let t = 0;
  for (; t * speed < 300; t += STEP) {
    for (const g of guards) if (g.mode === 'patrol') g.facing += 0.4 * STEP;
    stepGuards(guards, { x: t * speed, y: 0 }, () => true, (e) => { if (e.type === 'attack' && (met.length < 2 || t - met.at(-1)! > 5)) met.push(t); }, giveAway(pace, 0.1, lamp));
  }
  return [...met, t].slice(1).map((at, i) => at - met[i]);
}
const way = (...how: [Pace, number, boolean]) => {
  const runs = Array.from({ length: 60 }, (_, i) => walk(i + 1, ...how)), gaps = runs.flat().sort((a, b) => a - b), meetings = gaps.length / 60 - 1;
  console.log(JSON.stringify({ way: how, meetings: +meetings.toFixed(1), secondsBetween: { middle: Math.round(gaps[gaps.length >> 1]), longest: Math.round(gaps.at(-1)!) } }));
  return meetings;
};
const crouch = way('crouch', 1.2, false), walks = way('walk', 2.5, false), lamp = way('walk', 2.5, true);
assert(crouch < walks && walks < lamp);
// Steps behind his back, 12 m away.
const g = makeGuard(0, 0, 0, 0, makeRng(1));
for (let i = 0; i < 60; i++) stepGuards([g], { x: -12, y: 0 }, () => true, () => {}, giveAway('run', 0, false));
assert.equal(g.mode, 'search');
