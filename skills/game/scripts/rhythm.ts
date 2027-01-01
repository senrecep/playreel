// How many seconds somebody walks without anything to see or do, and the one place where a new thing helps most. No engine: the rules of the game walk, so slopes, breath and detours count.
// Copy it into the tests of the game. Metres flatter: in a desert game "at most 70 m" looked like 14 s of running, and by the real rules the longest gap was 50 s.
//   const walked = ([a, b]) => [0, -20, 20].map((side) => go((to) => { sim.step(toward(to)); return sim.state.player; }, beside([a, b], side)));
//   const walks = WAYS.flatMap(walked);                       // never one line only: a dune hides from the next one what the first one showed
//   for (const w of walks) console.log(gaps(w, THINGS, 20));
//   console.log(best(walks, THINGS, 20));                      // put it there, look at it, and ask again
// First write down what counts as interesting, then measure. The other way round the meaning bends until the number is good.

export interface Spot { x: number; z: number }
/** `near`: metres from which it draws him, 45 without it. Smaller things less. */
export interface Thing extends Spot { name: string; near?: number }
/** Where he was, in seconds since the start of the way. */
export interface Moment extends Spot { t: number }
/** Is this thing there for him now? `ahead` is the direction that he goes, one metre long. */
export type Sees = (me: Moment, ahead: Spot, thing: Thing) => boolean;
export interface Gap { from: string; to: string; seconds: number; start: Moment; end: Moment }

/** Near enough, and not behind him: what he has passed is over, however close it stands. Give a Sees of your own where hills hide things, such as `sizeFrom` of sights.ts. */
export const near: Sees = (me, ahead, thing) => { const x = thing.x - me.x, z = thing.z - me.z; return Math.hypot(x, z) <= (thing.near ?? 45) && x * ahead.x + z * ahead.z >= 0; };

/** The same way so many metres beside it, and with the same ends. */
export const beside = (way: Spot[], metres: number): Spot[] => way.length === 2 && metres
  ? [way[0], ...beside([way[0], { x: (way[0].x + way[1].x) / 2, z: (way[0].z + way[1].z) / 2 }, way[1]], metres).slice(1)]
  : way.map((p, i) => {
    if (!i || i === way.length - 1 || !metres) return p;
    const x = way[i + 1].x - way[i - 1].x, z = way[i + 1].z - way[i - 1].z, long = Math.hypot(x, z) || 1;
    return { x: p.x - (z / long) * metres, z: p.z + (x / long) * metres };
  });

/** Lets him go by the rules of the game: `step` plays one step towards a place and gives back where he is. Looks four times a second. */
export function go(step: (to: Spot) => Spot, way: Spot[], { dt = 1 / 60, reach = 3, patience = 900 } = {}): Moment[] {
  const moments: Moment[] = [], every = Math.max(1, Math.round(0.25 / dt));
  let goal = 1;
  for (let i = 0; ; i++) {
    const { x, z } = step(way[goal]), t = i * dt, there = Math.hypot(way[goal].x - x, way[goal].z - z) < reach;
    if (i % every === 0 || (there && goal === way.length - 1)) moments.push({ t, x, z });
    if (there && ++goal === way.length) return moments;
    if (t > patience) throw new Error(`He never came to ${way[goal].x}, ${way[goal].z}. After ${patience} s he is at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
}

/** For each moment the name of something that is there for him, or ''. */
function look(walk: Moment[], things: Thing[], sees: Sees): string[] {
  let ahead = { x: 0, z: 0 };
  return walk.map((me, i) => {
    const a = walk[Math.max(0, i - 1)], b = walk[Math.min(walk.length - 1, i + 1)], x = b.x - a.x, z = b.z - a.z, long = Math.hypot(x, z);
    if (long > 0.01) ahead = { x: x / long, z: z / long }; // who stands still looks where he went
    return things.find((thing) => sees(me, ahead, thing))?.name ?? '';
  });
}
/** The stretches without anything, the longest first. The start and the end of the way are its limits too. */
function empty(walk: Moment[], seen: string[], limit: number): Gap[] {
  const found: Gap[] = [];
  let last = 0, name = 'the start';
  const close = (i: number, to: string) => { const seconds = walk[i].t - walk[last].t; if (seconds > limit && i > last + 1) found.push({ from: name, to, seconds, start: walk[last], end: walk[i] }); last = i; name = to; };
  seen.forEach((what, i) => { if (what) close(i, what); });
  if (!seen.at(-1)) close(walk.length - 1, 'the end');
  return found.sort((a, b) => b.seconds - a.seconds);
}
export const gaps = (walk: Moment[], things: Thing[], limit: number, sees: Sees = near): Gap[] => empty(walk, look(walk, things, sees), limit);

/**
 * The one place for a new thing that takes away the most seconds above the limit, on all walks together. It tries a grid of `grid` metres around the empty stretches.
 * `free` says where something may stand. null when there is nothing to take away.
 */
export function best(walks: Moment[][], things: Thing[], limit: number, { sees = near, grid = 10, reach = 30, free = () => true }: { sees?: Sees; grid?: number; reach?: number; free?: (x: number, z: number) => boolean } = {}): (Spot & { before: number; after: number }) | null {
  const seen = walks.map((walk) => look(walk, things, sees)), over = (list: string[][]) => list.reduce((sum, s, i) => sum + empty(walks[i], s, limit).reduce((all, g) => all + g.seconds - limit, 0), 0), before = over(seen);
  const spots = new Map<string, Spot>();
  walks.forEach((walk, i) => empty(walk, seen[i], limit).forEach(({ start, end }) => walk.filter((m) => m.t >= start.t && m.t <= end.t).forEach((m) => {
    for (let x = Math.ceil((m.x - reach) / grid) * grid; x <= m.x + reach; x += grid) for (let z = Math.ceil((m.z - reach) / grid) * grid; z <= m.z + reach; z += grid) spots.set(`${x} ${z}`, { x, z });
  })));
  let found: (Spot & { before: number; after: number }) | null = null;
  for (const spot of spots.values()) {
    if (!free(spot.x, spot.z)) continue;
    const alone = [{ ...spot, name: 'new' }], after = over(walks.map((walk, i) => { const more = look(walk, alone, sees); return seen[i].map((name, k) => name || more[k]); }));
    if (after < (found?.after ?? before)) found = { ...spot, before, after };
  }
  return found;
}
