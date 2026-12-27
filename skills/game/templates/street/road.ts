// The plan of the street: where it bends, which houses stand there and which shop has light. Every house follows from its number.
// Numbers only: no browser and no three.js, so a test can read it in plain Node.
import { makeRng } from './rng.ts';

/** Metres of street, half the width of the road, the pavement beside it, and the height of the kerb. The road itself is flat, because one mirror serves all of it. */
export const LENGTH = 1500, HALF = 4.3, WALK = 2.7, KERB = 0.13;
/** One bay is one window wide. The ground floor is higher than the others. */
export const BAY = 3, FLOOR = 3.2, GROUND = 3.9;
/** One street lamp every so many metres, left and right in turns, and at most one lit shop in each SLOT on each side. lights.ts finds a light by these two numbers alone. */
export const LAMP = 24, SLOT = 12;

/** Middle of the road after s metres. The road runs along -Z. */
export const roadX = (s: number) => 17 * Math.sin(s * 0.011) + 5 * Math.sin(s * 0.029 + 1);
export const roadY = (_s: number) => 0;
const slope = (s: number) => (roadX(s + 0.5) - roadX(s - 0.5));
/** Metres to the side of the middle, at a right angle to the road. d > 0 is right. */
export function beside(s: number, d: number): { x: number; z: number } {
  const k = slope(s), long = Math.hypot(k, 1);
  return { x: roadX(s) + d / long, z: -s + (d * k) / long };
}

export type Kind = 'sash' | 'works' | 'balcony' | 'blank' | 'shop' | 'door' | 'shutter';
export interface Bay { kind: Kind; x: number; y: number; z: number; /** Metres from the left end of the house, so that bricks run on from one bay to the next. */ along: number; seed: number; lit: boolean; sign: number }
export interface House { x: number; z: number; turn: number; width: number; height: number; floors: number; style: number; tone: number; seed: number; bays: Bay[] }
/** `cool`: every third lamp or so was already changed for a white one. */
export interface Lamp { x: number; z: number; turn: number; headX: number; headZ: number; cool: boolean }
export interface Shop { slot: number; side: number; x: number; z: number; turn: number; sign: number }

/** `vary` false gives every house the same number, to see what the numbers do. */
export function plan(vary = true): { houses: House[]; lamps: Lamp[]; shops: Shop[]; blades: { x: number; y: number; z: number; turn: number; sign: number }[] } {
  const houses: House[] = [], shops: Shop[] = [], blades: ReturnType<typeof plan>['blades'] = [];
  for (const side of [-1, 1]) {
    let s = -70, number = side < 0 ? 1 : 5001;
    while (s < LENGTH + 260) {
      const random = makeRng(vary ? number : 1), pick = (list: number[]) => list[Math.floor(random() * list.length)];
      const bays = pick([2, 3, 3, 4, 4, 5]), floors = pick([3, 4, 4, 5, 5, 6, 7]), style = pick([0, 0, 0, 1, 1, 2]), width = bays * BAY + 0.5;
      const back = HALF + WALK + (vary ? pick([0, 0, 0.25, 0.5]) : 0);
      // The front goes from one point beside the road to another, exactly `width` apart, so a bend opens no gap between two houses.
      const a = beside(s, side * back);
      let to = s + width, b = beside(to, side * back);
      for (let i = 0; i < 6; i++) { to += width - Math.hypot(b.x - a.x, b.z - a.z); b = beside(to, side * back); }
      const [left, right] = side < 0 ? [a, b] : [b, a], cx = (right.x - left.x) / width, cz = (right.z - left.z) / width;
      const upper: Kind = (['sash', 'works', 'balcony', 'sash', 'works'] as const)[Math.floor(random() * 5)], tone = random();
      const house: House = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, turn: Math.atan2(-cz, cx), width, floors, style, tone, seed: number, height: GROUND + (floors - 1) * FLOOR, bays: [] };
      const blind = random() < 0.3 ? Math.floor(random() * bays) : -1, door = Math.floor(random() * bays);
      for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) {
        const along = 0.25 + (i + 0.5) * BAY, kind: Kind = f ? (i === blind ? 'blank' : upper) : i === door ? 'door' : random() < 0.45 ? 'shutter' : 'shop';
        house.bays.push({ kind, x: left.x + cx * along, y: f ? GROUND + (f - 1) * FLOOR : 0, z: left.z + cz * along, along, seed: random(), lit: f > 0 && random() < 0.34, sign: -1 });
      }
      houses.push(house);
      s = to; number++;
      if (vary && random() < 0.1) s += 2.2; // an alley
    }
    // Lit shops: in each slot the ground floor bay that stands nearest to a place picked by number.
    for (let slot = -4; slot < (LENGTH + 200) / SLOT; slot++) {
      const random = makeRng(slot * 2 + (side > 0 ? 90001 : 80000)), at = (slot + 0.3 + random() * 0.4) * SLOT;
      if (vary && random() < 0.22) continue; // a dark stretch, so the next light counts
      let best: { house: House; bay: Bay } | undefined, gap = SLOT * 0.45;
      for (const house of houses) for (const bay of house.bays) {
        const far = Math.abs(-bay.z - at);
        if (bay.y === 0 && Math.sign(bay.x - roadX(-bay.z)) === side && far < gap) { gap = far; best = { house, bay }; }
      }
      if (!best || Math.floor(-best.bay.z / SLOT) !== slot) continue;
      const { house, bay } = best, sign = vary ? Math.floor(random() * 16) : 0;
      Object.assign(bay, { kind: 'shop', lit: true, sign });
      shops.push({ slot, side, x: bay.x, z: bay.z, turn: house.turn, sign });
      if (house.bays.every((b) => b.kind !== 'balcony') && random() < 0.75) { // a sign that stands out from the wall, on the edge between two bays
        const edge = BAY / 2, high = GROUND + 0.5 + random() * 2.6;
        blades.push({ x: bay.x + Math.cos(house.turn) * edge, y: high, z: bay.z - Math.sin(house.turn) * edge, turn: house.turn, sign: Math.floor(random() * 8) });
      }
    }
  }
  const lamps: Lamp[] = [];
  for (let i = -2; i * LAMP < LENGTH + 200; i++) {
    const side = i % 2 ? 1 : -1, s = (i + 0.5) * LAMP, foot = beside(s, side * (HALF + 0.45)), head = beside(s, side * (HALF - 1.35));
    lamps.push({ x: foot.x, z: foot.z, turn: Math.atan2(head.x - foot.x, head.z - foot.z), headX: head.x, headZ: head.z, cool: i % 7 === 3 || i % 5 === 1 });
  }
  const along = (p: { z: number }, q: { z: number }) => q.z - p.z;
  return { houses: houses.sort(along), lamps, shops: shops.sort(along), blades: blades.sort(along) };
}
