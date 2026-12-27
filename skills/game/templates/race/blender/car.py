"""An open racing car for mountain roads, made of formulas: own design. It writes one GLB with the right half of the car, one wheel and a simple half for far away.
The game mirrors the halves, so every part is stored once. Change a number, run it, look at it with inspect_glb.py of playreel:assets.

blender -b --factory-startup --python-exit-code 1 -P car.py -- ../src/art/car.glb
Metres, Z up, the nose looks along -Y (+Z in the GLB). The names of the materials are what src/cars.ts paints.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index("--") + 1]
AXLES, TRACK, RADIUS = (-1.42, 1.33), 0.80, 0.34
MATERIALS = {  # linear colour, roughness, metal. Stand-ins: the game puts its own in their place
    "Paint": (0.45, 0.02, 0.015, 0.3, 0), "Carbon": (0.02, 0.02, 0.022, 0.4, 0), "Dark": (0.008, 0.008, 0.009, 0.8, 0), "Rubber": (0.012, 0.012, 0.013, 0.85, 0),
    "Metal": (0.35, 0.35, 0.36, 0.35, 1), "Rim": (0.05, 0.05, 0.055, 0.3, 1), "Glass": (0.02, 0.025, 0.03, 0.05, 0), "Lens": (0.01, 0.01, 0.012, 0.08, 0), "LampWhite": (0.9, 0.9, 0.85, 0.2, 0),
    "LampRed": (0.5, 0.01, 0.01, 0.3, 0), "Suit": (0.03, 0.05, 0.16, 0.9, 0), "Helmet": (0.75, 0.75, 0.72, 0.2, 0),
}
bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}
for name, (r, g, b, rough, metal) in MATERIALS.items():
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    s = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    s.inputs["Base Color"].default_value, s.inputs["Roughness"].default_value, s.inputs["Metallic"].default_value = (r, g, b, 1), rough, metal
ORDER = list(MATERIALS)


def ease(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def most(a, b, k):
    """The larger of two, with a round corner of size k where they meet."""
    h = max(k - abs(a - b), 0) / k
    return max(a, b) + h * h * k * 0.25


def curve(points, x):
    """A smooth line through (x, y) points."""
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return lerp(y0, y1, ease(x0, x1, x))
    return points[-1][1]


def mesh(name, verts, faces, mat, smooth=35):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for n in ORDER:
        data.materials.append(mats[n])
    for p in data.polygons:
        p.material_index = ORDER.index(mat)
    finish(obj, smooth)
    return obj


def finish(obj, smooth=35):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.set_sharp_from_angle(angle=math.radians(smooth))


def grid(name, rows, mat, smooth=35, closed=False):
    """Faces between rows of points."""
    n, verts, faces = len(rows[0]), [p for row in rows for p in row], []
    for r in range(len(rows) - 1):
        for c in range(n if closed else n - 1):
            d = (c + 1) % n
            faces.append((r * n + c, r * n + d, (r + 1) * n + d, (r + 1) * n + c))
    return mesh(name, verts, faces, mat, smooth)


def box(name, size, at, mat, turn=(0, 0, 0), bevel=0.006, taper=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper and v.co.z > 0:
            v.co.x *= taper[0]; v.co.y *= taper[1]
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.45), segments=1, affect="EDGES")
    bm.transform(Matrix.Translation(at) @ Matrix.Rotation(turn[2], 4, "Z") @ Matrix.Rotation(turn[1], 4, "Y") @ Matrix.Rotation(turn[0], 4, "X"))
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for n in ORDER:
        data.materials.append(mats[n])
    for p in data.polygons:
        p.material_index = ORDER.index(mat)
    finish(obj, 40)
    return obj


def tube(name, path, radius, mat, sides=8):
    """A pipe along points. `radius` may be a list, one for each point."""
    path, rows = [Vector(p) for p in path], []
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = way.cross(Vector((0.13, 0.2, 1) if abs(way.z) < 0.9 else (0, 1, 0))).normalized()
        b, r = way.cross(a), radius[i] if isinstance(radius, (list, tuple)) else radius
        rows.append([p + (a * math.cos(t) + b * math.sin(t)) * r for t in (math.tau * k / sides for k in range(sides))])
    obj = grid(name, rows, mat, 50, closed=True)
    return obj


def ball(name, at, size, mat, sides=20, rings=12, turn=0.0, keep=None):
    rows = [[Vector((math.sin(b) * math.cos(a) * size[0], math.sin(b) * math.sin(a) * size[1], math.cos(b) * size[2])) for a in (math.tau * k / sides for k in range(sides))] for b in (math.pi * min(max(r / rings, 0.004), 0.996) for r in range(rings + 1))]
    move = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "X")
    obj = grid(name, [[move @ p for p in row] for row in rows], mat, 60, closed=True)
    if keep:
        cut(obj, lambda c: not keep(c))
    return obj


def cut(obj, drop):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if drop(f.calc_center_median())], context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


# ---------------------------------------------------------------- the body: one sheet over the wheels, the driver and the engine
FRONT, TAIL, SILL = -2.33, 2.22, 0.12


def half_width(y):
    return curve([(-2.33, 0.86), (-1.75, 0.965), (-1.1, 0.975), (-0.35, 0.90), (0.35, 0.90), (1.0, 0.985), (1.75, 0.985), (2.22, 0.93)], y)


def top(x, y):
    """Height of the sheet: nose, fenders, side boxes and the cover of the engine, melted into one."""
    w = half_width(y)
    nose = curve([(-2.33, 0.245), (-1.9, 0.36), (-1.2, 0.52), (-0.5, 0.63), (0.6, 0.64), (1.4, 0.60), (2.22, 0.56)], y) - 0.55 * max(0, x - 0.08) ** 2 * ease(0.1, -0.9, y)
    floor = curve([(-2.33, 0.20), (-1.7, 0.27), (-0.9, 0.40), (-0.4, 0.55), (0.2, 0.585), (1.0, 0.56), (2.22, 0.52)], y)
    z = most(lerp(nose, floor, ease(0.26, 0.46, x)), floor, 0.06)
    for axle, high, back, ahead in ((AXLES[0], 0.755, 1.02, 0.80), (AXLES[1], 0.80, 1.30, 0.92)):
        t = (y - axle) / (back if y > axle else ahead)
        bump = max(0, 1 - t * t) ** 0.85 if abs(t) < 1 else 0
        hill = lerp(0.2, high, bump) - 0.32 * max(0, x - 0.80) ** 1.6
        z = lerp(z, most(z, hill, 0.09), ease(0.42, 0.60, x))
    spine = curve([(0.40, 0.55), (0.56, 1.02), (0.9, 0.985), (1.5, 0.84), (2.22, 0.62)], y)
    z = most(z, spine - 3.2 * x * x - 26 * x ** 4, 0.07) if y > 0.38 else z
    return z - 0.075 * (x / w) ** 14


ROWS, ACROSS, DOWN = 60, 25, 6


def skin(x01, y01):
    """A place on the sheet from two numbers in 0..1: from the middle to the side, from the nose to the tail."""
    y0 = lerp(FRONT, TAIL, y01)
    w = half_width(y0)
    x = w * x01
    y = y0 + 0.30 * x01 ** 3 * (1 - y01) ** 5 - 0.12 * x01 ** 3 * y01 ** 6
    return Vector((x, y, top(x, y0)))


rows = []
for r in range(ROWS + 1):
    y01 = r / ROWS
    row = [skin(math.sin(c / ACROSS * math.pi / 2) ** 0.92 if c else 0, y01) for c in range(ACROSS + 1)]
    edge = row[-1]
    for d in range(1, DOWN + 1):
        t = d / DOWN
        # The side bulges a little, and below the doors it is drawn in, so that the floor stands out.
        waist = 0.10 * ease(-0.95, -0.35, edge.y) * ease(0.95, 0.35, edge.y)
        row.append(Vector((edge.x + 0.018 * math.sin(math.pi * t) - (0.03 + waist) * t * t, edge.y, lerp(edge.z, SILL, t))))
    row.append(Vector((0, row[0].y, SILL)))
    rows.append(row)
body = grid("body", rows, "Paint", 40, closed=True)
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(body.data)
bm.free()


def carve(cutter):
    mod = body.modifiers.new("cut", "BOOLEAN")
    mod.operation, mod.solver, mod.object = "DIFFERENCE", "EXACT", cutter
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier="cut")
    bpy.data.objects.remove(cutter)


for axle in AXLES:
    ring = [(math.cos(a) * 0.392, math.sin(a) * 0.392) for a in (math.tau * k / 34 for k in range(34))]
    drum = grid("drum", [[Vector((x, axle + c, RADIUS + 0.005 + s)) for c, s in ring] for x in (0.638, 1.3)], "Dark", 60, closed=True)
    bm = bmesh.new(); bm.from_mesh(drum.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(drum.data); bm.free()
    carve(drum)
# The opening for the driver: a rounded tub.
tub = []
for z, grow in ((0.24, 0.80), (0.45, 0.94), (0.62, 1.0), (1.3, 1.02)):
    tub.append([Vector((math.copysign(abs(math.cos(a)) ** 0.75, math.cos(a)) * 0.325 * grow, 0.03 + math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a)) * 0.47 * grow, z)) for a in (math.tau * k / 36 for k in range(36))])
tub = grid("tub", tub, "Dark", 60, closed=True)
bm = bmesh.new(); bm.from_mesh(tub.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(tub.data); bm.free()
carve(tub)
cut(body, lambda c: abs(c.x) < 1e-4 or (c.z < SILL + 0.002))
for p in body.data.polygons:  # the tail is a black grille
    if p.normal.y > 0.8 and p.center.y > 2.0:
        p.material_index = ORDER.index("Dark")
finish(body, 38)


def patch(name, xs, ys, mat, lift=0.004, nx=6, ny=8, shape=None):
    """A piece that lies on the sheet. shape(u, v) in 0..1 may leave out its corners."""
    grid_ = []
    for j in range(ny + 1):
        line = []
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            if shape:
                u, v = shape(u, v)
            x01, y01 = lerp(*xs, u), lerp(*ys, v)
            p, e = skin(x01, y01), 0.002
            n = (skin(x01, y01 + e) - p).cross(skin(x01 + e, y01) - p).normalized()
            line.append(p + (n if n.z > 0 else -n) * lift)
        grid_.append(line)
    return grid(name, grid_, mat, 60)


lean = lambda u, v: (u, v + (u - 0.5) * 0.35)
patch("lens", (0.63, 0.90), (0.052, 0.112), "Lens", 0.005, 8, 6, lean)
for i in range(3):
    c = 0.675 + i * 0.075
    patch("led", (c - 0.026, c + 0.026), (0.071 + i * 0.006, 0.094 + i * 0.006), "LampWhite", 0.010, 2, 2)

# ---------------------------------------------------------------- carbon: floor, splitter, fences, wing
under = []
for y, w, z in ((-2.42, 0.80, 0.075), (-2.36, 0.93, 0.075), (-2.0, 0.975, 0.075), (-1.86, 0.985, 0.075), (-1.0, 0.985, 0.075), (-0.7, 0.98, 0.075), (0.8, 0.98, 0.075), (0.95, 0.96, 0.075), (1.72, 0.96, 0.08), (2.05, 0.95, 0.17), (2.32, 0.94, 0.30)):
    under.append((y, w, z))
for side_z, name in ((0, "floor"), (0.022, "floor top")):
    grid(name, [[Vector((w * k / 4, y + (0.0 if y > -2.1 else 0.18 * (k / 4) ** 3), z + side_z)) for k in range(5)] for y, w, z in under], "Carbon", 30)
grid("floor edge", [[Vector((w, y + (0.0 if y > -2.1 else 0.18), z + h)) for h in (0, 0.022)] for y, w, z in under], "Carbon", 30)
grid("floor front", [[Vector((0.80 * k / 4, -2.42 + 0.18 * (k / 4) ** 3, 0.075 + h)) for h in (0, 0.022)] for k in range(5)], "Carbon", 30)
for x in (0.22, 0.46, 0.70):
    box("strake", (0.008, 0.62, 0.15), (x, 2.0, 0.155), "Carbon", (math.radians(16), 0, 0), 0)
for z, d in ((0.33, 0.0), (0.45, 0.05)):  # small wings at the corner of the nose
    box("canard", (0.15, 0.19, 0.010), (0.905, -1.93 + d, z), "Carbon", (math.radians(-14), math.radians(-6), 0), 0.003)
box("sill", (0.05, 1.35, 0.05), (0.945, 0.02, 0.135), "Carbon", bevel=0.012)
box("rail", (0.012, 1.0, 0.16), (0.978, 0.05, 0.17), "Carbon", bevel=0.004)


def wing(name, y, z, chord, angle, half, thick=0.11):
    """Upside down: it presses the car on the road."""
    ring = []
    for k in range(9):
        t = k / 8
        ring.append((t * chord, thick * chord * (0.35 * math.sin(math.pi * t ** 0.6))))
    for k in range(7, 0, -1):
        t = k / 8
        ring.append((t * chord, -thick * chord * (1.25 * math.sin(math.pi * t ** 0.7))))
    c, s = math.cos(angle), math.sin(angle)
    return grid(name, [[Vector((x, y + u * c - v * s, z + u * s + v * c)) for u, v in ring] for x in (0, half * 0.5, half)], "Carbon", 40, closed=True)


wing("wing", 1.90, 1.03, 0.34, math.radians(7), 0.93)
wing("flap", 2.215, 1.085, 0.15, math.radians(28), 0.93)
plate = [(1.84, 0.86), (2.36, 0.86), (2.42, 1.0), (2.40, 1.20), (2.10, 1.20), (1.86, 1.09)]
n = len(plate)
mesh("plate", [Vector((x, y, z)) for x in (0.93, 0.942) for y, z in plate], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], "Paint", 20)
neck = [(1.70, 0.62), (1.86, 0.60), (1.98, 1.00), (2.06, 1.075), (2.00, 1.10), (1.90, 1.07)]
n = len(neck)
mesh("neck", [Vector((x, y, z)) for x in (0.30, 0.316) for y, z in neck], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], "Carbon", 20)
fin = [(0.95, 0.955), (2.16, 0.60), (2.20, 0.93), (1.42, 0.985)]
mesh("fin", [Vector((0.006, y, z)) for y, z in fin] + [Vector((0, y, z)) for y, z in fin], [(0, 1, 2, 3), (3, 2, 6, 7), (2, 1, 5, 6)], "Paint", 20)

# ---------------------------------------------------------------- tail: lamps, rain light, exhaust
box("rear lamp", (0.030, 0.03, 0.17), (0.885, 2.155, 0.475), "LampRed", (math.radians(-6), 0, 0), 0.006)
box("rear lamp low", (0.15, 0.03, 0.026), (0.80, 2.165, 0.40), "LampRed", bevel=0.006)
box("rain light", (0.055, 0.03, 0.10), (0.0275, 2.245, 0.36), "LampRed", bevel=0)
box("rain light frame", (0.075, 0.03, 0.14), (0.0375, 2.235, 0.36), "Carbon", bevel=0)
tube("exhaust", [(0.17, 2.05, 0.50), (0.17, 2.30, 0.51)], 0.045, "Metal", 14)
tube("exhaust in", [(0.17, 2.31, 0.51), (0.17, 2.10, 0.50)], 0.038, "Dark", 14)
box("tail bar", (0.72, 0.02, 0.012), (0.42, 2.225, 0.27), "Metal", bevel=0)

# ---------------------------------------------------------------- around the driver
arc = [(0.0, -0.475), (0.10, -0.47), (0.19, -0.435), (0.265, -0.36), (0.315, -0.24), (0.335, -0.08), (0.34, 0.08)]
glass_ = []
for k, (x, y) in enumerate(arc):
    high = lerp(0.165, 0.045, (k / (len(arc) - 1)) ** 1.5)
    foot = top(x, y) - 0.01
    glass_.append([Vector((x * (1 - 0.10 * t), y + 0.12 * t * (1 - k / 8), foot + high * t)) for t in (0, 0.5, 1)])
grid("screen", glass_, "Glass", 60)
tube("screen edge", [row[2] for row in glass_], 0.006, "Carbon", 5)
hoop = [(0.20, 0.50, 0.60), (0.195, 0.505, 0.84), (0.165, 0.51, 0.99), (0.10, 0.515, 1.075), (0.0, 0.515, 1.10)]
tube("hoop", hoop, 0.024, "Carbon", 8)
ring = [Vector((math.cos(a) * 0.105, 0.485, 0.965 + math.sin(a) * 0.055)) for a in (-math.pi / 2 + math.pi * k / 10 for k in range(11))]
mesh("intake", [Vector((0, 0.485, 0.965))] + ring, [(0, i, i + 1) for i in range(1, 11)], "Dark")
tube("intake edge", ring, 0.012, "Carbon", 6)
tube("mirror arm", [(0.40, -0.40, 0.60), (0.50, -0.42, 0.72)], 0.008, "Carbon", 5)
box("mirror", (0.17, 0.05, 0.075), (0.56, -0.42, 0.75), "Paint", bevel=0.014)
box("mirror glass", (0.145, 0.004, 0.055), (0.56, -0.393, 0.75), "Metal", bevel=0)
tube("aerial", [(0.0, -0.75, 0.60), (0.0, -0.72, 0.80)], 0.004, "Dark", 4)

# The driver: half of him, like the car. Seat, chest, arms on the wheel, helmet with a visor.
box("seat", (0.21, 0.10, 0.52), (0.105, 0.36, 0.60), "Dark", (math.radians(-16), 0, 0), 0.03)
ball("chest", (0, 0.235, 0.60), (0.205, 0.125, 0.225), "Suit", 20, 10, math.radians(-14), lambda c: c.x > -1e-6)
ball("shoulder", (0.175, 0.225, 0.715), (0.085, 0.085, 0.075), "Suit", 12, 8)
tube("arm", [(0.185, 0.215, 0.715), (0.255, 0.06, 0.615), (0.262, 0.02, 0.60), (0.20, -0.14, 0.645), (0.158, -0.215, 0.675)], [0.066, 0.054, 0.050, 0.043, 0.034], "Suit", 10)
ball("glove", (0.150, -0.24, 0.682), (0.036, 0.045, 0.048), "Dark", 10, 7)
box("belt", (0.045, 0.012, 0.34), (0.085, 0.118, 0.64), "Dark", (math.radians(-14), 0, math.radians(0)), 0.003)
ball("helmet", (0, 0.215, 0.90), (0.128, 0.155, 0.142), "Helmet", 24, 14, 0, lambda c: c.x > -1e-6)
ball("visor", (0, 0.207, 0.905), (0.1305, 0.1585, 0.139), "Lens", 32, 20, 0, lambda c: c.x > -1e-6 and c.y < 0.165 and -0.030 < c.z - 0.915 < 0.052)
ball("collar", (0, 0.245, 0.775), (0.135, 0.12, 0.045), "Carbon", 16, 6, 0, lambda c: c.x > -1e-6)
rim = [Vector((math.cos(a) * 0.145, -0.255 + math.sin(a) * 0.03, 0.665 + math.sin(a) * 0.085)) for a in (-math.pi / 2 + math.pi * k / 10 for k in range(11))]
tube("steering", rim, 0.014, "Dark", 6)
box("dash", (0.11, 0.02, 0.07), (0.055, -0.262, 0.668), "Carbon", (math.radians(-18), 0, 0), 0.004)

parts = [o for o in bpy.data.objects if o.type == "MESH"]


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


# ---------------------------------------------------------------- one wheel, its axle along X, the outer side at +X
def lathe(name, profile, mat, sides, smooth=40):
    return grid(name, [[Vector((x, math.cos(a) * r, math.sin(a) * r)) for a in (math.tau * k / sides for k in range(sides))] for x, r in profile], mat, smooth, closed=True)


def wheel(sides, spokes):
    before = set(bpy.data.objects)
    W = 0.145
    lathe("tyre", [(-W + 0.012, 0.236), (-W, 0.262), (-W, 0.300), (-W + 0.014, 0.325), (-W + 0.038, 0.338), (0, 0.3405), (W - 0.038, 0.338), (W - 0.014, 0.325), (W, 0.300), (W, 0.262), (W - 0.012, 0.236)], "Rubber", sides, 50)
    lathe("rim", [(-W + 0.02, 0.236), (W - 0.018, 0.238), (W - 0.010, 0.232), (W - 0.022, 0.224), (0.04, 0.214), (-0.10, 0.212)], "Rim", sides, 40)
    if spokes:
        for k in range(spokes):
            a = math.tau * k / spokes
            for lean_ in (-0.13, 0.13):
                p0, p1 = Vector((0.100, math.cos(a) * 0.045, math.sin(a) * 0.045)), Vector((0.118, math.cos(a + lean_) * 0.226, math.sin(a + lean_) * 0.226))
                way, wide = (p1 - p0).normalized(), Vector((0, -math.sin(a), math.cos(a)))
                v = [p0 - wide * 0.016, p0 + wide * 0.016, p1 - wide * 0.010, p1 + wide * 0.010]
                mesh("spoke", v + [q - Vector((0.035, 0, 0)) for q in v], [(0, 1, 3, 2), (0, 2, 6, 4), (1, 5, 7, 3)], "Rim", 20)
        lathe("hub", [(0.06, 0.055), (0.112, 0.05), (0.118, 0.03), (0.135, 0.026), (0.137, 0.004)], "Metal", 12, 30)
        lathe("disc", [(-0.01, 0.07), (-0.01, 0.185), (0.018, 0.185), (0.018, 0.07)], "Metal", 28, 30)
        cal = box("caliper", (0.075, 0.09, 0.13), (0.005, 0.165, 0.02), "Paint", bevel=0.012)
    else:
        lathe("cover", [(0.10, 0.238), (0.10, 0.004)], "Rim", sides, 30)
    lathe("inside", [(-0.07, 0.232), (-0.07, 0.004)], "Dark", 12, 30)
    return join("wheel", [o for o in bpy.data.objects if o not in before])


# ---------------------------------------------------------------- far away: the same sheet with few faces, and only what shows in the outline
def few(obj, share):
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.collection.objects.link(copy)
    mod = copy.modifiers.new("few", "DECIMATE")
    mod.ratio = share
    bpy.context.view_layer.objects.active = copy
    bpy.ops.object.modifier_apply(modifier="few")
    for p in copy.data.polygons:
        p.use_smooth = True
    copy.data.set_sharp_from_angle(angle=math.radians(50))
    return copy


keep = {"body": 0.13, "wing": 0.6, "flap": 0.5, "plate": 1, "floor top": 1, "floor edge": 1, "helmet": 0.2, "visor": 0.2, "chest": 0.25, "arm": 0.35, "hoop": 0.4, "rear lamp": 0.25, "rear lamp low": 0.25, "rain light": 1, "lens": 0.2, "led": 1, "neck": 1, "fin": 1}
far = [few(o, keep[o.name.split(".")[0]]) for o in parts if o.name.split(".")[0] in keep]
for axle in AXLES:
    w = wheel(14, 0)
    w.data.transform(Matrix.Translation((TRACK, axle, RADIUS)))
    far.append(w)
far = join("far", far)
near = join("near", parts)
one = wheel(30, 7)
one.location = (3, 0, RADIUS)
for obj in (near, far, one):  # leave out materials that a part does not use
    used = {p.material_index for p in obj.data.polygons}
    for i in reversed(range(len(obj.data.materials))):
        if i not in used:
            obj.active_material_index = i
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.material_slot_remove()
    print(obj.name, len(obj.data.vertices), "points", sum(len(p.vertices) - 2 for p in obj.data.polygons), "triangles")

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True, export_texcoords=False, export_animations=False, export_materials="EXPORT")
