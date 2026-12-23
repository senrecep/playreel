"""Writes the same GLB with smaller pictures as WebP. Meshes, bones and clips stay.

blender -b --factory-startup --python-exit-code 1 -P shrink_glb.py -- crate.glb src/art/crate.glb 512 [quality, default 80]
"""
import os
import sys

import bpy

src, out, size, quality = (sys.argv[sys.argv.index("--") + 1:] + ["80"])[:4]
size = int(size)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30  # At the 24 of an empty scene, clips lose their last frames.
bpy.ops.import_scene.gltf(filepath=os.path.abspath(src))
for image in bpy.data.images:
    w, h = image.size
    if max(w, h) > size:
        image.scale(max(1, w * size // max(w, h)), max(1, h * size // max(w, h)))
out = os.path.abspath(out)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_image_quality=int(quality))
print("SHRINK", os.path.basename(out), f"{os.path.getsize(src) / 1e6:.2f} MB -> {os.path.getsize(out) / 1e6:.2f} MB")
