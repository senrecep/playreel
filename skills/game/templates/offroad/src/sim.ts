// The rules: a car with four wheels that each stand on their own piece of ground. No DOM, no engine, no clock.
// Forward is -Z, right is +X, up is +Y. Turns are quaternions [x, y, z, w].
import { makeRng, type Rng } from './rng.ts';
import { roadX } from './road.ts';
import { FINISH, GATE, ground, softness, START, waterAt } from './track.ts';
import { TUNING as T } from './tuning.ts';

export const STEP = 1 / 60;
export type Vec = [number, number, number];

/** Device-neutral input for one step. `go` is 1 for gas and -1 for the brake, which becomes reverse when the car stands. */
export interface Input { x: number; go: number; start: boolean }

export interface Wheel {
  /** Length of the spring now, and where the tyre meets the ground, already sunk in. */
  long: number; x: number; y: number; z: number;
  /** Turning speed in rad/s, and the angle so far. */
  spin: number; angle: number;
  /** Newtons on the ground, 0 in the air. */
  load: number;
  /** Metres per second between tyre and ground: along the wheel (above 0: it spins), and all together. */
  slip: number; slide: number;
  sink: number; soft: number;
}
export interface State {
  phase: 'ready' | 'playing' | 'won' | 'lost';
  time: number;
  /** Seconds left until the next gate, and gates passed. */
  left: number; score: number;
  /** How much rain fell today: 0 grips best, 1 worst. */
  wet: number;
  car: { at: Vec; turn: [number, number, number, number]; speed: Vec; spin: Vec; steer: number; gas: number; wheels: Wheel[]; dirt: number };
  /** Seconds that the car lies on its side or hangs. */
  stuck: number; backs: number;
}
/** What a tyre leaves behind, every 0.2 m. The view takes them out of `sim.marks`. `joined`: it goes on from the last mark of this wheel. */
export interface Mark { wheel: number; x: number; z: number; ahead: [number, number]; depth: number; slip: number; soft: number; rolled: number; time: number; joined: boolean }
export interface Saved { state: State; seed: number; random: number; last: ([number, number] | null)[]; bumped: number }
export const isSaved = (d: any): d is Saved => Number.isFinite(d?.random) && Number.isFinite(d.bumped) && Array.isArray(d.last) && Number.isFinite(d.state?.left) && Array.isArray(d.state.car?.at) && d.state.car.wheels?.length === 4;
/** A list and not only a type, so that the bot can name what never happens. */
export const EVENTS = ['start', 'gate', 'splash', 'bump', 'back', 'late', 'win'] as const;
export type GameEvent = (typeof EVENTS)[number];

/** Further than this in one step is no way: the car was put somewhere else. */
const JUMP = 3;
/** The picture between two steps, see steps.ts. Whatever moves by itself is mixed. Loads, slips and counts come from the last step. A new round, and a car that was put back on the track, stand at once where they are. */
export function between(from: State, to: State, part: number): State {
  const a = from.car, b = to.car, mix = (x: number, y: number) => x + (y - x) * part, all = <V extends number[]>(x: V, y: V) => y.map((v, i) => mix(x[i], v)) as V;
  if (to.time < from.time || to.backs !== from.backs || Math.hypot(...add(b.at, a.at, -1)) > JUMP) return to;
  // One step turns the car so little that the straight way between two quaternions will do. The two may have opposite signs and mean the same.
  const near = a.turn.reduce((sum, v, i) => sum + v * b.turn[i], 0) < 0 ? -1 : 1, turn = all(a.turn.map((v) => v * near) as typeof b.turn, b.turn), size = Math.hypot(...turn);
  const wheels = b.wheels.map((w, i) => {
    const o = a.wheels[i], lap = Math.PI * 200, over = Math.round((w.angle - o.angle) / lap) * lap; // the angle begins again at 0 after a hundred turns
    return { ...w, long: mix(o.long, w.long), x: mix(o.x, w.x), y: mix(o.y, w.y), z: mix(o.z, w.z), angle: mix(o.angle + over, w.angle) };
  });
  return {
    ...to, time: mix(from.time, to.time), left: to.score === from.score ? mix(from.left, to.left) : to.left,
    car: { ...b, at: all(a.at, b.at), speed: all(a.speed, b.speed), turn: turn.map((v) => v / size) as typeof b.turn, steer: mix(a.steer, b.steer), dirt: mix(a.dirt, b.dirt), wheels },
  };
}

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** The three axes of the car in the world: right, up, back. */
export const axes = ([x, y, z, w]: State['car']['turn']): [Vec, Vec, Vec] => [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
];

