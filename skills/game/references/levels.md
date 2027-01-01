# Levels that can be finished

Read this for platforms, rooms with keys, and maps made of tiles. A level is data, and a script proves that it has a way to the exit.
**For a place in 3D, a climb or open ground** go to "Can it be found" and "Tests of the ground" below, before you build the way. Where things go in a wide world: `open-world.md`.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,levels,maps}.ts src/ && cp "$R"/tests/levels.ts tests/ && node tests/levels.ts
```

## First minutes

One new thing at a time: tried where nothing can go wrong, then needed, then turned round, then mixed with an older one. Fill this in before you build, one line for each action in the menu:

| Action | Safe to try | Needed | Turned | First used by strangers, s |
|---|---|---|---|---|
| Hop | A low step in the open | The gap before the first lamp | A gap with a ceiling | 14, 9, never |

The last column comes from `first` in the last line of `trial.mjs` (`playreel:playtest`). An action that most never use is not found: change its place, not the text. There is no limit in seconds. An AI
reads the list of keys better than people do, so this shows what nobody discovers, not what is hard to grasp.

## Jumps

- Measure the jump, do not calculate it. Run 240, jump 420, gravity 980 gives 90 px high and 206 px far on paper. In steps of 1/60 s it is
  86.5 and 204 when speed changes first, and 93.5 and 212 when position does. The order of two lines moves the edge by 8 px.
- Move the player with `move()` from `levels.ts`, or put your own movement into it. Otherwise the test proves another game.
- The reach depends on the height of the landing. Measured in tiles of 48 px: 5.1 two tiles lower, 4.2 level, 3.5 one tile higher.
- Starting values: 70 percent of the reach on the way that everybody must take, up to 95 percent for extras. `finish(rows, 0.7)` checks it.
- Where the hero catches ledges, a hole that he should drop into is wider than his reach. In a narrow one he climbed out on the far side.
- `finish()` does not see walls and ceilings in the way of a jump. Let the bot play each level as well.

## Keys, doors and pace

- `rooms()` searches over room, keys and opened doors together. A search over rooms alone accepts a key behind its own door.
- It also lists `traps`: a drop with no way back, or a key spent on the wrong door. Each new key doubles the states, which is fine up to about 15.
- `pace()` wants a room that teaches first, no three hard rooms in a row, and a rest before the climax. These are starting values.

## Tile maps

Write the map as rows of letters and let `toTiled()` make the file. The format is that of Tiled, a free editor, but no
file was opened there yet. Keep it below `src/`:

```ts
const map = generate(EXAMPLE, 24, 14, makeRng(10))!, trip = longestWay(map, '.');
const at = (i: number) => ({ x: i % 24, y: Math.floor(i / 24) });
const level = toTiled(map, '.#', 32, 'tiles.png', [{ name: 'start', ...at(trip.from) }, { name: 'exit', ...at(trip.to) }]);
writeFileSync('src/level.json', JSON.stringify(level));
```

Phaser 4.3.0 takes the imported object in place of an address, so the one-file build keeps working. `tiles` is a texture with the tiles in a row:

```ts
preload(): void { this.load.tilemapTiledJSON('level', level); }   // import level from './level.json'
create(): void {
  const map = this.make.tilemap({ key: 'level' });
  const ground = map.createLayer('ground', map.addTilesetImage('tiles', 'tiles')!)!;
  ground.setCollision([2]);   // place in the letters + 1, so '#' in '.#' is 2
  const start = map.findObject('things', (o) => o.name === 'start')!;
  this.add.circle(start.x!, start.y!, 12, 0x4cc9f0);
}
```

- In Tiled, embed the tileset and save as JSON without compression. Phaser does not read external tilesets and skips compressed layers.
- For three.js and Godot use the same rows of letters and place a box or a tile for each. In three.js that ran with 15x13 letters, drawn as one
  `InstancedMesh`. Godot was not tried. Let a test check that the outer wall has no hole.

`generate()` learns from a small example which 3x3 pieces fit together. The idea is from WaveFunctionCollapse by mxgmn (MIT). It knows nothing
about a way through, so always run `longestWay()` and drop what fails: of 100 maps with rooms and corridors 21 were usable, of an island with a closed edge none. Treat everything outside the map as wall,
because open ground can touch the edge. The same under the ground in 3D: "no room here" does not say "rock here". A hopping walker went through a wall and rose to the sand, and random keys found it in the 13th run.

A place that is laid out anew from a seed changes only while the player is outside. Its first room is the same each time, because he stands in it or looks into it.

## Can it be found, not only reached

A script that arrives proves that a way exists. It does not prove that anybody finds it. The numbers come from one climb in one game, where the first plan had a way that a search had found:
it went through a spot of 40 by 20 cm, and of 150 imitated players 1 got up.

| Step, cheapest first | What it told there |
|---|---|
| **Write down for each part:** where one enters, what the goal is and how it is seen from there, what tells the player that he is wrong | Hundreds of tests passed, and the first real player did not find the entrance |
| **Imitated players,** some hundreds, no browser. Each walks roughly towards what he wants, drifts to the side, jumps now and then and knows no route. Below 90 percent the way counts as closed (starting value) | 1 of 150, after the new plan 195 of 200 |
| **Pictures only.** Show a few views of the draft in the real light to somebody who knows nothing of the game: "Where would you walk?" Put the old version among them, so you see the scale | Old version: nobody saw the way. Draft: 3 of 3 |
| **Strangers who play,** before the models are finished: `trial.mjs` in `playreel:playtest` | None of the first four finished the way that 195 of 200 imitated players had climbed. After the draft above 4 of 4 did, at the first start |

- **Put the way where people look first.** Plot the first ten seconds of all strangers on one map. Four rounds of light, closed side ways and removed plates did not pull them away from one large bright
  plate, and it was no way. Making that plate the ramp worked at once. What is no way must not look like one. The same with a thing: the first player took a ring of stones for a well, so it became one.
- **Aim the imitated players at the thing that draws the eye,** not at the first metre of your way. Aimed at the ramp they said 100 percent, while people walked to the plate beside it.

## Tests of the ground

- **A search for a limit goes in steps no larger than the smallest difference a player can make.** A grid of 25 cm said that no such place was left. One of 2 cm found 44.
- **A rule changed for one place is changed everywhere.** Send the same thousands of random walks over the whole map with the old rule and the new one, and compare falls, stops and places nobody leaves. A repair of
  invisible stops at one edge raised the deep falls elsewhere from 271 to 619 in 31,328 walks. Before you change a rule, move it out unchanged and run old and new side by side on random input
  until nothing differs. Afterwards every difference is one you wanted. Then take its parts out one by one: a part that changes no number goes.
- **Count the map before you set a limit.** Which ways does each degree of slope close? One degree above the limit closed nothing there, one below closed a way. No taste finds that.
- **Before you forbid, measure the way out.** Crawling up was "the way out" of the steep faces, and the longest took 11 minutes. Then write one rule against all tricks, such as "no speed is won there", and not one for each key.
- **The test ends behind the edge, not before it.** What you open reaches as far as the ground that is drawn. A last point short of it does not see the new invisible wall. Ask the same of each name of a place: what is half a metre outside its door?
- **Turned walls narrow a passage** when they are cut into upright cells. Two rows 1.12 m apart were shut for a walker, at 1.40 m open. Leave that room from the start.
- **The reviewer writes a random test of his own.** Running the builder's test again repeats its blind spot.
- **Is there a hole in the wall?** Count it, do not look for it: "Numbers first" in `look.md` of `playreel:playtest`.

## When somebody is stuck

Sand that sinks, a door that shuts, a wall that came with an update: sooner or later somebody stands inside something. Four rules, each for what the one before misses:

1. **What he is already inside does not stop him.** Ask for the walls that he would *enter* with this step. That opened four traps of one game at once, and closing narrow places by hand had not. `walk.ts` has it: with his middle in a box he walks out.
   Let it begin after a second of trying, or it spoils every ordinary bump: at first it broke three other tests.
2. **Notice it by what he does, not by looking round him.** He pushes and does not get 10 cm away. For a car: some seconds of gas ahead *and* back without getting 3 m on. A test that looked 0.7 m ahead and back missed a car that could roll 0.9 m.
   To slide along a wall by nothing counts as stuck too.
3. **Take him to the nearest free place, and ask its height.** Without that the nearest place beside a cliff is its foot. Ask also if he can walk away from it, or he lands in the next pocket of the same wreck.
4. **One way out always works,** whatever the rules think: a line in the menu, or a key in a car, "Wake up at the camp". He keeps what he found. It also works underground and in the air.

If the game says "you are stuck", a test must show that it stays silent for somebody who drives to and fro on open ground. The first one did not. A pit that nobody may fall into needs none of this: make its hole solid for walkers, and hop, roll, old round and dropped tent are all settled.

Rule 3 for the figure of `third-person.md`, as `src/free.ts`:

```ts
import { floorAt, type Place } from './follow.ts';
import { createBody, walk, WALK as W, type Body } from './walk.ts';

