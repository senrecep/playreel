// A building kit: wall, corner, window, door, roof, its edge and the corner of that, on one grid. Each building becomes one list of corners for one draw.
// Plain numbers, no engine: tests/kit.ts looks for open seams in exactly what the card gets. kit/houses.ts hands it to three.js.

/** Metres, y up. A bay is as wide as a window with wall on both sides. All pieces share these two lengths, or nothing fits. */
export const BAY = 3, FLOOR = 3;
/** Each letter is one bay: how many floors, a point for open ground. The last row is the south side, +z. `windows`: the share of the bays that have one. */
export interface Plan { name: string; rows: string[]; windows: number; wall: number }
export const PLANS: Plan[] = [
  { name: 'cottage', rows: ['11'], windows: 0.8, wall: 0xd9c7a0 },
  { name: 'house', rows: ['22', '22'], windows: 0.7, wall: 0xb8604a },
  { name: 'corner house', rows: ['333', '3..', '3..'], windows: 0.85, wall: 0x8fa3a0 },
  { name: 'tower house', rows: ['115', '11.'], windows: 0.5, wall: 0xc9a46a },
  { name: 'court', rows: ['2222', '2..2', '2..2', '2112'], windows: 0.75, wall: 0xe0dcd0 },
  { name: 'terraces', rows: ['4321', '3321'], windows: 0.9, wall: 0x9c7b8c },
];
/** As many plans as you want, for whole streets: one to four floors, two to four bays wide, some with a yard cut out of the back. */
export const makePlans = (random: () => number, many: number): Plan[] => Array.from({ length: many }, (_, i) => {
  const dice = (low: number, high: number) => low + Math.floor(random() * (high - low + 1)), tall = dice(1, 4), wide = dice(2, 4), deep = dice(1, 3), yard = deep > 1 && random() < 0.5 ? dice(1, wide - 1) : 0;
  const rows = Array.from({ length: deep }, (_, z) => Array.from({ length: wide }, (_, x) => (z < deep - 1 && x < yard ? '.' : Math.max(1, tall - dice(0, 1)))).join(''));
  return { name: `house ${i + 1}`, rows, windows: 0.5 + random() * 0.4, wall: PLANS[dice(0, PLANS.length - 1)].wall };
});

export type Kind = 'wall' | 'window' | 'door' | 'corner' | 'roof' | 'edge' | 'cap';
/** Where a piece stands: the middle of its foot, and the side it looks to in quarter turns. 0 is south (+z), 1 east (+x). */
export interface Piece { kind: Kind; x: number; y: number; z: number; turn: number }
type Point = [number, number, number];
type Paint = 'wall' | 'stone' | 'wood' | 'glass' | 'dark' | 'roof';
interface Quad { paint: Paint; at: [Point, Point, Point, Point] }

const H = BAY / 2;
/** A closed box. `y` is its foot. */
const box = (paint: Paint, w: number, h: number, d: number, x: number, y: number, z: number): Quad[] => {
  const at = (i: number): Point => [x + (i & 1 ? w : -w) / 2, i & 2 ? y + h : y, z + (i & 4 ? d : -d) / 2];
  return [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]].map((side) => ({ paint, at: side.map(at) as Quad['at'] }));
};
/** A bay with a hole, `deep` metres deep, and a pane at its back. The rim has no points but the four corners: one in the middle would leave a hair of light, because the card rounds a long side and two short ones differently. */
const holed = (w: number, low: number, high: number, deep: number, pane: Paint): Quad[] => {
  const o: Point[] = [[-H, 0, 0], [H, 0, 0], [H, FLOOR, 0], [-H, FLOOR, 0]], i: Point[] = [[-w / 2, low, 0], [w / 2, low, 0], [w / 2, high, 0], [-w / 2, high, 0]], back = i.map(([x, y]): Point => [x, y, -deep]);
  const around = [0, 1, 2, 3].filter((k) => low > 0 || k); // A door begins on the ground and needs nothing below it.
  return [
    ...around.map((k): Quad => ({ paint: 'wall', at: [o[k], o[(k + 1) % 4], i[(k + 1) % 4], i[k]] })),
    ...around.map((k): Quad => ({ paint: 'wall', at: [i[k], i[(k + 1) % 4], back[(k + 1) % 4], back[k]] })),
    { paint: pane, at: back as Quad['at'] },
  ];
};
/** Each piece looks south. What stands out from the wall is a closed box, so only wall, window, door and roof have seams to keep shut. */
const SHAPES: Record<Kind, Quad[]> = {
  wall: [{ paint: 'wall', at: [[-H, 0, 0], [H, 0, 0], [H, FLOOR, 0], [-H, FLOOR, 0]] }],
  window: [
    ...holed(1.2, 0.9, 2.4, 0.25, 'glass'), ...box('stone', 1.5, 0.1, 0.35, 0, 0.8, 0), ...box('stone', 1.4, 0.18, 0.2, 0, 2.4, 0),
    ...[-0.56, 0, 0.56].flatMap((x) => box('wood', 0.08, 1.5, 0.08, x, 0.9, -0.2)), ...[0.9, 1.75, 2.32].flatMap((y) => box('wood', 1.2, 0.08, 0.08, 0, y, -0.19)),
  ],
  door: [
    ...holed(1.2, 0, 2.3, 0.3, 'dark'), ...box('wood', 1.1, 2.2, 0.08, 0, 0.02, -0.24), ...box('stone', 1.6, 0.22, 0.3, 0, 2.3, 0), ...box('stone', 1.8, 0.14, 0.9, 0, 0, 0.3),
    ...[-0.26, 0.26].flatMap((x) => [0.25, 1.2].flatMap((y) => box('wood', 0.36, 0.8, 0.05, x, y, -0.2))), ...[-0.7, 0.7].flatMap((x) => box('stone', 0.18, 2.3, 0.24, x, 0, 0)),
  ],
  // Long and short stones by turns, as on an old house. They hide the line where two walls meet.
  corner: Array.from({ length: 6 }, (_, i) => box('stone', i % 2 ? 0.5 : 0.72, FLOOR / 6, i % 2 ? 0.72 : 0.5, 0, (i * FLOOR) / 6, 0)).flat(),
  roof: [{ paint: 'roof', at: [[-H, 0, H], [H, 0, H], [H, 0, -H], [-H, 0, -H]] }],
  edge: [...box('wall', BAY, 0.5, 0.3, 0, 0, 0), ...box('stone', BAY, 0.12, 0.5, 0, 0.5, 0), ...box('stone', BAY, 0.14, 0.44, 0, -0.14, 0)],
  cap: [...box('stone', 0.56, 0.72, 0.56, 0, -0.16, 0)],
};

