# A film in Blender

Read this when the person wants a short scene that looks filmed: one place, one person, weather and a moving camera. For a game that looks
like a film read `cinematic.md` in `playreel:game`. A single object that turns needs only `shot.py` in `playreel:assets`.

One scene was made for this page: a walk through dunes in the evening, with Blender 5.3.1 on a MacBook with an M3 Pro. The code below is from it
and holds the parts that are hard to find out. Write the rest yourself, for your own place. It needs Blender 5: on 4.5 LTS the compositor
and the curves work differently.

## What to promise

- **Reachable in one session:** one place, one walking person, a cape in the wind, low sun and haze, 5 to 10 seconds.
- **Takes many rounds:** several shots, acting, contact with things, a wreck or a machine worth looking at.
- **A project of its own:** close to a photograph. That needs scanned models and textures. The free people look like good game characters.

Rendering decides the length. The times for one frame were measured on the graphics card of the M3 Pro (Metal) while other programs were running.
The rest is multiplied from them:

| Picture | One frame | 10 seconds, 24 fps | 10 seconds, 60 fps |
|---|---|---|---|
| 640x360, 16 samples, for drafts | 1 to 2 s | 5 minutes | |
| 1280x720, 32 samples | 8 to 12 s | 30 to 50 minutes | 1.5 to 2 hours |
| 2560x1440, 32 samples | 38 s | 2.5 hours | 6.5 hours |

Say this before you start. Films run at 24 frames per second, so 60 costs two and a half times as much and looks less like one.

## What answers each wish

| Wish | Answer |
|---|---|
| A person who walks naturally | A body and a recorded clip, joined by `character.py` in `playreel:assets`. Move it at the `ground_speed` it prints |
| Cape, scarf, flag | Cloth simulation, with simple round limbs to rest on |
| Footprints | Numbers stored in the ground, which sink when the foot lands |
| Dunes and ripples | One height function for the shape, a wave texture for the ripples |
| Blowing sand | A see-through sheet just above the ground. Real grains are too small to see |
| Evening light, dust in the air | Sky texture, one warm sun, a large box of thin fog |
| Shimmering heat | Moves the far part of the finished picture |
| A camera carried by hand | A damped spring that follows the person |
| Buried machines, a wreck | Not tried here. Build each as a prop (`blender.md` in `playreel:assets`) or take a CC0 model, and sink it into the ground |
| Wind, steps, music | `playreel:assets`, then `sound.md` here. `footfalls()` below knows the frame of every step |

## Order of work

1. Agree on one sentence, the length, the size and the hours of rendering.
2. Person and ground first, in grey. Render stills at 960x540 from the film camera and from the side.
3. Then the cape, the light, the air and the details, one at a time. Look at a still after each.
4. Draft the full length at 640x360 with 16 samples and watch it as a video. Stills hide sliding feet, flicker and a nervous camera.
5. Let a fresh pair of eyes look, as section 4 of `playreel:playtest` describes.
6. Render one frame in full size, multiply, and tell the person how long it takes. Then render all of it.

## The pieces

Begin with `bpy.ops.wm.read_factory_settings(use_empty=True)`, or the default lamp lights the film. Set `scene.render.fps` to `FPS` before you
import anything, because clips are converted to that rate. The person looks and walks along -Y: cape, prints and camera count on it. Let person,
cloth and camera start 36 frames early (`EARLY`), so that they have settled at frame 1. `LAST` is the last frame. `WIND` is one direction for
ripples, sand and cape.

The code needs `bpy`, `math`, `os`, `numpy as np`, `Vector`, `Matrix` and `noise` from `mathutils`, `scene = bpy.context.scene`, and five small
functions that you write: `sand()` returns the material of the ground, `link(name, data)` puts an object into the scene,
`mesh(name, points, faces, material)` makes one, `grid(columns, rows)` returns the faces of a sheet of points, and
`surface(name, colour, roughness)` returns a material, its tree and its shader. This one is worth copying:

