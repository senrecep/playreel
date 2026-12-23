# Blender without its window

Run on 5.3.1, macOS, no graphics card used. The scripts avoid what is new in 5.x, but nobody ran them on 4.5 LTS. Start each one with
`blender -b --factory-startup --python-exit-code 1 -P "<this skill>/scripts/NAME.py" --`, followed by its arguments.

| Script | Arguments | Result |
|---|---|---|
| `make_prop.py` | `crate.glb --bake 512` | Template for a prop. Copy it together with `bake.py` and change `build()` |
| `inspect_glb.py` | `crate.glb shots/crate --size 768` | Numbers, warnings and five pictures of the exported file |
| `shot.py` | `crate.glb frames/crate_ --size 1080x1920 --seconds 6` | One clean turn as transparent PNG frames |
| `fall.py` | `fall.glb` | Template for things that fall, as a GLB with the clip `Fall` |

## Scripts that keep working

- Begin with `bpy.ops.wm.read_factory_settings(use_empty=True)`. The default cube, camera and light are gone then.
- Work in metres. Z is up in Blender, and the exporter turns that into Y-up. The front looks along -Y, which becomes +Z in the GLB.
- Put the origin at the middle of the base. Apply the scale: `bpy.ops.object.transform_apply(scale=True)`.
- Bevel edges by 1 to 3 percent of the size. Sharp edges catch no light and look unfinished.
- Operators that need a window fail in the background. Prefer `bpy.data` and `bmesh`.

## Materials

Noise, wood grain and rust made from nodes do not survive the export. `--bake 512` turns them into one material with three images: base
colour, normal, and ORM (occlusion, roughness, metallic). The crate took 6 seconds and grew from 0.1 to 0.8 MB. Use 1024 for the main prop.
In your own script: `from bake import bake`, apply the modifiers, then `bake(obj, size=1024)`. Give each grain direction its own material,
because the bake merges them anyway. Round shapes get visible seams.

Python takes linear colours, not sRGB. Starting values, already linear, from a published list and not measured:

| Material | Colour | Roughness | | Metal, `metallic` 1 | Colour | Roughness |
|---|---|---|---|---|---|---|
| Oak | 0.35, 0.19, 0.08 | 0.6 to 0.8 | | Steel | 0.56, 0.57, 0.58 | 0.3 to 0.6 |
| Brick | 0.30, 0.08, 0.05 | 0.8 to 0.9 | | Gold | 1.0, 0.77, 0.34 | 0.1 to 0.35 |
| Concrete | 0.26, 0.26, 0.26 | 0.8 to 0.95 | | Copper | 0.96, 0.64, 0.54 | 0.2 to 0.45 |

Glass: `material("Glass", (0.5, 0.8, 0.9), 0.05, alpha=0.3)` exports as `BLEND`. Glass and lamps must stay objects of their own, and
`make_prop.py` keeps them apart. `bake()` makes one solid material, so it refuses them with a message.

## Judge the shape

Change one thing, run the inspection, open the sheet. Front, side and back show proportions and forgotten faces, top shows symmetry, and the
corner view shows whether it reads as the thing it should be. If the outline alone is not recognisable at 100 pixels, fix the shape before
the material. Use `--size 768` for a door on a house or a similar small detail. Warnings give Blender positions, at most five of each kind:

- **Will flicker:** two faces share one plane. Move one by 1 mm or delete it. Shields or books that share one hand also cause this.
- **Inside out:** the faces of a closed part look inwards. Run `bmesh.ops.recalc_face_normals`. Open shapes are not checked.
- **Touch nothing:** a part hangs in the air. Fine for a halo, a robot with loose hands, or a set of separate things.
- **Follow no bone:** these points stay behind when the character moves.
- Above 300,000 triangles these checks are skipped, and the warning says so.

## A turn for a video

Run `shot.py` with `--still 30` first. It writes one picture, turned by 30 degrees, and prints the minutes for the full turn. A 1080p frame
took about 20 seconds on a busy 12-core laptop, so 6 seconds of video would take about an hour. Draft with `--size 480x270 --samples 16`.
`--safe LEFT BOTTOM RIGHT TOP` keeps room for text: `0.06 0.08 0.64 0.92` leaves the right third free, and `0.11 0.35 0.82 0.85` suits a
phone video. Clips in the GLB stand still. The frames are transparent and carry a soft shadow, so put a colour behind them:

`ffmpeg -f lavfi -i color=0x20242a:s=1080x1920:r=30 -framerate 30 -i crate_%04d.png -filter_complex "[0][1]overlay=shortest=1,format=yuv420p" -c:v libx264 -crf 18 -movflags +faststart turn.mp4`

The colour view is `Khronos PBR Neutral`. Change it to `Standard` when flat colours must match a brand. EEVEE fails on most servers.

## Things that fall

Copy `fall.py` for a collapse that must look the same each time. When the player can push things, use live physics in the game instead. Leave
gaps at the start, or the things fly apart. The `FALL` line must say `"warnings": []`: all at rest, nothing inside anything else. Stay under
about 30 things, because each one is a draw call. The floor is not in the GLB.

## Other ways

`mcp-for-blender` controls an open Blender and runs any Python it is sent. Use it when the person wants to watch and work along, on a saved copy
of the file. `sculta` (npm `sculta-3d`) describes hard parts, prints and simple shapes in code. Both were read about, not run.
`blender-skills` by EL4CTEO (MIT, Blender 5.2 or newer) covers hair, clothes, terrain, modular kits and weather.
Ask the person first. Read by us, not run:
`npx @el4cteo/blender-skills@2.1.2 --project . --agent claude --skills blender-core,blender-environment-kits`
Without these options it copies all 28 skills into the home folder and replaces skills that have the same name.

For people, animals and creatures read `characters.md`. Automatic skeletons, control rigs, motion capture and exact CAD parts are in `tool-list.md` in
`playreel:playreel`.
