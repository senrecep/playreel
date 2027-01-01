# Blender without its window

Run on 5.3.1, on macOS and Linux. The scripts avoid what is new in 5.x, but nobody ran them on 4.5 LTS. Only `shot.py` uses the graphics card. The others need
seconds, and the first start on a card can take minutes. Start each one with
`blender -b --factory-startup --python-exit-code 1 -P "<this skill>/scripts/NAME.py" --`, followed by its arguments.

| Script | Arguments | Result |
|---|---|---|
| `make_prop.py` | `crate.glb --bake 512` | Template for a prop. Copy it together with `bake.py` and change `build()` |
| `inspect_glb.py` | `crate.glb shots/crate --size 768` | Numbers, warnings and five pictures of the exported file. `--ref` measures it against a picture |
| `shrink_glb.py` | `scan.glb rock.glb 1024 --tris 12000 --height 3.5` | A light model out of a heavy one. Without `--tris` only smaller pictures |
| `collide.py` | `rock.glb rock.collide.json` | Shapes that stop the player, and the check that they do |
| `shot.py` | `crate.glb frames/crate_ --size 1080x1920 --seconds 6` | One clean turn as transparent PNG frames |
| `fall.py` | `fall.glb` | Template for things that fall, as a GLB with the clip `Fall` |
| `card.py` | | `use_gpu()` for your own scripts that render for long. Copy it next to your script |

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
- **Touch neither the ground nor another part:** it hangs in the air. Fine for a halo or a robot with loose hands. Pictures
  hardly show it. The ground is height 0.
- **Baked black:** an open face got its light from samples that lay inside another part. Bake again with more points, or move the part.
  Colour pictures, baked occlusion and point colours are read. A material that is plainly black is not reported.
- **Follow no bone:** these points stay behind when the character moves.
- Above 300,000 triangles these checks are skipped, and the warning says so.

## Make a heavy model light

A scan or a sculpture has up to millions of triangles. This makes one light mesh, and a normal map keeps the detail:

`… shrink_glb.py" -- scan.glb src/art/rock.glb 1024 --tris 12000 --height 3.5 --far 1500 --change 60`

- `--height` is the real height in metres. The origin moves to the middle of the base. `--turn 90` turns the front.
- `--far` writes `rock_far.glb` for the camera beyond `--change` metres. In three.js: `lod.addLevel(near, 0); lod.addLevel(far, 60);`
- **Is every surface that one walks on still there in the far model?** The collision comes from the near one. Where the far one lacks a deck, a stair or a bridge, people seem to walk on air, and from afar nobody finds the way. Look at each level from both sides, its shadow too.
- Open `rock_look.png`: before, near and far, from two sides. Then `rock_change.png`: both outlines as large as they are on a 1440-line screen at
  that distance, with the difference in colour. The script warns above 1 percent. Do not choose the far level by its triangle count alone.
- `--fov` is the vertical angle of the game camera, 50 without it. `off_cm` says how far the light surface lies from the old one.
- Thin poles and wires vanish first. Give them to another file, or raise the number.
- It refuses a skeleton, glass and lamps. Leaves with a transparent picture also stop it.

On a Linux machine, on the processor, a rock scan went from 305,000 to 12,000 triangles and from 35.5 to 1.2 MB in 64 seconds, and a rocket engine
from 49,000 to 20,000 and from 13.6 to 1.2 MB in 40 seconds. Both times include a far level. Nobody tried more than 305,000 triangles.

## Shapes that stop the player

Make them from the model, not by hand, or small parts are forgotten and the player walks through them.

`… collide.py" -- src/art/rock.glb src/art/rock.collide.json`

It writes at most 24 boxes, cylinders and upright hulls, leaves gates open, and checks itself. A model of 12,000 triangles took 4 seconds.

- `--low 0.4` is the step that the player climbs, `--high 1.8` the head. What is lower than the step gets no shape. A model that is sunk into the
  ground needs both raised by that depth. A raised floor counts as solid, so export it apart.
- `--check` tests a file that exists, also one written by hand. `passes` names the solid places that no shape covers, with part and position, and
  the script ends with 1. `blocks` names open places that a shape closes. Raise `--max` when it closes a gate.
- The numbers fit three.js as they are: `mesh.position.set(...centre)`, `mesh.rotation.y = turn`. Move and scale them together with the model.
- Run it again after each change of the model. Then walk against the model in the game once, from each side.

