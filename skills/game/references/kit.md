# A building kit, and the drawn look

Read this when a place needs many different houses, or when the picture should look drawn or like pixels.

## Houses from one kit

Seven pieces on a grid of 3 m: wall, window, door, corner, roof, roof edge and the corner of that. A house is rows of numbers, one for each bay: how many floors, a point for open ground. The last row is the street side, where the door goes.

```bash
T="<this skill>/templates"
cp "$T"/rules/src/kit.ts "$T"/kit/houses.ts src/ && cp "$T"/rules/tests/kit.ts tests/ && node tests/kit.ts
```

```ts
const houses = createHouses(scene, 1);   // the six of PLANS, or your own list as the fourth argument
houses.paint(new URLSearchParams(location.search).has('kinds'));   // each kind of piece in a loud colour of its own
```

The houses stand in one line from x = 0 to 64, their doors to +z. The floor, the shadow box and the camera of the plain 3D starter are made for 16 m: make them larger, or you see one house and a half.

A town, with a second side whose doors look back across 10 m of street:

```ts
const plans = makePlans(makeRng(2), 20), across = new THREE.Group();   // from kit.ts and rng.ts
createHouses(scene, 1, 2, plans.slice(0, 10));
across.rotation.y = Math.PI;
across.position.set(100, 0, 10);
scene.add(across);
createHouses(across, 2, 2, plans.slice(10));
```

- **Merged house by house.** The six have 417 pieces and 24,708 triangles, and take 6 draws, 6 more for the shadow. One mesh for the whole street would go to the card whole even when one house is in view. 40 houses of `makePlans` have 140,514 triangles, and with the shadow twice as many: more than the 200,000 of `budget.ts`. Let far houses cast none. Hundreds of equal houses: instances, `fast.md`.
- **Look with the loud colours first.** If you see the repetition without them, change the plan, the share of windows or the wall, not the pieces.
- **Seams:** the test looks for an edge that only one triangle has, in the six, in 40 of `makePlans` and in 60 wild plans. It notices a piece that is missing or 1 mm off.
- **A piece of your own** is a row in `SHAPES`. On the rim of a bay only its four corners may lie, and what stands out from the wall is a closed `box()`.

Flat roofs only, no rooms behind the glass, nothing that stops a player: take the bays as boxes. The paint is plain. `uv` counts metres for a picture of bricks, which was not tried.

## Lines and pixels

`templates/parts/drawn.ts` is the last pass of a 3D view with `WebGPURenderer`: a dark line where the distance jumps or a face turns, steps of light, large pixels.

```ts
const drawn = createDrawn(renderer, scene, camera, { cell: 4, steps: 5 });   // cell 1 is a clean line
drawn.render();   // in place of renderer.render(scene, camera)
```

Few large shapes look best: at `cell: 4` the corner stones of the kit become noise, and thin parts far away get dashed lines. It stands in for the passes of `look.ts`, and nothing smooths the edges after it. Looked at in WebGPU and WebGL 2.
Not tried: a camera that moves, in which large pixels crawl along edges, and the cost. In Phaser: `pixelArt: true`, see `phaser.md`.
