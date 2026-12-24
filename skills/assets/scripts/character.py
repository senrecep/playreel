"""Put a downloaded body and downloaded motion together: one GLB with named clips, a report, and a picture of every clip.
Works for people, dwarfs, giants, animals, monsters and robots, as long as the model has a skeleton.

blender -b --factory-startup --python-exit-code 1 -P character.py -- --body body.glb -o hero.glb --sheet shots/hero.png
    [--add hair.gltf coat.gltf ...]    more skinned parts made for the same skeleton
    [--clips motion.glb "walks/*.fbx"] files with motion; without it, the clips inside the body file
    [--take "Idle_Loop=idle,Walk_Loop=walk,talk_01=talk@2-8"]  old name=new name@from-to in seconds; without it, all clips
    [--shape dwarf]                    dwarf, giant or your own: "legs=0.6,arms=0.8,torso=0.9,head=1.2,width=1.3,hands=1.2,feet=1.2"
    [--height 1.35]                    in metres, to the top of the head or hat
    [--tint "MI_Hair*=#4a3222"]        material name=colour; multiplies the texture
    [--drop "2H_Staff,Mug*"]           parts to leave out
    [--only "Body=Head+neck_01"]       of the part Body keep what moves with these bones: for clothes that replace the rest,
                                       or for first-person arms: "sm002*=Bip01 L UpperArm+Bip01 R UpperArm"
    [--morphs "*Blink*,AA_VI_*"]       face shapes to keep; without it, all
    [--turn 90]                        degrees, when the model does not face you in the sheet     [--texture-size 1024]
    [--speed "walk=1.4,run=4.5"]       metres per second in the game; warns when the feet of the clip are more than 10 percent off

An FBX clip is called by its file name. Same bone names: the motion is copied; this is the way for animals. Other bone names:
it is retargeted. That works between two humans, and the skeleton in the clip file has to rest in a T-pose or an A-pose.
A clip that walks through the world is held in place. Prints one line that starts with CHARACTER. Speeds are in m/s: play a
walk at (your speed / ground_speed).
"""
import argparse
import fnmatch
import glob
import json
import math
import os
import re
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

FPS = 30
SHAPES = {
    "dwarf": dict(legs=0.62, arms=0.78, torso=0.92, head=1.22, width=1.28, hands=1.2, feet=1.05),
    "giant": dict(legs=1.0, arms=1.08, torso=1.05, head=0.8, width=1.18, hands=1.15, feet=1.1),
}
parser = argparse.ArgumentParser()
parser.add_argument("--body", required=True)
parser.add_argument("--add", nargs="*", default=[])
parser.add_argument("--clips", nargs="*", default=[])
for text in ("take", "shape", "tint", "drop", "only", "morphs", "sheet", "speed"):
    parser.add_argument("--" + text, default="")
parser.add_argument("--height", type=float, default=0)
parser.add_argument("--turn", type=float, default=0)
parser.add_argument("--texture-size", type=int, default=1024)
parser.add_argument("-o", "--out", required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])


def items(text):
    """'a=1, b=2, c' -> [('a', '1'), ('b', '2'), ('c', '')]"""
    return [tuple(x.strip() for x in t.partition("=")[::2]) for t in text.split(",") if t.strip()]


take = {}
for old, new in items(args.take):
    new, _, span = (new or old).partition("@")
    take[old] = (new or old, [float(x) for x in span.split("-")] if span else None)
drop = [d for d, _ in items(args.drop)]
shape = {}
for key, value in items(args.shape):
    if value and key in SHAPES["dwarf"]:
        shape[key] = float(value)
    elif key in SHAPES and not value:
        shape.update(SHAPES[key])
    else:
        raise SystemExit(f"--shape does not know {key!r}. Presets: {list(SHAPES)}. Values: {list(SHAPES['dwarf'])}")
args.clips = [f for c in args.clips for f in (sorted(glob.glob(c)) or [c])]
warnings = []


# ---- names -> roles -------------------------------------------------------------------------------------------------
ROLES = {
    "hips": "hips hip pelvis", "neck": "neck neck01 neck1", "head": "head", "shoulder": "shoulder clavicle collar",
    "upperarm": "upperarm arm uparm", "lowerarm": "lowerarm forearm", "hand": "hand", "upperleg": "upperleg thigh upleg",
    "lowerleg": "lowerleg calf leg shin", "foot": "foot ankle", "toes": "toes toe toebase toe0 ball ball01",
}
ROLE = {alias: role for role, aliases in ROLES.items() for alias in aliases.split()}
FINGERS = ["thumb", "index", "middle", "ring", "pinky"]


