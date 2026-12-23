"""Starting point for a game prop: build it, export a GLB. Copy this file and change build().

blender -b --factory-startup --python-exit-code 1 -P make_prop.py -- crate.glb [--bake 512]
--bake turns grain() and other nodes into textures of that size. It needs bake.py in the same folder.
"""
import argparse
import os
import sys

import bpy

parser = argparse.ArgumentParser()
parser.add_argument("glb")
parser.add_argument("--bake", type=int, default=0)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])


def material(name, colour, roughness=0.7, metallic=0.0, alpha=1.0):
    """Colour is linear, not sRGB. An alpha below 1 makes glass."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        mat.surface_render_method = "BLENDED"
    return mat


def grain(mat, dark, scale=(24, 24, 1.5)):
    """Streaks of a second colour, small dents and uneven shine. The small number in scale is the direction of the grain."""
    if not args.bake:
        return mat  # the exporter would drop the nodes and the colour with them
    tree = mat.node_tree
    bsdf = tree.nodes["Principled BSDF"]
    place, stretch, noise, mix, shine, bump = (tree.nodes.new("ShaderNode" + kind) for kind in (
        "TexCoord", "Mapping", "TexNoise", "ValToRGB", "MapRange", "Bump"))
    stretch.inputs["Scale"].default_value = scale
    noise.inputs["Scale"].default_value = 1
    noise.inputs["Detail"].default_value = 4
    mix.color_ramp.elements[0].position, mix.color_ramp.elements[1].position = 0.35, 0.6
    mix.color_ramp.elements[0].color = (*dark, 1)
    mix.color_ramp.elements[1].color = bsdf.inputs["Base Color"].default_value
    rough = bsdf.inputs["Roughness"].default_value
    shine.inputs["To Min"].default_value, shine.inputs["To Max"].default_value = min(1, rough + 0.15), max(0, rough - 0.1)
    bump.inputs["Strength"].default_value = 0.4
    bump.inputs["Distance"].default_value = 0.01
    for a, b in (
        (place.outputs["Object"], stretch.inputs["Vector"]),
        (stretch.outputs["Vector"], noise.inputs["Vector"]),
        (noise.outputs[0], mix.inputs["Fac"]),
        (noise.outputs[0], shine.inputs["Value"]),
        (noise.outputs[0], bump.inputs["Height"]),
        (mix.outputs["Color"], bsdf.inputs["Base Color"]),
        (shine.outputs["Result"], bsdf.inputs["Roughness"]),
        (bump.outputs["Normal"], bsdf.inputs["Normal"]),
    ):
        tree.links.new(a, b)
    return mat


def box(name, size, centre, mat, bevel=0.02):
    """A box in metres. Location is its centre; Z is up in Blender and becomes Y in the GLB."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = bevel
    mod.segments = 2
    obj.data.materials.append(mat)
    return obj


def build():
    wood = grain(material("Wood", (0.42, 0.22, 0.08)), dark=(0.2, 0.09, 0.03))
    trim = grain(material("Trim", (0.16, 0.08, 0.03)), dark=(0.06, 0.03, 0.01))
    box("Body", (0.92, 0.92, 0.92), (0, 0, 0.5), wood)
    for x in (-0.46, 0.46):
        for y in (-0.46, 0.46):
            box("Post", (0.1, 0.1, 1.0), (x, y, 0.5), trim)
    for z in (0.05, 0.95):
        for side in (-0.46, 0.46):
            box("RailX", (0.82, 0.1, 0.1), (0, side, z), trim)
            box("RailY", (0.1, 0.82, 0.1), (side, 0, z), trim)


def stays_apart(obj):
    """Glass and lamps: the bake cannot hold them, and a game sorts see-through things object by object."""
    inputs = [slot.material.node_tree.nodes["Principled BSDF"].inputs for slot in obj.material_slots]
    return any(i["Alpha"].default_value < 1 or i["Emission Strength"].default_value > 0 for i in inputs)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.convert(target="MESH")
    # One object, with its origin on the floor in the middle: easy to place in a level.
    solid = [o for o in bpy.context.selected_objects if not stays_apart(o)]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in solid:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = solid[0]
    bpy.ops.object.join()
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    if args.bake:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from bake import bake
        bake(solid[0], size=args.bake)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.glb), export_format="GLB", export_apply=True)


main()