```python
def node(tree, kind, inputs, **settings):        # an input is a value or the output of another node
    new = tree.nodes.new(kind)
    for key, value in settings.items():
        setattr(new, key, value)
    for key, value in inputs.items():
        if isinstance(value, bpy.types.NodeSocket):
            tree.links.new(value, new.inputs[key])
        else:
            new.inputs[key].default_value = value
    return new
```

`node()`, `footfalls()`, `cape()` and `follow()` suit any scene with a walking person. The shape and colour of the ground, `drift()`, `heat()` and
the numbers for the light belong to this desert: choose your own for snow, grass or a street.

**Ground.** The mesh, the feet, the prints and the camera all ask `ground()`, so they agree. `spread()` puts lines 2.5 cm apart where the walk
goes and further apart up to the horizon. One mesh has no seam. End it nearer than 700 m and a blue band appears at the horizon.

```python
def ground(x, y):
    phase = (x / 60 + 0.5 * noise.noise(Vector((x / 150, y / 70, 1))) + 0.35) % 1
    t = phase / 0.75 if phase < 0.75 else (1 - phase) / 0.25       # long side to the wind, short side behind it
    return t * t * (3 - 2 * t) * (5 + 2 * noise.noise(Vector((x / 90, y / 90, 5)))) + 0.25 * noise.noise(Vector((x / 7, y / 7, 9)))

def spread(start, end, cell=0.025, far=700, growth=1.05):
    steps = np.cumsum(cell * growth ** np.arange(1, math.ceil(math.log(far * (growth - 1) / cell, growth))))
    return np.concatenate([start - steps[::-1], np.arange(start, end, cell), end + steps])
```

For `sand()`: colour `(0.42, 0.22, 0.10)`, roughness 0.95. Ripples: a Wave Texture on the position with scale 2.6 and distortion 6, as a bump of 6 mm.
Grain: a Noise Texture with scale 400, as a bump of 2 mm.

**Person.** After the import delete the mesh without a parent, a ball that only shows bones. The clips arrive as muted NLA tracks: remove them, and
add one strip with `strip.repeat`. Make the rig a child of an empty object that moves at `ground_speed`, with its height from `ground()` minus 3 cm.

```python
def footfalls(rig, bones):                                         # frame, x and y at which a foot comes to rest
    found, last, moving = [], {}, dict.fromkeys(bones, False)
    for frame in range(1 - EARLY, LAST + 1):
        scene.frame_set(frame)
        for bone in bones:
            at = (rig.matrix_world @ rig.pose.bones[bone].matrix).translation
            speed = (at - last.get(bone, at)).length * FPS
            if speed < 0.35 and moving[bone]:
                found.append((frame, at.x, at.y))
            moving[bone] = speed > 0.8 or (moving[bone] and speed >= 0.35)
            last[bone] = at
    return found
```

**Footprints.** Every point of the ground stores how deep it sinks and when. Geometry nodes compare that with the current frame.
`xs` and `ys` come from `spread()`. The fine part of `xs` covers the width of the path, that of `ys` the whole walk.

