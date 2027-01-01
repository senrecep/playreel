# Twelve words that make a game fast

Read this when somebody says "it is slow", "it stutters", "it takes long to open" or "my laptop gets hot". "Fix the lag" names no change. A word does, and it can be measured.
The first seven are for the time of a picture, the last five for the size of the download. What to lay out from the first day, and what to leave until a number asks for it: "The budget" in `SKILL.md`.

`templates/slow/` is a night drive through a town with a tunnel, built as a beginner would build it and slow for real reasons. Each word is a switch. All numbers below come from it: three 0.187.0,
WebGPU, an RTX 4060 on Linux at 2560x1440. **No phone and no laptop was measured.** Two runs of the same step gave 5 and 8 ms for the processor, so trust the large steps only.

## First find out what is slow

Run it in the folder of the game. **A game that was not made with these templates** needs Playwright there and its own server, `--url http://localhost:5173`. Without the hook `window.__GAME__` the script times only `start`, as the game runs by itself.
The hook is a dozen lines: "The smallest hook" in `existing-game.md`.

```bash
node "<this skill>/scripts/measure.mjs" start --run 10            # card, processor, draws, triangles, garbage, longest pause
node "<this skill>/scripts/measure.mjs" start --run 10 --slow 6   # the same with the processor slowed six times
node "<this skill>/scripts/measure.mjs" start --size 1792x1008    # half the pixels
```

| What you see | What it is | Take |
|---|---|---|
| `cpuMs` high, `draws` in the thousands | The processor hands out too many draws. `--list 20` names them | 1, 2, 3 |
| `cpuMs` high, `draws` low | The code of the game itself: physics, finding ways, everybody asks everybody. 2,500 things that did cost 156 ms here, with 2 draws | None of the twelve. Record a performance trace, find the function, then a grid of neighbours or fewer steps a second |
| `gpuMs` falls by half with half the pixels | Too many pixels, too much work in each, or many see-through layers, each paid again | Fewer pixels, fewer real lights (6). Switch smoke, dust, grass and rain off and measure: then fewer and larger ones, a shorter life, or half the size |
| `gpuMs` stays the same with half the pixels | Too many triangles, or the shadow map | 4, 5, shadows only when needed |
| Both low on average, `longestMs` high again and again | Garbage. In a trace: "Major GC". Compare `garbage kB/picture`: in a minute a faster game makes more, because it draws more. Long ones come from much that lives and not from much that is thrown away: take a heap snapshot and ask what holds the largest group. In one game a small function of the library held four fifths, and pauses of 150 to 260 ms went away with it | 7 |
| One long pause when something new comes into view | A shader is made, or a picture goes to the card | Compile before play |
| `longestMs` low, `cardStoodMs` high | The card stood while the page counted on: a shader, or a picture on its way | Compile before play, and load in steps |
| One long pause when a lamp goes on, or as you walk past lamps | The number of lights changed, and three.js makes the shaders of all materials again | Fixed number of lights |
| One long pause at the first key | The sound starts there: `new AudioContext`, or the buffer of a hall. In one large game 54 to 64 ms and half a second later 36 to 46, then one normal picture each | Make both behind the loading screen, as `sound.ts` does, and only `resume()` at the key |
| All low, but it takes long to open | Bytes, or work at the start | 8 to 12. A trace tells which |
| All good, but the machine gets hot | It draws 170 pictures a second | "Pictures per second" in the menu |

**The average hides a pause.** 60 pictures a second are also 59 quick ones and one that stood still when the sword came down. Two checks look for that one:

- `tests/budget.spec.ts` plays each first time in `FIRST` and fails for every shader made after the loading screen. It counts and measures no time, so it says the same on every machine. The win has to be played, so "can be won" in `play.spec.ts` asks the same there. Add a `scenario()` just before each shot, explosion, enemy and lamp.
- `measure.mjs shot --run 3 --keys Space --longest 50` holds the keys, plays on in real time and fails when one picture stood longer than 50 ms, on the page or on the card. Only on a real card, and without other programs.
  Before each visit it waits up to a minute for a quiet processor and writes the rest into `cpu before %`. In one large game other programs changed the time until play by 10 s.

