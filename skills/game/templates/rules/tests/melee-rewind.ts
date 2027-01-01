// Plays the room with a slow line and with a changed page. Run: node tests/melee-rewind.ts
import assert from 'node:assert/strict';
import { put, remember, rewound, ROOM, take, type Inbox, type Past } from '../src/melee-rewind.ts';
import { makeFighter, move, stepMelee, type Fighter, type MeleeEvent } from '../src/melee.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';

const idle = { x: 0, y: 0, face: 0, guard: false, act: '' }, light = { ...idle, act: 'light' };
/** `a` strikes at `b`, 1.5 m ahead. */
function room(says: { a?: (i: number) => unknown[]; b?: (i: number) => unknown[] }, own: Partial<Fighter> = {}, seconds = 3, delay = 0) {
  const a = makeFighter('a', 'a', 0, 0), b = makeFighter('b', 'b', 1.5, 0, { hp: 1e4, ...own }), past: Past = [], inbox: Inbox = {}, log: MeleeEvent[] = [];
  let refused = 0;
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    for (const id of ['a', 'b'] as const) for (const data of says[id]?.(i) ?? []) refused += +!put(inbox, id, data, i * STEP);
    const wishes = take(inbox, i * STEP);
    remember(past, i * STEP, [a, b]);
    stepMelee([a, b], wishes, (e) => log.push(e), rewound(past, i * STEP, () => delay));
    move(a, wishes.a, 4); move(b, wishes.b, 4);
  }
  return { a, refused, swings: log.filter((e) => e.type === 'swing' && e.by === 'a').length, hits: log.filter((e) => e.type === 'struck' && e.at === 'b' && e.how === 'hit').length };
}

// Somebody runs past at 4 m/s and is seen 150 ms late. The blow should do what it does to one who is there without a delay.
const random = makeRng(1), run = { ...idle, x: 1 }, wrong = { rewound: 0, not: 0 };
for (let n = 0; n < 300; n++) {
  const press = 30 + Math.floor(random() * 60), strike = (x: number, delay: number) => room({ a: (i) => [{ ...idle, face: Math.PI / 2, act: i === press ? 'light' : '' }], b: () => [run] }, { x, y: 1.2 }, 2.5, delay).hits, saw = strike(-4.6, 0);
  wrong.rewound += +(strike(-4, 0.15) !== saw); wrong.not += +(strike(-4, 0) !== saw);
}
console.log(JSON.stringify({ blowsOf300ThatDidNotDoWhatHeSaw: wrong }));
assert(wrong.rewound <= 3 && wrong.not > 30);

// ---- what a changed page can try
assert.equal(room({ a: () => Array(40).fill(light) }).swings, room({ a: () => [light] }).swings, 'forty at once are one');
assert.equal(room({ a: (i) => (i ? (i % 3 ? [] : [idle]) : [light]) }).swings, 1, 'one message, three steps, one blow');
for (const act of ['constructor', 'spear']) assert.equal(room({ a: () => [{ ...idle, act }] }).swings, 0, 'a weapon that he does not have');
const nonsense = [null, 'x', [], { ...idle, x: NaN }, { ...idle, x: '1' }, { ...idle, face: Infinity }, { ...idle, guard: 1 }, { ...idle, act: null }], broken = room({ a: (i) => (i ? [] : nonsense) });
assert.deepEqual([broken.refused, broken.a], [nonsense.length, room({}).a]);
const inbox: Inbox = {};
assert(put(inbox, 'a', light, 0) && put(inbox, 'a', { ...idle, x: 99, face: 120 }, 0), 'who has turned round many times still plays');
assert.deepEqual(take(inbox, 0).a, { ...light, x: 1, face: 120 }, 'a press is not lost under the next message');
const late = (delay: number) => room({ a: (i) => [i === 90 ? light : idle], b: () => [run] }, {}, 3, delay).hits;
assert.deepEqual([late(10), late(NaN)], [0, 0]);
assert.equal(room({ a: (i) => [i === 90 ? light : idle], b: (i) => (i ? [] : [{ ...idle, face: Math.PI, guard: true }]) }).hits, 1, 'a closed page is no shield');
assert.equal(room({ a: () => [light] }, { truce: ROOM.truce }, ROOM.truce - 0.5).hits, 0);
