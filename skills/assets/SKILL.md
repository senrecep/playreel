---
name: assets
description: Find on the internet, make, check and credit assets for a game or video, such as people, dwarfs, animals and robots with animations, weapons, 3D models, textures, sprites, fonts, icons, sound effects, music and voice. Use for "I need a human character", "find a rigged animal", "make a 3D model", "model this from a picture", "low-poly prop", "add sound" or "where do I get free assets".
---

# Assets

Search before you model. A ready-made person with a skeleton and clips is better than one you build from nothing.

```
node "<this skill>/scripts/find.mjs" packs dwarf
node "<this skill>/scripts/find.mjs" list kaykit-adventurers-rigged "*.glb"
```

`packs` searches a catalog of checked packs without a connection. `references/sources.md` holds the whole method: how to search further, show the plan,
download after a yes, and what to do when nothing fits.

Take the first source that is good enough:

1. A CC0 pack from the catalog or from `references/sources.md`. For a photo-like game also a scan: `find.mjs sketchfab petra --sheet shots/petra.jpg`.
2. Code: SVG, canvas, or a Blender script.
3. A CC-BY item, with credit.
4. A generator, local or paid. Read `references/generate.md`.

Use one pack or one style for the whole project. Mixed sources look wrong even when each piece is good.

## Record it when you get it

```
node "<this skill>/scripts/ledger.mjs" add src/art/tree.glb --licence CC0-1.0 --author Kenney --source https://kenney.nl/assets/nature-kit
node "<this skill>/scripts/ledger.mjs" add src/art/crate.glb --licence own
node "<this skill>/scripts/ledger.mjs" check --commercial
node "<this skill>/scripts/ledger.mjs" credits -o CREDITS.md
```

Run it in the project folder. It keeps `assets.ledger.json`. `check` fails for an asset without an entry, an entry without a file, and a
non-commercial licence in a commercial project. It lists what a person must decide. For generated files use `--licence ai:<tool>` and the
address of the tool's terms as the source.

## People, dwarfs, animals and other living things

Read `references/characters.md`. `scripts/character.py` joins a body, clothes, hair and clips from different files into one GLB, changes the
proportions (`--shape dwarf`, `--shape giant` or your own), and renders a sheet to look at:

```
blender -b --factory-startup --python-exit-code 1 -P "<this skill>/scripts/character.py" -- --body body.glb --clips clips.glb -o hero.glb --sheet shots/hero.png
```

Open the sheet and look at hands, feet, eyes and the seams of the clothes before the model goes into the game.

## A 3D prop from Blender

Copy `scripts/make_prop.py` and `scripts/bake.py` into the project, change `build()`, then run the lines below. Keep the script, not only the GLB:
a later change is one number there, and a [survey of 2026](https://mit-cdfg.github.io/Survey-AI-for-3D-modeling-Robotics/) gives the same advice.

```
blender -b --factory-startup --python-exit-code 1 -P make_prop.py -- crate.glb
blender -b --factory-startup --python-exit-code 1 -P "<this skill>/scripts/inspect_glb.py" -- crate.glb shots/crate --max-tris 2000
node "<this skill>/../playtest/scripts/sheet.mjs" shots -o shots/crate-sheet.png --match crate_ --count 5 --cols 5
```

Open the sheet. `inspect_glb.py` loads the exported file into an empty scene, so you see what the game will get. Read its `GLB` line for
triangles, size in metres and warnings.

- To copy a picture, add `--ref front=front.png side=side.png`. It measures the outline and names the heights that differ. See `references/blender.md`.
- `--bake 512` keeps grain and rust in the file, and `inspect_glb.py --size 768` gives a closer look.
- `scripts/shrink_glb.py -- scan.glb rock.glb 1024 --tris 12000 --height 3.5 --far 1500 --change 60` turns a scan into a light model with a second
  level for the distance. Without `--tris` it only makes the pictures smaller.
- `scripts/collide.py -- rock.glb rock.collide.json` writes the shapes that stop the player and names solid places that would let him through.
- `scripts/one_sheet.py`, beside `bake.py`, bakes several small models that stand together onto one sheet, so that they share one material. Take things of like size and read `sheet_used` in the line it prints. Skeletons, glass and lamps are refused.
- `scripts/shot.py` renders a turn of the object for a video. `scripts/fall.py` lets things fall and saves it as a clip.
- Without `--python-exit-code 1` Blender exits 0 after a Python error.
- Give the script flags after `--`. Read `references/blender.md` before you model anything more complex than boxes.
- Budgets: small prop 500 to 2,000 triangles, main prop 5,000, character 5,000 to 15,000, textures 1024 pixels.

## Sound

List the events of the game first. Then make three to five versions of each, so that repetition does not tire:

```
npm install -D -E jsfxr@1.4.1
node "<this skill>/scripts/sfx.mjs" pickupCoin src/audio/coin --count 4
```

Presets: `pickupCoin`, `laserShoot`, `explosion`, `powerUp`, `hitHurt`, `jump`, `blipSelect`, `synth`, `tone`, `click`. These sound retro.
For wood, steps, doors and guns take recorded packs: `find.mjs packs sound`. Read `references/audio.md` for engines and wind that follow the speed, music,
loops and voice. In a Godot project run `godot-check.mjs` once after `npm install`, so that Godot skips `node_modules/`.

You cannot hear the result. Check length and level with `ffprobe` and `volumedetect`, then ask the person to listen.

## When nothing fits

Make it from code, or generate it as in `references/generate.md`. For another tool, such as an automatic skeleton or a CAD program, follow
`more-tools.md` in `playreel:playreel`.

## Finished means

- `ledger.mjs check` passes.
- `inspect_glb.py` gives no warning that you cannot explain, and `collide.py` ends with 0 for everything solid that a player can reach.
- You looked at each model and picture alone, and then inside the game or video.
- The person has listened to the sounds.
