// The small games a room can play. **Change this first.** A new one is a new row, and no other file has to know it.
import type { Game } from './match.ts';
import { RULES, type Point } from './rules.ts';

const near = (a: Point, b: Point, reach: number) => Math.hypot(a.x - b.x, a.y - b.y) <= reach;

/** All against all: a coin gives 1, or 3 if you wish for its kind. Nobody is told what the others wish for. */
const coins: Game<{ coins: (Point & { kind: number; by: number })[]; wish: Record<number, number> }> = {
  least: 2, rounds: 3, seconds: 60, goal: 20,
  start: (seats, random) => ({
    coins: Array.from({ length: 9 }, (_, i) => ({ x: RULES.start.x + random() * 20 - 10, y: RULES.start.y + random() * 20 - 10, kind: i % 3, by: 0 })),
    wish: Object.fromEntries(seats.map((seat) => [seat, Math.floor(random() * 3)])),
  }),
  moved(s, who, at) {
    const found = s.coins.filter((c) => !c.by && near(c, at, 1));
    for (const c of found) c.by = who;
    return found.length > 0;
  },
  over: (s) => s.coins.every((c) => c.by),
  points: (s, here) => Object.fromEntries(here.map((seat) => [seat, s.coins.reduce((sum, c) => sum + (c.by !== seat ? 0 : c.kind === s.wish[seat] ? 3 : 1), 0)])),
  see: (s, who, over) => ({ coins: s.coins, wish: over ? s.wish : { [who]: s.wish[who] } }),
};

/** Friends in one world. The state is the shared part of it, by name: see `client/coop.ts`. */
export const LAMPS: Record<string, Point> = { lamp0: { x: 45, y: 45 }, lamp1: { x: 55, y: 45 }, lamp2: { x: 50, y: 56 } };
const lamps: Game<Record<string, boolean>> = {
  least: 1, rounds: 1, seconds: 600, goal: 1, trusts: true,
  start: () => ({ lamp0: false, lamp1: false, lamp2: false, door: false }),
  act(s, _, what, at) {   // it can only be lit, and only by who stands there
    if (what?.value !== true || typeof what.key !== 'string' || !Object.hasOwn(LAMPS, what.key) || !near(at, LAMPS[what.key], 2)) return;
    s[what.key] = true;
    s.door = Object.keys(LAMPS).every((key) => s[key]);
  },
  over: (s) => s.door,
  points: (s, here) => Object.fromEntries(here.map((seat) => [seat, s.door ? 1 : 0])),
  see: (s) => s,
};

export const GAMES = { coins, lamps };
export type GameId = keyof typeof GAMES;