/** Turns by quarters without sine and cosine: two pieces that meet must meet in the same numbers. */
const turned = ([x, y, z]: Point, turn: number): Point => [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][turn] as Point;
const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // South, east, north, west: the same turns.

/** Chooses a piece for each bay. The rest follows from the heights: a wall where the neighbour is lower, a corner where it turns, an edge around each roof. */
export function assemble({ rows, windows }: Plan, random: () => number): Piece[] {
  const floors = (x: number, z: number) => Number(rows[z]?.[x]?.replace('.', '0') ?? 0), wide = Math.max(...rows.map((r) => r.length)), pieces: Piece[] = [], ways: Piece[] = [];
  for (let z = 0; z < rows.length; z++) for (let x = 0; x < wide; x++) {
    const top = floors(x, z), mx = (x + 0.5) * BAY, mz = (z + 0.5) * BAY;
    if (!top) continue;
    pieces.push({ kind: 'roof', x: mx, y: top * FLOOR, z: mz, turn: 0 });
    SIDES.forEach(([dx, dz], turn) => {
      const beside = floors(x + dx, z + dz), at = { x: mx + dx * H, z: mz + dz * H, turn };
      for (let f = beside; f < top; f++) {
        const piece: Piece = { kind: random() < windows ? 'window' : 'wall', y: f * FLOOR, ...at };
        pieces.push(piece);
        if (!f && !turn && !rows.slice(z + 1).some((_, i) => floors(x, z + 1 + i))) ways.push(piece);
      }
      if (beside < top) pieces.push({ kind: 'edge', y: top * FLOOR, ...at });
    });
  }
  ways[Math.floor(random() * ways.length)].kind = 'door'; // To the south, where the street is, with nothing of the house before it: a yard with walls all round is no way in.
  for (let z = 0; z <= rows.length; z++) for (let x = 0; x <= wide; x++) { // Each crossing of the grid, with the four bays around it.
    const around = [floors(x - 1, z - 1), floors(x, z - 1), floors(x, z), floors(x - 1, z)], at = { x: x * BAY, z: z * BAY, turn: 0 };
    for (let f = 0; f < Math.max(...around); f++) {
      const in_ = around.map((n) => n > f), many = in_.filter(Boolean).length;
      if (many % 2 || (many === 2 && in_[0] === in_[2])) pieces.push({ kind: 'corner', y: f * FLOOR, ...at });
    }
    for (const top of new Set(around)) {
      const ends = [0, 1, 2, 3].filter((i) => around[i] !== around[(i + 1) % 4] && Math.max(around[i], around[(i + 1) % 4]) === top);
      const straight = ends.length === 2 && ends[1] - ends[0] === 2 && (around[ends[0]] === top) === (around[(ends[1] + 1) % 4] === top);
      if (ends.length && !straight) pieces.push({ kind: 'cap', y: top * FLOOR, ...at });
    }
  }
  return pieces;
}

const PAINT: Record<Exclude<Paint, 'wall'>, number> = { stone: 0xe9e2d2, wood: 0x6b4a34, glass: 0x27343d, dark: 0x1c1714, roof: 0x77706a };
/** One loud colour for each kind, to see the kit in a finished street. */
export const LOUD: Record<Kind, number> = { wall: 0xbfc5cc, window: 0x3a86ff, door: 0xff006e, corner: 0xffbe0b, roof: 0x8338ec, edge: 0xfb5607, cap: 0x06d6a0 };
/** One building as one list of corners. `color` and `kinds` are two paints for them, as hex numbers. `uv` counts metres. */
export function merge(pieces: Piece[], wall: number) {
  const out: Record<'position' | 'normal' | 'uv' | 'color' | 'kinds' | 'index', number[]> = { position: [], normal: [], uv: [], color: [], kinds: [], index: [] };
  for (const { kind, x, y, z, turn } of pieces) for (const { paint, at } of SHAPES[kind]) {
    const first = out.color.length, [a, b, , d] = at, u = b.map((v, i) => v - a[i]), v = d.map((n, i) => n - a[i]);
    const n: Point = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...n), normal = turned(n.map((c) => c / long) as Point, turn);
    for (const point of at) {
      const [px, py, pz] = turned(point, turn), p = [px + x, py + y, pz + z];
      out.position.push(...p);
      out.normal.push(...normal);
      out.uv.push(Math.abs(normal[0]) > 0.5 ? p[2] : p[0], Math.abs(normal[1]) > 0.5 ? p[2] : p[1]);
      out.color.push(paint === 'wall' ? wall : PAINT[paint]);
      out.kinds.push(LOUD[kind]);
    }
    out.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return out;
}
