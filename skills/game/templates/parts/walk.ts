// A figure that walks and hops on uneven ground. Pure maths in fixed steps, beside follow.ts.
import { ahead, floorAt, wrap, type Place } from './follow.ts';

/** Starting values from taste. Metres, seconds, radians. Starting, stopping and turning are numbers of their own. */
export const WALK = {
  run: 4.4, start: 24, stop: 34, air: 0.4, // `air` is the share of `start` that works in a hop.
  turn: 13,
  hop: 1.1, rise: 0.36, // How high, and how long to the top. Gravity follows from both.
  late: 0.1, early: 0.12, // A hop after the edge, and a press before the landing.
  step: 0.32, // Goes up such a stair without a hop, and stays on the ground downhill.
  slope: 0.75, slide: 3, // Steeper than 43 degrees he cannot climb, and slides.
  round: 0.3, tall: 1.7, fall: 16,
};
export type Walk = typeof WALK;

export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; ground: boolean;
  /** Seconds since the last ground, and since the last press for a hop. */
  air: number; press: number;
  /** A hop that the released key can still cut short. */
  rising: boolean;
  /** Metres over the ground. The legs take their pose from it, so the feet do not slide. */
  way: number;
  /** A stair lifts the rules at once. Draw him at y - stair, and he goes up softly. */
  stair: number;
}
export interface Wish {
  /** Side and ahead, together at most 1 long. Half is half the speed. */
  move: readonly [side: number, ahead: number];
  /** Pressed in this step, and still held. */
  jump: boolean; held: boolean;
}

export const createBody = (x: number, z: number, yaw: number, place: Place): Body =>
  ({ x, y: place.ground(x, z), z, vx: 0, vy: 0, vz: 0, yaw, ground: true, air: 0, press: 9, rising: false, way: 0, stair: 0 });

