# Money, levels, things to buy and tasks

Read this when something must stay after a round is over: money, experience, an upgrade, a new car, a list of tasks. It fits any kind of game, because
the game only says what happened. For money inside one round of tower defence read `waves.md`.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/progress.ts src/ && cp "$R"/tests/progress.ts tests/ && node tests/progress.ts
```

## One table

`PLAN` in `progress.ts` holds every number: what an event pays, where each level begins, what is for sale, which tasks there are. Replace it, and the players in the test with it.

| Function | Does |
|---|---|
| `happened(plan, p, event)` | Pays, counts, finishes tasks. Returns the new progress and `news`: a task or a level |
| `forSale(plan, p)`, `buy(plan, p, id)` | The shop now. `buy` returns nothing when it is not for sale or too dear |
| `nearest(plan, p)` | The goal closest to done, with `have` and `need`, for one line on the screen |
| `forecast(plan, perMinute, minutes, wish)` | In which minute a player gets what. `wish` picks what he saves for |
| `problems(plan, forecast, most)` | An `id` that stands twice, levels out of order, what is never reached, and where nothing is bought for more than `most` minutes |

The words for the player stand in `text.ts` under the same names. A menu for the shop and a bag for things are not included.

## Where it lives

**Under a key of its own, never in `Saved` of `sim.ts`.** That is the running round: "New game" writes a fresh one over it, and the money would be gone.

```ts
const saves = createSaves<Progress>({ key: `progress:${location.pathname}`, version: 1, upgrades: {}, valid: isProgress });
const loaded = saves.load();
let progress = 'data' in loaded ? loaded.data : fresh();
// in the loop of the view, where it reads the events
for (const event of sim.events.splice(0)) { feedback(event); if (!testMode) progress = happened(PLAN, progress, event).progress; }
```

- Save after a purchase, after `news`, at the end of a round, on `pagehide` and when `visibilitychange` finds the page hidden, not in each frame. Tell the player when `from` is `backup`, `broken`, `newer` or `blocked`: "Saves" in `story.md`.
- Two tabs: when `saves.changed()` is true, load again before you buy or save. Else the older tab takes a purchase back.
  Loading drops what this tab earned since its last save, so the save on hiding must not be left out.
- The rules get what is owned once, when the round begins, and keep it in `State`. If they look into the shop while they run, a replay plays another game.
- `testMode` comes from `harness.ts`. A replay there sends all events again and would pay twice.
- An update may add items and tasks freely. A new task whose number is already passed is paid with the next event. Never give an old `id` to another thing. A new field needs a step in `upgrades`.

## What the forecast tells

The example, with the cheapest thing bought first:

| Player | Parcels, islands, crashes per minute | First item | Last item |
|---|---|---|---|
| Beginner | 3, 0.5, 1.5 | Minute 1 | 34 |
| Balanced | 4, 0.7, 0.5 | 1 | 23 |
| Only the way to the dearest item, then the rest | 5, 0.2, 0.5 | 2 | 20 |

- The rates are guesses until the bot or a person has played. Count `sim.events` over ten rounds and put the numbers in.
- Give the first item within the first minutes, and let the gaps grow slowly. The limits in the test, 40 minutes and 20 without a purchase, are starting values.
- When one way is much faster than all others, everybody will take it. Make it dearer, or give the others something it lacks.

The test also plays each of the three 100 times with 2,000 events in random order: everything is reached, no money below 0. It opens a save from before there were tasks.

## The round of the day, and a ghost

For short rounds. Everybody gets the same one today, and the best round of this player runs beside him. No server.

```bash
cp "$R"/src/daily.ts src/ && cp "$R"/tests/daily.ts tests/ && node tests/daily.ts
```

```ts
// main.ts, in place of `const sim = ...`
const day = new Date().toISOString().slice(0, 10);   // the day of UTC is the same everywhere
const saves = createSaves<Best>({ key: `daily:${location.pathname}`, version: 1, upgrades: {}, valid: (b): b is Best => !!b?.round });
const begin = () => { const kept = saves.load(); return createDaily(day, 'data' in kept ? kept.data : undefined); };
let daily = begin();
const sim = new Sim(daily.seed), read = createInput();
const readAll = () => {   // for createHarness, in place of createInput()
  const input = read();
  if (input.start && sim.state.phase !== 'playing') { daily = begin(); sim.reset(daily.seed); }   // the first round, the next one, and "Start again"
  daily.step(input, sim.state);
  return input;
};
// in the loop: draw daily.ghost?.() pale. At the event that ends the round:
const best = daily.best(sim.state);
if (best) saves.save(best);
```

- A ghost is no film but a seed and the inputs, played again by the same rules. 46 seconds of a bot that turns all the time took 31 KB, 6 seconds of a calm one 0.4 KB.
- **After an update** with other rules or numbers the old inputs give another round. So `createDaily` plays the saved one to its end first, and drops it when it does not reach its own score.
- **After a reload** the harness goes on in the middle of a round. That round is not kept, because its beginning is missing, and it has no ghost.
- "Save replay" of the panel is right only for the first round after loading: it does not know of the new seed.
- What is better stands in `beats`. A list with others needs a server that plays the inputs again: `cloudflare.md`.

Tested in Node with the rules of the starter, and these lines once in its page in Chromium: after a wait on the title, after a reload, and on from a save.
