// An attack with a place and a warning. The picture on the floor and the harm read the same data.
import type { Spot } from './melee.ts';
import { STEP } from './sim.ts';

/** Metres, and degrees to each side. */
export type Area = { shape: 'circle'; r: number } | { shape: 'cone'; r: number; half: number } | { shape: 'ring'; r: number; inner: number };
/** `left`: seconds until it strikes, of `warn`. */
export interface Place extends Spot { area: Area; facing: number }
export interface Danger extends Place { left: number; warn: number; hurts: number }

/** His middle counts and not his edge: a foot on the line is no hit. */
export function inside({ area: a, x, y, facing }: Place, at: Spot): boolean {
  const far = Math.hypot(at.x - x, at.y - y), off = Math.atan2(at.y - y, at.x - x) - facing;
  return far <= a.r && (a.shape === 'circle' || (a.shape === 'ring' ? far >= a.inner : Math.cos(off) >= Math.cos((a.half * Math.PI) / 180)));
}
/** The same area as loops of points to draw: fill the first, and cut the second out of it if there is one. */
export function outline({ area: a, x, y, facing }: Place, parts = 64): Spot[][] {
  const arc = (r: number, half: number) => Array.from({ length: parts + 1 }, (_, i) => { const turn = facing + half * ((2 * i) / parts - 1); return { x: x + r * Math.cos(turn), y: y + r * Math.sin(turn) }; });
  if (a.shape === 'cone') return [[{ x, y }, ...arc(a.r, (a.half * Math.PI) / 180)]];
  return a.shape === 'ring' ? [arc(a.r, Math.PI), arc(a.inner, Math.PI)] : [arc(a.r, Math.PI)];
}
/** Metres to the nearest edge from the worst place in it. */
export function depth(a: Area): number {
  const s = a.shape === 'cone' && a.half < 90 ? Math.sin((a.half * Math.PI) / 180) : 1;
  return a.shape === 'circle' ? a.r : a.shape === 'ring' ? (a.r - a.inner) / 2 : (a.r * s) / (1 + s);
}
/** The shortest warning in which one can walk out from everywhere. */
export const fairWarning = (a: Area, speed: number, react = 0.3): number => react + depth(a) / speed;

/** One step for all: returns what goes on, and calls `strike` for what lands now. */
export const stepDangers = (all: Danger[], strike: (d: Danger) => void): Danger[] => all.filter((d) => { if ((d.left -= STEP) > 0) return true; strike(d); return false; });
