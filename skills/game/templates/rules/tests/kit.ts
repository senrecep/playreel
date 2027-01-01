// Looks for open seams in the corners that the card gets, for a roof edge with a gap, and for walls that look inwards. Run: node tests/kit.ts
import assert from 'node:assert/strict';
import { assemble, BAY, FLOOR, makePlans, merge, PLANS, type Piece, type Plan } from '../src/kit.ts';
import { makeRng } from '../src/rng.ts';

/** Edges that only one triangle has: there the sky shines through. Two that meet run along it in opposite directions. Only the ground may be open. */
function open(pieces: Piece[]): string[] {
  const { position, index } = merge(pieces, 0), low = new Float32Array(position), edges = new Map<string, number>();
  const corner = (i: number) => [...low.slice(i * 3, i * 3 + 3)].map((v) => v + 0).join();
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = corner(index[t + k]), b = corner(index[t + (k + 1) % 3]), [key, way] = a < b ? [`${a} ${b}`, 1] : [`${b} ${a}`, -1];
    edges.set(key, (edges.get(key) ?? 0) + way);
  }
  return [...edges].filter(([key, n]) => n && !key.split(' ').every((c) => c.split(',')[1] === '0')).map(([key]) => key);
}
/** What the faces enclose, from their three coordinates and where they look. Negative when they look inwards. */
function volume(pieces: Piece[]): number {
  const { position: p, index } = merge(pieces, 0), at = (t: number, k: number, axis: number) => p[index[t + k] * 3 + axis];
  let sum = 0;
  for (let t = 0; t < index.length; t += 3) for (const [x, y, z] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) sum += at(t, 0, x) * (at(t, 1, y) * at(t, 2, z) - at(t, 1, z) * at(t, 2, y)) / 6;
  return sum;
}

const random = makeRng(1), town = makePlans(makeRng(2), 40), some = Array.from({ length: 60 }, (_, i): Plan => ({ // and 60 that nobody drew
  name: `random ${i}`, windows: random(), wall: 0, rows: [...Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => Math.floor(random() * 4)).join('')), '1000'],
}));
for (const plan of [...PLANS, ...town, ...some]) {
  const pieces = assemble(plan, makeRng(7)), bays = plan.rows.join('').split('').reduce((sum, n) => sum + (Number(n) || 0), 0) * BAY * BAY * FLOOR;
  assert.deepEqual(open(pieces), [], `${plan.name}: a seam is open`);
  const shell = volume(pieces.filter((p) => ['wall', 'window', 'door', 'roof'].includes(p.kind)));
  assert(shell > bays * 0.95 && shell < bays * 1.1, `${plan.name}: ${shell} cubic metres, and the bays have ${bays}`);
  const doors = pieces.filter((p) => p.kind === 'door');
  assert(doors.length === 1 && !pieces.some((p) => p.x === doors[0].x && p.z > doors[0].z), `${plan.name}: one door, and it opens to the street`);
  // The roof edge runs round without a gap: every 10 cm along it, outside and inside of the wall, something stands there.
  const rim = pieces.filter((p) => p.kind === 'edge' || p.kind === 'cap'), here = (x: number, y: number, z: number) => rim.some((p) => {
    const far = [Math.abs(x - p.x), Math.abs(z - p.z)], [along, across] = p.turn % 2 ? far.reverse() : far;
    return p.y === y && (p.kind === 'cap' ? Math.max(...far) <= 0.28 : along <= BAY / 2 && across <= 0.15);
  });
  for (const e of rim.filter((p) => p.kind === 'edge')) for (let s = -BAY / 2 - 0.14; s <= BAY / 2 + 0.14; s += 0.1) for (const out of [-0.14, 0.14]) {
    assert(here(e.x + (e.turn % 2 ? out : s), e.y, e.z + (e.turn % 2 ? s : out)), `${plan.name}: the roof edge has a gap at ${s}`);
  }
}
assert.equal(new Set(PLANS.map((p) => JSON.stringify(p.rows))).size, 6);
const rng = makeRng(3), streets = town.map((plan) => assemble(plan, rng));
assert.equal(new Set(streets.map((pieces) => JSON.stringify(pieces))).size, 40, 'no two houses of the town are the same');

// The test must see a missing piece and one that is 1 mm off.
const house = assemble(PLANS[1], makeRng(7));
for (const kind of ['wall', 'window', 'door', 'roof']) {
  const i = house.findIndex((p) => p.kind === kind);
  assert(open(house.toSpliced(i, 1)).length >= 3, `nobody notices that a ${kind} is missing`);
  assert(open(house.with(i, { ...house[i], x: house[i].x + 0.001 })).length > 0, `nobody notices a ${kind} 1 mm off`);
}
const count = (many: Piece[][]) => many.reduce((sum, p) => sum + merge(p, 0).index.length / 3, 0), all = PLANS.map((plan) => assemble(plan, makeRng(7)));
console.log(JSON.stringify({ pieces: all.map((p) => p.length), triangles: count(all), town: count(streets) }));
