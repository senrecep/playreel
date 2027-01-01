"""Several models, one material: their pictures go into one shared sheet, because each material of each model is a draw of its own.

blender -b --factory-startup --python-exit-code 1 -P one_sheet.py -- things.glb crate.glb barrel.glb jar.glb [--size 2048] [--quality 80]
    Writes one GLB in which every model is one mesh with the name of its file, in its own place and size, and all of them wear the material
    Sheet: a colour, a normal and an ORM picture. In three.js take them with getObjectByName("barrel"): equal ones as an InstancedMesh,
    different ones that stand still as one BatchedMesh, because the material is the same.
Every model gets the same pixels for a metre, so put things of like size on one sheet: a spoon beside a house gets almost none.
Repeating patterns are baked as they are seen, which needs more pixels than the tile had. Skeletons, glass, lamps and leaves cut out by
alpha are refused: keep those as models of their own. Prints one line that starts with SHEET. Keep bake.py beside this file.
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from bake import bake  # noqa: E402

parser = argparse.ArgumentParser()
parser.add_argument("out")
parser.add_argument("models", nargs="+")
parser.add_argument("--size", type=int, default=2048)
parser.add_argument("--quality", type=int, default=80)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
names = [os.path.splitext(os.path.basename(path))[0] for path in args.models]
if len(set(names)) < len(names):
    parser.error("two models have the same file name, and by that name the game finds them")
if any(os.path.abspath(path) == os.path.abspath(args.out) for path in args.models):
    parser.error("the new file would replace one of the models")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene, things, draws, row, shade = bpy.context.scene, [], 0, 0.0, 0.0
for number, path in enumerate(args.models):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    bpy.context.view_layer.update()
    fresh = [o for o in bpy.data.objects if o not in before]
    if any(o.type == "ARMATURE" for o in fresh):
        raise SystemExit(f"{path} has a skeleton: keep it as a model of its own")
    meshes = [o for o in fresh if o.type == "MESH"]
    if not meshes:
        raise SystemExit(f"{path} holds no mesh")
    draws += sum(max(1, len(o.material_slots)) for o in meshes)
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.data = obj.data.copy()
        obj.parent = None
        obj.matrix_world = Matrix()
        obj.data.transform(world)
        if world.determinant() < 0:
            obj.data.flip_normals()
        obj.data.attributes.new("thing", "INT", "FACE").data.foreach_set("value", [number] * len(obj.data.polygons))
    corners = [v.co for o in meshes for v in o.data.vertices]
    low, high = (Vector([pick(c[i] for c in corners) for i in range(3)]) for pick in (min, max))
    size = max(high - low)
    shade = max(shade, size / 2)
    things.append({"low": low, "high": high, "meshes": meshes})
# Far enough from each other that none darkens its neighbour.
for thing in things:
    thing["move"] = Vector((row - thing["low"].x, 0, 0))
    row += thing["high"].x - thing["low"].x + 2 * shade
    for obj in thing["meshes"]:
        obj.data.transform(Matrix.Translation(thing["move"]))
bpy.ops.object.select_all(action="DESELECT")
for obj in (o for t in things for o in t["meshes"]):
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
if sum(len(t["meshes"]) for t in things) > 1:
    bpy.ops.object.join()
whole = bpy.context.view_layer.objects.active
try:
    sheet = bake(whole, size=args.size, shade=shade, gap=4 / args.size)  # four pixels: with the usual gap nine tenths of a sheet of balls stayed empty
except ValueError as problem:
    raise SystemExit(f"{problem}. This one does not go onto the sheet")
sheet.name = "Sheet"

made = []
for number, (name, thing) in enumerate(zip(names, things)):
    mesh = bmesh.new()
    mesh.from_mesh(whole.data)
    mark = mesh.faces.layers.int["thing"]
    bmesh.ops.delete(mesh, geom=[f for f in mesh.faces if f[mark] != number], context="FACES")
    data = bpy.data.meshes.new(name)
    mesh.to_mesh(data)
    mesh.free()
    data.transform(Matrix.Translation(-thing["move"]))
    data.attributes.remove(data.attributes["thing"])
    data.materials.clear()
    data.materials.append(sheet)
    made.append(bpy.data.objects.new(name, data))
    scene.collection.objects.link(made[-1])
bpy.ops.object.select_all(action="DESELECT")
for obj in made:
    obj.select_set(True)
out = os.path.abspath(args.out)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=args.quality)
uv = whole.data.uv_layers.active.data
used = sum(abs(sum(uv[a].uv.cross(uv[b].uv) for a, b in zip(p.loop_indices, [*p.loop_indices][1:] + [p.loop_start]))) / 2 for p in whole.data.polygons)
area = sum(p.area for p in whole.data.polygons)
print("SHEET", json.dumps({
    "models": {o.name: len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made}, "draws_before": draws, "materials": 1,
    "pixels_per_metre": round(args.size * math.sqrt(used / area)) if area else 0, "sheet_used": round(used, 2),
    "MB_before": round(sum(os.path.getsize(p) for p in args.models) / 1e6, 2), "MB": round(os.path.getsize(out) / 1e6, 2)}))
