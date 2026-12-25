---
name: video
description: Make a finished video file from code, such as a motion graphic, product clip, explainer, maths animation, captioned or cut footage, a filmed-looking scene in Blender, or a GIF, and check it frame by frame. Use when the result is an MP4, WebM or GIF. Not for animation inside a web page.
---

# Video

Write the video as HTML with a timeline, look at still frames, and render once they are right.

## Pick the tool

| The video is mostly | Use |
|---|---|
| Text, shapes, screenshots, charts, logos | HyperFrames, below |
| Equations, graphs, algorithms | Manim. Read `references/manim.md` |
| Footage that exists already | ffmpeg. Read `references/footage.md` |
| A realistic 3D object | Blender through `playreel:assets`, then place the frames here. `../assets/scripts/shot.py` makes a turntable |
| People, animals, creatures | `../assets/references/characters.md`, then place the frames here |
| A scene that looks filmed: a place, a person, weather, a camera | Blender. Read `references/blender-film.md`, and say first how long it renders |
| A scene in three.js, on a canvas or from a simulation | HyperFrames with your own drawing code. Read `references/hyperframes.md` |
| A web game that plays | `scripts/film-game.mjs` takes one picture per rule step. Read `references/film-a-game.md` |
| A map, or a journey on one | HyperFrames. Read `references/maps.md` |

## Start

```
export DO_NOT_TRACK=1 HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_NO_WARM_CHECK=1
cp -R "<this skill>/template/." my-video && cd my-video
npm install
npm run check && npm run stills
```

The first line turns off telemetry, and a helper process that otherwise waits in the background for five minutes after each `check` and
`snapshot`. In PowerShell write `$env:DO_NOT_TRACK=1` and so on. Set the variables again in every new shell. The first run downloads a Chrome
build. `npm run stills` prints the paths of its contact sheets: open them.

## Order of work

1. **Brief.** Where it is shown, length, language, voice. Defaults: 1920x1080, 30 fps, 20 to 30 seconds, no voice.
   For a real subject write `facts.md` first. For a scene that looks filmed fill in the shot brief. Both are in `../playreel/references/brief.md`.
2. **Script.** One line per scene: what is said, what is seen, seconds. One idea per scene. Get a yes for it.
3. **Sound first, if there is any.** Measure the voice with `ffprobe` and set the scene lengths from it.
4. **Still frames.** Build every scene in its final position, without motion. `npm run stills` finds the scenes
   itself and shows each one after 0.3 s, in its middle, and around every cut. For other moments, such as the first and the last frame:
   `npx hyperframes snapshot --at 0,17.9`. Fix the layout here. This is the cheap place to be wrong.
5. **Motion.** Add it on the timeline. Look at stills again, also in the middle of transitions. When something walks or loops, measure it with
   `motion.mjs` in `playreel:playtest`.
6. **Draft.** `npm run draft`, then the check:
   `node "<this skill>/scripts/check-video.mjs" out/draft.mp4 --sheet out/sheet.png`. Open the sheet.
   It also names single wrong frames (`stray`) and missing colour tags: `references/film-a-game.md`.
7. **Final.** Say first how long a slow scene takes, and render it in parts: `references/hyperframes.md`. `npm run final`, then the same check on `out/final.mp4` with `--width` and `--height`.

Stop after three rounds of fixes and show the person where it stands.

## Rules for the composition

- Motion depends on the timeline and nothing else: no `Date.now()`, timers, `requestAnimationFrame`, unseeded random numbers,
  loading during the render, or endless repeats. Otherwise frames differ between renders.
- Create one `gsap.timeline({ paused: true })`, and register it as `window.__timelines["main"]`.
- Timed elements carry `class="clip"`, `data-start` and `data-duration`, in seconds. The renderer shows and hides them.
- Set the total in `data-duration` on the root whenever you change a scene.
- Animate `transform` and `opacity`. Set `immediateRender: false` on a later `fromTo` for the same element.
- Load fonts and libraries from local files, as the template does.
- Something must be visible at 0 s. The first frame becomes the thumbnail.

`hyperframes check` warns `nested_structure_needs_subcomposition` for the template. That concerns the project's own visual
editor, not the render. Every other warning deserves a look.

## Readable on the real screen

| | 1920x1080 | 1080x1920 |
|---|---|---|
| Titles, at least | 72 px | 90 px |
| Body text, at least | 36 px | 48 px |
| Keep text inside | 5 percent from each edge | x 120 to 888, y 288 to 1248, clear of app buttons |

- Hold text for one second plus 0.3 seconds per word.
- Let the last message stand still for 1.5 seconds or longer.
- Limit a video to one typeface, two weights, one accent colour and one kind of transition.

## Sound

```html
<audio id="chime-1" src="assets/chime.wav" data-start="0.05" data-duration="1.2" data-volume="0.8"></audio>
```

Put it inside `#root`. The `id` is required and must be unique. With voice or music aim for about -14 LUFS and peaks below -1 dB. With only a few
effects ignore the loudness and let the loudest peak at -12 to -6 dB. The check knows the difference. You cannot hear it, so ask the person
to listen once. Read `references/sound.md` for soft effects, and `playreel:assets` for voice and music.

## Report

Give the path, length, size, frame rate and loudness, say which frames you looked at, and name what you did not check.

## More detail

| When | Read |
|---|---|
| Your own drawing code, long or stopped renders, a loop, portrait, several scene files, transparency, voice, captions | `references/hyperframes.md` |
| Levels, fades, soft chimes and whooshes, and whether each sound lands on its moment | `references/sound.md` |
| Maths and algorithms | `references/manim.md` |
| Cutting, captions on footage, GIF, conversion | `references/footage.md` |
| A film scene in Blender: sand, footprints, cloth, haze, camera | `references/blender-film.md` |
| None of these covers it, or the project uses Remotion | `more-tools.md` in `playreel:playreel` |
