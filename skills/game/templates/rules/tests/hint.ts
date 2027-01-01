// Checks that help comes to who is stuck and to nobody else, and that it is true. Run: node tests/hint.ts
import assert from 'node:assert/strict';
import { nextMove } from '../src/hint-puzzle.ts';
import { freshHints, onSecond, stepHints, type Hint } from '../src/hint.ts';
import { LEVELS } from '../src/puzzle-levels.ts';
import { apply, parse, solved, type Move, type State } from '../src/puzzle.ts';
import { makeRng } from '../src/rng.ts';

interface Place { lamp: boolean; door: boolean }
const LIST: Hint<Place>[] = [
  { id: 'look', after: 20, fits: (s) => !s.lamp },
  { id: 'lamp', after: 60, fits: (s) => !s.lamp },
  { id: 'door', after: 20, fits: (s) => s.lamp && s.door },
];
/** When each hint came, in seconds, for a player who does something new every `pace` seconds. */
function play(pace: number, s: Place, fps = 60): Record<string, number> {
  const h = freshHints(), came: Record<string, number> = {};
  for (let i = 1; i <= 100 * fps; i++) {
    stepHints(h, LIST, s, String(Math.floor(i / fps / pace)), 1 / fps);
    if (h.now) came[h.now] ??= i / fps;
  }
  return came;
}
const dark = { lamp: false, door: false };
assert.deepEqual(play(19, dark), {}, 'who gets on is left alone');
for (const fps of [20, 60]) {
  const { look, lamp, ...more } = play(1000, dark, fps);
  assert(Math.abs(look - 20) < 0.11 && Math.abs(lamp - 60) < 0.11 && !Object.keys(more).length, `${fps}: ${look}, ${lamp}`);
}
assert.deepEqual(play(1000, { lamp: true, door: false }), {}, 'nothing to say about a door that he has not found');
const h = freshHints();
stepHints(h, LIST, dark, 'a', 30);
assert.equal(h.now, 'look');
stepHints(h, LIST, dark, 'b', 1 / 60);
assert.equal(h.now, undefined, 'something new takes the hint away');

// A rule that nobody sees is told once, at the second time, and a reload does not tell it again.
let met: Record<string, number> = {};
const told = [1, 2, 3, 4].map(() => onSecond(met = JSON.parse(JSON.stringify(met)), 'noise'));
assert.deepEqual(told, [false, true, false, false]);
assert(!onSecond(met, 'light'), 'each rule has its own count');

// From wherever a player has got to, the hints lead to the end, and "back" stands only where no way leads on.
const random = makeRng(5);
let backs = 0;
for (const map of LEVELS) for (let game = 0; game < 20; game++) {
  const level = parse(map), history: State[] = [];
  let s = level.start;
  for (let i = 0; i < 12 && !solved(level, s); i++) {
    const to = apply(level, s, (['L', 'R', 'U', 'D'] as Move[])[Math.floor(random() * 4)])?.state;
    if (to) { history.push(s); s = to; }
  }
  for (let steps = 0; !solved(level, s); steps++) {
    assert(steps < 200, 'the hints lead round in circles');
    const hint = nextMove(level, s);
    assert(hint, 'no hint');
    if (hint !== 'back') { history.push(s); s = apply(level, s, hint)!.state; continue; }
    backs++;
    s = history.pop()!;
  }
  assert.equal(nextMove(level, s), undefined, 'solved: nothing to say');
}
console.log(JSON.stringify({ backs }));
assert(backs > 0, 'no game went wrong, so "back" was not tried');
