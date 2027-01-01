# A game that explains itself

Read this when players ask "what now?" or "why did I lose?", and before you write a page of instructions.

At every moment the picture answers three questions. Show ten screenshots of a round to somebody new, and ask him:

| The player asks | The answer stands | Part |
|---|---|---|
| Which one am I, which side is mine? | In the outline or the light of the figure, so that it holds without colour too | `seen.mjs` in `playreel:playtest` |
| What now? | In the world first. As a hint only when he is stuck | `hint.ts`, `hint-light.ts` |
| Why did I lose? | On the card at the end: one cause, one advice | `verdict.ts` |

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,puzzle,puzzle-levels,turns,hint*,verdict*}.ts src/ && cp "$R"/tests/{hint,verdict,duellist}.ts tests/ && node tests/hint.ts && node tests/verdict.ts
```

## Help for who is stuck

```ts
const HINTS: Hint<State>[] = [{ id: 'look', after: 20, fits: (s) => !s.lamp }, { id: 'lamp', after: 60, fits: (s) => !s.lamp }]; // a nudge, then the answer
stepHints(s.hints, HINTS, s, String(s.goals), STEP);   // in step() of sim.ts. `hints` in State begins as freshHints()
```

- The fourth value is the progress: goals, pieces, rooms. Never the place of the player: who runs in circles moves all the time.
- `fits` asks the state, so nobody is told to open a door that he has not found.
- The view calls `pointAt(where, words)` when `hints.now` changes. All goes dark but one thing: first the piece, then its place. `drag-page.ts` does it: "Drag and drop" in `puzzle.md`.
- Write the whole rule, not the half that holds now. One puzzle said only "turns left", and its player never learnt that from the other side it turns right.
  Test: tell somebody the solution. Each "stand over there" that you have to add is missing in the game.
- "Something is missing" says what, and where it is found, at the thing itself.
- A hit that does nothing must sound like it. After a few of them say how it is done.
- To find out whether people like an action, name it only once.

## A rule that nobody sees

Foes hear who runs, or wind makes the cold come faster. List each rule that no word, sign or sound tells, before any new feature.

Say it in one line when it has hit the player for the **second** time. The first time he has no question yet. `onSecond(met, 'noise')` is true exactly then. Keep `met` in the save, and call it only when the line can be shown.

## The card at the end

`verdict(round, faults, least)` takes the fault that cost the most, in one unit for all. Below `least` it says nothing, and the card says "That was close": advice that is not true is worse than none.
In `verdict-duel.ts`, `review` holds each turn against the best one from the same hand.

Prove it as `tests/verdict.ts` does, with players who have one known fault. In the duel of `turns.ts` the card named it in 94 of 100 lost rounds of one who never uses his shield, and in 96 of one who wastes energy.
They won 22 and 0 percent, the same player without a fault 79. In 22 percent of his own lost rounds he was still blamed.

## On the screen or in the world

| What | Where |
|---|---|
| Needed every second: health, shots left | On the figure or the thing in the hand, where the eye is already. Else in one corner |
| Where to go | In the world: light, smoke, an open door. When one goal is done, the next one lights up for a moment. Who follows an arrow does not look at the world |
| What a thing does, costs, lacks | At the thing, when he is near |
| What the other side does next | On the foe, with its number: "A foe that shows its next move" in `puzzle.md` |
| Score, time, tasks | Small on the screen, or in the menu |

## Three colours with a meaning

Write them into one table before the first prop is placed, and hold every new place against it. Decoration never wears them in the same place.

| Role | For example | The second sign, without colour |
|---|---|---|
| The way, "here" | Blue | A ring, a filled shape |
| Danger, "no" | Red | A cross |
| Reward | Yellow | It moves or glows |

Such a table, made late for a desert game, found a mistake: cloth beside a path wore the colour that means "dig here".

## Out of a door

Stand in every door, tunnel and lift as one comes out, at the height of the eyes. One line for each: what is seen first, and is it where he should go next? "Nothing" is allowed, when it is meant.
For open land `sights.ts` counts what is in view: `open-world.md`. Put the doors into its list.

## Patterns for a rule, as questions

- **Risk and reward:** what does he get at once for going closer, staying longer, taking one more?
- **What runs out:** what gets less by itself, and where is it filled again?
- **Two uses:** what else could the same thing have been spent on?
- **Announced:** what does he see before it happens, and what can he still do?
- **Turned round:** when is the strong thing the wrong one?
- **For good:** what can he not take back, and is he told before?

## Not tried

No stranger has played with these hints and this card. The seconds are starting values. No screen reader was run.
