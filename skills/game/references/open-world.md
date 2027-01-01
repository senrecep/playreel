# A wide world

For open land that the player crosses as he likes. How it looks is in `landscape.md`, whether one hidden way is found in `levels.md`.
A wide world is composed and not filled. Decide where things stand while the land is still a height function: a hill is cheap to move then.

## Start

```bash
R="<this skill>/templates/rules"
cp "$R/src/sights.ts" src/ && cp "$R/tests/sights.ts" tests/ && node tests/sights.ts
```

`sights.ts` works with any height function. Write a list of places and a likely way, and let Node walk it:

```ts
// tests/way.ts, then: node tests/way.ts
import { around, sights, tell, type Place } from '../src/sights.ts';
import { height } from '../src/land.ts';  // yours: metres of ground at x, z
const places: Place[] = [
  { name: 'horn', x: 0, z: -60, tall: 110, wide: 90, land: true },  // a peak: the ground itself
  { name: 'mill', x: -140, z: 390, tall: 17, wide: 12 },  // metres
];
console.log(tell(sights(height, places, [[0, 560], [0, 455], [-300, 250]], { speed: 6, eye: 3 })));
console.log(around(height, places, { eye: 3 }));  // from each place all round: what else is in view
```

It prints every 5 seconds what is in view, NEW or back again, then the first sight of each place, and the longest times without anything new and with nothing at all. Give it `speed`, `eye` and `fov` of your game, and `far` when haze ends the view.
**The picture is 16:9 unless you give `aspect`.** Run it again for an upright phone, such as `fov: 70, aspect: 390 / 844`: on a way over the island below, three of twelve places were then never seen.

- It knows only your list. List every summit, cliff and shoulder one really sees, or a land that lives by its skyline looks empty.
- It sees the ground only: no trees, colour or light. One line to the middle decides, so list a broad mark as two or three: left, middle, right.
- A thing counts from 12 pixels in a picture of 1080 lines, a starting value: such a mill was a speck.
- **Write down what counts as worth a look before you measure.** Afterwards the list stretches until the result looks good.
- **From a door** ask only what stands in front of it: one place, `sights` with a way of 10 m straight out. `around` looks to all sides and hides an empty view at the door.

**It does not judge.** Known open worlds were timed at 32 to 87 seconds between two things worth a look: a mood and no quota, and a horse needs a new number.

## Compose

| Principle | Do | Usual failure | Check |
|---|---|---|---|
| **Content decides the size** | List the places first: what draws one there, what one finds, can it be cut. Then make the land just large enough | A large map first, then filler | Strike out any one place: the game must still begin, make sense and end |
| **One mark for each region** | One shape seen from nearly everywhere, and different from each side | A round cone: one sees it and still does not know where one is. Or it stands before a roof or a slope of its own colour: its outline must reach the sky | `sights` with `sides: 180`: its seconds in view. Pictures from four sides |
| **Land is a curtain** | Three sizes of hill: the largest as mark, the middle across the line of sight to hide a place, the smallest for the feet | Noise: hills all equally high, none hides or leads | NEW is spread over the way |
| **Hidden, then revealed** | On top of the curtain the next place stands ahead, best with a second beside it | A place behind the edge of the picture, so one passes it | "never seen" in the printout |
| **Several pulls** | From each place at least two others in view, so whoever is stuck has somewhere else to go. The mark seen from everywhere does not count | One line of places: a corridor, however wide the land is | `around`: count the places with fewer than two others. It leaves out what is `land` |
| **Rest** | After an arrival some seconds, counted by `scripts/rhythm.ts` and not in metres, with nothing new, but something to do or hear: a slope to choose, wind, other light | Every gap filled, so nothing stands out. Or a flat, empty walk | Cut an empty stretch in half. If the arrival feels the same, it was padding |
| **Shapes keep their promise** | One rule for each ability, and nothing near its limit: say walkable below 30 degrees, a wall above 45, nothing between | One slope of 40 degrees holds and the next does not | A histogram of the slopes. Count which ways each degree closes before you choose the limit. Loose sand lies at up to 34 degrees, so show it by its look and by sliding |
| **The world shows the way** | Smoke, light, birds or a path before any marker | Markers first, and nothing to follow without them | Without the interface each place is found by something seen or heard |

