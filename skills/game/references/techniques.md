# Techniques by name

Read this when the person says "make it realistic", or when a scene works and looks like plastic. "Realistic" names no change. A technique does, and it can be checked.
Every word a person may say is in `words.md`, with the one place that explains it. This page has the rule for all of them, and eighteen that fit any scene: twelve for the scene, four for the lens, two for rain.
The code that ran is in `techniques-code.md`. Faults and their numbers: `look.md` in `playreel:playtest`. Speed and size: `fast.md`.

**First look which renderer the game has.** All that comes from `three/tsl` or `three/addons/tsl/` needs `WebGPURenderer`. With `WebGLRenderer`, as in the plain 3D starter, `normalNode` changed 0 pixels without a word, and a node material
stopped the page: `Cannot read properties of undefined (reading 'replace')`. `existing-game.md` has both ways: "From WebGLRenderer to WebGPURenderer", and "It looks like plastic" for a game that stays. A young game from the plain starter takes the view of `cinematic.md`.

## The rule for every technique

The other pages point here and add only what is different there.

1. **Name it:** the technique, the place, the amount, and what would be wrong. "It is too smooth" is a wish. This is a request, to copy with other bold words:
   > Same scene, same camera, same seed. Add one thing: **a normal map** on **the brick wall**, joints **2 cm deep**. It is wrong if **the joints stand out instead of in**, or if anything but the wall changes.
   > Show me before, after, the difference made five times brighter, the share of pixels that changed, and the time of the graphics card for both.
2. **One at a time,** from the same camera, with the same seed, while the clock of wind and water stands still.
3. **Switch it off and count.** "It is in the code" proves nothing. One game had a technique that was switched on, and it changed under one percent of the picture.
4. **Look** at the pair and at the difference. It must be bright at the place you named and black everywhere else. For what moves, look at a burst of pictures.
5. **Leave out what gives nothing.** Keep it only if the pair shows a gain. More is not better.

**The switches are the same in all scenes.** `?off=ao,mist` takes two away, and `?off=webgpu` draws with WebGL 2. Scenes that are built word by word also know `?on=pbr,bloom`, only these, and `?words=4`, the first four. `?hour=20.3` is
the hour of the lake. `?test=1&cam=side` looks from another place where a scene has such places. In your own scene ask `off.has('name')`, from `look.ts`. A view without that file
gets the line `const off = new Set((new URLSearchParams(location.search).get('off') ?? '').split(','));`.

```bash
# while `npm run dev` runs in another terminal
node "<this skill>/scripts/measure.mjs" start --url 'http://localhost:5173/?off=ao' --against http://localhost:5173   # time, by turns. More: photoreal.md
node compare.mjs off.png on.png -o pair.png --threshold 10   # from playreel:playtest. "changed": percent, and the box around them
ffmpeg -i off.png -i on.png -lavfi "blend=all_mode=difference,lutrgb=r=val*5:g=val*5:b=val*5" -frames:v 1 -update 1 diff.png
```

**What the columns mean, on every page.** **ms** is the time of the graphics card, the fastest tenth of about 30 frames, with and without this one thing. **%** is the share of pixels that changed: one channel moved by more than 10 of 255.
Where a page names no other machine, it is an RTX 4060 on Linux at 2560x1440 with WebGPU and three 0.187.0. That card had other work too, so each page says how far its small numbers can be trusted. **No phone was measured on any page.**
Under "What went wrong here" each scene page lists faults that were seen in a picture of that scene, and what cured them.

How to read the share:

- **0 %, or what two equal runs give:** it does nothing. The switch is not connected, the material is not on the mesh, or a later pass draws over it.
- **A small share is right when the place is small.** The rim changed 0.5 %, and it is one jar and one drum.
- **A small share for much time is the one to cut.** Ambient occlusion took the most of the twelve for 4.5 %. It stays here because feet and corners need it. In a wide desert it may not be worth it.
- **A large share is no proof either.** Haze changed 69 % and can still be a grey sheet. The number says that it is there, the pair says if it is better.
- **Some faults show in the number.** A rim in every material: 64 % and not 0.5. **Some do not:** the normal map with its green channel upside down differed from the right one in 17 %, and only the eye says which is right.

