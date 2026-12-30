// Checks that a surface can be finished, never gets dirty again and does not depend on the screen. Run: node tests/wipe.ts
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';
import { cleaned, done, isSurface, makeSurface, wipe, type Point, type Surface } from '../src/wipe.ts';

// Back and forth over all of it, with a hole in the middle that does not count.
const counts = (x: number, y: number) => !(x > 10 && x < 20 && y > 10 && y < 16);
const wall = makeSurface(32, 24, counts), RADIUS = 2;
assert.equal(cleaned(wall), 0);
let at: Point = { x: 0, y: 1 };
for (let y = 1; y < 24 + RADIUS; y += RADIUS) {
  for (const to of [{ x: y % 4 === 1 ? 32 : 0, y }, { x: y % 4 === 1 ? 32 : 0, y: y + RADIUS }]) { wipe(wall, at, to, RADIUS); at = to; }
}
assert(done(wall), `only ${cleaned(wall)} after the whole surface`);
assert.equal(wall.dirt.filter((d) => d === -1).length, 9 * 5, 'a cell that does not count must stay as it is');

// Random strokes, also from outside the surface: the share never goes down.
const random = makeRng(1), any = () => ({ x: random() * 40 - 4, y: random() * 32 - 4 }), some = makeSurface(32, 24, counts);
for (let i = 0, was = 0; i < 500; i++) {
  wipe(some, any(), any(), 1 + random() * 3, 0.2);
  assert(cleaned(some) >= was && some.dirt.every((d) => d === -1 || (d >= 0 && d <= 1)), `stroke ${i}`);
  was = cleaned(some);
}

// A mouse that jumps across the surface in one step leaves no gap.
const jump = makeSurface(64, 64);
wipe(jump, { x: 2, y: 3 }, { x: 61, y: 50 }, 1);
for (let t = 0; t <= 1; t += 0.001) assert.equal(jump.dirt[Math.floor(3 + 47 * t) * 64 + Math.floor(2 + 59 * t)], 0, `gap at ${t}`);

// A light tool, the pointer read 20, 60 and 144 times a second, the rule in steps of 1/60 s.
const way = (t: number): Point => ({ x: 16 + 12 * Math.sin(t * 2.1), y: 16 + 12 * Math.sin(t * 3.3) });
const shares = [20, 60, 144].map((fps) => {
  const s = makeSurface(32, 32);
  for (let i = 1, from = way(0); i <= 360; i++) {
    const to = way(Math.floor(i * STEP * fps + 1e-9) / fps);
    wipe(s, from, to, 3, 0.3);
    from = to;
  }
  return cleaned(s);
});
console.log(JSON.stringify({ at20_60_144: shares.map((n) => +n.toFixed(4)) }));
assert(Math.min(...shares) > 0.1 && Math.max(...shares) < 0.95, 'the tool must be light, or the test says nothing');
assert(Math.max(...shares) - Math.min(...shares) < 0.01, `the screen changes the result: ${shares}`);

// One way in 5 pieces and in 60.
const cut = (pieces: number) => {
  const s = makeSurface(32, 8);
  for (let i = 0; i < pieces; i++) wipe(s, { x: 2 + (28 * i) / pieces, y: 4 }, { x: 2 + (28 * (i + 1)) / pieces, y: 4 }, 2, 0.3);
  return cleaned(s);
};
assert(Math.abs(cut(5) - cut(60)) < 1e-9, `5 pieces ${cut(5)}, 60 pieces ${cut(60)}`);
// One pass through the middle of the tool takes away `strength`.
const once = makeSurface(9, 9);
wipe(once, { x: -5, y: 4.5 }, { x: 14, y: 4.5 }, 2, 0.3);
assert(Math.abs(once.dirt[4 * 9 + 4] - 0.7) < 1e-9, `one pass leaves ${once.dirt[4 * 9 + 4]}`);
assert.equal(cleaned(makeSurface(4, 4, () => false)), 1, 'where nothing counts, nothing is left to do');

// Saved and read again, and a broken save is refused.
const back: Surface = JSON.parse(JSON.stringify(some));
assert(isSurface(back));
assert.deepEqual(back, some);
for (const broken of [null, {}, { ...back, width: 31 }, { ...back, dirt: back.dirt.map(() => 2) }, { ...back, dirt: back.dirt.map(() => null) }]) assert(!isSurface(broken));
