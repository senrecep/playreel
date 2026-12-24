"""Simple shapes that stop a player, made from a model, and the check that nothing solid lets the player through.

blender -b --factory-startup --python-exit-code 1 -P collide.py -- pile.glb pile.collide.json [--low 0.4] [--high 1.8] [--max 24]
blender ... -P collide.py -- pile.glb pile.collide.json --check      only checks a file that exists, also one that you wrote by hand

It looks at what stands between --low, the step that a player climbs, and --high, the head, in metres above the origin of the model.
The file holds metres and radians in the axes of the GLB (Y up), so three.js can use the numbers as they are:
    {"type": "box", "centre": [x, y, z], "size": [x, y, z], "turn": rotation.y}
    {"type": "cylinder", "centre": [x, y, z], "radius": r, "height": h}
    {"type": "hull", "bottom": y, "top": y, "points": [[x, z], ...]}      an upright prism with a convex outline
Prints one line that starts with COLLIDE. "passes" names solid places that no shape covers, and then the script ends with 1.
"blocks" names open places that a shape closes: an invisible wall.
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("glb")
parser.add_argument("json")
parser.add_argument("--check", action="store_true")
parser.add_argument("--low", type=float, default=0.4)
parser.add_argument("--high", type=float, default=1.8)
parser.add_argument("--max", type=int, default=24, help="how many shapes")
parser.add_argument("--slack", type=float, default=0.1, help="metres that the model may stick out of its shapes")
parser.add_argument("--gap", type=float, default=0.6, help="metres. Open corners smaller than a quarter of its square may be closed")
parser.add_argument("--cell", type=float, default=0.1, help="raise it for something larger than about 150 m")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
CELL = args.cell

# ---- the surface as points -------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
extra = {o for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.all_objects}
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o not in extra]
if not meshes:
    raise SystemExit("The GLB holds no mesh.")
depsgraph = bpy.context.evaluated_depsgraph_get()
corners, owner = [], []
for k, obj in enumerate(meshes):
    mesh = obj.evaluated_get(depsgraph).data
    mesh.calc_loop_triangles()
    p = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", p)
    index = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", index)
    world = np.array(obj.matrix_world)
    p = p.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
    corners.append(p[index].reshape(-1, 3, 3))
    owner.append(np.full(len(index) // 3, k))
corners, owner = np.concatenate(corners), np.concatenate(owner)
longest = np.linalg.norm(corners - np.roll(corners, 1, axis=1), axis=2).max(1)
steps = np.maximum(1, np.ceil(longest / (CELL / 2))).astype(int)
dots, dot_owner = [], []
for n in np.unique(steps):
    i, j = (a.ravel() for a in np.meshgrid(np.arange(n + 1), np.arange(n + 1)))
    i, j = i[i + j <= n] / n, j[i + j <= n] / n
    weight = np.stack([1 - i - j, i, j], 1)
    chosen = steps == n
    dots.append(np.einsum("dc,tcx->tdx", weight, corners[chosen]).reshape(-1, 3).astype(np.float32))
    dot_owner.append(np.repeat(owner[chosen], len(weight)))
dots, dot_owner = np.concatenate(dots), np.concatenate(dot_owner)
band = (dots[:, 2] >= args.low) & (dots[:, 2] <= args.high)
if not band.any():
    raise SystemExit(f"Nothing of the model stands between {args.low} and {args.high} m. Check its size and its origin with inspect_glb.py.")
wall, wall_owner = dots[band], dot_owner[band]

# ---- the ground plan: what can be reached from outside --------------------------------------------------------------------
origin = wall[:, :2].min(0) - 3 * CELL
shape = tuple(np.ceil((np.ptp(wall[:, :2], axis=0) + 6 * CELL) / CELL).astype(int) + 1)
if shape[0] * shape[1] > 3e7:
    raise SystemExit("The model is too large for this cell size: raise --cell.")


def cell_of(p):
    return tuple(np.floor((p[:, :2] - origin) / CELL).astype(int).T)


def centre_of(cells):
    return (np.asarray(cells) + 0.5) * CELL + origin


def wider(mask, cells):
    for _ in range(cells):
        grown = np.pad(mask, 1)
        mask = (grown[1:-1, 1:-1] | grown[:-2, 1:-1] | grown[2:, 1:-1] | grown[1:-1, :-2] | grown[1:-1, 2:])
    return mask


def spread(allowed, starts, diagonal):
    """The cells that hang together with the first one."""
    around = [(1, 0), (-1, 0), (0, 1), (0, -1)] + ([(1, 1), (1, -1), (-1, 1), (-1, -1)] if diagonal else [])
    found, todo = [starts], [starts]
    allowed[starts] = False
    while todo:
        x, y = todo.pop()
        for a, b in around:
            c = x + a, y + b
            if 0 <= c[0] < allowed.shape[0] and 0 <= c[1] < allowed.shape[1] and allowed[c]:
                allowed[c] = False
                found.append(c)
                todo.append(c)
    return np.array(found)


def groups(mask):
    left = mask.copy()
    for start in np.argwhere(mask):
        if left[tuple(start)]:
            yield spread(left, tuple(start), True)


skin = np.zeros(shape, bool)
skin[cell_of(wall)] = True
outside = np.zeros(shape, bool)
outside[tuple(spread(~skin, (0, 0), False).T)] = True
solid = ~outside
allowed = wider(solid, max(1, round(args.slack / CELL)))

# ---- shapes ------------------------------------------------------------------------------------------------------------------
TURNS = np.linspace(0, 2 * math.pi, 64, endpoint=False)
WAYS = np.stack([np.cos(TURNS), np.sin(TURNS)], 1)


def hull(p):
    """The outline, from the farthest point in each of 64 directions."""
    order = [int(i) for i in np.argmax(p @ WAYS.T, axis=0)]
    return p[[i for k, i in enumerate(order) if i != order[k - 1]] or order[:1]]


def area(h):
    x, y = h.T
    return abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2


def within(p, h, more=0.0):
    """Which points lie in a convex outline that runs against the clock."""
    if len(h) < 3:
        return np.linalg.norm(p - h.mean(0), axis=1) <= np.linalg.norm(h - h.mean(0), axis=1).max() + more
    good = np.ones(len(p), bool)
    for a, b in zip(h, np.roll(h, -1, axis=0)):
        way = (b - a) / (np.linalg.norm(b - a) + 1e-9)
        good &= (p[:, 1] - a[1]) * way[0] - (p[:, 0] - a[0]) * way[1] >= -more
    return good


def closed(h):
    """Open cells that this outline would close."""
    low, high = (np.floor((x - origin) / CELL).astype(int) for x in (h.min(0), h.max(0)))
    cells = np.stack([a.ravel() for a in np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1), indexing="ij")], 1)
    cells = cells[~allowed[tuple(cells.T)]]
    return int(within(centre_of(cells), h).sum()) if len(cells) else 0


def cut(p):
    """The straight cut that leaves the least empty room in the two halves."""
    few = p[::max(1, len(p) // 4000)]
    best = None
    for turn in np.linspace(0, math.pi, 8, endpoint=False):
        along = few @ (math.cos(turn), math.sin(turn))
        for at in np.linspace(along.min(), along.max(), 11)[1:-1]:
            left = along < at
            if left.any() and not left.all():
                cost = area(hull(few[left])) + area(hull(few[~left]))
                if best is None or cost < best[0]:
                    best = cost, turn, at
    left = p @ (math.cos(best[1]), math.sin(best[1])) < best[2]
    return p[left], p[~left]


def fit(p):
    h = hull(p)
    foot = within(dots[:, :2], h, 0.02)
    heights = np.sort(dots[foot, 2])
    bottom = min(0.0, float(heights[0]))
    top = float(heights[heights <= args.high].max())  # and on to where the part ends, but not to a roof that hangs over it
    above = heights[heights >= top]
    jump = np.flatnonzero(np.diff(above) > 0.3)
    top = float(above[jump[0]] if len(jump) else above[-1])
    tall, middle = top - bottom, (top + bottom) / 2
    full = area(h)
    # the smallest circle, found by walking towards the farthest point
    c = h.mean(0)
    for i in range(300):
        c = c + (h[np.argmax(np.linalg.norm(h - c, axis=1))] - c) / (i + 2)
    r = max(CELL / 4, float(np.linalg.norm(h - c, axis=1).max()))
    if math.pi * r * r * 0.88 <= full or r <= CELL / 2:
        return {"type": "cylinder", "centre": [c[0], middle, -c[1]], "radius": r, "height": tall}
    best = None
    for a, b in zip(h, np.roll(h, -1, axis=0)):
        turn = math.atan2(b[1] - a[1], b[0] - a[0])
        q = h @ np.array([[math.cos(turn), -math.sin(turn)], [math.sin(turn), math.cos(turn)]])
        size = np.maximum(np.ptp(q, axis=0), CELL / 4)
        if best is None or size.prod() < best[0]:
            best = float(size.prod()), turn, size, (q.min(0) + q.max(0)) / 2
    room, turn, size, m = best
    if room * 0.88 <= full or min(size) <= CELL:
        x, y = m[0] * math.cos(turn) - m[1] * math.sin(turn), m[0] * math.sin(turn) + m[1] * math.cos(turn)
        return {"type": "box", "centre": [x, middle, -y], "size": [size[0], tall, size[1]], "turn": turn}
    # leave out corners that stick out less than 3 cm
    h = list(h)
    while len(h) > 4:
        out = [abs(np.linalg.det([h[i - 1] - h[i - len(h) + 1], h[i] - h[i - len(h) + 1]])) / (np.linalg.norm(h[i - 1] - h[i - len(h) + 1]) + 1e-9) for i in range(len(h))]
        if min(out) > 0.03:
            break
        h.pop(int(np.argmin(out)))
    return {"type": "hull", "bottom": bottom, "top": top, "points": [[q[0], -q[1]] for q in h]}


def tidy(value):
    if isinstance(value, dict):
        return {k: tidy(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [tidy(v) for v in value]
    return round(float(value), 3) if isinstance(value, (float, np.floating)) else value


warnings = []
if not args.check:
    number = np.zeros(shape, np.int32)
    parts = list(groups(solid))
    for k, cells in enumerate(parts):
        number[tuple(cells.T)] = k
    if len(parts) > args.max:
        warnings.append(f"{len(parts)} separate parts stand here, more than --max {args.max}: join small ones by hand or raise --low")
    of = number[cell_of(wall)]
    order = np.argsort(of, kind="stable")
    skins = np.split(wall[order, :2].astype(float), np.cumsum(np.bincount(of, minlength=len(parts)))[:-1])
    pieces = []
    for cells, p in zip(parts, skins):
        inner = cells[~skin[tuple(cells.T)]]  # the inside, so that a cut through a thick rock leaves two whole halves
        p = np.concatenate([p, centre_of(inner)]) if len(inner) else p
        pieces.append([closed(hull(p)), p])
    while len(pieces) < args.max:
        pieces.sort(key=lambda x: x[0])
        empty, p = pieces[-1]
        if empty * CELL * CELL < args.gap ** 2 / 4:
            break
        pieces[-1:] = [[closed(hull(half)), half] for half in cut(p)]
    shapes = tidy([fit(p) for _, p in pieces])
    os.makedirs(os.path.dirname(os.path.abspath(args.json)), exist_ok=True)
    with open(args.json, "w", encoding="utf-8", newline="\n") as file:
        file.write('{\n  "model": %s,\n  "shapes": [\n    %s\n  ]\n}\n' % (json.dumps(os.path.basename(args.glb)), ",\n    ".join(map(json.dumps, shapes))))

# ---- the check reads the file again, and knows nothing about how it was made -----------------------------------------------------
with open(args.json, encoding="utf-8") as file:
    shapes = json.load(file)["shapes"]


def covered(p, shape, more):
    """p: x, y, z with Z up. more: metres that are added on all sides."""
    q = np.stack([p[:, 0], -p[:, 1]], 1)
    if shape["type"] == "hull":
        h = np.array(shape["points"], float)
        x, y = h.T
        if np.dot(x, np.roll(y, -1)) < np.dot(y, np.roll(x, -1)):
            h = h[::-1]
        return within(q, h, more) & (p[:, 2] >= shape["bottom"] - more) & (p[:, 2] <= shape["top"] + more)
    x, y, z = shape["centre"]
    q = q - (x, z)
    if shape["type"] == "cylinder":
        return (np.linalg.norm(q, axis=1) <= shape["radius"] + more) & (abs(p[:, 2] - y) <= shape["height"] / 2 + more)
    c, s = math.cos(shape.get("turn", 0)), math.sin(shape.get("turn", 0))
    w, h, d = shape["size"]
    return (abs(q[:, 0] * c - q[:, 1] * s) <= w / 2 + more) & (abs(q[:, 0] * s + q[:, 1] * c) <= d / 2 + more) & (abs(p[:, 2] - y) <= h / 2 + more)


def place(cells, points):
    low, high = points.min(0), points.max(0)
    x, y, z = (low + high) / 2
    return {"at": tidy([x, z, -y]), "size": tidy([high[0] - low[0], high[2] - low[2], high[1] - low[1]])}


# Only what a player can touch from outside: rooms without a door do not count.
open_side = wider(outside, 1)[cell_of(wall)]
bare = open_side.copy()
for one in shapes:
    bare[bare] = ~covered(wall[bare], one, args.slack)
holes = np.zeros(shape, bool)
holes[cell_of(wall[bare])] = True
passes = []
for cells in groups(holes):
    mask = np.zeros(shape, bool)
    mask[tuple(cells.T)] = True
    here = bare & mask[cell_of(wall)]
    found = {"part": meshes[np.bincount(wall_owner[here]).argmax()].name, **place(cells, wall[here])}
    if max(found["size"]) >= 0.1:
        passes.append(found)
passes.sort(key=lambda f: -max(f["size"]))

free = np.argwhere(~allowed)
flat = centre_of(free)
flat = np.concatenate([flat, np.full((len(flat), 1), (args.low + args.high) / 2)], 1)
shut = np.zeros(len(flat), bool)
for one in shapes:
    shut |= covered(flat, one, 0)
walls = np.zeros(shape, bool)
walls[tuple(free[shut].T)] = True
blocks = [{"at": tidy([c[0], 0.0, -c[1]]), "m2": round(len(g) * CELL * CELL, 2)} for g in groups(walls) if len(g) * CELL * CELL >= args.gap ** 2 / 4 for c in [centre_of(g).mean(0)]]
blocks.sort(key=lambda b: -b["m2"])

kinds = [s["type"] for s in shapes]
print("COLLIDE", json.dumps({
    "ok": not passes, "shapes": {k: kinds.count(k) for k in sorted(set(kinds))}, "covered": round(1 - float(bare.sum() / max(1, open_side.sum())), 3),
    "passes": passes[:12], "more_passes": max(0, len(passes) - 12), "blocks": blocks[:12], "warnings": warnings,
}))
sys.stdout.flush()
if passes:
    raise SystemExit(f"{len(passes)} solid places would let a player through")
