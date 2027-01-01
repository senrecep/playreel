// Checks what falls, that the shadow and the rule agree, and that the bottleneck is the real one. Run: node tests/building.ts
import assert from 'node:assert/strict';
import { bottleneck, createTown, held, KINDS, place, refused, SITE, strike, work, type Block, type Good, type Town } from '../src/building.ts';
import { makeRng } from '../src/rng.ts';

const rich = () => createTown({ wood: 1e6, stone: 1e6, plank: 1e6 }), kinds = Object.keys(KINDS), shops = kinds.filter((k) => KINDS[k].works);
const names = (blocks: Block[]) => blocks.map((b) => `${b.kind} ${b.x},${b.y},${b.z}`).sort();

// A bridge by hand: two pillars, five floors. The middle hangs 2 cells out, and that is the most.
const bridge = rich();
for (const [kind, x, y] of [['pillar', 0, 0], ['pillar', 0, 1], ['pillar', 4, 0], ['pillar', 4, 1], ['floor', 0, 2], ['floor', 1, 2], ['floor', 2, 2], ['floor', 4, 2], ['floor', 3, 2], ['woodcutter', 3, 3]] as const) assert.equal(place(bridge, kind, x, y, 0), undefined);
for (const [kind, x, y, z, why] of [['floor', 2, 2, 1, 'nothing holds it'], ['smith', 1, 3, 0, 'nothing holds it'], ['floor', 1, 2, 0, 'taken'], ['floor', 6, 0, 0, 'outside'], ['floor', 0.5, 0, 1, 'outside'], ['floor', NaN, 0, 1, 'outside']] as const) assert.equal(refused(bridge, kind, x, y, z), why);
assert.equal(refused(createTown(), 'floor', 0, 0, 0), 'too dear');
assert.deepEqual(names(strike(bridge, 4, 0, 0)), ['floor 3,2,0', 'floor 4,2,0', 'pillar 4,1,0', 'woodcutter 3,3,0'], 'one blow to the foot of the right pillar');

/** The slow and sure answer: every pair of pieces again and again, until nothing changes. */
function stands(blocks: Block[]): string[] {
  const best = new Map(blocks.map((b) => [b, b.y ? Infinity : 0]));
  for (let changed = true; changed;) {
    changed = false;
    for (const b of blocks) for (const a of blocks) {
      const side = Math.abs(a.x - b.x) + Math.abs(a.z - b.z), far = best.get(a)! + side;
      if (side + b.y - a.y === 1 && side < 2 && a.y <= b.y && far <= KINDS[b.kind].hangs && far < best.get(b)!) { best.set(b, far); changed = true; }
    }
  }
  return names(blocks.filter((b) => best.get(b)! < Infinity));
}
const random = makeRng(3), pick = <T>(of: T[]) => of[Math.floor(random() * of.length)], any = (size: number) => Math.floor(random() * (size + 1));
let fell = 0;
for (let round = 0; round < 60; round++) {
  const town = rich();
  for (let i = 0; i < 250; i++) {
    const kind = pick(kinds), at = [any(SITE.width), any(SITE.height), any(SITE.depth)] as const;
    assert.equal(refused(town, kind, ...at), place(town, kind, ...at), 'shadow and rule differ');
  }
  assert.equal(held(town.blocks).size, town.blocks.length, 'something was built in the air');
  const other = structuredClone(town), blows = Array.from({ length: 4 }, () => pick(town.blocks));
  for (const b of blows) {
    const left = town.blocks.filter((o) => o.x !== b.x || o.y !== b.y || o.z !== b.z);
    fell += strike(town, b.x, b.y, b.z).length;
    assert.deepEqual(names(town.blocks), stands(left), `after the blow to ${names([b])}`);
  }
  for (const b of blows.reverse()) strike(other, b.x, b.y, b.z);
  assert.deepEqual(names(town.blocks), names(other.blocks), 'the order of the blows changes what stands');
}
assert(fell > 100, `only ${fell} pieces fell`);

