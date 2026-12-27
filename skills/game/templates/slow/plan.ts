// The town as a plan, from one number. No browser and no three.js: Node reads it too.
import { makeRng } from './rng.ts';

export const LENGTH = 1300;          // metres of road
export const HALF = 7.5, WALK = 3.5; // half of the road, and the pavement beside it
export const STREET = 50;            // from one street to the next one beside it
export const LAMPS = 28;             // metres between two street lamps. They stand left and right in turn
export const TUNNEL = [480, 760] as const, ROW = 14, SIDE = 2.6, HIGH = 6.2; // forty lamps: two rows, one every 14 m
export const CROSSING = 100;         // a side street every 100 m, 12 m wide

/** Where the road is, in metres to the side. The shader has the same line: `bend` in light.ts. */
export const BENDS = [[30, 150, 0], [34, 330, 1]] as const;
export const roadX = (s: number) => BENDS.reduce((x, [far, long, from]) => x + far * Math.sin(s / long + from), 0);
/** Turn of the road at `s`, as the rotation.y of something that looks along it. */
export const roadTurn = (s: number) => -Math.atan2(roadX(s + 0.5) - roadX(s - 0.5), 1);

export const inTunnel = (s: number, more = 0) => s > TUNNEL[0] - more && s < TUNNEL[1] + more;
/** Side streets, and where the houses stop for the hill. */
export const isCrossing = (s: number) => Math.abs(s - Math.round(s / CROSSING) * CROSSING) < 6;
const isTown = (s: number) => !inTunnel(s, 16);

export interface Place {
  kind: string; x: number; y: number; z: number; turn: number; size: number;
  /** Red, green, blue, 0 to 1. */
  tint: [number, number, number];
  cell: number;
}
export interface House { width: number; depth: number; floors: number; wall: number; shop: boolean; roof: number; seed: number }
/** What stands on one side of one street along about 33 m. It is shown or hidden as a whole. */
export interface Cell { min: [number, number]; max: [number, number]; top: number }
export interface Plan { places: Place[]; houses: House[]; cells: Cell[]; walls: Wall[] }
/** Something nobody can see through: four corners on the ground, and how high it is. */
export interface Wall { corners: [number, number][]; top: number }

export const FLOOR = 3.2, GROUND = 4;
export const heightOf = (h: House) => GROUND + h.floors * FLOOR;

const PAINTS: [number, number, number][] = [
  [0.4, 0.41, 0.42], [0.02, 0.022, 0.028], [0.3, 0.02, 0.015], [0.02, 0.05, 0.16], [0.5, 0.48, 0.45], [0.03, 0.07, 0.05], [0.4, 0.2, 0.03], [0.09, 0.095, 0.105],
];

