// Rounds, points, goal and table for any game of games.ts. The room says the time and wakes up at `dueAt`: nothing ticks.
import { GAMES, type GameId } from './games.ts';
import type { Point } from './rules.ts';

export interface Game<S = any> {
  least: number;   // fewer players end the round, fewer people the match
  rounds: number; seconds: number;
  goal: number;    // ends the match early
  /** For friends: no check of the speed, because each browser has rules the room does not know. Who comes late plays at once. */
  trusts?: true;
  start(seats: number[], random: () => number): S;
  /** True: it changed. */
  moved?(s: S, who: number, at: Point): boolean;
  /** `what` comes from outside and can be anything. */
  act?(s: S, who: number, what: any, at: Point): void;
  over(s: S, here: number[]): boolean;
  /** Asked after the round: points that move during it can tell a secret. */
  points(s: S, here: number[]): Record<number, number>;
  /** What this one may know. Nothing else of the state is sent. */
  see(s: S, who: number, over: boolean): unknown;
}

export interface Match {
  game: GameId; phase: 'round' | 'break' | 'result'; round: number;
  /** The end of this phase, and what was left of it when the last player went. */
  until: number; left?: number;
  /** Who plays this round. A rival who came later looks on. */
  seats: number[]; points: Record<number, number>; state: any;
}
const BREAK_MS = 5000;

/** Not a seed: from the coins all see, a computer would find it, and then every wish. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
export const begin = (game: GameId, here: number[], now: number, random = chance) => next({ game, round: 0, points: {} } as Match, here, now, random);
function next(m: Match, here: number[], now: number, random = chance): Match {
  const game = GAMES[m.game];
  for (const seat of here) m.points[seat] ??= 0;
  return Object.assign(m, { phase: 'round', round: ++m.round, seats: here, until: now + game.seconds * 1000, state: game.start(here, random) });
}

export function step(m: Match, here: number[], now: number): void {
  const game: Game = GAMES[m.game], alone = here.length < game.least;
  if (m.phase === 'round') {
    if (game.trusts) for (const seat of here) if (!m.seats.includes(seat)) { m.seats.push(seat); m.points[seat] ??= 0; }
    const playing = m.seats.filter((seat) => here.includes(seat));
    if (now < m.until && playing.length >= game.least && !game.over(m.state, playing)) return;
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