## Twelve for the scene, in the order to add them

They ran in one small scene made by code: a ruin, a pool, a cloth, a drum and a lamp. The flat scene took 1.1 ms, and 4.6 ms with all twelve. The tone curve is first, because every colour is chosen through it.
Light and shadow come before surfaces, because a normal map shows nothing without a light to answer to. Surfaces come before the lens, because haze and glow hide a bad one.
Two words stand under all of them. A **texture** is a picture laid on a surface: its colour, and in further pictures its bumps and its gloss. A **shadow** says where a thing stands.
The last two columns are what each step added to the one above it.

| Technique | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **ACES tone mapping** `renderer.toneMapping = THREE.ACESFilmicToneMapping` | Bright colours clip to flat orange | Strong colours shift, and what was chosen without it looks darker | The sunny wall and the shaded one both keep their colour | 0.0 | 99 |
| **Soft shadows** `sun.castShadow`, `shadow.radius = 3` | Things float | The shadow map covers the whole world, so edges are blocks. Fit its camera to what is seen | Every foot touches its shadow | 0.2 | 7.8 |
| **Ambient occlusion** `ao` from `GTAONode.js` | Corners and gaps are as bright as open walls | Multiplied over the finished picture, it also dirties sunny places | The difference picture shows only corners and feet, and nothing in the open | 1.4 | 4.5 |
| **Procedural noise** made once into a texture, read at two sizes | One flat colour | Noise computed in the shader: 2.0 ms more for the same sand | No tile repeats at the far end | 0.2 | 60 |
| **Normal map** `normalMap` from `three/tsl` | Printed bricks | Green channel upside down, so joints stand out. No `uv` on the geometry, which three needs even when you read the map by position | Under a light from above, the upper edge of each brick is bright and the lower one dark | 0.3 | 14 |
| **Roughness map** `roughnessNode`, `metalnessNode` | Rust shines like steel, wet sand like dry | A metal with nothing to reflect is black: set `scene.environment` first | Rust stays dull when the camera moves, steel does not | 0.0 | 3.1 |
| **Subsurface scattering** `THREE.MeshSSSNodeMaterial` | A cloth in front of the sun is a dark board | The cloth throws its shadow on itself and goes out: `receiveShadow = false`, and then nothing else shades it either. `SSSNode.js` is something else, shadows found in the picture | The difference shows the cloth and nothing else, and its folds stay darker | 0.0 | 4.1 |
| **Planar reflection** `reflector` from `three/tsl` | Water shows the sky and not the cloth above it | It draws the scene again: 296 draws became 472, and the processor needed 2 ms more. For flat, still water only | The mirrored pole meets the real one at the edge | 0.2 | 2 |
| **Caustics** a web of light in `receivedShadowNode` | The bed of the pool looks dry | Added as glow, the web also shines in the shade. `mx_worley_noise_float` in the ground: 2.8 ms more | Stones in the shade have none | 0.2 | 1.3 |
| **Fresnel rim** the edge, on the side of the sun | A dark jar melts into a dark wall | In every material: the sand looks like snow | You can name the two or three things that have it | 0.0 | 0.5 |
| **Volumetric light** `godrays` from `GodraysNode.js` | The air is empty | The same share everywhere is a grey sheet | Bright towards the sun, clear away from it. Shafts need a small opening and a dark wall behind them. This scene showed none | 0.7 | 69 |
| **Emissive bloom** `bloom` from `BloomNode.js`, and a real light | A lamp is an orange sticker | Added instead of mixed in: 8.4 % of the picture was nearly white, mixed in 0.05 % | The lamp glows, a white wall does not, and the bricks around it are lit | 0.3 | 11 |

**A shadow from outside the picture** (gobo): the leaves of a tree or the bars of a window fall across an empty floor, and nobody sees the tree. Put a flat cut-out between sun and ground, inside the shadow camera, with `castShadow = true`. Where it could come into view,
give it `colorWrite: false, depthWrite: false`: with `WebGLRenderer`, and with `WebGPURenderer` on WebGL 2, the card itself changed 0 pixels and its shadow stayed. WebGPU itself and a card with holes were not tried.