**Count before you search the code.** `measure.mjs start --list 20` names each thing of one picture, with its pass, its draws and its triangles. In one large game a figure that was put into the scene to warm its shaders,
and that nobody hid again, cost 155 draws and was seen by nobody. Look for a name with more draws than it has parts, and for things that are in the shadow pass although their shadow never shows. Give your meshes names.
Triangles are no time: switching off 272,000 of them gave 0.04 ms of the card there. It reads three.js only, and what lies in a `BundleGroup` is not counted again after its first picture.

A window that lies behind another gets fewer pictures from the browser. An empty page ran at 22 a second here, and that looked like a slow game. The script measures an empty page first: read that line.

## The first seven: the time of a picture

Each row has all the words above it. Street first, tunnel second. **%** is the share of pixels that this step changed, counted as in `techniques.md`.

| Word | Usual failure | It works when | Card ms | Processor ms | Draws | Triangles, street | % |
|---|---|---|---|---|---|---|---|
| Nothing | | | 8.9 / 6.7 | 134 / 140 | 10,662 / 10,745 | 20.9 M | |
| 1 **Frustum culling**, what is behind you. three does it by itself: here a line `frustumCulled = false` had switched it off | One mesh for the whole town, never outside the view | Turning round changes `draws` | 7.6 / 5.0 | 70 / 59 | 5,673 / 3,206 | 10.2 M | 0 / 0 |
| 2 **Occlusion culling**, what is behind walls. `parts/occlusion.ts` | A wall with a gate taken for closed: the town behind it is gone (`?fail=wall`) | 0 % changed, from many places | 6.4 / 4.1 | 29 / 36 | 1,635 / 974 | 2.8 M | 0 / 0 |
| 3 **Draw call batching**. `parts/levels.ts` with one level | Equal things not one after the other: each stays a draw | `draws` falls, triangles do not | 7.6 / 4.3 | 9 / 8 | 798 / 516 | 2.8 M | 0.2 / 0 |
| 4 **Level of detail**. `parts/levels.ts` | A pop when a level changes (`?fail=pop`). The fade draws both for a moment, and close by its dots can be seen | The far ones differ only at their edges | 8.1 / 4.3 | 12 / 10 | 930 / 518 | 0.8 M | 0.4 / 0 |
| 5 **Billboard impostors**, the skyline as cards. `parts/impostor.ts` | One picture for all sides (`?fail=card`), or light from the wrong side | You drive past and it turns | 7.8 / 4.1 | 11 / 11 | 918 / 514 | 0.7 M | 0.2 / 0 |
| 6 **Light baking**, a tunnel with forty lamps. `parts/bake-light.ts` | What moves stays dark in a bright tunnel (`?fail=bake`): give it the nearest lamps by number | The tunnel is dark without its map, and the car is lit as it passes each lamp | 2.9 / 1.8 | 6 / 5 | 918 / 514 | 0.7 M | 0 / 34 |
| 7 **Object pooling**, sparks. `parts/pool.ts` | A thing comes back with something from its last life | No new objects while they fly | 2.9 / 1.8 | 5 / 5 | 918 / 432 | 0.7 M | 0 / 0 |
| All twelve | | | 2.5 / 1.9 | 5 / 4 | 479 / 242 | 0.8 M | 4.6 / 0 |

From 7 pictures a second to more than 150. With the processor slowed six times: from about 1 to between 15 and 29, still not smooth.

**Alone, on the slow town:** batching took the processor from 134 to 12 ms, occlusion culling to 55, frustum culling to 70. Levels, cards, baking and pooling did nothing for it that stood out from the noise.
So begin with batching when `cpuMs` is the problem.

**A small thing counts by its parts:** each is a draw, and with shadows about three. Join the parts of one material, also in a model from a file. A car can be one body for each material while it stands, and fall into its parts when somebody gets in.

**What it cost.** Batching took the card 1.2 ms more in the street, probably because things are no longer drawn from near to far. Baking changed a third of the tunnel and made it a tenth darker: the shine of the lamps on tiles and road is gone, because a shine follows the eye.
Cars, sparks and the walls at both ends work out the six nearest lamps. The trim sheet changed 4 % of the street: other windows are lit.

### What gave nothing here, or less than its name