/** One step. `frame` is the yaw that "ahead" on the stick means: `eye.frame` of follow.ts. */
export function walk(body: Body, wish: Wish, frame: number, place: Place, dt: number, w: Walk = WALK): 'hop' | 'land' | undefined {
  const long = Math.max(1, Math.hypot(...wish.move)), [side, on] = [wish.move[0] / long, wish.move[1] / long], [fx, , fz] = ahead(frame);
  let tx = (fx * on - fz * side) * w.run, tz = (fz * on + fx * side) * w.run; // The right of (x, z) is (-z, x).
  const wants = Math.hypot(tx, tz) > 0.1;
  if (wants) { const d = wrap(Math.atan2(-tx, -tz) - body.yaw); body.yaw = wrap(body.yaw + Math.sign(d) * Math.min(Math.abs(d), w.turn * dt)); }

  // The slope he touches, in a hop too, unless he stands on something.
  const { x, y, z } = body, bare = y - place.ground(x, z) < 0.02;
  const gx = bare ? (place.ground(x + 0.15, z) - place.ground(x - 0.15, z)) / 0.3 : 0, gz = bare ? (place.ground(x, z + 0.15) - place.ground(x, z - 0.15)) / 0.3 : 0;
  const steep = Math.hypot(gx, gz), slips = steep > Math.tan(w.slope);
  if (slips) {
    const up = Math.max(0, (tx * gx + tz * gz) / steep) + w.slide, was = Math.max(0, (body.vx * gx + body.vz * gz) / steep);
    tx -= (gx / steep) * up; tz -= (gz / steep) * up;
    body.vx -= (gx / steep) * was; body.vz -= (gz / steep) * was;
  } else if (wants) {
    const along = Math.hypot(1, (tx * gx + tz * gz) / Math.hypot(tx, tz)); // The same speed over the ground, so less across the map.
    tx /= along; tz /= along;
  }
  const dx = tx - body.vx, dz = tz - body.vz, gap = Math.hypot(dx, dz), most = (wants ? w.start : w.stop) * (body.ground ? 1 : w.air) * dt;
  const part = gap > most ? most / gap : 1;
  body.vx += dx * part; body.vz += dz * part;

  let happened: 'hop' | 'land' | undefined;
  const gravity = (2 * w.hop) / w.rise ** 2, leap = (2 * w.hop) / w.rise;
  body.press = wish.jump ? 0 : body.press + dt;
  body.air = body.ground && !slips ? 0 : body.air + dt; // What is too steep is no ground to hop from, or he hops up where he cannot walk.
  if (body.press <= w.early + 1e-9 && body.air <= w.late + 1e-9) {
    body.vy = leap; body.ground = false; body.rising = true; body.press = body.air = 9;
    happened = 'hop';
  } else if (body.rising && !wish.held && body.vy < leap * 0.8) { body.vy /= 2; body.rising = false; } // A tap gives about half the height.
  if (body.vy <= 0) body.rising = false;

  body.x += body.vx * dt; body.z += body.vz * dt;
  const reach = body.ground ? w.step : 0.1;
  for (const { a, b } of place.boxes) {
    if (b[1] <= y + reach || a[1] >= y + w.tall - 1e-6) continue;
    const cx = Math.min(b[0], Math.max(a[0], body.x)), cz = Math.min(b[2], Math.max(a[2], body.z)), px = body.x - cx, pz = body.z - cz, d = Math.hypot(px, pz);
    if (d >= w.round || d < 1e-9) continue; // shortcut: at 4 m/s nobody gets as deep as the middle of a wall in one step. Faster things need a sweep.
    // Past an edge he has just left he is led out at 2 m/s. At once would be a jerk of 18 cm: he stands until 12 cm beyond the edge, and `round` is 30.
    const out = !body.ground && y > b[1] - 0.6 ? Math.min(w.round, d + 2 * dt) : w.round;
    body.x = cx + (px / d) * out; body.z = cz + (pz / d) * out;
    const into = Math.min(0, (body.vx * px + body.vz * pz) / d);
    body.vx -= (px / d) * into; body.vz -= (pz / d) * into;
  }
  // Ground or a stair that would lift his head into a ceiling is a wall. He slides along it where one of the two directions is free.
  const low = (nx: number, nz: number) => {
    const floor = floorAt(place, nx, nz, y + reach);
    return floor > y && place.boxes.some(({ a, b }) => a[1] >= y + w.tall - 1e-6 && a[1] < floor + w.tall
      && Math.hypot(nx - Math.min(b[0], Math.max(a[0], nx)), nz - Math.min(b[2], Math.max(a[2], nz))) < w.round);
  };
  if (low(body.x, body.z)) {
    const alongX = !low(body.x, z), alongZ = !alongX && !low(x, body.z);
    if (!alongX) { body.x = x; body.vx = 0; }
    if (!alongZ) { body.z = z; body.vz = 0; }
  }
  const moved = Math.hypot(body.x - x, body.z - z);

  const floor = floorAt(place, body.x, body.z, y + reach);
  if (body.ground && floor > y - w.step) {
    const jump = floor - y;
    if (Math.abs(jump) > moved * 1.2 + 0.02) body.stair += jump; // More than a slope: a stair.
    body.y = floor;
    body.way += Math.hypot(moved, body.y - y - (Math.abs(jump) > moved * 1.2 ? jump : 0));
  } else {
    if (body.ground) { body.ground = false; body.air = dt; body.vy = 0; }
    body.vy = Math.max(-w.fall, body.vy - gravity * dt);
    body.y += body.vy * dt;
    if (body.vy > 0) for (const { a, b } of place.boxes) {
      if (a[1] > y + w.tall - 0.01 && body.y + w.tall > a[1] && body.x > a[0] - w.round && body.x < b[0] + w.round && body.z > a[2] - w.round && body.z < b[2] + w.round) { body.y = a[1] - w.tall; body.vy = 0; }
    }
    if (body.y <= floor) {
      body.y = floor;
      if (body.vy <= 0) { if (body.vy < -2) happened = 'land'; body.ground = true; body.vy = 0; }
    }
  }
  body.stair *= Math.exp(-14 * dt);
  return happened;
}

/** The picture between two steps. */
export function betweenBodies(a: Body, b: Body, part: number): Body {
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 1) return b; // Another place and no way.
  const of = (key: 'x' | 'y' | 'z' | 'way' | 'stair') => a[key] + (b[key] - a[key]) * part;
  return { ...b, x: of('x'), y: of('y'), z: of('z'), way: of('way'), stair: of('stair'), yaw: a.yaw + wrap(b.yaw - a.yaw) * part };
}
