# A car on a muddy mountain track

The mountains, forest and mist of `landscape.md`, with a track that climbs from the lake, a car that the player drives, mud that keeps its tyre marks, puddles and three people who
wave. Read this for cars, wet ground, tracks in mud, snow or sand, spray, and hazy distance. All of it is made by code when the page starts: no model and no picture is downloaded.

## Start

Make the cinematic game as in `cinematic.md`, then copy the land and the car over it. The shell tests of the starter ask for a player that moves in pixels, and for music. The last two lines take
those two tests out and correct the list of keys in the menu:

```bash
cp "<skill>/templates/landscape/"*.ts "<skill>/templates/parts/mirror.ts" src/
cp -R "<skill>/templates/offroad/." .          # its own rules, view and tests
perl -0pi -e "s/  test\('a second finger works.*?(?=  test\('two fingers)//s; s/test\('two tabs that change.*?(?=^test\()//ms" tests/shell.spec.ts
perl -pi -e "s/\['Move', .*\]/['Drive', 'Arrows, or W, A, S and D. On a phone hold a side of the screen and the car drives there. Both sides brake']/" src/menu.ts
npm run bot && npm run typecheck && npm run play
```

The player passes ten gates before the clock runs out. `?test=1&cam=side` looks from another place: `front`, `low`, `wheel`, `high`, `back`, `far`, `people`. `scenario('at-300')` puts the car at 300 m.

**A real car instead of this one:** get a model with `playreel:assets`, record its licence with it, and hang its body and four wheels where `src/car.ts` hangs its own. The places of the hubs are `HUBS` in `sim.ts`.

## The techniques

Each has a switch: `?off=rim,spray` takes two away. What the land brings, such as displacement, grass, soft shadows and mist, is in `landscape.md` with its own switches.
**ms** is the time of the graphics card, and **%** the share of changed pixels, against the full picture with only this one missing.

| Technique, switch | Without it | Usual failure | It works when | ms | % mud, pool |
|---|---|---|---|---|---|
| **Pressed tyre marks** `ruts` | The car glides over a carpet | Dark stripes painted on flat ground. The mark must lower the ground, or the wheel stands on top of it | The wheel sinks into its own mark, and low light finds the edge | 0.3 | 1.6, 0.4 |
| **Raised rim** `rim` | A slot, cut with a knife | An even wall on both sides. Tear it with noise, and let it grow with the slip | Mud stands beside the mark, higher where the wheel spun | 0 | 0.4, 0.4 |
| **Tread** `tread` | The marks of a sledge | The same crisp blocks where the wheel spun. Slip must smear them | You see the V of the blocks, and which way the car went | 0 | 0.9, 0.4 |
| **Wet mud** `wet` | Dry brown earth | Everything shines, and it looks like varnish | Low places and fresh prints shine, high ones are only dark | 0 | 13, 8 |
| **Standing water** `pools` | Hollows without a purpose | Water that follows the slope. It is level, always | Its edge winds around every lump, and the bed fades out after a few centimetres | 0 | 0.2, 8 |
| **Mirror in the pool** `puddle` | The pool shows sky and ridge, but no tree and no car | The scene is drawn again for a few pixels | A tree stands on its head in the pool ahead | 2.1 | 0.2, 0.4 |
| **Skyline** `skyline` | Mud and paint glow in the shade | See below | The side of the car that looks at the mountain is dark | 0 | 20, 12 |
| **Thrown mud and water** `spray` | The wheels turn for nothing | Round pebbles, all of one size. Mud is torn, flat, and comes in clumps | Much where a wheel spins, little where it rolls, and none on dry stones at walking pace | 1.2 | 1.2, 4 |
| **Dirt on the car** `dirt` | A toy, fresh from the box | An even brown tint | It climbs from the sills, and grows as you drive | 0 | 1.2, 1.2 |
| **Dark under the car** `under` | The car hangs over the ground | A grey spot under it that is also there in the air | It fades when the body rises | 0 | 1.8, 2.2 |
| **Aerial perspective** `air` | Mountains stand right behind the trees | Plain fog, see below | The far forest is blue, and the far snow is not | 0.1 | 33, 28 |
| **People who wave** `people` | An empty valley | All wave in step, in one coat | Each starts when you come near, turns to you, and has clothes and a wave of its own | 0 | 0.2, 4 |
| **Shadow of the sun** `shadow` | Things float | In `landscape.md`. Here with the car in it | The wheel meets its shadow | 2.0 | 56, 24 |