def role_of(name):
    """'mixamorig:LeftForeArm', 'lowerarm_l', 'Bip01 L Forearm' and 'DEF-forearm.L' all give ('lowerarm', 'l')."""
    n = re.sub(r"^(mixamorig\d*[:_]?|bip0?01[ _]|def-|valvebiped\.bip01_)", "", name, flags=re.I)
    n = re.sub(r"([a-z])([A-Z])", r"\1_\2", n).lower()
    side = re.search(r"(^|[ _.\-])(left|right|l|r)($|[ _.\-])", n)
    if side:
        n = n[: side.start()] + " " + n[side.end():]
    key = re.sub(r"[ _.\-]", "", n)
    s = side.group(2)[0] if side else ""
    if key in ROLE:
        return (ROLE[key], s)
    f = re.fullmatch(r"(?:hand)?(thumb|index|middle|ring|pinky|little)(?:finger|proximal)?0?([123])", key)
    if f:
        return (f"{f[1].replace('little', 'pinky')}{f[2]}", s)
    f = re.fullmatch(r"finger([0-4])([12]?)", key)  # 3ds Max Biped
    return (f"{FINGERS[int(f[1])]}{int(f[2] or 0) + 1}", s) if f else None


def roles(arm):
    found = {}
    for bone in arm.data.bones:
        role = role_of(bone.name)
        if role and role not in found:
            found[role] = bone.name
    top = arm.data.bones.get(found.get(("neck", ""), "")) or arm.data.bones.get(found.get(("head", ""), ""))
    spine, bone = [], top.parent if top else None
    while bone and bone.name != found.get(("hips", "")):
        spine.insert(0, bone.name)
        bone = bone.parent
    return found, spine


# ---- loading --------------------------------------------------------------------------------------------------------
def load(path):
    """Import a file. Gives its armature, meshes, clips and frame rate."""
    before, old_actions = set(bpy.data.objects), set(bpy.data.actions)
    bpy.context.scene.render.fps = FPS
    path = os.path.abspath(path)
    if path.lower().endswith(".fbx"):
        bpy.ops.wm.fbx_import(filepath=path)
    else:
        bpy.ops.import_scene.gltf(filepath=path)
    fps, bpy.context.scene.render.fps = bpy.context.scene.render.fps, FPS
    new = [o for o in bpy.data.objects if o not in before]
    # The glTF importer adds a small sphere that only draws the bones. It is not part of the model.
    shapes = {b.custom_shape for o in new if o.type == "ARMATURE" for b in o.pose.bones if b.custom_shape}
    arms = sorted((o for o in new if o.type == "ARMATURE"), key=lambda o: len(o.data.bones))
    if not arms:
        raise SystemExit(f"{os.path.basename(path)} holds no skeleton. Pick a rigged model.")
    stem = re.sub(r"(\.max)?\.\w+$", "", os.path.basename(path))
    actions = [a for a in bpy.data.actions if a not in old_actions]
    dull = r"take ?0*1|.*mixamo\.com.*|armature.*|action|anim(ation)?|animation_?0"
    names = {}
    for a in actions:
        name = re.sub(r"\.\d{3}$", "", a.name)
        names[a] = stem if len(actions) == 1 and (path.lower().endswith(".fbx") or re.fullmatch(dull, name, re.I)) else name
    return {"arm": arms[-1], "meshes": [o for o in new if o.type == "MESH" and o not in shapes], "new": new,
            "shapes": shapes, "clips": names, "fps": fps, "folder": os.path.dirname(path), "file": os.path.basename(path)}


def find_textures(folder):
    """FBX files keep the author's own disk paths. Look for the same file name near the model."""
    near = {}
    for base in (folder, os.path.join(folder, "..", "Textures"), os.path.join(folder, "Textures"), os.path.join(folder, "textures")):
        if os.path.isdir(base):
            near.update({f.lower(): os.path.join(base, f) for f in os.listdir(base)})
    for image in bpy.data.images:
        name = re.split(r"[\\/]", image.filepath)[-1].lower()
        if not image.size[0] and name in near:
            image.filepath = near[name]
            image.reload()


def use(ob, action):
    if not action and not ob.animation_data:
        return
    ob.animation_data_create()
    ob.animation_data.action = action
    if action:
        ob.animation_data.action_slot = ob.animation_data.action_suitable_slots[0]


def world(arm, bone):
    return arm.matrix_world @ arm.data.bones[bone].matrix_local


