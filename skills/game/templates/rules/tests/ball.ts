// Checks that the ball lands where it was shown. Run: node tests/ball.ts
import assert from 'node:assert/strict';
import { BALL, step, whereItLands, type Ball, type Point, type Wall } from '../src/ball.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';

const COURT: Wall[] = [{ nx: 1, nz: 0, at: -5 }, { nx: -1, nz: 0, at: -5 }, { nx: 0, nz: 1, at: -5 }, { nx: 0, nz: -1, at: -5 }];
const random = makeRng(1), between = (a: number, b: number) => a + random() * (b - a);
const throwOne = (): Ball => ({ x: between(-4, 4), y: between(0.5, 3), z: between(-4, 4), vx: between(-12, 12), vy: between(-3, 10), vz: between(-12, 12) });

let bounced = 0;
for (let i = 0; i < 1000; i++) {
  const ball = throwOne(), before = { ...ball }, shown = whereItLands(ball, COURT);
  assert.deepEqual(ball, before, 'looking ahead moved the real ball');
  assert(shown.land, `throw ${i} never lands`);
  const path: Point[] = [];
  let land: Point | undefined, turned = false;
  while (!land) {
    const { vx, vz } = ball;
    land = step(ball, COURT);
    turned ||= !land && (vx * ball.vx < 0 || vz * ball.vz < 0); // only a wall turns it round
    path.push(land ?? { x: ball.x, y: ball.y, z: ball.z });
  }
  assert.deepEqual([shown.land, shown.path, shown.steps], [land, path, path.length], `throw ${i}`);
  assert(Math.abs(land.x) <= 5 && Math.abs(land.z) <= 5, `throw ${i} left the court`);
  bounced += Number(turned);
}
console.log(JSON.stringify({ throws: 1000, offAWall: bounced }));
assert(bounced > 200, 'too few throws meet a wall for this to say anything');

// Without air and walls it is the parabola that one can work out by hand.
const vacuum = { ...BALL, air: 0 };
let worst = 0;
for (let i = 0; i < 1000; i++) {
  const b = throwOne(), shown = whereItLands(b, [], vacuum);
  const at = (t: number) => ({ x: b.x + b.vx * t, y: b.y + b.vy * t - (vacuum.gravity * t * t) / 2, z: b.z + b.vz * t });
  const far = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  shown.path.slice(0, -1).forEach((p, n) => (worst = Math.max(worst, far(p, at((n + 1) * STEP)))));
  const t = (b.vy + Math.sqrt(b.vy ** 2 + 2 * vacuum.gravity * (b.y - vacuum.radius))) / vacuum.gravity;
  worst = Math.max(worst, far(shown.land!, at(t)));
}
console.log(JSON.stringify({ furthestFromTheParabolaInMetres: +worst.toFixed(4) }));
assert(worst <= 0.05);
// A long fall ends at the speed where the air holds the weight.
const falling: Ball = { x: 0, y: 1000, z: 0, vx: 0, vy: 0, vz: 0 };
assert.deepEqual([whereItLands(falling, [], BALL, 30).land, whereItLands(falling, [], BALL, 30).path.length], [undefined, 30], 'after `most` steps it is still in the air');
for (let i = 0; i < 900; i++) step(falling);
assert(Math.abs(falling.vy + Math.sqrt(BALL.gravity / BALL.air)) < 0.01, `falls at ${-falling.vy} m/s`);

const near = (is: number[], should: number[], what: string) => is.forEach((n, i) => assert(Math.abs(n - should[i]) < 1e-9, `${what}: ${is}, not ${should}`));
// Straight into a wall at x = 5, without weight and air: its side touches the wall and not its middle.
const thrown: Ball = { x: 0, y: 1, z: 0, vx: 10, vy: 0, vz: 2 }, side = 5 - BALL.radius;
for (let i = 0; i < 60; i++) step(thrown, COURT, { ...vacuum, gravity: 0 });
near([thrown.x, thrown.z, thrown.vx, thrown.vz], [side - BALL.bounce * (10 - side), 2, -10 * BALL.bounce, 2], 'off the wall');
// The same across the other way.
const across: Ball = { x: 0, y: 1, z: 0, vx: 2, vy: 0, vz: -10 };
for (let i = 0; i < 60; i++) step(across, [{ nx: 0, nz: 1, at: -5 }], { ...vacuum, gravity: 0 });
near([across.x, across.z, across.vx, across.vz], [2, BALL.bounce * (10 - side) - side, 2, 10 * BALL.bounce], 'off the wall across');
// One bounce on the floor.
const dropped: Ball = { x: 0, y: 1, z: 0, vx: 3, vy: 0, vz: -2 };
while (!step(dropped, [], vacuum));
near([dropped.vx, dropped.vy, dropped.vz], [3 * BALL.keep, BALL.bounce * Math.sqrt(2 * BALL.gravity * (1 - BALL.radius)), -2 * BALL.keep], 'off the floor');

// It comes to rest, and stays on the floor.
const ball = throwOne();
for (let i = 0; i < 3600; i++) step(ball, COURT);
assert.deepEqual([ball.y, ball.vx, ball.vy, ball.vz].map(Math.abs), [BALL.radius, 0, 0, 0]);