/** Upper ends of the springs, seen from the middle of the mass: front left, front right, rear left, rear right. */
export const HUBS: Vec[] = [[-0.8, 0.04, -1.36], [0.8, 0.04, -1.36], [-0.8, 0.04, 1.36], [0.8, 0.04, 1.36]];
/** Corners of the body that can hit the ground: bumpers, sills, roof. */
const CORNERS: Vec[] = [[-0.75, -0.2, -2.05], [0.75, -0.2, -2.05], [-0.75, -0.2, 2.05], [0.75, -0.2, 2.05], [-0.8, -0.28, 0], [0.8, -0.28, 0], [-0.65, 1.12, -0.3], [0.65, 1.12, -0.3], [-0.65, 1.12, 1.7], [0.65, 1.12, 1.7]];
const INERTIA: Vec = [2900, 3100, 950], HALVES = 2, WHEEL_INERTIA = 2.6, G = 9.81;

export class Sim {
  state!: State;
  /** Events and tyre marks since the last render. The view reads them, then empties the lists. */
  events: GameEvent[] = [];
  marks: Mark[] = [];
  seed!: number;
  private random!: Rng;
  private last: ([number, number] | null)[] = [null, null, null, null];

  constructor(seed = 1) { this.reset(seed); }

  reset(seed: number): void {
    this.seed = seed;
    this.random = makeRng(seed);
    this.events = []; this.marks = []; this.last = [null, null, null, null]; this.bumped = -9;
    this.state = {
      phase: 'ready', time: 0, left: T.firstTime, score: 0, wet: this.random(), stuck: 0, backs: 0,
      car: { at: [0, 0, 0], turn: [0, 0, 0, 1], speed: [0, 0, 0], spin: [0, 0, 0], steer: 0, gas: 0, dirt: 0,
        wheels: HUBS.map(() => ({ long: 0.4, x: 0, y: 0, z: 0, spin: 0, angle: 0, load: 0, slip: 0, slide: 0, sink: 0, soft: 0 })) },
    };
    this.put(START);
    for (let i = 0; i < 90; i++) this.drive(0, 0); // it settles on its springs before anyone sees it
    this.marks = [];
  }

  /** Puts the car on the middle of the track, looking along it. */
  private put(s: number): void {
    const { car } = this.state, x = roadX(s), a = -Math.atan2(roadX(s + 2) - roadX(s - 2), 4);
    const y = Math.max(...HUBS.map(([hx, , hz]) => ground(x + hx * Math.cos(a) + hz * Math.sin(a), -s - hx * Math.sin(a) + hz * Math.cos(a))));
    car.at = [x, y + 0.85, -s]; car.turn = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; car.speed = [0, 0, 0]; car.spin = [0, 0, 0]; car.steer = car.gas = 0;
    for (const w of car.wheels) w.spin = 0;
    this.last = [null, null, null, null]; this.state.stuck = 0;
  }

