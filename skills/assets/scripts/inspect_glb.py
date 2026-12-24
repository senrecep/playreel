"""Load a GLB into an empty scene, report its numbers, and render it from five sides on the CPU.

blender -b --factory-startup --python-exit-code 1 -P inspect_glb.py -- crate.glb shots/crate [--max-tris 2000] [--size 384]
    [--ref front=front.png side=side.png]
Writes <prefix>_1front.png, _2side.png, _3back.png, _4top.png, _5corner.png and prints one line that starts with GLB.
--ref measures the outline against flat pictures (front, side, back, top) and writes <prefix>_ref_front.png and so on.
Use --size 768 to see small faults. Positions in the warnings are metres in Blender: X right, Y away from the front view, Z up.
"""
import argparse
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_point_tri

parser = argparse.ArgumentParser()
parser.add_argument("glb")
parser.add_argument("prefix")
parser.add_argument("--max-tris", type=int, default=0)
parser.add_argument("--size", type=int, default=384)
parser.add_argument("--ref", nargs="+", default=[], metavar="VIEW=PICTURE")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
VIEWS = {"1front": (0, -1, 0), "2side": (1, 0, 0), "3back": (0, 1, 0), "4top": (0, -0.001, 1), "5corner": (1, -1, 0.8)}
refs = dict(r.split("=", 1) if "=" in r else parser.error(f"--ref needs VIEW=PICTURE, not {r}") for r in args.ref)
for view, picture in refs.items():
    if view not in ("front", "side", "back", "top"):
        parser.error(f"--ref knows front, side, back and top, not {view}")
    if not os.path.isfile(picture):
        parser.error(f"--ref: {picture} does not exist")
os.makedirs(os.path.dirname(os.path.abspath(args.prefix)), exist_ok=True)

FAULT_LIMIT = 300_000


def spots(points):
    """The first five places, as text."""
    text = "; ".join("{} at ({:.2f}, {:.2f}, {:.2f})".format(name, *p) for name, p in points[:5])
    return text + (f"; and {len(points) - 5} more" if len(points) > 5 else "")


class Groups:
    """Union-find: joins numbers that belong together."""

    def __init__(self, count):
        self.up = list(range(count))

    def find(self, i):
        while self.up[i] != i:
            self.up[i] = i = self.up[self.up[i]]
        return i

    def join(self, a, b):
        self.up[self.find(a)] = self.find(b)


def black(mesh):
    """For each triangle: did its baked picture, its baked shadow or the colour of its points turn it black? A plain black material does not count."""
    count = len(mesh.loop_triangles)
    loops, slot = np.empty(count * 3, np.int32), np.empty(count, np.int32)
    mesh.loop_triangles.foreach_get("loops", loops)
    mesh.loop_triangles.foreach_get("material_index", slot)
    dark = np.zeros(count, bool)
    if mesh.color_attributes:
        colour = mesh.color_attributes[0]
        value = np.empty(len(colour.data) * 4, np.float32)
        colour.data.foreach_get("color", value)
        value = value.reshape(-1, 4)[:, :3].max(1)
        if colour.domain == "POINT":
            points = np.empty(len(mesh.loops), np.int32)
            mesh.loops.foreach_get("vertex_index", points)
            value = value[points]
        dark |= value[loops].reshape(-1, 3).mean(1) < 0.01
    for i, mat in enumerate(mesh.materials):
        for node in mat.node_tree.nodes if mat and mat.node_tree else ():
            if node.type == "BSDF_PRINCIPLED":
                socket, limit = node.inputs["Base Color"], 0.03
            elif node.type == "GROUP" and "Occlusion" in node.inputs:
                socket, limit = node.inputs["Occlusion"], 0.04
            else:
                continue
            channel = slice(0, 3)
            while socket and socket.is_linked and socket.links[0].from_node.type != "TEX_IMAGE":
                step = socket.links[0]
                if step.from_node.type == "SEPARATE_COLOR":
                    channel = slice(*{"Red": (0, 1), "Green": (1, 2), "Blue": (2, 3)}[step.from_socket.name])
                socket = next((s for s in step.from_node.inputs if s.is_linked), None)
            image = socket.links[0].from_node if socket and socket.is_linked else None
            if not image or not image.image or not image.image.size[0] or not mesh.uv_layers:
                continue
            place = image.inputs["Vector"].links[0].from_node if image.inputs["Vector"].is_linked else None
            layer = mesh.uv_layers.get(getattr(place, "uv_map", "")) or mesh.uv_layers[0]
            uv = np.empty(len(mesh.loops) * 2, np.float32)
            layer.data.foreach_get("uv", uv)
            uv = uv.reshape(-1, 2)[loops].reshape(-1, 3, 2).mean(1)[slot == i]
            wide, high = image.image.size
            pixels = np.empty(wide * high * 4, np.float32)
            image.image.pixels.foreach_get(pixels)
            x, y = (np.floor(uv % 1 * (wide, high)).astype(int) % (wide, high)).T
            dark[slot == i] |= pixels.reshape(high, wide, 4)[y, x, channel].max(1) < limit
    return dark


