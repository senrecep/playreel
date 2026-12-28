# A dungeon by torchlight, and an army

A vaulted hall, walked through: torches that throw shadows, moss, puddles, low mist, a wizard with a crystal, 420 skeletons that climb out of the floor, and a fireball that
lights the walls it flies past. Everything is made by code when the page starts: no model and no picture is downloaded. Read this for any place inside without a sun, for a crowd that
walks, and for fire that gives light. For a street, a wall or a cloth by day read `techniques.md`, for mountains `landscape.md`.

## Start

After the 3D step in `SKILL.md`, which also copies `effects.ts` and `hud.ts`:

```bash
cp "<skill>/templates/dungeon/"*.ts "<skill>/templates/parts/picture.ts" src/     # ten files and a shared one. The rules, the tests and the menu stay
npm run typecheck && npm run bot && npm run play
```

The rules are those of the starter: catch the gold, dodge the stones. A coin throws the fireball. The build is one HTML file of 1.0 MB.

| File | Holds |
|---|---|
| `plan.ts` | Measures, how a wall falls into stones, where torches hang, and who gets a light. No browser, so a test can ask it |
| `hall.ts` | Stones, paving, moss, puddles. The hall never ends: 12 pieces of 6 m, and the one behind you is laid again in front |
| `torches.ts` | The lights, their shadows, flames, embers, and the light that walls give back |
| `moon.ts` | Holes in the vault, and the light that falls through them |
| `army.ts` | A crowd animated on the graphics card. Works for any `SkinnedMesh` with clips |
| `skeleton.ts` | The body with 18 bones, what it wears, and its two clips: walk and climb out |
| `fireball.ts`, `wizard.ts` | Fire, sparks and their light. The hero, and the crystal |
| `look.ts`, `main.ts` | Shade, mist, glow, grading, with the numbers in `LOOK`. The scene, the army and the camera |

**A model instead of a made one:** find it with `playreel:assets` and record its licence there. A GLB with bones and clips goes into `bake(gltf.scene, skinnedMesh, gltf.animations)`, once for each `SkinnedMesh` in it, and
`march` and `squad` take the result. Tried with one from a file, with WebGPU and WebGL 2. The attribute `part` is needed only if each body should wear something else.

Every technique has a switch in the address: `?off=shadow,mist` takes two away. `?cast=2&map=512` sets the number of torch shadows and their size.

## The techniques, in the order to add them

**ms** is the time of the graphics card, **%** the share of pixels that changed, each against the full picture with only this one missing.

| Technique, switch | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **Displacement** `displace` | A flat board | A picture of stones on a flat wall. Look along the wall: its edge is a straight line | From the side the edge has steps, and light lies on top of single stones. Pillars, arches and vault are stones of their own, so the switch and its number are only the outer walls | 0.8 | 8 |
| **Torch shadows** `shadow` | Bodies float, and light shines through pillars | A shadow for every torch. See below | A shield throws a round shadow that turns as the bearer passes the torch | 3.7 | 10 |
| **Light from the walls** `bounce` | The shade is black | One grey number everywhere, and shade goes flat | Shade near a torch is warm, far from it cold | 0.3 | 55 |
| **Moonlight** `moon` | One orange from front to back | Every shaft the same, in a row: that reads as a pattern, or as one thing. Give each its own lean and width, and only every second bay | Warm and cold take turns, so the eye counts the depth. You see the hole that the light comes from | 0.7 | 64, 47 |
| **Ambient occlusion** `ao` | Joints and corners are as bright as the wall | It darkens the torch light too, and everything looks dirty | It takes away only light from the walls. So it needs `bounce` first | 2.7 | 1.3 |
| **Procedural noise** `noise` | One grey plastic | The same pits everywhere | Two sizes, soot above, and no stone equals its neighbour | 0.3 | 19 |
| **Moss** `moss` | Old stone looks new | A green film over everything | It needs damp, a face that looks up and a hold. Dry or upright stone has none | 0 | 3.8 |
| **Cracks**, normal map `cracks` | A dance floor | Cracks that stand out instead of in, or the same crack on each slab | A lamp to one side lights one lip of the crack and not the other | 0.2 | 1.0 |
| **Puddles** `wet` | Dust | The whole floor shines | Torches are drawn out in the low places, and end at a ragged shore | 0.2 | 15 |
| **Glass** `crystal` | A painted stone | `transmission` alone looks like blue jelly. See below | Turn it: facets inside run against those outside | 0.2 | < 0.1 |
| **The army** `army` | An empty hall | All in step, or 420 mixers. See below | No two feet in one row are at the same moment | 3.2 | 11 |
| **Low mist** `mist` | Air is empty | A sheet with a hard edge at each wall | It lies in banks, takes the colour of the nearest lamp, and hides feet, not faces | 1.3 | 32 |
| **Halo in the air** `air` | A lamp ends at its flame | The far end turns into a brown wall | Each lamp has a ring, and the far arches are paler than the near ones | 0.1 | 41 |
| **Bloom, grading** `bloom`, `grade` | Raw colours | Orange laid over all | Dark places go to blue, bright ones to amber | 0.1, 0 | 1.2, 0.3 |

