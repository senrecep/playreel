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

## A platform game to start from

`templates/platform2d/` goes over the web template: run, jump, coins, spikes, flags to come back to, a door. Body and proof share `move()` from `levels.ts`, so a jump is as long in the game as in the proof.

```bash
T="<this skill>/templates"   # in a game that began as templates/web
cp "$T"/rules/src/{search,levels}.ts "$T"/parts/glide.ts src/ && cp -R "$T"/platform2d/. .
perl -0pi -e "s/Catch the gold, dodge the rocks/Run and jump to the white door/; s/Hit!/No lives left/; s/  actions: \{/  score: (coins: number, lives: number) => \`Coins \\\$\{coins\}   Lives \\\$\{lives\}\`,\n  actions: { jump: 'Jump, longer for higher',/; s/Hold a side of the screen. A tap starts/Left thumb runs, right thumb jumps/" src/text.ts
perl -0pi -e "s/  test\('a second finger works.*?(?=  test\('two fingers)//s" tests/shell.spec.ts   # it steers the old game; "two thumbs" in play.spec.ts stands in for it
npx tsc --noEmit && node tests/bot.ts
```

Change the letters in `src/level.ts` and run the bot: it checks the way to the door at 70 percent of the reach, each coin at 95, and plays 300 rounds.

- **Forgiving hands** are `late`, `early` and `cut` in `tuning.ts`: a jump just after the edge, a press just before landing, a short press for a low jump.
- **A player can land where the search never looks.** The bot jumped off an upper platform straight into a hole that nobody could see from there. Look at what lies below each high place.
- **Spikes are a hole for the search**, so a level that needs a jump onto a safe spot between them still has to be found.
- Jump and flag are silent: add their tones to `sound.ts`. No enemies, no slopes, no platforms that move. Not tried on a real phone.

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
because open ground can touch the edge. The same under the ground in 3D: "no room here" does not say "rock here". In one game a hopping walker went through a wall and came out on top of the land. Random keys found it in the 13th run.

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
- **Count the map before you set a limit.** Which ways does each degree of slope close? In one game a limit one degree higher changed nothing, and one degree lower closed a way. No taste finds that.
- **Before you forbid, measure the way out.** In one game crawling was "the way out" of steep faces that nobody could walk up any more, and the longest took 11 minutes. Then write one rule against all tricks, such as "no speed is won there", and not one for each key.
- **The test ends behind the edge, not before it.** What you open reaches as far as the ground that is drawn. A last point short of it does not see the new invisible wall. Ask the same of each name of a place: what is half a metre outside its door?
- **Turned walls narrow a passage** when they are cut into upright cells. Two rows 1.12 m apart were shut for a walker, at 1.40 m open. Leave that room from the start.
- **The reviewer writes a random test of his own.** Running the builder's test again repeats its blind spot.
- **Is there a hole in the wall?** Count it, do not look for it: "Numbers first" in `look.md` of `playreel:playtest`.

## When somebody is stuck

Sand that sinks, a door that shuts, a wall that came with an update: sooner or later somebody stands inside something. Four rules, each for what the one before misses:

1. **What he is already inside does not stop him.** Ask for the walls that he would *enter* with this step. That opened four traps of one game at once, and closing narrow places by hand had not. `walk.ts` has it: with his middle in a box he walks out.
   Where you add it to collisions of your own, let it begin after a second of trying, or it spoils every ordinary bump.
2. **Notice it by what he does, not by looking round him.** He pushes and does not get 10 cm away, and to slide along a wall by nothing is no way either. For a car: some seconds of gas ahead *and* back without getting 3 m on. A test that looked 0.7 m ahead and back missed a car that could roll 0.9 m.
3. **Take him to the nearest free place, and ask its height.** Without that the nearest place beside a cliff is its foot. Ask also if he can stand there and walk away, or he lands in the next pocket of the same wreck.
4. **One way out always works,** whatever the rules think: a line in the menu, or a key in a car, "Wake up at the camp". He keeps what he found. It also works underground and in the air.

If the game says "you are stuck", a test must show that it stays silent for somebody who drives to and fro on open ground. The first one did not. A pit that nobody may fall into needs no rescue: make its hole solid for walkers, and no hop, roll or loaded round ends in it.

Rule 3 is `templates/parts/free.ts`, for the figure of `third-person.md` and its `follow.ts` and `walk.ts`. The rules call it once, when rule 2 says so:

```ts
state.player = nearestFree(PLACE, state.player, T) ?? createBody(camp.x, camp.z, 0, PLACE);   // T: your numbers, as walk() gets them
```

- **The trap: it does not know which side he came from.** From the middle of a wall both sides are equally near, so beside a door that is still locked take him to the last place where he stood free.
- It was quick where a place is near: 43 ms at most out of 300 random heaps of 40 boxes. In a field of closed pockets, where there is none, it took 1.2 s. So never call it in every step.
- A closed yard longer than 2 m counts as free. Tried in Node only, not in a page.
