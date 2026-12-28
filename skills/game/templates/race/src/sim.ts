// The rules of the race. No DOM, no engine, no clock: it runs in the browser and in plain Node. All cars obey the same rules, and a rival is a driver, not a rail.
import { makeRng, type Rng } from './rng.ts';
import { bendAt, FINISH, heading, onRoad, RAIL, spot, START, WIDE } from './track.ts';
import { TUNING as T } from './tuning.ts';

export const STEP = 1 / 60;
export const CAR = { long: 4.7, wide: 1.98, wheelbase: 2.75, radius: 0.34 };

/** Device-neutral input for one step. Keyboard, touch and bots all fill the same object. `go` from -1, brake, to 1, gas.
 *  `x` from -1 to 1: keys and thumbs, which can only say left, right or nothing. `wheel` says that it comes from a driver or a real wheel, who mean every fraction of it. */
export interface Input { x: number; go: number; start: boolean; wheel?: boolean }

export interface Car {
  x: number; z: number;
  /** Direction of the nose: 0 along -Z, more to the right. */
  turn: number;
  /** Speed along the nose, speed to the right of it, and radians per second. */
  u: number; w: number; spin: number;
  steer: number; go: number;
  /** Metres along the road and to the right of its middle. */
  s: number; d: number;
  /** Radians the wheels have rolled, how hard the tyres slide, 0 to 1, and how deep the car sits in the air of another. */
  roll: number; slide: number; draft: number;
  /** Seconds in which the engine gives nothing, after a hard hit. */
  dead: number;
  /** Seconds at the finish, 0 before it. */
  done: number;
  skill: number; side: number;
}
export interface State {
  phase: 'ready' | 'playing' | 'won' | 'lost';
  time: number;
  /** Red lamps that burn, and -1 once the race is on. */
  lamps: number;
  /** cars[0] is the player. */
  cars: Car[];
  /** 1 is first, and the score is the number of cars behind you. */
  place: number; score: number;
  /** Seconds since the lamps went out, and when the player last touched something. */
  race: number; hit: number;
}
/** Everything a round needs to go on later. Plain data. */
export interface Saved { state: State; seed: number; random: number }
export const isSaved = (d: any): d is Saved => Number.isFinite(d?.random) && Number.isFinite(d.state?.lamps) && Array.isArray(d.state?.cars) && d.state.cars.length > 1 && d.state.cars.every((c: any) => Number.isFinite(c?.s) && Number.isFinite(c.turn));
/** A list and not only a type, so that the bot can name what never happens. */
export const EVENTS = ['lamp', 'start', 'pass', 'passed', 'touch', 'rail', 'win', 'lose'] as const;
export type GameEvent = (typeof EVENTS)[number];

/** Further than this in one step is no way: the field was put somewhere else. At 300 km/h a step is 1.4 m. */
const JUMP = 3;
/** The picture between two steps, see steps.ts. Whatever moves by itself is mixed: places, turns and speeds of all cars, and the time. Lamps, places in the race and pedals come from the last step. */
export function between(from: State, to: State, part: number): State {
  const mix = (a: number, b: number) => a + (b - a) * part, [me] = to.cars, [was] = from.cars;
  if (to.time < from.time || to.cars.length !== from.cars.length || Math.hypot(me.x - was.x, me.z - was.z) > JUMP) return to;
  const cars = to.cars.map((b, i): Car => {
    const a = from.cars[i], lap = Math.PI * 2000, over = Math.round((b.roll - a.roll) / lap) * lap; // the roll begins again at 0 after a thousand turns
    const { x, z, turn, u, w, spin, steer, s, d } = b;
    return { ...b, x: mix(a.x, x), z: mix(a.z, z), turn: mix(a.turn, turn), u: mix(a.u, u), w: mix(a.w, w), spin: mix(a.spin, spin), steer: mix(a.steer, steer), s: mix(a.s, s), d: mix(a.d, d), roll: mix(a.roll + over, b.roll) };
  });
  return { ...to, time: mix(from.time, to.time), race: mix(from.race, to.race), cars };
}

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** How far to turn the wheel, -1 to 1, to come to `want` metres right of the middle a little way ahead. */
function aimAt(car: Car, ahead: number, want: number): number {
  const [x, z] = spot(car.s + ahead, want), off = Math.atan2(x - car.x, -(z - car.z)) - car.turn, aim = Math.atan2(Math.sin(off), Math.cos(off));
  return (aim * 2 * car.u * car.u) / (ahead * (T.grip + T.wings * car.u * car.u) * T.bite) - car.spin * 0.1 + (car.u < 8 ? aim * 2 : 0);
}
/** A key is all or nothing, and at 200 km/h that throws the car into the rail. So the wheel follows most of the bend by itself, and a key says how far to leave that line.
 *  Gas and brake take only the grip that steering leaves over. The driver still picks the line, the moment to pull out and the point to brake. */