- **Levels and cards.** 2.8 million triangles became 0.7, and this card did not care. The processor needed more, because more kinds of shape are more draws. They are for a weaker card, which nobody measured.
- **The pool.** Most garbage came from three itself, for each draw: about half a megabyte per picture at the end. The pool took away about a sixth of that in the tunnel, and 82 draws, because the sparks became one mesh.
  For three things a second, write no pool.
- **Frustum culling written by hand.** three asks every mesh already. It cannot help when it sees one thing: a merged town, or an `InstancedMesh`. Its sphere is made once: after moving instances call
  `computeBoundingSphere()`. Vertices moved in a shader are unknown to it. Inside a `BundleGroup` nothing is culled at all.
- **Batching everything into one geometry.** Then all 20.9 million triangles are drawn from every place. `BatchedMesh` tests each instance, so words 1 and 2 go on working.

## The last five: the size of the download

The slow town comes as files. Everything that has to load, in MB, and with gzip:

| Word | Usual failure | Raw | gzip |
|---|---|---|---|
| Nothing | | 295.8 | 161.1 |
| 8 **Mesh quantization**: `npx --yes @gltf-transform/cli@4.5.1 quantize town.glb town.small.glb` | Too few bits: seams open, flat walls ripple | 227.7 | 153.0 |
| 9 **Trim sheets**: one picture with a row for each surface, and only one. `trim` in `world.ts` | Colour of the next row at the edge. Things of one row look alike | 130.9 | 57.1 |
| 10 **Tree shaking**: import names, never hand over a whole library as an object | `{ ...THREE }` once, and all of it stays | 126.5 | 55.8 |
| 11 **Audio synthesis**: `sound.ts` and `parts/engine.ts` | It sounds like a machine. Nobody has listened to this one | 114.0 | 45.0 |
| 12 **Procedural generation**: the town from one number, `plan.ts` | Every street alike, or a start that takes longer than the download | 1.08 | 0.31 |

- Opening took 9 s at step 0 and 3 to 4 s at step 12 **from a local disk**, at the end for painting pictures and not for loading.
- **Trim sheets flatter their word.** The pictures fell from 110.6 to 13.8 MB because each surface had eight rows and kept one. The sheet itself gives one material, so fewer draws: 881 → 433 in the street.
- Memory of the card went from 818 to 420 MB, nearly all by those seven rows. Quantized meshes saved none here, because the template turns them back into fractions to put them into one batch.
- `meshopt` in place of `quantize` gives 37.7 MB and not 85.2, and needs `setMeshoptDecoder`. Weighed, not loaded.
- A maker's town in PNG is the worst case. WebP or KTX2 come long before a rewrite as code. KTX2 also stays small on the card. Its encoder is not on this machine, so it was not run.
- A real model takes the place of one made by code through `playreel:assets`. Its licence goes into the ledger.

## Words the list leaves out

