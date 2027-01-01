// Gets a stuck figure out: the nearest place where he can stand and walk on. Pure maths, beside follow.ts and walk.ts. When to call it: "When somebody is stuck" in levels.md.
import { floorAt, type Place } from './follow.ts';
import { createBody, walk, WALK, type Body, type Walk } from './walk.ts';

const beside = (v: number, a: number, b: number) => v - Math.min(b, Math.max(a, v));
const room = ({ boxes }: Place, x: number, y: number, z: number, w: Walk) =>
  !boxes.some(({ a, b }) => b[1] > y + w.step && a[1] < y + w.tall && Math.hypot(beside(x, a[0], b[0]), beside(z, a[2], b[2])) < w.round);

/** Metres from `start` after one second by the rules of the game, with the stick ahead or at rest. */
function gets(start: Body, place: Place, w: Walk, ahead: 0 | 1, yaw = 0): number {
  const b = { ...start };
  for (let i = 0; i < 60; i++) walk(b, { move: [0, ahead], jump: false, held: false }, yaw, place, 1 / 60, w);
  return Math.hypot(b.x - start.x, b.y - start.y, b.z - start.z);
}
const WAYS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

/**
 * The nearest place at his height where he stays when no key is down, and gets 2 m away when one is: the nearest gap is often the next pocket of the same wreck,
 * or a face that he slides down. In rings of 25 cm. Nothing within `reach`: take him to the last camp.
 */
export function nearestFree(place: Place, { x, y, z, yaw }: Body, w: Walk = WALK, reach = 12): Body | undefined {
  for (let r = 0; r <= reach; r += 0.25) for (let i = 0, n = Math.max(1, Math.round(r * 25)); i < n; i++) {
    const a = (i / n) * 2 * Math.PI, u = x + r * Math.sin(a), v = z + r * Math.cos(a), floor = floorAt(place, u, v, y + w.step);
    if (Math.abs(floor - y) > w.step || !room(place, u, floor, v, w)) continue;
    const there = { ...createBody(u, v, yaw, place), y: floor };
    if (gets(there, place, w, 0) < 0.05 && WAYS.some((way) => gets(there, place, w, 1, way) > 2)) return there;
  }
}
