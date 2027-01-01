// Dragging pieces onto a grid. What the picture shows under the finger and what the rule does on letting go come from the same function.

/** Cells, from the upper left corner. */
export type Piece = readonly (readonly [x: number, y: number])[];
/** Row by row: 0 is free, every other number a colour. */
export interface Board { width: number; height: number; cells: number[] }
export interface Spot { x: number; y: number; fits: boolean }

export const makeBoard = (width: number, height: number): Board => ({ width, height, cells: Array(width * height).fill(0) });
export const sizeOf = (p: Piece): [number, number] => [Math.max(...p.map(([x]) => x)) + 1, Math.max(...p.map(([, y]) => y)) + 1];

/** The rule of your game: here inside the board, and on free cells only. */
export const canPlace = (b: Board, p: Piece, x: number, y: number): boolean =>
  p.every(([dx, dy]) => x + dx >= 0 && x + dx < b.width && y + dy >= 0 && y + dy < b.height && !b.cells[(y + dy) * b.width + x + dx]);

/** Where the piece goes when it is let go now. `x` and `y` are its upper left corner in cells, between two cells too. A place that fits within `reach` pulls it in: a finger is not exact. */
export function aim(b: Board, p: Piece, x: number, y: number, reach = 0.8): Spot {
  const cx = Math.round(x), cy = Math.round(y);
  let best: Spot = { x: cx, y: cy, fits: false }, near = reach;
  for (let ty = cy - 1; ty <= cy + 1; ty++) for (let tx = cx - 1; tx <= cx + 1; tx++) {
    const far = Math.hypot(tx - x, ty - y);
    if (far < near && canPlace(b, p, tx, ty)) { best = { x: tx, y: ty, fits: true }; near = far; }
  }
  return best;
}

/** Every place where it fits. */
export const places = (b: Board, p: Piece): Spot[] =>
  b.cells.map((_, i) => ({ x: i % b.width, y: Math.floor(i / b.width), fits: true })).filter(({ x, y }) => canPlace(b, p, x, y));

/** Puts it down and takes full rows and columns away, all at once. Returns their number, or nothing when it does not fit, and then nothing has changed. */
export function place(b: Board, p: Piece, x: number, y: number, colour: number): number | undefined {
  if (!canPlace(b, p, x, y)) return;
  for (const [dx, dy] of p) b.cells[(y + dy) * b.width + x + dx] = colour;
  const rows = Array.from({ length: b.height }, (_, r) => Array.from({ length: b.width }, (_, c) => r * b.width + c));
  const columns = Array.from({ length: b.width }, (_, c) => Array.from({ length: b.height }, (_, r) => r * b.width + c));
  const full = [...rows, ...columns].filter((line) => line.every((i) => b.cells[i]));
  for (const i of full.flat()) b.cells[i] = 0;
  return full.length;
}

// The game of drag-page.ts: three pieces to put down, then three more, until none fits.
const box = (w: number, h: number): Piece => Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)] as const);
export const PIECES: Piece[] = [box(1, 2), box(2, 1), box(1, 3), box(3, 1), box(2, 2), box(3, 3), [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]]];
/** `tray`: numbers of `PIECES`, null where one is gone. */
export interface Game { board: Board; tray: (number | null)[]; put: number; lines: number; lost: boolean }

/** At least one of the three fits while anything does: nobody loses by the deal alone. */
function deal(g: Game, random: () => number): void {
  const pick = (list: number[]) => list[Math.floor(random() * list.length)], all = [...PIECES.keys()], fitting = all.filter((n) => places(g.board, PIECES[n]).length);
  g.tray = [pick(all), pick(all), pick(all)];
  if (fitting.length && !g.tray.some((n) => fitting.includes(n!))) g.tray[0] = pick(fitting);
}
export function newGame(random: () => number, size = 8): Game {
  const g: Game = { board: makeBoard(size, size), tray: [], put: 0, lines: 0, lost: false };
  deal(g, random);
  return g;
}
/** Lets go of the piece of a slot. False: it goes back, and nothing has changed. */
export function drop(g: Game, slot: number, { x, y }: { x: number; y: number }, random: () => number): boolean {
  const n = g.tray[slot], lines = n === null ? undefined : place(g.board, PIECES[n], x, y, 1 + (n % 3));
  if (lines === undefined) return false;
  g.tray[slot] = null;
  g.put++;
  g.lines += lines;
  if (g.tray.every((n) => n === null)) deal(g, random);
  g.lost = !g.tray.some((n) => n !== null && places(g.board, PIECES[n]).length);
  return true;
}
/** A place that works, for the hint. */
export function anyPlace(g: Game): { slot: number; x: number; y: number } | undefined {
  for (const [slot, n] of g.tray.entries()) for (const { x, y } of n === null ? [] : places(g.board, PIECES[n])) return { slot, x, y };
}
