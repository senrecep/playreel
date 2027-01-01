# One technique or part for a game that exists already

Read this when the game was not made with these templates: "add rain", "make the floor wet", "it looks like plastic", "it is slow". Keep its renderer, its loop and its way of building. Do not move it into the template.

It was tried on a small game of plain JavaScript with three 0.187.0, `WebGLRenderer` and one loop on the clock of the page: a robot in a yard at night. It first got rain, then a wet floor that mirrors, with rings.
A second trial answered "it looks like plastic": a delivery van in a village by day, 100 lines, fourteen techniques. It kept `WebGLRenderer`, and only six lines of the game changed. The same agent wrote the game and then the look, in a few batches, and the game already had a table of named materials and a name on every mesh. Expect more lines in a game without them. Both versions are in `docs/van` of the plugin's repository.

## Before you copy

1. **Which three, which renderer?** `npm ls three`, and search for `WebGLRenderer`, `WebGPURenderer`, `EffectComposer`. The files were written for 0.187.0. In an older version read each imported name first.
2. **Can the world stand still?** Counting needs the same picture twice. Without a test hook, let the address set the clock: `?t=3` in place of `now`. Then one switch for each new thing, `?off=rain`.
3. **Take the picture and the numbers of today:** draws and triangles from `renderer.info.render`, and the time if somebody says that it is slow. Follow `fast.md` from its first table, and write no cure before the number.
   Its script needs Playwright in the folder: `npm install -D @playwright/test && npx playwright install chromium`.
4. **Look the word up** in `words.md`. If its place is a file in `templates/parts/`, copy that. If it is a function in a scene, copy the function, and find what it reads from its `LOOK` and its noise picture. The materials there are nodes and need `WebGPURenderer`. What only makes a picture or a shape runs with both: `noiseTile`, `drawBranch`, `cutOut` and `treeShape` in `landscape/world.ts`, and the blades in `grass`.

## The smallest hook

`measure.mjs` times a game without it, but only as it runs from its first picture. With it a test and a measurement start from the same state and reach any place. Split the loop into `step`, which moves the world, and the drawing:

```js
const test = new URLSearchParams(location.search).has('test');   // in the loop: if (!test) step(dt); and draw in every frame
let left = 0;
if (test) window.__GAME__ = {   // keep it out of the build that you publish
  ready: true,                  // set the hook after everything is loaded
  seed() { lift.position.set(0, 0, 9); lift.rotation.y = 0; },   // the start of a round, and random numbers from a seed if there are any
  state: () => ({ x: lift.position.x, z: lift.position.z }),
  async advance(ms) {
    for (left += ms / 1000; left >= 1 / 60; left -= 1 / 60) step(1 / 60);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  },
  scenario(name) { if (name === 'crates') lift.position.set(0, 0, -2); },   // one line for each place worth measuring
  audit: () => [],
};
```

`measure.mjs start@2000,crates --keys ArrowUp --url http://localhost:5173` then drives for two seconds and measures both places. What else a hook is good for: `playreel:playtest`.

## It looks like plastic

The rule and the order are in `techniques.md`. Its code needs `WebGPURenderer`. With `WebGLRenderer` these ran in a yard of plain boxes, 1280x720, one at a time:

| What | With `WebGLRenderer` | % |
|---|---|---|
| Tone curve | `renderer.toneMapping = THREE.ACESFilmicToneMapping` | 43 |
| Something to mirror | `scene.environment` from `PMREMGenerator` and `RoomEnvironment`. Then turn the other lights down: here all became too bright | 77 |
| Soft shadows | `sun.shadow.radius`, a larger `mapSize` | 0.4 |
| Normal map, on one wall far away | `material.normalMap` | 0.6 |
| Roughness map, on the same wall | `material.roughnessMap`. Without an environment it changed nothing | 7 |
| Ambient occlusion | `GTAOPass` between `RenderPass` and `OutputPass` in an `EffectComposer` | 4 |
| Bloom | `UnrealBloomPass`, same place. With a threshold of 0.3 the sky burnt out, with 0.8 nothing changed: lamps must be brighter than the sky | 78, 0 |

