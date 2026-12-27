// The plan of the hall, without a browser: its measures, how a wall falls into stones, where torches hang and which of them may throw a shadow.
// No imports, so the rules, the bot and a test can ask it in plain Node as well as the view.

/** One bay is the piece between two pairs of pillars. The hall runs along -Z and never ends: the same RING bays are laid again in front. */
export const BAY = 6, RING = 12, BEHIND = 2;
/** Metres from the middle: the free way in the nave, the pillars, the outer walls. Then the heights where the arches begin and where the roof is. */
export const HALF = 2.5, PILLAR = 3.7, WALL = 8, SPRING = 3.3, ROOF = 6.7;

/** The same three numbers give the same number between 0 and 1. */
export function dice(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Stone { x: number; y: number; w: number; h: number; out: number; tone: number }
/** A wall of `wide` by `high` metres as courses of single stones. `out` is how far each one stands in front of the wall. A few lie 3 cm deeper, no more: at 4.5 cm there is mortar. Every other row begins with a shorter stone. */
export function courses(wide: number, high: number, seed: number): Stone[] {
  const stones: Stone[] = [];
  for (let y = 0, row = 0; y < high - 0.05; row++) {
    const h = Math.min(0.27 + dice(seed, row, 1) * 0.2, high - y), last = high - y - h < 0.12 ? high - y : h;
    for (let x = 0, n = 0; x < wide - 1e-6; n++) {
      let w = (n || row % 2 ? 0.42 : 0.2) + dice(seed, row, n + 10) * 0.42;
      if (wide - x - w < 0.3) w = wide - x;
      const own = dice(seed + 7, row, n);
      stones.push({ x: x + w / 2, y: y + last / 2, w, h: last, out: own < 0.03 ? -0.03 : own * 0.085, tone: dice(seed + 3, row, n) });
      x += w;
    }
    y += last;
  }
  return stones;
}

export interface Place { x: number; y: number; z: number }
/** Torch number k. They hang on the outer walls, left and right in turns, behind the army, so its shadows fall into the nave. */
export const torchAt = (k: number): Place => ({ x: (k & 1 ? 1 : -1) * (WALL - 0.42), y: 2.75, z: -(k + 0.5) * BAY });

export interface Seat { id: number | null; share: number }
/** Gives the few lights there are to the nearest torches. `seats` is the list from the last picture and is changed.
 *  A torch keeps its light as long as it is near enough. `share` falls to 0 before it loses it, over `fade` metres, so nobody sees the change. */
export function takeSeats(seats: Seat[], near: { id: number; far: number }[], fade: number): void {
  const sorted = [...near].sort((a, b) => a.far - b.far), first = sorted.slice(0, seats.length), limit = sorted[seats.length]?.far ?? Infinity;
  for (const seat of seats) if (!first.some((t) => t.id === seat.id)) { seat.id = null; seat.share = 0; }
  for (const torch of first) {
    const seat = seats.find((s) => s.id === torch.id) ?? seats.find((s) => s.id === null)!;
    seat.id = torch.id;
    seat.share = Math.min(1, (limit - torch.far) / fade);
  }
}
