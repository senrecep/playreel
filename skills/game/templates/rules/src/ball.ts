// A thrown ball: its one step, and where it will land. The game and the aiming line use the same step, so they cannot disagree.
import { STEP } from './sim.ts';

/** Metres and seconds, y up, the floor at y = 0. A ball's place is its centre, so on the floor it is at y = radius. Starting values. */
export const BALL = {
  radius: 0.12,
  gravity: 9.81,
  air: 0.02,    // The air takes air * speed * speed m/s². 0 is no air.
  bounce: 0.7,  // Share of the speed into the floor or a wall that comes back.
  keep: 0.8,    // Share of the speed along the floor that is left after a bounce.
  roll: 0.6,    // m/s² that a rolling ball loses.
};
export interface Point { x: number; y: number; z: number }
export interface Ball extends Point { vx: number; vy: number; vz: number }
/** A wall without ends or top: the ball stays where nx * x + nz * z >= at. (nx, nz) has the length 1. */
export interface Wall { nx: number; nz: number; at: number }

/** One step of 1/60 s. Changes the ball and returns where it touched the floor, if it did. */
export function step(b: Ball, walls: Wall[] = [], k = BALL): Point | undefined {
  const drag = k.air * Math.hypot(b.vx, b.vy, b.vz);
  const ax = -drag * b.vx, ay = -drag * b.vy - k.gravity, az = -drag * b.vz;
  const was = { x: b.x, y: b.y, z: b.z };
  b.x += (b.vx + (ax * STEP) / 2) * STEP;
  b.y += (b.vy + (ay * STEP) / 2) * STEP;
  b.z += (b.vz + (az * STEP) / 2) * STEP;
  b.vx += ax * STEP;
  b.vy += ay * STEP;
  b.vz += az * STEP;
  for (const w of walls) {
    const past = w.at + k.radius - (w.nx * b.x + w.nz * b.z);
    if (past <= 0) continue;
    b.x += (1 + k.bounce) * past * w.nx;
    b.z += (1 + k.bounce) * past * w.nz;
    const into = w.nx * b.vx + w.nz * b.vz;
    if (into >= 0) continue;
    b.vx -= (1 + k.bounce) * into * w.nx;
    b.vz -= (1 + k.bounce) * into * w.nz;
  }
  if (b.y >= k.radius) return;
  // Where in this step it met the floor, not where it would be below it.
  const part = was.y > k.radius ? (was.y - k.radius) / (was.y - b.y) : 0;
  const touch = { x: was.x + (b.x - was.x) * part, y: k.radius, z: was.z + (b.z - was.z) * part };
  // The speed at the floor itself. The speed below it is higher, and a bounce from that would never die down.
  const back = Math.sqrt(Math.max(0, b.vy ** 2 - 2 * k.gravity * (k.radius - b.y))) * k.bounce;
  if (back > k.gravity * STEP) {
    b.y = k.radius;
    b.vy = back;
    b.vx *= k.keep;
    b.vz *= k.keep;
  } else { // too slow to jump again: it rolls, or else it trembles for ever
    b.y = k.radius;
    b.vy = 0;
    const speed = Math.hypot(b.vx, b.vz), left = speed ? Math.max(0, speed - k.roll * STEP) / speed : 0;
    b.vx *= left;
    b.vz *= left;
  }
  return touch;
}

/** Runs a copy of the ball up to its first touch of the floor. `path` holds a point for each step, `land` is missing when it is still in the air after `most` steps. */
export function whereItLands(ball: Ball, walls?: Wall[], k = BALL, most = 600): { path: Point[]; land?: Point; steps: number } {
  const b = { ...ball }, path: Point[] = [];
  while (path.length < most) {
    const land = step(b, walls, k);
    path.push(land ?? { x: b.x, y: b.y, z: b.z });
    if (land) return { path, land, steps: path.length };
  }
  return { path, steps: most };
}
