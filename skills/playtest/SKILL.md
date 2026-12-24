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

- **A game you must not change:** use real keys and real time with Playwright, and accept that runs differ.

Send real key and pointer events. Calling the game's own functions skips the input code, which is where many bugs are.

## 2. Look

```
node "<this skill>/scripts/sheet.mjs" shots -o shots/burst.png --match burst_ --count 12
node "<this skill>/scripts/sheet.mjs" recording.mp4 -o moment.png --from 4.8 --to 5.4 --count 9 --cols 3
```

A sheet of 12 frames within one second shows motion. A sheet of 12 frames across the whole run shows pacing. Then open single pictures at full
size: start, play, win, lose, 390x844 and 1440x900.

For a picture of an effect advance until it starts, then 100 to 150 ms more. In the first frame all sparks still sit in one point.

Ask of each picture:

- What do I see first, and is that the thing the player needs?
- Can I tell player, danger and reward apart without colour?
- Is text cut off, too small, or on top of the action?
- Does anything float, sink into the floor, or have the wrong size?
- Between two frames: does something jump, flicker or stand still?

When a picture is black, empty or wrong and no error appears, read `references/symptoms.md`.

For anything that walks, repeats or moves the camera also run `scripts/motion.mjs`. It reads positions per frame and reports feet that slide, skipped
pictures and loops that do not close. Read `references/motion.md`.

**To trust a check, break the game on purpose.** Record the fault, repair it, and play the same inputs again: the fault must be gone and the
allowed way must still work. Undo the repair for a moment and see the fault come back. A check that never failed proves little.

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

## 4. The look loop

For a picture that works and still looks like a computer made it. First write down what would make you reject it, and take the pictures that
`references/look.md` lists for every place.

1. **List three faults, the most disturbing one on top.** Each with its place and what is wrong there: "the stone left of the gate is pure white". "It needs
   more detail" is not a fault. `references/look.md` leads from what you see to the cause and a number.
2. **Repair the top one and nothing else.** Otherwise a good change can hide a bad one.
3. **Take the same pictures again**, on the same seed and route, and join the pair:
   `node "<this skill>/scripts/compare.mjs" old/ship.png new/ship.png -o shots/pair.png --max-white 5 --max-dark 0.12 --max-green 0.5`
   It prints the numbers of both, and exits with 1 when the new one breaks a limit. The limits are for daylight outside.
4. **Take the change back when the pair does not show a gain.** If it does, also watch the game once at normal speed.
5. **Light and ground touch every picture.** After a change there, measure the whole list, because one place often gets too bright.

Show the person where it stands after three rounds. It is done when nobody finds the next fault without searching for it.

**A second pair of eyes.** After a while you see what you meant, not what is there. Give the pictures and the brief to a fresh subagent. Keep to
yourself what was repaired and which picture is the new one. Ask which looks more real, and for the three worst problems. After the repair ask another
fresh one: a repair can bring faults of its own.

With a reference, for a game, a model or a film, put it next to your picture in the same way. Ask for at most five differences, the
worst first, each with a fix in numbers: "the backrest is 6 cm too low", not "the proportions are off". For a film give the contact sheet too.

## 5. Report

For each problem: what happens, how to repeat it (seed, keys, time), the picture that shows it, and how bad it is. Then say what is only
imitated, such as a painted shadow or a wall without a room behind it, and list what you did not test: sound, fun, real phones, other browsers.
