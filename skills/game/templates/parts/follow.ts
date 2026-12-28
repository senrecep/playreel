// A camera behind a walking figure. Pure maths in fixed steps: no three.js, no page and no clock, so tests/bot.ts can walk it past walls in Node.
// Who may turn it, in this order: the hand of the player, then the way of the figure. Walls and ground change only how near and how high it is.

export type P = [x: number, y: number, z: number];
/** An upright box from its lowest corner to its highest. */
export interface Box { a: P; b: P }
// shortcut: boxes that are not turned, and every box is asked each time. For turned walls or thousands of them put the shape cast of a physics engine into sweep().
export interface Place { ground(x: number, z: number): number; boxes: readonly Box[] }

/** Starting values from taste. Metres, seconds, radians. */
export const LOOK = {
  distance: 4.6, head: 1.45, pitch: -0.24, lowest: -1.1, highest: 0.5,
  lens: 0.17, // The camera is a ball of this size, so no wall cuts the picture. At most 0.6 of `round` in walk.ts: a figure at the corner of a wall must not count as inside.
  thin: 0.4, // A pole or a beam, thinner than this both ways across, may pass between camera and figure.
  wait: 1, swing: 1.2, // After the hand: how long nothing helps, and how fast the help turns at most.
  soon: 0.2, // Seconds that it looks ahead for walls.
  back: 1.6, // Metres a second away from a wall that is gone. Towards the figure it goes at once.
  lead: 0.5, tilt: 0.35, // How far it looks ahead of the figure, and how much of the slope ahead it nods along.
  side: 10, height: 6, // How quickly it follows across the ground, and up and down.
  stay: 0.8, // Seconds to a place where it stays, and back.
};
export type Look = typeof LOOK;

/** Plain data, for the state of the rules. The view needs only `at` and `look`. */
export interface Eye {
  yaw: number; pitch: number;
  /** Seconds since the hand was on it. */
  rest: number;
  /** The nod of the help, on top of the pitch that the hand chose. */
  tilt: number;
  spot: P; lead: [x: number, z: number]; floor: number; far: number;
  stay: number; place: P;
  /** The direction that "ahead" means for the stick. It is the yaw, but it holds still while the camera stays somewhere and the stick is held, until the hand turns the camera again. */
  frame: number; held: boolean;
  at: P; look: P;
}
export interface Walker { x: number; y: number; z: number; vx: number; vz: number; ground: boolean }
export interface Hand {
  /** The change of this step in radians. Left and up are positive. */
  turn: readonly [yaw: number, pitch: number];
  /** A finger rests on the camera, even when it does not move. */
  hand: boolean;
  /** Whether the player wants the camera to turn by itself at all. */
  help: boolean;
  moving: boolean;
  /** A place where the camera stays and only looks at the figure. It must see him from there: a wall between them brings it nearer, with a jump. */
  stay?: P;
}

const clamp = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Where somebody with this yaw and pitch looks. The same as in first person. */
export const ahead = (yaw: number, pitch = 0): P => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const near = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const isThin = ({ a, b }: Box, thin: number) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]].sort((p, q) => p - q)[1] < thin;

/** Where the way from `from` to `to` enters and leaves the box, made larger by `r`: 0 is the start, 1 the end. Nothing when it misses. */
export function through(from: P, to: P, { a, b }: Box, r: number): [number, number] | undefined {
  let enter = -Infinity, leave = Infinity;
  for (let i = 0; i < 3; i++) {
    const way = to[i] - from[i], low = a[i] - r - from[i], high = b[i] + r - from[i];
    if (Math.abs(way) < 1e-9) { if (low > 0 || high < 0) return; continue; }
    enter = Math.max(enter, Math.min(low / way, high / way));
    leave = Math.min(leave, Math.max(low / way, high / way));
  }
  return enter < leave && leave > 0 && enter < 1 ? [enter, leave] : undefined;
}

