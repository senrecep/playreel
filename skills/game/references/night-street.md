# A wet street at night

A street of brick houses in the rain, with lit signs, puddles and people under umbrellas, seen from behind a courier on a hovering sled. It runs, and everything in it is
made by code when the page starts: no model and no picture is downloaded. Read this for a city, for night, for anything wet, and for many lamps. Rain alone: `weather.md`. A
wall or a cloth close by: `techniques.md`.

## Start

Run both commands of "Start" in `SKILL.md`, the 2D one and the one for 3D. Then:

```bash
cp "<skill>/templates/parts/"{picture,mirror,wet,rain,soft-rain,sculpt,person}.ts "<skill>/templates/street/"*.ts src/
npm run typecheck && npm run bot && npm run play
```

The rules stay those of the starter: lanes, things to dodge, things to catch. Change `road.ts` first (where the street bends, how high the houses are, how far apart the lamps
stand), then the light in `LOOK` of `look.ts`, then colours and signs in `surfaces.ts`. Look from three places after each step, and once from the side.
A real model takes the place of a part made by code: load a GLB instead of `createPerson` in `hero.ts` or of one entry in `parts` in `world.ts`. `playreel:assets` finds one, and its licence goes into the ledger.

Every technique has a switch in the address. `?off=mirror,rings` takes two away.

## The techniques, in the order to add them

Light first. A night is made of what is lit, and a brick wall that nothing shines on may as well be black.
**ms** is the time of the graphics card, and **%** the share of pixels that changed, each against the full picture with only this one missing. The first number is from behind the sled, the second
from beside a puddle without him.

| Technique, switch | Without it | Usual failure | It works when | ms | % |
|---|---|---|---|---|---|
| **Light from signs** `spill` | Bright letters that light nothing | One lamp for all signs, or a real lamp for each: hundreds. See "Lamps by number" | Wall, pavement and rider take the colour of the shop they pass | 0.8, 0.8 | 74, 82 |
| **Houses by number** `vary` | The same house again and again | Only the colour changes. Vary width, floors, kind of window, brick, and leave some dark | You cannot find two equal houses in one picture | 0.3, 0.3 | 76, 67 |
| **Surfaces from code** `textures` | Clay | Rust in blotches as large as a hand looks like camouflage. Scratches are thin, rust starts at edges and is rare | Brick has joints, and paint chips are smaller than a fist | 0.7, 0.6 | 25, 39 |
| **Wet road that mirrors** `mirror` | A dry road after rain | The whole road is a mirror. Only puddles are: wet asphalt smears each light into a tall streak | A sign stands upside down in the puddle and is a streak beside it | 0.8, 0.7 | 12, 19 |
| **Rain rings** `rings` | Puddles of glass | A grid of rings that all start together | Rings cross, fade, and bend what is mirrored | 0, 0.1 | 0.4, 1.9 |
| **Rooms behind glass** `rooms` | Yellow stickers | The same room everywhere, or walls that slide when you pass | From the side you see the side wall, and curtains hang in front of the room | 0, 0 | 5, 4 |
| **Light in the fog** `cones` | Lamps in a vacuum | Milk everywhere | There is a dark gap between two cones | 3.2, 3.0 | 49, 81 |
| **Shadow of the rider** `shadow` | He floats, which is right, but above nothing | A shadow map for each lamp | It turns round him as he passes a lamp | 0.5, 0.4 | 0.6, 0.6 |
| **Contact shadows** `contact` | Posts stand on the ground like stickers | The road in the distance goes dark: see below | A post under a lamp has a short shadow that starts at its foot | 0.9, 1.0 | 0.4, 0.6; 0.7 near a post |
| **Ambient occlusion** `ao` | Doorways are flat | Expected to do the work of the line above | Only corners change | 1.4, 1.4 | 1.8, 2.2 |
| **Bloom** `bloom` | Signs are painted | So strong that no letter can be read | Tubes glow, letters stay | 0.4, 0.3 | 2.5, 1.3 |
| **People** `people` | A town after the end of the world | Dolls that glide. Feet stay where they touch, and a dark spot lies under them, or they hang in the air | They walk at their own pace, and the umbrella is held by a hand | 0.7 | 0.4, 1.1 |
| **Drops on the lens** `lens` | Rain falls somewhere else | Drops over the whole picture, all of one size | Few, most at the edge, each with a small picture upside down, some run down | 0.3, 0.3 | 1.1, 1.2 |
| **Colour grading** `grade` | Brown | Lifted blacks: that is fog, and fog is there already | Shade is cool, lamps are warm, black stays black | 0, 0 | 18, 13 |

