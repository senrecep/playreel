# Ten techniques for a landscape

A mountain lake at golden hour, with a forest, a meadow and a hut whose windows are lit. It runs, and everything in it is made by code when the page starts: no
model and no picture is downloaded. A real tree or hut takes the place of `treeShape` or `hut`: find it with playreel:assets, and record its licence. Read this for mountains, forests, meadows and water outside. For a wall, a cloth or a lamp close by read `techniques.md`. Rain and snow that fall: `weather.md`.

## Start

Make the cinematic game as in `cinematic.md`, then copy four files over it:

```bash
cp "<skill>/templates/landscape/"*.ts "<skill>/templates/parts/mirror.ts" src/     # world.ts, road.ts, hour.ts and the mirror of the lake. main.ts, look.ts and the rules stay
```

`road.ts` is the shape of the land, without a browser: the height at any place, the road, the shore, the place of the hut. `world.ts` is everything you see. It also sets the
light, in `LOOK` at the top. `hour.ts` lets the sun go down when the address asks for it: `evening.md`. Change the shape first, then the light, then the colours. Look from three places on the road after each step: the sun comes through gaps in the western
wall, so one place says little about the next.

Every technique has a switch in the address. `?off=mirror,mist` takes two away.

## The ten, in the order to add them

The shape comes first, because textures, trees and shadows all follow from it. Mist and glow come last, because they hide what is weak.
**ms** is the time of the graphics card, and **%** the share of pixels that changed, each against the full picture with only this one missing. The first share is from the road, the second from the
water in front of the hut: the place decides what a technique is worth.

| Technique, switch | Without it | Usual failure | It works when | ms | % road, water |
|---|---|---|---|---|---|
| **Displacement** `displace` | Smooth hills | Noise alone gives a crumpled cloth. Mountains need ridges, and gullies that run down from them | The skyline has peaks and gaps, and the shade in the gullies all points downhill | 0 | 38, 43 |
| **Procedural textures** `textures` | One brown clay | Read from above, the picture is pulled into stripes on steep rock. Read it from the side there | Rock where it is steep, moss where it is flat, snow only high up, and no crack repeats | 0.6 | 24, 9 |
| **Alpha-cut foliage** `needles` | Every branch is a solid board | Needles like yellow plastic. Real ones are dark and bluish, let little light through, and no two trees are equal: `tint`. A dark line round each needle, a square shadow, trees that get thin far away: see below | You see sky between the needles, and in the shadow on the ground too | 0 | 10, 3 |
| **Instancing** `grass` | A bare meadow | Every tuft looks the same, or they stand in rows. Turn, size and colour each one by its number | No bare edge where the grass ends, and new grass never pops up in front | 1.9 | 19, 1 |
| **Soft shadows** `shadow` | Light falls through the mountain | The shadow map ends after 150 m, and the cliff is 1 km away. It needs a second one: see below | Trees throw a sharp edge, the ridge a soft one, and the hero gets darker too when he rides into it | 0.5 | 19, 14 |
| **Subsurface scattering** `sss` | Grass and needles against the sun are dull and grey | Turned up until they glow in the shade as well | Bright only with the sun behind them, and dull at once in the shadow of the ridge | 0 | 11, 1 |
| **Planar reflection** `mirror` | The lake is a grey plate | It shows what lies under the water, or a bright line along the far shore: see below | The posts of the landing stage meet their own image | 0.3 | 6, 41 |
| **Animated normals** `waves` | A sheet of glass | The same waves everywhere, all in one direction. Two layers that drift apart, and gusts with still water between them | Lights are drawn out into columns, and the calm places still mirror | 0 | 0.5, 1.3 |
| **Volumetric fog** `mist` | The air is empty | A plane of fog that cuts the shore with a hard edge, or sheets one behind the other | It lies on the water, thins out upwards, and is warm in the sun and blue in the shade | 1.9 | 18, 18 |
| **Emissive and bloom** `windows,bloom` | Nobody lives there | A bright rectangle that lights nothing. Put a real lamp beside it | Wall and grass around the window are lit, and the ring of light is there without looking for it | 0.8 | 1.4, 11 |

