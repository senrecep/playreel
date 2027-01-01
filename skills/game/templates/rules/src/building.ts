// Building on a grid: what may stand where, what falls when its support is gone, who makes what, and which workshop holds up the others.

export type Good = 'wood' | 'stone' | 'plank' | 'tool';
export type Goods = Partial<Record<Good, number>>;
/** `hangs`: how many cells to the side of what carries it a piece may still stand. `works`: takes goods out of the store, and after these seconds gives others back. */
export interface Kind { cost: Goods; hangs: number; works?: { seconds: number; takes?: Goods; gives: Goods } }
/** Starting values. Put your own here: tests/building.ts plays them. */
export const KINDS: Record<string, Kind> = {
  pillar: { cost: { stone: 2 }, hangs: 0 },
  floor: { cost: { plank: 2 }, hangs: 2 },
  woodcutter: { cost: { plank: 4 }, hangs: 1, works: { seconds: 4, gives: { wood: 2 } } },
  quarry: { cost: { plank: 6 }, hangs: 0, works: { seconds: 5, gives: { stone: 1 } } },
  sawmill: { cost: { wood: 6, stone: 2 }, hangs: 1, works: { seconds: 3, takes: { wood: 2 }, gives: { plank: 1 } } },
  smith: { cost: { plank: 6, stone: 6 }, hangs: 0, works: { seconds: 8, takes: { plank: 1, stone: 2 }, gives: { tool: 1 } } },
};
/** The ground in cells, and how much of each good the store holds. */
export const SITE = { width: 6, depth: 3, height: 5, room: 60 };

export interface Block { kind: string; x: number; y: number; z: number; /** Seconds until the work is done, 0 at rest. */ left: number }
/** Seconds of all workshops of one kind: at work, without room for what they make, and without this good. */
export interface Spent { busy: number; full: number; lacks: Goods }
/** Plain data, so it goes into a save as it is. `saved` is put aside for the next building: no workshop touches it. */
export interface Town { blocks: Block[]; stock: Record<Good, number>; saved: Goods; spent: Record<string, Spent> }
export const createTown = (stock: Goods = {}): Town => ({ blocks: [], stock: { wood: 0, stone: 0, plank: 0, tool: 0, ...stock }, saved: {}, spent: {} });

const name = (x: number, y: number, z: number) => `${x},${y},${z}`;
const list = (goods: Goods = {}) => Object.entries(goods) as [Good, number][];

/** All that stands, with the cells to the side on its best way from the ground. What is not in it falls. */
export function held(blocks: Block[]): Map<string, number> {
  const at = new Map(blocks.map((b) => [name(b.x, b.y, b.z), b])), steps = new Map<string, number>();
  let now = blocks.filter((b) => b.y === 0);
  for (let far = 0; now.length; far++) { // First all that hangs 0 cells out, then 1, and so on. So the first way found is the best one.
    const beside: Block[] = [];
    for (const { kind, x, y, z } of now) {
      if (steps.has(name(x, y, z)) || far > KINDS[kind].hangs) continue;
      steps.set(name(x, y, z), far);
      now.push(...[at.get(name(x, y + 1, z))].filter((b) => !!b));
      beside.push(...[at.get(name(x + 1, y, z)), at.get(name(x - 1, y, z)), at.get(name(x, y, z + 1)), at.get(name(x, y, z - 1))].filter((b) => !!b));
    }
    now = beside;
  }
  return steps;
}

export type Refused = 'outside' | 'taken' | 'nothing holds it' | 'too dear';
/** Why this cannot be built here, or nothing when it can. Ask it for the shadow under the finger too. */
export function refused(town: Town, kind: string, x: number, y: number, z: number): Refused | undefined {
  if (![x, y, z].every(Number.isInteger) || Math.min(x, y, z) < 0 || x >= SITE.width || y >= SITE.height || z >= SITE.depth) return 'outside'; // Half a cell is none.
  if (town.blocks.some((b) => b.x === x && b.y === y && b.z === z)) return 'taken';
  if (!held([...town.blocks, { kind, x, y, z, left: 0 }]).has(name(x, y, z))) return 'nothing holds it';
  if (list(KINDS[kind].cost).some(([good, n]) => town.stock[good] < n)) return 'too dear';
}

export function place(town: Town, kind: string, x: number, y: number, z: number): Refused | undefined {
  const why = refused(town, kind, x, y, z);
  if (why) return why;
  for (const [good, n] of list(KINDS[kind].cost)) town.stock[good] -= n;
  town.blocks.push({ kind, x, y, z, left: 0 });
}

/** Takes one piece away. Returns what lost its hold and is gone too, for the view to let fall. */
export function strike(town: Town, x: number, y: number, z: number): Block[] {
  const rest = town.blocks.filter((b) => b.x !== x || b.y !== y || b.z !== z), stands = held(rest), falls = (b: Block) => !stands.has(name(b.x, b.y, b.z));
  town.blocks = rest.filter((b) => !falls(b));
  return rest.filter(falls);
}

/** One step of all workshops. They share one store, carrying takes no time, and the oldest takes first. */
export function work({ blocks, stock, saved, spent: all }: Town, dt: number): void {
  for (const b of blocks) {
    const { works } = KINDS[b.kind];
    if (!works) continue;
    const spent = (all[b.kind] ??= { busy: 0, full: 0, lacks: {} });
    if (!b.left) {
      const lack = list(works.takes).filter(([good, n]) => stock[good] < n + (saved[good] ?? 0));
      if (lack.length) { for (const [good] of lack) spent.lacks[good] = (spent.lacks[good] ?? 0) + dt; continue; }
      for (const [good, n] of list(works.takes)) stock[good] -= n;
      b.left = works.seconds;
    }
    const ready = b.left <= dt + 1e-9; // Whoever is ready keeps the goods until the store has room.
    if (ready && list(works.gives).some(([good, n]) => stock[good] + n > SITE.room)) { spent.full += dt; continue; }
    spent.busy += dt;
    b.left = ready ? 0 : b.left - dt;
    if (!ready) continue;
    for (const [good, n] of list(works.gives)) stock[good] += n;
  }
}

/** The workshop of which one more brings the most of this good. Who waits for something is not the cause, so it goes on to who makes that. Reads `town.spent` of the last minute or so. */
export function bottleneck(town: Town, good: Good): string {
  for (const asked = new Set<Good>(); ;) {
    asked.add(good);
    const kind = Object.keys(KINDS).find((k) => KINDS[k].works?.gives[good]);
    if (!kind) return good; // Nobody can make it: it has to be found or bought.
    const spent = town.spent[kind];
    if (!spent) return kind; // There is none yet.
    const [most] = list(spent.lacks).sort((a, b) => b[1] - a[1]);
    if (!most || most[1] < spent.busy * 0.05 || asked.has(most[0])) return kind;
    good = most[0];
  }
}
