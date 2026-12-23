"""Starting point for things that fall, stack or collapse: simulate once, export a GLB with one clip. Copy this file and change build().

blender -b --factory-startup --python-exit-code 1 -P fall.py -- fall.glb
Prints one line that starts with FALL. The clip is called Fall and holds plain keys, so it looks the same on every machine.
"""
import json
import os
import sys

import bmesh
import bpy
from mathutils import Matrix

FPS, SECONDS = 30, 4
DENSITY = 500  # kg per cubic metre: wood 500, concrete 2400, steel 7850


def box(name, size, centre, turn=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    obj = bpy.context.object
    obj.name = name
    obj.data.transform(Matrix.Diagonal((*size, 1)))  # a scale on the object would upset the physics
    obj.rotation_euler = (turn, turn / 2, turn)
    return obj


def build():
    """Return the things that fall and the things that stand still. Leave gaps: things that overlap at the start fly apart."""
    mat = bpy.data.materials.new("Wood")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.42, 0.22, 0.08, 1)
    falling = [box("Box", (0.4, 0.3, 0.25), (0.12 * (i % 3), 0.1 * (i % 2), 0.4 + 0.45 * i), 0.3 * i) for i in range(12)]
    for obj in falling:
        obj.data.materials.append(mat)
    return falling, [box("Floor", (20, 20, 1), (0, 0, -0.5))]


def simulate(falling, still, frames):
    """Run the physics and return the matrices of the falling things, one list for each frame."""
    scene = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.substeps_per_frame = world.solver_iterations = 20
    world.point_cache.frame_start, world.point_cache.frame_end = 1, frames
    for obj in falling + still:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.rigidbody.object_add(type="ACTIVE" if obj in falling else "PASSIVE")
        body = obj.rigid_body
        body.collision_shape = "CONVEX_HULL" if obj in falling else "MESH"
        body.friction, body.restitution = 0.5, 0.1
        body.use_margin, body.collision_margin = True, 0.001  # the default of 4 cm leaves a visible gap
        if obj in falling:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            body.mass = max(0.001, abs(bm.calc_volume()) * DENSITY)
            bm.free()
    path = []
    for frame in range(1, frames + 1):  # every frame in order: a jump gives wrong positions
        scene.frame_set(frame)
        path.append([obj.matrix_world.copy() for obj in falling])
    bpy.ops.rigidbody.world_remove()
    return path


def write_keys(falling, path):
    for n, obj in enumerate(falling):
        if obj.rigid_body:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.rigidbody.object_remove()
        obj.rotation_mode = "QUATERNION"
        last = None
        for frame, matrices in enumerate(path, 1):
            place, turn, _ = matrices[n].decompose()
            if last and turn.dot(last) < 0:
                turn.negate()  # the same rotation, but without the long way round between two keys
            obj.location, obj.rotation_quaternion, last = place, turn, turn
            obj.keyframe_insert("location", frame=frame)
            obj.keyframe_insert("rotation_quaternion", frame=frame)


def check(falling, still, path):
    """Do the things rest at the end, and do they stay out of each other?"""
    moved = max((a.translation - b.translation).length for a, b in zip(path[-1], path[-10]))
    solids = []
    for obj, matrix in [*zip(falling, path[-1]), *((o, o.matrix_world) for o in still)]:
        planes = [(matrix @ p.center, (matrix.to_3x3() @ p.normal).normalized()) for p in obj.data.polygons]
        solids.append(([matrix @ v.co for v in obj.data.vertices] + [centre for centre, _ in planes], planes))
    deepest = 0
    for i in range(len(falling)):
        for j, (_, planes) in enumerate(solids):
            for p in solids[i][0] if j != i else ():
                deepest = max(deepest, min((centre - p).dot(normal) for centre, normal in planes))  # behind every face: inside
    warnings = []
    if moved > 0.001:
        warnings.append("still moving in the last 10 frames: raise SECONDS")
    if deepest > 0.005:
        warnings.append("things are inside each other: more substeps, or more room at the start")
    return {"things": len(falling), "moved_mm": round(moved * 1000, 2), "deepest_overlap_mm": round(deepest * 1000, 2), "warnings": warnings}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = FPS, 1, FPS * SECONDS
    falling, still = build()
    bpy.context.view_layer.update()
    path = simulate(falling, still, scene.frame_end)
    write_keys(falling, path)
    print("FALL", json.dumps(check(falling, still, path)))
    bpy.ops.object.select_all(action="DESELECT")
    for obj in falling:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(sys.argv[sys.argv.index("--") + 1]), export_format="GLB", use_selection=True,
        export_animation_mode="ACTIVE_ACTIONS", export_nla_strips_merged_animation_name="Fall")


main()