const held = { jump: false, held: false }, to = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const room = ({ boxes }: Place, x: number, y: number, z: number) => !boxes.some(({ a, b }) => b[1] > y + W.step && a[1] < y + W.tall && Math.hypot(x - to(x, a[0], b[0]), z - to(z, a[2], b[2])) < W.round);
/** Does he get 2 m away from there in one second, by the rules of the game? The nearest gap is often the next pocket of the same wreck. */
const leaves = (place: Place, x: number, y: number, z: number) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => {
  const b = { ...createBody(x, z, 0, place), y };
  for (let k = 0; k < 60; k++) walk(b, { move: [0, 1], ...held }, (i * Math.PI) / 4, place, 1 / 60);
  return Math.hypot(b.x - x, b.z - z) > 2;
});
/** The nearest place at his height that he can walk away from, in rings of 25 cm. Nothing: take him to the last camp. */
export function nearestFree(place: Place, { x, y, z }: Body, reach = 12): Body | undefined {
  for (let r = 0; r <= reach; r += 0.25) for (let i = 0, n = Math.max(1, Math.round(r * 25)); i < n; i++) {
    const u = x + r * Math.sin((i / n) * 2 * Math.PI), v = z + r * Math.cos((i / n) * 2 * Math.PI), floor = floorAt(place, u, v, y + W.step);
    if (Math.abs(floor - y) <= W.step && room(place, u, floor, v) && leaves(place, u, floor, v)) return { ...createBody(u, v, 0, place), y: floor };
  }
}
```

Tried in Node with the `walk.ts` of this plugin: from inside a rock at the edge of a drop of 20 m he stayed up, a closed pocket of 1 by 1.5 m was passed over, and from the middle of 300 random heaps of 40 boxes he always came out, in 33 ms at most. That is two pictures,
so call it once and not in every step. A closed yard longer than 2 m still counts as free. Not tried in a page.