Grain `grain`, shutter blur `blur`, dark corners `vignette`, smoothing `traa`, `rain` and `spray` have switches too. Behind the sled spray costs 0.7 ms, smoothing 0.5, blur 0.3, and rain nothing that could be measured.

**The whole frame:** 11.2 ms behind the sled and 9.9 beside the puddle, at 2560x1440 on an RTX 4060 with WebGPU. With the thirteen others off it was 2.6 ms before the people walked, and at 1920x1080 the full picture takes 6.4. The light in the fog is the first thing to save on: fewer looks in `wetAir`.

**How far to trust the table.** `people` was measured later, four times by turns, both shares from behind the sled, where two equal pictures differed in 0.2 %. Each other line stood between two pictures of the full scene and is compared with their mean, three times on another turn, and the middle one is written here. Three turns of one line lay 0.1 to 0.4 ms apart behind the sled and
less than 0.1 beside the puddle, except mirror and contact shadows. So 0 means "less than 0.2". Two equal pictures differ in up to 1.4 % of their pixels: a share below 2 says little, look at the place itself.

**WebGL 2** (`?off=webgpu`) draws the same picture: 1.2 % of the pixels differ, as many as between two equal pictures. It took 12.0 ms behind the sled in a quiet moment and 18 while other work was using the card.

## Four that were new here

- **Rooms without geometry.** The pane is one flat piece. For each pixel the line of sight goes on behind it until it meets a wall, the floor or the ceiling of a box: three divisions, and the smallest wins (`rooms`). Size, wallpaper, lamp, curtains
  and furniture follow from the number of the window. Furniture is a flat picture on two planes inside the room, so it moves against the wall. The box ignores the thickness of the wall, and nobody walks in there.
- **Rain rings.** Three grids of different size lie over the ground. Each square holds one ring at a time, at a new place each time, chosen by number. The ring only bends the normal (`rainRings` in `wet.ts`), and the mirror does the rest. They fade out between 9 and 26 m, where they would flicker.
- **Contact shadows.** `SSSNode.js` of three finds them in the depth picture, for one `DirectionalLight` only. Here each lamp has its own direction, so the walk of 14 steps stands inside the light (`contact`).
  Ambient occlusion darkens a corner from all sides and only takes away sky light, which a night has little of. A contact shadow has a direction and takes away the lamp. Use both, and expect most from this one near a lamp. It cannot know what the picture does not show.
- **Drops on the lens.** They are for the mood and against the player. The setting "Shake and flashes" takes them away, and so does a system that asks for less motion.

**Planar or screen space?** Planar here. The road is flat, so one second picture from below holds everything. The brightest signs hang above the upper edge of the screen, and
screen space does not know them: their reflections would vanish when you come close. Use screen space for uneven ground: `techniques.md`. That choice was not measured here, only the planar one. Hills need another way, because one mirror serves one height.

**Lamps by number.** The plan has 72 lamps and 223 lit shops. A pixel asks only the 2 lamps and 6 shops around it, and finds them by its place along the street: `floor(metres / 24)`. Places and colours stand in two small textures (`tellLights`).
So a longer street costs nothing more. Keep the reach of a light below the next cell but one, or its edge shows as a line on the road.

