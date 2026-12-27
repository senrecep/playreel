// The muddy track: the same land as the mountain lake, with more bends, a climb, ruts of the cars before you, soft places and pools.
// No browser and no three.js, so the rules, the bot and the view all stand on the same ground.
import { groundY, HALF, noise, roadX, roadY, ROUTE } from './road.ts';

const ease = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const bell = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));

/** Where the stage begins and ends, metres between two gates, and half the distance between left and right wheels. */
export const START = 24, FINISH = 1424, GATE = 140, WHEEL = 0.8;

const climb = (s: number) => 17 * ease(120, 330, s) - 9 * ease(400, 540, s) + 22 * ease(580, 800, s) - 26 * ease(900, 1200, s);
ROUTE.bend = (s) => (7 * Math.sin(s * 0.041) + 3 * Math.sin(s * 0.083 + 1)) * ease(60, 200, s);
ROUTE.rise = climb;
ROUTE.bank = (s) => climb(s) * 2.3;

/** 0 is firm gravel, 1 is deep mud. */
export const softAt = (s: number) => Math.min(1, Math.max(0, 0.42 + 0.95 * noise(s / 41, 7.3) + 0.45 * noise(s / 13, 2.1)));

export interface Pool { s: number; long: number; deep: number; side: number; wide: number; level: number }
/** Water lies level, so a pool needs a flat piece of track. `level` is its height in the world. */
export const POOLS: Pool[] = [];
for (let s = START + 14; s < FINISH + 30; s += 3) {
  const slope = Math.abs(roadY(s + 4) - roadY(s - 4)) / 8, dice = noise(s * 0.713, 31) + 0.7;
  if (slope > 0.013 || s - (POOLS.at(-1)?.s ?? 0) < 15 + 18 * dice) continue;
  const long = 2.6 + 4 * dice, low = Math.min(roadY(s - long * 1.4), roadY(s), roadY(s + long * 1.4));
  POOLS.push({ s, long, deep: 0.12 + 0.11 * dice, side: 1.5 * noise(s * 0.37, 77), wide: 0.8 + 0.9 * dice, level: low - 0.05 - 0.055 });
}
/** The pool at this place, or the next one ahead. */
export const poolNear = (s: number): Pool => POOLS.find((p) => p.s + p.long * 2 > s) ?? POOLS[POOLS.length - 1];
/** Height of the water, far below where there is none. `d`: metres from the middle. Beside the track the bank falls below the level of a pool, and it is dry. */
export const waterAt = (s: number, d = 0): number => { if (Math.abs(d) > HALF + 0.75) return -1e3; const p = poolNear(s); const far = Math.abs(s - p.s) / p.long; return far < 1.9 ? p.level - 0.3 * ease(1.55, 1.9, far) : -1e3; };

/** Metres on top of the smooth road: ruts, their rims, lumps, bumps and hollows. It ends at the edge of the track. */
ROUTE.relief = (s, d) => {
  const inside = ease(HALF + 0.75, HALF - 0.2, Math.abs(d));
  if (!inside) return 0;
  const soft = softAt(s), p = poolNear(s), hollow = bell(s - p.s, p.long), bowl = hollow * bell(d - p.side, p.wide);
  const from = Math.abs(d - 0.35 * noise(s / 11, 50)) - WHEEL, deep = (0.035 + 0.075 * soft) * (0.75 + 0.7 * noise(s / 3.1, d > 0 ? 3 : 8)) + 0.09 * hollow, dam = bell(Math.abs(s - p.s) / p.long - 1.55, 0.28); // the ruts end before the water does, or it would stop at a straight line
  const ruts = -(1 - dam) * deep * bell(from, 0.2) + deep * 0.42 * (bell(from - 0.36, 0.15) + bell(from + 0.36, 0.15)) * (1 + 1.1 * noise(s / 0.9, d * 1.3));
  const lumps = (1 - 0.8 * bowl) * (0.085 * noise(s / 1.25, d / 0.9) * (0.4 + soft * 0.6) + 0.1 * noise(s / 5.3, d / 2.6)); // the bottom of a pool is smooth silt
  return inside * (ruts + lumps - p.deep * bowl + 0.03 * dam + 0.05 * Math.sin(s * 1.9) * ease(0.1, 0.5, noise(s / 60, 12)));
};
ROUTE.bare = (s, d) => Math.abs(d) < HALF - 0.1 && (softAt(s) > 0.45 || Math.abs(d) > 0.3 || waterAt(s) > 0);

/** Height of the ground at a place of the world. */
export const ground = (x: number, z: number): number => groundY(-z, x - roadX(-z));
/** How soft it is there. Beside the track the turf holds. */
export const softness = (x: number, z: number): number => { const s = -z; return 0.2 + (softAt(s) - 0.2) * ease(HALF + 0.5, HALF - 0.3, Math.abs(x - roadX(s))); };