**The whole frame:** 12.7 to 12.8 ms at 2560x1440 on an RTX 4060 with WebGPU, and 8 to 12 ms of the processor, a good half of it for shadows. While a fireball flies, 12.7 to 13: its shadow is drawn only then, and in that picture it changed 80 % of the pixels.
60 pictures a second leave 16.7 ms.

**How far to trust it.** `moon` and the whole frame were measured last, four times by turns, the shares at 0.6 and 3 s of a round. The moon is a number in the light, without a shadow map: it goes through whoever stands in it. Each other time is the fastest tenth of about 30 frames against the full picture before and after it, and the mean of two rounds, which lay up to 0.4 ms apart. `noise`, `moss`, `cracks`, `wet` and `crystal` are from the one quiet round of three, because other work ran on the card in the others.
So read 0 to 0.4 as "small". The clock of the game stood still. A pixel counts when a channel moved by more than 10 of 255. Two equal runs differed in 0.4 %.

**WebGL 2** (`?off=webgpu`): 11.3 to 11.6 ms, no error, and 1.1 % of the pixels differ. Single techniques were not told apart there, because the card changed its clock between them.

## Torch shadows: what they cost

A light with a shadow to all sides draws the scene six more times. So the hall has 8 lights for the torches, and 3 of them cast. They walk with the player: `takeSeats` gives
them to the nearest torches, and a shadow fades out before its light leaves. A pool of fixed size also saves the stop that a new light costs, because every material is then compiled again.

| Torches with a shadow, all drawn in every picture | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Card, ms for the whole frame | 8.4 | 9.6 | 11.1 | 12.5 | 13.9 | 15.1 |
| Processor, ms | 4 | 8 | 8 | 10 | 12 | 14 |

With three lights a map of 512 pixels a side took 12.3 ms, 1024 took 12.5 and 2048 took 13.2. At 512 shields lose their edge. At 2048 only 0.2 % of the pixels changed. These times, those of the two ways to draw the army below and those of WebGL 2 are from before the vault was built, and from one quiet round. In a second one the processor was busy with other work: most times were longer, in the same order.

- **In turns.** The nearest shadow is drawn in every picture, the others one after the other. Torches do not move, so only what walks is late, by a picture or two. `?off=turns` draws all of them each time.
- **Flicker without swimming.** Only the brightness changes. A flame that moves 2 cm moves the end of a long shadow by 5 cm or more, and the whole floor swims. In 40 pictures with a still camera `flicker.mjs` called 1 of 56 moving
  places restless, at 1.34 where the limit is 1.35, and with `?off=turns` none.
- **Leave out what cannot be seen.** Small squads with a box of their own let each side of each shadow skip most of the army.

## An army on the graphics card

