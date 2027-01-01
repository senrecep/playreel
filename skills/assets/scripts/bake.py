"""Bake the materials of one object into three textures, because noise and other Blender nodes do not survive the export to GLB.

Keep this file beside your prop script:
    from bake import bake
    bake(obj, size=1024)
The object needs applied modifiers. Glass and lamps cannot be baked here: keep them as objects of their own.
"""
import math

import bpy
import numpy as np


def principled(mat):
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat.node_tree else None
    if bsdf is None:
        raise ValueError(f"{mat.name}: no Principled BSDF")
    return bsdf


def fill(image, done, normal):
    """Gives each pixel that nothing was painted on, seams and rays that missed the source, the colour of its neighbours."""
    size = image.size[0]
    data = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(data)
    data = data.reshape(size, size, 4)
    done = data[..., 3] > 0.5 if done is None else done.copy()
    if normal:
        done &= data[..., 2] > 0.55  # a normal that looks into the surface came from the wrong side, and would shade black
    painted = done.copy()
    data[..., 3] = 1
    data[~done] = 0
    for _ in range(32):
        if done.all():
            break
        total = np.zeros_like(data)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            total += np.roll(data, step, axis)
        new = ~done & (total[..., 3] > 0)
        data[new] = total[new] / total[new][:, 3:]
        done |= new
    data[~done] = data[done].mean(0)
    image.pixels.foreach_set(data.ravel())
    return painted


def bake(obj, size=512, samples=8, source=None, reach=0, shade=0, gap=0):
    """Replace all materials of obj by one with a base colour, a normal and an ORM image (occlusion, roughness, metallic).

    With source, a detailed object in the same place, its materials and its shape are baked onto obj. reach is how far apart the two
    surfaces are at most, in metres. shade is how far occlusion looks, in metres: without it half the size of obj.
    gap is the room between two islands, as a part of the picture.
    """
    painted = source or obj
    if obj.modifiers:
        raise ValueError(f"{obj.name}: apply the modifiers first, or the bevels get no texture")
    if not painted.material_slots or any(slot.material is None for slot in painted.material_slots):
        raise ValueError(f"{painted.name}: a face has no material")
    for slot in painted.material_slots:
        inputs = principled(slot.material).inputs
        alpha, glow, tint = inputs["Alpha"], inputs["Emission Strength"], inputs["Emission Color"]
        glows = glow.is_linked or glow.default_value > 0 and (tint.is_linked or any(tint.default_value[:3]))
        if alpha.is_linked or alpha.default_value < 1 or glows:
            raise ValueError(f"{slot.material.name} is transparent or glows: keep it as an object of its own")
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    # A new UV layer, so that image textures already on the object keep their own while they are baked.
    old_layers = [layer.name for layer in obj.data.uv_layers]
    layer = obj.data.uv_layers.new(name="Bake", do_init=False).name
    obj.data.uv_layers.active = obj.data.uv_layers[layer]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=gap or (0.002 if source else 0.01))
    bpy.ops.object.mode_set(mode="OBJECT")

    images = {}
    for name in ("colour", "orm", "normal"):
        images[name] = bpy.data.images.new(f"{obj.name}_{name}", size, size, alpha=bool(source))
        images[name].generated_color = 0, 0, 0, 0
        images[name].colorspace_settings.name = "sRGB" if name == "colour" else "Non-Color"

    def feed(tree, source, target):
        """Give target what source gets: its link, or its plain value."""
        if source.is_linked:
            tree.links.new(source.links[0].from_socket, target)
        elif target.type == "RGBA" or source.type != "RGBA":
            target.default_value = source.default_value

    jobs = []
    for slot in painted.material_slots:
        slot.material = slot.material.copy()
        tree = slot.material.node_tree
        bsdf = principled(slot.material)
        # A colour bake of type DIFFUSE turns metal black, so each value goes through an Emission node instead.
        occlusion = tree.nodes.new("ShaderNodeAmbientOcclusion")
        occlusion.only_local = True
        occlusion.inputs["Distance"].default_value = shade or max(obj.dimensions) / 2
        orm = tree.nodes.new("ShaderNodeCombineColor")
        tree.links.new(occlusion.outputs["AO"], orm.inputs["Red"])
        feed(tree, bsdf.inputs["Roughness"], orm.inputs["Green"])
        feed(tree, bsdf.inputs["Metallic"], orm.inputs["Blue"])
        flat = {}
        for name in ("colour", "orm"):
            flat[name] = tree.nodes.new("ShaderNodeEmission")
        feed(tree, bsdf.inputs["Base Color"], flat["colour"].inputs["Color"])
        tree.links.new(orm.outputs["Color"], flat["orm"].inputs["Color"])
        target = tree.nodes.new("ShaderNodeTexImage")
        tree.nodes.active = target
        output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output)
        jobs.append((tree, target, output, {"colour": flat["colour"], "orm": flat["orm"], "normal": bsdf}))

    options, hit = {}, None  # hit: the pixels of the colour bake that found the source. The normal bake does not mark its misses
    if source:
        obj.data.materials.clear()
        blank = bpy.data.materials.new(f"{obj.name}_blank")
        blank.use_nodes = True
        obj.data.materials.append(blank)
        obj.data.polygons.foreach_set("material_index", [0] * len(obj.data.polygons))
        catcher = blank.node_tree.nodes.new("ShaderNodeTexImage")
        blank.node_tree.nodes.active = catcher
        source.select_set(True)
        options = {"use_selected_to_active": True, "cage_extrusion": reach}
    for name, image in images.items():
        if source:
            catcher.image = image
        for tree, target, output, shader in jobs:
            target.image = image
            tree.links.new(shader[name].outputs[0], output.inputs["Surface"])
        scene.cycles.samples = max(samples, 64) if name == "orm" else samples  # occlusion is noisy below 64
        bpy.ops.object.bake(type="NORMAL" if name == "normal" else "EMIT", margin=0 if source else 16, margin_type="EXTEND", uv_layer=layer, **options)
        if source:
            hit = fill(image, hit, name == "normal")
        image.pack()

    if source:
        source.select_set(False)
    for name in old_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[name])
    mat = bpy.data.materials.new(f"{obj.name}_baked")
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = principled(mat)
    node = {}
    for name, image in images.items():
        node[name] = tree.nodes.new("ShaderNodeTexImage")
        node[name].image = image
    split = tree.nodes.new("ShaderNodeSeparateColor")
    bump = tree.nodes.new("ShaderNodeNormalMap")
    # The glTF exporter finds the occlusion image through a node group with this name.
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    extra = tree.nodes.new("ShaderNodeGroup")
    extra.node_tree = group
    for a, b in (
        (node["colour"].outputs["Color"], bsdf.inputs["Base Color"]),
        (node["orm"].outputs["Color"], split.inputs["Color"]),
        (split.outputs["Red"], extra.inputs["Occlusion"]),
        (split.outputs["Green"], bsdf.inputs["Roughness"]),
        (split.outputs["Blue"], bsdf.inputs["Metallic"]),
        (node["normal"].outputs["Color"], bump.inputs["Color"]),
        (bump.outputs["Normal"], bsdf.inputs["Normal"]),
    ):
        tree.links.new(a, b)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return mat
