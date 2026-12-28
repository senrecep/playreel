# A car race, ten words long

One race on a mountain road, drawn eleven times. It starts with boxes on flat green. Each word adds one technique and keeps the ones before, from "Blender" to "bloom". Read this when somebody says
"make it realistic" and does not know what to ask for next, or needs a car race, clouds with a body, light that bounces, a wet road or spray. The car is one small GLB, made by a script in the
template. All else is made by code at the start, and nothing is downloaded.

## Start

Make the cinematic game as in `cinematic.md`, then copy the land, the rain and the race over it. The two `perl` lines take out two shell tests that ask for a player who moves in pixels, and correct the keys in the menu:

```bash
cp "<skill>/templates/landscape/"*.ts "<skill>/templates/parts/"{mirror,wet,rain,soft-rain}.ts "<skill>/templates/offroad/src/input.ts" src/
cp -R "<skill>/templates/race/." .             # its own rules, view, car and tests
perl -0pi -e "s/  test\('a second finger works.*?(?=  test\('two fingers)//s; s/test\('two tabs that change.*?(?=^test\()//ms" tests/shell.spec.ts
perl -pi -e "s/\['Move', .*\]/['Drive', 'Arrows, or W, A, S and D. On a phone hold a side of the screen and the car drives there. Both sides brake'],\n  ['Words', 'N and B add and take away a technique']/" src/menu.ts
npm run bot && npm run typecheck && npm run play
```

`?words=4` stops after the fourth word, and the later ones are not even built. `?on=pbr,bloom` builds only these, `?off=clouds,bloom` all but these. N and B go through the words while the race runs on, and `?film=1` does it alone.
`?test=1&cam=side` looks from another place: `front`, `low`, `wheel`, `high`, `back`, `nose`, `three`, `road`. `scenario('at-1200')` puts the field at 1200 m.

**Another car:** change `blender/car.py` and run the line at its top. Or get a model with `playreel:assets`, record its licence, and load it in `src/cars.ts`, which paints by the names of the materials.

## The ten words

**ms** is the time of the graphics card for the whole picture up to this word. **%** is the share of pixels that changed against the word before.

| Word, switch | What a person says | What it adds | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|---|
| 0, `boxes` | "This is what I got" | Boxes, a flat field, a blue wall | | | 1.6 | |
| 1, `blender` | "The boxes must be cars" | A shape: car, land, rails | Every edge is sharp, so no edge catches light. Bevel them | You know the car by its outline alone | 2.5 | 58 |
| 2, `pbr` | "It looks like plastic" | Paint under clear coat, carbon, rubber, glass, bare metal | One roughness for all. And pink paint, see below | You can name each material with the colours taken away | 2.5 | 74 |
| 3, `normal` | "The road is too smooth" | Stones, joints and seams that catch the light | Soft round bumps look like leather. A stone has corners, and 4 to 10 mm | It shows against the sun and is gone at 30 m | 2.5 | 8 |
| 4, `instancing` | "It is empty" | 24,000 trees, 63,000 tufts of grass | All of one size, in rows, and some on the road | No two trees beside each other are equal | 4.5 | 15 |
| 5, `clouds` | "The sky is a blue wall" | Clouds with a body. Haze, mirror and sky light come from them | A pattern painted on a ball | Base dark, edge towards the sun bright | 4.5 | 98 |
| 6, `shadow` | "The cars float" | The shadow of the sun, of trees and of mountains | It ends 170 m away, or swims with the camera | The wheel meets its shadow | 5.1 | 14 |
| 7, `gi` | "It looks cut out and pasted" | Light from ground, slopes and cars. Dark where the sky is hidden | Turned up until all is grey | The road beside a red car is a little red | 5.9 | 10 |
| 8, `ssr` | "Make it rain" | Weather, wet road, and its mirror | An even mirror. Water lies in tracks and hollows, and the rest is only dark | The lamps stand on their heads in the puddle | 8.2 | 93 |
| 9, `particles` | "I want to feel the speed" | Rain, and spray that hides the car ahead | Smoke rings that fade over nothing | In the slipstream you see only two lamps | 9.7 | 36 |
| 10, `bloom` | "The lights are dull" | Lamps burn through the spray | The grey sky glows too, and all turns to milk | Only lamps have a ring | 10.1 | 14 |