The time of each was not measured. Rim, light through cloth, caustics and the wet floor need nodes.

**A whole list, by day.** The van, at 1280x720, without the one thing against with all, ambient occlusion off in both except in its own row. Counted 3.7 s after the start with the up arrow held. Light comes first, then surfaces and plants, then the lens:

| Switch | With `WebGLRenderer` | % |
|---|---|---|
| `tone` | As above, and `toneMappingExposure` | 60 |
| `sky`, `clouds` | `Sky.js` from `three/addons/objects`, once as the sky and once through `PMREMGenerator` as the light. The `AmbientLight` goes to 0, the sun gets warm and stands lower | 97, 72 |
| `haze` | `FogExp2` in the colour of the horizon | 5 |
| `shadow` | A shadow camera that fits the view, 4096 wide, `radius` | 1.5 |
| `textures`, `normal`, `rough` | Brick, tiles, asphalt and dust: one function gives height, colour and roughness for each point, and three pictures come from it | 60, 19, 1.1 |
| `paint` | `MeshPhysicalMaterial` with `clearcoat`, `RoundedBoxGeometry` in the same size, windows that mirror the sky, dust and dark seams | 8 |
| `needles` | Trees of cards with `alphaTest`, as high and wide as the cones | 5 |
| `grass` | 90,000 tufts in one draw, moved with the camera in `onBeforeCompile` | 12 |
| `hills` | Land and forest beyond the edge of the map | 5 |
| `ao` | `GTAOPass`, see below | 17 |
| `grade` | A small `ShaderPass` after `OutputPass` | 97 |

`UnrealBloomPass` changed as much as two equal pictures differ, and was taken out again. With everything the card took about 12 ms at 2560x1440 on an RTX 4060 where the plain game took about 2, `ao` 2.0 of them and `grass` 0.6, each measured once. Triangles went from 13,000 to 3.5 million, draws from 353 to 232.

What went wrong, or was known from the other pages and would have:

- **A brick as large as its wall.** A box has a `uv` from 0 to 1 on every side. Write it anew in metres, from position and normal, before the first picture goes on.
- **Every second frame was darker.** `EffectComposer` changes its two pictures by turns. `GTAOPass` read the depth of one of them, and the number of passes was odd. Draw the scene into a target of your own with a `depthTexture`, begin the chain with `TexturePass`, and hand that depth to `setGBuffer`.
- **Grass without dark roots.** Left alone, `GTAOPass` draws the scene again with its own material, which does not know what your shader moves. The depth from above cures this too.
- **Two equal pictures differed in 2 %.** `GTAOPass` makes its noise with `Math.random()`. Switch it off in both while you count the others: then it was 0.
- **Blue shadows.** A deep blue sky as the only light. The sky that lights got a `rayleigh` of 0.6, the one that is seen 1.8. That was not enough: the shaded road was still 49, 56, 66. With the light also multiplied by 1.22, 1, 0.8 it is 61, 56, 53.
- **A van of red plastic.** A strong red, a sharp clear coat and dust that nobody saw. What cured it: a darker red with less colour, `clearcoat` 0.3 with a roughness of 0.28, dust that is thick at the lower edge and thin above, dark seams with dirt beside them, and a few chips.
- **Black needles and blades.** On the back of a card three turns the normal over. Replace `#include <normal_fragment_begin>` with the plain `vNormal`.

## What each part needs

| Part | Renderer | Copy with it |
|---|---|---|
| `rain.ts`, `effects.ts` | Both | `rng.ts` from `templates/web/src`, and `settings.ts` as below |
| `cloth.ts` | Both | |
| `ragdoll.ts` | Both | Rapier: `parts.md` |
| `pool.ts`, `occlusion.ts`, `engine.ts`, `record.ts`, `follow.ts`, `glide.ts`, `lamps.ts`, `stick.ts`. `walk.ts` needs `follow.ts`, `free.ts` both | None | |
| `mirror.ts`, `wet.ts`, `levels.ts`, `bake-light.ts`, `sculpt.ts`, `drawn.ts` | `WebGPURenderer` | |
| `person.ts` | `WebGPURenderer` | `sculpt.ts` |
| `picture.ts`. `impostor.ts` needs it | `WebGPURenderer` | `settings.ts` |
| `soft-rain.ts` | `WebGPURenderer` | `rain.ts`, and a scene that is drawn after the smoothing |

