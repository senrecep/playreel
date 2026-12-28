// The rules of the example: take six lamps before the light is gone. The camera belongs to the rules, because "ahead" on the stick depends on it.
import { betweenEyes, createEye, floorAt, follow, type Eye } from './follow.ts';
import { LAMPS, PLACE, SEAT, sits } from './place.ts';
import { makeRng, type Rng } from './rng.ts';
import { TUNING as T } from './tuning.ts';
import { betweenBodies, createBody, walk, type Body } from './walk.ts';

export const STEP = 1 / 60;

/** Device-neutral input for one step. Keys, mouse, thumbs, a gamepad and bots all fill the same object. */
export interface Input {
  move: [side: number, ahead: number];
  /** The change of the camera in radians, never a mouse position. */
  turn: [yaw: number, pitch: number];
  /** Something rests on the camera: a finger, a pressed mouse button, a stick. */
  hand: boolean;
  /** The setting "Camera turns by itself". It is input, so that a saved round plays the same everywhere. */
  help: boolean;
  jump: boolean; held: boolean; start: boolean;
}
export const REST: Input = { move: [0, 0], turn: [0, 0], hand: false, help: true, jump: false, held: false, start: false };

export interface Lamp { x: number; y: number; z: number; on: boolean }
export interface State { phase: 'ready' | 'playing' | 'won' | 'lost'; time: number; score: number; player: Body; eye: Eye; lamps: Lamp[] }
export interface Saved { state: State; seed: number; random: number }
export const isSaved = (d: any): d is Saved => Number.isFinite(d?.random) && Number.isFinite(d.state?.player?.stair) && Array.isArray(d.state.eye?.at) && Array.isArray(d.state.lamps);
/** 'coin' is a lamp and 'hit' the end of the light: sound.ts of the template has a tone for each. */
export const EVENTS = ['start', 'hop', 'land', 'coin', 'hit', 'win'] as const;
export type GameEvent = (typeof EVENTS)[number];

/** The picture between two steps, see steps.ts. */
export function between(from: State, to: State, part: number): State {
  if (from.phase !== to.phase) return to;
  return { ...to, time: from.time + (to.time - from.time) * part, player: betweenBodies(from.player, to.player, part), eye: betweenEyes(from.eye, to.eye, part) };
}

export class Sim {
  state!: State;
  events: GameEvent[] = [];
  seed!: number;
  private random!: Rng;

  constructor(seed = 1) { this.reset(seed); }

  reset(seed: number): void {
    this.seed = seed;
    this.random = makeRng(seed);
    this.events = [];
    const lamps = LAMPS.map(([x, z, free]) => {
      const at = [x + (this.random() * 2 - 1) * free, z + (this.random() * 2 - 1) * free * 0.5] as const;
      return { x: at[0], y: floorAt(PLACE, ...at, 2), z: at[1], on: false };
    });
    this.state = { phase: 'ready', time: 0, score: 0, player: createBody(0, 0, 0, PLACE), lamps } as unknown as State;
    this.state.eye = createEye(this.state.player, 0, PLACE, T);
  }

  step(input: Input): void {
    const s = this.state;
    if (s.phase !== 'playing') {
      if (!input.start) return;
      if (s.phase !== 'ready') this.reset(Math.floor(this.random() * 2 ** 31));
      this.state.phase = 'playing';
      this.events.push('start');
      return;
    }
    s.time += STEP;
    const { player, eye } = s, happened = walk(player, input, eye.frame, PLACE, STEP, T);
    if (happened) this.events.push(happened);
    const stay = sits(player.x, player.y, player.z) ? SEAT : undefined;
    follow(eye, player, { ...input, moving: !!(input.move[0] || input.move[1]), stay }, PLACE, STEP, T);

    for (const lamp of s.lamps) {
      if (lamp.on || Math.hypot(lamp.x - player.x, lamp.z - player.z) > T.reach || Math.abs(lamp.y - player.y) > 1.3) continue;
      lamp.on = true;
      s.score += 1;
      this.events.push('coin');
    }
    if (s.score >= T.winScore) { s.phase = 'won'; this.events.push('win'); }
    else if (s.time >= T.seconds) { s.phase = 'lost'; this.events.push('hit'); }
  }

  save(): Saved { return structuredClone({ state: this.state, seed: this.seed, random: this.random.state() }); }
  load(saved: Saved): void {
    const { state, seed, random } = structuredClone(saved);
    Object.assign(this, { state, seed, events: [], random: makeRng(random) });
  }

  /** `at-36` puts him at 36 m along the way, looking on. Also `nearly-won` and `about-to-lose`. */
  scenario(name: string): void {
    const s = this.state, at = name.match(/^at-([\d.]+)$/);
    const put = (x: number, z: number) => {
      s.player = createBody(x, z, 0, PLACE);
      s.player.y = floorAt(PLACE, x, z, 2.5 + PLACE.ground(x, z));
      s.eye = createEye(s.player, 0, PLACE, T);
    };
    if (at) put(0, -Number(at[1]));
    else if (name === 'nearly-won') { put(0, -65); s.lamps.forEach((lamp, i) => { lamp.on = i < 5; }); s.score = T.winScore - 1; }
    else if (name === 'about-to-lose') s.time = T.seconds - 0.5;
    else throw new Error(`Unknown scenario: ${name}`);
    s.phase = 'playing';
  }
}