Small numbers are not small words. The third changes 8 % from behind the car and 15 % from a low camera, 5 % and 17 % on the road alone. In the rain the shadow of the sixth is gone, because the cloud is closed. The dark under the cars is from the seventh.

**How far to trust the table.** RTX 4060, 2560x1440, WebGPU, at 1200 m with the field close by. Each time is the fastest tenth of the frames in 1.3 s, the better of two rounds. The card was shared, and the rounds differed by up to 1.5 ms (once 3), so a difference below 0.5 says little.
The full picture (10.1) without one word: `ssr` with all its rain gives back 3.6, `instancing` 2.6, `particles` 1.7, `pbr` 1.5, every other word 0.7 or less. The mirror alone (`trace`) costs 2.3.
A pixel counts when a channel moved by more than 10 of 255, at 1920x1080. Two equal runs differ in 0.4 to 1.5 %, in the rain up to 3 %. The processor was not measured. With the new drops and trees the whole picture took 10.6 to 10.9, and 10.5 to 10.7 before in the same hour. **WebGL 2** (`?off=webgpu`): the same picture (2.0 %), 11.4 ms, no error.

## Clouds with a body

`sky.ts` does not march rays for each pixel of the screen. It keeps one picture of all directions, 2048 by 512, and in each frame marches one sixteenth of it, with 44 steps along the ray and 5 towards the sun. Every round is mixed into the ones before. Dome, haze, lake, wet road and the light of the sky all read that one picture, and the land asks the same clouds for their shadow.

| `?clouds=` | ms, whole picture | Pixels that differ from the default |
|---|---|---|
| 44 steps, 2048 wide, the default | 10.2 | 0.4 to 1.5 % between equal runs |
| `22`, `88` | 10.2, 10.5 | 1.8 %, 0.5 % |
| `44,1024` | 10.2 | 3.9 %, softer edges |
| `screen`: every pixel, in every frame | 14.9 | 1.8 % |

So steps and size hardly matter here, because only a sixteenth is drawn per frame. Marching the screen costs 5 ms more for the same picture.

- **Banding:** each ray starts at a shifted place, another one in each round. No bands were seen, also with 22 steps.
- **What it cannot do:** fly through a cloud. And a change of weather takes 16 frames to arrive.

## Light that bounces, two ways

| `?gi=` | How | Good | Fails |
|---|---|---|---|
| `known`, the default | One walk over the map of the land at the start: how much sky each place sees, and what the slopes send back. A car is a box: its sides send back their colour, and its belly gets the light of the road | No noise. The car tints the road also when it is behind the camera | It knows only the land and the cars. A rail or a tree gives nothing back |
| `screen` | `SSGINode` of three.js: it looks for light in the picture | Every rail and wheel gets its dark corner, without any work | It goes when its source leaves the picture, see below. Grain on paint and grass, forest much too dark, and 1.6 ms more than `known` |

**The proof:** `words=7&cam=side`, the strip of grey road under the red car (1100 by 60 pixels at 400, 720 of 1920x1080), red over green. Without this word 1.09, with `known` 1.19, with `screen` 1.12. Then the camera turns until the car is just outside (`cam=away`, the lower third): 1.10, 1.14 and 1.10. With `screen` the red has gone with the car.

`known` is the default because a race has few sources, mostly beside or behind the camera. In a room full of furniture choose `screen`. Real probes would be the third way and were not built.

## The race

Five rivals drive by the same rules as the player: grip, brakes, slipstream, rails. `drive` in `sim.ts` is their driver. In the hole behind a car the air takes 42 % less. The race has 2.6 km and takes about 85 s.
**Keys and thumbs** know only all or nothing, so `hands` in `sim.ts` turns the wheel with a part of the bend, and takes back gas and brake where the tyres have nothing left. A real wheel (`wheel: true`) gets no help.

| 40 races of the bot | wins | mean place |
|---|---|---|
| Keys, 20 decisions a second, 150 ms late: careful, normal, brave | 0, 7, 23 | 4.5, 2.4, 2.0 |
| A wheel: good, 100 ms late, careful, never brakes | 7, 1, 0, 0 | 4.1, 5.5, 4.9, 5.8 |
| Only the gas held down (10 races) | 0 | 6 |

