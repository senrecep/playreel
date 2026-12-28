// Checks what is in view on a way through a land whose answer can be worked out by hand. Run: node tests/sights.ts
import assert from 'node:assert/strict';
import { around, sights, sizeFrom, tell, type Place } from '../src/sights.ts';

// A wall of 20 m across the land, 100 m ahead, with a gap from x = -10 to 10. The way goes straight through it, 1 m in a second.
const wall = (x: number, z: number) => (Math.abs(z + 100) < 1 && Math.abs(x) > 10 ? 20 : 0);
const WAY: [number, number][] = [[0, 0], [0, -200]];
const PLACES: Place[] = [
  { name: 'gate', x: 0, z: -190, tall: 10, wide: 10 },      // through the gap from the first second
  { name: 'hut', x: 60, z: -160, tall: 6, wide: 6 },        // the wall hides it until the line of sight goes through the gap at its far side: 60 (101 - s) = 10 (160 - s), so s = 89.2
  { name: 'tower', x: 100, z: -250, tall: 60, wide: 8 },    // over the wall from far away: its top sinks under the edge when 58.4 / (250 - s) = 18.4 / (99 - s), so s = 29.5. Then it comes back in the gap
  { name: 'cellar', x: -150, z: -150, tall: 1, wide: 3 },   // behind the wall, then too far to the side
];
const seen = sights(wall, PLACES, WAY, { speed: 1 });
console.log(tell(seen));
const of = (name: string) => seen.places.find((p) => p.name === name)!;
assert.equal(of('gate').first, 0);
assert(Math.abs(of('hut').first - 89.2) < 1, `the hut comes out at ${of('hut').first} s`);
assert.deepEqual(seen.empty, { from: 189, to: 200 }); // past the gate
assert.equal(of('cellar').first, -1, 'nobody can see the cellar');
assert.deepEqual(seen.longest, { from: of('hut').first, to: 200 });
assert.deepEqual(seen.lines[0].fresh, ['gate', 'tower']);
assert.deepEqual([25, 35, 60, 75, 85, 95].map((t) => seen.lines[t / 5].seen.includes('tower')), [true, false, false, false, true, true]);
assert.deepEqual(seen.lines.flatMap((l) => l.back), ['tower']);
assert.equal(Math.round(of('hut').nearest), 60);
// Without the wall there is nothing left to come: all that can be seen is seen at once.
assert.equal(sights(() => 0, PLACES.slice(0, 2), WAY, { speed: 1 }).places[1].first, 0);

// From 1.6 m, 100 m before a sharp ridge of 10 m, the line of sight passes 300 m away at 1.6 + 8.4 * 3 = 26.8 m. Of a tower of 30 m the last 3.2 are seen.
const ridge = (x: number) => Math.max(0, 10 - Math.abs(x - 100));
const px = 540 / Math.tan((55 * Math.PI) / 360) / 300, tower: Place = { name: 'tower', x: 300, z: 0, tall: 30, wide: 5 };
assert(Math.abs(sizeFrom(ridge, 0, 1.6, 0, tower) / px - Math.sqrt(3.2 * 5)) < 0.3, `${sizeFrom(ridge, 0, 1.6, 0, tower)}`);
assert.equal(sizeFrom(ridge, 0, 1.6, 0, { ...tower, tall: 26 }), 0);
// A peak is the land itself: its own slope does not hide it.
assert(sizeFrom((x) => Math.max(0, 100 - Math.abs(x - 500)), 0, 1.6, 0, { name: 'peak', x: 500, z: 0, tall: 40, wide: 80, land: true }) > 50);
// From the hut one sees the gate and the tower, but not the cellar, which is too small so far away. From a hole one sees nothing.
assert.deepEqual(around(wall, PLACES).hut, ['gate', 'tower']);
assert.deepEqual(around((x, z) => (Math.hypot(x - 60, z + 160) < 4 ? -9 : 0), PLACES.slice(0, 2)).hut, []);
// The haze ends the view.
assert.equal(sights(() => 0, [PLACES[0]], WAY, { speed: 1, far: 100 }).places[0].first, 90);

// The edge of the picture follows the camera. Straight ahead over flat ground, at 1 m/s, a hut 60 m aside and 160 m on leaves it at atan(tan(fov / 2) * aspect).
const leaves = (trip: object) => sights(() => 0, [PLACES[1]], WAY, { speed: 1, ...trip }).places[0].seconds; // in view from the start until 160 - s = 60 / (tan(fov / 2) * aspect)
const edge = (fov: number, aspect: number) => 160 - 60 / (Math.tan((fov * Math.PI) / 360) * aspect);
assert(Math.abs(leaves({}) - edge(55, 16 / 9)) <= 1.5, `${leaves({})}`);
assert(Math.abs(leaves({ fov: 75 }) - edge(75, 16 / 9)) <= 1.5, `${leaves({ fov: 75 })}`);
assert.equal(leaves({ fov: 70, aspect: 390 / 844 }), 0); // an upright phone: 17.9 degrees, and the hut stands at 20.6 from the start
assert.equal(leaves({ fov: 70, aspect: 390 / 844, sides: 180 }), 201); // all round
// A mark seen from everywhere is not one of the others.
assert.deepEqual(around(() => 0, [...PLACES.slice(0, 2), { name: 'peak', x: 0, z: -400, tall: 90, wide: 90, land: true }]), { gate: ['hut'], hut: ['gate'] });
// What cannot be walked says so.
assert.throws(() => sights(() => 0, PLACES, [[0, 0]], { speed: 1 }), /two points/);
assert.throws(() => sights(() => 0, PLACES, WAY, { speed: 0 }), /speed above 0/);