```python
def sand_with_prints(steps, xs, ys, length=0.30, width=0.12, depth=0.04):
    px, py = (a.ravel() for a in np.meshgrid(xs, ys))
    dip, when = np.zeros(len(px)), np.full(len(px), 1e6)
    for frame, x, y in steps:
        away = np.hypot((px - x) / (width / 2), (py - y) / (length / 2))
        rim = depth * 0.35 * np.sin(np.clip((away - 1) / 0.6, 0, 1) * math.pi)
        here = away < 1.6
        dip[here], when[here] = np.where(away < 1, -depth * (1 - away ** 4), rim)[here], frame
    dunes = mesh("Sand", [(a, b, ground(a, b)) for a, b in zip(px, py)], grid(len(xs), len(ys)), sand())
    for name, values in (("dip", dip), ("when", when)):
        dunes.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", values.astype(np.float32))
    tree = bpy.data.node_groups.new("Prints", "GeometryNodeTree")
    for way in ("INPUT", "OUTPUT"):
        tree.interface.new_socket("Geometry", in_out=way, socket_type="NodeSocketGeometry")
    deep, begin = (node(tree, "GeometryNodeInputNamedAttribute", {"Name": name}).outputs["Attribute"] for name in ("dip", "when"))
    done = node(tree, "ShaderNodeMath", {0: begin, 1: 3})          # complete after three frames
    now = node(tree, "GeometryNodeInputSceneTime", {}).outputs["Frame"]
    sunk = node(tree, "ShaderNodeMapRange", {"Value": now, "From Min": begin, "From Max": done.outputs[0], "To Max": deep})
    offset = node(tree, "ShaderNodeCombineXYZ", {"Z": sunk.outputs[0]})
    moved = node(tree, "GeometryNodeSetPosition", {"Geometry": node(tree, "NodeGroupInput", {}).outputs[0], "Offset": offset.outputs[0]})
    node(tree, "NodeGroupOutput", {0: moved.outputs[0]})
    dunes.modifiers.new("Prints", "NODES").node_group = tree
```

**Blowing sand.** The sheet lies 5 cm above the ground. Wide, soft streaks look like sand. Narrow ones look like scratches on the lens.

```python
def drift(xs, ys, speed=4, strength=0.6):
    material, tree, shader = surface("Drift", (0.62, 0.38, 0.20), 1)
    place = node(tree, "ShaderNodeNewGeometry", {}).outputs["Position"]
    turn = (0, 0, math.atan2(WIND.y, WIND.x))
    flow = node(tree, "ShaderNodeMapping", {"Vector": place, "Rotation": turn, "Scale": (8, 1.6, 1)}, vector_type="TEXTURE")
    for axis in (0, 1):
        flow.inputs["Location"].driver_add("default_value", axis).driver.expression = f"frame * {WIND[axis] * speed / FPS:.5f}"
    streaks = node(tree, "ShaderNodeTexNoise", {"Vector": flow.outputs[0], "Detail": 3})
    alpha = node(tree, "ShaderNodeMapRange", {"Value": streaks.outputs[0], "From Min": 0.45, "From Max": 0.75, "To Max": strength})
    tree.links.new(alpha.outputs[0], shader.inputs["Alpha"])
    mesh("Drift", [(x, y, ground(x, y) + 0.05) for y in ys for x in xs], grid(len(xs), len(ys)), material).visible_shadow = False
```

**Cape.** Cloth gets caught in belts and folds of the real body, so it rests on invisible capsules. Build the cape before the ground:
its rays must meet the body first.

```python
def cape(rig, bone, collar=1.5, width=0.42, length=1.1, strength=250):
    scene.frame_set(1 - EARLY)
    graph, middle = bpy.context.evaluated_depsgraph_get(), rig.matrix_world.translation
    columns, rows, points = 25, 49, []
    for r in range(rows):
        for c in range(columns):
            x = middle.x + (c / (columns - 1) - 0.5) * width * (1 + 0.6 * r / rows)
            z = middle.z + collar - length * r / (rows - 1)
            hit, at, *_ = scene.ray_cast(graph, Vector((x, middle.y + 1, z)), Vector((0, -1, 0)), distance=1.1)
            y = at.y + 0.04 if hit else middle.y                   # 4 cm behind the back
            points.append((x, max(y, points[-columns][1]) if r else y, z))
    cloth = mesh("Cape", points, grid(columns, rows), surface("Cape", (0.10, 0.07, 0.05), 0.9)[0])
    cloth.vertex_groups.new(name="Pins").add(range(columns), 1, "REPLACE")
    cloth.parent, cloth.parent_type, cloth.parent_bone = rig, "BONE", bone
    bpy.context.view_layer.update()
    cloth.matrix_world = Matrix()                                  # stay where it was built
    sim = cloth.modifiers.new("Cloth", "CLOTH")
    sim.settings.vertex_group_mass, sim.settings.quality, sim.settings.mass, sim.settings.bending_stiffness = "Pins", 8, 0.25, 0.3
    sim.collision_settings.distance_min, sim.collision_settings.collision_quality = 0.012, 4
    sim.point_cache.frame_start, sim.point_cache.frame_end = 1 - EARLY, LAST
    cloth.modifiers.new("Thick", "SOLIDIFY").thickness = 0.004
    bpy.context.view_layer.objects.active = wind = link("Wind", None)
    bpy.ops.object.forcefield_toggle()
    wind.field.type, wind.field.strength, wind.field.noise = "WIND", strength, 2
    wind.rotation_euler = WIND.to_track_quat("Z", "Y").to_euler()
```