The starter's settings would be a second menu beside the one of the game. Three lines stand in for them:

```ts
export const use = (_key: string, run: (value: any) => void): void => run(true); // call run again when your own menu changes "shake"
export const settings = { pictures: 'all' };
export type Settings = { quality: 'low' | 'medium' | 'high' };
```

The compiler accepted all of them with these lines, except `ragdoll.ts`, which was not tried here. Vite takes the `.ts` files into a JavaScript game as they are. A page without a build step cannot: `npx esbuild rain.ts --outfile=rain.js` is one way, which was not tried.

**A clock.** The parts take seconds and have no clock of their own. Hand over the one that stops when the game pauses, never `performance.now()`.

```js
const rain = createRain(scene, { size: 14, color: 0x8a94a6, stop: (x, z) => (underRoof(x, z) ? 3.1 : 0) });
rain.update(camera, seconds, 0.8);   // in the loop, after the camera has its place
```

## From WebGLRenderer to WebGPURenderer

Only for a part that asks for it, and a step of its own with a picture before and after. Commit it before the part comes.

- Import from `three/webgpu` in every file, make the renderer, then `await renderer.init()` before the first frame. It draws with WebGL 2 by itself where there is no WebGPU, and `forceWebGL: true` shows that.
- **`EffectComposer`, `onBeforeCompile` and `ShaderMaterial` do not come along.** A game that lives on them stays where it is: write the technique as a pass or a shader of its own way, or tell the person what the change would cost.
- Plain materials go on working. A material that reads a part must be a node material, such as `MeshStandardNodeMaterial`.
- **The sky got darker.** `WebGLRenderer` leaves the tone curve out for a colour in `scene.background`, `WebGPURenderer` does not: 11, 18, 32 became 1, 3, 13 here. Choose the colour again, and do not take this for the work of the part.
- With `traa` or motion blur in the picture, whatever moves in a shader must write `positionPrevious`: `still` in `parts.md`.

The wet floor, with the switch of each part:

```js
const p = positionWorld.xz, far = positionWorld.sub(cameraPosition).length(), clock = uniform(0);   // clock.value = seconds, in the loop
const rings = rainRings(p, far, clock), low = yourHeight(p);   // 0 is dry, 1 a puddle: from a noise picture, or the height of the ground
const mirror = planarMirror(scene, { out: (o) => o === floor || o === rain.splashes });   // for a floor at y = 0, else move mirror.target
mirror.uvNode = mirror.uvNode.add(rings.xy.mul(0.02).mul(low));
const slant = positionWorld.sub(cameraPosition).normalize().y.negate().oneMinus().pow(5).mul(0.96).add(0.04);
floor.material.emissiveNode = mirror.rgb.mul(slant.mul(low));   // a MeshStandardNodeMaterial. Lower roughness and darker colour where low is 1
```

## What to check

- Each switch changes what it should and nothing else. Here, at 1280x720: rain 1.2 % of the pixels, the mirror 1.9 %, the rings 0.1 %, and two equal pictures 0.
- The mirrored lamp lies under the lamp, and things that touch the floor meet their image.
- It also runs with `forceWebGL`: 0.9 % differed here, without an error.
- The game still passes its own tests, a pause stops the rain, and nothing keeps growing after a restart: call `dispose()` where a part has it.
- Draws and triangles again. A planar mirror draws the scene twice.
- The parts are under the MIT licence of this plugin: its notice goes into the credits of the game.

Time was not measured on the yard, and neither game had effects of its own. A game that already had an `EffectComposer` was not moved to `WebGPURenderer`.
