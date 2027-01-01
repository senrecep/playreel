# From what looks fake to its cause

Read this when nothing is broken and the picture still looks like a computer made it. For a black, empty or wrong picture read `symptoms.md`.

## The pictures every place needs

Write these as named scenes (`scenario`) before you build the place, and take all of them after every change:

| Picture | What only this one shows |
|---|---|
| Sunny side | Burnt-out surfaces |
| Shaded side | Black holes, light from nowhere |
| Near, 3 to 4 m | Texture size, edges, the line where things touch the ground |
| Far, where the player first sees it | Outline, haze, patterns that end or repeat |
| Against the sun | Glare, outline of the hero, glowing dust |
| The narrowest place | A camera in the wall, a hero who fills the picture, a way that cannot be read |
| The most crowded moment | Hero, danger and text lost under effects, numbers and bodies |
| Clear sky and storm | Short cuts that are no longer true. "Out there is always sun" held until a hall was dug there: in a storm it looked right, at noon the cloth in it shone white |

What no scene shows, nobody checks.

**The small grey picture.** Hero, goal and danger must stand out without colour and detail. Show only this one to somebody fresh: "Where is the player? What is dangerous?" Dark scenes fail on purpose.

```
ffmpeg -i shot.png -vf "scale=160:-1,gblur=1,format=gray,scale=960:-1:flags=neighbor" small.png
```

Colours of surfaces made in code stay between about 50 and 240 of 255, or no light looks right on them. Metal and lamps are exempt.

## Numbers first

`scripts/compare.mjs` measures every picture. For a daylight scene, one desert game took these limits from about 20 photographs:

| Number | Limit | Its grey version | After the work on light |
|---|---|---|---|
| `whitePercent`, pixels brighter than 0.9 | 5 | 18.7 | 1.7 |
| `darkest`, brightness that 1 percent of the pixels stay below | 0.12 with the sun ahead, 0.2 with the sun behind | 0.11 | 0.04 |
| `greenSkyPercent`, green as the highest channel in the upper fifth | 0.5 | 15.8 | 0 |

**Is there a hole, does the outside show?** Do not search pictures for it, count. Paint the outside green and all else black, look from each room in six directions, and count the green points. Run with WebGL, not with
`WebGPURenderer`: a closed room gave 0, a gap of 20 cm under its ceiling 1,736 of 393,216. Take several places in each room, and 1024 for thin slits. **Hide a sky that is a mesh first,** a dome or a box: it is
painted black too and closes every hole. Count once in the open: 0 there means that something still hides the outside.

```ts
function holes(from: THREE.Vector3): number {
  const seen = new THREE.WebGLCubeRenderTarget(256), eye = new THREE.CubeCamera(0.05, 500, seen), side = new Uint8Array(256 * 256 * 4), sky = scene.background;
  scene.background = new THREE.Color(0, 1, 0);
  // Not scene.overrideMaterial: it has one side for all, and walls that are drawn from inside or from both sides would count as open.
  const black = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((s) => new THREE.MeshBasicMaterial({ color: 0, fog: false, side: s })), none = new THREE.MeshBasicMaterial({ visible: false });
  const worn: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh, dress = (was: THREE.Material) => (m.isMesh && was.visible ? black[was.side] : none); // Smoke, lines and sprites are no walls.
    if (m.material) { worn.push([m, m.material]); m.material = Array.isArray(m.material) ? m.material.map(dress) : dress(m.material); }
  });
  eye.position.copy(from);
  eye.update(renderer, scene);
  scene.background = sky;
  for (const [m, was] of worn) m.material = was;
  let green = 0;
  for (let i = 0; i < 6; i++) { renderer.readRenderTargetPixels(seen, 0, 0, 256, 256, side, i); for (let k = 1; k < side.length; k += 4) if (side[k] > 128) green++; }
  for (const thing of [seen, none, ...black]) thing.dispose();
  return green;
}
```

The last two columns of the table are the opening view at 1280x720. The limits do not fit night, fog, snow, a cartoon, or trees at the top of the picture. For another place measure
three photographs of it first. A photograph can be the first picture of `compare.mjs`.

**What does this effect buy?** Switch it off, count and look: "The rule for every technique" in `techniques.md` of `playreel:game`. First prove that the moment stands still. Take it twice: `compare.mjs one.png two.png --max-changed 0` must pass.
If it does not, look at its `largest`. Up to about 10 of 255 is noise: go on with that number as `--threshold`. Above that something still moves, so find it: a threshold as high as one moving edge hides an effect that changes the whole picture.

