# Puzzles with levels

Read this when each level has an answer: boxes, sliding tiles, match-3, logic grids. A script solves each level, because a share of games
won says nothing here.

```bash
R="<this skill>/templates/rules"   # an example with boxes to push, three levels and the solver
cp "$R"/src/{search,puzzle,puzzle-levels}.ts src/ && cp "$R"/tests/puzzle.ts tests/ && node tests/puzzle.ts
```

Replace the rules in `puzzle.ts` with yours and keep the shape. `tests/puzzle.ts` takes the place of `tests/bot.ts`. `tests/replay.ts` prints
`time` and `score`, so change that line if your state has neither.

## Rules

- One pure function: `apply(level, state, move)` returns a new state and its events, or nothing when the move is not allowed.
  The view animates the events and refuses input while they play.
- Undo keeps the whole state: board, counters and the number inside the seeded generator. Without that number, undo is a free new roll.
- Offer restart too. This is the core of `step()` in `sim.ts`, with `history` and `level` as fields of the class:

```ts
if (input.undo) s.board = this.history.pop() ?? s.board;
else if (input.restart) { s.board = this.level.start; this.history = []; }
else if (input.move) {
  const done = apply(this.level, s.board, input.move);
  if (!done) return;
  this.history.push(s.board);
  s.board = done.state;
  this.events.push(...done.events);
  if (done.events.includes('solved')) s.phase = 'won';
}
```

## Levels

- `solve()` has three answers: solved, unsolvable, unknown. Unknown means that it stopped at 200,000 states, and it proves nothing.
  Make the level smaller, or skip more states that cannot win. Sort the boxes in the key of a state, or equal boards count twice.
- Skip squares from which a box can never reach a goal. Measured on level 2: 102 states instead of 194.
- Order levels by moves and states, then play them. The three examples need 3, 8 and 16 moves, and 5, 102 and 3,002 states.
- To make levels, play backwards from the solved board, or generate many and keep what the solver accepts. Store the seed.

## Other kinds

- Match-3: fill without a ready match, then try each swap of neighbours. On 8x8, 10,000 fills with 5 colours always had a move, on average 19.
  With 6 colours it was 14. Boards run dry later in play, so look again after each move and shuffle the same pieces when none is left.
- Logic grids and words: search for a second solution. There must be none.
- Sliding tiles: half of all arrangements have no answer. If this says false, swap any two numbered tiles. It agreed with a full search on
  all 404,664 arrangements of 2x2, 3x2, 2x3, 3x3 and 4x2.

```ts
/** `tiles` row by row, 0 is the empty cell. The goal is 1, 2, 3 and so on, with the empty cell last. */
function solvable(tiles: number[], width: number): boolean {
  const n = tiles.filter((t) => t > 0);
  const swaps = n.reduce((sum, t, i) => sum + n.slice(i + 1).filter((u) => u < t).length, 0);
  const rowFromBottom = tiles.length / width - Math.floor(tiles.indexOf(0) / width);
  return width % 2 ? swaps % 2 === 0 : (swaps + rowFromBottom) % 2 === 1;
}
```

Check: keep a level that cannot be solved in the test, so that you know the solver can say no. Then press its moves as real keys in Playwright.
