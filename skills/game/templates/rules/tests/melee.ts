// Checks that a fight is fair, and that every blow has an answer. Run: node tests/melee.ts
import assert from 'node:assert/strict';
import { BLOWS, landing, makeFighter, move, stepMelee, type Fighter, type MeleeEvent, type Wish } from '../src/melee.ts';
import { STEP } from '../src/sim.ts';
import { BEGINNER, EXPERT, makeBot, type Skill } from './melee-bot.ts';

type Mind = (me: Fighter, foe: Fighter) => Wish;
const idle: Wish = { x: 0, y: 0, face: 0, guard: false, act: '' };
/** A minute at most. `turned` puts the second one first in the list. */
function duel(a: Mind, b: Mind, turned = false) {
  const one = makeFighter('a', 'a', -2, 0), two = makeFighter('b', 'b', 2, 0, { facing: Math.PI }), all = turned ? [two, one] : [one, two];
  for (let t = 0; t < 60 && one.hp > 0 && two.hp > 0; t += STEP) {
    const wishes = { a: a(one, two), b: b(two, one) };
    stepMelee(all, wishes, () => {});
    move(one, wishes.a, 3.5); move(two, wishes.b, 3.5);
  }
  return { one, two };
}
/** Of 400 fights. */
function share(first: (seed: number) => Mind, y: Skill): number {
  let a = 0, b = 0;
  for (let seed = 1; seed <= 400; seed++) { const { one, two } = duel(first(seed), makeBot(y, seed + 1000)); a += +(one.hp > two.hp); b += +(two.hp > one.hp); }
  return +(a / (a + b)).toFixed(2);
}

for (let seed = 1; seed <= 200; seed++) { const fight = (turned: boolean) => duel(makeBot(EXPERT, seed), makeBot(EXPERT, seed + 1000), turned); assert.deepEqual(fight(true), fight(false), 'the place in the list counts'); }
const same = duel(() => ({ ...idle, x: 1, act: 'light' }), () => ({ ...idle, x: -1, face: Math.PI, act: 'light' }));
assert.deepEqual([same.one.hp, same.two.hp], [0, 0]);

const even = share((seed) => makeBot(EXPERT, seed), EXPERT), skilled = share((seed) => makeBot(EXPERT, seed), BEGINNER), oneKey: Record<string, number> = {};
for (const key of ['light', 'heavy', 'dodge', 'guard']) oneKey[key] = share(() => (me, foe) => { const face = Math.atan2(foe.y - me.y, foe.x - me.x); return { x: Math.cos(face), y: Math.sin(face), face, guard: key === 'guard', act: key === 'guard' ? '' : key }; }, EXPERT);
console.log(JSON.stringify({ firstOfTwoEqual: even, expertAgainstBeginner: skilled, oneKeyAgainstExpert: oneKey }));
assert(even > 0.43 && even < 0.57 && skilled > 0.85 && Object.values(oneKey).every((won) => won < 0.3));

/** One blow against somebody 1.5 m ahead who does `answer`. What came of it. */
function meets(blow: string, answer: (t: number) => Partial<Wish>, own: Partial<Fighter> = {}, steps = 90) {
  const a = makeFighter('a', 'a', 0, 0), b = makeFighter('b', 'b', 1.5, 0, { facing: Math.PI, ...own }), log: MeleeEvent[] = [];
  for (let i = 0; i < steps; i++) stepMelee([a, b], { a: { ...idle, act: i && steps === 90 ? '' : blow }, b: { ...idle, face: Math.PI, ...answer(i * STEP) } }, (e) => log.push(e));
  return { a, b, how: log.flatMap((e) => (e.type === 'struck' && e.by === 'a' ? [e.how] : e.type === 'hint' ? [e.tell] : [])) };
}
for (const [name, b] of Object.entries(BLOWS)) {
  assert(b.stuns >= b.hit + b.rest, `${name}: who was hit is free before the one who hit him`);
  assert.deepEqual(meets(name, () => ({})).how, ['hit']);
  assert.deepEqual(meets(name, () => ({ guard: true })).how, [b.breaks ? 'hit' : 'blocked']);
  assert.deepEqual(meets(name, (t) => ({ guard: t > b.wind - 0.05 })).how, ['parried']);
  assert(!meets(name, (t) => ({ guard: Math.floor(t * 20) % 2 === 0 })).how.includes('parried'));
  assert.deepEqual(meets(name, (t) => ({ act: Math.abs(t - b.wind + 0.1) < STEP / 2 ? 'dodge' : '' })).how, ['dodged']);
  // A clip that touches at 0.9 s of 1.6.
  assert(Math.abs(landing(b.wind, b, 0.9, 1.6) - 0.9) < 1e-9);
  for (let t = STEP; t <= b.wind + b.hit + b.rest; t += STEP) { const by = landing(t, b, 0.9, 1.6) - landing(t - STEP, b, 0.9, 1.6); assert(by >= 0 && by < 0.042); }
}
const first = meets('heavy', (t) => ({ act: t ? '' : 'light' }));
assert.deepEqual([first.a.hp, first.b.hp], [100 - BLOWS.light.hurts, 100], 'a light blow stops a heavy one');
// Armour rings each time, and after the third vain blow the game says once what to do instead.
const armour = { half: 100, tell: 'from-behind' }, rings = meets('light', () => ({}), { armour }, 300);
assert.deepEqual([rings.b.hp, rings.how.slice(0, 5), rings.how.filter((how) => how === armour.tell).length], [100, ['armour', 'armour', 'armour', armour.tell, 'armour'], 1]);
assert.deepEqual(meets('light', () => ({ face: 0 }), { armour }).how, ['hit']);
// Truce, until he strikes.
assert.deepEqual([meets('light', () => ({}), { truce: 5 }).how.length, meets('light', (t) => ({ act: t ? '' : 'heavy' }), { truce: 5 }).how.length], [0, 1]);

// Five around one: between two hits he is free for a moment.
const alone = makeFighter('one', 'one', 0, 0, { hp: 1000 }), gang = Array.from({ length: 5 }, (_, i) => makeFighter(`g${i}`, 'gang', Math.cos(i * 1.257) * 1.3, Math.sin(i * 1.257) * 1.3));
let free = 0, least = Infinity, hits = 0;
for (let i = 0; i < 3600; i++) {
  stepMelee([alone, ...gang], Object.fromEntries(gang.map((g, k) => [g.id, { ...idle, face: Math.atan2(-g.y, -g.x), act: i > k * 7 ? 'light' : '' }])), (e) => { if (e.type === 'struck') { if (hits++) least = Math.min(least, free); free = 0; } });
  if (alone.doing === 'free') free += STEP;
}
assert(hits > 20 && least > 0.1, 'held for ever');
