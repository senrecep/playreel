// Plays the arena with a good player, a beginner and one who overlooks the signs. Run: node tests/melee-boss.ts
import assert from 'node:assert/strict';
import { ATTACKS, BOSS, makeArena, stepArena, type Arena, type ArenaEvent } from '../src/melee-boss.ts';
import type { Spot, Wish } from '../src/melee.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';
import { fairWarning, inside, type Danger } from '../src/warn.ts';
import { BEGINNER, delay, EXPERT, type Skill } from './melee-bot.ts';

/** Goes for a leg, and for the body when it kneels. Walks out of an area that he has noticed, or rolls when it is late. */
function makeHero(skill: Skill, seed: number): (a: Arena) => Wish {
  const random = makeRng(seed), seen = delay<Pick<Arena, 'mode' | 'body' | 'legs'> & { d?: Danger }>(skill.late);
  let wait = 0, reads = false;
  return (a) => {
    const { hero } = a, { body, legs, d, mode } = seen({ mode: a.mode, body: { ...a.body }, legs: a.legs.map((leg) => ({ ...leg })), d: a.dangers[0] && { ...a.dangers[0] } }), far = (o: Spot) => Math.hypot(o.x - hero.x, o.y - hero.y), w: Wish = { x: 0, y: 0, face: 0, guard: false, act: '' };
    if (d && d.warn - d.left < STEP * 1.5) reads = random() < skill.reads; // Once for each sign.
    if (d && reads && inside(d, hero)) for (let r = 0.2; r < 6; r += 0.2) for (let k = 0; k < 24; k++) {
      const x = Math.cos(k * 0.262), y = Math.sin(k * 0.262), to = { x: hero.x + x * r, y: hero.y + y * r };
      if (!inside(d, to) && Math.hypot(to.x, to.y) < BOSS.arena && Math.hypot(to.x - body.x, to.y - body.y) > body.wide + hero.wide) return { ...w, x, y, act: d.left < skill.late * STEP + 0.15 ? 'dodge' : '' };
    }
    const goal = (mode !== 'kneels' && legs.filter((leg) => leg.hp > 0).sort((p, q) => far(p) - far(q))[0]) || body, face = Math.atan2(goal.y - hero.y, goal.x - hero.x), x = Math.cos(face), y = Math.sin(face);
    wait -= STEP;
    if (far(goal) > 1.5 + goal.wide) return d && reads && inside(d, { x: hero.x + x * 0.3, y: hero.y + y * 0.3 }) ? { ...w, face } : { ...w, face, x, y };
    if (wait > 0 || d) return { ...w, face };
    wait = 0.1 + random() * (1 - skill.reads);
    return { ...w, face: face + (random() * 2 - 1) * skill.off * (Math.PI / 180), act: mode === 'kneels' ? 'heavy' : 'light' };
  };
}
function play(skill: Skill, seed: number, saved = false) {
  let a = makeArena(seed);
  const hero = makeHero(skill, seed + 5000), log: ArenaEvent[] = [];
  while (a.phase === 'playing' && a.time < 300) { if (saved) a = JSON.parse(JSON.stringify(a)); stepArena(a, hero(a), (e) => log.push(e)); }
  return { a, log };
}
// A sign on the floor is easier to read than an arm.
const table = Object.entries({ expert: EXPERT, beginner: { ...BEGINNER, reads: 0.6 }, overlooksSigns: { ...EXPERT, reads: 0 } }).map(([who, skill]) => {
  const runs = Array.from({ length: 60 }, (_, i) => play(skill, i + 1)), times = runs.flatMap(({ a }) => (a.phase === 'won' ? [Math.round(a.time)] : []));
  return { who, winsOf60: times.length, shortest: Math.min(...times), longest: Math.max(...times), attacks: new Set(runs.flatMap((r) => r.log.flatMap((e) => (e.type === 'warn' ? [e.attack] : [])))).size };
});
console.table(table);
const [expert, beginner, blind] = table;
assert(expert.winsOf60 > 54 && expert.shortest > 20 && expert.longest < 120 && expert.attacks === Object.keys(ATTACKS).length);
assert(beginner.winsOf60 > 10 && beginner.winsOf60 < 45 && blind.winsOf60 < 5);
for (const [name, { area, warn }] of Object.entries(ATTACKS)) assert(warn >= fairWarning(area, BOSS.walk), `nobody can walk out of ${name}`);
assert.deepEqual(play(EXPERT, 7, true), play(EXPERT, 7));
