// The stage: the mountain land of road.ts with a wider and longer road that bends more. No browser and no three.js, so rules, bot and view share it.
import { groundY, HALF, lay, LENGTH, roadX, roadY, ROUTE } from './road.ts';

const ease = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Half the asphalt, and metres from the middle to the rails. Both are measured square to the road. */
export const WIDE = 5, RAIL = 6.3;
/** Where the lights stand and where the race ends, in metres of the way. */
export const START = 130, FINISH = 2700;

lay(2900, 8.4); // in road.ts the width is measured along x, and in a bend that is more than square to the road
const lively = (s: number) => ease(START + 60, START + 260, s) * ease(FINISH + 80, FINISH - 120, s);
ROUTE.bend = (s) => (15 * Math.sin(s * 0.0125 + 0.4) + 7.5 * Math.sin(s * 0.034) + 3 * Math.sin(s * 0.061 + 2)) * lively(s);
ROUTE.rise = (s) => 6 * (1 - Math.cos(s * 0.00433)) + 1.6 * Math.sin(s * 0.021) * lively(s);
ROUTE.bank = (s) => 7 + 1.4 * ROUTE.rise(s);
ROUTE.bare = (s, d) => Math.abs(d) < RAIL * Math.hypot(1, slant(s)) + 0.15;

/** A number for every metre, read between two of them. The drivers ask for bends a hundred times a step, and a road made of eight sines is slow. */
function table(f: (s: number) => number) {
  const list = Float64Array.from({ length: LENGTH + 400 }, (_, i) => f(i - 100));
  return (s: number) => { const t = Math.min(LENGTH + 298, Math.max(0, s + 100)), i = Math.floor(t); return list[i] + (list[i + 1] - list[i]) * (t - i); };
}
const middle = table(roadX);
/** How far the road moves to the side per metre along -Z. */
export const slant = table((s) => roadX(s + 0.5) - roadX(s - 0.5));
/** Direction of the road in radians, 0 along -Z and more to the right. */
export const heading = table((s) => Math.atan(slant(s)));
/** Radians per metre driven, above 0 in a right bend. */
export const bendAt = table((s) => (heading(s + 3) - heading(s - 3)) / (6 * Math.hypot(1, slant(s))));
/** Position `d` metres to the right of the middle. */
export function spot(s: number, d: number): [number, number] {
  const k = slant(s), n = Math.hypot(1, k);
  return [middle(s) + d / n, -s + (d * k) / n];
}
/** The other way round: how far along, and how far to the right. */
export function onRoad(x: number, z: number): [number, number] {
  let s = -z, d = 0;
  for (let i = 0; i < 3; i++) { const k = slant(s), n = Math.hypot(1, k); d = (x - middle(s) + (z + s) * k) / n; s = -z + (d * k) / n; }
  return [s, d];
}
/** Height of the asphalt. It falls to both sides, so that rain runs off. */
export const roadHeight = (s: number, d: number) => roadY(s) + 0.05 - 0.011 * Math.abs(d);
export { groundY, HALF, LENGTH, roadX, roadY };