## What it did for one island

Eleven small places on noise hills, 1.3 km across, a walker of 6 m/s, five beacons to light in 20 minutes. Then a composed land: the beacons stayed and grew from 6 to 14 m, the six others were moved and made larger, and a mountain came as the twelfth. 80 imitated players walked to whatever they saw. The last column is one way for all three, from beacon to beacon:

| Land | All five found | Places found | Fewer than two others in view | Longest without anything new |
|---|---|---|---|---|
| First plan: noise, places spread evenly | 0 of 80 | 4.2 of 11 | 5 of 11 | 78 s |
| A mountain, nine long hills as curtains, taller beacons | 9 of 80 | 8.3 of 12 | 3 of 11 | 120 s |
| The same, each beacon on a hill of its own | 45 of 80 | 9.4 of 12 | 2 of 11 | 160 s |

- **The start tells most.** The first plan showed nothing for 17 seconds and a beacon after 55. On the third a mill and a beacon came after 22.
- **The longest time without anything new got worse while the land got better.** On the third land all had been seen after 220 seconds. Read it together with `around`.
- **Size and place both count.** The first land with tall beacons gave 2, the third with small ones 11. Work the size out from the far end: one height does not do for all. Worked out for another game: over its hills a beam of 30 m shows 4.4 degrees
  from one place and 1 from the next, and 3 degrees there need 48 m.
- **"It must be seen from there" begins with the line of sight.** One lamp could not be seen from 300 m because the land was in the way. Brighter would have changed nothing. A halo above the roof did.
- **Let imitated players choose by sight,** and not by your way: `sizeFrom(height, x, height(x, z) + 3, z, place)` is the size before them. These looked every 2 s and took one unvisited thing in the picture by chance, the larger the likelier (200 pixels at most). They dropped it after 20 s out of sight, and looked round after 8 s of nothing.
- Not tried: strangers. Next step: `trial.mjs` in `playreel:playtest`, with "Where would you go, and why?".

On the mountain lake of `landscape.md`, at 34 m/s, the list held the hut and 14 peaks above 420 m. Six came into view within 2 seconds, then nothing new in 38. The pictures show other summits all the way: the list was too short.

## Far from zero

The card counts places in 32 bits. The Godot manual advises 2 to 4 km from zero at most through the eyes of the player, 4 to 8 km for a game seen from behind. In three 0.187.0 a wall of small boxes 3 m from the eye changed this share of its pixels when it stood far away, with WebGPU and WebGL 2 alike:

| | 1 km | 8 km | 100 km |
|---|---|---|---|
| Meshes, each with its own position | 0.06 % | 0.32 % | 5.4 % |
| World places inside a geometry or in `InstancedMesh` | 0.02 % | 0.6 % | 6 to 7 % |
| The first, with `renderer.highPrecision = true` | 0 | 0 | 0 |
| The second, with it | as before | as before | as before |
| Instances counted from the middle of their piece, with it | 0 | 0 | 0 |

- So build the land in pieces: vertices and instances count from the middle of the piece, `mesh.position` holds the rest, and set `highPrecision`. The rules count in 64 bits and stay as they are.
- Where a shader needs the place in the world, the error stays. Then move the zero: take the same offset from the camera and every piece. Neither this nor shadows so far out were tried.

## Near and far

Far hills that flicker through each other come from `near`, not from `far`. With 24 bits and WebGPU two walls needed this gap, or the back one showed through. They stood 0.5 radians aslant, which is mostly harder than facing the camera:

| `near` | at 500 m | at 1 km | at 3 km |
|---|---|---|---|
| 0.1 | 1 m | 2 m | 10 to 20 m |
| 0.5 | 0.1 m | 0.5 m | 5 m |
| 1 | 0.05 m | 0.2 m | 1 m |

- `far` at 6,000 or 60,000 m made little difference. Set `near` as far out as the camera allows: 0.5 behind a figure. Hands need their own camera.
- `reversedDepthBuffer: true` needed 0.01 m at most. But with the cinematic `look.ts` the sky then covered the land, so look at the whole picture. `logarithmicDepthBuffer: true` gave the same 0.01 m, not tried in a game.
