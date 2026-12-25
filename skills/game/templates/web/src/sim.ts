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