const run = (town: Town, seconds: number) => { for (let t = 0; t < seconds; t += 0.25) work(town, 0.25); return town; };
/** Tools in ten minutes with so many of each workshop, after two minutes to fill the store, and what the rule calls too few. */
function made(counts: Record<string, number>): { tools: number; says: string } {
  const blocks = Object.entries(counts).flatMap(([kind, n]) => Array.from({ length: n }, (_, x) => ({ kind, x, y: 0, z: 0, left: 0 }))), town = run({ ...createTown(), blocks }, 120);
  let tools = 0;
  town.spent = {};
  for (let i = 0; i < 10; i++) { town.stock.tool = 0; tools += run(town, 60).stock.tool; }
  return { tools, says: bottleneck(town, 'tool') };
}
// Is the named workshop the right one? The sure way is to build one more of each and count.
let smith = 0;
for (let round = 0; round < 40; round++) {
  const counts = Object.fromEntries(shops.map((k) => [k, 1 + any(3)])), { tools, says } = made(counts);
  const more = Object.fromEntries(shops.map((k) => [k, made({ ...counts, [k]: counts[k] + 1 }).tools - tools])), best = Math.max(...Object.values(more));
  assert(more[says] >= best - 1, `${JSON.stringify(counts)}: one more ${says} is not the best of ${JSON.stringify(more)}`);
  if (more.smith >= best - 1) smith++;
}
assert(smith < 20, 'this says nothing');

/** Builds in an empty town what `next` asks for, and returns the seconds until 200 tools are made. */
function player(next: (town: Town, built: number) => string, saves = true): number {
  const town = createTown({ plank: 16, stone: 4, wood: 6 }), { width, depth, height } = SITE;
  let tools = 0, kind = '', built = 0, t = 0;
  for (; tools < 200 && t < 3600; t += 10) {
    kind ||= next(town, built);
    if (saves) town.saved = KINDS[kind].cost;
    for (let i = 0; i < width * depth * height && kind; i++) if (!place(town, kind, i % width, Math.floor(i / width / depth), Math.floor(i / width) % depth)) { built++; town.spent = {}; kind = ''; }
    tools += run(town, 10).stock.tool;
    town.stock.tool = 0;
  }
  return t;
}
/** What is too few, but first whoever makes what that workshop takes or still costs. Without this it spent its last planks on a smith. */
function clever(town: Town): string {
  for (let kind = bottleneck(town, 'tool'), asked = new Set<string>(); ;) {
    asked.add(kind);
    const { cost, works } = KINDS[kind], needs = [...Object.keys(works!.takes ?? {}), ...Object.keys(cost).filter((good) => town.stock[good as Good] < cost[good as Good]!)] as Good[];
    const maker = needs.map((good) => shops.find((k) => KINDS[k].works!.gives[good])!).find((k) => !asked.has(k) && !town.blocks.some((b) => b.kind === k));
    if (!maker) return kind;
    kind = maker;
  }
}
const asks = player(clever), turns = player((_, built) => shops[built % shops.length]), eaten = player(clever, false);
console.log(JSON.stringify({ fell, smithIsRight: smith, of: 40, seconds: { asks, turns, eaten } }));
assert(asks < turns && asks < eaten, 'who asks for the bottleneck is no quicker');

const half = run({ ...createTown(), blocks: [{ kind: 'quarry', x: 0, y: 0, z: 0, left: 0 }] }, 7);
assert.deepEqual(run(JSON.parse(JSON.stringify(half)), 600), run(half, 600), 'a save changes the work');
assert(half.stock.stone === SITE.room && half.spent.quarry.full > 250, 'a full store must stop the work');
const crowd = run({ ...createTown({ stone: SITE.room - 3 }), blocks: Array.from({ length: 6 }, (_, x) => ({ kind: 'quarry', x, y: 0, z: 0, left: 0 })) }, 30);
assert.equal(crowd.stock.stone, SITE.room, 'six that are ready at once put more into the store than it holds');
