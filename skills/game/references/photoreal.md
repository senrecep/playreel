# A photo-like game

Read this when the person wants pictures close to photographs. `cinematic.md` gives the starting look, and this page the way from there.
Numbers without another source were measured in one desert game made with three.js 0.187.0 and WebGPU, on Linux with an RTX 4060.

## What to promise

- **Realistic:** wide views and a camera that follows a few metres behind.
- **Not realistic:** a face close up, every wall at arm's length, the same look with WebGL 2, or a small download. That game was 47.6 MB.
- **Time:** the look took three waves of nine agents each, of about 1.5, 2.7 and 3.3 hours, and a list of faults was still left.
- **Frame rate:** promise milliseconds of the graphics card, not frames per second, until somebody has seen them on a real screen.

## Order of work

`big-build.md` in `playreel:playreel` says how to share the work between several agents, and in which order to review and join. This is the order of
the picture:

1. **Settle what is dear to change later**, with the first questions in `brief.md` in `playreel:playreel`. Ask one more: does the sun move? Under a sun that stands
   still, shadows can be baked into models, ground and maps. A moving one throws all of that away.
2. **Study the example.** Play the game the person names, or collect ten to twenty photographs of the place at that hour. Write down the share of
   nearly white pixels, the darkest percent, the colour of the sky at three heights, and how much brighter lit ground is than shaded ground.
   `compare.mjs` in `playreel:playtest` measures the first two and the green in the sky, for photographs and for your own pictures.
   Wikimedia Commons works from a script. Picture search engines answered with captchas.
3. **Fix the target picture.** Half a page: hour, place of the sun, camera, foreground, what is far away, and those numbers.
4. **Grey version and assets at the same time.** The rules and the bot need no models, and finding, shrinking and rigging models takes long.
5. **Prove the light** with the cards below, before anyone tunes a colour.
6. **Ground, then hero, then dust, grains and footprints.** Each is judged in the light of the one before.
7. **The look loop** in `playreel:playtest`, place by place. Its `look.md` has the pictures to take and common faults.

## Prove the light with known values

A white card that faces a white light of intensity π has the value 1. Turned by 60 degrees it has 0.5, turned away 0. This check ran as written:

```ts
const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1.5, 1.5, 0.5, -0.5, 0.1, 10);
eye.position.z = 5;
const light = new THREE.DirectionalLight(0xffffff, Math.PI);
light.position.set(0, 0, 1); scene.add(light);
[0, 60, 180].forEach((turn, i) => {
  const card = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshLambertNodeMaterial({ color: 0xffffff }));
  const a = THREE.MathUtils.degToRad(turn), n = card.geometry.attributes.normal;
  for (let k = 0; k < 4; k++) n.setXYZ(k, Math.sin(a), 0, Math.cos(a));   // only the normal turns, so the card fills its pixel
  card.position.x = i - 1; scene.add(card);
});
const target = new THREE.RenderTarget(3, 1, { type: THREE.FloatType });   // a target gets no tone curve
renderer.setRenderTarget(target); renderer.render(scene, eye);
const p = await renderer.readRenderTargetPixelsAsync(target, 0, 0, 3, 1);
renderer.setRenderTarget(null);
console.log(p[0], p[4], p[8]);   // 1, 0.5, 0
```

Then do the same in your real scene, which was not run as a script here: only the sun on, white, at intensity π, one card facing it in the open and one
in full shade. The answers must be 1 and 0. A fault in the shadow map can give fully lit ground half of the sun. Then every colour chosen before must be chosen again.

## Frame budget

The same game at 2560x1440 with WebGPU. 60 frames per second leave 16.7 ms, and the plan stopped at 11 so that weaker moments fit.

| Part | Measured, ms | Planned, ms |
|---|---|---|
| Whole frame of the grey version | 5.2 to 5.5 | |
| The same start view, noise in the ground shader replaced by a constant | 2.4 | |
| Ground and loose sand | about 3.2 before | 1.8 |
| Hero with cloth and pack | below 0.1 as a stand-in | 0.5 |
| Buildings and machines, worst view | 0.1 as boxes | 1.8 |
| Shadow maps | | 0.85 |
| Grains and dust | 0.4 | 0.9 |
| Contact shade at half size | 0.6 | 0.6 |
| Dusty air with 16 steps at quarter size | 0.6, up to 1.1 | 0.5 |
| Smoothing over time, blur, glow and lens | about 1.2 | 1.3 |
| **Whole frame, finished, by view** | **4.8 to 9.6** | **8.35, limit 11** |

On the processor the finished game took 1.5 to 2.6 ms. Limits there: 250 draws and 1.6 million triangles in view.

Take the noise out of the ground shader first, and read ripples and patches from textures. It was the largest saving of all.

Measure also when the picture stays the same: two mirrors moved into one shared file took the processor from 10 to 180 ms a picture, and no pair of pictures could show it.
Measure every named view after each merge, and send a part over its budget back to its owner:

```
node "<this skill>/scripts/measure.mjs" start,ruin@2000,ruin-shade --keys KeyW --limit 11
```

Run it in the folder of the game. A view is a `scenario()` of `sim.ts`, so write one for the sunny and one for the shaded side of every place.
It opens a window, saves a picture of each view, and prints the time of the card, its clock and the load of other programs.

- **Say what "before" is,** the release that is online or the try of this morning. Who reads the table takes it for the release.
- **Never compare with a number from yesterday.** The same build seemed twice as slow when the card had lowered its clock. Open the old and the new build by turns, four times each:
  `measure.mjs start,ruin --url http://localhost:4181 --against http://localhost:4180`. It compares the time of each view and the time until the game is ready, and calls something a difference only when all
  numbers of one side lie above all of the other. By chance that happens to equal builds in about 3 of 100 lines. Tried with the plain 3D starter: half the pixels were found, 0.51 against 1.02 ms, and the same
  build against itself gave no difference. Serve both with `npx vite preview --bypass-lock --outDir ... --port ...`, built with `--mode playtest`.
- Open the picture before you believe the time. A view with a missing part is fast.
- `measure.mjs ruin --list 20` names what the picture is made of, with draws and triangles for each pass. Ask it before you look for waste in the code: "Count before you search the code" in `fast.md`.
- Other programs: the script waits up to a minute until they leave the processor alone, and writes what is left into `cpu before %`. Above 15 it says so.
- The time of the card is the number to trust. The test window showed 27 pictures a second even with an empty page, and nobody found out why.
- A card that saves power needs up to three times as long for the same picture. The script keeps it busy with WebGPU. With WebGL 2 it cannot, so read the MHz column.
- Clock and load come from `nvidia-smi`. Without it those columns stay empty. The script ran on Linux only.
- Software drawing, as in headless Chromium on Linux without flags, counts as a fault.

When the budget breaks, cut in this order: scene at 0.75 of the size with `TAAUNode`, contact shade, number of grains, steps of the air,
near models. Keep shadows, footprints and light through cloth. This order was planned and not tried.

## Finished means

- Soles, palms and knees of the hero were measured on a slope too, with `scripts/touch.mjs`: "Checks for a game that has grown" in `starter.md`.
- Every place was seen in all the pictures of `look.md` in `playreel:playtest`, and each view is within its budget.
- Somebody who did not build it compared the pictures with the target, and again after the repair.
- The person has the list of what is still weak, and of what nobody checked: other machines, the real frame rate, how the sound feels.