/** How much of the way a ball gets along before something solid, from 0 to 1. Thin things do not count. */
export function sweep(place: Place, from: P, to: P, look: Look, r = look.lens): number {
  let part = 1;
  for (const box of place.boxes) {
    const hit = isThin(box, look.thin) ? undefined : through(from, to, box, r);
    if (hit) part = Math.min(part, Math.max(0, hit[0]));
  }
  const steps = Math.ceil(near(from, to) / 0.25);
  for (let i = 1, before = Infinity; i <= steps && i / steps < part + 1 / steps; i++) {
    const p = mix(from, to, i / steps), room = p[1] - place.ground(p[0], p[2]) - r;
    if (room < 0) { part = Math.min(part, (i - 1 + (before === Infinity ? 0 : before / (before - room))) / steps); break; }
    before = room;
  }
  return part;
}

/** The highest floor under a foot that is not above `most`. */
export function floorAt(place: Place, x: number, z: number, most: number, foot = 0.12): number {
  let top = place.ground(x, z);
  for (const { a, b } of place.boxes) if (b[1] > top && b[1] <= most && x > a[0] - foot && x < b[0] + foot && z > a[2] - foot && z < b[2] + foot) top = b[1];
  return top;
}

export function createEye(who: Walker, yaw: number, place: Place, look: Look = LOOK): Eye {
  const eye: Eye = {
    yaw, pitch: look.pitch, rest: 99, tilt: 0, spot: [who.x, who.y, who.z], lead: [0, 0], floor: who.y, far: look.distance,
    stay: 0, place: [0, 0, 0], frame: yaw, held: false, at: [0, 0, 0], look: [0, 0, 0],
  };
  follow(eye, who, { turn: [0, 0], hand: false, help: false, moving: false }, place, 0, look);
  return eye;
}

