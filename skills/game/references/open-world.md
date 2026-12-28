# A wide world

Read this for open land that the player crosses as he likes: an island, a desert, a valley. How such land looks is in `landscape.md`, whether one hidden way is found in `levels.md`.
A wide world is composed and not filled. Decide where things stand while the land is still a height function, because a hill is cheap to move then.

## Start

```bash
R="<this skill>/templates/rules"
cp "$R/src/sights.ts" src/ && cp "$R/tests/sights.ts" tests/ && node tests/sights.ts
```

`sights.ts` has no imports, so it works with any game that has a height function. That is why it is a file of its own and not part of `levels.ts`. Write a list of places and a likely way, and let Node walk it:

```ts
// tests/way.ts, then: node tests/way.ts
import { around, sights, tell, type Place } from '../src/sights.ts';
const places: Place[] = [
  { name: 'horn', x: 0, z: -60, tall: 110, wide: 90, land: true },   // a peak: the ground itself
  { name: 'mill', x: -140, z: 390, tall: 17, wide: 12 },             // metres
];
console.log(tell(sights(height, places, [[0, 560], [0, 455], [-300, 250]], { speed: 6, eye: 3 })));
console.log(around(height, places, { eye: 3 }));                     // from each place all round: what else is in view
```

It prints for every 5 seconds what is in view, what is NEW and what came back, then for each place its first sight, and the longest times without anything new and with nothing at all. Give it `speed`, `eye` and `fov` of your game, and `far` when haze ends the view.
It sees the ground only: no trees, no colour, no light. A thing counts from 12 pixels in a picture of 1080 lines. That is a starting value. At this size a mill was a speck that one only just finds in the picture.

**It prints and does not judge.** Known open worlds were timed at 32 to 87 seconds between two things worth a look, by two people with two ways of counting. So seconds are a mood and no quota, and a horse or a car needs new ones.

## Compose

| Principle | Do | Usual failure | Check |
|---|---|---|---|
| **Content decides the size** | List the places first, with a line for each: what draws one there, what one finds, can it be cut. Then make the land just large enough | A large map is made first and filled with filler | Strike out any one place. The game must still begin, make sense and end |
| **One mark for each region** | One shape that is seen from nearly everywhere, and that looks different from each side | A round cone: one sees it and still does not know where one is | `sights` with `sides: 180`: the seconds in view of the mark. Pictures from four sides |
| **Land is a curtain** | Three clear sizes of hill: the largest as mark, the middle to hide a place, the smallest only for the feet. Put a middle one across the line of sight | Noise: all hills equally high, none hides and none leads | NEW is spread over the way, and not all in the first line |
| **Hidden, then revealed** | On top of the curtain the next place stands ahead, best with a second one beside it | A place behind the edge of the picture, so one passes it | "never seen" in the printout |
| **Several pulls** | From each place at least two others in view, so whoever is stuck at one has somewhere else to go | One line of places: a corridor, however wide the land is | `around`: count the places with fewer than two others |
| **Rest** | After an arrival some seconds with nothing new, but with something to do or to hear: a slope to choose, wind, a change of light | Every gap is filled, so nothing stands out. Or a flat walk with nothing at all | Cut an empty stretch in half. If the arrival feels the same, it was padding |
| **Shapes keep their promise** | One rule for each ability, and nothing in the world near its limit: for example walkable below 30 degrees, a wall above 45, nothing between | One slope of 40 degrees holds and the next does not | A histogram of the slopes. Loose sand lies at up to 34 degrees, so tell it by its look and by how it slides |
| **The world shows the way** | Smoke, light, birds or a path before any marker on the screen | Markers first. Taken away later, they leave a chore without a sign | Hide the interface. Each place is found by something seen or heard |

## What it did for one island

Eleven small places on noise hills, 1.3 km across, a walker of 6 m/s, five beacons to light in 20 minutes. Then the same places on a composed land. 80 imitated players walked to whatever they saw and knew no way:

| Land | All five found | Places found | Fewer than two others in view | Longest without anything new |
|---|---|---|---|---|
| First plan: noise, places spread evenly | 0 of 80 | 4.2 of 11 | 5 of 11 | 78 s |
| A mountain, nine long hills as curtains, taller beacons | 9 of 80 | 8.3 of 12 | 3 of 11 | 82 s |
| The same, each beacon on a hill of its own | 45 of 80 | 9.4 of 12 | 2 of 11 | 186 s |

- **The start tells most.** The first plan showed nothing for 15 seconds and the first beacon after 55. Afterwards the mountain stood there at once, and behind the first gap a mill and a beacon.
- **The longest time without anything new got worse while the land got better.** On the third land everything had been seen after 205 seconds, and from then on one walked to known goals. Read the number together with `around`, never alone.
- **Size and place both count.** The first land with the tall beacons gave 2 of 80, the third with the small ones 11.
- **Let imitated players choose by sight,** and not by your way: `sizeFrom` says how large a thing stands before them. They take one of the things in view, the larger the likelier, and turn round when they see none.
- Not tried there: strangers who play. `trial.mjs` in `playreel:playtest` is the next step, with "Where would you go, and why?".

On the mountain lake of `landscape.md`, at 34 m/s, the hut and five peaks came into view within 2 seconds, and nothing new in the 38 seconds after that. Pictures from the ride agree. That is enough for a short ride. A journey needs a second place behind a bend.

## Far from zero

The card counts places in 32 bits. The Godot manual advises 4 to 8 km from zero at most for a game seen from behind. In three 0.187.0 a wall of small boxes 3 m from the eye was drawn at zero and far away, with WebGPU and WebGL 2 alike.
This share of the pixels changed:

| | 1 km | 8 km | 100 km |
|---|---|---|---|
| Meshes, each with its own position | 0.06 % | 0.32 % | 5.4 % |
| World places inside a geometry or in `InstancedMesh` | 0.02 % | 0.6 % | 6 to 7 % |
| The first, with `renderer.highPrecision = true` | 0 | 0 | 0 |
| The second, with it | as before | as before | as before |
| Instances counted from the middle of their piece, the mesh placed there, with it | 0 | 0 | 0 |

- So build the land in pieces: vertices and instances count from the middle of the piece, `mesh.position` holds the rest, and set `highPrecision`. The rules count in 64 bits and stay as they are.
- Where a shader needs the place in the world, as for a texture on the ground, the error stays. Then move the zero: take the same offset from the camera and from every piece, at a moment when nothing else moves. Neither this nor shadows so far out were tried.

## Near and far

Far hills that flicker through each other come from `near`, not from `far`. The gap that two surfaces need so that the back one never shows through (steps 0.1, 0.2, 0.5 and so on, 24 bits, WebGPU):

| `near` | at 500 m | at 1 km | at 3 km |
|---|---|---|---|
| 0.1 | 1 m | 2 m | 10 m |
| 0.5 | 0.1 m | 0.5 m | 5 m |
| 1 | 0.05 m | 0.2 m | 1 m |

- `far` at 6,000 or 60,000 m made almost no difference. Set `near` as far out as the camera allows: 0.5 behind a figure. Hands close to the eye need their own camera.
- `reversedDepthBuffer: true` needed no more than 0.01 m in all of these. But with `look.ts` of the cinematic view the sky then covered the land, so look at the whole picture after you turn it on. `logarithmicDepthBuffer: true` gave the same 0.01 m, and was not tried in a game.
