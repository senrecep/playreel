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

// It comes to rest, and stays on the floor.
const ball = throwOne();
for (let i = 0; i < 3600; i++) step(ball, COURT);
assert.deepEqual([ball.y, ball.vx, ball.vy, ball.vz].map(Math.abs), [BALL.radius, 0, 0, 0]);