def points(meshes):
    """Every vertex in world space, posed as it is now."""
    deps, out = bpy.context.evaluated_depsgraph_get(), []
    for o in meshes:
        data = o.evaluated_get(deps)
        co = np.empty(len(data.data.vertices) * 3, "f")
        data.data.vertices.foreach_get("co", co)
        m = np.array(data.matrix_world)
        out.append(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
    return np.concatenate(out)


def front(arm, found, meshes=()):
    """Where it looks, flat on the floor: the way the toes point, or for an animal from the middle to the head."""
    v = Vector()
    for s in "lr":
        if ("foot", s) in found and ("toes", s) in found:
            v += world(arm, found["toes", s]).translation - world(arm, found["foot", s]).translation
    if v.length < 1e-4 and meshes and ("head", "") in found:
        p = points(meshes)
        low, high = p.min(0), p.max(0)
        v = world(arm, found["head", ""]).translation - Vector((low + high) / 2)
        v.z = 0
        if v.length < 0.2 * max(high - low):
            v = Vector()
    v.z = 0
    return v.normalized() if v.length > 1e-4 else Vector((0, -1, 0))


def leg_length(arm, found):
    p = [world(arm, found[r, "l"]).translation for r in ("upperleg", "lowerleg", "foot")]
    return (p[1] - p[0]).length + (p[2] - p[1]).length


def missing_joints(found):
    return [r for r in ("hips", "head") if (r, "") not in found] + [
        f"{r}.{s}" for r in ("upperarm", "lowerarm", "upperleg", "lowerleg", "foot") for s in "lr" if (r, s) not in found]


LIMB = (("upperarm", "lowerarm"), ("lowerarm", "hand"), ("upperleg", "lowerleg"), ("lowerleg", "foot"), ("foot", "toes"))


def reshape():
    """Change the proportions in the rest pose: move every joint, and let each vertex follow its bones."""
    v = {key: shape.get(key, 1) for key in SHAPES["dwarf"]}
    role = {n: r for r, n in found.items()}
    nxt = {found[a, s]: found[b, s] for a, b in LIMB for s in "lr" if (a, s) in found and (b, s) in found}
    to_arm = arm.matrix_world.to_3x3().inverted()
    up = (to_arm @ Vector((0, 0, 1))).normalized()
    linear, place = {}, {}

    def along(d, length, width):
        d = np.array(d.normalized())
        return width * np.eye(3) + (length - width) * np.outer(d, d)

    for bone in arm.data.bones:  # parents come first
        kind = role.get(bone.name, ("", ""))[0]
        head = np.array(bone.head_local)
        to_next = arm.data.bones[nxt[bone.name]].head_local - bone.head_local if bone.name in nxt else None
        if kind in ("upperarm", "lowerarm", "upperleg", "lowerleg") and to_next:
            m = along(to_next, v["arms" if "arm" in kind else "legs"], v["width"])
        elif kind in ("head", "hand", "foot"):
            m = np.eye(3) * v[kind if kind == "head" else {"hand": "hands", "foot": "feet"}[kind]]
        elif kind == "hips" or bone.name in spine or not bone.parent:
            m = along(up, v["torso"], v["width"])
        elif kind == "shoulder":
            m = np.eye(3) * v["width"]
        elif kind == "neck":
            m = along(up, v["torso"], (v["width"] + v["head"]) / 2)
        else:  # fingers, toes, eyes, twist bones, cloth
            m = linear[bone.parent.name]
        linear[bone.name] = m
        up_one = bone.parent and bone.parent.name
        place[bone.name] = place[up_one] + linear[up_one] @ (head - np.array(bone.parent.head_local)) if up_one else head
    names = [b.name for b in arm.data.bones]
    L = np.array([linear[n] for n in names])
    T = np.array([place[n] - linear[n] @ np.array(arm.data.bones[n].head_local) for n in names])
    for o in meshes:
        slot = {g.index: names.index(g.name) for g in o.vertex_groups if g.name in linear}
        W = np.zeros((len(o.data.vertices), len(names)))
        for i, vertex in enumerate(o.data.vertices):
            for g in vertex.groups:
                if g.group in slot:
                    W[i, slot[g.group]] += g.weight
        if o.parent_type == "BONE" and o.parent_bone in linear:
            W[:, names.index(o.parent_bone)] = 1
        W[W.sum(1) == 0, 0] = 1
        W /= W.sum(1, keepdims=True)
        A, b = np.einsum("vb,bij->vij", W, L), W @ T
        to = np.array(arm.matrix_world.inverted() @ o.matrix_world)
        back = np.linalg.inv(to)
        for data in [key.data for key in o.data.shape_keys.key_blocks] if o.data.shape_keys else [o.data.vertices]:
            co = np.empty(len(data) * 3, "f")
            data.foreach_get("co", co)
            p = co.reshape(-1, 3) @ to[:3, :3].T + to[:3, 3]
            p = np.einsum("vij,vj->vi", A, p) + b
            data.foreach_set("co", (p @ back[:3, :3].T + back[:3, 3]).astype("f").ravel())
        if o.data.shape_keys:
            co = np.empty(len(o.data.vertices) * 3, "f")
            o.data.shape_keys.reference_key.data.foreach_get("co", co)
            o.data.vertices.foreach_set("co", co)
        o.data.update()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bone in arm.data.edit_bones:
        bone.use_connect = False
    moved = {}
    for bone in arm.data.edit_bones:
        m, length = bone.matrix.copy(), bone.length
        m.translation = Vector(place[bone.name])
        moved[bone.name] = (m, length * float(np.linalg.norm(linear[bone.name] @ np.array(bone.vector.normalized()))))
    for bone in arm.data.edit_bones:
        m, length = moved[bone.name]
        bone.matrix, bone.length = m, length
        bone.matrix = m
    bpy.ops.object.mode_set(mode="OBJECT")


# ---- the body -------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
body = load(args.body)
arm, meshes = body["arm"], body["meshes"]
for path in args.add:
    part = load(path)
    for mesh in part["meshes"]:
        used = [g.name for g in mesh.vertex_groups if g.name in arm.data.bones and g.name in part["arm"].data.bones]
        weights = {g.group for v in mesh.data.vertices for g in v.groups if g.weight > 0.01}
        used = [n for n in used if mesh.vertex_groups[n].index in weights]
        if not used:
            raise SystemExit(f"{os.path.basename(path)} is made for another skeleton: no bone it uses is in the body.")
        gap = max((world(arm, n).translation - world(part["arm"], n).translation).length for n in used)
        if gap > 0.05:
            warnings.append(f"{mesh.name} was made for another body: a bone sits {gap * 100:.0f} cm away")
        for m in mesh.modifiers:
            if m.type == "ARMATURE":
                m.object = arm
        keep = mesh.matrix_world.copy()
        mesh.parent, mesh.matrix_world = arm, keep
        meshes.append(mesh)
    for o in part["new"]:
        if o not in part["meshes"] and o not in part["shapes"]:
            bpy.data.objects.remove(o)
find_textures(body["folder"])
for mesh in list(meshes):
    if any(fnmatch.fnmatch(mesh.name, d) for d in drop):
        meshes.remove(mesh)
        bpy.data.objects.remove(mesh)
if not meshes:
    raise SystemExit("No mesh is left. Check --drop.")
if args.morphs:
    for o in meshes:
        for key in list(o.data.shape_keys.key_blocks)[1:] if o.data.shape_keys else []:
            if not any(fnmatch.fnmatch(key.name, m) for m, _ in items(args.morphs)):
                o.shape_key_remove(key)
        if o.data.shape_keys and len(o.data.shape_keys.key_blocks) == 1:
            o.shape_key_clear()
for bone in arm.pose.bones:
    bone.matrix_basis.identity()
use(arm, None)
bpy.context.view_layer.update()
found, spine = roles(arm)
missing = missing_joints(found)
if shape and missing:
    raise SystemExit(f"--shape needs a human skeleton. Not recognised: {missing}. The bones are {[b.name for b in arm.data.bones][:40]}")
off = front(arm, found, meshes).angle(Vector((0, -1, 0)))
if not args.clips and body["clips"] and (shape or args.height or args.turn or off > 0.35):
    args.clips = [args.body]  # its own motion has to go through the same change
if args.clips:
    arm.animation_data_clear()
    for a in body["clips"]:
        bpy.data.actions.remove(a)
if args.clips or not body["clips"]:
    # Make the body stand at the origin in metres, facing -Y, with nothing left in the object transform.
    turn = Matrix.Rotation(math.radians(args.turn), 4, "Z") @ front(arm, found, meshes).rotation_difference(Vector((0, -1, 0))).to_matrix().to_4x4()
    if shape:
        reshape()
        bpy.context.view_layer.update()
    p = points(meshes)
    tall = float(np.ptp(p[:, 2]))
    size = args.height / tall if args.height else 1
    if not args.height and not 0.2 < tall < 2.3:
        warnings.append(f"the body is {tall:.2f} m tall: give --height if that is wrong")
    for o in [arm] + meshes:
        if o is arm or o.parent is not arm:
            o.matrix_world = Matrix.Scale(size, 4) @ turn @ o.matrix_world
    bpy.context.view_layer.update()
    lift = Matrix.Translation((0, 0, -float(points(meshes)[:, 2].min()))) if shape or args.height else Matrix()
    arm.matrix_world = lift @ arm.matrix_world
    for o in meshes:
        if o.parent is not arm:
            o.matrix_world = lift @ o.matrix_world
    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm] + meshes:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# After the height, which is that of the whole body.
