# Twelve techniques by name

The two plainest words come first: **texture**, what a surface looks to be made of, and **shadow**, what holds a thing to the ground. A person who
says only these two has already asked for something that can be checked. The names below are finer ones.

Read this when the person says "make it realistic", or when a scene works and looks like plastic. "Realistic" names no change. A technique does,
and it can be checked. Moods and weather: "From words to techniques" in `cinematic.md`. Faults and their numbers: `look.md` in `playreel:playtest`.

All of it ran with three 0.187.0 in one small scene made by code: a ruin, a pool, a cloth, a drum and a lamp. The times are those of the graphics card,
an RTX 4060 on Linux at 2560x1440 with WebGPU. The flat scene took 1.1 ms, and 4.6 ms with all twelve. Every name on this page was read in that version
of three: a name from memory is often one from another year.

## Words people often ask for

They are not quite the twelve below, so here is where each one stands. All of them ran. A page in another file has the code, the usual failure and what it costs there.

| The word | Where |
|---|---|
| Procedural noise | First table |
| Normal mapping | First table, "Normal map" |
| PBR, physically based materials | No step of its own: roughness, metalness and `scene.environment`, first table and `photoreal.md` |
| Displacement | Hills: `landscape.md`. Walls whose edge shows the stones: `dungeon.md`. Ground that keeps marks: `offroad.md` |
| Shadow map | First table, "Soft sun shadow". For lamps: "Torch shadows" in `dungeon.md` |
| Contact shadows | `night-street.md`, "Four that were new here" |
| Roughness map | First table |
| Ambient occlusion | First table |
| Soft shadows | First table, "Soft sun shadow" |
| Atmospheric scattering, aerial perspective | Far hills: `offroad.md`. The sky after sunset: `evening.md` |
| Colour grading | "A second list: the lens and the film". For a night: `night-street.md` and `evening.md` |
| Planar reflection | First table. Wet road: `night-street.md`. Lake: `landscape.md` |
| Interior mapping, rooms behind glass | `night-street.md` |
| Rain ripples, drops on the lens | `night-street.md` |
| Many lamps | By number in a shader: `night-street.md`. A few with shadows: `dungeon.md` |
| Instancing | Grass and trees: `landscape.md`. Houses that differ: `night-street.md` |
| Skeletal animation | One figure: `characters.md` in `playreel:assets`. An army: `dungeon.md` |
| Particle system | `effects.ts`: `feel.md`. Mud and spray: `offroad.md`. Fire: `dungeon.md` |
| Rain particles | "Two that come with rain", `templates/parts/rain.ts` and `weather.md` |
| Screen space reflection | "Two that come with rain". For flat water: first table, "Planar reflection" |
| Motion blur | "A second list: the lens and the film" |
| Fresnel rim light | First table, "Fresnel rim" |
| Volumetric light, volumetric fog | First table, "Volumetric light". Plain fog that only grows with distance: `weather.md` |
| Emissive bloom | First table |
| ACES filmic tone mapping | First table, "ACES tone curve" |

Five whole places run with these together: `landscape.md` with `evening.md`, `offroad.md`, `night-street.md`, `dungeon.md`, and `race.md`, which adds volumetric clouds, light that bounces, a wet road and spray one after the other.
A last list changes no picture. It makes the game fast and small: `fast.md`.

## How to ask

Name the technique, the place, the amount and what would be wrong. Copy this and change the bold words:

> Same scene, same camera, same seed. Add one thing: **a normal map** on **the brick wall**, joints **2 cm deep**. It is wrong if **the joints stand out
> instead of in**, or if anything but the wall changes. Show me before, after, the difference made five times brighter, the share of pixels that changed, and the
> time of the graphics card for both.

## The twelve, in the order to add them

The tone curve is first, because every colour is chosen through it: put in at the end, it changes all of them. Light and shadow come before surfaces, because
a normal map and a roughness map show nothing without a light to answer to. Surfaces come before the lens, because haze and glow hide a bad one.
The last two columns are what each step added to the one above it: time of the graphics card, and the share of pixels that changed.

