---
name: playtest
description: Play a game by script and judge it from screenshots and contact sheets, then report bugs and visual problems with evidence. Use for "test my game", "does it work", "why does it look wrong" or "fake", a visual review of a game or video, or to add a test hook to an existing web game.
---

# Play test

Code review does not find a jump that feels late or a score that covers the player. Play it, take pictures, and look at them.

## 1. Drive the game

- **Made with `playreel:game` or `playreel:godot`:** run its tests. They write into `shots/`.
- **Another web game:** it needs a way to control time and to read the state. Copy `../game/templates/web/src/harness.ts` and adapt it, or add this
  much, in development builds only:

```ts
window.__GAME__ = {
  ready: true,                    // set after loading
  seed(n), state(),               // repeatable start, plain data out
  advance(ms),                    // run the rules in fixed steps, resolve after the next paint
  scenario(name),                 // jump to a state that takes long to reach
  audit(),                        // list of problems the game can see itself
};
```

  The same filled in for a three.js game: "The smallest hook" in `existing-game.md` of `playreel:game`.

- **A game you must not change:** use real keys and real time with Playwright, and accept that runs differ.

Send real key and pointer events. Calling the game's own functions skips the input code, which is where many bugs are.

## 2. Look

```
node "<this skill>/scripts/sheet.mjs" shots -o shots/burst.png --match burst_ --count 12
node "<this skill>/scripts/sheet.mjs" recording.mp4 -o moment.png --from 4.8 --to 5.4 --count 9 --cols 3
```

A sheet of 12 frames within one second shows motion. A sheet of 12 frames across the whole run shows pacing. Then open single pictures at full
size: start, play, win, lose, 390x844 and 1440x900.

Is the hero lost against what is behind him? `scripts/seen.mjs` gives numbers for that: "Can the hero be seen" in `look.md`.

For a picture of an effect advance until it starts, then 100 to 150 ms more. In the first frame all sparks still sit in one point.

Ask of each picture:

- What do I see first, and is that the thing the player needs?
- Can I tell player, danger and reward apart without colour?
- Is text cut off, too small, or on top of the action?
- Does anything float, sink into the floor, or have the wrong size?
- Between two frames: does something jump, flicker or stand still?

When a picture is black, empty or wrong and no error appears, read `references/symptoms.md`.

For anything that walks, repeats or moves the camera also run `scripts/motion.mjs`. It reads positions per frame and reports feet that slide, skipped
pictures and loops that do not close. Read `references/motion.md`. For shimmer in a film of a slow camera move run `scripts/flicker.mjs`.
It was quiet on 8 of 10 real films and named 2, one of them a fast flight, for which it is not made.

**To trust a check, break the game on purpose.** Record the fault, repair it, and play the same inputs again: the fault must be gone and the
allowed way must still work. Undo the repair for a moment and see the fault come back. A check that never failed proves little.

**Play like a player, not like a camera.** Reach every scene and every object while running, turning the mouse and coming from the wrong side. A tester who
stops and looks sees a scene that half of the players miss.

**Test what the camera hides with a number:** a body under the floor, a door that is open behind a wall, two enemies in one place. Return such
findings from `audit()`.

## 3. Graphics in a test browser

A headless browser may draw with the processor. The picture is right, but the frame rate means nothing. Read the renderer before you report
speed:

```js
const gl = document.createElement('canvas').getContext('webgl2');
gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
```

If it names SwiftShader or llvmpipe, do not report a frame rate. To ask for the real card, start Chromium with `--use-angle=metal` on macOS,
`--use-angle=d3d11` on Windows, or `--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist` on Linux.

To find out why it is slow, use `chrome-devtools-mcp`. The line to start it is in `tool-list.md` in `playreel:playreel`. Without Google
Chrome, `preflight.mjs web` there prints the line for Chromium.

Before strangers play it, read `references/devices.md`: slow machines, old browsers, Firefox and WebKit, phones, turning the phone, two fingers, heat.

## 4. The look loop

For a picture that works and still looks like a computer made it. First take the pictures that `references/look.md` lists for every place.

1. **List three faults, the most disturbing one on top.** Each with its place: "the stone left of the gate is pure white". The same page leads from
   what you see to the cause and a number.
