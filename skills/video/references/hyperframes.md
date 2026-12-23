# HyperFrames 0.10.63

Commands that were run: `check`, `snapshot`, `render`, `doctor`, `init`. The rest comes from its help text and documentation.

| Command | Does |
|---|---|
| `npx hyperframes check --json` | Layout, contrast, overlaps, errors in the page. Exits 1 on errors |
| `npx hyperframes snapshot --review` | Stills of every scene and a strip around every cut, below `.hyperframes/artifacts/snapshots/` |
| `npx hyperframes snapshot --at 0,1.5,5` | Stills at these seconds, and one contact sheet |
| `npx hyperframes render --quality draft -o out/draft.mp4` | A quick render. A 12-second video took 16 seconds here |
| `npx hyperframes render --start 4 --end 7 -o out/part.mp4` | Only a part |
| `npx hyperframes render --format webm -o out/overlay.webm` | With transparency. `mov` works too |
| `npx hyperframes doctor` | Checks Chrome, ffmpeg and memory |
| `npx hyperframes tts`, `transcribe` | Voice from text, text from voice. Both download a model |

Run them inside the project, where version 0.10.63 is pinned. The tool changes often. Older guides mention `validate`,
`inspect` and `layout`: use `check` instead.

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
