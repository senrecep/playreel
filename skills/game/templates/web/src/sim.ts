// The rules of the game. No DOM, no engine, no clock: it runs in the browser and in plain Node.
import { makeRng, type Rng } from './rng.ts';
import { TUNING as T } from './tuning.ts';

export const STEP = 1 / 60;

/** Device-neutral input for one step. Keyboard, touch and bots all fill the same object. */
export interface Input { x: number; start: boolean }

export interface Body { id: number; x: number; y: number }
export interface State {
  phase: 'ready' | 'playing' | 'won' | 'lost';
  time: number;
  score: number;
  player: { x: number; y: number };
  rocks: Body[];
  coins: Body[];
}
/** Everything a round needs to go on later. Plain data. */
export interface Saved { state: State; seed: number; random: number; nextRock: number; nextCoin: number; nextId: number }
export const isSaved = (d: any): d is Saved => Number.isFinite(d?.random) && Number.isFinite(d.nextId) && Number.isFinite(d.state?.player?.x) && Array.isArray(d.state.rocks) && Array.isArray(d.state.coins);
/** A list and not only a type, so that the bot can name what never happens. */
export const EVENTS = ['start', 'coin', 'hit', 'win'] as const;
export type GameEvent = (typeof EVENTS)[number];

/** Further than this in one step is a jump to another place and no way. A shorter jump needs a sign in the state, or the picture glides over it. */
const JUMP = 60;
/**
 * The picture between two steps, see steps.ts. Only what moves by itself is mixed: a place, a time, a turn (the short way round). A pose, a word or a count comes from
 * the last step. What was just born, what jumped and another phase stand at once where the rules have them.
 */
export function between(from: State, to: State, part: number): State {
  if (from.phase !== to.phase) return to;
  const mix = (a: number, b: number) => a + (b - a) * part;
  const way = <P extends { x: number; y: number }>(a: P | undefined, b: P): P =>
    (!a || Math.hypot(b.x - a.x, b.y - a.y) > JUMP ? b : { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y) });
  const all = (a: Body[], b: Body[]) => { const was = new Map(a.map((body) => [body.id, body])); return b.map((body) => way(was.get(body.id), body)); };
  return { ...to, time: mix(from.time, to.time), player: way(from.player, to.player), rocks: all(from.rocks, to.rocks), coins: all(from.coins, to.coins) };
}

export class Sim {
  state!: State;
  /** Events since the last render. The view reads them for sound and effects, then empties the list. */
  events: GameEvent[] = [];
  seed!: number;
  private random!: Rng;
  private nextRock = 0;
  private nextCoin = 0;
  private nextId = 1;

  constructor(seed = 1) { this.reset(seed); }

  reset(seed: number): void {
    this.seed = seed;
    this.random = makeRng(seed);
    this.nextRock = 0.5;
    this.nextCoin = 1;
    this.nextId = 1;
    this.events = [];
    this.state = {
      phase: 'ready', time: 0, score: 0,
      player: { x: T.width / 2, y: T.height - 48 }, rocks: [], coins: [],
    };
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
    const half = T.playerRadius;
    s.player.x = Math.min(T.width - half, Math.max(half, s.player.x + input.x * T.playerSpeed * STEP));

    if ((this.nextRock -= STEP) <= 0) {
      s.rocks.push(this.spawn(T.rockRadius));
      this.nextRock = Math.max(T.spawnEveryMin, T.spawnEvery - s.time * 0.01);
    }
    if ((this.nextCoin -= STEP) <= 0) {
      s.coins.push(this.spawn(T.coinRadius));
      this.nextCoin = T.coinEvery;
    }
    const fall = (T.rockSpeed + s.time * T.rockSpeedPerSecond) * STEP;
    for (const b of s.rocks) b.y += fall;
    for (const b of s.coins) b.y += fall * 0.8;

    const touches = (b: Body, r: number) =>
      Math.hypot(b.x - s.player.x, b.y - s.player.y) < r + T.playerRadius;
    s.coins = s.coins.filter((c) => {
      if (!touches(c, T.coinRadius)) return c.y < T.height + 40;
      s.score += 1;
      this.events.push('coin');
      return false;
    });
    s.rocks = s.rocks.filter((r) => r.y < T.height + 40);
    if (s.rocks.some((r) => touches(r, T.rockRadius))) {
      s.phase = 'lost';
      this.events.push('hit');
    } else if (s.score >= T.winScore) {
      s.phase = 'won';
      this.events.push('win');
    }
  }

  save(): Saved {
    const { state, seed, nextRock, nextCoin, nextId } = this;
    return structuredClone({ state, seed, nextRock, nextCoin, nextId, random: this.random.state() });
  }

  load(saved: Saved): void {
    const { random, ...rest } = structuredClone(saved);
    Object.assign(this, rest, { events: [], random: makeRng(random) });
  }

  /** Named set-ups for screenshots and tests of states that are slow to reach by playing. */
  scenario(name: string): void {
    const s = this.state;
    if (name === 'nearly-won') { s.phase = 'playing'; s.score = T.winScore - 1; }
    else if (name === 'about-to-lose') {
      s.phase = 'playing';
      s.rocks.push({ id: this.nextId++, x: s.player.x, y: s.player.y - 80 });
    } else throw new Error(`Unknown scenario: ${name}`);
  }

  private spawn(radius: number): Body {
    return { id: this.nextId++, x: radius + this.random() * (T.width - radius * 2), y: -radius };
  }
}