## Build from a picture

Code is good at what can be measured: furniture, weapons, buildings, machines. For faces, animals and cloth take a pack or a generator.

1. Get one flat picture for each side: front, side, and top when it matters. A photo taken at an angle shows the idea but cannot be measured.
2. Ask for one real size, such as the height. The rest follows from the picture.
3. Write the parts down before you model: name, size and place in centimetres, how many, mirrored or not, material. Get a yes for the list.
4. Build one part at a time, the largest first, and inspect after each. A wrong size is cheap to change now.
5. Measure the exported file against the pictures. This looks for the difference that the eye forgives:

`… inspect_glb.py" -- chair.glb shots/chair --ref front=front.png side=side.png`

The `GLB` line then holds an `overlap` for each view, where 1.0 is the same outline, and the heights that differ most, in centimetres. Below 0.9
it warns. `shots/chair_ref_front.png` shows both: grey is right, red is only in the model, blue only in the picture. Open it before you
trust the number.

- The picture needs a margin around the object, and a background that is transparent or one plain colour that the object does not have. Parts
  in that colour are missed and turn red.
- In the side picture the front looks to the left. In the top picture the front is at the bottom.
- Both outlines are brought to the same height, so the total height is not compared. Check it in `size_m`.
- It sees outlines only. Compare colour and depth by eye, with the picture and the render next to each other.

Stop after three rounds and show the person where it stands. Section 4 of `playreel:playtest` says how a fresh pair of eyes helps.

## A turn for a video

Run `shot.py` with `--still 30` first. It writes one picture, turned by 30 degrees, and prints the minutes for the full turn. It uses the
graphics card if there is one, and the `SHOT` line names it. On a busy M3 Pro a 1080p frame took 11 seconds on the card and 23 on the processor, so 6 seconds
of video take about 32 or 70 minutes. The first start on a card can take minutes longer. `--cpu` helps when the card runs out of memory. A card
that gives no picture is skipped. Only Apple's Metal was tried. Draft with `--size 480x270 --samples 16`.
`--safe LEFT BOTTOM RIGHT TOP` keeps room for text: `0.06 0.08 0.64 0.92` leaves the right third free, and `0.11 0.35 0.82 0.85` suits a
phone video. Clips in the GLB stand still. The frames are transparent and carry a soft shadow, so put a colour behind them:

`ffmpeg -f lavfi -i color=0x20242a:s=1080x1920:r=30,format=gbrp -framerate 30 -i crate_%04d.png -filter_complex "[0][1]overlay=shortest=1:format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" -c:v libx264 -crf 18 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart turn.mp4`

The colour view is `Khronos PBR Neutral`. Change it to `Standard` when flat colours must match a brand. EEVEE fails on most servers.

## Things that fall

Copy `fall.py` for a collapse that must look the same each time. When the player can push things, use live physics in the game instead. Leave
gaps at the start, or the things fly apart. The `FALL` line must say `"warnings": []`: all at rest, nothing inside anything else. Stay under
about 30 things, because each one is a draw call. The floor is not in the GLB.

## Look without the card

When the graphics card is busy or absent, Blender on the processor still shows shapes: `shot.py --cpu --still 30` for one model. For a place put its GLB files and the ground of the game into one scene of your own, with Cycles, `scene.cycles.device = 'CPU'`, a small picture and few samples: in one game that took half a minute. That is enough for shape, place and what stands in front of what. Light and materials differ from the game, so judge those there.

## Other ways

Two MCP servers control an open Blender, for a person who wants to watch and work along: the official one from Blender Lab and `mcp-for-blender`. Both
run any Python they are sent, without protection for the files on the machine, so work on a saved copy. Both use port 9876, so run only one.
`tool-list.md` in `playreel:playreel` has the addresses. `sculta` (npm `sculta-3d`) describes hard parts, prints and simple shapes in code. All three
were read about, not run.
`blender-skills` by EL4CTEO (MIT, Blender 5.2 or newer) covers hair, clothes, terrain, modular kits and weather.
Ask the person first. Read by us, not run:
`npx @el4cteo/blender-skills@2.1.2 --project . --agent claude --skills blender-core,blender-environment-kits`
Without these options it copies all 28 skills into the home folder and replaces skills that have the same name.

For people, animals and creatures read `characters.md`. Automatic skeletons, control rigs, motion capture and exact CAD parts are in `tool-list.md` in
`playreel:playreel`.
