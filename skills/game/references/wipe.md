# A surface that is wiped

Read this for cleaning, scraping, painting, shovelling snow: the player goes over a surface until it is done.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/wipe.ts src/ && cp "$R"/tests/wipe.ts tests/ && node tests/wipe.ts
```

Rules and a test: no hand, no tool, no page to play. `makeSurface(width, height, counts)` makes the grid, `wipe(s, from, to, radius)` takes one stroke, `cleaned(s)` and `done(s)` say how far it is. All lengths are in cells.

- **Coarse grid:** a cell of a few centimetres is enough, and a grid of 64x64 goes into a save as it is. Check it with `isSurface` when you read it.
- **Cells that do not count:** windows, screws, the frame. Leave them out in `counts`, or 100 percent can never be reached.
- **In `sim.ts`:** keep the last point in the state, call `wipe` once in each step while the button is down, and drop the point when it is let go. Else a new touch draws a line from the old one.
- **Not by the call:** a cell loses by the length of the way over it. A tool that takes a little in each call gave another result on each screen.
- **Held still** it takes nothing. A spray that works without moving needs a rule of its own, by time.
- **Done** is at 0.98 (`WIPE.goal`). Then finish the rest in the view, so that no speck stays.

## In the picture

One texel for each cell, smoothed by the card. Not tried on screen. three.js, to use as the `alphaMap` of a transparent layer of dirt:

```ts
const data = new Uint8Array(s.width * s.height * 4);
const dirt = new THREE.DataTexture(data, s.width, s.height);
dirt.magFilter = THREE.LinearFilter;
// after a stroke: alphaMap reads green. Row 0 of the data is at v = 0, the bottom of a plane.
s.dirt.forEach((d, i) => (data[i * 4 + 1] = Math.max(0, d) * 255));
dirt.needsUpdate = true;
```