| Technique | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **ACES tone curve** `renderer.toneMapping = THREE.ACESFilmicToneMapping` | Bright colours clip to flat orange | Strong colours shift, and what was chosen without it looks darker | The sunny wall and the shaded one both keep their colour | 0.0 | 99 |
| **Soft sun shadow** `sun.castShadow`, `shadow.radius = 3` | Things float | The shadow map covers the whole world, so edges are blocks. Fit its camera to what is seen | Every foot touches its shadow | 0.2 | 7.8 |
| **Ambient occlusion** `ao` from `GTAONode.js` | Corners and gaps are as bright as open walls | Multiplied over the finished picture, it also dirties sunny places | The difference picture shows only corners and feet, and nothing in the open | 1.4 | 4.5 |
| **Procedural noise** made once into a texture, read at two sizes | One flat colour | Noise computed in the shader: 2.0 ms more for the same sand | No tile repeats at the far end | 0.2 | 60 |
| **Normal map** `normalMap` from `three/tsl` | Printed bricks | Green channel upside down, so joints stand out. No `uv` on the geometry, which three needs even when you read the map by position | Under a light from above, the upper edge of each brick is bright and the lower one dark | 0.3 | 14 |
| **Roughness map** `roughnessNode`, `metalnessNode` | Rust shines like steel, wet sand like dry | A metal with nothing to reflect is black: set `scene.environment` first | Rust stays dull when the camera moves, steel does not | 0.0 | 3.1 |
| **Subsurface scattering** `THREE.MeshSSSNodeMaterial` | A cloth in front of the sun is a dark board | The cloth throws its shadow on itself and goes out: `receiveShadow = false`, and then nothing else shades it either. `SSSNode.js` is something else, shadows found in the picture | The difference shows the cloth and nothing else, and its folds stay darker | 0.0 | 4.1 |
| **Planar reflection** `reflector` from `three/tsl` | Water shows the sky and not the cloth above it | It draws the scene again: 296 draws became 472, and the processor needed 2 ms more. For flat, still water only | The mirrored pole meets the real one at the edge | 0.2 | 2 |
| **Caustics** a web of light in `receivedShadowNode` | The bed of the pool looks dry | Added as glow, the web also shines in the shade. `mx_worley_noise_float` in the ground: 2.8 ms more | Stones in the shade have none | 0.2 | 1.3 |
| **Fresnel rim** the edge, on the side of the sun | A dark jar melts into a dark wall | In every material: the sand looks like snow | You can name the two or three things that have it | 0.0 | 0.5 |
| **Volumetric light**, often called volumetric fog: `godrays` from `GodraysNode.js` | The air is empty | The same share everywhere is a grey sheet | Bright towards the sun, clear away from it. Shafts need a small opening and a dark wall behind them. This scene showed none | 0.7 | 69 |
| **Emissive bloom** `bloom` from `BloomNode.js`, and a real light | A lamp is an orange sticker | Added instead of mixed in: 8.4 % of the picture was nearly white, mixed in 0.05 % | The lamp glows, a white wall does not, and the bricks around it are lit | 0.3 | 11 |

Each time is the fastest tenth of about 30 frames. From ambient occlusion on, some frames took up to 1.2 ms longer, and nobody found out why.
A pixel counts as changed when one of its channels moved by more than 10 of 255. Two runs of the same address differed in 0.01 %.

## Is it there? Count the pixels

"It is in the code" proves nothing. One desert game had a technique that was switched on, and switching it off changed under one percent of the picture.
So switch each one off and count:

```bash
node "<playreel:playtest>/scripts/compare.mjs" off.png on.png -o pair.png --threshold 10   # "changed": percent, and the box around them
ffmpeg -i off.png -i on.png -lavfi "blend=all_mode=difference,lutrgb=r=val*5:g=val*5:b=val*5" -frames:v 1 -update 1 diff.png
```

- **0 %, or what two equal runs give:** it does nothing. The switch is not connected, the material is not on the mesh, or a later pass draws over it.
- **A small share is right when the place is small.** Here the rim changed 0.5 % and it is one jar and one drum. Caustics changed 1.3 % and it is one pool.
  Name the place first, then look at the difference picture: it must be bright there and black everywhere else.
- **A small share for much time is the one to cut.** Ambient occlusion took 1.4 ms, the most of the twelve, for 4.5 %. It stays here because feet and
  corners need it. In a wide desert with few corners it may not be worth nearly a third of the frame.
- **A large share is no proof either.** Haze changed 69 % and can still be a grey sheet. The number says that it is there. The pair says if it is better.
- **Some faults show in the number.** A rim in every material: 64 % instead of 0.5. Bloom added instead of mixed in: nearly the whole picture instead of 11 %.
- **Some do not.** The normal map with the green channel upside down differed from the right one in 17 %. Both change the wall, and only the eye says which is right.

