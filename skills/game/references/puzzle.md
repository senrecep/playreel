# Puzzles with levels

Read this when each level has an answer: boxes, sliding tiles, match-3, logic grids. A script solves each level, because a share of games
won says nothing here. For cards go to "Cards and turns", for another game against an opponent to "Against the computer" at the end.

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
- Also try the lazy ways on every level: always the same move, each switch once from left to right, random moves. None may open it. How hard it is to **understand** no script says: before the release
  somebody who does not know the answer plays it. One puzzle passed every test and its first player did not solve it. It kept its answer and got better signs.
- Order levels by moves and states, then play them. The three examples need 3, 8 and 16 moves, and 5, 102 and 3,002 states.
- To make levels, play backwards from the solved board, or generate many and keep what the solver accepts. Store the seed.

## Hints

`nextMove(level, state)` in `hint-puzzle.ts` searches from where the player stands now. It gives the next move, or `'back'` when no way leads on: then the hint is to undo.
In 60 games that began with random moves the hints always led to the end. A search took up to 0.1 s, so ask once when the hint comes, not in each picture. When to show it: `clear.md`.

```bash
cp "$R"/src/{search,puzzle,puzzle-levels,hint,hint-puzzle}.ts src/ && cp "$R"/tests/hint.ts tests/ && node tests/hint.ts
```

## Drag and drop

For pieces on a grid, a bag, towers. `drag.ts` holds the rules of a small game, `drag-page.ts` its page in plain HTML.

```bash
cp "$R"/src/{drag,drag-page,hint,hint-light}.ts src/ && cp "$R"/tests/drag*.ts tests/ && node tests/drag.ts && npx playwright test drag
```

To play it, put this into `src/main.ts`: `import { createDrag } from './drag-page.ts'; import { reveal } from './loading.ts'; createDrag(document.body, Date.now()); reveal(false);`

- **One function:** `canPlace` is the rule. `aim` turns the place of the finger into a cell and asks it. The picture draws that `spot`, and letting go uses the same one.
- **The finger hides the piece**, so it floats 2 cells higher. Then the last row needs room below the board: put the tray there.
- **Pull in:** a place that fits within 0.8 of a cell is taken.
- **A call, a lost window:** the piece goes back to its slot. It never falls where it was.
- **Upright and on its side:** the tray stands below or beside, by CSS alone. The rules count in cells, so the phone can be turned in the middle of a round. Tried at 390x844, 744x340 and 1440x900 in Chromium, not on a real phone.
- **With keys:** a number takes a piece, the arrows move it, Space puts it down.
- No menu, save or replay: for those move the state into `sim.ts`.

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

## Cards and turns

For a duel with a deck, a hand and energy, or any game in which two sides act one after the other.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,puzzle,turns,verdict-duel,verdict}.ts src/ && cp "$R"/tests/{turns,duellist}.ts tests/ && node tests/turns.ts
```

Rules and a test, without a page to play. `CARDS` and `RULES` in `turns.ts` are the example. `apply(state, move)` works as above: a move is the place of a card in the hand, or `'end'`. `moves(state)` lists what is allowed, for the buttons and for a bot.

- **Before and instead:** `foresee(state, move)` says what a card will change (health, guard, energy, cards drawn) and `why(state, move)` gives the code for why not: `over`, `card`, `plays`, `energy`. There is nothing to foresee for `'end'`, which would show the other hand. What a foe will do stands in `next`, see below. Add fields by name only: a diff of two states gives away the deck.
- **Order:** the effects of a card run from left to right and stop when somebody is beaten. The view shows `events` one by one in that order.
- **It must end.** Two shields could go on for ever, so after turn 30 each turn costs health, one more every time. Two free cards that draw each other could too, so a side plays at most 10 cards in a turn.
- **A card that draws** goes to the used cards after its effects. Before them, it could draw itself.
- **Undo** gives back the deck and the generator, so the same moves bring the same cards. But the player has seen them: after a draw or a shuffle, empty the history.
- **The computer** must not read the order of the deck, which stands in the state.
- **What a card is worth:** the test gives both sides random decks of 12, plays random moves and prints how often a deck won, counted once for each copy of a card. 10,000 duels gave 0.44 (`study`) to 0.57 (`smash`), at most 175 moves each, in 5 seconds.
  Random players waste cards that need a plan, so read a low number as a question. Then let your own bot play in place of `pick`.
- **Who begins** won 58 percent. With 6 guard for the other side on its first turn it is 53.

### A foe that shows its next move

`deal([deck, []], seed, FOE)` gives the other side a table of moves in place of cards. `state.next` names what it will do when the turn ends, and `threat(state)` the health that this costs with the guard of now: draw both above its head. After `'end'` the foe acts, and the player is next again.

- **To read it must pay.** Two players who choose equally well, one sees the sign and one reckons with the mean: 80 against 49 percent of 500 duels. The same foe with 30 health instead of 100: 100 against 98, so there the sign is only decoration. `tests/turns.ts` holds the difference above 15 points. Run it after each change of `FOE`.
- Moves that differ much make the sign worth reading: one heavy hit, one light one, one turn of guard.
- The card that says why the duel was lost: `clear.md`. Not there: several foes, a plan over several turns, a page to play.

## Against the computer

For chess, checkers, four in a row. A chess game with three levels was built this way from the web template and tested.

- **Rules:** take a tested package if there is one, for chess `chess.js` in `tool-list.md` of `playreel:playreel`. Prove the rules with known counts:
  from the start of a chess game there are 20, 400, 8,902 and 197,281 ways to play 1, 2, 3 and 4 half-moves.
- **State:** keep the legal moves in the state. The page then needs no rules, and a test can press any of them.
- **The computer:** alpha-beta search, and at its end only captures, about 70 lines. Search one first move per step of `sim.ts`, so that the page
  stays alive. Stop at a depth and never at a time, or the same seed no longer gives the same game.
- **Speed:** the public `moves()` of chess.js gives about 10,000 positions per second. Its private `_moves`, `_makeMove` and `_undoMove` were over 50 times
  faster. They can change with every version, so pin it.
- **Levels:** depth, and a little seeded noise on the value of a move. Reaction time means nothing here. Let easy play against random moves and each
  level against the next, and print the slowest step. That shows the order of the levels, not how strong they are against people.
- **Board:** 64 HTML buttons work with keyboard and screen readers, and need no Phaser. Keep `harness.ts` and call `harness.tick(delta)` from
  `requestAnimationFrame`. `tests/play.spec.ts` and `tests/live.mjs` look for a `canvas`, so change those
  lines to `#game > *`.
- **Pieces:** `@iconify-json/lucide` has six chess pieces. They are outlines with open ends, so put a filled shape below them.
