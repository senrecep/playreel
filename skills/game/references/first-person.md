# First person: a shooting range, a shooter, a walk

Read this when the player sees through the eyes of the character. The range is the smallest complete case: one gun, targets, a
score. A shooter adds enemies that move (rules in `enemies.md`), and a walk drops the gun. A range with a rifle, a pistol, paper and
steel targets and an instructor was built with this page and played by a script.

For a browser game do the 3D setup of `SKILL.md` first. Then copy three files that were run and looked at:

```
cp "<this skill>/templates/first-person/"*.ts src/
```

| File | Holds |
|---|---|
| `input.ts` | Mouse look with a lock, drag where a frame refuses the lock, keys. Replaces the old `src/input.ts` |
| `viewmodel.ts` | The gun leads and both hands follow. Aim, recoil, reload and walk need no clips |
| `hold.ts` | Closes the fingers around a gun with code, for arms that have no clip |

The coin game no longer fits then. Steps 1 to 3 below replace what is in `sim.ts`, `main.ts`, `hud.ts`, `tests/bot.ts` and `tests/play.spec.ts`,
and until then `npm run typecheck` and the tests fail.

In Godot the same viewmodel is `first-person/viewmodel.gd` in `playreel:godot`.

Get the art in one approval: `realistic-guns`, `gun-sounds`, `mesh2motion-clips` (only `rifle-idle` and `rifle-fire`) and one soldier of
`rocketbox` (`Military_Male_01`). `find.mjs` prints the sizes. The first two steps below need none of it.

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
import type { Input } from './input.ts'; // turn, move, fire, aim, reload, pick, start
export type { Input };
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

`input.ts` does all of this. Give it the canvas and the pause of the harness. These lines go below `renderer` in `main.ts`:

```ts
let harness: ReturnType<typeof createHarness>;
const read = createInput(renderer.domElement, () => harness?.pause(true));
harness = createHarness(sim, read, auditHud, between);
```

- **`between` goes with it, or the view trembles on a fast screen, and nothing reports it.** The one of the starter does not fit this state. Rewrite it in `sim.ts`, here for a `player` with `x, y, z, yaw, pitch`. Set the camera from
  `harness.shown`, and let `trembles` of `tests/pace.ts` measure a steady walk and a steady turn. Why: "Even on every screen" in `feel.md`.

```ts
const JUMP = 1; // Metres in one step. Further is another place and no way.
export function between(from: State, to: State, part: number): State {
  const a = from.player, b = to.player, mix = (p: number, q: number) => p + (q - p) * part;
  if (from.phase !== to.phase || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > JUMP) return to;
  const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); // The short way round.
  return { ...to, time: mix(from.time, to.time), player: { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + turn * part, pitch: mix(a.pitch, b.pitch) } };
}
```

- An iframe without `allow="pointer-lock"` refuses the lock, and claude.ai artifacts and many portals are such iframes. So the game
  must also be playable by dragging and with keys. Say on the screen which one is active: `controls.locked` tells it.
- While the player drags, a press that moved less than 4 pixels is a shot. Space fires too.
- The click that starts, goes on after a pause or takes the lock must not fire. In the rules, ignore `fire` for the
  first 0.3 s of a round, because the click that starts it may end a few steps later.
- A press can be shorter than one step. Keep it until a step has read it, or fast clicks get lost.
- The end of the lock pauses, and the Escape that ended it never goes on. A second Escape, P or a click does.
  A new request for the lock in the first second after Escape fails in Chrome.
- The pause menu lists `ACTIONS` from `input.ts`. Name them in `text.ts`, and put the mouse and the number keys under `others`.
- Aim down the sights on the right button *and* on a key, lower `SENSE` by the same factor as the field of view, and offer "hold" and "press once".
- Limit `pitch` to 85 degrees. Clear all keys on `blur`.
- Phone: `input.ts` has no touch buttons yet. The left half of the screen moves, the right half looks, and fire, aim and reload are buttons of at least 48 pixels. `templates/parts/stick.ts` and the `input.ts` in `templates/third-person` have done both halves.
- In Godot set `Input.mouse_mode = Input.MOUSE_MODE_CAPTURED` and add up `event.screen_relative` of `InputEventMouseMotion`.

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