**The whole frame:** 13.9 ms in the mud and 17.2 ms at a pool (16.9 to 17.6 again with the new people and trees, at 300 m), at 2560x1440 on an RTX 4060 with WebGPU. 60 pictures a second leave 16.7, so near a pool this size is too large for that card. `keepUp()` then lowers
the resolution, and `?off=puddle` brings 2.1 back for less than 1 % of the picture: take it off first. With 1792x1008, half the pixels, the same place takes 11.2 ms. Most of it is the land: at 300 m the mist takes 4.0, the shadow 3.1 and the grass 1.7, and with all
twelve techniques of this page switched off 12.1 are left, because the mud material itself is still there. `skyline` works once every 150 m of the way, which the table does not show. The time of the processor was not measured.

**How far to trust the table.** Each time is the fastest tenth of about 40 frames from a car at 1005 m, `puddle` from one at 60 m. The full picture was measured six times in between and lay from 13.84 to 14.00, so 0 means "less than 0.2". At the pool other work on the card moved it between 17.2 and 21.7,
so only the mirror (2.1 to 3.4 in three rounds) can be read there. The picture behind the panes and the torn mud came later and are not in these times. A pixel counts when a channel moved by more than 10 of 255. Two equal runs differed in 0.0 to 0.45 %, so shares below 0.5 say nothing: marks, rim and mirror
are small in the picture of the player and large in one from close by.

**WebGL 2** (`?off=webgpu`) shows the same: 0.8 % of the pixels differ, no error. 17.4 ms in the mud. Its first start took 18 to 20 s here until the game was ready, later ones 5 to 6 s, WebGPU 3 to 4 s.

## Marks that last

Every 0.2 m each wheel writes a line into a list: place, depth, slip, softness and time. For each picture the view draws the whole list from above into two height maps, one of 32 m with 1.6 cm per
pixel and one of 160 m. Nothing is painted into a map and kept there, so nothing gets blurred when the maps move with the car, and nothing is lost when it comes back.

- **The rule for fading:** depth × e^(−age / life), faster below a third of the depth, so that it reaches 0. Life is 240 s in the softest mud, which flows back, and 1500 s on firm ground.
- **The end of the list:** 12288 lines, about 600 m of driving. Then the oldest go at once. They are usually far behind.
- **What it does not do:** marks are gone after a reload, because the saved round holds only the rules. The rules do not feel the player's own ruts, only those of the track. A second mark covers the first and does not add to it.
- For snow or sand change `LIFE`, the colours in `lay`, and `sink` in `tuning.ts`.

## Why aerial perspective is not plain fog

Plain fog mixes one colour in, by distance, the same for red, green and blue and at every height. Real air takes away blue first and sends blue light back, so a far dark forest turns blue while far snow turns
a little yellow. It is also thinner higher up: a peak stays clearer than the foot of the same mountain. `createAir` in `air.ts` works out how much air lies between the eye and the place, for each colour, and
adds the light of the sky in that direction. `AIR.clear` is 9.5: the air is that much thicker than on a clean day, because mountains 1 to 2 km away must look like mountains ten times as far.

## The car

`sim.ts` knows no three.js. Two half steps of 1/120 s, four springs with dampers, and for each wheel: how far it sinks, how fast it slips, how much grip is left. The body rolls, dips and hits the ground with its corners.
Grip falls with mud and with the rain of the day. The engine lets go of a wheel that spins far too fast. `tests/bot.ts` checks that the wheels carry the weight of the car, that it stands still without gas, that its springs differ and
its body leans, that braking dips the nose, that it slips more and sinks deeper in mud, that every pool holds water, and that the same seed ends the same. Of 24 games the bot wins 17, and 8 when it reacts 300 ms late. Holding the gas alone wins none.