## One change at a time

1. Fix the camera, the seed and the clock of the water. Give every technique its own switch in the address, such as `?on=tone,shadow,ao`.
2. Take the picture and the time, with `scripts/measure.mjs` as in `photoreal.md`. Turn one thing on and take both again.
3. Count the changed pixels and look at the difference, as above. It must be black where nothing should change.
   Ambient occlusion is hard to see in the picture and clear in the difference.
4. Keep it only if the pair shows a gain: the look loop in `playreel:playtest`. More is not better.

## What to leave out

A judgement from this one scene, not a measurement:

| The picture | Leave out |
|---|---|
| Cartoon, flat colours | Normal and roughness maps, noise, ACES (take `NeutralToneMapping`). Keep the shadow, and one rim for the hero |
| Noon, clear air | Volumetric light, bloom |
| Overcast | The sun shadow and the rim. Ambient occlusion and roughness do the work |
| A phone | Ambient occlusion first, then volumetric light, then the reflection with its second drawing. No phone was measured |

**WebGL 2:** all twelve also ran with `forceWebGL: true`, without an error, and the pictures were the same. Volumetric light may cost much more there: the
frame went from 9 to 31 ms when it came in, once, with the card at a low clock. The other times with WebGL 2 say little for the same reason.

## A second list: the lens and the film

These four change no object. They change how a camera would have seen it, so they come last, after the twelve hold. Each was added alone to the scene with all twelve.

| Technique | It adds | Usual failure | Leave it out | ms | % |
|---|---|---|---|---|---|
| **Depth of field** `dof` from `DepthOfFieldNode.js` | The eye goes to one thing, and a far wall without detail is forgiven | The focus stays at one distance while the subject moves. Measure the distance to the subject in every frame | While the player aims or reads the ground. Keep it for a menu, a photo mode and a film | 1.4 | 8.1 |
| **Motion blur** `motionBlur` from `MotionBlur.js`, with `velocity` in the pass | A fast turn is a streak and not eight sharp pictures | It takes a texture: after bloom the picture is a sum, and three says `inputNode.sample is not a function` and draws nothing. Wrap it in `convertToTexture` | Above 90 pictures a second, and for anyone who gets sick from it: give it a switch | 0.4 | 1.9 |
| **Colour grading** `cdl` from `three/tsl`, or `lut3D` from `Lut3DNode.js` with a table | One mood over all places: warm lights, cool shadows, a little less colour | Used to repair light that is wrong. Run before the tone curve, it shifts colours that the curve then shifts again | While you still change lights and materials | 0.1 | 19 |
| **Film grain** `film` from `FilmNode.js` | Flat sky and smooth haze stop looking like a gradient | It only adds light: the mean of this picture went from 0.498 to 0.533. It moves in every frame, so a test that compares pictures fails | In pictures that a test compares, and in a small video file, where grain eats the bit rate | 0.1 | 52 |

Motion blur was counted while the camera moved sideways, 1.2 cm in each frame. Check it in a move, never in a still: with a still camera only 0.01 % passed the
threshold of 10. That hides a fault. The function also makes the whole picture a little brighter, and with a threshold of 2 nearly every pixel had changed.
All four together took 1.7 ms and changed 81 % of the picture, and no object in it is better. That is why they are not in the twelve.
The same folder of three has `chromaticAberration`, `lensflare`, `sharpen`, `lensDirt`, `bleach` and `rgbShift`. Those and `lut3D` were not run here. "Leave it out" is a judgement.

```js
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { film } from 'three/addons/tsl/display/FilmNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
world.setMRT(mrt({ output, velocity })); // traa needs the same
image = dof(image, world.getViewZNode(), 5.6, 3, 2); // metres to the subject, metres until it is fully soft, size of the discs
image = motionBlur(convertToTexture(image), world.getTextureNode('velocity').mul(vec2(0.5, -0.5))); // why: three.md
const pipeline = new THREE.RenderPipeline(renderer, image);
// Grading and grain work on finished colours: run the tone curve here, and tell the pipeline not to run it again.
image = renderOutput(image); pipeline.outputColorTransform = false;
image = cdl(image, vec3(1.06, 1, 0.92), vec3(0, 0.008, 0.02), vec3(1.08), float(0.9)); // slope, offset, power, saturation
pipeline.outputNode = film(image, float(0.12));
```

## Two that come with rain