`bake` plays each clip once and writes the matrix of every bone, 30 times a second, into a texture. After that the processor only says what time it is. Each body reads its own row, so each is at another moment. `march` puts this into `positionNode`,
and shadows and the pass for ambient occlusion get it for nothing. The same function runs again for the time of the last picture and writes `positionPrevious`, so `traa` does not smear the legs.

| 420 bodies, three shadows | Card, ms | Processor, ms | Draws |
|---|---|---|---|
| Baked, 28 squads | 11.6 | 8 | 341 |
| `SkinnedMesh` with a mixer each (`?off=baked`) | 13.8 | 38 | 1488 |

With WebGL 2 the second way took 41 ms of the card and 58 of the processor. The comparison favours the crowd a little: far away it uses a lighter shape, and the others do not.

**One becomes many:** the first skeleton climbs out alone when the round begins, 15 m ahead in the free nave, and stands at second 3.4, when the hero is 5 m away. Along the walls the others follow from a second later on, the later the further away. This runs on the time of the round and not on the clock of the page: before, whoever waited at the title, and after the first round everybody, never saw it. The clip `rise` runs into `walk` within 0.45 s, and each one
comes up where its place in the rank will be. It is no trick with two models: the first one is a squad of one.

What it cannot do: a body cannot look at the player or fall alone. Take that one out of the squad and draw it as a `SkinnedMesh`. The crowd has 13,000 triangles per body near the eye and 2,800 beyond 11 m, and it changes in one picture.

## What went wrong here, and why

All but the vanishing bodies were seen in a picture. The names were read in three 0.187.0.

- **Fog from a place where nobody stands.** The first mist was a brown sheet, and the fireball had its halo 2 m too high. `cameraPosition` in a full-screen drawing is not your camera. Take the place from `uniform(camera.matrixWorld)`.
- **Jelly instead of glass.** `transmission` bends what is behind, but knows nothing of the far side of the crystal. The shader follows the ray to the facet where it leaves, and each of those shines differently.
- **Light through a pillar.** Blocks with joints let a torch behind them shine through as white lines. A plain core inside stops it. The board behind the wall must cast a shadow too.
- **Bodies that would vanish.** Read in the code and avoided from the start: a drawn squad has the box of one body at the origin. Give the geometry a box around all (`squad`).
- **A white fireball.** 90 bright discs on one spot are white, whatever their colour. Each may give only a fiftieth. Its light must be a real one with a shadow, or it is a sticker.
- **Jagged stones, and dots on the ground.** Whatever is placed in `positionNode` must write `positionPrevious` too, also when it lies still. Otherwise `traa` finds no past for it: `stays` in `main.ts`.
- **They grow out of the floor like grass.** What was missing was the floor: slabs that jump, tilt and stay, and dark earth.
- **The first one that nobody saw.** It stood behind the hero, far away, while 419 others came up. The place, the pause after it and a larger hole tell the eye where to look.
- **A model from a file came out a hundred metres tall and lying down.** `bake` took the pose of the bones but not the node that the mesh hangs under, and exporters put scale and turn there. `tests/crowd.ts` of this plugin compares each point with the one that three draws.
- **A flat ceiling on arches.** Arches carry a vault: `vault` in `hall.ts` builds the four curved faces between them, and the stones follow the curve.
- **Two eyes in the crystal.** Bright round spots inside it looked back. Now it holds one crooked flaw.
- **Mist that never stops.** `time` from `three/tsl` runs on while the game is paused, and no two test pictures are equal. Feed it the clock of the game.
- **Shade without shape.** The light from the walls was first far too weak. It left the ranks black, and ambient occlusion had nothing to darken.

**Still weak:** the hero is made to be seen from behind, in a cape that hides most of him. The dark under broken slabs is painted, not cast. Coins and stones are placeholders. The far end is a board behind mist, now blue as the night. Sound is the placeholder of the starter.

## A slower machine

No phone was measured. In this order, by the times above: `?cast=1`, then the `mist`, then `ao`, then half the squads (`SQUADS` in `main.ts`). Keep the stones, the return light and the grading.
