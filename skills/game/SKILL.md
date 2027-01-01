---
name: game
description: Build a browser game, 2D with Phaser 4 or 3D with three.js, that is played by a script, tested and shipped as one HTML file, or make an existing web game look better and run faster. Use for "make a game", platformer, first-person shooter, shooting range, tower defence, puzzle, arcade, web game or game jam requests, for "it looks like plastic", "make it realistic", "add rain", "it is slow" or "it stutters", and to put a web game online with saves, scores or rooms for several players. For desktop or mobile engines use playreel:godot.
---

# Web game

For a game that exists already read `references/existing-game.md` first, and keep its renderer, its loop and its build. This page is for a new one.

You get a playable game early and prove each step by playing it. The template already holds a small complete game, its
tests and a build. Replace its rules, not its structure.

## Start

```
cp -R "<this skill>/templates/web/." my-game && cd my-game
npm install
npx playwright install chromium
npm run bot && npm run play
```

Both must pass before you change anything. For 3D, then also:

```
npm rm phaser && npm install -E three@0.187.0 && npm install -D -E @types/three@0.187.0
cp "<this skill>/templates/three/main.ts" "<this skill>/templates/parts/effects.ts" "<this skill>/templates/parts/hud.ts" src/
```

Add `@dimforge/rapier3d-compat@0.21.0` only when bodies fall, roll or push each other freely. The pages under "More detail"
for a film, a place, the eyes of the player or a hero seen from behind say what to copy over this. Read the one that fits before you plan.

| File | Holds |
|---|---|
| `src/sim.ts` | The rules. No engine, no page, no clock |
| `src/tuning.ts` | Every number a designer would change |
| `src/budget.ts` | What a picture and the download may cost. `tests/budget.spec.ts` holds the game to it |
| `src/main.ts` | The view: draws the state and plays effects |
| `src/input.ts`, `src/touch.ts` | Keyboard and touch, turned into one neutral input |
| `src/harness.ts` | Fixed steps, pause, the saved round, and `window.__GAME__` for tests |
| `src/steps.ts` | Draws the picture between two steps, so nothing trembles on a screen of 75 to 144 pictures a second |
| `src/menu.ts`, `src/settings.ts` | The pause menu and its settings. The list of keys comes from `ACTIONS` in `input.ts` |
| `src/text.ts` | Every word the player reads. For another language translate this file and `index.html` |
| `src/sound.ts` | A volume for each channel, with placeholder tones |
| `src/saves.ts` | Saves that survive a full storage, a broken file and an update |
| `src/loading.ts` | The bar of the loading screen, which is in `index.html` |
| `src/update.ts` | Offers a new version while an old one is open. Only in `npm run release` |
| `src/panel.ts` | Sliders for every number in `tuning.ts`, opened with the T key. A release build leaves it out |
| `src/replay.ts` | Records a round as a seed, the inputs and the number changes |
| `tests/bot.ts` | Plays 100 seeded games without a browser |
| `tests/play.spec.ts` | Plays the real page and saves screenshots |
| `tests/shell.spec.ts` | Menu, words, two fingers, two tabs, settings and round after a reload, a start that fails |
| `tests/replay.ts` | Plays a saved round again without a browser: `npm run replay -- round.json` |
| `tests/live.mjs` | Plays the built file with real keys and a real clock: `npm run live -- ArrowRight` |

A scene that no template holds: "A scene of your own" in `references/parts.md`. A game that was not made with these templates: `references/existing-game.md`.

## The budget

Speed is agreed before the first line and laid out from the first scene. Ask for the five numbers in "The budget" of `brief.md` in `playreel:playreel`, or take its defaults and say so. Write them into `src/budget.ts`.
`npm run play` then fails when a picture has too many draws or triangles, when a shader is made during play, and with `PLAYREEL_BUILD=1` when the page is too large. Time shows only on a real card: `scripts/measure.mjs start --limit 11`.
An average hides the one picture that stands still at the first shot. Add a `scenario()` just before each new thing to `FIRST` in that test: "First find out what is slow" in `fast.md`.

| Lay out from the start | Leave until a measurement asks for it |
|---|---|
| Things that repeat are instances, with one group for each place, so that three.js can leave out what is behind you | Culling written by hand |
| Large models have a near and a far shape | Far things as flat cards |
| The loop makes no new objects: vectors and lists are made once and used again | A pool for things that come three times a second |
| Few lamps with shadows, and the number of lights never changes. Places are made from numbers or load one after the other | Baked light, smaller formats |