  step(input: Input): void {
    const s = this.state;
    if (s.phase !== 'playing') {
      if (s.phase !== 'ready') { const ahead = -dot(s.car.speed, axes(s.car.turn)[2]); this.drive(0, Math.abs(ahead) > 0.6 ? -Math.sign(ahead) : 0); } // it brakes, whichever way it rolls, and then stands. The brake alone would become reverse
      if (!input.start) return;
      if (s.phase !== 'ready') this.reset(Math.floor(this.random() * 2 ** 31));
      this.state.phase = 'playing';
      this.events.push('start');
      return;
    }
    s.time += STEP;
    s.left -= STEP;
    const { car } = s, wades = () => car.wheels.some((w) => w.load > 0 && w.y < waterAt(-w.z, w.x - roadX(-w.z)) - 0.03), under = wades(), fast = Math.hypot(car.speed[0], car.speed[2]);
    this.drive(clamp(input.x, -1, 1), clamp(input.go, -1, 1));
    if (!under && fast > 3 && wades()) this.events.push('splash');

    const along = -car.at[2], off = Math.abs(car.at[0] - roadX(along)), upright = axes(car.turn)[1][1];
    s.stuck = upright < 0.35 ? s.stuck + STEP : 0;
    if (off > T.edge || s.stuck > 1.2 || along < START - 18) { this.put(clamp(along, START, FINISH)); s.backs += 1; this.events.push('back'); }
    if (along > START + (s.score + 1) * GATE) { s.score += 1; s.left += T.gateTime; this.events.push('gate'); }
    if (along >= FINISH) { s.phase = 'won'; this.events.push('win'); } else if (s.left <= 0) { s.left = 0; s.phase = 'lost'; this.events.push('late'); }
  }

