# A gun and hands in view

For a game that was started with `first-person.md`. `viewmodel.ts` and `hold.ts` do the work, and this page gives the points, the numbers and the sound.

## The gun

`find.mjs packs rifle` and `find.mjs packs pistol` list guns. `realistic-guns` holds a rifle and a pistol with a free magazine,
bolt and slide. `quaternius-ultimate-guns` fits a low-poly game. Look at each with `inspect_glb.py`: length in metres (a rifle 0.8 to
1.0, a pistol about 0.2), the barrel along -Z, and which parts are separate nodes.

The viewmodel needs four points in the space of the gun: both palms, and the top of both sights. Look for nodes with a name like
`sight_rear` and `sight_front` first. If the gun has none, this prints the highest point for every 2 cm along the barrel. The two
peaks at the ends are the sights.

```python
# blender -b --factory-startup --python-exit-code 1 -P tops.py -- rifle.glb
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
top = {}
for o in bpy.data.objects:
    if o.type == "MESH":
        for v in o.data.vertices:
            p = o.matrix_world @ v.co            # Blender: Y is -Z of the file, Z is up
            k = round(p.y / 0.02)
            if abs(p.x) < 0.004 and p.z > top.get(k, (0, 0, -9))[2]: top[k] = p
for k in sorted(top): print(f"z {-top[k].y:.3f}  top {top[k].z:.4f}")
```

## The hands

Hands that somebody modelled well are the hardest part, so cut them from a body. `character.py` in `playreel:assets` keeps only the
arms and gives them a clip that holds a rifle:

```
--body assets/downloads/rocketbox/Avatars/Professions/Military_Male_01/Export/Military_Male_01_facial.fbx --only "sm002*=Bip01 L UpperArm+Bip01 R UpperArm" --clips assets/downloads/mesh2motion-clips/rifle-idle.glb assets/downloads/mesh2motion-clips/rifle-fire.glb --morphs none --height 1.84 -o src/art/arms.glb --sheet shots/arms.png
```

The name before `=` is the mesh of the body; the `CHARACTER` line prints it under `meshes`. The warning that the lowest point is far from the floor is right for arms.

```ts
const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 500);
scene.add(camera);                                       // the arms are children of the camera, so it must be in the scene
const view = createViewmodel(camera, armsGLTF, 'Rifle_Fire', {
  gun: rifle.scene, magazine: rifle.scene.getObjectByName('magazine')!, magazineAt: [0, -0.1, -0.14],
  grip: [0, -0.045, -0.01], fore: [0, 0.015, -0.35], rear: [0, 0.0772, -0.22], front: [0, 0.0744, -0.56],
  hip: [0.11, -0.17, -0.3], eye: 0.4,
});
// each frame: view.update(dt, { aiming, walk, reload, turned }); each shot: view.kick();
```

These numbers belong to `models/rifle.glb` of `realistic-guns` and to the clip. In Godot they are the defaults of the exported fields.

### Without a clip, and a second gun

`hold(arms, right, left)` returns a copy of the arms with a clip called `Hold`. The directions are in the space of the gun, and the
bends are in degrees. Each gun gets its own arms in its own group. Show one group at a time, and lower it while the player changes the gun.

```ts
const right = { fingers: [-0.1, 0.05, -1], palm: [-1, 0, 0.12], thumb: [35, 20] } satisfies Partial<Grip>;
const rifleArms = hold(armsGLTF, { ...right, curl: [[25, 45, 20], [62, 75, 40], [66, 78, 40], [70, 80, 40]] },
  { fingers: [0.62, 0.12, -0.78], palm: [0.1, 1, 0.05], curl: [[42, 50, 25], [46, 52, 28], [50, 54, 28], [54, 54, 28]], thumb: [30, 0] });
const pistolArms = hold(armsGLTF, { ...right, curl: [[20, 50, 25], [62, 75, 40], [66, 78, 40], [70, 80, 40]] },
  { fingers: [0.5, 0.05, -0.85], palm: [0.85, 0, 0.5], curl: [[50, 60, 30], [55, 62, 30], [58, 64, 30], [60, 64, 30]], thumb: [25, 20] });
const holder = new THREE.Group();
camera.add(holder);
const view = createViewmodel(holder, rifleArms, 'Hold', { /* the row of the rifle */ });
rifleArms.scene.position.z -= 0.1; // the shoulders lean into the gun
```

| With `hold` | `rifle.glb` | `pistol_ph.glb` |
|---|---|---|
| `magazineAt` | 0, -0.1, -0.14 | -0.02, -0.06, 0.02 |
| `grip` | 0.022, -0.045, 0 | 0.022, -0.012, 0.012 |
| `fore` | -0.012, -0.012, -0.27 | -0.03, -0.025, -0.012 |
| `rear` | 0, 0.0792, -0.22 | 0, 0.0785, -0.03 |
| `front` | 0, 0.0744, -0.56 | 0, 0.0752, -0.198 |
| `hip` | 0.1, -0.17, -0.22 | 0.09, -0.16, -0.38 |

- A hand that floats beside the gun means that the point is further away than the arm is long. Move `fore` back or the shoulders ahead.
- `eye` is the distance from the eye to the rear sight. 0.4 m works for both guns. With less, a rifle covers half of the picture.

- The camera needs `near` 0.02, or it cuts the hands. Then keep `far` as small as the place allows.
- Pull the gun back and lower it when a wall is nearer than 0.9 m. That is less work than a second camera, and shadows stay right.
- Aim changes three things together. The gun moves to the middle, the crosshair goes away, and the field of view goes from 60 to 45
  for a pistol or to 30 to 35 for a rifle.
- The flash is a small additive picture at the end of the barrel for two frames, with another rotation for each shot, and a light for the same time.

## The sound of a shot

`gun-sounds` holds recorded layers. For one shot start three files with the same number at the same moment: `attack` (the crack),
`body` (the pressure) and `tail_outdoor` (the place). `far` is the shot of somebody else. The `handling` folder has the magazine, the
bolt and the click of an empty gun.

- Load all files before the first shot, as `AudioBuffer`. A sound that arrives late breaks the feeling of the gun.
- Change the rate of each shot by up to 3 percent and use another number than last time.
- A steel target answers after the time the bullet needs, plus the time the sound needs: distance / 343 s. At 100 m that is 0.4 s, and
  people notice when it is missing.
- Fire makes other sounds quieter for a moment. Put wind, birds and distant shots under it, or the range is dead.

## Check

- Make a contact sheet of one shot with 12 pictures at 1/60 s. The gun must come back to the same place.
- Take the reload at 20, 40 and 70 percent. The hand must be on the magazine, below the picture, and on the magazine again.
- In a picture with the sights up, the front sight is in the middle of the screen, within two pixels.
