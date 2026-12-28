# A cinematic 3D look

Read this when the person wants a game that looks like a film: low sun, haze, long shadows, speed. An example is a
downhill ride on a coast road at golden hour.

## Start

After the 3D step in `SKILL.md`, which also copies `effects.ts` and `hud.ts`:

```
cp "<this skill>/templates/cinematic/"*.ts "<this skill>/templates/parts/"{picture,sculpt,person}.ts src/
npm run typecheck && npm run play
```

You get a road above the sea with a rider on a long board. It uses the rules of the 2D starter, so the bot and the play tests
still pass. It downloads nothing, and the build is one HTML file of about 0.9 MB.

| File | Holds |
|---|---|
| `look.ts` | Sun, sky, haze, shadows and lens. Works for any outdoor scene. The numbers are in `LOOK` |
| `road.ts` | The line of the road: where it bends, rises and tilts |
| `world.ts` | The road, the ground, the water, the grass and the poles. Replace it for another place. A mountain lake with a forest and a hut is ready: `landscape.md` |
| `rider.ts` | The rider and the board. Clothes and colours are the first lines. The body comes from `person.ts`: `parts.md` |
| `main.ts` | Draws the state, moves the camera |

On an M3 Pro it ran at 60 frames per second at 2560x1440, with WebGPU and with WebGL 2. Phones and weaker machines
were not measured. On an RTX 4060 the graphics card needs 4.7 to 5.4 ms for a picture of that size.
`keepUp()` lowers the resolution when frames take too long.

Headless Chromium on Linux draws with the processor unless flags tell it to use the card. The tests set them when they see a card. With the
RTX 4060 all page tests then took 34 seconds, drawn with WebGL 2, because that browser offered no WebGPU.

A cloud sandbox or a CI server often has no card, or no Vulkan driver for it. There one picture takes a second or much longer, and most of the
full test run fails at its time limit. Fewer effects hardly help. Test the rules with `npm run bot`, and the picture with the short run:

```
npm run play -- -g "starts|fits" --workers=1 --timeout=600000
```

With the card hidden, these 3 tests took 7 minutes on the same computer.

Press T in the running game. Every number in `LOOK` has a slider there, so the person can set the light and send you
"Copy changes".

## What to promise

- **Reachable in one session:** the light, the weather and the sense of speed of such a game, with simple shapes.
- **Takes many rounds:** a rider who bears a look from close by, a varied road, tricks, rivals, sound.
- **A project of its own:** close to photographs. Read `photoreal.md` for the route, the budget and the limits.

Say which of these the person will get, before you start.

## Order of work

1. **Pick one picture.** Write down the hour, the weather, the camera height and what fills the screen. Ask for a
   reference picture, or describe one in a sentence.
2. **Finish one stretch first.** Bring 100 metres to the final quality before you build the second kilometre.
3. **Light, then shapes, then surfaces, then the lens.** Bloom cannot save a scene that is badly lit.
4. **Compare one change at a time**, with the look loop in section 4 of `playreel:playtest`. `?off=bloom,blur,grain,vignette,traa`
   turns effects off, and `?off=webgpu` shows what a browser without WebGPU gets.
5. **Judge it in motion.** Play for ten seconds and record the burst. A still hides flicker, popping and a camera
   that shakes. `flicker.mjs` in `playreel:playtest` finds the places that flicker in a film of a slow, steady camera with
   the grain off. It misses light that stays on or off for several frames.
6. **Then the hero.** The player looks at the rider all the time, so the largest part of the model budget goes there. Take a
   ready-made person, as `characters.md` in `playreel:assets` describes. To put hands on a handlebar or feet on a board, turn the
   two upper bones of each limb with `reach()` from `templates/first-person/viewmodel.ts`.

## From words to techniques

A mood is in this table. For one technique at a time, such as a normal map or caustics, read `techniques.md`.