What to do when a number is broken, and what each cure gave: `references/fast.md`.

## Order of work

Before you build, show three lines filled in with your best guess, even when the person brings a finished design: "The player should feel *this*", "Not in this game: three things", and the one question that the first version answers.
If you write a brief, put them in it, so that one yes covers both. Otherwise go on, and change them when the person objects. Measure later wishes against them.

1. **Rules first.** Write `sim.ts` for the smallest version that can be won and lost. Draw circles and boxes. The rows marked Rules and Camera
   in `references/feel.md` belong here, before anybody judges the core.
2. **Bot.** Teach `tests/bot.ts` to play it. Run `npm run bot` and read the wins, the losses and the length.
   Fix the balance in `tuning.ts`. Then let the bot decide from the state of 18 steps ago, a reaction time of 300 ms. Give it only what the player has: a key is down or up and never half.
   If both live equally long, the difficulty is only decoration. If the fast one dies at the first danger, the start is unfair.
   `happened` counts how often each entry of `EVENTS` in `sim.ts` came. The bot fails for one that never does, because players would not see it either.
3. **Play it in the page.** Run `npm run play`, then open the pictures in `shots/`, the burst as a contact sheet (`playreel:playtest`).
4. **Show the person the grey version.** Ask whether the core action is worth keeping. Changing it later costs more.
   Give an address that stays still while you work: `npm run stable`, see `references/ship.md`.
   Let them press T, move the sliders and send you "Copy changes". A round that went wrong comes back with "Save replay".
5. **Art and sound, one at a time**, from `playreel:assets`. Look at each one in the game before you add the next.
6. **Feel.** The rest of `references/feel.md`.
7. **Screens.** Title and end. The menu, the settings, the saved round and the loading screen are already there: `references/starter.md` says what to change with your rules. "No interface" is a wish for the picture during play, so keep the
   menu. Check 390x844, 744x340 (a phone on its side with the bars of the browser) and 1440x900.
8. **Build and ship.** `npm run typecheck && npm run build`, then `PLAYREEL_BUILD=1 npm run play` against the build.
   In PowerShell: `$env:PLAYREEL_BUILD=1; npm run play; Remove-Item Env:PLAYREEL_BUILD`.
   Run `npm run live` for the real speed. Read `references/ship.md`.

When two rules collide: safety and saves, controls, readability, steady rhythm, look, extras.

## Rules the tests depend on

- `sim.ts` never calls `Math.random()`, `Date.now()`, the engine or the DOM. The seeded generator is in `rng.ts`.
- The rules advance in steps of 1/60 s. The view may use real time for effects, never for rules.
- What makes time pass faster, such as sleep, runs more steps or moves every counter by the same hours: hunger, fire, weather. Test that they agree afterwards.
- The view reads the state and never changes it. Things that happened arrive through `sim.events`.
- Draw from `harness.shown`, decide from `sim.state`. Rewrite `between()` in `sim.ts` together with your `State`: "Even on every screen" in `references/feel.md`.
- `window.__GAME__` exists only with `?test=1`, in the dev server or in a `playtest` build. A release build does not contain it.
- When you add a mechanic, add a `scenario()` that starts right before it, and a test that reaches it with real keys.

## Finished means

- The bot and play tests pass, the budget holds, and the page logs no errors.
- Held keys change the state, winning and losing can both be reached, and restart works.
- You opened the title, play, win and lose pictures and saw nothing cut off, overlapping or missing.
- The production build passed the same play test.
- The person has played it. Say that sound and fun still need their judgement.

## More detail