for name, bones in items(args.only):
    chosen = [o for o in meshes if fnmatch.fnmatch(o.name, name)]
    keep = {c.name for b in bones.split("+") if b in arm.data.bones for c in [arm.data.bones[b], *arm.data.bones[b].children_recursive]}
    if not chosen or not keep:
        raise SystemExit(f"--only {name}={bones}: parts are {[o.name for o in meshes]}, bones are {[b.name for b in arm.data.bones][:40]}")
    for o in chosen:
        groups = {g.index for g in o.vertex_groups if g.name in keep}
        cut = bmesh.new()
        cut.from_mesh(o.data)
        layer = cut.verts.layers.deform.active
        gone = [v for v in cut.verts if sum(w for g, w in v[layer].items() if g in groups) < 0.5 * sum(v[layer].values())]
        bmesh.ops.delete(cut, geom=gone, context="VERTS")
        cut.to_mesh(o.data)
        cut.free()


# ---- the motion -----------------------------------------------------------------------------------------------------
def same_axes(src, pairs):
    """Do matching bones also have the same axes? A child sits at the same place in its parent in every pose."""
    angles, ratios = [], []
    for s, t in pairs.items():
        sp, tp = src.data.bones[s].parent, arm.data.bones[t].parent
        if sp and tp and pairs.get(sp.name) == tp.name:
            a = tp.matrix_local.inverted() @ arm.data.bones[t].head_local
            b = sp.matrix_local.inverted() @ src.data.bones[s].head_local
            if a.length * arm.matrix_world.to_scale().x > 0.02 and b.length > 1e-6:
                angles.append(a.angle(b))
                ratios.append(a.length * arm.matrix_world.to_scale().x / (b.length * src.matrix_world.to_scale().x))
    return bool(angles) and np.mean(np.array(angles) < math.radians(35)) > 0.75, float(np.median(ratios)) if ratios else 1