Two equal runs differed in 0.01 %. From ambient occlusion on, some frames took up to 1.2 ms longer, and nobody found out why.

**WebGL 2:** all twelve also ran with `forceWebGL: true`, without an error, and the pictures were the same. Volumetric light may cost much more there: the frame went from 9 to 31 ms when it came in, once, with the card at a low clock.

## Four for the lens

They change no object, only how a camera would have seen it, so they come last. Each was added alone to the scene with all twelve.

| Technique | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **Depth of field** `dof` from `DepthOfFieldNode.js` | A far wall shows that it has no detail | The focus stays at one distance while the subject moves. Measure the distance in every frame | The subject is sharp in every picture of a burst | 1.4 | 8.1 |
| **Motion blur** `motionBlur` from `MotionBlur.js`, with `velocity` in the pass | A fast turn is eight sharp pictures | It takes a texture: after bloom the picture is a sum, and three says `inputNode.sample is not a function` and draws nothing. Wrap it in `convertToTexture` | Streaks in a move, and nothing in a still: with a still camera 0.01 % changed | 0.4 | 1.9 |
| **Colour grading** `cdl` from `three/tsl`, or `lut3D` from `Lut3DNode.js` with a table | Each place has a mood of its own | Used to repair light that is wrong. Run before the tone curve, it shifts colours that the curve then shifts again | Warm lights, cool shadows, and black stays black | 0.1 | 19 |
| **Film grain** `film` from `FilmNode.js` | Flat sky and smooth haze look like a gradient | It only adds light: the mean of this picture went from 0.498 to 0.533 | You see it only when you look for it | 0.1 | 52 |

Motion blur was counted while the camera moved sideways, 1.2 cm in each frame. The function also makes the whole picture a little brighter: with a threshold of 2 nearly every pixel had changed.
`chromaticAberration`, `lensflare`, `sharpen`, `lensDirt`, `bleach`, `rgbShift` and `lut3D` are in the same folder of three and were not run.

## Two that come with rain

Added to the scene with all twelve and measured on their own, two or three times by turns. For the reflection a floor of polished stone was laid in front of the walls.

| Technique | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **Screen space reflection** `ssr` from `SSRNode.js`, ready in `parts/mirror.ts` | Uneven wet ground mirrors only the sky | It mirrors only what is on the screen. With the camera turned down, the lamp left the picture and its reflection was cut off with it | Things that touch the floor meet their reflection, and nothing important stands just outside the picture | 5.1, at half size 1.6 | 4.9 |
| **Rain particles** `parts/rain.ts`: `weather.md` | The ground is wet and nothing falls | One grey line for each drop at one speed looks like scratches on the lens. By day against a bright sky it is hardly there | A burst shows streaks in three lengths, at a slant, in front of something dark | 0.1 or less | 0.3 for 1,000 drops, 1.7 for 5,000 |

**Which reflection?** The **planar** one for one flat surface, such as still water or a flat road: it also shows what is outside the picture, but draws the scene a second time. One such mirror serves every water at one height, so lay all pools of a floor level with each other from the start. **Screen space** for uneven wet ground or floors at several heights.
The **environment map** for all else: rough things, small things, a phone. It costs next to nothing and knows the sky, not the jar beside it. Keep it under the screen space reflection too, because it fills in where a ray finds nothing.
This choice is a judgement from one scene. `night-street.md` and `race.md` have one of each at work.

## What to leave out

A judgement from this one scene, not a measurement:

| The picture | Leave out |
|---|---|
| Cartoon, flat colours | Normal and roughness maps, noise, ACES (take `NeutralToneMapping`). Keep the shadow, and one rim for the hero |
| Noon, clear air | Volumetric light, bloom |
| Overcast | The sun shadow and the rim. Ambient occlusion and roughness do the work |
| The player aims or reads the ground | Depth of field. Keep it for a menu, a photo mode and a film |
| Above 90 pictures a second, or somebody gets sick | Motion blur. Give it a switch |
| Pictures that a test compares, a small video file | Film grain: it moves in every frame and eats the bit rate |
| You still change lights and materials | Colour grading |
| A phone | Ambient occlusion first, then volumetric light, then the reflection with its second drawing |