export function hands(car: Car, { x, go }: Input): { x: number; go: number } {
  const turn = clamp(aimAt(car, 6 + car.u * 0.42, clamp(car.d, 1.3 - WIDE, WIDE - 1.3)) * T.help + x * T.key, -T.most, T.most), left = Math.sqrt(1 - Math.min(1, Math.abs(turn) * T.bite) ** 2);
  return { x: turn, go: go * Math.min(1, 0.15 + (left * (T.grip + T.wings * car.u * car.u)) / (go > 0 ? Math.min(T.pull, T.power / Math.max(1, car.u)) : T.brake)) };
}

/** What a driver with this much nerve does: looks ahead, picks a side of the road, and brakes for the bend. Rivals use it, and so do the film mode and the bot. */
export function drive(car: Car, cars: Car[], skill: number): { x: number; go: number } {
  const ahead = 6 + car.u * 0.42;
  // Inside of the bend that comes, and past a slower car on the side with more room.
  let want = clamp(bendAt(car.s + ahead * 1.3) * 420, -1, 1) * (WIDE - 1.7) + car.side * 0.7;
  for (const o of cars) {
    const gap = o.s - car.s;
    if (o === car || gap < 1 || gap > 26 || Math.abs(o.d - car.d) > 2.6) continue;
    if (car.u > o.u - 0.5 && gap < 9 + (car.u - o.u) * 2.2) want = o.d + (o.d > 0 ? -2.7 : 2.7);
    else want = o.d; // stay in its air until it is close enough to go past
    break;
  }
  want = clamp(want, -WIDE + 1.1, WIDE - 1.1);
  let fast = 99;
  for (let far = 0; far < 130; far += 6) {
    const bend = Math.abs(bendAt(car.s + far)) + 1e-5, hold = (T.grip * skill) / Math.max(1e-5, bend - T.wings * skill), v2 = bend * 1 > T.wings * skill ? hold : 1e4;
    fast = Math.min(fast, Math.sqrt(v2 + 2 * T.brake * 0.9 * skill * Math.max(0, far - 3)));
  }
  return { x: clamp(aimAt(car, ahead, want), -0.9, 0.9), go: clamp((fast - car.u) * 0.6, -1, 1) };
}

export class Sim {
  state!: State;
  /** Events since the last render. The view reads them for sound and effects, then empties the list. */
  events: GameEvent[] = [];
  seed!: number;
  private random!: Rng;

  constructor(seed = 1) { this.reset(seed); }

  reset(seed: number): void {
    this.seed = seed;
    this.random = makeRng(seed);
    this.events = [];
    const count = T.rivals + 1, order = Array.from({ length: T.rivals }, (_, i) => i / Math.max(1, T.rivals - 1));
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const cars = Array.from({ length: count }, (_, i): Car => {
      // Two by two, and the player at the back.
      const row = i ? i - 1 : count - 1, s = START - 4 - row * 7, d = row % 2 ? 2.1 : -2.1, [x, z] = spot(s, d);
      return { x, z, turn: heading(s), u: 0, w: 0, spin: 0, steer: 0, go: 0, s, d, roll: this.random() * 6, slide: 0, draft: 0, dead: 0, done: 0, skill: i ? T.skillLow + (T.skillHigh - T.skillLow) * order[i - 1] : 0.9, side: this.random() * 2 - 1 };
    });
    this.state = { phase: 'ready', time: 0, lamps: 0, cars, place: count, score: 0, race: 0, hit: -9 };
  }