**The whole frame:** 8.0 to 8.7 ms from the road at 2560x1440 on an RTX 4060 with WebGPU, and 6.0 ms less with all ten switched off. The processor needs 3.5 ms, and up to 2.9 ms more in the eight pictures after every 20 m of road, in which a new piece of meadow is filled (see "A phone"). 60 pictures a second leave 16.7 ms. That is time
on the card and not a counted frame rate: the window of the test showed even an empty page only 27 times a second.

**How far to trust the table.** Each time is the fastest tenth of about 30 frames, against the full picture before and after it, and the middle one of three such rounds. The card was shared with other work. The person on the board, darker needles and the forest in stretches came later: the whole frame was timed again, the single lines were not. Between rounds the difference of the small
ones moved by a millisecond in both directions, so read 0 to 0.8 as "small, not known better". Only grass (0.7 to 2.0) and mist (1.0 to 2.1) stood out in every round. The clock of the wind stood still and film grain was off.
A pixel counts when a channel moved by more than 10 of 255. Two equal runs differed in 0.2 % of the picture at the road and in less than 0.1 % at the water.

**WebGL 2** (`?off=webgpu`) shows the same: 0.4 % of the pixels differ, and there was no error. The frame took 10.1 to 12.7 ms. In two rounds the mirror cost 1.7 and 2.5 there, and the mist 0.6 and 3.7.

## What went wrong here, and why

Each of these was seen in a picture of this scene. The names were read in three 0.187.0.

- **A square shadow under a tree.** The shadow pass takes the hole from the alpha of `colorNode`. It does not look at `opacityNode`. Write `vec4(colour, alpha)` into `colorNode`, and set `alphaTest`.
- **Jagged, pale trees far away.** They are placed in `positionNode`, and `traa` asks where a point was one picture ago. Without an answer it throws the past away. Write the place into `positionPrevious` too: `still` in the code.
- **Dark lines round needles.** Empty places in the picture are black, and a smaller level mixes them in. Fill them with the mean colour: `cutOut`.
- **Needles that vanish with the distance.** Thin strokes alone, 1.7 pixels wide and 9 apart, covered 19 % of the picture at full size and 0 % at a quarter. Dense branches do not have this fault: here 57 % at full size and 59 % at a thirty-second. So draw them dense, and
  behind 240 m show one picture of the whole tree. For thin twigs or wire, raise the alpha of each smaller level until it covers as much as the first.
- **Half of the needles black.** On the back of a card three turns the normal round. Set `normalNode = normalViewGeometry`, with normals that point away from the stem.
  Do not write `transformNormalToView(normalLocal)` there: in the fragment stage `normalLocal` is the plain attribute, without the turn of the instance. Then each tree is lit as if it were not turned,
  pale on one side and black on the other, and split down the stem.
- **Pale trees in the shade.** Half of these cards have a normal that points away from the eye, and at such an angle every surface is a mirror. They showed the bright sky. Needles need none of that: `specularIntensity = 0`. A meadow whose normals all point up has the same fault and looks frosted: 0.25 there.
- **Trees that change their light at 240 m.** The flat picture got less light than the tree it stands for, and another colour. Give both one amount of light through the needles and one colour number per tree, then
  set the brightness of the picture. To check, put the camera in one place and take a picture with `LEVELS.mid` at 200 and one at 300. The mean of the trees between them was 54, 50, 13 as trees and 52, 50, 14 as cards in the sun, and 23, 31, 14 and 20, 31, 15 in the shade.
