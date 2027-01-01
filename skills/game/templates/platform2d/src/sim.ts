// A platform game: run, jump, collect, arrive. The body moves with move() of levels.ts, the same one that proves the level. No DOM, no engine, no clock.
import { createGlide, glide, type Glide } from './glide.ts';
import { LEVEL, TILE } from './level.ts';
import { move, type Mover } from './levels.ts';
import { TUNING as T } from './tuning.ts';

export const STEP = 1 / 60;
export interface Input { x: number; jump: boolean; start: boolean }
interface Spot { x: number; y: number }
/** `x` is the middle of the feet, `y` their sole. `late` and `early` count down: see tuning.ts. */
export interface Player extends Mover { ground: boolean; late: number; early: number; held: boolean }
export interface State {
  phase: 'ready' | 'playing' | 'won' | 'lost'; time: number; score: number; lives: number; coins: Spot[]; home: Spot; player: Player; eye: Glide;
  cuts: number; // Grows when he is put somewhere else: the picture does not glide there.
}
export interface Saved { state: State; seed: number }
export const isSaved = (d: any): d is Saved => [d?.seed, d?.state?.player?.vy, d?.state?.eye?.at?.[0], d?.state?.home?.x].every(Number.isFinite) && Array.isArray(d.state.coins);
export const EVENTS = ['start', 'jump', 'land', 'coin', 'flag', 'hit', 'win', 'lost'] as const;
export type GameEvent = (typeof EVENTS)[number];

export const WORLD = { width: LEVEL[0].length * TILE, height: LEVEL.length * TILE };
export const letter = (x: number, y: number) => LEVEL[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? ' ';
/** Every place of a letter: the middle of the foot of its cell. */
export const all = (c: string): Spot[] => LEVEL.flatMap((row, y) => [...row].flatMap((l, x) => (l === c ? [{ x: (x + 0.5) * TILE, y: (y + 1) * TILE }] : [])));
const EXIT = all('E')[0];
/** Ground in the box of a body. The sides of the world are walls too. */
const solid = (x: number, y: number) => x < T.half || x > WORLD.width - T.half || [-T.half, T.half - 0.01].some((dx) => [0.01, T.tall / 2, T.tall].some((up) => letter(x + dx, y - up) === '#'));

export function between(from: State, to: State, part: number): State {
  if (from.phase !== to.phase || from.cuts !== to.cuts) return to;
  const mix = (a: number, b: number) => a + (b - a) * part, { player: p, eye } = from;
  return { ...to, player: { ...to.player, x: mix(p.x, to.player.x), y: mix(p.y, to.player.y) }, eye: { ...to.eye, at: [mix(eye.at[0], to.eye.at[0]), mix(eye.at[1], to.eye.at[1])] } };
}

export class Sim {
  state!: State;
  events: GameEvent[] = [];
  seed!: number;
  constructor(seed = 1) { this.reset(seed); }

  reset(seed: number): void {
    this.seed = seed; // Nothing here is random yet. What you add takes makeRng(seed) from rng.ts.
    this.events = [];
    this.put(all('@')[0], { phase: 'ready', time: 0, score: 0, lives: T.lives, coins: all('o'), home: all('@')[0], cuts: 0 });
  }
  private put({ x, y }: Spot, rest: Omit<State, 'player' | 'eye'> = this.state): void {
    this.state = { ...rest, player: { x, y, vx: 0, vy: 0, ground: true, late: 0, early: 0, held: true }, eye: createGlide(x, y), cuts: rest.cuts + 1 }; // `held`: the press that starts is no jump.
  }

  step(input: Input): void {
    if (this.state.phase !== 'playing') {
      if (!input.start) return;
      if (this.state.phase !== 'ready') this.reset(this.seed + 1);
      this.state.phase = 'playing';
      this.events.push('start');
      return;
    }
    const s = this.state, p = s.player, was = { ...p };
    s.time += STEP;
    p.early = input.jump && !p.held ? T.early : p.early - STEP;
    p.late = p.ground ? T.late : p.late - STEP;
    p.held = input.jump;
    const jumps = p.early > 0 && p.late > 0;
    const short = !input.jump && (jumps || (was.held && p.vy < 0)); // Also a press before the ground that is over when he lands.
    if (jumps) { p.early = p.late = p.vy = 0; this.events.push('jump'); }
    move(p, Math.max(-1, Math.min(1, input.x)), jumps);
    if (short) p.vy *= T.cut;

    // First across, then up and down: who does both at once sticks to every wall he falls along.
    if (solid(p.x, was.y)) { p.x = was.x; p.vx = 0; }
    p.ground = p.vy > 0 && solid(p.x, p.y);
    if (solid(p.x, p.y)) { p.y = p.ground ? Math.floor(p.y / TILE) * TILE : was.y; p.vy = 0; }
    if (p.ground && !was.ground) this.events.push('land');

    s.coins = s.coins.filter((c) => {
      if (Math.abs(c.x - p.x) > T.half + 12 || Math.abs(c.y - TILE / 2 - p.y + T.tall / 2) > T.tall / 2 + 12) return true;
      s.score++;
      this.events.push('coin');
      return false;
    });
    for (const flag of all('F')) if (Math.abs(flag.x - p.x) < TILE / 2 && s.home.x < flag.x) { s.home = flag; this.events.push('flag'); } // Also high above it.
    if (p.y > WORLD.height + 2 * TILE || letter(p.x, p.y - TILE + T.spikes) === '^') {
      this.events.push('hit');
      if (--s.lives > 0) this.put(s.home); else { s.phase = 'lost'; this.events.push('lost'); }
    } else if (Math.hypot(EXIT.x - p.x, EXIT.y - p.y) < TILE / 2) { s.phase = 'won'; this.events.push('win'); }
    glide(this.state.eye, this.state.player.x, this.state.player.y, STEP);
  }

  save(): Saved { return structuredClone({ state: this.state, seed: this.seed }); }
  load(saved: Saved): void { Object.assign(this, structuredClone(saved), { events: [] }); }
  scenario(name: string): void {
    const spike = all('^').at(-1)!, to: Record<string, Spot> = { 'nearly-won': { x: EXIT.x - TILE, y: EXIT.y }, 'about-to-lose': { x: spike.x, y: spike.y - 2 * TILE } };
    if (!to[name]) throw new Error(`Unknown scenario: ${name}`);
    this.put(to[name], { ...this.state, phase: 'playing', lives: name === 'about-to-lose' ? 1 : T.lives });
  }
}
