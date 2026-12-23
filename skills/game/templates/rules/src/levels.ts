// Checks that a level can be finished: the jump as it really is, platforms, keys and doors, and the pace.
import { explore, pathTo, trapped } from './search.ts';
import { STEP } from './sim.ts';

export const JUMP = { tile: 48, run: 240, up: 420, gravity: 980 };
export interface Mover { x: number; y: number; vx: number; vy: number }

/** One step of a body, y down. The game must move the player with this same function, or the numbers below are not true. */
export function move(b: Mover, run: number, jump: boolean): void {
  b.vx = run * JUMP.run;
  if (jump) b.vy = -JUMP.up;
  b.vy += JUMP.gravity * STEP;
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;
}

/** Plays one full jump and returns the height, and how far it gets when it lands `rise` pixels higher (or lower, below zero). */
export function measureJump(): { height: number; reach: (rise: number) => number } {
  const b: Mover = { x: 0, y: 0, vx: 0, vy: 0 }, falling: Mover[] = [];
  let height = 0;
  for (let i = 0; i < 600; i++) {
    move(b, 1, i === 0);
    height = Math.max(height, -b.y);
    if (b.vy > 0) falling.push({ ...b });
  }
  return { height, reach: (rise) => (rise > height ? 0 : falling.filter((p) => -p.y >= rise).at(-1)?.x ?? 0) };
}

/** Text map: `#` ground, `@` start, `E` exit. Can the exit be reached with this share of the measured reach? */
export function finish(rows: string[], share: number): { ok: boolean; path: number[][] } {
  const { reach, height } = measureJump();
  const solid = (x: number, y: number) => rows[y]?.[x] === '#';
  const spots = rows.flatMap((row, y) => [...row].flatMap((_, x) => (!solid(x, y) && solid(x, y + 1) ? [[x, y]] : [])));
  const find = (c: string) => { const y = rows.findIndex((r) => r.includes(c)); return [rows[y].indexOf(c), y]; };
  // shortcut: walls and ceilings in the way of a jump are not seen, so let the bot play each level too.
  const next = ([x, y]: number[]) => spots.filter(([tx, ty]) => {
    const across = Math.abs(tx - x), rise = (y - ty) * JUMP.tile, gap = Math.max(0, across - 1) * JUMP.tile;
    return (across === 1 && ty >= y) || (rise <= height * share && gap <= reach(rise) * share);
  }).map((to): [number[], number[]] => [to, to]);
  const exit = String(find('E'));
  const { nodes, end } = explore(find('@'), String, next, (s) => String(s) === exit);
  return { ok: end === 'found', path: end === 'found' ? pathTo(nodes, nodes.length - 1) : [] };
}

/** An exit goes one way. Write a normal door twice, with the same `door` name. `spend` uses the key up. */
export interface Exit { to: string; needs?: string; door?: string; spend?: boolean }
export interface Room { exits: Exit[]; keys?: string[]; type?: 'teach' | 'fight' | 'rest' | 'climax'; tension?: number }
interface Trip { room: string; keys: string[]; open: string[] }

/** Searches over room, keys and opened doors together. A search over rooms alone says yes to a key behind its own door. */
export function rooms(map: Record<string, Room>, start: string, exit: string) {
  for (const [name, r] of Object.entries(map)) for (const e of r.exits) if (!map[e.to]) throw new Error(`${name} leads to ${e.to}, which does not exist`);
  const enter = (t: Trip): Trip => ({ ...t, keys: [...new Set([...t.keys, ...(map[t.room].keys ?? []).map((k, i) => `${k}@${t.room}${i}`)])].sort() });
  const next = (t: Trip) => map[t.room].exits.flatMap((e): [string, Trip][] => {
    const door = e.door ?? `${t.room}>${e.to}`;
    let open = t.open;
    if (e.needs && !open.includes(`${e.needs}:${door}`)) {
      const held = t.keys.filter((k) => k.startsWith(`${e.needs}@`)).length - open.filter((d) => d.startsWith(`${e.needs}:`)).length;
      if (held <= 0) return [];
      if (e.spend) open = [...open, `${e.needs}:${door}`].sort();
    }
    return [[e.to, enter({ room: e.to, keys: t.keys, open })]];
  });
  const { nodes, end } = explore(enter({ room: start, keys: [], open: [] }), (t) => JSON.stringify(t), next);
  const won = nodes.findIndex((n) => n.state.room === exit);
  return {
    answer: won >= 0 ? 'solved' : end === 'all' ? 'unsolvable' : 'unknown',
    path: won >= 0 ? pathTo(nodes, won) : [],
    unreached: Object.keys(map).filter((name) => !nodes.some((n) => n.state.room === name)),
    /** Ways into a place without a way out: a drop, or a key spent on the wrong door. */
    traps: end === 'all' ? trapped(nodes, (t) => t.room === exit).map((i) => pathTo(nodes, i).join(' > ')) : [],
  };
}

/** Looks at the rooms in the order of the shortest way. */
export function pace(map: Record<string, Room>, order: string[]): string[] {
  const list = order.map((name) => map[name]), hot = list.map((r) => (r.tension ?? 0) >= 0.7);
  return [
    ...(list[0].type === 'teach' ? [] : ['the first room does not teach']),
    ...hot.flatMap((h, i) => (h && hot[i + 1] && hot[i + 2] ? [`three hard rooms in a row from ${order[i]}`] : [])),
    ...list.flatMap((r, i) => (r.type === 'climax' && list[i - 1]?.type !== 'rest' ? [`no rest before ${order[i]}`] : [])),
  ];
}
