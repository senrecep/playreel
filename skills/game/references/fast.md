# Twelve words that make a game fast

Read this when somebody says "it is slow", "it stutters", "it takes long to open" or "my laptop gets hot". "Fix the lag" names no change. A word does, and it can be measured.
The first seven are for the time of a picture, the last five for the size of the download. How it should look: `techniques.md`.

`templates/slow/` is a night drive through a town with a tunnel, built as a beginner would build it and slow for real reasons. Each word is a switch. All numbers below come from it: three 0.187.0,
WebGPU, an RTX 4060 on Linux at 2560x1440. **No phone and no laptop was measured.** Other programs ran beside it, and two runs of the same step gave 5 and 8 ms for the processor. Trust the large steps only: steps 5 to 12 were timed again later than 0 to 4.

## First find out what is slow

```bash
node "<skill>/scripts/measure.mjs" start --run 10            # card, processor, draws, triangles, garbage, longest pause
node "<skill>/scripts/measure.mjs" start --run 10 --slow 6   # the same with the processor slowed six times
node "<skill>/scripts/measure.mjs" start --size 1792x1008    # half the pixels
```

| What you see | What it is | Take |
|---|---|---|
| `cpuMs` high, `draws` in the thousands | The processor hands out too many draws | 1, 2, 3 |
| `cpuMs` high, `draws` low | The code of the game itself: physics, finding ways, everybody asks everybody. 2,500 things that did cost 156 ms here, with 2 draws | None of the twelve. Record a performance trace, find the function, then a grid of neighbours or fewer steps a second |
| `gpuMs` falls by half with half the pixels | Too many pixels, or too much work in each | Fewer pixels, fewer real lights (6) |
| `gpuMs` stays the same with half the pixels | Too many triangles, or the shadow map | 4, 5, shadows only when needed |
| Both low on average, `longestMs` high again and again | Garbage. In a trace: "Major GC". Compare `garbage kB/picture`: in a minute a faster game makes more, because it draws more | 7 |
| One long pause when something new comes into view | A shader is made, or a picture goes to the card | Compile before play |
| All low, but it takes long to open | Bytes, or work at the start | 8 to 12. A trace tells which |
| All good, but the machine gets hot | It draws 170 pictures a second | A cap |

A window that lies behind another gets fewer pictures from the browser. An empty page ran at 22 a second here, and that looked like a slow game. The script measures an empty page first: read that line.

## The first seven: the time of a picture

Each row has all the words above it. Street first, tunnel second. **%** is the share of pixels that this step changed: one channel by more than 10 of 255. With a threshold of 2 it is 13 % and not 5 in the last row, and 88 % and not 34 for baking.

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

From 7 pictures a second to more than 150. With the processor slowed six times: from about 1 to between 15 and 29, by what else the machine did in three runs. That is still not smooth.

**Alone, on the slow town:** batching took the processor from 134 to 12 ms, occlusion culling to 55, frustum culling to 70. Levels, cards, baking and pooling did nothing for it that stood out from the noise.
So begin with batching when `cpuMs` is the problem.

**What it cost.** Batching took the card 1.2 ms more in the street, probably because things are no longer drawn from near to far. Baking changed a third of the tunnel and made it a tenth darker: the shine of the lamps on tiles and road is gone, because a shine follows the eye.
The floor and the vault have their light in a map. Cars, sparks and the walls at both ends work out the six nearest lamps. The trim sheet changed 4 % of the street:
eight rows of rooms behind the windows became one, so other windows are lit.

### What gave nothing here, or less than its name

- **Levels and cards.** 2.8 million triangles became 0.7, and this card did not care. The processor needed more, because more kinds of shape are more draws. They are for a weaker card, which nobody measured.
- **The pool.** Most garbage came from three itself, for each draw: about half a megabyte per picture at the end. The pool took away about a sixth of that in the tunnel, and 82 draws, because the sparks became one mesh.
  The longest pause jumped between 9 and 290 ms without a pattern. For three things a second, write no pool.
- **Frustum culling written by hand.** three asks every mesh already. It cannot help when it sees one thing: a merged town, or an `InstancedMesh`. Its sphere is made once: after moving instances call
  `computeBoundingSphere()`. Vertices moved in a shader are unknown to it. Inside a `BundleGroup` nothing is culled at all.