A wet floor mirrors, and drops fall in front of it. Both were added to the scene with all twelve, later than the tables above and measured on their own: with and without in turns,
two or three times each. Do not add these times to the others. For the reflection a floor of polished stone was laid in front of the walls.

| Technique | It adds | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **Screen space reflection** `ssr` from `SSRNode.js` | The jar, the lamp and the bricks stand in the floor, also on ground that is not flat | It mirrors only what is on the screen. With the camera turned down, the lamp left the picture and its reflection was cut off with it | Things that touch the floor meet their reflection, and nothing important stands just outside the picture | 5.1, at half size 1.6 | 4.9 |
| **Rain particles** `rain.ts` in `templates/parts` | Weather, and a sense of depth | One grey line for each drop at one speed looks like scratches on the lens. By day against a bright sky it is hardly there | A burst of pictures shows streaks in three lengths, at a slant, in front of something dark | 0.1 or less | 0.3 for 1,000 drops, 1.7 for 5,000 |

- **Half size is the setting to start with.** `resolutionScale = 0.5` changed 0.18 % of the picture. `quality` 0.25 at full size still took 3.2 ms.
- **It needs three things from a pass:** depth, normals, and how much and how sharply each point mirrors. The pass for ambient occlusion already has the first two. A second pass of its own
  would draw the scene once more: 105 draws here.
- **Stone and water stay dull with their real metalness of 0.** In the simple mode the node multiplies the reflection by `metalnessNode`, also with `reflectNonMetals: true`. With the plain
  value only the metal things changed, 0.6 % of the picture, and the floor not at all. So the code below hands over a share made from angle and roughness.
- **Take away what was there before.** Where a ray hits something, the sky that the floor showed there must go. Added on top, the reflection of a dark jar makes the floor brighter.
- **Transparent things are not in that pass.** The bed of the pool mirrored the cloth through the water, until its share was set to 0 below the surface.
- **Noise:** the simple mode had none. The other one, `stochastic: true`, is noisy by its own description and wants a denoiser. It was not run.

Which reflection: the **planar** one for one flat surface, such as still water. It took 0.2 ms of the card here, and 2 ms of the processor for the second drawing. It also shows what is outside the picture.
**Screen space** for uneven wet ground, or for floors at several heights. The **environment map** for all else: rough things, small things, a phone. It costs next to nothing and knows the
sky, not the jar beside it. Keep it under the screen space reflection too, because it fills in where a ray finds nothing. This choice is a judgement from one scene.

WebGL 2 drew the same pictures: 0.01 % differed, for the reflection and for the rain. The times
there say nothing: about 33 ms with and without, at both sizes of window that were tried, which is the wait between two pictures and not the work.

```js
import { ssr } from 'three/addons/tsl/display/SSRNode.js'; // all other names come from three/tsl
// How much a point mirrors: metal all of it, everything else by the angle, rough things nothing, and nothing under water.
// WATER is the height of the water. No water in the scene: leave out the last factor, or a floor below that height mirrors nothing.
const slant = float(1).sub(normalView.dot(positionViewDirection).saturate()).pow(5);
const shine = metalness.max(slant.mul(0.96).add(0.04)).mul(roughness.smoothstep(0.5, 0.1)).mul(positionWorld.y.step(WATER));
before.setMRT(mrt({ output: normalView, shine: vec2(shine, roughness) })); // the pass of the ambient occlusion, see below
const wet = before.getTextureNode('shine');
const mirrored = ssr(image, before.getTextureNode('depth'), before.getTextureNode(), { metalnessNode: wet.r, roughnessNode: wet.g });
mirrored.resolutionScale = 0.5; mirrored.maxDistance.value = 4; mirrored.thickness.value = 0.15; // metres: how far from the floor a thing may be, how thick things are
const seen = mirrored.getTextureNode(); // alpha is above 0 where a ray hit something
image = vec4(image.rgb.mul(float(1).sub(wet.r.mul(seen.a.min(1)))).add(seen.rgb), 1); // before haze, traa and bloom
```

Both mirrors are ready in `templates/parts/mirror.ts`, with what this scene and the wet race taught. The rain is a file to copy. How to call it, and what it costs the processor: "Drawing it" in `weather.md`.

## The code that ran

Only names were shortened. `sun` is a `DirectionalLight` with a shadow, and `toSun` points to it. `world` is `pass(scene, camera, { samples: 0 })`, `depth` its depth texture
and `image` the picture so far. `wall`, `cloth`, `bed` and `jar` are materials. The numbers fit this scene: start there, then look.

