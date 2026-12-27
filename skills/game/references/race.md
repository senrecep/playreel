# A car race, ten words long

One race on a mountain road, drawn eleven times. It starts with boxes on flat green. Each word adds one technique and keeps the ones before, from "Blender" to "bloom". Read this when somebody says
"make it realistic" and does not know what to ask for next, or needs a car race, clouds with a body, light that bounces, a wet road or spray. The car is one small GLB, made by a script in the
template. Everything else is made by code when the page starts, and nothing is downloaded.

## Start

Make the cinematic game as in `cinematic.md`, then copy the land, the rain and the race over it. The last two lines take out two shell tests that ask for a player who moves in pixels, and correct the keys in the menu:

```bash
cp "<skill>/templates/landscape/"*.ts "<skill>/templates/parts/rain.ts" "<skill>/templates/offroad/src/input.ts" src/
cp -R "<skill>/templates/race/." .             # its own rules, view, car and tests
perl -0pi -e "s/  test\('a second finger works.*?(?=  test\('two fingers)//s; s/test\('two tabs that change.*?(?=^test\()//ms" tests/shell.spec.ts
perl -pi -e "s/\['Move', .*\]/['Drive', 'Arrows, or W, A, S and D. On a phone hold a side of the screen and the car drives there. Both sides brake'],\n  ['Words', 'N and B add and take away a technique']/" src/menu.ts
npm run bot && npm run typecheck && npm run play
```

`?words=4` stops after the fourth word, and the later ones are not even built. `?off=clouds,bloom` takes single ones away. N and B go through the words while the race runs on, and `?film=1` does it alone, two seconds for each.
`?test=1&cam=side` looks from another place: `front`, `low`, `wheel`, `high`, `back`, `nose`, `three`, `road`. `scenario('at-1200')` puts the field at 1200 m.

**Another car:** change the numbers in `blender/car.py` and run the line at its top. Or get a model with `playreel:assets`, record its licence, and load it in `src/cars.ts`, which paints by the names of the materials.

## The ten words

**ms** is the time of the graphics card for the whole picture up to this word. **%** is the share of pixels that changed against the word before. Same seed, same moment, same camera.

| Word, switch | What a person says | What it adds | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|---|
| 0, `boxes` | "This is what I got" | Boxes, a flat field, a blue wall | | | 1.6 | |
| 1, `blender` | "The boxes must be cars" | A shape: car, land, rails | Every edge is sharp, so no edge catches light. Bevel them | You know the car by its outline alone | 2.5 | 59 |
| 2, `pbr` | "It looks like plastic" | Paint under clear coat, carbon, rubber, glass, bare metal | One roughness for all. And pink paint, see below | You can name each material with the colours taken away | 2.5 | 64 |
| 3, `normal` | "The road is too smooth" | Grain, joints and seams that catch the light | Grain as large as cobbles. A stone in asphalt has 1 cm | It shows against the sun and is gone at 30 m | 2.6 | 5 |
| 4, `instancing` | "It is empty" | 24,000 trees, 63,000 tufts of grass | All of one size, in rows, and some on the road | No two trees beside each other are equal | 4.5 | 19 |
| 5, `clouds` | "The sky is a blue wall" | Clouds with a body. Haze, mirror and sky light come from them | A pattern painted on a ball | Base dark, edge towards the sun bright | 4.5 | 98 |
| 6, `shadow` | "The cars float" | The shadow of the sun, of trees and of mountains | It ends 170 m away, or swims with the camera | The wheel meets its shadow | 5.3 | 20 |
| 7, `gi` | "It looks cut out and pasted" | Light from ground, slopes and cars. Dark where the sky is hidden | Turned up until all is grey | The road beside a red car is a little red | 5.6 | 13 |
| 8, `ssr` | "Make it rain" | Weather, wet road, and its mirror | An even mirror. Water lies in tracks and hollows, and the rest is only dark | The lamps stand on their heads in the puddle | 7.9 | 94 |
| 9, `particles` | "I want to feel the speed" | Rain, and spray that hides the car ahead | Smoke rings that fade over nothing | In the slipstream you see only two lamps | 9.3 | 36 |
| 10, `bloom` | "The lights are dull" | Lamps burn through the spray | The grey sky glows too, and all turns to milk | Only lamps have a ring | 10.3 | 15 |

Small numbers are not small words. The third changes 5 % from behind the car and 10 % from a low camera. Without the sixth no car stands on the ground.

**How far to trust the table.** RTX 4060, 2560x1440, WebGPU, at 1200 m with the field close by. Each time is the fastest tenth of the frames in 1.3 s, the better of two rounds. The card was shared with other work, and the second round of a step was up to
7 ms slower, so read a difference below 0.5 as "small". 60 pictures a second leave 16.7. The other way round, the full picture (9.8 in that run) without one word: `instancing` gives back 2.7, `ssr` with all its rain 2.3, `particles` 1.5, every other word 1.3 or less.
A pixel counts when a channel moved by more than 10 of 255, measured at 1920x1080. Two equal runs at 2560x1440 differed in 1.5 %. The processor was not measured. **WebGL 2** (`?off=webgpu`): 0.3 % other pixels, 11.3 ms, no error.

## Clouds with a body

`sky.ts` does not march rays for each pixel of the screen. It keeps one picture of all directions, 2048 by 512, and in each frame marches one sixteenth of it, with 44 steps along the ray and 5 towards the sun. Every full round is mixed
into the ones before. Dome, haze, lake, wet road and the light of the sky all read that one picture, and the land asks the same clouds for their shadow.