def faults(objects):
    """Faults that a still picture hides: flicker, inside-out parts, loose parts, black faces, points without a bone, faces without a material."""
    found, points, tris, names, dark, bare = [], [], [], [], [], 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    if sum(len(o.data.loop_triangles) for o in objects) > FAULT_LIMIT:
        return [f"more than {FAULT_LIMIT} triangles: the fault checks were skipped"]
    for obj in objects:
        if any(m.type == "ARMATURE" for m in obj.modifiers):
            # Blender's exporter hangs points without a weight on a bone that it calls neutral_bone.
            bones = {g.index for g in obj.vertex_groups if not g.name.startswith("neutral_bone")}
            lost = [v for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in bones) < 1e-4]
            if lost:
                found.append(f"{len(lost)} points follow no bone and stay behind: {spots([(obj.name, obj.matrix_world @ v.co) for v in lost])}")
        shape = obj.evaluated_get(depsgraph)
        mesh = shape.to_mesh()
        mesh.calc_loop_triangles()
        dark += black(mesh).tolist()
        start, mirrored = len(points), obj.matrix_world.determinant() < 0
        points += [obj.matrix_world @ v.co for v in mesh.vertices]
        for t in mesh.loop_triangles:
            a, b, c = (start + i for i in t.vertices)
            tris.append((a, c, b) if mirrored else (a, b, c))
            names.append(obj.name)
            bare += t.material_index >= len(mesh.materials) or mesh.materials[t.material_index] is None
        shape.to_mesh_clear()
    if bare:
        found.append(f"{bare} triangles have no material")
    largest = max(max(p[i] for p in points) - min(p[i] for p in points) for i in range(3)) or 1

    # A GLB splits its points at hard edges. Give points of one object that share a place the same number again.
    same, number, step = {}, [], largest * 1e-5
    owner = {i: n for t, n in zip(tris, names) for i in t}
    for i, p in enumerate(points):
        number.append(same.setdefault((owner.get(i), *(round(c / step) for c in p)), i))
    seen, flicker, kept, thin = {}, {}, [], 0
    for tri, name, is_dark in zip(tris, names, dark):
        a, b, c = (number[i] for i in tri)
        if (points[b] - points[a]).cross(points[c] - points[a]).length < 2 * step * step or len({a, b, c}) < 3:
            thin += 1
            continue
        low = min(a, b, c)
        turned = (a, b, c) if a == low else (b, c, a) if b == low else (c, a, b)
        key = tuple(sorted(turned))
        if key in seen:
            if seen[key] == turned:
                flicker.setdefault(name, []).append((points[a] + points[b] + points[c]) / 3)
            continue
        seen[key] = turned
        kept.append((turned, name, is_dark))
    if thin:
        found.append(f"{thin} triangles have no area")
    tris, names, dark = ([k[i] for k in kept] for i in range(3))

    # A part is what hangs together over edges with exactly two faces.
    edges = {}
    for i, (a, b, c) in enumerate(tris):
        for e in ((a, b), (b, c), (c, a)):
            edges.setdefault((min(e), max(e)), []).append(i)
    parts = Groups(len(tris))
    for pair in edges.values():
        if len(pair) == 2:
            parts.join(*pair)
    part = [parts.find(i) for i in range(len(tris))]
    members = {}
    for i, p in enumerate(part):
        members.setdefault(p, []).append(i)

    def middle(triangles):
        corners = [points[v] for i in triangles for v in tris[i]]
        return Vector((min(p[i] for p in corners) + max(p[i] for p in corners)) / 2 for i in range(3))

    is_open = {p for users in edges.values() for p in {part[i] for i in users} if sum(part[i] == p for i in users) != 2}
    turned = []
    for p, group in members.items():
        origin = points[tris[group[0]][0]]
        corners = [[points[v] - origin for v in tris[i]] for i in group]
        if p not in is_open and sum(a.dot(b.cross(c)) for a, b, c in corners) < -6 * step ** 3:
            turned.append((names[p], middle(group)))
    if turned:
        found.append(f"{len(turned)} closed part(s) are inside out: {spots(turned)}")

    tree = BVHTree.FromPolygons(points, tris)
    normal = [(points[b] - points[a]).cross(points[c] - points[a]).normalized() for a, b, c in tris]
    near = min(0.001, 1e-4 * largest)
    floor = min(p.z for p in points)

    def within(p, ray, own=lambda j: False):
        """Does the ray leave more parts than it enters? Then p lies inside something."""
        depth = 0
        for _ in range(64):
            p, _, j, _ = tree.ray_cast(p + ray * near * 2, ray)
            if p is None:
                break
            if not own(j):
                depth += 1 if normal[j].dot(ray) > 0 else -1
        return depth > 0

    for i, tri in enumerate(tris):
        corners = [points[v] for v in tri]
        centre = sum(corners, Vector()) / 3
        for p in (centre, *(centre.lerp(c, 0.6) for c in corners)):
            if any(j != i and normal[i].dot(normal[j]) > 0.999 and intersect_point_tri(p, *(points[v] for v in tris[j]))
                   for _, _, j, _ in tree.find_nearest_range(p, near)):
                # Nobody sees the underside on the floor, or a face inside another part.
                if not (normal[i].z < -0.999 and p.z - floor < near) and not within(p, normal[i]):
                    flicker.setdefault(part[i], []).append(p)
                break
    if flicker:
        places = [(k if isinstance(k, str) else names[k], v[len(v) // 2]) for k, v in flicker.items()]
        found.append(f"faces lie on top of each other and will flicker: {spots(places)}")

    # Baked light goes black where the samples lay inside another part. Only faces that look into the open matter.
    around = [Vector((x, y, z)).normalized() for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if x or y or z]
    unlit = {}
    for i in np.flatnonzero(dark).tolist():
        p = sum((points[v] for v in tris[i]), Vector()) / 3
        rays = [r for r in around if r.dot(normal[i]) > 0.3]
        if sum(tree.ray_cast(p + r * near * 2, r)[0] is None for r in rays) * 2 >= len(rays):
            unlit.setdefault(part[i], []).append(i)

    def area(triangles):
        return sum((points[tris[i][1]] - points[tris[i][0]]).cross(points[tris[i][2]] - points[tris[i][0]]).length for i in triangles)

    unlit = {p: group for p, group in unlit.items() if area(group) > 0.02 * area(members[p])}  # a dark crack is no fault
    if unlit:
        found.append(f"{sum(map(len, unlit.values()))} open faces are baked black, is that intended? {spots([(names[p], middle(group)) for p, group in unlit.items()])}")

    # Parts that touch belong together. A group that neither stands on the ground nor sits inside another part hangs in the air.
    touch, gap = Groups(len(tris)), 0.002 * largest
    for p, group in members.items():
        for i in group:
            touch.join(i, p)
    for a, b in tree.overlap(tree):
        touch.join(a, b)
    for i, tri in enumerate(tris):
        for v in tri:
            for _, _, j, _ in tree.find_nearest_range(points[v], gap):
                touch.join(i, j)
    islands = {}
    for i in range(len(tris)):
        islands.setdefault(touch.find(i), []).append(i)

    def inside(island):
        rays = Vector((0.137, 0.271, 0.953)), Vector((0.911, -0.2, 0.36)), Vector((-0.5, 0.7, 0.51))
        start = points[tris[islands[island][0]][0]]
        return sum(within(start, ray, lambda j: touch.find(j) == island) for ray in rays) >= 2

    ground = max(floor, 0) + gap
    loose = [(names[k], middle(group)) for k, group in islands.items() if min(points[v].z for i in group for v in tris[i]) > ground and not inside(k)]
    if loose:
        found.append(f"{len(loose)} part(s) touch neither the ground nor another part, is that intended? {spots(loose)}")
    return found


def outline(path):
    """The object in a picture as a grid of true and false, cut to its edges. Row 0 is the lowest."""
    image = bpy.data.images.load(os.path.abspath(path))
    if not image.size[0]:
        raise SystemExit(f"{path}: not a picture that Blender can read")
    pixels = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(image.size[1], image.size[0], -1)
    bpy.data.images.remove(image)
    if pixels.shape[2] == 4 and (pixels[..., 3] < 0.5).mean() > 0.01:
        mask = pixels[..., 3] >= 0.5
    else:
        rim = np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])[:, :3]
        mask = np.abs(pixels[..., :3] - np.median(rim, axis=0)).max(axis=2) > 0.12
    rows, columns = np.flatnonzero(mask.any(axis=1)), np.flatnonzero(mask.any(axis=0))
    if not len(rows):
        raise SystemExit(f"{path}: nothing stands out from the background. Leave a margin around the object")
    return mask[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]


def compare(view, model, wanted, height):
    """Brings both outlines to the same height, lays them over each other and measures the difference in cm."""
    tall = 400
    cm = height * 100 / tall

    def fit(mask):
        wide = max(1, round(mask.shape[1] * tall / mask.shape[0]))
        rows, columns = (np.arange(tall) + 0.5) / tall, (np.arange(wide) + 0.5) / wide
        return mask[(rows * mask.shape[0]).astype(int)][:, (columns * mask.shape[1]).astype(int)]

    model, wanted = fit(model), fit(wanted)
    canvas = np.zeros((2, tall, max(model.shape[1], wanted.shape[1])), bool)
    for layer, mask in zip(canvas, (model, wanted)):
        left = (canvas.shape[2] - mask.shape[1]) // 2
        layer[:, left:left + mask.shape[1]] = mask
    ours, theirs = canvas
    picture = np.ones((*ours.shape, 4), np.float32)
    picture[ours & theirs, :3] = 0.6
    picture[ours & ~theirs, :3] = 0.9, 0.1, 0.1
    picture[theirs & ~ours, :3] = 0.1, 0.3, 0.9
    image = bpy.data.images.new("Compare", picture.shape[1], tall)
    image.pixels = picture.ravel()
    image.filepath_raw, image.file_format = os.path.abspath(f"{args.prefix}_ref_{view}.png"), "PNG"
    image.save()
    # How much material each tenth of the height holds. This also sees holes and gaps between legs.
    bands = []
    for i in range(10):
        ours_cm, theirs_cm = (round(float(m[i * 40:(i + 1) * 40].sum(axis=1).mean()) * cm, 1) for m in (ours, theirs))
        bands.append((round((i + 0.5) * height * 10, 1), ours_cm, theirs_cm))
    bands.sort(key=lambda b: -abs(b[1] - b[2]))
    where = "cm from the front edge" if view == "top" else "cm up"
    return {
        "overlap": round(float((ours & theirs).sum() / (ours | theirs).sum()), 3),
        "width_cm": round(model.shape[1] * cm, 1), "width_cm_wanted": round(wanted.shape[1] * cm, 1),
        "largest_differences": [f"{at} {where}: {a} cm of material, wanted {b}" for at, a, b in bands[:3] if abs(a - b) >= 0.01 * height * 100],
    }


bpy.ops.wm.read_factory_settings(use_empty=True)
wanted = {view: outline(picture) for view, picture in refs.items()}
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
scene = bpy.context.scene
depsgraph = bpy.context.evaluated_depsgraph_get()

# The importer draws bones as a small ball, in a collection of its own.
extra = {o for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.all_objects}
for o in extra:
    o.hide_render = True
meshes = [o for o in scene.objects if o.type == "MESH" and o not in extra]
if not meshes:
    raise SystemExit("The GLB holds no mesh.")
tris, points, no_uv = 0, [], []
for obj in meshes:
    obj.data.calc_loop_triangles()
    tris += len(obj.data.loop_triangles)
    points += [obj.matrix_world @ v.co for v in obj.evaluated_get(depsgraph).data.vertices]      # a bounding box is too large once it is turned
    if not obj.data.uv_layers:
        no_uv.append(obj.name)
low = Vector(min(p[i] for p in points) for i in range(3))
high = Vector(max(p[i] for p in points) for i in range(3))
size, centre = high - low, (high + low) / 2

warnings = []
if args.max_tris and tris > args.max_tris:
    warnings.append(f"{tris} triangles, budget {args.max_tris}")
if abs(low.z) > 0.01:
    warnings.append(f"the base is at height {low.z:.3f} m, not 0")
if max(size) > 50 or max(size) < 0.02:
    warnings.append(f"largest side is {max(size):.3f} m: check the scale")
if any(o.scale != Vector((1, 1, 1)) for o in meshes):
    warnings.append("an object has a scale that was not applied")
warnings += faults(meshes)
images = [f"{i.name} {i.size[0]}x{i.size[1]}" for i in bpy.data.images if i.size[0]]
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
camera.data.type = "ORTHO"
camera.data.ortho_scale = size.length * 1.1
scene.collection.objects.link(camera)
scene.camera = camera
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = 3
sun.rotation_euler = (0.8, 0.25, 0.6)
scene.collection.objects.link(sun)
scene.world = bpy.data.worlds.new("World")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.75, 0.8, 1)