  /** One step of the car: springs, tyres, engine, and then the body moves. */
  private drive(x: number, go: number): void {
    const { state: { car, wet, time } } = this, dt = STEP / HALVES, m = T.mass, r = T.wheelRadius;
    const pace = Math.hypot(...car.speed);
    const wish = x * T.steer / (1 + pace * 0.075);
    car.steer += clamp(wish - car.steer, -T.steerSpeed * STEP, T.steerSpeed * STEP);
    car.gas += clamp(go - car.gas, -6 * STEP, 5 * STEP);
    let hit = 0;
    for (let half = 0; half < HALVES; half++) {
      const [right, up, back] = axes(car.turn), ahead = -dot(car.speed, back);
      let force: Vec = [0, -m * G, 0], turn: Vec = [0, 0, 0];
      const push = (f: Vec, arm: Vec) => { force = add(force, f); turn = add(turn, cross(arm, f)); };
      // Gas against the rolling direction brakes first.
      const braking = car.gas * ahead < 0 && Math.abs(ahead) > 0.6, engine = braking ? 0 : Math.min(T.pull, T.power / Math.max(1, Math.abs(ahead))) * car.gas * (car.gas < 0 ? 0.5 : 1);
      const before = car.wheels.map((w) => w.long);
      car.wheels.forEach((w, i) => {
        const [hx, hy, hz] = HUBS[i], arm = add(add([right[0] * hx, right[1] * hx, right[2] * hx], up, hy), back, hz), top = add(car.at, arm), hub = add(top, up, -w.long);
        const a = i < 2 ? car.steer : 0, nose: Vec = unit(add([-back[0] * Math.cos(a), -back[1] * Math.cos(a), -back[2] * Math.cos(a)], right, Math.sin(a)));
        w.soft = softness(hub[0], hub[2]);
        // The tyre is round, so a step in front of it lifts it before its middle is there.
        let y = -Infinity;
        for (const k of [-0.62, 0, 0.62]) y = Math.max(y, ground(hub[0] + nose[0] * r * k, hub[2] + nose[2] * r * k) - r * (1 - Math.sqrt(1 - k * k)));
        const press = w.load / ((m * G) / 4), want = w.soft * (T.sink * Math.min(1.6, press) + T.dig * Math.min(1, Math.abs(w.slip) / 5)) * (0.75 + 0.5 * wet);
        w.sink += (want - w.sink) * (1 - Math.exp(-dt * 14));
        y -= w.sink;
        w.long = up[1] < 0.3 ? T.travel : clamp((top[1] - r - y) / up[1], 0.16, T.travel);
        const closing = clamp((before[i] - w.long) / dt, -4, 4), partner = before[i ^ 1];
        let load = w.long >= T.travel ? 0 : Math.max(0, T.spring * (T.travel - w.long) + T.damper * closing + T.antiRoll * (partner - w.long));
        if (w.long < 0.24) load += (0.24 - w.long) * 260000; // the rubber stop
        load = Math.min(load, m * G * 2.2);
        w.load = load;
        Object.assign(w, { x: hub[0], y: hub[1] - r, z: hub[2] });

        const e = 0.3, n = unit([ground(hub[0] - e, hub[2]) - ground(hub[0] + e, hub[2]), 2 * e, ground(hub[0], hub[2] - e) - ground(hub[0], hub[2] + e)]);
        const fore = unit(add(nose, n, -dot(nose, n))), side = cross(fore, n), foot = add(add(arm, up, -w.long), n, -r), v = add(car.speed, cross(car.spin, foot));
        const along = dot(v, fore), across = dot(v, side), stiff = 9000;
        // The engine lets go of a wheel that spins 5 m/s faster than the ground, and of it alone.
        const drive = (engine / 4) * r * clamp((9 - Math.abs(w.spin * r - along)) / 5, 0, 1), stop = braking ? T.brake * Math.abs(car.gas) / 4 * r : go === 0 && Math.abs(ahead) < 0.8 ? 1500 : 0;
        // The wheel and the ground pull at each other. Solved for the end of the step, or a light wheel would shake.
        const hold = (T.gripFirm + (T.gripMud - T.gripFirm) * w.soft) * (1.08 - 0.2 * wet * w.soft) * load, stiffNow = load ? stiff : 0;
        let spin = (w.spin + (dt / WHEEL_INERTIA) * (drive + stiffNow * r * along)) / (1 + (dt * stiffNow * r * r) / WHEEL_INERTIA);
        if (stop) { const most = (stop * dt) / WHEEL_INERTIA; spin -= clamp(spin, -most, most); }
        let fx = stiffNow * (spin * r - along), fz = -across * Math.min(9500, (0.55 * m) / 4 / dt) * (load ? 1 : 0);
        const wants = Math.hypot(fx, fz);
        if (wants > hold) {
          const k = (hold / wants) * (1 - 0.14 * Math.min(1, (wants - hold) / (hold * 3 + 1)));
          fx *= k; fz *= k;
          spin = w.spin + (dt / WHEEL_INERTIA) * (drive - fx * r);
          if (stop) { const most = (stop * dt) / WHEEL_INERTIA; spin -= clamp(spin, -most, most); }
        }
        w.spin = clamp(spin * (load ? 1 : 0.999), -95, 95);
        w.angle = (w.angle + w.spin * dt) % (Math.PI * 200);
        w.slip = load ? w.spin * r - along : 0; w.slide = load ? Math.hypot(w.slip, across) : 0;
        if (load) {
          const roll = -Math.tanh(along * 2) * load * (0.018 + w.soft * T.drag * (0.5 + w.sink / T.sink * 0.5));
          push(add(add([n[0] * load, n[1] * load, n[2] * load], fore, fx + roll), side, fz), foot);
        }
      });
      for (const c of CORNERS) {
        const arm = add(add([right[0] * c[0], right[1] * c[0], right[2] * c[0]], up, c[1]), back, c[2]), p = add(car.at, arm), deep = ground(p[0], p[2]) - p[1];
        if (deep <= 0) continue;
        const v = add(car.speed, cross(car.spin, arm)), f = Math.max(0, deep * 90000 - v[1] * 5000), flat = Math.hypot(v[0], v[2]) + 0.1;
        hit = Math.max(hit, -v[1]);
        push([(-v[0] / flat) * f * 0.45, f, (-v[2] / flat) * f * 0.45], arm);
      }
      push([-car.speed[0] * pace * 0.75, 0, -car.speed[2] * pace * 0.75], [0, 0, 0]);
      car.speed = add(car.speed, force, dt / m);
      const body: Vec = [dot(turn, right) / INERTIA[0], dot(turn, up) / INERTIA[1], dot(turn, back) / INERTIA[2]];
      car.spin = add(add(add(car.spin, right, body[0] * dt), up, body[1] * dt), back, body[2] * dt);
      const calm = Math.exp(-0.5 * dt);
      car.spin = [car.spin[0] * calm, car.spin[1] * calm, car.spin[2] * calm];
      car.at = add(car.at, car.speed, dt);
      const [qx, qy, qz, qw] = car.turn, [ax, ay, az] = car.spin, h = dt / 2;
      const q = [qx + h * (ax * qw + ay * qz - az * qy), qy + h * (ay * qw + az * qx - ax * qz), qz + h * (az * qw + ax * qy - ay * qx), qw - h * (ax * qx + ay * qy + az * qz)], size = Math.hypot(...q);
      car.turn = q.map((v) => v / size) as typeof car.turn;
    }
    if (hit > 1.4 || car.wheels.some((w) => w.long < 0.2 && w.load > 26000)) { if (time - this.bumped > 0.6) this.events.push('bump'); this.bumped = time; }
    this.print(time);
    const thrown = car.wheels.reduce((sum, w) => sum + w.soft * Math.min(8, w.slide + Math.abs(w.spin) * 0.06) * (w.load ? 1 : 0), 0);
    car.dirt = Math.min(1, car.dirt + thrown * T.dirtSpeed * STEP * 0.1);
  }
  /** Second of the last bump. A round that begins or is loaded must bring its own, or its first bump makes no sound. */
  private bumped!: number;