**Can the hero be seen?** Freeze the moment, take it, give the hero one flat colour that nothing else has, and take it again. The pixels that differ are the hero.

```ts
const flat = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false }), worn = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
hero.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { worn.set(m, m.material); m.material = flat; } });
// draw one frame and take it, then: for (const [m, was] of worn) m.material = was;
```

Hair, leaves or cloth cut out of flat cards by `alphaTest` or `alphaMap` become full rectangles this way, and the hero too large. Give such a mesh its own `MeshLambertMaterial({ color: 0, emissive: 0xff00ff, fog: false, toneMapped: false })` with the `map`, `alphaMap`, `alphaTest`, `transparent` and `side` of the old one: the holes stay, and the colours of `map` do not come through.

In Phaser it is `setTint(0xff00ff).setTintMode(Phaser.TintModes.FILL)` on the sprite.

```
node "<this skill>/scripts/seen.mjs" shots/dusk.png shots/dusk_flat.png
```

It prints his height in percent of the picture, the brightness contrast to a ring around him (1 is none) and the colour distance to that ring (0 is none). Take it for the pictures above, see the
weakest one with your own eyes, look at the flat picture too, and only then set a limit for this game with `--min-height`, `--min-ratio` or `--min-colour`: it then exits with 1. A night may be dim on purpose. Glow and film grain change pixels that are not the hero, so switch them off in both.
The flat colour itself can fool the number: at night it glowed and lit what stood beside it. A door, a goal or a danger is measured in the same way.

## From what you see to the cause

The numbers come from the plan and the code of the same game: a start for your own scene, not a law. Repair light first and
colours last, because each colour is only right in the light it was chosen in.

| You see | Cause | Fix |
|---|---|---|
| Walls glow at their foot like embers | A rim light made for one figure is in the shader of every material | Off by default. Only cloth, hair and dusty leather switch it on, and it falls off steeply: edge to the power of 7, towards the sun to the power of 4 |
| Stone is white on the sunny side | Its colour was multiplied to make the shaded side readable | Undo that. Lift only the indirect light on the shaded side, there 1.2 to 4 times, for example through `aoNode` |
| The sun is a white third of the sky | Haze and glow add up | Limit the brightness before the glow, mix it in at 4 to 5 percent, make the disc small |
| Lit ground looks dull | A fault in the shadow map let only half of the sun through | Test the light with known values, see `photoreal.md` in `playreel:game`. Lit sand was about 7 times as bright as shaded sand in linear light |
| Things stand on the sand, not in it | Flat ground meets a clean edge | Sink them. Pile sand up to about 40 percent of the visible height on the lee side, and scour it a little on the windy side. Dust and small stones along the first 0.3 to 1 m. Feet go 4 to 5 cm deep |
| Stones hang in the air, cables end in nothing | The build script never tested what holds what | `inspect_glb.py` in `playreel:assets` names parts that touch nothing |
| Nobody can tell how large the ruin is | Nothing on it has the size of a person | A door of 2.1 m, a ladder or a rail every 20 m |
| Ripples stop at a distance, and the ground behind is smooth | One wave size, faded out at 34 m | Three sizes that take over from each other: 0.1 m waves up to 70 to 130 m, 4 times as long from 9 to 420 m, 16 times as long from 90 to 1100 m |
| Carving looks like corduroy or a wooden board | Lines at even distances | One large motif, a few small ones, and lines that start, fork and end. Look at it from the distance of play |
| Masonry looks printed | Every block has the same size and place | Courses of 1.8 to 2.4 m, blocks 2.5 to 5 m long, each moved by 1 to 4 cm, brightness 12 percent up or down |
| A dark bird or animal is a black hole in the sky | Nothing but the sun lights it, and the sun is behind it | A little light of the sky in its material, for it alone |
| Smears run the wrong way | The vertical motion is upside down in the blur | Check blur with a camera that only looks up |
| Dust looks like flames | It was coloured in an older, darker light, in round clouds in front of a dark dune | Light it with the same sun as the ground, never brighter than sunny sand. Stretch it along the wind, opacity at most 0.45 |
| Footprints are neon rings | A low sun hits the steep rim head-on | Flatten the slope for the light only: `slope / (1 + 2.4 * length(slope))`. Break the rim with noise, never a closed ring |

Found a new one? Write what you saw, the cause and the number that fixed it into `NOTES.md` of the project.
