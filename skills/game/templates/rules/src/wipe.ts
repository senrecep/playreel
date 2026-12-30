// A surface that is wiped: cleaned, scraped, painted or shovelled free. A coarse grid, a stroke from one point to the next, and the share that is done.

/** All in cells. `dirt` row by row: 1 is untouched, 0 is clean, -1 does not count. Plain data, so it goes into a save as it is. */
export interface Surface { width: number; height: number; dirt: number[] }
export interface Point { x: number; y: number }
export const WIPE = {
  strength: 2,  // What one pass through the middle of the tool takes away: 1 is all of it. Below 1 it takes several passes.
  goal: 0.98,   // Share that counts as done. Nobody likes to hunt for the last speck.
};

export const makeSurface = (width: number, height: number, counts: (x: number, y: number) => boolean = () => true): Surface =>
  ({ width, height, dirt: Array.from({ length: width * height }, (_, i) => (counts(i % width, Math.floor(i / width)) ? 1 : -1)) });
export const isSurface = (d: any): d is Surface =>
  Number.isInteger(d?.width) && Number.isInteger(d.height) && d.width > 0 && d.height > 0 && Array.isArray(d.dirt) && d.dirt.length === d.width * d.height &&
  d.dirt.every((v: unknown) => v === -1 || (Number.isFinite(v) && (v as number) >= 0 && (v as number) <= 1));

/**
 * One stroke of a round tool. A cell loses by the length of the way that the tool covers it, not by the number of calls, so a stroke cut into
 * many pieces takes as much as the whole one. A tool that is held still takes nothing. Keep `radius` at 1 or more, or cells slip through.
 */
export function wipe(s: Surface, from: Point, to: Point, radius: number, strength = WIPE.strength): void {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  if (!(long > 0)) return;
  const ux = (to.x - from.x) / long, uy = (to.y - from.y) / long;
  const first = (a: number, b: number) => Math.max(0, Math.floor(Math.min(a, b) - radius));
  const last = (a: number, b: number, size: number) => Math.min(size - 1, Math.floor(Math.max(a, b) + radius));
  for (let y = first(from.y, to.y); y <= last(from.y, to.y, s.height); y++) {
    for (let x = first(from.x, to.x); x <= last(from.x, to.x, s.width); x++) {
      const i = y * s.width + x, cx = x + 0.5 - from.x, cy = y + 0.5 - from.y;
      const along = cx * ux + cy * uy, half = Math.sqrt(Math.max(0, radius ** 2 - (cx * uy - cy * ux) ** 2));
      const covered = Math.min(long, along + half) - Math.max(0, along - half);
      if (covered > 0 && s.dirt[i] > 0) s.dirt[i] = Math.max(0, s.dirt[i] - (strength * covered) / (2 * radius));
    }
  }
}

/** Share of the counted cells that is clean, 0 to 1. It never goes down. */
export function cleaned(s: Surface): number {
  let dirt = 0, cells = 0;
  for (const d of s.dirt) if (d >= 0) { dirt += d; cells++; }
  return cells ? 1 - dirt / cells : 1;
}
export const done = (s: Surface, goal = WIPE.goal) => cleaned(s) >= goal;
