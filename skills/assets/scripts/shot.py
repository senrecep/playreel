"""Product shot of a GLB for a video: camera that fits, three lights, one clean turn, PNG frames with a transparent background.

blender -b --factory-startup --python-exit-code 1 -P shot.py -- crate.glb frames/crate_ --size 1080x1920 --seconds 6
Writes frames/crate_0001.png and so on. --still 30 writes only frames/crate_still.png, turned by 30 degrees: look at that first.
It renders on the graphics card if there is one. --cpu keeps it on the processor, for a card that runs out of memory.
--safe LEFT BOTTOM RIGHT TOP is the part of the picture the object may use, from 0 to 1, with 0 0 at the bottom left.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from card import use_gpu

parser = argparse.ArgumentParser()
parser.add_argument("glb")
parser.add_argument("prefix")
parser.add_argument("--size", default="1920x1080")
parser.add_argument("--seconds", type=float, default=6)
parser.add_argument("--fps", type=int, default=30)
parser.add_argument("--safe", type=float, nargs=4, default=(0.05, 0.05, 0.95, 0.95))
parser.add_argument("--samples", type=int, default=32)
parser.add_argument("--still", type=float)
parser.add_argument("--cpu", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
if not (0 <= args.safe[0] < args.safe[2] <= 1 and 0 <= args.safe[1] < args.safe[3] <= 1):
    parser.error("--safe needs LEFT BOTTOM RIGHT TOP between 0 and 1")
prefix = os.path.abspath(args.prefix)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
scene = bpy.context.scene
# The size comes first: the fit depends on the shape of the picture.
scene.render.resolution_x, scene.render.resolution_y = map(int, args.size.split("x"))

extra = {o for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.all_objects}
for o in scene.objects:
    o.hide_render = o in extra or o.type == "LIGHT"
depsgraph = bpy.context.evaluated_depsgraph_get()
points = []
for o in scene.objects:
    if o.type == "MESH" and o not in extra:
        points += [o.matrix_world @ v.co for v in o.evaluated_get(depsgraph).data.vertices]
if not points:
    raise SystemExit("The GLB holds no mesh.")
low = Vector(min(p[i] for p in points) for i in range(3))
high = Vector(max(p[i] for p in points) for i in range(3))
centre = (low + high) / 2

# The object turns and the lights stand still, so the shine travels over it. A clip in the GLB stays on its first frame.
turn = bpy.data.objects.new("Turn", None)
turn.location = centre
scene.collection.objects.link(turn)
bpy.context.view_layer.update()
for o in [o for o in scene.objects if o.parent is None and o is not turn]:
    o.parent = turn
    o.matrix_parent_inverse = turn.matrix_world.inverted()

# A full turn sweeps a cylinder. Fit that into the safe area, so that no frame is cropped.
radius = max((p - centre).xy.length for p in points)
hull = [Vector((radius * math.cos(a), radius * math.sin(a), z)) for z in (low.z - centre.z, high.z - centre.z)
        for a in (math.tau * i / 64 for i in range(64))]
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
camera.data.lens = 85
camera.rotation_euler = (math.radians(75), 0, 0)
scene.collection.objects.link(camera)
scene.camera = camera
basis = camera.rotation_euler.to_matrix()
frame = [c / -c.z for c in camera.data.view_frame(scene=scene)]
seen = [basis.inverted() @ p for p in hull]
start, end, distance = [], [], max(p.z for p in seen) + 0.01 * radius
for axis in (0, 1):
    first, last = min(c[axis] for c in frame), max(c[axis] for c in frame)
    left, right = (first + args.safe[axis + side] * (last - first) for side in (0, 2))
    lower, upper = max(p[axis] + p.z * right for p in seen), min(p[axis] + p.z * left for p in seen)
    distance = max(distance, (lower - upper) / (right - left))
    start.append(lower + upper)
    end.append(left + right)
offset = Vector(((start[0] - end[0] * distance) / 2, (start[1] - end[1] * distance) / 2, distance))
camera.location = centre + basis @ offset
camera.data.clip_start, camera.data.clip_end = distance / 100, distance * 20
bpy.context.view_layer.update()
for p in hull:
    x, y, _ = world_to_camera_view(scene, camera, centre + p)
    if not (args.safe[0] - 1e-3 <= x <= args.safe[2] + 1e-3 and args.safe[1] - 1e-3 <= y <= args.safe[3] + 1e-3):
        raise SystemExit(f"The object leaves the safe area at {x:.3f}, {y:.3f}.")

# Power grows with the distance squared, so a ring and a car come out equally bright.
reach, size = 0.8 * distance, (high - low).length / 2
for name, side, up, power, width in (("Key", -45, 35, 1, 1), ("Fill", 50, 15, 0.35, 1.5), ("Back", 160, 40, 0.6, 0.6)):
    light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    light.data.shape = "DISK"
    light.data.energy = 15 * reach ** 2 * power
    light.data.size = 2 * size * width
    way = Matrix.Rotation(math.radians(side), 3, "Z") @ Matrix.Rotation(math.radians(-up), 3, "X") @ Vector((0, -1, 0))
    light.location = centre + way * reach
    light.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(light)
scene.world = bpy.data.worlds.new("World")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.2, 0.2, 0.2, 1)

# An invisible floor that keeps only the shadow.
floor = bpy.data.meshes.new("Floor")
far = 20 * size
floor.from_pydata([(x, y, 0) for x, y in ((-far, -far), (far, -far), (far, far), (-far, far))], [], [(0, 1, 2, 3)])
floor = bpy.data.objects.new("Floor", floor)
floor.location = (centre.x, centre.y, low.z - 0.001 * size)
floor.is_shadow_catcher = True
scene.collection.objects.link(floor)

scene.render.engine = "CYCLES"
device = "CPU" if args.cpu else use_gpu()
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"


def render(degrees, path):
    turn.rotation_euler.z = math.radians(degrees)
    scene.render.filepath = path
    began = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - began


if device != "CPU":
    # The first render on a card also builds its programs, which can take minutes. Keep that out of the measured time.
    print(f"Getting {device} ready. The first time this can take five minutes or more.", flush=True)
    scene.render.resolution_percentage = 5
    warm = os.path.join(bpy.app.tempdir, "warm.png")
    try:
        render(0, warm)
        empty = not any(bpy.data.images.load(warm).pixels[3::4])
    except RuntimeError:                                             # the render failed, or it left no picture
        empty = True
    if empty:
        print(f"{device} gave no picture, so the processor renders.", flush=True)
        device = scene.cycles.device = "CPU"
    scene.render.resolution_percentage = 100
count = round(args.seconds * args.fps)
if args.still is None:
    # Frame count + 1 would equal frame 1 and make the loop stutter, so it is not written.
    for i in range(count):
        seconds = render(360 * i / count, f"{prefix}{i + 1:04d}.png")
        if i == 1:
            print("SHOT", json.dumps({"device": device, "frames": count, "minutes_left": round(seconds * (count - 2) / 60, 1)}), flush=True)
else:
    seconds = render(args.still, f"{prefix}still.png")
    print("SHOT", json.dumps({"device": device, "seconds": round(seconds, 1), "minutes_for_full_turn": round(seconds * count / 60, 1)}))