  /** A mark every 0.2 m for each wheel. A wheel in the air ends its line. */
  private print(time: number): void {
    const { car } = this.state, [, , back] = axes(car.turn), n = Math.hypot(back[0], back[2]) || 1;
    car.wheels.forEach((w, i) => {
      if (!w.load) { this.last[i] = null; return; }
      const from = this.last[i], gap = from ? Math.hypot(w.x - from[0], w.z - from[1]) : 1;
      if (gap < 0.2) return;
      this.last[i] = [w.x, w.z];
      const ahead: [number, number] = from ? [(w.x - from[0]) / gap, (w.z - from[1]) / gap] : [-back[0] / n, -back[2] / n];
      this.marks.push({ wheel: i, x: w.x, z: w.z, ahead, depth: w.sink + 0.006, slip: w.slide, soft: w.soft, rolled: w.angle * T.wheelRadius, time, joined: !!from });
    });
    if (this.marks.length > 4000) this.marks.splice(0, 2000); // nobody looks, as in the bot
  }

  save(): Saved {
    const { state, seed, last, bumped } = this;
    return structuredClone({ state, seed, last, bumped, random: this.random.state() });
  }

  load(saved: Saved): void {
    const { random, ...rest } = structuredClone(saved);
    Object.assign(this, rest, { events: [], marks: [], random: makeRng(random) });
  }

  /** Named set-ups for screenshots and tests of states that are slow to reach by playing. `at-600` puts the car 600 m along the track. */
  scenario(name: string): void {
    const s = this.state, place = /^at-(\d+)$/.exec(name);
    s.phase = 'playing';
    if (place) { this.put(clamp(+place[1], START, FINISH - 5)); s.score = Math.floor((+place[1] - START) / GATE); s.left = 99; }
    else if (name === 'nearly-won') { this.put(FINISH - 12); s.score = 9; s.left = 30; }
    else if (name === 'about-to-lose') s.left = 0.5;
    else throw new Error(`Unknown scenario: ${name}`);
    for (let i = 0; i < 60; i++) this.drive(0, 0);
    this.events = []; this.marks = [];
  }
}
