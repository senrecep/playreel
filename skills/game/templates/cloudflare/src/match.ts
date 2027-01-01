// Rounds, points, goal and table for any game of games.ts. The room says the time and who is there, and wakes up at `dueAt`: nothing ticks.
import { GAMES, type GameId } from './games.ts';
import { makeRng } from './rng.ts';
import type { Point } from './rules.ts';

export interface Game<S = any> {
  least: number;   // with fewer players the match ends
  rounds: number; seconds: number;
  goal: number;    // so many points end the match early
  /** For friends: the speed is not checked, because each browser has rules the room does not know. */
  trusts?: true;
  start(seats: number[], random: () => number): S;
  /** True: something changed. */
  moved?(s: S, who: number, at: Point): boolean;
  /** A wish from outside: `what` can be anything. */
  act?(s: S, who: number, what: any, at: Point): void;
  over(s: S, here: number[]): boolean;
  /** After the round: points that move during it can tell a secret. */
  points(s: S, here: number[]): Record<number, number>;
  /** What this one may know. Nothing else of the state is sent. */
  see(s: S, who: number, over: boolean): unknown;
}

export interface Match {
  game: GameId; seed: number; phase: 'round' | 'break' | 'result'; round: number;
  /** The end of this phase, and what was left of it when the last player went. */
  until: number; left?: number;
  /** Who plays this round. Who came later looks on. */
  seats: number[]; points: Record<number, number>; state: any;
}
const BREAK_MS = 5000;

export const begin = (game: GameId, here: number[], now: number, seed: number) => next({ game, seed, round: 0, points: {} } as Match, here, now);
function next(m: Match, here: number[], now: number): Match {
  const game = GAMES[m.game];
  for (const seat of here) m.points[seat] ??= 0;
  return Object.assign(m, { phase: 'round', round: ++m.round, seats: here, until: now + game.seconds * 1000, state: game.start(here, makeRng(m.seed + m.round)) });
}

export function step(m: Match, here: number[], now: number): void {
  const game: Game = GAMES[m.game], alone = here.length < game.least;
  if (m.phase === 'round') {
    const playing = m.seats.filter((seat) => here.includes(seat));
    if (now < m.until && !alone && !game.over(m.state, playing)) return;
    for (const [seat, points] of Object.entries(game.points(m.state, playing))) m.points[+seat] += points;
    m.phase = alone || m.round >= game.rounds || Object.values(m.points).some((p) => p >= game.goal) ? 'result' : 'break';
    m.until = now + BREAK_MS;
  } else if (m.phase === 'break') {
    if (alone) m.phase = 'result';
    else if (now >= m.until) next(m, here, now);
  }
}
export const runs = (m: Match | null): m is Match => !!m && m.phase !== 'result';
export const dueAt = (m: Match | null) => runs(m) && m.left === undefined ? m.until : Infinity;

/** Nobody is there: the clock stands. */
export function pause(m: Match, at: number) { if (runs(m)) m.left ??= Math.max(0, m.until - at); }
export function resume(m: Match, now: number) { if (m.left !== undefined) { m.until = now + m.left; delete m.left; } }

export function seenBy({ game, phase, round, until, seats, points, state }: Match, who: number) {
  const { rounds, goal, see } = GAMES[game] as Game, table = Object.entries(points).map(([seat, p]) => [+seat, p]).sort((a, b) => b[1] - a[1]);
  return { game, phase, round, rounds, goal, until, seats, table, you: see(state, who, phase !== 'round') };
}
