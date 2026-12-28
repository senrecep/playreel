// What a traveller sees on a way through open land, second by second. No imports and no engine: it asks the height function of the game, before a model exists.

/** `x`, `z` and `tall` in metres. It stands on the ground, or it is the ground itself (`land`: a peak, whose upper `tall` metres count). `wide` is how broad it is, 5 without it. */
export interface Place { name: string; x: number; z: number; tall: number; wide?: number; land?: boolean }
export interface Trip {
  /** Metres per second. */
  speed: number;
  /** Eye above the ground, metres. */
  eye?: number;
  /** The camera as in three.js: `fov` upright and in degrees, `aspect` width by height, 16 / 9 without it. An upright phone sees far less to the sides. */
  fov?: number; aspect?: number;
  /** Degrees to the left and right of the way, in place of the edge of the picture: 180 looks all round. */
  sides?: number;
  /** Smaller than this in a picture of 1080 lines is not noticed: the side of a square as large as what is seen. Starting value: hide the interface, look at pictures, and set your own. */
  pixels?: number;
  /** Where the haze has swallowed everything, metres. */
  far?: number;
  /** Seconds per printed line. Looks are taken every second. */
  every?: number;
}
export interface Sights {
  /** `fresh` was never seen before, `back` was hidden for longer than one line. */
  lines: { second: number; seen: string[]; fresh: string[]; back: string[] }[];
  /** The longest time without anything fresh, in seconds from the start. The start and the end of the way are its limits too. */
  longest: { from: number; to: number };
  /** The longest time with nothing at all in view. */
  empty: { from: number; to: number };
  /** For each place: the second and the distance of the first sight, seconds in view, and how near the way comes. `first` is -1 when it is never seen. */
  places: { name: string; first: number; away: number; seconds: number; nearest: number }[];
}

/**
 * How large a place stands in the picture, in pixels. 0 when the ground hides it. `eyeY` counts from zero like the heights: `height(x, z) + 1.6`.
 * shortcut: the ground hides, other places and trees do not. Add a forest to the height function where it stands close.
 * shortcut: one line to the middle decides, and the upper edge of the picture cuts nothing. A narrow rock can hide a whole mountain: list a broad mark as two or three places, left, middle and right.
 */
export function sizeFrom(height: (x: number, z: number) => number, x: number, eyeY: number, z: number, p: Place, fov = 55): number {
  const dx = p.x - x, dz = p.z - z, away = Math.hypot(dx, dz), wide = p.wide ?? 5, ground = height(p.x, p.z);
  if (away <= wide / 2) return Infinity;
  const top = p.land ? ground : ground + p.tall, scale = 540 / Math.tan((fov * Math.PI) / 360) / away;
  // The steepest line over the ground on the way there. Fine steps at both ends, coarse ones in the middle: a ridge narrower than 1 m, or than 2 % of its distance, can slip through.
  let steepest = -Infinity;
  for (let d = 1; d < away - wide / 2; d += Math.max(1, Math.min(d, away - d) * 0.02)) {
    steepest = Math.max(steepest, (height(x + (dx * d) / away, z + (dz * d) / away) - eyeY) / d);
    if (eyeY + steepest * away >= top) return 0;
  }
  return Math.sqrt(Math.min(p.tall, top - eyeY - steepest * away) * wide) * scale;
}