**A street that never ends.** It is a ring of 1728 m, and `s % LENGTH` is the only trick. Everything that repeats must fit into it a whole number of times: the bends, two lamps, the box of the rain, the slabs (`fit`), and the last houses take what
is left. At the seam camera and hero jump by one length, and `positionPrevious` with them, or one picture is smeared. For another length keep to multiples of 144.

**One way to look.** The scene is made for a view along the way: 200 m of it stand in front and 45 m behind (`BEHIND`), and `wetAir` counts the fog cones ahead only. For a free camera draw more behind and let its loop begin behind the eye.

## What went wrong here, and why

Each of these was seen in a picture of this scene. The names were read in three 0.187.0.

- **A black line across the horizon**, in one picture of 32. The fog divided by the slope of the line of sight and used +0.0001 where that was nearly 0, also for a slope just below it. The way to the ground became -19 000 m. Keep the sign: `slant`.
- **Contact shadows that did nothing.** The depth picture was given to the light through `context({ depthBefore: node })`. Three searches the nodes in a context for more contexts, found the empty one of the first pass, and that one won. Give a function that returns the node. A technique whose switch changes nothing is not subtle, it is off.
- **The road in the distance went dark** once they worked on paper. A pixel of road covers 3 cm of depth at 10 m and a metre at 50, so the slack grows with the square of the distance: `slack`.
- **"Writable usage and another usage" from WebGPU.** The pass for depth and normals is drawn in the middle of the picture that asks for it and inherits its context, so it read the depth it was writing. Give it a context of its own with those entries set to `undefined`.
- **Signs full of white dots.** The number of the sign comes from the instance and arrives as 13.9999 in some pixels, which is the sign before. Round it before use.
- **A game that stood still for 7 seconds after the loading screen.** Shaders compile at the first pictures. `warm` in `picture.ts` waits for them behind the screen, and one drum and one ring lie below the road so that theirs are ready too. The first pass has no colour, so it gets no light and no fog (`bare`). Loading now takes about 6 s with WebGPU and 3 with WebGL 2, on a desktop. Paint each picture once, and use no `Math.hypot` in a loop over millions of points.
- **A game that did not start on a slow processor.** The first picture carried a time 17 s in the past, and the rules waited for that. Never pass a negative step on.
- **Rain that `traa` wipes away.** It mixes a little of the new picture into many old ones, and a drop is somewhere else each time. Rain, flames and spray are in a second scene, drawn after it, and ask the depth picture what stands in front of them.
- **Rain like broken sticks.** A solid streak is thinner than a pixel a few metres away. `soft-rain.ts` draws it as a soft band instead.
- **Kerbs with torn stripes.** The mirror is right only for flat ground. Fade it out where a face stands upright.
- **Upright signs that did not belong to anything.** They were picked by chance, repeated side by side and gave no light. Now `SUITS` in `road.ts` picks one that fits the shop, and its colour goes into the light of that shop.
- **`keepUp` took pixels for nothing.** A browser held at 30 pictures a second never gets faster, so the picture got coarser to the end. It now gives the pixels back when a step brought less than 8 %.
- **A rider like bare muscles.** Sine waves on a body made of round parts give muscles, or a quilt. Cloth has narrow folds between flat places, and they start where it is pulled: elbow, armpit, waist. `person.ts` does that for everybody.

**Still weak.** Every shop has the same kind of shelf, also the one that sells fish. Seven bodies come back every 108 m, and they neither stop nor meet. Only the rider throws a true shadow. Reflections on
the pavement are the mirror of the road, shifted, and wrong for things that touch the wall. The rider is made to be seen from behind: for a camera nearer than 3 m take a real model.

## A phone

No phone was measured. This is a judgement from the times above: keep signs, houses by number, surfaces and rooms, which cost little. Take away `cones`, `ao` and `contact` first, which are more than half of what can be taken away, then `mirror`, which takes 59 of the 213 draws. In a desktop window of the size of a phone the picture holds, upright too.