```js
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js'; // all other names come from three/tsl, and THREE from three/webgpu
// Ambient occlusion: a pass of its own for the normals. It darkens the light of the sky only, not the sun.
const before = pass(scene, camera, { samples: 0 }); before.setMRT(mrt({ output: normalView })); before.transparent = false;
const shade = ao(before.getTextureNode('depth'), before.getTextureNode(), camera);
shade.resolutionScale = 0.5; shade.radius.value = 0.45; shade.useTemporalFiltering = true; // needs traa, see cinematic.md. Full size: 3.5 ms more
world.contextNode = builtinAOContext(shade.getTextureNode().sample(screenUV).r);
wall.normalNode = normalMap(texture(bricks, uv().div(2)), vec2(1.1)); // vec2(1.1, -1.1) turns the green channel over
// Cloth with the sun behind it. Where it is seen at a slant it is thicker, so folds stay dark.
const cloth = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
cloth.thicknessColorNode = dye.mul(vec3(1, 0.72, 0.5)).mul(normalView.dot(positionViewDirection).abs().pow(2));
cloth.thicknessDistortionNode = float(0.25); cloth.thicknessAmbientNode = float(0.05); cloth.thicknessPowerNode = float(1.5);
cloth.thicknessScaleNode = float(0.85); cloth.thicknessAttenuationNode = float(0.8);
// Still water: the flatter you look, the more it mirrors.
const mirror = reflector({ resolutionScale: 0.5 });
mirror.target.rotation.x = -Math.PI / 2; mirror.target.position.copy(water.position); scene.add(mirror.target);
mirror.uvNode = mirror.uvNode.add(ripple.mul(0.004));
const look = positionWorld.sub(cameraPosition).normalize(), share = float(0.02).add(float(0.98).mul(float(1).sub(look.y.negate().saturate()).pow(5)));
water.material.colorNode = mix(vec3(0.03, 0.09, 0.08), mirror.rgb, share.div(share.add(0.22))); water.material.opacityNode = share.add(0.22).min(1);
// Caustics: they multiply the sun, so shade stays shade. `web` is a texture of bright lines between cells.
bed.receivedShadowNode = Fn(([shadow]) => {
  const p = positionWorld.xz.sub(vec2(toSun.x, toSun.z).div(toSun.y).mul(positionWorld.y)).mul(3.6);
  const bent = p.add(vec2(p.y.mul(1.3).add(time).sin(), p.x.mul(1.1).sub(time).sin()).mul(0.2));
  const lines = texture(web, bent.div(8)).r.mul(texture(web, bent.div(11).add(time.mul(0.02))).r.add(0.35));
  return shadow.mul(mix(float(1), lines.mul(5).add(0.45), positionWorld.y.smoothstep(WATER, WATER - 0.05)));
});
// Rim: only for the jar and the drum. The last factor keeps flat tops from glowing.
const edge = float(1).sub(normalView.dot(positionViewDirection).saturate()).pow(5), side = normalView.dot(cameraViewMatrix.transformDirection(vec3(toSun))).smoothstep(-0.2, 0.5);
jar.emissiveNode = color(sun.color).mul(edge.mul(side).mul(normalWorld.y.abs().oneMinus()).mul(3));
// Air: dust throws light forward, so the share grows towards the sun.
const beams = godrays(depth, camera, sun);
beams.resolutionScale = 0.5; beams.raymarchSteps.value = 24; beams.density.value = 6; beams.maxDensity.value = 0.6; beams.distanceAttenuation.value = 0;
const ray = uniform(camera.matrixWorld).mul(vec4(getViewPosition(screenUV, float(0.5), uniform(camera.projectionMatrixInverse)).normalize(), 0)).xyz;
const dust = bilateralBlur(beams.getTextureNode(), 1, 4, 0.1).getTextureNode().sample(screenUV).r.mul(ray.dot(vec3(toSun)).max(0).pow(2).mul(0.8).add(0.04));
image = vec4(mix(image.rgb, HAZE.mul(1.5), dust), 1);
// Bloom: after traa, limited, and mixed in at 6 %. The lamp has emissiveIntensity 14 and a PointLight beside it.
image = vec4(mix(image.rgb.min(8), bloom(image.min(8), 1, 0.6, 0).rgb.div(3), 0.06), 1);
```
