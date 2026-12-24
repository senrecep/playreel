# HyperFrames 0.10.63

Commands that were run: `check`, `snapshot`, `render`, `audio`, `doctor`, `init`. The rest comes from its help text and documentation.

| Command | Does |
|---|---|
| `npx hyperframes check --json` | Layout, contrast, overlaps, errors in the page. Exits 1 on errors |
| `npx hyperframes snapshot --review` | Stills of every scene and a strip around every cut, below `.hyperframes/artifacts/snapshots/` |
| `npx hyperframes snapshot --at 0,1.5,5` | Stills at these seconds, and one contact sheet |
| `npx hyperframes render --quality draft -o out/draft.mp4` | A quick render. A 12-second video took 16 seconds here |
| `npx hyperframes render --start 4 --end 7 -o out/part.mp4` | Only a part |
| `npx hyperframes render --format webm -o out/overlay.webm` | With transparency. `mov` works too |
| `npx hyperframes audio out/final.mp4` | Where each sound lands, in seconds, and how loud it is |
| `npx hyperframes doctor` | Checks Chrome, ffmpeg and memory |
| `npx hyperframes tts`, `transcribe` | Voice from text, text from voice. Both download a model |

Run them inside the project, where version 0.10.63 is pinned. The tool changes often. Older guides mention `validate`,
`inspect` and `layout`: use `check` instead.

## A scene drawn by your own code

three.js, a canvas, a simulation: HyperFrames can film each of them, so it needs no other recorder. The page gives up its own clock and draws the second
that it is asked for:

```html
<div id="root" data-composition-id="main" data-no-timeline data-start="0" data-duration="6" data-width="1920" data-height="1080">
  <canvas id="view" width="1920" height="1080"></canvas>
</div>
<script>
  function draw(t) { /* everything from t: positions, camera, light */ }
  window.addEventListener('hf-seek', (e) => draw(e.detail.time));   // slow work: e.detail.waitUntil(promise)
  draw(0);
</script>
```

- `data-no-timeline` belongs there only when the page has no GSAP timeline. Without either, `check` reports an error.
- Frames are drawn in any order and by several browsers at once, so `draw` must not need the frame before. Let sparks, cloth or falling things run to the end
  while the page loads, in equal steps, and keep every position. `draw` then only looks them up.
- `performance.now()` stands still during a render. A loop that waits for it never ends, and the render stops with "kept the page busy".
- When a bundler puts three.js into the page, `--strict` refuses it because of the library's own `Math.random` and `requestAnimationFrame`. Render
  without `--strict`, and make the test below. The library's code is harmless as long as `draw` does not use it.
- A `node_modules` that is a link to another folder works in `check` and fails in `render`. Install it in the project.

## The same second gives the same picture

Take the same moments twice, the second time in the opposite order, and compare:

```
npx hyperframes snapshot --at 0,3.7,6 --no-end --keep -o out/a
npx hyperframes snapshot --at 6,3.7,0 --no-end --keep -o out/b
cmp out/a/at-3.7s.png out/b/at-3.7s.png && echo same
```

`differ` means that something depends on chance or on the frame before. A page with one `Math.random()` in `draw` failed here, the same page without it passed.

**A loop** must end where it began. Compare the first second and the last, `data-duration`:

```
ffmpeg -nostdin -hide_banner -i out/a/at-0s.png -i out/a/at-6s.png -lavfi ssim -f null -
```

`All:` should be 0.999 or more. Two different moments of a small moving disc already gave 0.975, so 0.98 is not nearly right. It
says nothing about speed. `motion.mjs` in `playreel:playtest` measures that, also for feet and cameras between start and end.

## How long it takes, and a render that was stopped

Time ten frames at the heaviest moment, and read the number behind `capture` in the last lines:

```
npx hyperframes render --start 2 --end 2.34 -o out/ten.mp4
```

Divided by ten and multiplied by all frames, that is a ceiling. On a Linux machine with an RTX 4060 it said 45 seconds for 180 light frames, and they took 6, because the
start is in it and the full render uses several browsers. The heavier a frame, the closer it comes. Say the number before a long render.

`--resume` works only in an experimental mode, and did not continue a film of 20 seconds here. For a long one render parts:

```
for s in 0 10 20; do
  [ -f out/part_$s.mp4 ] || npx hyperframes render --quality delivery --start $s --end $((s + 10)) -o out/part_$s.mp4 || break
done
printf "file 'part_%s.mp4'\n" 0 10 20 > out/list.txt
ffmpeg -nostdin -f concat -safe 0 -i out/list.txt -map 0:v -c copy -movflags +faststart out/film.mp4
```

A part appears only when it is finished, so the same lines go on after a stop. Killed in the second of three parts, the next run made the two that were
missing, and the joined film had every frame of a render in one piece. Delete the parts after every change of the scene. `-map 0:v` leaves out the
sound of the parts, which could click at the joints. Put the whole track on at the end:

```
npx hyperframes audio --export-mix out/mix.m4a
ffmpeg -nostdin -i out/film.mp4 -i out/mix.m4a -map 0:v -map 1:a -c copy -movflags +faststart out/final.mp4
```

## Portrait and square

Change three places in `index.html`: the `viewport` tag, the CSS size of `html, body, #root`, and `data-width` and `data-height`. Then set
the text sizes again, and run `check` with `--safe-zone tiktok`, `reels` or `shorts`. Do not crop a landscape layout into portrait.

## Several files

For more than about six scenes, put each into `compositions/<name>.html`. The content goes inside `<template>`, with its own
`data-composition-id` and its own entry in `window.__timelines`. Mount it in `index.html`:

```html
<div data-composition-id="intro" data-composition-src="compositions/intro.html" data-start="0" data-duration="4"></div>
```

Paths are relative to the project root, also inside `compositions/`. Times inside the file start at 0.

## Voice and captions

1. Take the person's recording, or make one with `hyperframes tts`. It uses Kokoro, which has eight languages. Turkish, German,
   Korean, Arabic and Russian are not among them.
2. `npx hyperframes transcribe voice.wav` gives the time of each word.
3. Set each scene from the words it covers, and show captions as groups of three to six words.

## Video inside the video

Use `<video class="clip" src="assets/clip.mp4" data-start="2" data-duration="3" muted playsinline></video>`. Never call `play()` or
set `currentTime`: the renderer does that.