2. **Repair the top one and nothing else.** Otherwise a good change can hide a bad one.
3. **Take the same pictures again**, on the same seed and route, and join the pair:
   `node "<this skill>/scripts/compare.mjs" old/gate.png new/gate.png -o shots/pair.png --max-white 5 --max-dark 0.12 --max-green 0.5`
   It prints the numbers of both and the share of pixels that changed, and exits with 1 when the new one breaks a limit. These limits are for daylight outside.
4. **Take the change back when the pair does not show a gain.** If it does, also watch the game once at normal speed.
5. **Light and ground touch every picture.** After a change there, measure the whole list, because one place often gets too bright.

Show the person where it stands after three rounds.

**A second pair of eyes.** After a while you see what you meant, not what is there. Give the pictures and the brief to a fresh subagent. Keep to
yourself what was repaired and which picture is the new one. Ask which looks more real, and for the three worst problems. Ask another fresh one after the repair.

When the pair is close, judge blind. Numbers first, votes second: a picture that breaks a limit of `compare.mjs` needs no vote.

- `node "<this skill>/scripts/blind.mjs" old new -o shots/blind --key shots/blind-key.json` shuffles each view as X and Y and hides the key. One pair is the same picture twice.
- Give two fresh judges the folder and nothing else, with one title for both sides. Each gives X and Y of every pair 0 to 10 points. The lower score counts.
- When a judge finds a clear winner in the unchanged pair, those votes are worth nothing. A gain under one point is noise.
- Check each fault a judge names in the full-size picture before you repair it. Judges also see faults that are not there.
- The script was tested, the votes were not: no real judges have used it yet.

With a reference, for a game, a model or a film, put it next to your picture in the same way. Ask for at most five differences, the
worst first, each with a fix in numbers: "the backrest is 6 cm too low", not "the proportions are off". For a film give the contact sheet too.

## 5. Strangers

You know the way, so you cannot test whether it is found. A fresh subagent can, if it sees only pictures. `scripts/trial.mjs` gives it real keys and one picture after each line of commands. The world waits while it thinks. Build a
copy that stays still, then start one trial for each stranger, in the background, from the folder of the game:

```
npx vite build --mode playtest --outDir dist-trial && npx vite preview --bypass-lock --outDir dist-trial --port 4181 --strictPort
node "<this skill>/scripts/trial.mjs" start http://localhost:4181 -o trial/1/player --track trial/1/track.jsonl --task "Get to the top of the tower. W A S D walks, Space jumps, turn looks around." --minutes 8
```

- Give the stranger `trial/1/player/task.txt` and nothing else: no code, no plan, no hint where the way is. Take three or four, and new ones after each repair.
- **The limit is time of play, not a number of commands.** 90 commands were only two minutes of one game, too short to arrive.
- **Read from the track whether he arrived, not from his report.** It holds a second and a place for every 50 ms. `--where` names the part of the state, at first `player`. All tracks on one map show where everybody goes first.
- Ask what he saw, where he wanted to go and why. That is the use of it: the first four strangers all failed on a way that 195 of 200 imitated players had climbed.
- A visible window locks the mouse only while it is in front. For a WebGL game that needs the lock take `--headless`. It needs the hook of the web template. The script was tried by hand on
  Linux with the 2D and the 3D starter and a small first-person walk, where one of six visible windows did not get the lock. The strangers of these numbers used an earlier one.
- It is cheaper to ask with pictures first: "Can it be found" in `levels.md` of `playreel:game`.

**Then real people,** who tell you more. Give the owner these lines, because often only they can do it:

- Say only "please play". Do not help and do not explain. Note the second and the place of each stop. If the game records their way, say so before.
- Ask afterwards "What happened there?" and "What did you want to do?", never "Did you like it?".
- Write three columns: what they did, what they said, what we think is the cause. Three to five people, then the repair, then new people.

## 6. Report

When a list of wishes or faults was worked off, one reviewer plays it as the player, point by point with real keys. Reading the code does not show a colour that jumps
or a camera stuck to a back.

For each problem: what happens, how to repeat it (seed, keys, time), the picture that shows it, and how bad it is. Then say what is only
imitated, such as a painted shadow or a wall without a room behind it, and list what you did not test: sound, fun, real phones, other browsers.