def hold_in_place(src, holder, action, bone, first, last):
    """A walk that crosses the room: take the way out of it. Gives the speed it had."""
    def pose(f):
        scene.frame_set(round(f))
        return np.array([(src.matrix_world @ b.head)[:] for b in src.pose.bones]), np.array((src.matrix_world @ src.pose.bones[bone].head)[:])
    (a, start), (b, end) = pose(first), pose(last)
    way = (end - start) * (1, 1, 0)
    if np.linalg.norm(way) < 0.3 or np.linalg.norm(b - a - way, axis=1).max() > 0.12 * np.ptp(a[:, 2]):
        return 0
    base = holder.location.copy()
    for f, part in ((first, 0), (last, 1)):
        holder.location = base - Vector(way) * part
        holder.keyframe_insert("location", frame=round(f))
    for curve in channels(holder.animation_data.action, holder.animation_data.action_slot):
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR"
    return float(np.linalg.norm(way)) / ((last - first) / FPS)


def channels(action, slot):
    from bpy_extras.anim_utils import action_get_channelbag_for_slot
    return action_get_channelbag_for_slot(action, slot).fcurves


def retarget(source):
    """Let the body follow the other skeleton in world space, then bake. Gives (action, name, stretch, speed) for each clip."""
    src = source["arm"]
    s_found, s_spine = roles(src)
    by_name = {b.name.lower(): b.name for b in arm.data.bones}
    shared = {b.name: by_name[b.name.lower()] for b in src.data.bones if b.name.lower() in by_name}
    straight, ratio = same_axes(src, shared)
    copy = len(shared) > 0.8 * len(arm.data.bones) and straight
    lost = missing_joints(s_found)
    if copy:
        pairs = shared
    elif missing or lost:
        raise SystemExit(f"{source['file']} does not fit this body: {len(shared)} of {len(arm.data.bones)} bones have the same name"
                         f"{', but other axes' if shared and not straight else ''}. Take motion made for this skeleton. Between two human skeletons "
                         f"these joints have to be found: body lacks {missing}, clip lacks {lost}. Clip bones: {[b.name for b in src.data.bones][:40]}")
    else:
        pairs = {s_found[r]: n for r, n in found.items() if r in s_found}
        for i, n in enumerate(spine):  # chains of different length: the top follows the top
            if s_spine:
                pairs.setdefault(s_spine[max(0, round((i + 1) / len(spine) * len(s_spine)) - 1)], n)
        arms = [world(src, s_found["lowerarm", s]).translation.z - world(src, s_found["upperarm", s]).translation.z for s in "lr"]
        if min(arms) < -0.32 * leg_length(src, s_found):
            warnings.append(f"{source['file']}: the clip skeleton does not rest in a T-pose or an A-pose; look at the arms")
    k = ratio if missing or lost else leg_length(arm, found) / leg_length(src, s_found)
    # These bones also take the place, not only the turn: the hips, and what has no parent that moves, such as foot targets.
    top = {b.name for b in src.data.bones if not b.parent or not b.parent.parent and not b.parent.use_deform or b.parent.name.lower() in ("root", "armature")}
    if not missing and not lost:
        top = {n for n in top if n.lower() == "root"} | {s_found["hips", ""]}
    mover = s_found.get(("hips", "")) or next(b.name for b in src.data.bones if b.name in pairs and b.parent)

    # Scale and turn the whole source with a parent, because clips can move the skeleton object itself.
    holder = bpy.data.objects.new("holder", None)
    scene.collection.objects.link(holder)
    root = src
    while root.parent:
        root = root.parent
    if copy:  # turn the clip so that its rest pose looks the way the body looks
        look = (world(arm, pairs[mover]).to_quaternion() @ world(src, mover).to_quaternion().inverted()) @ Vector((0, -1, 0))
        look.z = 0
        face = Vector((0, -1, 0)).rotation_difference(look.normalized()).to_matrix().to_4x4()
    else:
        face = front(src, s_found).rotation_difference(Vector((0, -1, 0))).to_matrix().to_4x4()
    if not copy:
        src_dir = {s: (src.data.bones[s].tail_local - src.data.bones[s].head_local).normalized() for s in pairs}
        for s, t in pairs.items():  # use the next joint where there is one: importers invent bone tails
            for a, b in LIMB:
                for side in "lr":
                    if s_found.get((a, side)) == s and (b, side) in s_found and (b, side) in found:
                        src_dir[s] = (src.data.bones[s_found[b, side]].head_local - src.data.bones[s].head_local).normalized()
        to_source = (face @ src.matrix_world).to_3x3().normalized().inverted()
        bpy.context.view_layer.objects.active = src
        bpy.ops.object.mode_set(mode="EDIT")
        for s, t in pairs.items():
            bone, target_dir = arm.data.bones[t], None
            for a, b in LIMB:
                for side in "lr":
                    if found.get((a, side)) == t and (b, side) in found and (b, side) in s_found:
                        target_dir = (arm.data.bones[found[b, side]].head_local - bone.head_local).normalized()
            rest = to_source @ bone.matrix_local.to_3x3()
            if target_dir:  # an arm that rests lower or higher: turn it to where the source arm rests
                rest = (to_source @ target_dir).rotation_difference(src_dir[s]).to_matrix() @ rest
            helper = src.data.edit_bones.new("RT_" + t)
            parent = src.data.edit_bones[s]
            helper.head, helper.tail = parent.head, parent.head + Vector((0, 0, parent.length or 0.05))
            m = rest.to_4x4()
            m.translation = parent.head
            helper.matrix, helper.parent = m, parent
        bpy.ops.object.mode_set(mode="OBJECT")
    root.parent = holder
    place = Matrix.Scale(k, 4) @ face
    # Shorter legs or bigger feet than the leg ratio says: let the hips rest where this body has them.
    gap = world(arm, pairs[mover]).translation.z - (place @ world(src, mover)).translation.z
    if abs(gap) < 0.3 * max(np.ptp(points(meshes), axis=0)[1:]):
        place = Matrix.Translation((0, 0, gap)) @ place
    holder.matrix_world = place
    for s, t in pairs.items():
        follow = s if copy else "RT_" + t
        c = arm.pose.bones[t].constraints.new("COPY_ROTATION")
        c.target, c.subtarget = src, follow
        if s in top:
            c = arm.pose.bones[t].constraints.new("COPY_LOCATION")
            c.target, c.subtarget = src, follow
    done = []
    bpy.context.view_layer.objects.active = arm
    for action, name in source["clips"].items():
        if take and name not in take:
            continue
        new, span = take.get(name, (name, None))
        first, last = action.frame_range
        if span:
            first, last = first + span[0] * source["fps"], min(last, first + span[1] * source["fps"])
        use(src, action)
        arm.animation_data_create()
        arm.animation_data.action = None
        speed = hold_in_place(src, holder, action, mover, first, last)
        bpy.ops.object.mode_set(mode="POSE")
        bpy.ops.pose.select_all(action="SELECT")
        bpy.ops.nla.bake(frame_start=round(first), frame_end=max(round(first) + 1, round(last)), only_selected=False, visual_keying=True,
                         clear_constraints=False, use_current_action=False, bake_types={"POSE"}, channel_types={"LOCATION", "ROTATION"})
        bpy.ops.object.mode_set(mode="OBJECT")
        done.append((arm.animation_data.action, new, FPS / source["fps"], speed * source["fps"] / FPS))
        arm.animation_data.action = None
        holder.animation_data_clear()
        holder.matrix_world = place
    for bone in arm.pose.bones:
        for c in list(bone.constraints):
            bone.constraints.remove(c)
        bone.matrix_basis.identity()
    for o in source["new"] + [holder]:
        if o not in source["shapes"]:
            bpy.data.objects.remove(o)
    return done, ("copied" if copy else "retargeted"), k