| When | Read |
|---|---|
| The kind of game is known and the plan is not: two questions, two things to look at, where to start | `references/genres.md` |
| Writing Phaser code. Phaser 3 habits break here | `references/phaser.md` |
| Writing three.js code, physics or models | `references/three.md` |
| It should look like a film: low sun, haze, speed | `references/cinematic.md` |
| It should look like a photograph, or a 3D game needs a frame budget. What a view costs: `scripts/measure.mjs`, and what it is made of: `--list 20` | `references/photoreal.md` |
| "Make it realistic", or it looks like plastic: the rule for every technique, and eighteen with cost and usual failure | `references/techniques.md`, and their code: `references/techniques-code.md` |
| Any word for a picture or its speed, from normal map to suspension: where it is explained | `references/words.md` |
| One technique or part for a game that was not made with these templates | `references/existing-game.md` |
| Mountains, forest, meadow, a lake: a place that runs | `references/landscape.md` |
| A car race with rivals, clouds with a body, light that bounces, car paint, carbon, a wet road, spray | `references/race.md` |
| Golden hour, sunset, blue hour, stars and moon | `references/evening.md` |
| A car, mud with tyre marks, puddles, spray, hazy distance | `references/offroad.md` |
| A city, a night, wet ground, many lamps, rooms behind windows, water on the lens | `references/night-street.md` |
| A hall by torchlight, many lamps with shadows, a walking crowd or army, fire that gives light | `references/dungeon.md` |
| "It is slow", it stutters, it takes long to open, the laptop gets hot: what to measure, and twelve words from frustum culling to procedural generation | `references/fast.md` |
| A scene that no template holds. One of `templates/parts/` alone: a 2D camera with a dead zone, many lamps with few lights, a person made by code, rain rings, wet lens, planar or traced mirror, motion blur, a falling body, a cape or a flag, a clip of the game | `references/parts.md` |
| Many different houses from a few pieces, a street, a town. Dark outlines, a drawn look, large pixels | `references/kit.md` |
| Open land to walk or ride through: where places, hills and rest go, what is in view on a way, far from zero | `references/open-world.md` |
| Rain (`templates/parts/rain.ts`), snow, fog, night, another hour of the day | `references/weather.md` |
| A figure that walks and hops, a camera behind it, a thumb stick, a gamepad | `references/third-person.md` |
| Through the eyes of the player: a walk, aiming, a shooting range | `references/first-person.md` |
| Hands and a gun in view, recoil, the sound of a shot | `references/gun-in-view.md` |
| Enemies that see, hear and shoot, what light and stance give away, weapon numbers, enemy AI that grows: a table of states, a behaviour tree or GOAP | `references/enemies.md` |
| Enemies that find their way around walls | "Around walls" in `references/enemies.md` |
| Swords, fists, parry and dodge, one big foe in an arena, areas that warn before they hurt, a sound that tells its place | `references/combat.md` |
| Waves, tower defence, arena survival, money. One against hundreds | `references/waves.md` |
| Building on a grid, what falls when its support is gone, workshops and the one that is too few | `references/building.md` |
| Something stays after a round: money, levels, a shop, tasks, the next goal. The same round for everybody today, and a ghost of the best one | `references/progress.md` |
| Puzzle with levels, sliding tiles, match-3 | `references/puzzle.md` |
| Cards, a deck, turns with energy, a foe that shows its next move | "Cards and turns" in `references/puzzle.md` |
| Pieces dragged with a finger onto a grid | "Drag and drop" in `references/puzzle.md` |
| Chess, checkers or another board game against the computer | "Against the computer" in `references/puzzle.md` |
| A surface that is cleaned, scraped, painted or shovelled free | `references/wipe.md` |
| A ball or anything thrown: where it will come down | `references/ball.md` |
| A platform game to start from (`templates/platform2d/`), keys and doors, tile maps. A way the player must find, a climb, open ground in 3D | `references/levels.md` |
| The player gets stuck in a wall or a hole | "When somebody is stuck" in `references/levels.md` |
| Story with choices, and saves for any game | `references/story.md` |
| People, dwarfs or animals in the game | `characters.md` in `playreel:assets` |
| The player steers with their body in front of a camera | `references/body-control.md` |
| The game works but feels flat, or it should be good on a phone | `references/feel.md` |
| "What now?", "why did I lose?": hints only for who is stuck, a light on one thing, the card at the end, colours with a meaning | `references/clear.md` |
| Menu, settings, sound channels, saved round, loading screen, words in another language | `references/starter.md` |
| Many or large files: what loads first, what comes later, a bar that outlives a broken one | "Files that come later" in `references/starter.md` |
| The game has grown: invisible walls, soles that do not touch, long ways with nothing to see, a rewrite, keys in the repository | "Checks for a game that has grown" in `references/starter.md` |
| Building, sharing, updates, playing from another device, a claude.ai artifact, itch.io, desktop or phone | `references/ship.md` |
| A public link without a server of your own, saves on every device, scores, playing together | `references/cloudflare.md` |
| Two or more at the same time: a lobby, a password, rounds, invitations, friends in one world | `references/online.md` |
| Accounts by passkey or mail code, a save that goes along, feedback that is sent, a content rule, a privacy page, rude names | `references/accounts.md` |
| The moment before it goes online there: the steps, and traps with files, trust, saves and personal data | `references/cloudflare-publish.md` |
| None of these covers it: smoke, thousands of particles, paths over several floors, another engine or package | `more-tools.md` in `playreel:playreel` |
