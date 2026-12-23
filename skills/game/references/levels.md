# Levels that can be finished

Read this for platforms, rooms with keys, and maps made of tiles. A level is data, and a script proves that it has a way to the exit.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,levels,maps}.ts src/ && cp "$R"/tests/levels.ts tests/ && node tests/levels.ts
```

## Jumps

- Measure the jump, do not calculate it. Run 240, jump 420, gravity 980 gives 90 px high and 206 px far on paper. In steps of 1/60 s it is
  86.5 and 204 when speed changes first, and 93.5 and 212 when position does. The order of two lines moves the edge by 8 px.
- Move the player with `move()` from `levels.ts`, or put your own movement into it. Otherwise the test proves another game.
- The reach depends on the height of the landing. Measured in tiles of 48 px: 5.1 two tiles lower, 4.2 level, 3.5 one tile higher.
- Starting values: 70 percent of the reach on the way that everybody must take, up to 95 percent for extras. `finish(rows, 0.7)` checks it.
- To choose a jump of height h that takes t seconds to the top: gravity = 2h / t², start speed = 2h / t.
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
about a way through, so always run `longestWay()` and drop what fails. Measured with the example of rooms and corridors: 100 of 100 maps were
made, 63 ms each, and only 21 were usable. An example of an island with a closed edge gave 0 of 100. Treat everything outside the map as wall,
because open ground can touch the edge.
