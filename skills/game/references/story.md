# Stories, choices and saves

Read this for a game told through lines and choices, and for the saves of any game.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,story,story-text}.ts src/ && cp "$R"/tests/story.ts tests/ && node tests/story.ts
```

## The story is data

`story-text.ts` shows the format. Each line has exactly one of `choices`, `next` and `end`:

```ts
{ text: 'Give him your coin', to: 'paid', if: { var: 'coin', op: '>=', value: 1 }, add: { coin: -1, trust: 2 } },
```

- `take()` changes the variables when the player chooses. Never do it when a line is drawn, or a reload counts it twice.
- `checkStory()` names the line for each problem: a missing target, an unknown variable, a line or an ending that nobody can reach, all choices
  hidden, no way to any ending. It prints the shortest way to each ending. In my first draft it found an ending that needed too much trust.
- Give counters a limit. Otherwise the search stops at 200,000 states and says unknown.

## Text on screen

Wrap the full line first, then show its letters. Otherwise a word starts on one line and jumps to the next. In Phaser, with `seconds` since
the choice:

```ts
const lines = this.line.getWrappedText(full).join('\n');
this.line.setText(lines.slice(0, Math.floor(seconds * 40)));
```

In HTML use two spans and give the second one `visibility: hidden`. The first press shows the whole line, the second goes on. Skipping stops at
each choice. Leave 30 percent free width for translations (starting value).

## Scenes that play once

A player who runs and turns the mouse misses a scene that a tester, standing still, sees in full.

- Start it when it is in view, or take the camera for that time and say how to skip. Test it with a script that keeps running and turning.
- Count it as seen when it was in the picture, not when it began. After a reload in the middle it starts again.
- Give a way to watch it again, for example from the menu. This also makes it testable.

## One line at the right moment

A rule that the player cannot see is told once, when it has hit him for the second time. "A rule that nobody sees" in `clear.md`.

## Saves

`src/saves.ts` is in every web game. The harness keeps the running round with it, see `starter.md`. For a story
of its own kind, or several slots:

```ts
const saves = createSaves<Place>({
  key: 'bridge.auto', version: 1, upgrades: {},
  valid: (d): d is Place => d?.node in STORY.nodes && typeof d.vars?.trust === 'number',
});
const sim = new Sim(1), loaded = saves.load();
if ('data' in loaded) sim.state.place = loaded.data;
```

- Save after a choice or at another safe moment, not in each frame. Save plain data and the number inside the seeded generator, no engine objects.
- `load()` falls back to the save before the last one. Tell the player when `from` is `backup`, `broken`, `newer` or `blocked`.
- `save()` returns false when nothing is kept, for example in a frame that blocks storage. The game must still work.
- A save that cannot be read is moved to the key with `.broken` at the end before a new one replaces it. A repaired release can read it there.
- When somebody reports a fault, ask for the save and play on from it before you explain anything. Three complaints of one player had a single cause: his round was already finished, and every test began at the start.
- `changed()` says that another tab has saved since. Then load instead of saving, or the older tab wins.
- When the shape changes, raise `version` and add the step: `upgrades: { 1: (d) => ({ ...d, vars: { ...d.vars, coin: 0 } }) }`.
- Before each release write some tens of rounds with the version that is online, at all sorts of places, and open them in the new one: is the player in the same place, and can he walk away from it? A changed wall
  may now stand where he stood, and no check of the shape sees that. It may also stand before what he put there, such as his tent. Only rounds of a minute with random keys found that, 13,000 that were written place by place did not: take both.
- The harness asks the browser once to keep the save (`navigator.storage.persist`), and it may refuse. Safari deletes what a page stored after about seven days of use without a visit (its post of 2020, not tested here).
  So a game longer than one sitting needs "Save to a file" and "Load a file" in the menu. The same save on every device needs a server: `cloudflare.md`.
- Godot, not run here: JSON gives back every number as float, so use `int()`. Never load a player's save as `.tres`, because it can run code.

## Long texts

For more than about 50 lines, write in ink: `npm i inkjs@2.4.1`, the text in `src/story.ink`, then `cp "$R"/ink/ink.ts tests/ && node tests/ink.ts`.
It compiles, plays 500 random games, fails on a loose end or a knot that nobody reached, and writes `src/story.json`. The game loads only that
file, with `import { Story } from 'inkjs'`. Save with `story.state.ToJson()` and load with `story.state.LoadJson(text)`.

Check in Playwright: choose, reload, and expect the same line. Cut the saved text in half: after two saves `load()` gives the backup.
