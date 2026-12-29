# three.js

`templates/three/main.ts` draws the same rules in 3D, so `sim.ts`, the bot and the play tests stay as they are. It was run
with three 0.187.0. For a scene that should look like a film, read `cinematic.md` first: it uses another renderer.

## Conventions

- 1 unit is 1 metre and Y is up. Characters in GLB files look along +Z, cameras and gun barrels along -Z. Write this into the brief, because
  every model must follow it.
- Draw many equal things with `InstancedMesh`. Set `count` each frame and `instanceMatrix.needsUpdate = true`.
- Turn on shadows for one directional light, and fit its shadow camera to the level.
- Limit the pixel ratio to 2.
- On a narrow screen keep the horizontal field of view constant. `resize()` in the template shows how.
- Score, messages and buttons are HTML above the canvas. `showHud(state)` in `hud.ts` writes them, and `audit()` returns the
  overlaps that `auditHud()` finds.
- Particles, trails and shake come from `effects.ts`. All bursts together are one draw call. `feel.md` has the numbers.

## Changed names

| Old | Now |
|---|---|
| `RGBELoader` | `HDRLoader` |
| `THREE.Clock` | `THREE.Timer`, with `timer.update(now)` in the loop |
| `renderer.outputEncoding` | `renderer.outputColorSpace` |

`EffectComposer` and its passes work in 0.187.0. End the chain with `OutputPass`. Add bloom only when something in the
scene should glow, and measure the frame time before and after. Begin with a threshold of 1.05, a strength of 0.25 to 0.45 and a
radius of 0.2 to 0.35.

## Materials and light

- Metal and gloss need surroundings. If a model is black or dull, check `scene.environment` before you change the material.
- Metalness and roughness to begin with: paint 0 and 0.5, bare metal 1 and 0.4, rubber 0 and 0.9, matt plastic 0 and 0.6.
- For something that glows use a dark colour with `emissive` and an `emissiveIntensity` of 1.5 to 3.5.
- Real glass (`transmission`) draws the scene twice. Use it for one or two things. Elsewhere take `transparent: true`,
  `opacity: 0.25` and `depthWrite: false`.
- Tell friend and enemy apart by brightness and shape as well as by hue.
- `NeutralToneMapping` keeps the colours you chose. `ACESFilmicToneMapping` looks more like film and washes bright colours out.
- Lamps that move cost the most: three on a computer, one on a phone. Keep them in the scene with intensity 0 instead of adding, removing
  or hiding them, because another number of lights makes every shader compile again. For many lamps `templates/parts/lamps.ts` moves a few lights to the nearest: "Fixed number of lights" in `fast.md`.

## Traps of WebGPURenderer

Met in one large game with three 0.187.0. None of them shows an error on the screen.

- **Settings in `userData` do not reach the shader.** Two materials that differ only there share one shader, so one gets the shadow or the edge of the
  other. Put the setting on the material itself as a string or a number: `Object.assign(material, { sunSide: 'ground' })`. Repeat it after `clone()`.
- **Velocity is not a distance in the picture.** It counts up the screen and from -1 to 1. Multiply it by `vec2(0.5, -0.5)` before you add
  it to a UV, or vertical blur runs the wrong way. `MotionBlur.js` leaves this to you, and also makes the picture about 6 % brighter with its 16 samples.
- **A vertex shader that moves things must also set `positionPrevious`.** Otherwise `traa` and the blur take the movement for none, and the thing smears.
  Skeletons and instances already do that in the library. A motion of your own on top counts twice and frays the edge, but only while the body runs.
- **Frozen shadow maps lose their shadows.** The parts of `SunLight` are fitted to the view. When the camera turns, an old map covers the wrong place.
  Let simple stand-ins throw the shadow instead, on a layer that only the shadow cameras see.
- **`GodraysNode` takes point and directional lights only.** It does not work with `SunLight`.
- **Noise in a large shader is dear.** Without `mx_noise_float` in the ground, the whole frame went from 5.2 to 2.4 ms. Use a texture.
- **Bones drift apart** when you add a lean to the pose of the last frame. Go back to the pose of the clip first, then add it.
- **Heavy loops belong in WebAssembly.** Cloth in TypeScript took 6 ms of every frame. One sweep over a height map took 65 ms in JavaScript and 3.5 ms in C. Work at the
  start blocks the page all the same: the dunes took 2 s, so show a still picture before it.