  step(input: Input): void {
    const s = this.state;
    if (s.phase === 'ready' || (input.start && s.phase !== 'playing')) {
      if (!input.start) return;
      if (s.phase !== 'ready') this.reset(Math.floor(this.random() * 2 ** 31));
      this.state.phase = 'playing';
      return;
    }
    s.time += STEP;
    if (s.lamps >= 0) {
      const now = Math.floor(s.time / T.lightEvery);
      if (now > T.lights) { s.lamps = -1; this.events.push('start'); } else if (now > s.lamps) { s.lamps = now; this.events.push('lamp'); }
    } else s.race += STEP;
    const player = s.cars[0];
    for (const car of s.cars) {
      const mine = car === player && s.phase === 'playing';
      // A rival who is far ahead of you takes it easier, so the race stays within sight.
      let { x, go } = mine ? input : drive(car, s.cars, car.skill * (1 - T.ease * clamp((car.s - player.s - 40) / 120, 0, 1)));
      if (mine && !input.wheel) ({ x, go } = hands(car, input));
      if (car.done) go = car.s > FINISH + 60 ? -1 : 0; // everybody rolls out behind the finish
      if (s.lamps >= 0) go = 0;
      this.move(car, x, go, s.cars);
    }
    this.bump(s.cars);
    const before = s.place;
    s.place = 1 + s.cars.filter((c) => c !== player && (c.done ? !player.done || c.done < player.done : !player.done && c.s > player.s)).length;
    s.score = s.cars.length - s.place;
    if (s.race > 1 && s.phase === 'playing' && s.place !== before) this.events.push(s.place < before ? 'pass' : 'passed');
    for (const car of s.cars) if (!car.done && car.s >= FINISH) car.done = s.race;
    if (s.phase !== 'playing') return;
    if (player.done || s.cars.every((c) => c === player || c.done)) {
      s.phase = player.done && s.place === 1 ? 'won' : 'lost';
      this.events.push(s.phase === 'won' ? 'win' : 'lose');
    }
  }

  private move(car: Car, x: number, go: number, cars: Car[]): void {
    // The hole in the air behind another car: deepest right behind it.
    car.draft = 0;
    for (const o of cars) {
      const gap = o.s - car.s - CAR.long, beside = Math.abs(o.d - car.d);
      if (o !== car && gap > -1 && gap < T.draftLong && beside < 2.2) car.draft = Math.max(car.draft, (1 - Math.max(0, gap) / T.draftLong) * (1 - beside / 2.2) * Math.min(1, o.u / 25));
    }
    const firm = Math.abs(car.d) < WIDE + 0.4 ? 1 : T.gravel, grip = (T.grip + T.wings * car.u * car.u) * firm;
    car.dead = Math.max(0, car.dead - STEP);
    if (car.dead && go > 0) go = 0;
    car.go = go;
    // Full lock asks for a little more than the tyres can give at this speed, or a key that is held down would only slide.
    const lock = Math.min(T.steer, Math.atan((T.bite * grip * CAR.wheelbase) / Math.max(1, car.u * car.u)));
    car.steer += clamp(x * lock - car.steer, -T.steerSpeed * lock * STEP, T.steerSpeed * lock * STEP);
    const push = go > 0 ? go * Math.min(T.pull, T.power / Math.max(1, car.u)) * (firm < 1 ? 0.6 : 1) : go * Math.min(T.brake, grip);
    const long = push - T.drag * car.u * car.u * (1 - T.draft * car.draft) - (car.u > 0.1 ? 0.12 + (1 - firm) * 5 : 0);
    // What the tyres still have for the side after braking and pulling.
    const side = Math.sqrt(Math.max(grip * grip * 0.12, grip * grip - push * push));
    const ask = (car.u * Math.tan(car.steer)) / CAR.wheelbase, limit = (side * 1.12) / Math.max(3, car.u);
    // Asked for too much, they slide, and a sliding tyre holds less: the car runs wide.
    const over = clamp(Math.abs(ask) / limit - 1, 0, 1), most = limit * (1 - T.slip * over);
    car.spin += (clamp(ask, -most, most) - car.spin) * (1 - Math.exp(-9 * STEP));
    // The way it goes lags behind the way it points, and the tyres pull it round.
    const turn = car.spin * STEP, u = car.u * Math.cos(turn) - car.w * Math.sin(turn), w = -car.u * Math.sin(turn) + car.w * Math.cos(turn);
    const pull = clamp(-w / STEP, -side, side);
    car.slide += (Math.min(1, Math.abs(w + pull * STEP) / 2.5 + (go < -0.6 && car.u > 5 ? 0.35 : 0) + over * 0.5) - car.slide) * 0.2;
    // Tyres that are asked for more than they have scrub speed away.
    const scrub = Math.abs(pull) * 0.05 + over * T.scrub;
    car.u = Math.max(0, u + (long - scrub) * STEP);
    car.w = w + pull * STEP;
    car.turn += turn;
    const sin = Math.sin(car.turn), cos = Math.cos(car.turn);
    car.x += (sin * car.u + cos * car.w) * STEP;
    car.z += (-cos * car.u + sin * car.w) * STEP;
    car.roll = (car.roll + (car.u / CAR.radius) * STEP) % (Math.PI * 2000);
    [car.s, car.d] = onRoad(car.x, car.z);
    const room = RAIL - CAR.wide / 2;
    if (Math.abs(car.d) > room) {
      // The rail turns the car along the road and takes speed, the more the steeper it was hit.
      const out = Math.sign(car.d), along = heading(car.s), hit = Math.max(0, out * (car.u * Math.sin(car.turn - along) + car.w));
      [car.x, car.z] = spot(car.s, out * room); car.d = out * room;
      car.turn += (along - out * 0.03 - car.turn) * 0.35; car.w = -out * Math.min(2.5, hit * 0.4); car.spin = 0;
      car.u *= 1 - Math.min(0.9, 0.012 + hit * T.rail);
      if (hit > 2.5) car.dead = T.dead;
      if (car === this.state.cars[0] && hit > 1.2) this.tell('rail');
    }
  }