baked, how, seen = [], {}, []
for source in [body] if not args.clips else (load(path) for path in args.clips):
    seen += source["clips"].values()
    if source is body:
        baked = [(a, take.get(n, (n, None))[0], FPS / body["fps"], 0) for a, n in body["clips"].items() if not take or n in take]
    else:
        done, method, k = retarget(source)
        baked += done
        how[source["file"]] = f"{method}, scale {k:.3f}"
if set(take) - set(seen):
    raise SystemExit(f"No such clip: {sorted(set(take) - set(seen))}. The files have {sorted(set(seen))}")
if take:
    order = [new for new, _ in take.values()]
    baked.sort(key=lambda b: order.index(b[1]))
if not baked:
    warnings.append("no motion: the character will stand in its rest pose")

# ---- materials ------------------------------------------------------------------------------------------------------
tinted = set()
for image in bpy.data.images:
    if max(image.size) > args.texture_size:
        f = args.texture_size / max(image.size)
        image.scale(max(1, round(image.size[0] * f)), max(1, round(image.size[1] * f)))
for mat in {m for o in meshes for m in o.data.materials if m}:
    shader = next((n for n in (mat.node_tree.nodes if mat.node_tree else []) if n.type == "BSDF_PRINCIPLED"), None)
    if not shader:
        continue
    links, base = mat.node_tree.links, shader.inputs["Base Color"]
    picture = base.links[0].from_node if base.links and base.links[0].from_node.type == "TEX_IMAGE" else None
    if args.body.lower().endswith(".fbx"):
        # An FBX has no real roughness, and the importer guesses a wet one. A lost picture would shine purple.
        for link in [link for link in links if link.to_node == shader and link.to_socket.name not in ("Base Color", "Normal", "Alpha")]:
            links.remove(link)
        shader.inputs["Metallic"].default_value, shader.inputs["Roughness"].default_value = 0, 0.7
        if picture and picture.image and re.search(r"opacity|alpha|hair|lash", mat.name + picture.image.name, re.I):
            # Hair cards: cut out at half, so that no sorting is needed.
            cut = mat.node_tree.nodes.new("ShaderNodeMath")
            cut.operation = "ROUND"
            links.new(picture.outputs["Alpha"], cut.inputs[0])
            links.new(cut.outputs[0], shader.inputs["Alpha"])
            mat.use_backface_culling = False
    for name, colour in items(args.tint):
        if fnmatch.fnmatch(mat.name, name):
            tinted.add(name)
            rgb = [int(colour.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
            rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb] + [1]
            if not base.links:
                base.default_value = rgb
                continue
            mix = mat.node_tree.nodes.new("ShaderNodeMix")
            mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
            mix.inputs[0].default_value, mix.inputs[7].default_value = 1, rgb
            links.new(base.links[0].from_socket, mix.inputs[6])
            links.new(mix.outputs[2], base)
if {n for n, _ in items(args.tint)} - tinted:
    warnings.append(f"--tint found no such material. There are {sorted({m.name for o in meshes for m in o.data.materials if m})}")
faces = {o.name: len(o.data.shape_keys.key_blocks) - 1 for o in meshes if o.data.shape_keys}
if sum(faces.values()) > 60:
    warnings.append(f"{sum(faces.values())} face shapes make the file big: name the ones you need with --morphs")
# Only the pictures of this model: a clip file can bring materials of its own, and they are not exported.
used = {n.image for o in meshes for m in o.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image}
blank = sorted(i.name for i in used if not i.size[0] and "specular" not in i.name.lower())
if blank:
    warnings.append(f"textures not found next to the model: {blank}")


# ---- measure --------------------------------------------------------------------------------------------------------
def measure(action, stretch, speed):
    """Uses the skin and not the bones, so that it works for any number of legs."""
    use(arm, action)
    first, last = (round(f) for f in action.frame_range)
    step = 1 if last - first <= 150 else math.ceil((last - first) / 75)
    low, back, start, before = [], [], None, None
    for f in [*range(first, last, step), last]:
        scene.frame_set(f)
        p = points(meshes)
        low.append(p[:, 2].min())
        if start is None:
            start = p
        elif step == 1:  # what stands on the floor moves back as fast as the character should move forward
            down = (p[:, 2] < p[:, 2].min() + 0.012 * big) & (before[:, 2] < before[:, 2].min() + 0.012 * big)
            if down.any():
                back.append((p - before)[down, :2].mean(0))
        before = p
    seconds = (last - first) / FPS * stretch
    out = {"seconds": round(seconds, 2), "lowest_cm": round(float(min(low)) * 100, 1),
           "loop_gap_cm": round(float(np.linalg.norm(p - start, axis=1).max()) * 100, 1)}
    if back and not speed:
        v = np.median(back, 0) * FPS / stretch
        if np.linalg.norm(v) > 0.15 * big and out["loop_gap_cm"] < 8 * big:
            speed = float(np.linalg.norm(v))
            if v[1] < 0.7 * speed:
                out["moves"] = "backwards" if v[1] < -0.7 * speed else "to its left" if v[0] < 0 else "to its right"
    if speed:
        out["ground_speed"] = round(speed, 2)
    return out


report, tris, rest = {}, 0, points(meshes)
for o in meshes:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
length = [float(x) for x in np.ptp(rest, axis=0)]
height, big = length[2], max(length[1], length[2])
base = float(rest[:, 2].min()) if args.only and rest[:, 2].min() > 0.1 else 0  # only the arms are left, for example
for action, name, stretch, speed in baked:
    r = report[name] = measure(action, stretch, speed)
    if re.search(r"idle|walk|run|jog|sprint|trot|gallop|talk|loop", name, re.I):
        if r["loop_gap_cm"] > 3 * big:
            warnings.append(f"{name}: the last pose is {r['loop_gap_cm']:.0f} cm away from the first; cross-fade it")
        if not base and not -2.5 * big < r["lowest_cm"] < 2.5 * big:
            warnings.append(f"{name}: the lowest point is {r['lowest_cm']:.0f} cm from the floor")

for name, wanted in items(args.speed):
    natural = report.get(name, {}).get("ground_speed")
    if not natural:
        warnings.append(f"--speed {name}: " + ("no foot of this clip pushes the floor back" if name in report else f"no such clip. There are {list(report)}"))
    elif abs(float(wanted) - natural) > 0.1 * natural:
        warnings.append(f"{name}: the feet move at {natural} m/s and the game at {float(wanted):g}, {abs(float(wanted) / natural - 1):.0%} apart: change the speed or the clip")

# ---- picture --------------------------------------------------------------------------------------------------------
if args.sheet:
    W, H, SHOTS = 220, 300, 5
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    scene.collection.objects.link(cam)
    scene.collection.objects.link(sun)
    sun.data.energy, sun.data.angle, sun.rotation_euler = 2.6, 0.1, (0.7, 0.2, -0.5)
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("floor", floor)
    scene.collection.objects.link(ground)
    grey = bpy.data.materials.new("grey")
    grey.diffuse_color = (0.25, 0.27, 0.3, 1)
    grey.use_nodes = True
    grey.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = grey.diffuse_color
    floor.materials.append(grey)
    wide = max(big, float(length[0]) * H / W) if base else big  # arms alone reach further to the sides than up
    scene.camera, cam.data.type, cam.data.ortho_scale = cam, "ORTHO", wide * 1.45
    offset = Vector((2.2, -4, 1.1)) * big
    cam.location = Vector((0, 0, base + (big * 0.45 if height < 0.75 * big else height * 0.52))) + offset
    cam.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
    scene.world = bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.68, 0.75, 1)
    # Cycles on the CPU works on a machine with no GPU and no display. EEVEE does not.
    scene.render.engine, scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "CYCLES", "CPU", 8, True
    scene.view_settings.view_transform = "Standard"
    scene.render.use_persistent_data = True
    scene.render.resolution_x, scene.render.resolution_y = W, H
    path = os.path.abspath(args.sheet)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rows = []
    for action, name, *_ in baked or [(None, "rest")]:
        use(arm, action)
        first, last = action.frame_range if action else (1, 1)
        row = []
        for i in range(SHOTS):
            scene.frame_set(round(first + (last - first) * i / SHOTS))
            scene.render.filepath = path + ".tile.png"
            bpy.ops.render.render(write_still=True)
            tile = bpy.data.images.load(scene.render.filepath)
            row.append(np.array(tile.pixels[:], "f").reshape(H, W, 4))
            bpy.data.images.remove(tile)
        rows.append(np.concatenate(row, 1))
    os.remove(path + ".tile.png")
    pixels = np.concatenate(rows[::-1], 0)
    sheet = bpy.data.images.new("sheet", pixels.shape[1], pixels.shape[0])
    sheet.pixels.foreach_set(pixels.ravel())
    sheet.filepath_raw, sheet.file_format = path, "PNG"
    sheet.save()
    for o in (cam, sun, ground):
        bpy.data.objects.remove(o)

