---
name: godot
description: Build and test a Godot 4 game from the command line with GDScript and text scene files, without opening the editor. Use for Godot projects, and for desktop, mobile or larger 2D and 3D games. For a game that opens from a link use playreel:game.
---

# Godot game

Work with text files and the command line. The person can open the same project in the editor at any time.

## Start

```
cp -R "<this skill>/template/." my-game
node "<this skill>/scripts/godot-check.mjs" my-game --script res://test/balance.gd --script res://test/pace.gd --capture res://test/capture.gd
```

The check imports the project, runs it, plays 100 seeded games without a window, measures how evenly the picture moves at 144 pictures a second, then plays the real game and saves a contact
sheet to `my-game/shots/sheet.png`. Open that picture. On a Linux server without a display, put `xvfb-run` in front.

| File | Holds |
|---|---|
| `sim.gd` | The rules and their numbers. No nodes, no `Input`, no clock |
| `main.gd`, `main.tscn` | The view and the input |
| `test/bot.gd` | A fair player |
| `test/balance.gd` | 100 games with the bot, and the checks on them |
| `test/pace.gd` | Whether the picture trembles on a fast screen |
| `test/capture.gd` | Plays through real input actions while frames are saved. `_jump()` skips to the end of a won and of a lost game |
| `default_bus_layout.tres` | A limiter on the master bus, so that many sounds at once do not clip |

## Read the log, not the exit code

Three results from Godot 4.8 on macOS:

- `--check-only` exits 0 for a script with a parse error.
- A script started with `--script` that hits an error before `quit()` runs forever.
- The log holds the truth in both cases: `SCRIPT ERROR`, `Parse Error`.

`godot-check.mjs` reads the log and stops a run that hangs. Use it after every change instead of calling Godot yourself.

## Order of work

Before you build, show three lines filled in with your best guess, even when the person brings a finished design: "The player should feel *this*", "Not in this game: three things", and the one question that the first version answers.
If you write a brief, put them in it, so that one yes covers both. Otherwise go on, and change them when the person objects. Measure later wishes against them.

1. Write the rules in `sim.gd`. In the same step cut `main.gd` down to `extends Node2D`, the `preload` of `sim.gd` and `var sim := Sim.new(1)`.
   The old view names constants that are gone, and then the import fails and no test runs. Keep the names `phase`, `time`, `events`,
   `restart(seed)` and `step()`: the test scripts use them.
2. Teach `test/bot.gd` to play them. Read the `BALANCE` line and adjust the constants. Start with 30 to 70 wins in 100 games. That range is a
   suggestion, not a measurement. The bot has no reaction delay, so a new player wins less often than it does.
3. Draw the view with circles and boxes. Run the check with `--capture` and look at the sheet.
   Another window may cover the game. If the pictures still freeze, the check fails and names the frames.
4. Show the person the grey version before you add art.
5. Add art and sound from `playreel:assets`, one at a time, then read `../game/references/feel.md` for the feel.
   Read `peak` in the result of the check. Above -0.5 dB the check fails. A steady -1 means that the limiter works all the time: turn the sounds down.
6. Export. Read `references/export.md`.

## Writing Godot by hand

- Use typed GDScript: `var speed := 420.0`, `func step(move: float) -> void:`. Typed code reports more errors at import.
- Load scripts with `preload("res://sim.gd")`. A `class_name` is known only after the next `--import`.
- A scene file starts with `[gd_scene format=3]`. Children need `parent="."` or a path such as `parent="Player"`. Leave
  `load_steps` out.
- Build large scenes with a script that `extends SceneTree`, creates the nodes, sets `owner` on each of them and saves with
  `ResourceSaver`. A node without an owner is not saved.
- Run the import again after you add a picture, a sound or a model.
- Keep the Compatibility renderer (`gl_compatibility`). It runs on old machines and on the web. Choose Forward+ only when the
  person has the hardware and needs its effects.
- For 3D physics the template uses Jolt, which is part of Godot since 4.4.
- Use `Input` actions, never key codes, in game code. The capture script presses the same actions.

## Even on every screen

The rules go in 60 steps a second. Drawn as they are, the player and the rocks changed their speed by 200 percent from one picture to the next at 144 pictures a second. `shown()` in `main.gd`
draws each thing between its last two places, by `Engine.get_physics_interpolation_fraction()`, and then it was below 0.1 percent. The price is a picture that is one step, 17 ms, behind.

- `shown()` needs a key for each thing: here the x of a body, which never changes. Give yours a number, or a rock takes the place of the one before it when that one is gone.
- Once the player, the enemies and the camera are nodes, set `physics/common/physics_interpolation=true` and move them in `_physics_process`. Then Godot does it, and `shown()` can go. Call
  `reset_physics_interpolation()` after a jump. This way was not tried here.
- `physics_jitter_fix` is 0 in `project.godot`. It bends the clock of the physics, and that makes the share of a step wrong.

## Finished means

- `godot-check.mjs` returns `"ok": true`.
- You opened the contact sheet and saw the start, the play and the end that you expect.
- The exported game started once on a real machine.
- The person has played it.

## More detail

| When | Read |
|---|---|
| Exporting for desktop, web or phones | `references/export.md` |
| A large project wants a real test framework | `references/testing.md` |
| People, dwarfs, animals: anything with a skeleton | `../assets/references/characters.md` |
| The player sees through the eyes of the character | `../game/references/first-person.md`, and copy `first-person/viewmodel.gd` (`../game/references/gun-in-view.md`) |
| A 3D scene that should look like a film, weather, time of day | `../game/references/cinematic.md` |
| "It looks like plastic", "it is slow" | `../game/references/techniques.md`, `../game/references/fast.md`, and "Look and speed" below |
| Puzzles, waves of enemies, enemy behaviour, levels, story | `puzzle.md`, `waves.md`, `enemies.md`, `levels.md`, `story.md` in `../game/references/` |
| None of these covers it: an add-on, a level editor, a large landscape | `../playreel/references/more-tools.md` |

The pages of `playreel:game` show TypeScript. Take the numbers and the logic, and write them in GDScript. Where they say `tuning.ts`, use the
constants at the top of `sim.gd`. Numbers that only the view needs, such as shake, go to the top of `main.gd`.

### Look and speed

Those two pages are written for three.js. Their code, numbers and `measure.mjs` do not carry over. The words, the order, the usual failures and the rule do: one thing at a time, the same moment before and after, switch it off and count.
This is from Godot's documentation and was not tried here:

- **Look, in 3D.** `Environment` holds the tone curve (`tonemap_mode`), `ssao_enabled`, `glow_enabled` and `fog_enabled`, and `StandardMaterial3D` the normal and roughness pictures. The Compatibility renderer has no volumetric fog,
  no screen space reflection and no subsurface scattering.
- **Speed.** Read `Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)` first. `MultiMeshInstance3D` draws equal things together, but shows all of them or none, so make one for each place.
  Godot leaves out what is outside the view by itself, and a model imported as glTF gets its levels of detail by itself.
