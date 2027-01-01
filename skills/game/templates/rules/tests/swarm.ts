// Checks that the grid answers like asking everybody, what it saves, and that the round can be won and lost. Run: node tests/swarm.ts
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';
import { createSwarm, makeGrid, near, pushes, stepSwarm, SWARM, type Swarm } from '../src/swarm.ts';

const random = makeRng(1), many = (n: number, size: number, off = 0) => Array.from({ length: n }, () => ({ x: random() * size - off, y: random() * size - off }));
type Spots = ReturnType<typeof many>;

// The grid against the slow and sure way: dense and thin, on one spot, outside the field, with a reach of less and of more than a cell.
const all = (bodies: Spots, x: number, y: number, reach: number) => [...bodies.keys()].filter((i) => Math.sqrt((bodies[i].x - x) ** 2 + (bodies[i].y - y) ** 2) < reach);
let found = 0;
for (let round = 0; round < 60; round++) {
  const bodies = [...many(200, [90, 400, 1400][round % 3], 100), { x: 50, y: 50 }, { x: 50, y: 50 }, { x: 0, y: 0 }], cell = 5 + random() * 60, grid = makeGrid(bodies, 300, cell);
  for (const { x, y } of [...bodies.slice(-40), ...many(20, 900, 300)]) for (const reach of [cell * 0.4, cell, cell * 3.7]) {
    const seen: number[] = [];
    near(grid, x, y, reach, (i) => seen.push(i));
    assert.deepEqual(seen.sort((a, b) => a - b), all(bodies, x, y, reach), `cell ${cell}, reach ${reach} at ${x}, ${y}`);
    found += seen.length;
  }
}
assert(found > 10000, `only ${found} neighbours were compared`);
/** What `pushes` gives, without a grid. */
const slow = (bodies: Spots, space: number) => bodies.map((a, i) => bodies.reduce((out, b, k) => {
  const far = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2), give = (space - far) / 2;
  return k === i || far >= space ? out : { x: out.x + (far ? ((a.x - b.x) / far) * give : i < k ? -give : give), y: out.y + (far ? ((a.y - b.y) / far) * give : 0) };
}, { x: 0, y: 0 }));
const crowd = [...many(300, 300), { x: 9, y: 9 }, { x: 9, y: 9 }], quick = pushes(makeGrid(crowd, 300, 22), 22);
for (const [i, p] of slow(crowd, 22).entries()) assert(Math.hypot(p.x - quick[i].x, p.y - quick[i].y) < 1e-9, `${i} is pushed to another place`);

// What it saves, in a crowd as dense as in play. Only printed: another machine has other numbers.
const ms = (work: () => unknown) => +Array.from({ length: 15 }, () => { const from = performance.now(); work(); return performance.now() - from; }).sort((a, b) => a - b)[7].toFixed(2);
for (const n of [500, 1000, 2000, 4000]) { const size = Math.sqrt(n) * 24, bodies = many(n, size); console.log(JSON.stringify({ n, grid: ms(() => pushes(makeGrid(bodies, size, 22), 22)), all: ms(() => slow(bodies, 22)) })); }

/** Five times a second takes the one of 16 directions with the fewest foes, a little towards what lies there. `late`: steps between seeing and doing. */
function runner(late = 0) {
  const ways: [number, number][] = [];
  return (s: Swarm): [number, number] => {
    let way = ways.at(-1) ?? [0, 0], best = Infinity;
    if (ways.length % 12 === 0) for (let k = 0; k < 16; k++) {
      const x = Math.cos((k * Math.PI) / 8), y = Math.sin((k * Math.PI) / 8), ax = s.player.x + x * 90, ay = s.player.y + y * 90;
      let bad = [ax, ay, SWARM.size - ax, SWARM.size - ay].reduce((sum, far) => sum + Math.max(0, 200 - far) / 20, 0);
      for (const f of s.foes) bad += (Math.max(0, 170 - Math.hypot(f.x - ax, f.y - ay)) / 50) ** 2;
      for (const d of s.drops) bad -= Math.max(0, 240 - Math.hypot(d.x - ax, d.y - ay)) / 300;
      if (bad < best) { best = bad; way = [x, y]; }
    }
    ways.push(way);
    return ways[ways.length - 1 - late] ?? [0, 0];
  };
}
const play = (seed: number, move: (s: Swarm) => [number, number], save = Infinity) => {
  let s = createSwarm(seed), most = 0;
  for (let i = 0; s.phase === 'playing'; i++) { if (i === save) s = JSON.parse(JSON.stringify(s)); stepSwarm(s, ...move(s), STEP); most = Math.max(most, s.foes.length); }
  return { ...s, most };
};
const say = (runs: ReturnType<typeof play>[]) => ({ won: runs.filter((r) => r.phase === 'won').length, of: runs.length, median: Math.round(runs.map((r) => r.time).sort((a, b) => a - b)[runs.length >> 1]), most: Math.max(...runs.map((r) => r.most)) });
const seeds = Array.from({ length: 10 }, (_, i) => i + 1);
const good = say(seeds.map((n) => play(n, runner()))), late = say(seeds.map((n) => play(n, runner(18)))), still = say(seeds.map((n) => play(n, () => [0, 0])));
console.log(JSON.stringify({ good, late, still }));
assert(good.won > 0 && good.won < 10, 'nobody wins, or everybody does');
assert(still.won === 0 && still.median < SWARM.goal / 2, 'standing still is a way to win');
assert.deepEqual(play(3, runner(), 1500), play(3, runner()), 'a save in the middle changes the round');

// The crowd does not become one point, whatever it runs at.
const heap = { ...createSwarm(5), foes: many(300, 60, -1100).map((at, id) => ({ id, ...at, hp: Infinity })) };
heap.player.hp = Infinity;
for (let i = 0; i < 600; i++) stepSwarm(heap, 0, 0, STEP);
const gaps = heap.foes.map((a) => Math.min(...heap.foes.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))).sort((a, b) => a - b), middle = gaps[gaps.length >> 1];
assert(middle > SWARM.foe.round, `half of the crowd stands closer than ${middle}`);
