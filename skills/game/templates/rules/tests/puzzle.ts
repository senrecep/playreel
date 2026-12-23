// Proves every level and the undo. In a puzzle game this replaces the wins and losses of tests/bot.ts. Run: node tests/puzzle.ts
import assert from 'node:assert/strict';
import { LEVELS } from '../src/puzzle-levels.ts';
import { apply, draw, parse, solve, solved, type Move, type State } from '../src/puzzle.ts';
import { makeRng } from '../src/rng.ts';

for (const [i, map] of LEVELS.entries()) {
  const level = parse(map), result = solve(level);
  console.log(JSON.stringify({ level: i + 1, ...result, moves: 'path' in result ? result.path.length : undefined }));
  assert(result.answer === 'solved', `level ${i + 1} is ${result.answer}`);
  const end = [...result.path].reduce((s, m) => apply(level, s, m as Move)!.state, level.start);
  assert(solved(level, end), 'the path of the solver must win by the rules of the game');
}

// The solver itself: a box in a corner is unsolvable, and a cap that is too small is 'unknown', not 'unsolvable'.
assert.equal(solve(parse('#####\n#$ .#\n#@  #\n#####')).answer, 'unsolvable');
assert.equal(solve(parse(LEVELS[2]), 50).answer, 'unknown');

// 1,000 random moves, each with one roll of the generator, then undo all of them.
const random = makeRng(7), level = parse(LEVELS[1]);
const history: State[] = [], written: string[] = [];
let state = level.start;
for (let i = 0; i < 1000; i++) {
  history.push(state);
  written.push(JSON.stringify(state));
  state = structuredClone(apply(level, state, 'LRUD'[Math.floor(random() * 4)] as Move)?.state ?? state);
  draw(state);
}
while (history.length) assert.equal(JSON.stringify(history.pop()), written.pop(), 'undo must give back the whole state, with the generator');

const rolls = { rng: 7 }, plain = makeRng(7);
for (let i = 0; i < 100; i++) assert.equal(draw(rolls), plain(), 'draw() must give the numbers of rng.ts');