The capsules follow the bones the same way: pelvis to neck 17 cm thick, thighs 11, calves 9, upper arms 7. Give each a Collision modifier with
`thickness_outer = 0.02` and `hide_render = True`.

**Light and air.** The sun stands 9 degrees high and 50 degrees beside the view, so that it nearly shines into the camera: strength 5, angle
0.6 degrees, colour `(1, 0.72, 0.45)`. The sky is a Sky Texture, `MULTIPLE_SCATTERING`, without its sun disc, strength 0.15. The air is a box
1.4 km wide and 40 m high with only a Volume Scatter: density 0.004, anisotropy 0.6.

**Camera.** The spring makes it start late and settle without a jerk. `lag` is the delay in seconds.

```python
def follow(root, offset=(-0.75, 2.6, 1.75), look=(0.15, -6, 1.25), lag=0.4):
    scene.camera = camera = link("Camera", bpy.data.cameras.new("Camera"))
    camera.data.lens, camera.rotation_mode = 32, "QUATERNION"
    camera.data.dof.use_dof, camera.data.dof.focus_distance, camera.data.dof.aperture_fstop = True, 2.7, 2.8
    place, speed, pull = None, Vector(), 2 / lag
    for frame in range(1 - EARLY, LAST + 1):
        scene.frame_set(frame)
        aim = root.matrix_world @ Vector(offset)
        place = place or aim.copy()
        speed += ((aim - place) * pull ** 2 - speed * 2 * pull) / FPS
        place = place + speed / FPS
        place.z = max(place.z, ground(place.x, place.y) + 0.4)     # never under the sand
        sway = Vector(noise.noise(Vector((frame / FPS * 0.7, k, 0))) for k in (3, 7, 11)) * 0.02
        camera.location = place + sway
        camera.rotation_quaternion = (root.matrix_world @ Vector(look) + sway * 3 - camera.location).to_track_quat("-Z", "Y")
        camera.keyframe_insert("location", frame=frame)
        camera.keyframe_insert("rotation_quaternion", frame=frame)
```

**Shimmering heat.** It bends the finished picture where the depth is more than 15 m. Without the `Dilate` step the edge of the person frays.
`pixels` counts points of the picture: take half for a draft of half the size.

```python
def heat(near=15, far=60, pixels=3):
    scene.view_layers[0].use_pass_z = True
    tree = scene.compositing_node_group = bpy.data.node_groups.new("Heat", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    picture = node(tree, "CompositorNodeRLayers", {})
    place = node(tree, "CompositorNodeImageCoordinates", {"Image": picture.outputs["Image"]})
    flat = node(tree, "ShaderNodeVectorMath", {0: place.outputs["Uniform"], 1: (1, 3, 0)}, operation="MULTIPLY")
    waves = node(tree, "ShaderNodeTexNoise", {"Vector": flat.outputs[0], "Scale": 14, "Detail": 1}, noise_dimensions="4D")
    waves.inputs["W"].driver_add("default_value").driver.expression = f"frame * {1.5 / FPS}"
    middle = node(tree, "ShaderNodeVectorMath", {0: waves.outputs["Color"], 1: (0.5, 0.5, 0.5)}, operation="SUBTRACT")
    away = node(tree, "ShaderNodeMapRange", {"Value": picture.outputs["Depth"], "From Min": near, "From Max": far, "To Max": pixels * 4})
    safe = node(tree, "CompositorNodeDilateErode", {"Mask": away.outputs[0], "Size": -3 * pixels})
    push = node(tree, "ShaderNodeVectorMath", {0: middle.outputs[0], "Scale": safe.outputs[0]}, operation="SCALE")
    bent = node(tree, "CompositorNodeDisplace", {"Image": picture.outputs["Image"], "Displacement": push.outputs[0],
                                                "Extension X": "Extend", "Extension Y": "Extend"})      # or black dots appear at the border
    node(tree, "NodeGroupOutput", {0: bent.outputs[0]})
```

