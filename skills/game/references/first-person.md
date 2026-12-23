# First person: a shooting range, a shooter, a walk

Read this when the player sees through the eyes of the character. The range is the smallest complete case: one gun, targets, a
score. A shooter adds enemies that move (rules in `enemies.md`), and a walk drops the gun. The hands and the gun come from
`templates/first-person/viewmodel.ts`, or from `first-person/viewmodel.gd` in `playreel:godot`. Both were run and looked at.

## Order of work

1. Write the rules: look, fire, reload, score. Draw the targets as flat discs and no gun at all.
2. Teach the bot to aim. It turns towards a target with a limited speed and a seeded error, waits, and fires.
3. Make mouse, keys and touch work, in the page and inside an iframe.
4. Add the gun and the hands. Look at five pictures: hip, aim, shot, reload with the magazine out, sprint or walk.
5. Add the sound of the shot. Then recoil, flash, smoke and marks. Sound comes first, because half of the weight of a gun is sound.
6. Build the place around the player, and put an instructor or other people in it.

## The rules

The aim belongs to the rules, because the bot and the tests need it. The input holds the *change* of the look in one step, in
radians, never a mouse position.

```ts
export interface Input { turn: [yaw: number, pitch: number]; move: [side: number, ahead: number]; fire: boolean; aim: boolean; reload: boolean; start: boolean }
type P = [x: number, y: number, z: number];

/** Where the camera looks. The view sets camera.rotation.set(pitch, yaw, 0, 'YXZ') and gets the same direction. */
export const ahead = (yaw: number, pitch: number): P =>
  [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/** The path of a bullet in one step, a to b, against a round target that stands across Z. Metres from its middle, or nothing. */
export function through(a: P, b: P, t: { x: number; y: number; z: number; r: number }): number | undefined {
  const k = (t.z - a[2]) / (b[2] - a[2]);
  if (!(k >= 0 && k <= 1)) return;
  const off = Math.hypot(a[0] + (b[0] - a[0]) * k - t.x, a[1] + (b[1] - a[1]) * k - t.y);
  return off <= t.r ? off : undefined;
}
export const points = (off: number, r: number) => Math.max(1, 10 - Math.floor((off / r) * 10));
```

- The bullet starts at the eye, not at the barrel. The player aims with the eye, and a start at the barrel misses near targets.
- Move the bullet in steps of 1/60 s and test the piece between two steps. A test of the point alone goes through thin targets.
- At 700 m/s a bullet falls about 10 cm on 100 m. Below 50 m a straight line is enough. For a long range, add gravity to the
  speed in each step, and turn the start direction up so that the bullet meets the line of sight at the distance the sight is set for.
- Recoil is a rule: each shot adds to `pitch` and a little to `yaw`, and most of it comes back in 0.2 to 0.3 s. The kick of the gun
  in the picture is not a rule and comes from `viewmodel.kick()`.
- Spread is seeded. Small when the player aims and stands, larger from the hip, while walking and in a long burst.
- Fire, reload and empty are times and counts in the state: `cooldown`, `rounds`, `reloading`. The view reads `reloading` as 0 to 1.
- A press of the trigger with an empty gun is an event of its own. It needs a click, not silence.
- Give the range an end: a number of rounds or 60 seconds, a result with score and hits, and a second try.

## Look and controls

```ts
const look: [number, number] = [0, 0], SENSE = 0.0022;   // radians for each count of the mouse. Give the player a setting.
canvas.addEventListener('click', async () => {
  try { await canvas.requestPointerLock({ unadjustedMovement: true }); }   // without the acceleration of the system
  catch { try { await canvas.requestPointerLock(); } catch { /* not allowed here: dragging still works */ } }
});
addEventListener('pointermove', (e) => {
  if (document.pointerLockElement !== canvas && !e.buttons) return;
  look[0] -= e.movementX * SENSE; look[1] -= e.movementY * SENSE;
});
// The input of one step takes what has come together and leaves zero:
// const turn: [number, number] = [look[0], look[1]]; look[0] = look[1] = 0;
```

- An iframe without `allow="pointer-lock"` refuses the lock, and claude.ai artifacts and many portals are such iframes. So the game
  must also be playable by dragging and with keys. Say on the screen which one is active.
- Escape always ends the lock. Pause on `pointerlockchange`, and ask for a click to go on. A new request in the first second after
  Escape fails in Chrome.
- Aim down the sights on the right button *and* on a key, lower `SENSE` by the same factor as the field of view, and offer "hold" and "press once".
- Limit `pitch` to 85 degrees. Clear all keys on `blur`.
- Phone: the left half of the screen moves, the right half looks, and fire, aim and reload are buttons of at least 48 pixels.
- In Godot set `Input.mouse_mode = Input.MOUSE_MODE_CAPTURED` and add up `event.screen_relative` of `InputEventMouseMotion`.

## The gun

`find.mjs packs rifle` and `find.mjs packs pistol` list guns. `realistic-guns` holds a rifle and a pistol with a free magazine,
bolt and slide. `quaternius-ultimate-guns` fits a low-poly game. Look at each with `inspect_glb.py`: length in metres (a rifle 0.8 to
1.0, a pistol about 0.2), the barrel along -Z, and which parts are separate nodes.

The viewmodel needs four points in the space of the gun: both palms, and the top of both sights. This prints the highest point for
every 2 cm along the barrel. The two peaks at the ends are the sights.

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
  hip: [0.11, -0.17, -0.3],
});
// each frame: view.update(dt, { aiming, walk, reload, turned }); each shot: view.kick();
```

These numbers belong to `models/rifle.glb` of `realistic-guns`. In Godot the same numbers are the defaults of the exported fields.

- The camera needs `near` 0.02, or it cuts the hands. Then keep `far` as small as the place allows.
- Pull the gun back and lower it when a wall is nearer than 0.9 m. That is less work than a second camera, and shadows stay right.
- Aim changes three things together: the gun moves to the middle, the field of view goes from 60 to 45, the crosshair goes away.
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

## Targets, people and the place

- Paper: draw the rings into a canvas texture and draw each hole into the same canvas. The hole must be where the rules say.
- Steel: a plate that swings back and forth and a small burst of dust. A plate that falls stands up again after some seconds.
- After each shot show a small copy of the target with the last hits in a corner. At 50 m nobody sees a hole.
- An instructor makes the place alive: build a soldier with `characters.md` in `playreel:assets`, and give the soldier the rifle as described
  there under "Something in the hands". Let the soldier turn the head to the player and answer a good series with a gesture.
- Sand bags, a bench, numbers of the lanes, a flag that shows the wind, a hill behind the targets. `find.mjs polyhaven` has them in a realistic style.

## Check

- Test with real input: `page.mouse.move` with a pressed button turns the look, and a click fires once.
- The hole, the score and the state agree. Aim the bot at a known point and compare all three.
- Make a contact sheet of one shot with 12 pictures at 1/60 s. The gun must come back to the same place.
- Take the reload at 20, 40 and 70 percent. The hand must be on the magazine, below the picture, and on the magazine again.
- In a picture with the sights up, the front sight is in the middle of the screen, within two pixels.