- **A refused shader leaves its object out and the game goes on.** The message goes to `renderer.onError`, which only writes to the console. Take it there, keep the old
  handler, and show or report it. `smoothstep` with the larger limit first is such a case: new Chrome draws it, Chrome 129 refuses the whole material.
- **WebGL 2 is no safe way out of that.** On one phone it drew everything, at 4 to 5 frames per second. Offer it, and repair the shader.
- **Never leave a shared setting changed across an `await`,** such as `renderer.depth` or the render target. The loop draws in between with the wrong value. Set it, call, put it
  back, and only then wait for the promise.
- **The library reads the name of the browser.** With "Android" in it, shadows take another path. Copy the user agent too when you test: `devices.md` in `playreel:playtest`.
- **Errors before the first frame stay silent** if the listener sits in the game itself, and a lost graphics card comes only through `renderer.onDeviceLost`.
  The template handles both: `starter.md`.

What a view costs: `scripts/measure.mjs`, described in `photoreal.md`. It works with both renderers.

## Physics with Rapier

```ts
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 60;   // the same step as the rules
world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5));
const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 4, 0));
world.createCollider(RAPIER.ColliderDesc.ball(0.5).setRestitution(0.4), body);
world.step();
```

Rapier runs in plain Node too, so physics can live in the rules and the bot can still play. Two runs of the same
scene gave identical positions. Call `world.step()` once per rule step. For a walking character use
`createCharacterController`, not a dynamic body.

These traps give no error. The first three were measured with 0.21.0.

- **A sensor stays silent.** It needs `.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)` and a queue:
  `const queue = new RAPIER.EventQueue(true)`, then `world.step(queue)`, then
  `queue.drainCollisionEvents((a, b, started) => { … })`.
- **A moving platform or a player on rails never touches a fixed sensor.** Add
  `.setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL)` to the collider.
- **A fast ball goes through a moving body.** 34 of 40 did. With `.setCcdEnabled(true)` none did. Fixed walls stopped them all
  without it, so turn it on only for bullets and balls.
- Move platforms as `kinematicPositionBased` with `setNextKinematicTranslation`, so that they carry what stands on them.
- Give moving bodies simple shapes. A `trimesh` is for the fixed level only.
- Copy positions from physics to the scene in one place, once per frame.
- On restart make a new `World` and call `free()` on the old one.

## Models

Load GLB files with `GLTFLoader`. Before you load one, look at it with `inspect_glb.py` from `playreel:assets`. Check
its size in metres, its triangles and its base height there: a wrong scale is hard to see inside the game. For people and animals
read `characters.md` in `playreel:assets`. For walls and rocks run `collide.py` from there: it writes boxes, cylinders and hulls that stop the
player, and with `--check` it names solid places that let the player through.

The build is one HTML file, so models, skies and sounds go into it as text. Take them as `?url&inline` and decode them yourself:

```ts
const files = import.meta.glob<string>('./art/*.{glb,hdr,mp3}', { eager: true, query: '?url&inline', import: 'default' });
const bytes = (path: string) => Uint8Array.from(atob(files[path].slice(files[path].indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
const rifle = await new GLTFLoader().parseAsync(bytes('./art/rifle.glb'), '');
const sky = new HDRLoader().parse(bytes('./art/sky.hdr')); // data, width, height and type for a DataTexture
const shot = await audio.decodeAudioData(bytes('./art/shot.mp3'));
```

For a release with separate files (`ship.md`) take `?url` without `&inline`, or everything stays inside the script.

Do not `fetch` an inlined address, because the rules of some frames forbid it. `?inline` without `url` gives an error for a GLB.
Text is a third bigger than the file, so shrink the pictures inside a model with `shrink_glb.py` from `playreel:assets` first.

What a picture may cost stands in `src/budget.ts`, and `tests/budget.spec.ts` counts it: "The budget" in `SKILL.md`. Its 100 draws and 200,000 triangles, and textures of 1024 pixels, are where to start for a phone. No phone was measured.
In the running game `renderer.info.render` has the numbers.

Count megabytes too. On the card a picture without compression takes width x height x 4 x 1.33 bytes, however small its file is: 2048 squared 22 MB, 1024 squared 5.6. Add them up with the shadow maps and the
screen buffers, and write the sum into the plan. Too much closes the tab of a phone without an error. No limit was measured here.