The bot also checks that nobody leaves the road, that a seed ends the same and that the slipstream pulls. **No person has raced it yet.**
**Somebody gets sick?** "Shake and flashes" in the menu, off by itself where the system asks for less motion, takes away the blur, the shake, the swing of the camera and the spray of your own wheels.

## What went wrong here, and why

- **The forest flashed.** For the smoothing three.js keeps the last place of each copy by its number in the list. The list of near trees is sorted anew as you drive, so a tree got the way of another one. `still()` now says that it stands. Watched live: 36 bad pictures in 511 before, 5 weak ones in 945 after (two of them looked at: spray). Test mode hid it, because it draws one moment many times. So a play test films 12 s of the running race: 16 flashes without the line, 0 with it. On a busy machine it counts up to 6 in 549, so it fails from 2 % on.
- **Holding the gas won.** Rails led the car round every bend. A hard hit now takes speed and stops the engine for 2 s.
- **White patches on the wet road.** Puddles mirrored a sun that stands behind a closed cloud. In the rain it now gives no beam (`sunRain`).
- **Dotted rain, then scratches.** A streak thinner than a pixel breaks into dots. It is now never thinner than 1.6 pixels, and fainter instead. Long bright ones look like scratches on the lens: the longer, the fainter.
- **Numbers, rain and reflections gone, without an error.** `x.step(edge)` in TSL is `step(edge, x)`: 1 when x is above the edge.
- **The wet road did not mirror the car.** `SSRNode` weighs its light by the angle, and from the side that leaves 4 %. It is lifted here to 8 % and made 1.25 times as bright: more than water gives, so that the road says "wet" at a glance.
- **Paint like hammered metal.** Drops were a noise in the normal, over all of the car. Water on lacquer is round drops with flat, smooth paint between them, and runs that crawl down. Each cell of a grid holds one drop or none, in two sizes (`cars.ts`). The flakes in the paint went to half.
- **A black forest in the rain.** Needles that are right in the sun swallow a grey sky. `buildWorld(…, 2.2)` makes them lighter here.
- **Pink paint.** A clear coat over red mirrors a white sky. Less coat (0.42 dry, 0.9 wet) and less `specularIntensity` brought it back.
- **Cream-coloured brake lights.** The film curve turns very bright red into yellow. The lamp is only 3 to 9 times white, and the bloom gets its own strength (`lamps` in `LOOK`).
- **All of the grey sky glowed.** It is as bright as a lamp. The bloom now asks for bright and coloured.
- **Mountains like glass pyramids in the rain.** Haze must have the colour of the sky right behind it.
- **Spray swallowed by the smoothing.** Rain and spray are a scene of their own, laid over the smoothed picture.
- **"Too many bytes per sample."** WebGPU promises 32 bytes for one pass. Velocity and roughness need two numbers, not four.

**Still weak:** the driver sits still. The mirror in the road ends where the picture ends, and blurs into spots under bright lamps.
A car that hits another is pushed aside, but nothing breaks.

## Where the code is

| File | Holds |
|---|---|
| `track.ts`, `sim.ts`, `tuning.ts` | The road, the rules and the drivers, and their numbers. No browser |
| `words.ts` | The ten switches, and how a word fades in without a new shader |
| `sky.ts`, `light.ts` | Clouds and haze. Light that bounces |
| `asphalt.ts`, `cars.ts`, `spray.ts` | The road with rails and puddles. Paint, numbers, wheels and a simple car for far away. Rain and spray |
| `look.ts` | One pass, mirror, smoothing, spray, bloom. Numbers in `LOOK` |
| `blender/car.py` | The car: 249 kB, 9673 triangles, the other half is mirrored |

## A phone

No phone was measured. A judgement: set quality to low first, which draws 0.75 pixels per point. Then half the grass, fewer puffs (`rate` in `SPRAY`), and `traced.resolutionScale` at 0.25 in `look.ts`. `?off=trace` keeps the rain and drops only the mirror; `?off=ssr` drops both and dries the road.
Keep the clouds, the shadow and the light that bounces: they cost little and carry the picture.