**The end of the script.** Order matters: person, cape, capsules, `footfalls()`, ground, sheet, light, camera, heat, then this.

```python
bpy.ops.ptcache.bake_all(bake=True)                                # the cloth is stored in the saved file
r, c = scene.render, scene.cycles
r.engine, r.resolution_x, r.resolution_y, r.filepath = "CYCLES", 1280, 720, "//frames/f_"
c.device, c.samples, c.adaptive_threshold, c.use_denoising, c.max_bounces, c.volume_bounces = "GPU", 32, 0.02, True, 6, 1
r.use_motion_blur, r.use_persistent_data, r.use_overwrite = True, True, False
scene.frame_start, scene.frame_end = 1, LAST
scene.view_settings.view_transform, scene.view_settings.look = "AgX", "AgX - Medium High Contrast"
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("film.blend"))
```

## Render on the graphics card

```
blender -b --factory-startup --python-exit-code 1 -P film.py
blender -b film.blend -f 60 -- --cycles-device METAL
blender -b film.blend -a -- --cycles-device METAL
ffmpeg -nostdin -framerate 24 -i frames/f_%04d.png -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" -c:v libx264 -crf 16 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart film.mp4
```

The long middle part of the last line keeps the colours right: see "Colour" in `film-a-game.md`.

- **The `.blend` does not remember the card.** Without the last part of the command Blender may render on the processor and says nothing. Use
  `OPTIX` or `CUDA` for NVIDIA, `HIP` for AMD, `METAL` for a Mac, `ONEAPI` for Intel. Without a card use `CPU`. Metal ran on a Mac, `OPTIX` and
  `CUDA` on Linux with an RTX 4060.
- The first render on a card took two and a half minutes longer here, because Blender prepares its programs once.
- `use_overwrite = False` makes a stopped render continue. Killed after 18 of 48 frames, the second start made the other 30. Delete `frames/`
  after every change, or old pictures stay in the film.
- Before the long run add `-s 60 -e 69` in front of `-a`: ten frames at the heaviest moment, and Blender prints `Time:` for each. Multiply the middle one.
- Run one render at a time. Three at once ran out of graphics memory.
- 32 samples with the denoiser looked like 64 on a still. The air took about a third of the time, the other effects little.
- The longest run was a draft: 120 frames at 640x360 with 16 samples in under 3 minutes. Sky and haze did not flicker, and a foot on the ground
  slid 5 cm at most. In full size only single frames were rendered, so watch the first seconds before you render the rest.
- Check the result with `../scripts/check-video.mjs`, and look at the sheet.

## Traps

- **Bones** have other names in each body. Print `rig.pose.bones.keys()`.
- **Sliding feet:** the speed does not belong to the clip, or the frame rate was set after the import.
- **The cape hangs in lumps:** it touches the body at the first frame. Move it out, and look at it from the side.
- **A saw-tooth on the crest of a dune:** the crest is narrower than two cells of the mesh. Make it rounder.
- **Dark specks:** too few samples. They were there at 12 and gone at 32.
- **Curves in Blender 5** are in `action.layers[0].strips[0].channelbags[0].fcurves`. Older examples use `action.fcurves`, which is gone.