/** One step. Call it after the figure has moved. */
export function follow(eye: Eye, who: Walker, hand: Hand, place: Place, dt: number, look: Look = LOOK): void {
  const [dx, dy] = hand.turn, speed = Math.hypot(who.vx, who.vz);
  eye.rest = hand.hand || dx || dy ? 0 : eye.rest + dt;
  if (!hand.help) { eye.pitch += eye.tilt; eye.tilt = 0; } // Switched off, the nod belongs to the hand: nothing moves now, and nothing is left over.
  eye.yaw = wrap(eye.yaw + dx);
  eye.pitch = clamp(eye.pitch + dy, look.lowest, look.highest);

  if (hand.help && eye.rest > look.wait && speed > 0.5) {
    // With a wall close behind it the help rests. Turning there presses the camera into the wall, and him too, because "to the right" turns along.
    const soft = Math.min(1, eye.rest - look.wait) * clamp(eye.far / look.distance / 0.4 - 0.75, 0, 1), to = [who.vx / speed, who.vz / speed];
    // The sine: nothing turns when he walks straight away from the camera or straight towards it.
    eye.yaw = wrap(eye.yaw + Math.sin(Math.atan2(-to[0], -to[1]) - eye.yaw) * look.swing * soft * Math.min(1, speed / 4) * dt);
    if (who.ground) {
      const rise = floorAt(place, who.x + to[0] * 1.8, who.z + to[1] * 1.8, who.y + 1) - who.y;
      eye.tilt += (clamp(Math.atan(rise / 1.8) * look.tilt, -0.3, 0.3) - eye.tilt) * (1 - Math.exp(-2 * soft * dt));
    }
  }

  // It aims ahead by speed / k, or a soft follower would stay that far behind: "Even on every screen" in feel.md.
  const soft = 1 - Math.exp(-look.side * dt), slow = 1 - Math.exp(-1.5 * dt), { spot, lead } = eye;
  spot[0] += (who.x + who.vx / look.side - spot[0]) * soft;
  spot[2] += (who.z + who.vz / look.side - spot[2]) * soft;
  // A hop does not lift the camera. A fall below the last floor takes it along.
  eye.floor = who.ground ? who.y : Math.min(eye.floor, who.y);
  spot[1] = clamp(spot[1] + (eye.floor - spot[1]) * (1 - Math.exp(-look.height * dt)), who.y - 1.3, who.y + 0.8);
  lead[0] += ((who.vx / 4) * look.lead - lead[0]) * slow;
  lead[1] += ((who.vz / 4) * look.lead - lead[1]) * slow;

  // From the head, which is never in a wall, to the point it looks at, and from there to the camera.
  const head: P = [who.x, who.y + look.head, who.z], wish: P = [spot[0] + lead[0], spot[1] + look.head, spot[2] + lead[1]];
  const at = mix(head, wish, sweep(place, head, wish, look, look.lens + 0.03)); // A little off the wall, or the way back along it would begin in the wall.

  // Ground behind him that rises lifts the camera over it. Nothing is cut short for a gentle slope.
  let [bx, , bz] = ahead(eye.yaw), rise = 0;
  for (let h = 0.5; h <= look.distance; h += 0.5) rise = Math.max(rise, (place.ground(at[0] - bx * h, at[2] - bz * h) + look.lens * 1.5 - at[1]) / h);
  const own = clamp(eye.pitch + eye.tilt, look.lowest, look.highest), lift = Math.min(Math.atan(rise), 1);
  const pitch = Math.max(Math.min(own, look.lowest), own < 0 ? Math.min(own, -lift) : own - lift);

  const dir = ahead(eye.yaw, pitch), full = look.distance * (1 - 0.5 * clamp(pitch / look.highest, 0, 1)); // Nearer when it looks up from below.
  const behind = (far: number, from = at): P => [from[0] - dir[0] * far, from[1] - dir[1] * far, from[2] - dir[2] * far];
  const free = full * sweep(place, at, behind(full), look);
  // Where he will be soon: a wall that comes up there draws it in beforehand, so the jump at the wall is small or none.
  const next: P = [at[0] + who.vx * look.soon, at[1], at[2] + who.vz * look.soon], then = mix(at, next, sweep(place, at, next, look, look.lens + 0.01));
  const soon = full * sweep(place, then, behind(full, then), look);
  eye.far = Math.min(free, soon < eye.far ? soon + (eye.far - soon) * Math.exp((-2 * dt) / look.soon) : eye.far + look.back * dt);
  // A pole may stand between them, but the lens must not stand in the pole.
  for (const box of place.boxes) {
    const hit = isThin(box, look.thin) ? through(at, behind(eye.far), box, look.lens) : undefined;
    if (hit && hit[1] > 1) eye.far *= Math.max(0, hit[0]);
  }
  eye.far = Math.max(0.05, eye.far);

  if (hand.stay) eye.place = [...hand.stay];
  eye.stay = clamp(eye.stay + (hand.stay ? dt : -dt) / look.stay, 0, 1);
  eye.at = behind(eye.far);
  if (eye.stay > 0) {
    const way = mix(eye.at, eye.place, eye.stay * eye.stay * (3 - 2 * eye.stay));
    eye.at = mix(at, way, sweep(place, at, way, look));
  }
  eye.look = at;
  const seen = Math.atan2(eye.at[0] - at[0], eye.at[2] - at[2]);
  if (eye.stay === 1) eye.yaw = seen; // So that it goes on from there and does not swing round when it leaves.
  const gap = wrap(eye.yaw - eye.frame);
  eye.held = hand.moving && (eye.stay > 0 || (eye.held && Math.abs(gap) > 0.01));
  if (!eye.held) eye.frame = eye.stay > 0 ? seen : eye.yaw;
  else if (!hand.stay) eye.frame = wrap(eye.yaw - (gap - dx) * Math.exp(-4 * Math.abs(dx))); // The hand wins: after a turn of 1 radian 2 percent of the gap are left, and without a turn nothing changes.
}

/** The picture between two steps. In front of a wall that has just come up nothing glides, or the camera would be inside it for one picture. */
export const betweenEyes = (a: Eye, b: Eye, part: number): Eye => (near(a.at, b.at) > 0.5 ? b : { ...b, at: mix(a.at, b.at, part), look: mix(a.look, b.look, part) });

/** How solid the figure is drawn, from 0 to 1. A camera pushed against his back must see past him. */
export const solid = (eye: Eye): number => clamp((near(eye.at, eye.look) - 0.5) / 0.6, 0, 1);
