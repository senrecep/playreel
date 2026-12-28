// The ground and the solid things of the example, for the rules and for the view. It goes from z = 0 towards -Z: poles, a hill, a doorway, a room, stairs, a gap, a drop.
import type { Box, P, Place } from './follow.ts';

const hill = (d: number, w: number) => (Math.abs(d) < w ? 0.5 + 0.5 * Math.cos((Math.PI * d) / w) : 0);
/** Height of the bare ground. Flat where something is built. */
export const ground = (x: number, z: number): number =>
  4 * hill(z + 22, 11) * hill(x, 16) + 4.5 * hill(x - 10.5, 4) * hill(z + 9, 4.5) // A hill to walk over, and a mound that is too steep.
  + 0.14 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.8) * Math.min(1, Math.max(0, (z + 33) / 6));

const box = (x: number, y: number, z: number, wide: number, high: number, deep: number): Box => ({ a: [x - wide / 2, y, z - deep / 2], b: [x + wide / 2, y + high, z + deep / 2] });
/** Thin ones: the camera looks past them. */
export const poles: Box[] = [
  ...[-2, -4, -6, -8].map((z, i) => box(i % 2 ? 1.1 : -1.1, -0.3, z, 0.16, 3.2, 0.16)),
  box(0, 2.45, -10, 5, 0.14, 0.14), box(-2.4, -0.3, -10, 0.2, 2.9, 0.2), box(2.4, -0.3, -10, 0.2, 2.9, 0.2), // A gate with a beam over his head.
];
export const walls: Box[] = [
  box(-14.4, -1, -34, 0.8, 2.6, 86), box(14.4, -1, -34, 0.8, 2.6, 86), box(0, -1, 8.6, 29.6, 2.6, 0.8), box(0, -1, -76.6, 29.6, 2.6, 0.8), // The edge of the world.
  box(-7.35, 0, -36, 13.3, 3.2, 0.4), box(7.35, 0, -36, 13.3, 3.2, 0.4), box(0, 2.2, -36, 1.4, 1, 0.4), // A wall with a doorway of 1.4 by 2.2 m.
  box(-3.2, 0, -40.2, 0.4, 3.2, 8), box(3.2, 0, -40.2, 0.4, 3.2, 8), // The room behind it, whose way out is not opposite.
  box(-1.25, 0, -44.4, 4.3, 3.2, 0.4), box(3, 0, -44.4, 0.8, 3.2, 0.4), box(1.75, 2.2, -44.4, 1.7, 1, 0.4),
];
export const roof: Box = box(0, 3.2, -40.2, 6.8, 0.25, 8.8);
export const steps: Box[] = [
  ...[1, 2, 3, 4].map((i) => box(0, 0, -48.8 - i * 0.45, 3, i * 0.28, 0.45)),
  box(0, 0, -53.2, 3, 1.4, 4.4), box(0, 0, -60.25, 3, 1.4, 5.5), // Two blocks with 2.1 m between them, 70 percent of a held hop, and a drop of 1.4 m at the end.
];
export const PLACE: Place = { ground, boxes: [...poles, ...walls, roof, ...steps] };

/** On this ground the camera stays at SEAT and only looks at him. */
export const sits = (x: number, y: number, z: number): boolean => z < -64.2 && Math.abs(x) < 6;
export const SEAT: P = [5.5, 3.4, -62];
/** Where the lamps hang, on the way through. The rules move each a little. */
export const LAMPS: [x: number, z: number, free: number][] = [[0, -11.5, 0.8], [0, -22, 2], [-2, -41.5, 0.5], [1.6, -47, 0.8], [0, -59.5, 0.8], [0, -70, 2]];