  private bump(cars: Car[]): void {
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j], ds = b.s - a.s, dd = b.d - a.d, long = CAR.long - Math.abs(ds), wide = CAR.wide - Math.abs(dd);
      if (long <= 0 || wide <= 0) continue;
      const before = Math.abs(a.u - b.u);
      if (long < wide * 1.6) { // nose to tail
        const [front, back] = ds > 0 ? [b, a] : [a, b], v = (front.u + back.u) / 2;
        if (back.u > front.u) { front.u = v + 0.3; back.u = v - 0.6; }
        this.shift(front, long / 2, 0); this.shift(back, -long / 2, 0);
      } else { // door to door
        const out = Math.sign(dd) || 1;
        this.shift(a, 0, (-out * wide) / 2); this.shift(b, 0, (out * wide) / 2);
        a.w = Math.min(Math.max(a.w - out * 0.35, -2), 2); b.w = Math.min(Math.max(b.w + out * 0.35, -2), 2);
      }
      if (i === 0 && (before > 1 || wide > 0.05)) this.tell('touch');
    }
  }
  /** Once for a contact, and not again in every step of it. */
  private tell(event: 'rail' | 'touch'): void {
    if (this.state.time - this.state.hit > 0.4) this.events.push(event);
    this.state.hit = this.state.time;
  }
  private shift(car: Car, ds: number, dd: number): void {
    const room = RAIL - CAR.wide / 2;
    car.s += ds; car.d = clamp(car.d + dd, -room, room);
    [car.x, car.z] = spot(car.s, car.d);
  }

  save(): Saved { return structuredClone({ state: this.state, seed: this.seed, random: this.random.state() }); }

  load(saved: Saved): void {
    const { random, ...rest } = structuredClone(saved);
    Object.assign(this, rest, { events: [], random: makeRng(random) });
  }

  /** Named set-ups for screenshots and tests of states that are slow to reach by playing. `at-900` puts the field around 900 m, at speed. */
  scenario(name: string): void {
    const s = this.state, at = /^at-(\d+)$/.exec(name)?.[1] ?? { 'nearly-won': FINISH - 50, 'about-to-lose': FINISH - 60 }[name];
    if (at === undefined) throw new Error(`Unknown scenario: ${name}`);
    s.phase = 'playing'; s.lamps = -1; s.time = 4; s.race = 1.5; s.hit = -9;
    const field = name === 'nearly-won' ? [0, -16, -24, -36, -45, -56] : name === 'about-to-lose' ? [-60, 5, -9, -20, -35, -46] : [0, 11, 19, 31, -13, 46];
    s.cars.forEach((car, i) => {
      car.s = +at + field[i % 6]; car.d = i ? [-1.6, 1.7, -1.9, 1.4, 0.4][(i - 1) % 5] : 0.7;
      [car.x, car.z] = spot(car.s, car.d);
      car.turn = heading(car.s); car.u = 30; car.w = car.spin = car.steer = car.dead = 0; car.done = 0;
    });
    s.place = 1 + s.cars.filter((c) => c.s > s.cars[0].s).length; s.score = s.cars.length - s.place;
  }
}
