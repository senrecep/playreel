// Makes tile maps from a small example, and writes them as Tiled JSON. The idea of learning neighbours from an example is from WaveFunctionCollapse by mxgmn (MIT).
import { distances } from './search.ts';

/** A map in which each 3 x 3 piece also occurs in the example, or nothing when it ran into a dead end. Then try the next seed. */
export function generate(example: string[], width: number, height: number, random: () => number): string[] | undefined {
  const count = new Map<string, number>();
  for (let y = 0; y + 3 <= example.length; y++) {
    for (let x = 0; x + 3 <= example[0].length; x++) {
      const piece = [0, 1, 2].map((n) => example[y + n].slice(x, x + 3)).join('');
      count.set(piece, (count.get(piece) ?? 0) + 1);
    }
  }
  const pieces = [...count.keys()], many = [...count.values()];
  // Which pieces fit to the right of a piece and below it: the two columns or rows that they share must be the same.
  const right = pieces.map((a) => new Set([...pieces.keys()].filter((b) => [0, 3, 6].every((r) => a.slice(r + 1, r + 3) === pieces[b].slice(r, r + 2)))));
  const below = pieces.map((a) => new Set([...pieces.keys()].filter((b) => a.slice(3) === pieces[b].slice(0, 6))));
  const across = width - 2, cells = Array.from({ length: across * (height - 2) }, () => [...pieces.keys()]);
  const fits = (i: number, to: number, a: number, b: number) => (to > i ? (to - i === 1 ? right : below)[a].has(b) : (i - to === 1 ? right : below)[b].has(a));
  for (;;) {
    // Take the cell with the fewest choices left, and let the generator decide between equals.
    const least = Math.min(...cells.map((c) => (c.length > 1 ? c.length : Infinity)));
    if (least === Infinity) break;
    const best = [...cells.keys()].filter((i) => cells[i].length === least), cell = best[Math.floor(random() * best.length)];
    let roll = random() * cells[cell].reduce((t, k) => t + many[k], 0);
    cells[cell] = [cells[cell].find((k) => (roll -= many[k]) < 0) ?? cells[cell][0]];
    const changed = [cell];
    for (const i of changed) {
      for (const to of [i % across > 0 ? i - 1 : -1, i % across < across - 1 ? i + 1 : -1, i - across, i + across]) {
        if (!cells[to]) continue;
        const left = cells[to].filter((b) => cells[i].some((a) => fits(i, to, a, b)));
        if (!left.length) return;
        if (left.length < cells[to].length) { cells[to] = left; changed.push(to); }
      }
    }
  }
  // Each cell gives its middle letter, and the cells at the edge also the letters outside of it.
  const letter = (x: number, y: number) => {
    const cx = Math.min(across - 1, Math.max(0, x - 1)), cy = Math.min(height - 3, Math.max(0, y - 1));
    return pieces[cells[cy * across + cx][0]][(y - cy) * 3 + (x - cx)];
  };
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => letter(x, y)).join(''));
}

/** The longest way on the largest connected part, for the start and the exit. `share` is how much of the open ground belongs to that part. */
export function longestWay(rows: string[], walk: string): { from: number; to: number; steps: number; share: number } {
  const width = rows[0].length, open = [...rows.join('')].map((c) => walk.includes(c)), total = open.filter(Boolean).length;
  const seen = new Set<number>();
  let part: number[] = [];
  for (const [i, free] of open.entries()) {
    if (!free || seen.has(i)) continue;
    const far = distances(width, open, i), here = [...far.keys()].filter((k) => far[k] >= 0);
    here.forEach((k) => seen.add(k));
    if (here.length > part.length) part = here;
  }
  if (!part.length) return { from: -1, to: -1, steps: 0, share: 0 };
  const farthest = (i: number) => { const far = distances(width, open, i); return part.reduce((a, b) => (far[b] > far[a] ? b : a)); };
  const from = farthest(part[0]), to = farthest(from);
  return { from, to, steps: distances(width, open, from)[to], share: part.length / total };
}

/** A map file that Phaser loads and that a person can open in Tiled. `kinds` lists the letters in the order of the tiles in the picture; other letters stay empty. */
export function toTiled(rows: string[], kinds: string, tile: number, image: string, objects: { name: string; x: number; y: number }[] = []) {
  const width = rows[0].length, height = rows.length;
  return {
    type: 'map', version: '1.10', orientation: 'orthogonal', renderorder: 'right-down', infinite: false,
    width, height, tilewidth: tile, tileheight: tile, nextlayerid: 3, nextobjectid: objects.length + 1,
    tilesets: [{
      firstgid: 1, name: 'tiles', image, imagewidth: kinds.length * tile, imageheight: tile,
      tilewidth: tile, tileheight: tile, tilecount: kinds.length, columns: kinds.length, margin: 0, spacing: 0,
    }],
    layers: [
      { id: 1, name: 'ground', type: 'tilelayer', x: 0, y: 0, width, height, opacity: 1, visible: true, data: [...rows.join('')].map((c) => kinds.indexOf(c) + 1) },
      {
        id: 2, name: 'things', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true,
        objects: objects.map((o, i) => ({ id: i + 1, name: o.name, type: '', x: (o.x + 0.5) * tile, y: (o.y + 0.5) * tile, width: 0, height: 0, point: true, rotation: 0, visible: true })),
      },
    ],
  };
}
