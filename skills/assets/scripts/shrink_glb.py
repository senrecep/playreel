"""Makes a heavy model light.

blender -b --factory-startup --python-exit-code 1 -P shrink_glb.py -- crate.glb src/art/crate.glb 512 [quality, default 80]
    The same model with smaller pictures as WebP. Meshes, bones and clips stay.

blender ... -P shrink_glb.py -- scan.glb src/art/rock.glb 1024 --tris 12000 --height 3.5 --far 1500 --change 60
    A model for a game out of a scan or a sculpture (.glb, .gltf, .fbx or .obj, without a skeleton): one mesh with this many triangles, the
    lost detail in a normal map, the real height in metres, the origin in the middle of the base. --far writes a second file, rock_far.glb,
    for the time when the camera is more than --change metres away.
    Prints one line that starts with LIGHT and writes rock_look.png (before, near, far, from two sides) and rock_change.png (both outlines
    in the size that they have on the screen at --change; red is only in the near one, blue only in the far one).
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from bake import bake, principled  # noqa: E402

SCREEN = 1440  # lines of the screen for which --change is judged

parser = argparse.ArgumentParser()
parser.add_argument("src")
parser.add_argument("out")
parser.add_argument("size", type=int)
parser.add_argument("quality", type=int, nargs="?", default=80)
parser.add_argument("--tris", type=int, default=0)
parser.add_argument("--height", type=float, default=0)
parser.add_argument("--turn", type=float, default=0, help="degrees, when the front looks to the wrong side")
parser.add_argument("--far", type=int, default=0)
parser.add_argument("--change", type=float, default=0)
parser.add_argument("--fov", type=float, default=50, help="vertical view angle of the game camera")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
if (args.height or args.far or args.turn) and not args.tris:
    parser.error("--height, --turn and --far need --tris")
if bool(args.far) != bool(args.change):
    parser.error("--far and --change belong together")
out = os.path.abspath(args.out)
for path in (out, *([f"{os.path.splitext(out)[0]}_far.glb"] if args.far else [])):
    if os.path.exists(path) and os.path.samefile(args.src, path):
        parser.error(f"{path} is the original and would be lost: give another name for the new file")
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30  # At the 24 of an empty scene, clips lose their last frames.


def export(path, **more):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="WEBP", export_image_quality=args.quality, **more)


def only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


kind = os.path.splitext(args.src)[1].lower()
load = {".glb": bpy.ops.import_scene.gltf, ".gltf": bpy.ops.import_scene.gltf, ".fbx": bpy.ops.import_scene.fbx, ".obj": bpy.ops.wm.obj_import}
if kind not in load:
    raise SystemExit(f"{args.src}: give a .glb, .gltf, .fbx or .obj file")
load[kind](filepath=os.path.abspath(args.src))

if not args.tris:
    for image in bpy.data.images:
        w, h = image.size
        if max(w, h) > args.size:
            image.scale(max(1, w * args.size // max(w, h)), max(1, h * args.size // max(w, h)))
    export(out)
    print("SHRINK", os.path.basename(out), f"{os.path.getsize(args.src) / 1e6:.2f} MB -> {os.path.getsize(out) / 1e6:.2f} MB")
    sys.exit()

# ---- one object in its real size -----------------------------------------------------------------------------------------
if any(o.type == "ARMATURE" for o in scene.objects):
    raise SystemExit("The model has a skeleton, and --tris would lose it. Use character.py, or call this without --tris for smaller pictures only.")
meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    raise SystemExit("The file holds no mesh.")
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    if o.data.users > 1:
        o.data = o.data.copy()
    world = o.matrix_world.copy()
    o.parent = None
    o.data.transform(world)
    if world.determinant() < 0:
        o.data.flip_normals()
    o.matrix_world = Matrix()
    # All parts need UV maps of one name, or the pictures of the joined ones are lost.
    for layer in o.data.uv_layers[:1]:
        layer.name = "UVMap"
    if not o.data.materials:
        o.data.materials.append(None)
    for slot in o.material_slots:
        if slot.material is None:
            slot.material = bpy.data.materials.new("Plain")
            slot.material.use_nodes = True
            if o.data.color_attributes:  # some scans keep their colours in the points
                nodes = slot.material.node_tree
                colour = nodes.nodes.new("ShaderNodeVertexColor")
                colour.layer_name = o.data.color_attributes[0].name
                nodes.links.new(colour.outputs["Color"], principled(slot.material).inputs["Base Color"])
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
high = bpy.context.view_layer.objects.active
for o in list(scene.objects):
    if o != high:
        bpy.data.objects.remove(o)


def points(obj):
    flat = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


high.data.transform(Matrix.Rotation(math.radians(args.turn), 4, "Z"))
p = points(high)
scale = args.height / float(np.ptp(p[:, 2])) if args.height else 1
low, top = p.min(0) * scale, p.max(0) * scale
high.data.transform(Matrix.Translation((-(low[0] + top[0]) / 2, -(low[1] + top[1]) / 2, -low[2])) @ Matrix.Scale(scale, 4))
size = Vector(float(x) for x in top - low)
before, warnings = triangles(high), []
if before <= args.tris:
    raise SystemExit(f"The model has only {before} triangles. Leave --tris out to make its pictures smaller.")
if max(size) > 50 or max(size) < 0.02:
    warnings.append(f"largest side is {max(size):.3f} m: give the real --height")


def lighter(name, wanted, pixels):
    """A copy with fewer triangles that carries the look of the original in its textures."""
    obj = bpy.data.objects.new(name, high.data.copy())
    obj.data.name = name
    scene.collection.objects.link(obj)
    only(obj)
    # A GLB splits its points at the seams of the pictures. Joined again, no gap can open there.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=max(size) * 1e-5)
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    less = obj.modifiers.new("Less", "DECIMATE")
    less.ratio = wanted / triangles(obj)
    less.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=less.name)
    obj.data.validate()
    bpy.ops.object.shade_smooth()
    if triangles(obj) > wanted * 1.1:
        warnings.append(f"{name} has {triangles(obj)} triangles and not {wanted}: many small loose parts cannot get simpler")
    tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices], [q.vertices[:] for q in obj.data.polygons])
    p = points(high)
    gaps = [g if (g := tree.find_nearest(Vector(map(float, q)))[3]) is not None else 0 for q in p[::max(1, len(p) // 20000)]]
    off = float(np.percentile(gaps, 99.5))
    bake(obj, pixels, source=high, reach=max(off * 1.5, max(size) * 0.002))
    return obj, off


base = os.path.splitext(out)[0]
name = os.path.basename(base)
report = {"triangles": {"before": before}, "off_cm": {}, "mb": {"before": round(os.path.getsize(args.src) / 1e6, 2)},
          "size_m": {"width": round(size.x, 2), "depth": round(size.y, 2), "height": round(size.z, 2)}}

# ---- pictures ------------------------------------------------------------------------------------------------------------
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
camera.data.type, camera.data.ortho_scale = "ORTHO", size.length * 1.1
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy, sun.rotation_euler = 3, (0.8, 0.25, 0.6)
helpers = (camera, sun)
for o in helpers:
    scene.collection.objects.link(o)
scene.camera = camera
scene.world = bpy.data.worlds.new("World")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.75, 0.8, 1)
scene.view_settings.view_transform = "Standard"


def picture(obj, direction, pixels, samples):
    scene.render.engine, scene.cycles.device = "CYCLES", "CPU"  # works without a graphics card and a display
    scene.render.film_transparent, scene.cycles.samples, scene.cycles.use_denoising = samples == 1, samples, samples > 1
    scene.render.resolution_x = scene.render.resolution_y = pixels
    for o in scene.objects:
        o.hide_render = o not in (obj, *helpers)
    offset = Vector(direction).normalized() * (size.length * 3 + 1)
    camera.location = Vector((0, 0, size.z / 2)) + offset
    camera.data.clip_end = size.length * 10 + 10
    camera.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(bpy.app.tempdir, "look.png")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    data = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(pixels, pixels, 4)


def save(rows, path):
    """Rows of pictures of one size, the first row at the top."""
    data = np.concatenate([np.concatenate(row, axis=1) for row in reversed(rows)]).astype(np.float32)
    image = bpy.data.images.new("Sheet", data.shape[1], data.shape[0])
    image.pixels.foreach_set(data.ravel())
    image.filepath_raw, image.file_format = path, "PNG"
    image.save()


SIDES = (0, -1, 0), (1, -1, 0.8)
looks = [[picture(high, side, 384, 16)] for side in SIDES]
levels = []
for level, path, wanted, pixels in (("near", out, args.tris, args.size), ("far", f"{base}_far.glb", args.far, max(64, args.size // 4))):
    if not wanted:
        continue
    obj, off = lighter(name if level == "near" else f"{name}_far", wanted, pixels)
    for row, side in zip(looks, SIDES):
        row.append(picture(obj, side, 384, 16))
    only(obj)
    export(path, use_selection=True)
    levels.append(obj)
    report["triangles"][level], report["off_cm"][level] = triangles(obj), round(off * 100, 1)
    report["mb"][level] = round(os.path.getsize(path) / 1e6, 2)
save(looks, f"{base}_look.png")

# ---- the change from near to far -------------------------------------------------------------------------------------------
if args.far:
    meter = SCREEN / (2 * args.change * math.tan(math.radians(args.fov) / 2))  # pixels for one metre at that distance
    pixels = min(2048, max(16, round(camera.data.ortho_scale * meter)))
    rows, worst = [], 0

    def wider(mask):
        """One pixel more on each side: a step of one pixel at the edge is not seen."""
        grown = np.pad(mask, 1)
        return sum(np.roll(grown, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1))[1:-1, 1:-1] > 0

    for side in (0, -1, 0), (1, 0, 0), (1, -1, 0), (-1, -1, 0.6):
        near, far = (picture(o, side, pixels, 1)[..., 3] > 0.5 for o in levels)
        lost, new = near & ~wider(far), far & ~wider(near)
        worst = max(worst, float((lost | new).sum() / max(1, (near | far).sum())))
        row = []
        for mask in near, far, near | far:
            tile = np.ones((pixels, pixels, 4), np.float32)
            tile[mask, :3] = 0.25
            row.append(tile)
        row[2][near | far, :3] = 0.7
        row[2][lost, :3], row[2][new, :3] = (0.9, 0.1, 0.1), (0.1, 0.3, 0.9)
        zoom = max(1, 300 // pixels)
        rows.append([t.repeat(zoom, 0).repeat(zoom, 1) for t in row])
    save(rows, f"{base}_change.png")
    report["change"] = {"metres": args.change, "pixels_tall": round(size.z * meter), "outline_differs": round(worst, 3)}
    if worst > 0.01:
        warnings.append(f"at {args.change:g} m the outlines differ by {worst:.1%}, and the change will be seen: raise --far or --change, see {name}_change.png")

print("LIGHT", json.dumps({**report, "warnings": warnings}))