export function plan(seed: number): Plan {
  const random = makeRng(seed), pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const places: Place[] = [], houses: House[] = [], cells: Cell[] = [], walls: Wall[] = [], cellOf = new Map<string, number>();
  const add = (kind: string, s: number, side: number, turn: number, reach: number, top: number, tint: Place['tint'] = [1, 1, 1], row = 'far', size = 1, y = 0) => {
    const x = roadX(s) + side, key = `${row} ${Math.floor(s / 33.4)}`;
    if (!cellOf.has(key)) { cellOf.set(key, cells.length); cells.push({ min: [Infinity, Infinity], max: [-Infinity, -Infinity], top: 0 }); }
    const cell = cellOf.get(key)!, c = cells[cell];
    c.min = [Math.min(c.min[0], x - reach), Math.min(c.min[1], -s - reach)];
    c.max = [Math.max(c.max[0], x + reach), Math.max(c.max[1], -s + reach)];
    c.top = Math.max(c.top, top);
    places.push({ kind, x, y, z: -s, turn, size, tint, cell });
  };

  for (const street of [-1, 0, 1]) for (const side of [-1, 1]) {
    const row = `${street} ${side}`, kerb = street * STREET + side * HALF, front = street * STREET + side * (HALF + WALK);
    // Houses stand shoulder to shoulder between two side streets.
    for (let s = 8; s < LENGTH - 20;) {
      const width = 12 + Math.floor(random() * 4) * 2, along = width * Math.cos(roadTurn(s)), middle = s + along / 2;
      if (isCrossing(s) || isCrossing(s + along)) { s += 1; continue; }
      if (isTown(s) && isTown(s + along)) {
        const house = { width, depth: 11, floors: 2 + Math.floor(random() * 4), wall: Math.floor(random() * 3), shop: random() < 0.6, roof: Math.floor(random() * 3), seed: Math.floor(random() * 2 ** 31) };
        const turn = roadTurn(middle) - side * Math.PI / 2, high = heightOf(house), light = 0.75 + random() * 0.25;
        add(`house${houses.length}`, middle, front, turn, Math.hypot(width / 2, 11), high + 4, [light, light * (0.94 + random() * 0.06), light * (0.86 + random() * 0.14)], row);
        houses.push(house);
        const p = places.at(-1)!, c = Math.cos(turn), n = Math.sin(turn);
        walls.push({ top: high, corners: [[-1, 0], [1, 0], [1, -1], [-1, -1]].map(([a, b]) => [p.x + (a * c * width) / 2 + b * n * 11, p.z - (a * n * width) / 2 + b * c * 11] as [number, number]) });
      }
      s += along;
    }
    const free = (s: number) => isTown(s) && !isCrossing(s) && !isCrossing(s + 3) && !isCrossing(s - 3);
    for (let i = 0; i * LAMPS + LAMPS / 2 < LENGTH; i++) if ((i % 2 ? -1 : 1) === side) {
      const s = i * LAMPS + LAMPS / 2;
      if (isTown(s)) add('lamp', s, kerb + side * 0.6, roadTurn(s) - side * Math.PI / 2, 3, 8.4, [0.16, 0.18, 0.18], row);
    }
    for (let s = 12; s < LENGTH - 20; s += 6.4) if (free(s) && random() < 0.42) {
      add('car', s + random() * 0.8, kerb - side * (1.15 + random() * 0.15), roadTurn(s) + (side < 0 ? Math.PI : 0) + (random() - 0.5) * 0.04, 2.6, 1.6, pick(PAINTS), row);
    }
    for (let s = 17; s < LENGTH - 20; s += 19) if (free(s)) {
      const near = kerb + side * 0.75, wall = front - side * 0.7;
      if (random() < 0.7) add('can', s + random() * 4, near, random() * 6.28, 0.6, 1.2, pick([[0.08, 0.2, 0.13], [0.2, 0.21, 0.22], [0.1, 0.13, 0.22]] as const).slice() as Place['tint'], row);
      if (random() < 0.4) add('hydrant', s + 5 + random() * 4, near, random() * 6.28, 0.5, 1, [0.3, 0.025, 0.018], row);
      if (random() < 0.45) add('bench', s + 9 + random() * 3, wall, roadTurn(s) - side * Math.PI / 2, 1.2, 1, [0.33, 0.2, 0.1], row);
    }
  }
  // The skyline: towers on both sides and behind the end of the road, each in a cell of its own, because they stand far apart.
  // They all face the same way: the light of the moon is in the picture on a card, and a turned card would be lit from the wrong side.
  for (let i = 0; i < 64; i++) {
    const s = -250 + (i / 64) * (LENGTH + 1000), side = (i % 2 ? 1 : -1) * (i % 8 > 5 && s > LENGTH + 150 ? random() * 160 : 230 + random() * 330);
    add(`tower${i % 4}`, s, side, 0.3, 40, 190, [1, 1, 1], `tower ${i}`, 0.7 + random() * 0.75);
  }
  // The hill over the tunnel hides what is behind it, left and right of the opening.
  for (const side of [-1, 1]) for (let s = TUNNEL[0]; s < TUNNEL[1]; s += 40) {
    walls.push({ top: 11, corners: [[s, 9], [s + 40, 9], [s + 40, 90], [s, 90]].map(([t, out]) => [roadX(t) + side * out, -t] as [number, number]) });
  }
  return { places, houses, cells, walls };
}
