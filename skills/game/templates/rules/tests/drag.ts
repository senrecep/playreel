// What is shown under the finger is what happens on letting go. Run: node tests/drag.ts
import assert from 'node:assert/strict';
import { aim, anyPlace, canPlace, drop, makeBoard, newGame, PIECES, place, places } from '../src/drag.ts';
import { makeRng } from '../src/rng.ts';

const random = makeRng(3), WIDTH = 7, HEIGHT = 5;
let put = 0, refused = 0, pulled = 0, lines = 0, b = makeBoard(WIDTH, HEIGHT);
for (let i = 0; i < 20_000; i++) {
  const p = PIECES[Math.floor(random() * PIECES.length)], x = random() * (WIDTH + 4) - 2, y = random() * (HEIGHT + 4) - 2, before = [...b.cells];
  const spot = aim(b, p, x, y);
  assert.deepEqual(b.cells, before, 'looking changes nothing');
  const free = p.every(([dx, dy]) => before[(spot.y + dy) * WIDTH + spot.x + dx] === 0 && spot.x + dx >= 0 && spot.x + dx < WIDTH && spot.y + dy < HEIGHT && spot.y + dy >= 0);
  assert.equal(spot.fits, free, `drop ${i}: shown ${spot.fits}`);
  const done = place(b, p, spot.x, spot.y, 1 + (i % 5));
  assert.equal(done !== undefined, spot.fits, `drop ${i}: the picture said ${spot.fits}`);
  if (done === undefined) { refused++; assert.deepEqual(b.cells, before, 'a refused piece changes nothing'); } else {
    put++;
    lines += done;
    assert(Math.hypot(spot.x - x, spot.y - y) < 0.8, 'pulled in from too far');
    if (spot.x !== Math.round(x) || spot.y !== Math.round(y)) pulled++;
  }
  if (!PIECES.some((q) => places(b, q).length)) b = makeBoard(WIDTH, HEIGHT);
  if (i % 50 === 0) for (const q of PIECES) {
    let count = 0;
    for (let ty = -3; ty < HEIGHT + 3; ty++) for (let tx = -3; tx < WIDTH + 3; tx++) count += Number(canPlace(b, q, tx, ty));
    assert.equal(places(b, q).length, count, 'places() and canPlace() disagree');
  }
}
console.log(JSON.stringify({ put, refused, pulled, lines }));
assert(Math.min(put, refused, pulled, lines) > 100, 'one of the cases hardly came');

// A row and a column that meet are both counted, and nothing else goes.
const cross = makeBoard(3, 3);
cross.cells = [0, 2, 2, 2, 0, 3, 2, 3, 0];
assert.equal(place(cross, [[0, 0]], 0, 0, 1), 2);
assert.deepEqual(cross.cells, [0, 0, 0, 0, 0, 3, 0, 3, 0]);
assert(!aim(cross, [[0, 0]], NaN, NaN).fits && !aim(cross, [[0, 0]], 1e9, 0).fits, 'a finger that is nowhere');

// Whole rounds: each ends, never while something in the tray still fits, and never by the deal alone.
for (let seed = 1; seed <= 200; seed++) {
  const dice = makeRng(seed), g = newGame(dice, seed % 2 ? 8 : 4);
  for (let to = anyPlace(g); to; to = anyPlace(g)) {
    assert(!g.lost && !drop(g, to.slot, { ...to, fits: false }, dice), 'shown as no, and put down');
    assert(drop(g, to.slot, to, dice) && !drop(g, to.slot, { x: -1, y: 0, fits: true }, dice));
    assert(g.put < 1000, 'it does not end');
  }
  assert(g.lost);
  if (!g.tray.includes(null)) assert(!PIECES.some((p) => places(g.board, p).length), `seed ${seed}: three new pieces, and none fits`);
}