- **Batching everything into one geometry.** Then all 20.9 million triangles are drawn from every place. `BatchedMesh` tests each instance, so words 1 and 2 go on working: triangles before and after are the same.
- **Not tried:** occlusion queries of WebGPU (`occlusionTest`, `isOccluded`: the answer comes later than the picture), `BundleGroup`, and the meshlets in the examples of three.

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

- Opening took 9 s at step 0 and 3 to 4 s at step 12 **from a local disk**. No network was in that number. At the end the time goes into painting pictures, not into loading.
- **Two of these numbers flatter their word.** The pictures fell from 110.6 to 13.8 MB because each surface had eight rows and kept one. One row for each in a file of its own would weigh the same. The sheet itself gives one material, so fewer draws: 881 → 433 in the street.
  And 34 of the 153 MB of the town are far levels, which steps 0 to 3 load and never draw.
- Memory of the card went from 818 to 420 MB, nearly all by those seven rows. Quantized meshes saved none here, because the template turns them back into fractions to put them into one batch.
- With meshopt instead of plain quantization the town is 37.7 MB and not 85.2: `meshopt` in place of `quantize`. The loader then needs `setMeshoptDecoder`. The tool is MIT. This was written and weighed, not loaded.
- A maker's town in PNG is the worst case. WebP or KTX2 come long before a rewrite as code. KTX2 also stays small on the card. Its encoder is not on this machine, so it was not run.
- A real model takes the place of one made by code through `playreel:assets`. Its licence goes into the ledger.

## Words the list leaves out

| What | Here |
|---|---|
| **Fewer pixels**, `setPixelRatio` | 0.7 of each side: card 2.5 → 1.4 ms in the street, 2.0 → 1.3 in the tunnel. The first thing to try when the card is slow. `keepUp()` in `look.ts` does it while you play |
| **Shadows only when needed**, `shadow.autoUpdate = false` | `?frozen` draws them again every 12 m: 479 → 348 draws, 762,000 → 356,000 triangles, card 0.1 ms less. What moves has then no true shadow |
| **Compile before play** | The template draws three places behind the loading screen, then waits for the card (`onSubmittedWorkDone`, WebGPU only). In five drives of 600 pictures none took over 50 ms. With `?cold` one took 0.8 s, about 90 pictures after the start |
| **A cap on pictures** | `?cap=30`. The way to a cool laptop. Heat was not measured |
| **Loading in steps** | First what the player sees in the first ten seconds, the rest while they play. Not built here |

## Start

Make the 3D game as in `SKILL.md`, then:

```bash
cp "<skill>/templates/slow/"*.ts "<skill>/templates/parts/"{effects,hud,picture,pool,levels,impostor,occlusion,bake-light,engine}.ts src/
cp "<skill>/templates/slow/files.mjs" tests/ && mv src/slow.spec.ts tests/   # the second tries cards and baked light on your card
npm run typecheck && npm run play
node tests/files.mjs    # only for fewer than twelve words: writes 420 MB into public/slow/. Keep it out of git and out of a build
```

`?words=0` to `?words=12` is a step, `?on=cull,batch` only these, `?off=levels` all but this one, `?at=600` a place, `?run` a drive that is the same each time. Tree shaking is a switch of the build:
`VITE_SLOW=1 npm run release`.

For your own game copy single files from `templates/parts/`. Each says at the top what it needs, and none needs a file of the town.

## What went wrong here

- **A pause of half a second or more, shortly after the start,** wherever the car was. Drawing the places first was not enough: the card still had that work before it when play began. One line that waits for it ended it.
- **A picture painted on a canvas took 2.7 s to reach the card**, nine of them. As plain numbers in a `DataTexture` it was a fifth of a second.
- **A tunnel needs its own rule.** From inside, one sees nothing over its walls, however low they are on the plan. They count as endless while the eye is under the roof.
- **The baked map did nothing at first, and nobody saw it.** The walls also asked the six nearest lamps, so the tunnel was bright without it. Turn a thing off and count: no changed pixel means it does not work.
  And with a `vertexNode` three takes the place of a pixel from the screen, so lamps shone from a wrong place.
- **Cards had holes** wherever two views mix: the jump between them looks to the card like a great distance. `.grad()` tells it the true step. In WebGL 2 one view was missing from afar, because three makes the small copies of a picture before the newest view has arrived.
- **Towers as cards were lit from the wrong side**: each stood at its own angle, and the moon was not yet in its place when they were photographed. Now all face one way, and the moon comes first.
