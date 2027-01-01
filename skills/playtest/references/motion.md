# Motion in numbers

Read this when something walks, swings, repeats or moves the camera. One picture at a time shows neither a foot that slides nor a jump between two
pictures. Votes do not help: a [survey of 2026](https://mit-cdfg.github.io/Survey-AI-for-3D-modeling-Robotics/) says that liking a short clip tells little about
whether a body bends correctly in every pose. So measure, and look at the extreme poses too.

```
node "<this skill>/scripts/motion.mjs" shots/walk.json
```

It prints the problems and exits with 1 if there is one.

## The file

One position per picture for each point you care about. Take the hips, the ball of each foot and the camera.

```json
{
  "fps": 60, "height": 1.8,
  "points": { "hips": [[0, 1, 0], [0, 1, 0.02]], "footL": [[0.1, 0, 0.3], [0.1, 0, 0.3]] },
  "planted": { "footL": [[0.2, 0.6]] },
  "body": "hips",
  "expected": [1.25],
  "loop": false
}
```

| Key | Meaning |
|---|---|
| `height` | That of the hero, in the unit of the positions: metres, or pixels for a flat film |
| `points` | All of the same length, five frames or more, `[x, y]` or `[x, y, z]` in the world |
| `planted` | From and to, in seconds, while the point stands on something. The step events of the rules know it, or take the time where the foot is lowest |
| `body` | The point that the feet carry |
| `speed` | Instead of `body`, for a clip that walks on the spot: the speed at which the game moves it |
| `expected` | Seconds with a sudden change that belongs there: a landing, a blow, a cut to another camera |
| `loop` | `true` when the last frame is the first one again. For 60 pictures that repeat, give 61 |

## From a game

Give the points out in test mode, in the view, because the rules do not know the bones:

```ts
const p = new THREE.Vector3();
if (testMode) (window as any).__POINTS__ = () => ({
  hips: hips.getWorldPosition(p).toArray(), footL: footL.getWorldPosition(p).toArray(),
});
```

Then record in a play test, one step of the rules for each picture:

```ts
await page.keyboard.down('ArrowRight');
const points = await page.evaluate(async () => {
  const points: Record<string, number[][]> = {};
  for (let i = 0; i < 120; i++) {
    await window.__GAME__!.advance(1000 / 60);
    for (const [name, at] of Object.entries((window as any).__POINTS__())) (points[name] ??= []).push(at as number[]);
  }
  return points;
});
writeFileSync('shots/walk.json', JSON.stringify({ fps: 60, height: 1.8, points }));
```

**Anything that hangs on a distance** jumps in play and looks right in every picture: the reach of a shadow, the strength of a lamp, how far the camera stands. Write its value down as a point too, `[value, 0]`, in every picture
while real keys walk past the place where it changes, with its usual size as `height`. Tried with made numbers: a shadow that reached 90 m and 60 for one picture was named, a slow drift was not.

**One start is luck.** Begin the move at a row of places a few centimetres apart. A roll off an edge lifted the foot by 7 cm from one distance, and by 5 to 19 from thirteen. And let the test turn and place the figure as a player can:
a test that turned the view in one picture once found a jump of 4.6 m, its own.

## From a video page

Open the page with Playwright. The timeline of a HyperFrames page can go to any moment:

```js
const data = await page.evaluate((watch) => {
  const film = window.__timelines.main, fps = 30, points = {};
  for (let i = 0; i <= film.duration() * fps; i++) {
    film.seek(i / fps);
    for (const name in watch) {
      const box = document.querySelector(watch[name]).getBoundingClientRect();
      (points[name] ??= []).push([box.x + box.width / 2, box.y + box.height / 2]);
    }
  }
  return { fps, height: 140, points };
}, { title: '#open h1' });
```

In Blender call `scene.frame_set(f)` for each frame and read `(rig.matrix_world @ rig.pose.bones[name].head)`.

## Edges while running

Positions do not show a smear. In a picture with motion vectors (`traa`, motion blur) also take a burst of the figure while it runs past a still camera, and look at its outline.
A still frame hides a movement that is counted twice.

## What it reports

| Problem | Reported from | Where to look |
|---|---|---|
| Speed jumps | A quarter of the fastest speed of the point, and at least half of `height` per second. `--jump` | Two moves meet without a transition, or one picture was skipped. At even distances, such as every 5 frames, the clip has too few keys. A landing belongs into `expected` |
| Foot slides | 1 percent of `height`, 2 cm for a person. `--slide` | Nothing holds the foot on its print until it lifts |
| `ratio` is not 1 | 10 percent off. `--ratio` | Below 1 the body is too fast for the clip and drags the foot along, above 1 it is too slow. Change the playing speed, or take another clip: a run is not a fast walk |
| The loop does not close | The same 1 percent | Move the end of the clip, or let its end run over into its beginning |
| Speed jumps where the loop starts again | As in the first row | The place fits and the speed does not. Cut the clip at another moment |

**Is this jump bad?** Record the nearest thing that players already know, with the same keys: the camera in the old room, the run over the same crest. A move of the camera looked like a fault of a new slide until the run there gave the same number.

A foot stops at once when it lands, so the start and the end of `planted` may jump. The outermost change of speed in the file is not judged:
record a few frames more on both sides. An ease that begins at full speed, such as `power3.out`, counts as a jump. For a title that is meant, so
list it in `expected`.

`ground_speed` from `character.py` in `playreel:assets` tells the right speed before you start, and `ratio` checks it in the running game.

Run on Linux: the 3D starter, the video template, and three CC0 clips of walking on the spot. In one of the clips the loop ended 3 cm off. The line for Blender ran on a small rig in 5.3.1.