/** Walks the way at an even speed and looks at every place once a second. It judges nothing: how long nothing new may come is a mood and no rule. An arrival is not counted. */
export function sights(height: (x: number, z: number) => number, places: Place[], way: [x: number, z: number][], trip: Trip): Sights {
  const { speed, eye = 1.6, fov = 55, aspect = 16 / 9, pixels = 12, far = Infinity, every = 5 } = trip;
  const { sides = (Math.atan(Math.tan((fov * Math.PI) / 360) * aspect) * 180) / Math.PI } = trip;
  if (way.length < 2 || !(speed > 0)) throw new Error(`sights needs a way of two points or more and a speed above 0, not ${way.length} and ${speed}`);
  const legs = way.slice(1).map(([x, z], i) => Math.hypot(x - way[i][0], z - way[i][1])), length = legs.reduce((a, b) => a + b, 0);
  const at = (metres: number) => {
    let i = 0, left = Math.min(metres, length);
    while (i < legs.length - 1 && left > legs[i]) left -= legs[i++];
    const u = left / (legs[i] || 1);
    return [way[i][0] + (way[i + 1][0] - way[i][0]) * u, way[i][1] + (way[i + 1][1] - way[i][1]) * u];
  };
  const kept = places.map(({ name }) => ({ name, first: -1, away: NaN, seconds: 0, nearest: Infinity, last: -Infinity }));
  const lines: Sights['lines'] = [], news = [0], full = [0], end = Math.floor(length / speed);
  for (let t = 0; t <= end; t++) {
    const s = Math.min(t * speed, length - 0.01), [x, z] = at(s), [ax, az] = at(s + 10), ahead = Math.atan2(ax - x, az - z);
    if (t % every === 0) lines.push({ second: t, seen: [], fresh: [], back: [] });
    const line = lines[lines.length - 1];
    places.forEach((p, i) => {
      const k = kept[i], away = Math.hypot(p.x - x, p.z - z), turn = Math.atan2(p.x - x, p.z - z) - ahead;
      k.nearest = Math.min(k.nearest, away);
      if (away > far || Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > (sides * Math.PI) / 180) return;
      if (sizeFrom(height, x, height(x, z) + eye, z, p, fov) < pixels) return;
      if (k.first < 0) { k.first = t; k.away = away; line.fresh.push(p.name); if (t) news.push(t); }
      else if (t - k.last > every) line.back.push(p.name);
      if (!line.seen.includes(p.name)) line.seen.push(p.name);
      k.seconds++; k.last = t;
      if (full[full.length - 1] !== t) full.push(t);
    });
  }
  const widest = (times: number[]) => [...times, end].map((to, i, all) => ({ from: all[i - 1] ?? 0, to })).reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  return { lines, longest: widest(news), empty: widest(full), places: kept.map(({ last, ...k }) => k) };
}

/** From each place all round: which others can one see? Whoever is stuck there needs a second one to go to. A peak (`land`) is left out on both sides: nobody stands on it, and a mark that is seen from everywhere is no choice. */
export const around = (height: (x: number, z: number) => number, places: Place[], { eye = 1.6, fov = 55, pixels = 12, far = Infinity }: Partial<Trip> = {}): Record<string, string[]> =>
  Object.fromEntries(places.filter((p) => !p.land).map((p) => [p.name, places.filter((o) => o !== p && !o.land && Math.hypot(o.x - p.x, o.z - p.z) <= far
    && sizeFrom(height, p.x, height(p.x, p.z) + eye, p.z, o, fov) >= pixels).map((o) => o.name)]));

/** The same as text, to read or to compare before and after a change. */
export const tell = ({ lines, longest, empty, places }: Sights): string => [
  ...lines.map(({ second, seen, fresh, back }) => `${String(second).padStart(5)} s  ${seen.length} in view${seen.length ? `: ${seen.join(', ')}` : ''}${fresh.length ? `   NEW ${fresh.join(', ')}` : ''}${back.length ? `   again ${back.join(', ')}` : ''}`),
  ...places.map((p) => `${p.name}: ${p.first < 0 ? 'never seen' : `first at ${p.first} s from ${Math.round(p.away)} m, ${p.seconds} s in view`}, the way comes to ${Math.round(p.nearest)} m`),
  `Longest time without anything new: ${longest.to - longest.from} s, from ${longest.from} to ${longest.to} s`,
  `Longest time with nothing in view: ${empty.to - empty.from} s, from ${empty.from} to ${empty.to} s`,
].join('\n');