- **A pale strip along the shore in the shade.** Wet ground with a roughness of 0.45 mirrored the bright sky, and nothing asks whether a mountain stands in front of it. At 0.65 it was still there, at 0.8 it was gone.
- **Trees that stand in the air on a slope.** The stem goes 1.5 m into the ground, and no tree stands where the land is steeper than 1 to 1.
- **The cliff throws no shadow.** One shadow map cannot hold a leaf and a mountain. The land has its own: one walk over the height map, away from the sun, which finds how high the shade reaches at every place (`shadowOfTheLand`). It is
  multiplied into `sun.colorNode`, so every material gets it, the hero too. It is made again only when the sun moves.
- **The mirror spoils the shadows.** The `reflector` has a camera of its own, and the shadow map is drawn again for it. Set `sun.shadow.autoUpdate = false` while it draws. Hide the grass then as well.
- **The mirror stops with a shader error** as soon as sparks fly. A material with an `mrtNode` writes a velocity, and the mirror has no place for it. Hide those too.
- **A bright line along the far shore.** The mirror is cut off at the water, so behind the shore it has only sky, and a blurred reading pulls that in. Read a little lower, by the width of the blur.
- **A glittering lake bed.** Wet stones are smooth, and a low sun makes them shine through the water. The sun must fade with the depth.
- **Dots in the mist.** With 8 looks along each ray the noise stayed visible at the far shore, with 12 it was gone. That is most of the price of the mist.

- **Mountains with rows of the same scratches.** On a wall 1 km away a picture of 17 m repeats dozens of times. Each size gives way to a larger one with the distance (`close`), up to 640 m. The whole frame took 8.6 ms with it and 8.6 without, in three rounds that differed by 0.7.

- **A forest that is one thing.** All trees within 240 m, also those behind the camera, were drawn in every pass, because three.js can only leave out a whole mesh. Now each stretch of the road has its own (`PARTS`): 9.7 → 8.3 million triangles, card 0.5 ms less, 28 draws more. Trees and their shadows are the same in the picture. With the car of `offroad.md` the card gained nothing.

**Still there:** in a slow ride of 40 pictures, `flicker.mjs` called 12 of 103 moving places restless. The eight worst were all grass in the lower third, not the trees. Wind and waves are part of that, and nobody separated them.
A tree changes its shape at 55 and at 240 m in one picture, without a fade. Its light stays.

Another line for the road, a slope beside it or ruts in it: set `ROUTE` in `road.ts` before the world is built. `offroad.md` does that.

## Where the code is

| In `world.ts` | What |
|---|---|
| `noiseTile`, `pebbleTile`, `drawBranch` | The three pictures from which everything is painted, made once |
| `buildWorld` | The mesh, fine at the road and coarse in the mountains, and the material of the ground |
| `shadowOfTheLand` | The shadow of the mountains |
| `plant`, `treeShape`, `forest` | Where trees stand, one tree, and its three distances |
| `thin` | Light through leaves, for needles, grass and petals |
| `grass` | Nine pieces of meadow, 20 m each. The one behind you is filled again in front, a thousand tufts per picture |
| `lake`, `mist`, `hut` | Mirror and waves, the low fog, windows and lamp |

`height` in `road.ts` has the ridges (`ridges`), the gullies (`furrows`) and the gaps for the sun (`massif`). A gap must point at the sun: turn `sunAzimuth`, and the road lies in the shade. At this hour 33 % of the road has sun.

## A phone

No phone was measured. This is a judgement from the times above:

1. `?off=mist` first. Here it costs as much as all the grass, and nothing hangs on it. The plain haze of `look.ts` stays.
2. Half the grass: 7000 tufts per piece become 3500. Keep the flowers.
3. The mirror at `resolutionScale: 0.25`. Keep it: on the water it is 41 % of the picture. Without it, give `seen` the colour of the sky.
4. Fewer tufts per picture: the 1000 in `fill`. In one go a piece took 7 to 12 ms on this desktop, one long picture every 20 m. In parts it takes 2.9 ms at most here, and a phone is slower. All nine pieces at the start, and
   again when the road starts over, took 88 to 98 ms.
5. Then the rest of `cinematic.md`: fewer pixels, no motion blur.

Keep the shape, the textures and the shadow of the land. They are most of the picture and cost little.
