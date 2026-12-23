// Checks jumps, doors, pace and generated maps. Run: node tests/levels.ts
import assert from 'node:assert/strict';
import { finish, JUMP, measureJump, pace, rooms, type Room } from '../src/levels.ts';
import { generate, longestWay, toTiled } from '../src/maps.ts';
import { makeRng } from '../src/rng.ts';

const { height, reach } = measureJump(), tiles = (n: number) => +(n / JUMP.tile).toFixed(2);
console.log(JSON.stringify({ height, tiles: tiles(height), reach: Object.fromEntries([-2, -1, 0, 1].map((r) => [`${r} tiles`, tiles(reach(r * JUMP.tile))])) }));

const LEVEL = [
  '                 ',
  '         #  E    ',
  '@   ##      ###  ',
  '###    ###       ',
];
const needs = [0.5, 0.6, 0.7, 0.8, 0.9, 1].find((share) => finish(LEVEL, share).ok);
console.log(JSON.stringify({ neededShare: needs }));
assert(needs && needs <= 0.7, 'the way to the exit needs a jump that is too hard');
const free = Math.floor((reach(0) * 0.97) / JUMP.tile); // The widest gap in whole tiles that a perfect jump still makes.
const hard = [`@ ${' '.repeat(free)} E`, `##${' '.repeat(free)}##`];
assert(finish(hard, 1).ok && !finish(hard, 0.7).ok, 'a gap at the limit must not pass');

const HOUSE: Record<string, Room> = {
  hall: { type: 'teach', tension: 0.1, exits: [{ to: 'yard' }, { to: 'vault', needs: 'red' }] },
  yard: { type: 'fight', tension: 0.6, keys: ['red'], exits: [{ to: 'hall' }] },
  vault: { type: 'rest', tension: 0.2, exits: [{ to: 'hall' }, { to: 'roof' }] },
  roof: { type: 'climax', tension: 0.9, exits: [] },
};
const way = rooms(HOUSE, 'hall', 'roof');
console.log(JSON.stringify(way));
assert(way.answer === 'solved' && !way.traps.length && !way.unreached.length);
assert.deepEqual(pace(HOUSE, ['hall', ...way.path]), []);

// These must fail: a key behind its own door, a drop with no way back, and one key for two doors.
const behind = structuredClone(HOUSE);
behind.yard.keys = [];
behind.vault.keys = ['red'];
assert.equal(rooms(behind, 'hall', 'roof').answer, 'unsolvable');
const drop = { ...HOUSE, yard: { ...HOUSE.yard, exits: [...HOUSE.yard.exits, { to: 'well' }] }, well: { exits: [] } };
assert.deepEqual(rooms(drop, 'hall', 'roof').traps, ['yard > well']);
const waste: Record<string, Room> = {
  hall: { keys: ['red'], exits: [{ to: 'store', needs: 'red', spend: true }, { to: 'roof', needs: 'red', spend: true }] },
  store: { exits: [{ to: 'hall' }] },
  roof: { exits: [] },
};
assert.deepEqual(rooms(waste, 'hall', 'roof').traps, ['store', 'store > hall']);

// Generated maps: most of them look right and cannot be used, so the search decides.
const EXAMPLE = [
  '################',
  '#....###########',
  '#....###......##',
  '#.............##',
  '#....###......##',
  '###.####......##',
  '###.######.#####',
  '###.######.#####',
  '##.....###.#####',
  '##.........#####',
  '##.....#########',
  '################',
];
const kept: number[] = [];
for (let seed = 1; seed <= 100; seed++) {
  const map = generate(EXAMPLE, 24, 14, makeRng(seed));
  if (!map) continue;
  const trip = longestWay(map, '.');
  if (trip.share < 0.8 || trip.steps < 24) continue;
  if (!kept.length) {
    console.log(`seed ${seed}: ${JSON.stringify(trip)}\n${map.join('\n')}`);
    assert.deepEqual(map, generate(EXAMPLE, 24, 14, makeRng(seed)));
    assert.equal(toTiled(map, '.#', 32, 'tiles.png').layers[0].data?.length, 24 * 14);
  }
  kept.push(seed);
}
console.log(JSON.stringify({ seeds: 100, kept: kept.length }));
assert(kept.length > 0);
