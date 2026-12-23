// A box-pushing puzzle as an example: the board is data, a move is a pure function, and a search proves each level.
import { makeRng } from './rng.ts';
import { explore, pathTo } from './search.ts';

export type Move = 'L' | 'R' | 'U' | 'D';
export type PuzzleEvent = 'step' | 'push' | 'solved';
/** Everything that changes. `rng` belongs to it, or a player can undo and roll again. */
export interface State { player: number; boxes: number[]; moves: number; rng: number }
export interface Level { width: number; walls: boolean[]; goals: number[]; dead: boolean[]; start: State }

/** One number from 0 to 1. The generator lives in the state, so that undo, saves and copies carry it. */
export function draw(s: { rng: number }): number {
  const value = makeRng(s.rng)();
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  return value;
}

const by = (width: number, move: Move) => ({ L: -1, R: 1, U: -width, D: width })[move];
const MOVES: Move[] = ['L', 'R', 'U', 'D'];

/** `#` wall, `@` player, `$` box, `.` goal, `*` box on a goal, `+` player on a goal. The wall must close the level. */
export function parse(map: string, seed = 1): Level {
  const rows = map.split('\n').filter((r) => r.trim());
  const width = Math.max(...rows.map((r) => r.length));
  const cells = [...rows.map((r) => r.padEnd(width)).join('')];
  const find = (kinds: string) => [...cells.keys()].filter((i) => kinds.includes(cells[i]));
  const walls = cells.map((c) => c === '#'), goals = find('.*+'), boxes = find('$*'), players = find('@+');
  if (players.length !== 1 || !boxes.length || goals.length < boxes.length) throw new Error(`Level needs one player and a goal for each box:\n${map}`);
  const edge = (i: number) => i < width || i >= cells.length - width || i % width === 0 || i % width === width - 1;
  const inside = explore<number, Move>(players[0], String, (i) => (edge(i) ? [] : MOVES.map((m): [Move, number] => [m, i + by(width, m)]).filter(([, to]) => !walls[to])));
  if (inside.nodes.some((n) => edge(n.state))) throw new Error(`The wall has a hole:\n${map}`);
  return { width, walls, goals, dead: deadSquares(width, walls, goals), start: { player: players[0], boxes, moves: 0, rng: seed } };
}

/** Squares from which a box can never reach a goal. Found by pulling one box backwards from each goal. */
function deadSquares(width: number, walls: boolean[], goals: number[]): boolean[] {
  const dead = walls.map(() => true), queue = [...goals];
  for (const i of goals) dead[i] = false;
  for (const i of queue) {
    for (const m of MOVES) {
      const to = i + by(width, m), puller = to + by(width, m);
      if (walls[to] === false && walls[puller] === false && dead[to]) { dead[to] = false; queue.push(to); }
    }
  }
  return dead;
}

export const solved = (level: Level, s: State) => s.boxes.every((b) => level.goals.includes(b));

/** The only place that knows the rules. Returns nothing when the move is not possible. */
export function apply(level: Level, s: State, move: Move): { state: State; events: PuzzleEvent[] } | undefined {
  const step = by(level.width, move), to = s.player + step;
  if (level.walls[to]) return;
  const state = { ...s, player: to, moves: s.moves + 1 };
  if (!s.boxes.includes(to)) return { state, events: ['step'] };
  if (level.walls[to + step] || s.boxes.includes(to + step)) return;
  state.boxes = s.boxes.map((b) => (b === to ? to + step : b));
  return { state, events: solved(level, state) ? ['push', 'solved'] : ['push'] };
}

export type Answer = { answer: 'solved'; path: string; states: number } | { answer: 'unsolvable' | 'unknown'; states: number };

/** 'unknown' means the cap was reached. It proves nothing: make the level smaller. */
export function solve(level: Level, cap = 200_000): Answer {
  const next = (s: State) => MOVES.flatMap((m): [Move, State][] => {
    const state = apply(level, s, m)?.state;
    return state && !state.boxes.some((b) => level.dead[b]) ? [[m, state]] : [];
  });
  const key = (s: State) => `${s.player}|${s.boxes.toSorted((a, b) => a - b)}`; // Boxes are alike, so their order must not count.
  const { nodes, end } = explore(level.start, key, next, (s) => solved(level, s), cap);
  if (end === 'found') return { answer: 'solved', path: pathTo(nodes, nodes.length - 1).join(''), states: nodes.length };
  return { answer: end === 'all' ? 'unsolvable' : 'unknown', states: nodes.length };
}
