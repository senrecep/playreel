// Checks the plan of the waves, without playing. Run: node tests/waves.ts
import assert from 'node:assert/strict';
import { distances } from '../src/search.ts';
import { along, forecast, problems, type Economy, type Group } from '../src/waves.ts';

const economy: Economy = { gold: 300, tower: { cost: 100, dps: 20, reach: 12 }, efficiency: 0.6, clearBonus: (wave) => 25 + 5 * wave };
const waves = (growth: number): Group[][] => Array.from({ length: 30 }, (_, i) =>
  [{ count: 8 + i, hp: 40 * growth ** i, speed: 2, spacing: 0.8, bounty: 6 * 1.1 ** i }]);

for (const growth of [1.1, 1.12, 1.15, 1.18, 1.2, 1.25]) {
  const plan = forecast(waves(growth), economy), all = plan.map((p) => p.pressure);
  console.log(JSON.stringify({ growth, min: +Math.min(...all).toFixed(2), max: +Math.max(...all).toFixed(2), problems: problems(plan) }));
}
assert.deepEqual(problems(forecast(waves(1.15), economy)), []);
assert.match(problems(forecast(waves(1.25), economy))[0], /^wave 2 is a wall/);
assert.match(problems(forecast(waves(1.1), economy))[0], /too easy/);

// A fast enemy on a path with sharp corners arrives after length / speed.
const path = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 4 }], speed = 20;
let walked = 0, steps = 0;
while (along(path, walked).y < 4) { walked += speed / 60; steps++; }
assert(Math.abs(steps / 60 - 14 / speed) <= 1 / 60, `arrived after ${steps} steps`);

// Refuse a tower that closes the way: 3 x 3 field, goal at the bottom right.
const open = [true, false, true, true, true, true, true, false, true];
assert.equal(distances(3, open, 8)[0], 4);
assert.equal(distances(3, open.with(4, false), 8)[0], -1);