# Cycles on the CPU works on a machine with no GPU and no display. EEVEE does not.
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x = scene.render.resolution_y = args.size
reference = {}
for name, direction in VIEWS.items():
    offset = Vector(direction).normalized() * (size.length * 3 + 1)
    camera.location = centre + offset
    camera.data.clip_end = size.length * 10 + 10
    camera.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.abspath(f"{args.prefix}_{name}.png")
    bpy.ops.render.render(write_still=True)
    if name[1:] in refs:
        scene.render.film_transparent, scene.cycles.samples, scene.cycles.use_denoising = True, 1, False
        scene.render.resolution_x = scene.render.resolution_y = 1024
        scene.render.filepath = os.path.join(bpy.app.tempdir, "outline.png")
        bpy.ops.render.render(write_still=True)
        height = size.y if name == "4top" else size.z
        found = reference[name[1:]] = compare(name[1:], outline(scene.render.filepath), wanted[name[1:]], height)
        if found["overlap"] < 0.9:
            warnings.append(f"the {name[1:]} view covers only {found['overlap']:.0%} of the reference, see {args.prefix}_ref_{name[1:]}.png")
        scene.render.film_transparent, scene.cycles.samples, scene.cycles.use_denoising = False, 16, True
        scene.render.resolution_x = scene.render.resolution_y = args.size

print("GLB", json.dumps({
    "triangles": tris, "meshes": [o.name for o in meshes][:40], "materials": len(bpy.data.materials), "images": images,
    "size_m": {"width": round(size.x, 3), "depth": round(size.y, 3), "height": round(size.z, 3)},
    "clips": [a.name for a in bpy.data.actions], "without_uv": no_uv, **({"reference": reference} if refs else {}), "warnings": warnings,
}))