| `?clouds=` | ms, whole picture | Pixels that differ from the default |
|---|---|---|
| 44 steps, 2048 wide, the default | 9.8 | 1.5 % between two equal runs |
| `22` | 9.9 | 0.8 % |
| `88` | 10.0 | 0.8 % |
| `44,1024` | 9.9 | 4.5 %, softer edges |
| `screen`: every pixel, in every frame | 14.8 | 0.8 % |

So steps and size hardly matter here, because only a sixteenth is drawn per frame. Marching the screen costs 5 ms more for the same picture. (`screen` still draws the small picture too, for the light and the wet road.)

- **Swimming:** a picture that belongs to the screen must find each cloud again when the camera turns. This one belongs to the sky, so there is nothing to find.
- **Banding:** each ray starts at a shifted place, another one in each round, and eight rounds are mixed at the start. No bands were seen, also with 22 steps.
- **Dark base, bright rim:** light that was thrown about once, a few times and often, three terms that reach deeper one after the other.
- **What it cannot do:** fly through a cloud. The eye stands at one place, on the ground. And a change of weather takes 16 frames to arrive.

## Light that bounces, three ways

| `?gi=` | How | Good | Fails |
|---|---|---|---|
| `known`, the default | One walk over the map of the land at the start: how much sky each place sees, and what the slopes send back. A car is a box whose sides send back their colour | No noise. The car tints the road also when it is behind the camera | It knows only the land and the cars. A rail or a tree gives nothing back |
| `screen` | `SSGINode` of three.js: it looks for light in the picture | Every rail and wheel gets its dark corner, without any work | It goes when its source leaves the picture, see below. Grain on paint and grass, forest much too dark, and 1.9 ms more than `known` |
| `both` | One on top of the other | | Dark places are counted twice. Not measured |

**The proof:** red over green of the grey road beside the red car. Without this word 1.08, with `known` 1.20, with `screen` 1.15. Then the camera turns away (`&cam=away`), so that the car stands just outside the picture: 1.09, 1.13, and 1.10 with `screen`. Most of its red is gone.

`known` is the default because in a race the sources are few and known, and because the brightest car is mostly beside or behind the camera. In a room full of furniture choose `screen`. Real probes would be the third way. They were not built: on open land
the sky does nearly all of the work, and a height map knows the rest.

## The race

Five rivals drive by the same rules as the player: grip, brakes, slipstream, rails. `drive` in `sim.ts` is their driver. It looks ahead for the next bend, brakes for it, and pulls out to pass. In the hole behind a car the air takes 42 % less. The race has 2.6 km and takes about 85 s.
In 40 races of the bot a good driver wins 11, one who never brakes 5, one who reacts 100 ms late 1, and a careful one none. Whoever does nothing comes last. The bot also checks that nobody leaves the road, that the same seed ends the same and that the slipstream pulls.

## What went wrong here, and why

- **Everything facing the wrong way.** `x.step(edge)` in TSL is `step(edge, x)`: 1 when x is above the edge. Read the other way round it hid numbers, tyre letters, rain and reflections at once, without an error.
- **The wet road did not mirror the car.** `SSRNode` weighs its light by the angle, and from the side that leaves 4 %. It is lifted here to 8 % and made 1.4 times as bright. That is more than water gives back, and it is a choice: the road must say "wet" at a glance.
- **Pink paint.** A clear coat over red mirrors a white sky. Less `specularIntensity`, a darker red and less exposure brought it back.
- **Cream-coloured brake lights.** The film curve turns very bright red into yellow. The lamp itself is only 3 to 9 times white, and the bloom gets its strength apart from it (`lamps` in `LOOK`).
- **All of the grey sky glowed.** In rain it is as bright as a lamp. A lamp is what is bright and has a colour: that is what the bloom asks for.
- **Mountains stood in the rain as pale glass pyramids.** Haze must have the colour of the sky right behind it. It also gets denser with the height, so the tops are in the cloud.
- **Streaks in the sky after the seventh word.** A light that darkens corners also darkens a `MeshBasicNodeMaterial`. `lights: false` on sky and lake.
- **Spray swallowed by the smoothing.** `traa` looks for each drop where it was before. Rain and spray are a scene of their own, laid over the smoothed picture, and compare their depth themselves.
- **"Too many bytes per sample."** WebGPU promises 32 bytes for all pictures of one pass. Velocity needs two numbers and not four, and so does the roughness for the mirror.

**Still weak:** the driver sits still and does not turn his head. Up close the asphalt shows round grains, like very small cobbles. Trees are a little too green at noon. The mirror in the road ends where the picture ends, and blurs into spots under bright lamps.
A car that hits another is pushed aside, but nothing breaks. Nobody drove it with a real thumb on a real phone.

## Where the code is

| File | Holds |
|---|---|
| `track.ts`, `sim.ts`, `tuning.ts` | The road, the rules and the drivers, and their numbers. No browser |
| `words.ts` | The ten switches, and how a word fades in without a new shader |
| `sky.ts`, `light.ts` | Clouds and haze. Light that bounces |
| `asphalt.ts`, `cars.ts`, `spray.ts` | The road with rails and puddles. Paint, numbers, wheels and a simple car for far away. Rain and spray |
| `look.ts` | One pass, mirror, smoothing, spray, bloom. Numbers in `LOOK` |
| `blender/car.py` | The car: 249 kB, 9673 triangles stored, the other half is mirrored |

## A phone

No phone was measured. A judgement from the times above: set quality to low first, which draws 0.75 pixels per point. Then half the grass as in `landscape.md`, fewer puffs (`rate` in `SPRAY`), and `traced.resolutionScale` at 0.25 in `look.ts`. `?off=ssr` is no way out, because it takes the rain away with the mirror.
Clouds at `44,1024` in place of 2048: that saves memory more than time. Keep the clouds, the shadow and the light that bounces: they cost little and carry the picture.