| What | Here |
|---|---|
| **Fewer pixels**, `setPixelRatio` | 0.7 of each side: card 2.5 → 1.4 ms in the street, 2.0 → 1.3 in the tunnel. The first thing to try when the card is slow. `keepUp()` in `look.ts` does it while you play, in steps down to a pixel ratio of 0.6, and gives one step back after each 30 quiet seconds. Where that does not hold, it waits twice as long before the next try, at most 4 minutes |
| **Shadows only when needed**, `shadow.autoUpdate = false` | `?frozen` draws them again every 12 m: 479 → 348 draws, 762,000 → 356,000 triangles, card 0.1 ms less. What moves has then no true shadow |
| **Compile before play** | `await look.warm(scene, look.render)` before `harness.ready()`, in `picture.ts`: one picture of everything, also what is behind the camera and the empty pools, then it waits for the card. The longest pause in the first 10 s of play, on a screen that gave a picture every 36 ms: track 2,459 → 37 ms, lake 879 → 37, dungeon 673 → 73, race 620 → 39. The loading screen stood 0.6 to 3.2 s longer. It also shows what is `visible = false`, but it knows of nothing that is not in the scene: a material that is swapped in later needs a hidden thing that wears it. A map or a bag is warmed by opening the real one for a moment behind the loading screen. Shaders for a mirror or another target must be made with the very settings of that drawing, such as its depth: one game made them all in vain, and only counting those made during play showed it. The town draws three places first: `?cold` leaves all of it out. The plain 3D starter calls `renderer.compileAsync(scene, camera)` before its loop, then draws once for the shader of the shadows. Shaders made during play, with a thing that comes into view after 3 s: 7 → 0. Glass (`transmission`) still makes shaders when it is first seen. When the card is lost while it waits, the loading screen stays and says that the game could not start. A hidden Chromium with `--enable-unsafe-webgpu` loses it here each time: test WebGPU in a visible window |
| **Fixed number of lights** | `parts/lamps.ts`: a few lights are made once and walk to the nearest lamps, dark before they leave. three.js writes the number of lights into every shader, so never add, remove or hide one: move it, or set its strength to 0. The walk past 40 lamps, shaders made in 6 s: 238 when each lamp was hidden from 7 m on, 88 when the eight nearest were shown, 0 with `lamps.ts`. The longest picture was 679 ms with hidden lamps and 43 with `lamps.ts`, on a screen that gave one every 36 ms |
| **Overdraw**, smoke over smoke, fire, water | Each see-through layer paints the same pixel again. Lit sheets of glass over the plain 3D view, 2560 × 1440, RTX 4060: none 1.0 ms, 20 that fill the picture 13.0, 60 of them 39.6, 60 that cover about a third of it 15.1. So fewer and denser puffs, small ones near the camera, an unlit material, and none where nothing can be seen. The triangles tell nothing: 60 sheets have 120 |
| **A cap on pictures** | `if (harness.skip(now)) return;` first in the loop brings "Pictures per second" into the menu: all, 60 or 30. It leaves out every second or third, always the same. Heat was not measured |
| **Loading in steps** | First what the player sees in the first ten seconds, the rest while they play, piece by piece: `download.ts`, "Files that come later" in `starter.md`. Give a piece a share of the picture and no fixed size: with 6 ms each the work of one game took 40 s on a slow machine, a quarter of the time of each picture went well. Write "half a second" and not "20 pictures". Then look for every way in that takes the work for done: a saved round, a round from a file or another tab may open in the room that is not there yet. That part was learnt in another game |
| **One sheet for several models** | Twelve small things from a shop are twelve pictures and twelve draws at least. `one_sheet.py` in `playreel:assets` bakes them into one material, and a `BatchedMesh` can then draw them together. Put things of like size on one sheet. Tried with two boxes: the colours were the same to the eye. No frame time was measured |

## Start

Make the 3D game as in `SKILL.md`, then:

```bash
cp "<this skill>/templates/slow/"*.ts "<this skill>/templates/parts/"{effects,hud,picture,pool,levels,impostor,occlusion,bake-light,engine}.ts src/
cp "<this skill>/templates/slow/files.mjs" tests/ && mv src/slow.spec.ts tests/   # the second tries cards and baked light on your card
npm run typecheck && npm run play
node tests/files.mjs    # only for fewer than twelve words: writes 420 MB into public/slow/. Keep it out of git and out of a build
```

`?words=0` to `?words=12` is a step, `?on=cull,batch` only these, `?off=levels` all but this one, `?at=600` a place, `?run` a drive that is the same each time. Tree shaking is a switch of the build:
`VITE_SLOW=1 npm run release`.

For your own game copy single files from `templates/parts/`. Each says at the top what it needs, and none needs a file of the town.

## What went wrong here

- **A pause of half a second or more, shortly after the start,** wherever the car was. Drawing first was not enough: the card still had that work before it when play began. Wait for it (`settled`).
- **Nine pictures painted on a canvas took 2.7 s to reach the card.** As plain numbers in a `DataTexture` a fifth of a second.
- **A tunnel needs its own rule.** From inside, one sees nothing over its walls, however low they are on the plan. They count as endless while the eye is under the roof.
- **The baked map did nothing at first, and nobody saw it.** The walls also asked the six nearest lamps, so the tunnel was bright without it. Turn a thing off and count: no changed pixel means it does not work.
  And with a `vertexNode` three takes the place of a pixel from the screen, so lamps shone from a wrong place.
- **Cards had holes** wherever two views mix: the jump between them looks to the card like a great distance. `.grad()` tells it the true step. In WebGL 2 one view was missing from afar.
- **Towers as cards were lit from the wrong side**: each stood at its own angle, and the moon was not yet in its place when they were photographed. Now all face one way, and the moon comes first.