## What went wrong here, and why

- **The track lay in a trench 10 m deep.** It climbs, and the mountains began at the shore. They now begin behind the bank: `ROUTE` in `road.ts` moves both. With its defaults the lake land is the same as before.
- **Puddles without water.** Water stands level. A hollow in a slope is empty at its upper end, so pools lie only where the track climbs less than 1.3 cm per metre, and the bot counts them.
- **Wet mud glowed white behind the mountain.** The light of the sky knows no mountains, so every smooth surface mirrored a horizon that is really a dark rock. `createSkyline` puts the true skyline, measured in the
  height map, in front of the sky that mud and paint mirror.
- **Mud flew as black crystals, and water as pebbles.** A clod is dull and brown, with few large pieces and many small ones. The largest drops have a radius of 1.3 cm, most are far smaller, and most of a splash is the fine veil. Nothing comes nearer to the lens than 1 m.
- **A bright line across the road, 28 m ahead, that travels with the car.** The coarse ground has a hole where the fine ground lies. The fine one dived below it at its end, but already inside the hole, and one looked between them. It now dives only where the coarse one is there again: `HOLE`.
- **After the finish the car drove away backwards.** The rules held the brake, and the brake of a standing car is the reverse gear. It now brakes against the way it rolls, and lets go when it stands. The bot waits ten seconds and looks.
- **Spray on dry grass.** `waterAt` knew only the way along the track, so the meadow beside a pool was water too. It now takes the distance from the middle.
- **A car like a new toy.** Dark panes and flat red lamps. A pane now shows seats and the light of the other side, found by a formula (`glass` in `car.ts`), a lamp has a rim, ribs and one brighter place, and mud climbs up the back.
- **`from` and `to` as names of attributes.** `from` is a reserved word in WGSL. The shader was refused and the marks were missing.
- **A strip of light under the car.** The shadow of the sun does nothing in the shade of a mountain. `under` darkens the ground by the size of the floor above it, in every light.
- **The clock stood still for 20 s after a slow start.** While shaders compiled, the time that the browser gives to a frame fell behind the clock, and one step backwards had to be made up first. `harness.ts` now takes no time below 0.
- **Mist that was paid for in every puff.** The mist is worked out in each material, so 900 thin veils of spray over each other cost 3 ms more. `veil.fog = false`.
- **A mirror that built every shader anew.** To save the mist, `scene.fogNode` was set to null while the mirror drew. The game then made one picture a second: a change of the fog makes all materials compile again. Count the pictures as well as the time.
- **Pools like spilled green paint.** Far pools mirror the small picture of the surroundings (`createSkyline`), and its trees were one height and one green. Now each piece has its own, and the green is darker and greyer.

**Still weak:** nobody sits in the car, and its body has plain faces: a camera nearer than 3 m wants a real model. The people hold from 3 m on. Closer, take a real person (`playreel:assets`). From a camera
at 30 cm you see that a blade of grass ends in a straight edge. In a far pool the true mirror and that small picture meet in a line.

## Where the code is

| File | Holds |
|---|---|
| `track.ts` | Line, softness, ruts and pools, also for the bot |
| `sim.ts`, `tuning.ts` | The car and the rules, and their numbers |
| `mud.ts` | Marks, fine ground around the car, water, the dark under the car |
| `air.ts` | Aerial perspective, and the skyline that shiny things mirror |
| `car.ts`, `people.ts` | The car and its dirt. Three people, made by `person.ts` (`parts.md`) and moved in code. Further than 140 m away they are not drawn |
| `spray.ts` | Clods and splashes, their whole flight in the shader |

## A phone

No phone was measured. A judgement: this scene is too heavy for one as it stands. `?off=mist,puddle` first, then half the grass as in `landscape.md`, then one map of marks with 1024 pixels in place of two with 2048
(`maps` in `mud.ts`), then fewer rows of the fine ground (`ROWS`). Keep the marks, the wet mud and the air: they cost nearly nothing and are what the place is about.