| The person says | Do this |
|---|---|
| golden hour, warm | Sun 5 to 12 degrees high, orange light, blue shadows from the sky. `sunElevation`, `sunColor`, `skyLight` |
| hazy, dreamy, depth | Haze that takes its colour from the sky behind it. `hazeDensity` |
| fast | A low camera close behind, motion blur (`blur` is the share of the frame that the shutter is open), a wider lens at speed, things close to the road |
| heavy, real | The camera arrives late, the body leans before it turns, dust and small shakes on contact |
| wet | Lower `roughnessNode` in patches, and let the sky reflect in it |
| rain, snow, fog, night | Read `weather.md` |
| lush | More grass near the camera, two heights, wind that moves in waves |
| sparkling water | A moving `normalNode` and low roughness, rising with the distance. Take the slope of the waves straight from a noise. `bumpMap` asks the next pixel, which is 30 m away out at sea: grey water with a flame on it |
| like a film | 24 to 40 degree lens for stills, `grain` and `vignette` low, highlights that keep their colour |
| cartoon | Do not use this template. Use flat colours, one light and an outline |

## Rules that save hours

- Use the WebGPU build everywhere: `import * as THREE from 'three/webgpu'`. Mixing it with `three` loads the library twice.
- The class for effects is `RenderPipeline`. Until release 183 it was `PostProcessing`, and many examples still say so.
- `EffectComposer` belongs to `WebGLRenderer`. It does not work with `WebGPURenderer`.
- `await renderer.init()` before you make the environment light.
- Limit the brightness before bloom, and mix the glow in instead of adding it. Added, the glow of the low sun made 14.7 % of one picture nearly white.
  Mixed in at 5 %, with a slightly darker sky, it was 8.3 %. Photographs towards the sun mostly have 0.4 to 5 %, so there is room left.
- Hide the sun disc while you make the environment light, or the sun lights the scene twice.
- `traa` needs `antialias: false` and `samples: 0`. It also needs the `velocity` output, as `motionBlur` does.
- `SunLight` splits the shadow into a sharp part near the camera and a soft part far away. Register it with
  `SunLight.registerNode(SunLightNode)`.
- Move plants in `positionNode`. Give grass the normal of the ground, or it flickers between light and dark.
- Fill a ring of chunks again in front of the player. A kilometre of grass in memory is a slow start.
- Smoke, glass and particles need `mrtNode = mrt({ velocity: vec4(0) })` on their material. Without it they smear.
- `instanceColor` must exist before the first frame. Added later, every instance stays white with `WebGPURenderer`.
- Compile before you show: `await look.warm(scene, look.render)` before `harness.ready()`. What it saved: "Compile before play" in `fast.md`.
- In test mode the world stands still between steps, so pictures from the tests show no motion blur. Run
  `npm run build && npm run live -- ArrowRight` for pictures and frame times of live play.

## Better parts

- **Sky:** a Poly Haven HDRI (CC0) through `HDRLoader`, for the light and the background. Match `SunLight` to its sun.
- **Ground and road:** textures with colour, normal and roughness maps from Poly Haven or ambientCG. Keep the noise from
  `world.ts` on top, so the repeat does not show.
- **Models:** `playreel:assets` finds them, or builds them in Blender. Check each one with `inspect_glb.py`. Make a scan light with
  `shrink_glb.py --tris`, and let `collide.py` write what stops the player.
- **Baked light:** Blender Cycles can bake shadow and bounce light into a texture for `lightMap`. Bake only what never moves.
- **Falls, capes, flags, a clip to share:** `parts.md`. These parts were run.
- **Sound that follows the speed:** see "Sound that follows a number" in `audio.md` in `playreel:assets`.
- **Trees and rocks far away:** fewer and larger parts, then flat cards. `landscape.md` has the code.

Sky, ground textures and baked light were not run while this page was written. Enter every download into the licence ledger.

## Finished means

- The play tests pass, and the picture of live play has blur, shadow and sun where the reference has them.
- You compared the reference with your picture and named three differences. The person knows them. `compare.mjs` in `playreel:playtest` measures both.
- The cost was measured on the machine you have, with `scripts/measure.mjs` as `photoreal.md` shows. Say which machine, and say that others were not measured.
- It also runs with `?off=webgpu`.
