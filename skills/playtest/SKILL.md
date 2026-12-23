---
name: playtest
description: Play a game by script and judge it from screenshots and contact sheets, then report bugs and visual problems with evidence. Use for "test my game", "does it work", "why does it look wrong", a visual review of a game or video, or to add a test hook to an existing web game.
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

**After a visual change** take the same three camera frames as before it, on the same seed and the same route, and put them side by side. Then
watch it once at normal speed.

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

To find out why it is slow, use `chrome-devtools-mcp`. The line to start it is in `tool-list.md` in `playreel:playreel`.

## 4. A second pair of eyes

After you have worked on a game for a while you see what you meant, not what is there. Give the pictures and the brief to a fresh subagent,
without your explanation, and ask for the five worst problems. Fix them and repeat once. Two rounds are enough.

The same helps with a model or a film. Put the reference and the render next to each other in one picture, and ask for at most five differences, the
worst first, each with a fix in numbers: "the backrest is 6 cm too low", not "the proportions are off". For a film give the contact sheet too.

## 5. Report

For each problem: what happens, how to repeat it (seed, keys, time), the picture that shows it, and how bad it is. Then list what you did not test:
sound, fun, real phones, other browsers.
