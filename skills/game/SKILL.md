---
name: game
description: Build a browser game, 2D with Phaser 4 or 3D with three.js, that is played by a script, tested and shipped as one HTML file. Use for "make a game", platformer, first-person shooter, shooting range, tower defence, puzzle, arcade, web game or game jam requests, and to put a web game online with saves, scores or rooms for several players. For desktop or mobile engines use playreel:godot.
---

# Web game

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

Add `@dimforge/rapier3d-compat@0.21.0` only when bodies fall, roll or push each other freely. If the game should look like a film,
run both commands above first, then follow `references/cinematic.md`. Its `main.ts` replaces the plain 3D view.
If it should look like a photograph, read `references/photoreal.md` before you plan.
For a game through the eyes of the player read `references/first-person.md`. It says when to copy the files of `templates/first-person`.
For a hero seen from behind read `references/third-person.md`.

| File | Holds |
|---|---|
| `src/sim.ts` | The rules. No engine, no page, no clock |
| `src/tuning.ts` | Every number a designer would change |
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

## Order of work

1. **Rules first.** Write `sim.ts` for the smallest version that can be won and lost. Draw circles and boxes. The rows marked Rules and Camera
   in `references/feel.md` belong here, before anybody judges the core.
2. **Bot.** Teach `tests/bot.ts` to play it. Run `npm run bot` and read the wins, the losses and the length.
   Fix the balance in `tuning.ts`. Then let the bot decide from the state of 18 steps ago, a reaction time of 300 ms.
   If both live equally long, the difficulty is only decoration. If the fast one dies at the first danger, the start is unfair.
   `happened` counts how often each entry of `EVENTS` in `sim.ts` came. The bot fails for one that never does, because players would not see it either.
3. **Play it in the page.** Run `npm run play`, then open the pictures in `shots/`, the burst as a contact sheet (`playreel:playtest`).
4. **Show the person the grey version.** Ask whether the core action is worth keeping. Changing it later costs more.
   Give an address that stays still while you work: `npm run stable`, see `references/ship.md`.
   Let them press T, move the sliders and send you "Copy changes". A round that went wrong comes back with "Save replay".
5. **Art and sound, one at a time**, from `playreel:assets`. Look at each one in the game before you add the next.
6. **Feel.** The rest of `references/feel.md`.
7. **Screens.** Title and end. The menu, the settings, the saved round and the loading screen are already there: "What the template already has" in
   `references/parts.md` says what to change with your rules. "No interface" is a wish for the picture during play, so keep the
   menu. Check 390x844, 744x340 (a phone on its side with the bars of the browser) and 1440x900.
8. **Build and ship.** `npm run typecheck && npm run build`, then `PLAYREEL_BUILD=1 npm run play` against the build.
   In PowerShell: `$env:PLAYREEL_BUILD=1; npm run play; Remove-Item Env:PLAYREEL_BUILD`.
   Run `npm run live` for the real speed. Read `references/ship.md`.

When two rules collide: safety and saves, controls, readability, steady rhythm, look, extras. Speed work beyond the budget waits for a measurement.

## Rules the tests depend on

- `sim.ts` never calls `Math.random()`, `Date.now()`, the engine or the DOM. The seeded generator is in `rng.ts`.
- The rules advance in steps of 1/60 s. The view may use real time for effects, never for rules.
- What makes time pass faster, such as sleep, runs more steps or moves every counter by the same hours: hunger, fire, weather. Test that they agree afterwards.
- The view reads the state and never changes it. Things that happened arrive through `sim.events`.
- Draw from `harness.shown`, decide from `sim.state`. Rewrite `between()` in `sim.ts` together with your `State`: "Even on every screen" in `references/feel.md`.
- `window.__GAME__` exists only with `?test=1`, in the dev server or in a `playtest` build. A release build does not contain it.
- When you add a mechanic, add a `scenario()` that starts right before it, and a test that reaches it with real keys.

## Finished means

- The bot and play tests pass, and the page logs no errors.
- Held keys change the state, winning and losing can both be reached, and restart works.
- You opened the title, play, win and lose pictures and saw nothing cut off, overlapping or missing.
- The production build passed the same play test.
- The person has played it. Say that sound and fun still need their judgement.

## More detail

| When | Read |
|---|---|
| Writing Phaser code. Phaser 3 habits break here | `references/phaser.md` |
| Writing three.js code, physics or models | `references/three.md` |
| It should look like a film: low sun, haze, speed | `references/cinematic.md` |
| It should look like a photograph, or a 3D game needs a frame budget. What a view costs: `scripts/measure.mjs` | `references/photoreal.md` |
| "Make it realistic", or it looks like plastic: techniques by name, with code, cost and usual failure | `references/techniques.md` |
| Mountains, forest, meadow, a lake: ten techniques by name, and a place that runs | `references/landscape.md` |
| A car race with rivals, clouds with a body, light that bounces, a wet road, spray | `references/race.md` |
| Golden hour, sunset, blue hour, stars and moon | `references/evening.md` |
| A car, mud with tyre marks, puddles, spray, hazy distance | `references/offroad.md` |
| A city, a night, wet ground, many lamps, rooms behind windows, water on the lens | `references/night-street.md` |
| A hall by torchlight, many lamps with shadows, a walking crowd or army, fire that gives light | `references/dungeon.md` |
| "It is slow", it stutters, it takes long to open, the laptop gets hot: what to measure, and twelve words from frustum culling to procedural generation | `references/fast.md` |
| One of `templates/parts/` alone: a person made by code, rain rings, wet lens, planar or traced mirror, motion blur, fewer pixels on a slow machine | `references/parts.md` |
| Open land to walk or ride through: where places, hills and rest go, what is in view on a way, far from zero | `references/open-world.md` |
| Rain (`templates/parts/rain.ts`), snow, fog, night, another hour of the day | `references/weather.md` |
| A figure that walks and hops, a camera behind it, a thumb stick, a gamepad | `references/third-person.md` |
| Hands and a gun in view, aiming, a shooting range | `references/first-person.md` |
| Enemies that see and shoot, weapon numbers | `references/enemies.md` |
| Enemies that find their way around walls | "Around walls" in `references/enemies.md` |
| Waves, tower defence, arena survival, money | `references/waves.md` |
| Puzzle with levels, sliding tiles, match-3 | `references/puzzle.md` |
| Chess, checkers or another board game against the computer | "Against the computer" in `references/puzzle.md` |
| Platforms, keys and doors, tile maps. A way the player must find, a climb, open ground in 3D | `references/levels.md` |
| Story with choices, and saves for any game | `references/story.md` |
| People, dwarfs or animals in the game | `characters.md` in `playreel:assets` |
| A person falls without a clip, a cape or a flag, recording a clip of the game | `references/parts.md` |
| The player steers with their body in front of a camera | `references/body-control.md` |
| The game works but feels flat, or it should be good on a phone | `references/feel.md` |
| Menu, settings, sound channels, saved round, loading screen | `references/parts.md` |
| Building, sharing, updates, playing from another device, a claude.ai artifact, itch.io, desktop or phone | `references/ship.md` |
| A public link without a server of your own, saves on every device, scores, playing together | `references/cloudflare.md` |
| None of these covers it: smoke, thousands of particles, paths over several floors, another engine or package | `more-tools.md` in `playreel:playreel` |
