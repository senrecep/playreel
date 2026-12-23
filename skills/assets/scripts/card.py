"""Lets Cycles render on the graphics card, whichever kind the machine has. Without one it stays on the processor.

    from card import use_gpu
    use_gpu()          # after read_factory_settings. Returns OPTIX, CUDA, HIP, METAL, ONEAPI or CPU
The choice is not saved in a .blend file. When you open one to render it, add `-- --cycles-device METAL` to the command.
The first render after installing Blender can take minutes longer, because the card's programs are built then.
"""
import bpy


def use_gpu():
    cards = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            cards.compute_device_type = kind
        except TypeError:                                            # this build of Blender does not know the kind
            continue
        cards.refresh_devices()
        usable = [d for d in cards.devices if d.type == kind and getattr(d, "meets_driver_requirement", True)]
        if usable:
            for d in cards.devices:
                d.use = d in usable
            bpy.context.scene.cycles.device = "GPU"
            return kind
    bpy.context.scene.cycles.device = "CPU"
    return "CPU"