# ---- export ---------------------------------------------------------------------------------------------------------
use(arm, None)
arm.animation_data_create()
for track in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(track)
for bone in arm.pose.bones:
    bone.matrix_basis.identity()
for action, name, stretch, _ in baked:
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, action)
    strip.action_slot = action.slots[0] if len(action.slots) == 1 else next(s for s in action.slots if s.target_id_type == "OBJECT" and arm.name in s.identifier)
    strip.scale = stretch
bpy.ops.object.select_all(action="DESELECT")
for o in [arm] + meshes:
    o.hide_set(False)
    o.select_set(True)
out = os.path.abspath(args.out)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_animations=bool(baked),
                          export_animation_mode="NLA_TRACKS", export_morph_normal=False, export_force_sampling=True, export_image_format="WEBP", export_image_quality=85)
print("CHARACTER", json.dumps({
    "file": os.path.basename(out), "mb": round(os.path.getsize(out) / 1e6, 2), "height_m": round(height, 2), "length_m": round(length[1], 2), "triangles": tris,
    "meshes": [o.name for o in meshes], "face_shapes": faces, "materials": sorted({m.name for o in meshes for m in o.data.materials if m}), "motion": how or "from the body file", "clips": report, "sheet_rows": list(report), "warnings": warnings,
}))
