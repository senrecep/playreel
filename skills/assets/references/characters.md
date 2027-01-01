# People, dwarfs, animals and creatures

Read this when anything with a skeleton is on the screen. A body made from zero in a script looks wrong and costs a day. Take a
ready-made body, give it ready-made motion, and let `scripts/character.py` join them into one checked GLB.

## Choose the body

The names are packs in the catalog of `find.mjs`.

| Wanted | Body | Motion |
|---|---|---|
| A realistic man, woman or child, a soldier, a doctor, somebody who talks | `rocketbox`: 115 people with face shapes | `mesh2motion-clips`, or the clips in `rocketbox` |
| A person in a stylised game | `quaternius-people`, clothes from `quaternius-outfits` | `quaternius-universal-animation-library`, `mesh2motion-clips` |
| A dwarf or a giant | The same, with `--shape dwarf` or `--shape giant` | The same |
| A knight, a mage, a rogue, in a cute style | `kaykit-adventurers-rigged` | Inside the file |
| A skeleton warrior | `kaykit-skeletons-rigged` | Inside the file |
| A wolf, a cow, a deer, a horse, a dog on a farm or in a forest | `quaternius-animated-animals` | Inside the file |
| A fox, a panda, an eagle, a snake, a spider, a shark, a dragon, a T-rex | `mesh2motion-animals` | One file per clip, beside the body |
| A robot | `robot-expressive` | Inside the file |
| A crowd far away, a zombie | `mesh2motion-people`, under 1,000 triangles each | `mesh2motion-clips` |

- Take a child from `rocketbox`. A small adult is not a child: the head is too small.
- For something that is not in the table, read `sources.md`. Ask for a skeleton first and for beauty second.
- Take all characters of one scene from one row. If you cannot, put the odd one far away.

## Get it and build it

Without `--yes` the first command prints files, size and licence and downloads nothing. Show that to the person. Quote the ids: they contain stars.

```
node "<this skill>/scripts/find.mjs" get "rocketbox:Avatars/Adults/Male_Adult_01/*_facial.fbx" "rocketbox:Avatars/Adults/Male_Adult_01/*color*" "rocketbox:Avatars/Adults/Male_Adult_01/*normal*" "mesh2motion-clips:walk.glb" "mesh2motion-clips:idle-a.glb" --to assets/downloads
```

The scripts below run as `blender -b --factory-startup --python-exit-code 1 -P "<this skill>/scripts/character.py" --` followed by these arguments.

A person, realistic, with blinks and lip shapes:

```
--body assets/downloads/rocketbox/Avatars/Adults/Male_Adult_01/Export/Male_Adult_01_facial.fbx --clips "assets/downloads/mesh2motion-clips/*.glb" --morphs "*Blink*,AA_VI_*" -o src/art/man.glb --sheet shots/man.png
```

A dwarf with clothes and a red beard. Only the head of the body stays, so that no skin comes through the shirt:

```
--body Superhero_Male_FullBody.gltf --add Male_Peasant.gltf Hair_Beard.gltf Hair_Buzzed.gltf --only "SuperHero_Male=Head+neck_01" --clips UAL1_Standard.glb --take "Idle_Loop=idle,Walk_Loop=walk,Jog_Fwd_Loop=run,Sword_Attack=attack" --shape dwarf --height 1.35 --tint "MI_Hair*=#8a3b16" -o dwarf.glb --sheet shots/dwarf.png
```

An animal, with clip names that your code can use:

```
--body Wolf.gltf --height 0.8 --take "Idle=idle,Walk=walk,Gallop=run,Attack=attack,Eating=eat,Death=die" -o wolf.glb --sheet shots/wolf.png
```

| Option | Use |
|---|---|
| `--take "Old=new,Talk=talk@2-8"` | Keep only these clips, rename them, cut seconds 2 to 8 |
| `--shape dwarf`, or `legs=0.6,arms=0.8,head=1.2,width=1.3` | Change proportions. It does not change the size, so give `--height` too |
| `--height 1.35` | Size in metres. Without it many animals are larger than life |
| `--drop "2H_Staff,Mug*"` | Remove parts. KayKit characters hold every weapon at first |
| `--turn 90` | The body looks to the wrong side |
| `--morphs`, `--texture-size` | Keep fewer face shapes, make smaller textures |

## Check it

The script prints one `CHARACTER` line and draws a sheet with one row per clip. Read the line, then open the sheet.

- `warnings` must be empty, or you can say why each one does not matter.
- `lowest_cm` is near 0 when a foot stands on the floor. `loop_gap_cm` is near 0 when a clip can repeat.
- `ground_speed` is how fast the feet push the floor back, in metres per second. Walk at that speed, and the feet do not slide. Give the speeds of
  the game with `--speed "walk=1.4,run=4.5"`, also for a finished GLB as `--body`: it warns when they are more than 10 percent off. In the
  running game `motion.mjs` in `playreel:playtest` checks the same: `ratio` should be near 1.

`Meshopt decoder library not found` comes from the Blender package of Arch Linux, which lacks that library. The Mesh2Motion clips need it. Unpack
them first: `npx --yes @gltf-transform/cli@4.5.1 copy walk.glb unpacked/walk.glb`. Run on Linux, the clip then worked.

Look at the sheet as a strict animator would, one row at a time:

1. Do the arms hang and swing, or does the body stand like a T?
2. Do the hips carry the weight over the foot that is on the floor?
3. Do elbows and knees bend the way they can?
4. Does an arm go through the chest, a leg through a coat, hair through a face?
5. Are the feet flat when they stand?

Fix what you see, build again and look again. Take another clip before you repair a bad one.

## In three.js

```ts
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const gltf = await new GLTFLoader().loadAsync('man.glb');
const man = clone(gltf.scene);                       // .clone() leaves all copies on one skeleton
const mixer = new THREE.AnimationMixer(man);
const clip = (name: string) => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name)!);
clip('Idle_A').play();
// change: next.reset().play(); old.crossFadeTo(next, 0.25, false);
// legs: clip('Walk').timeScale = speed / ground_speed, between 0.9 and 1.1 at full speed. Outside that, change the clip.
// each frame: mixer.update(dt);
```

The same clip twice in a row, such as two rolls: `clipAction(clip)` gives the same action again, and `reset()` throws the body from its end to its start in one picture. Take a second one,
`mixer.clipAction(clip.clone())`, and fade from one to the other by turns. Tried with a clip of one second that moves 1 m: 0.93 m in one picture with one action, 0.15 with two and a fade of 0.1 s.

**A clip for the arms only,** over legs that walk: keep the tracks of the bones above the hips. The turn of the hips is lost with the rest, and the blow goes to the side, so put it on the first bone that carries no legs: `blow-clip.ts`, "The picture" in `combat.md` of `playreel:game`.
Aiming is no job for a clip: legs and back come from it, and the hands go last to where the player looks, with `reach()`. To fall and to get up are often two clips: turn the second to where the first one left the body, or it spins on the floor.

**The rules say when a blow lands, the clip follows.** Note the second in which the clip touches. Play what comes before it faster or slower, so that both moments meet, and the rest at a speed of its own: then one clip serves a quick knife and a heavy spear. `landing()` in `melee.ts` works the second out: "The picture" in `combat.md` of `playreel:game`.

`GLTFLoader` turns the spaces in bone names into underscores: `Bip01 R Hand` becomes `Bip01_R_Hand`. glTF bodies look along +Z.

## In Godot

```gdscript
var man: Node3D = preload("res://art/man.glb").instantiate()
add_child(man)
var player: AnimationPlayer = man.find_children("*", "AnimationPlayer")[0]
player.get_animation("Walk").loop_mode = Animation.LOOP_LINEAR
player.play("Walk", 0.25)
```

Godot keeps the spaces in bone names. Run the import again after each new GLB.

## Something in the hands

Play the clip that holds the thing. Put the thing at the right hand, turn it towards the left hand, then make it a child of the right hand.
The numbers move the grip into the palm, and you have to look at them once for each model. In three.js:

```ts
mixer.setTime(0.1); man.updateMatrixWorld(true);
const right = man.getObjectByName('Bip01_R_Hand')!, left = man.getObjectByName('Bip01_L_Hand')!;
const holder = new THREE.Group();
rifle.rotation.y = Math.PI;                          // when its barrel points along -Z
rifle.position.set(0, -0.02, -0.1);
holder.add(rifle);
right.getWorldPosition(holder.position);
holder.lookAt(left.getWorldPosition(new THREE.Vector3()));
scene.add(holder); right.attach(holder);
```

In Godot add a `BoneAttachment3D` under the `Skeleton3D`, set its `bone_name`, place the prop with `look_at_from_position`, then
`prop.reparent(attachment)`. For the hands that the player sees from inside, read `gun-in-view.md` in `playreel:game`.

## Using a thing in the world

A lever that moves while the hands are half a metre away looks broken at once, and players notice it before any test does.

- Give each thing a **use point**: where the feet stand, which way the body looks, and where each hand holds.
- On the key the rules first walk the figure there and turn it. Only then the clip starts. Stop after 2 to 3 s when something is in the way, and let any key of movement cancel it.
- Pull the hands to the grips with `reach()` from `templates/first-person/viewmodel.ts` in `playreel:game`, and let the thing follow the hand, not a clock of its own. First bend spine and shoulders, then pull the hand: the other way round the hand leaves its place again.
- Reach and wall are two questions. A short reach that was to stop people from using a thing through the wall also made it useless inside. Ask for the wall by itself.
- A pose that fits one thing does not fit the next. Bending over a low basin became a squat behind a high one, and a seat from flat ground hung 40 cm over a slope. Look at each new place, from the side too. Before you move a foot that hangs in the air, see what the hand holds: a stone under the foot may be the better repair.
- Test every thing from eight directions, standing and running: at the moment of the grip each hand is within 5 cm of its place. The limit is a starting value.

## Alive, not only moving

- Never stop all motion. A person who waits breathes, shifts weight and blinks 12 to 20 times a minute.
- Start each member of a crowd at another time of the clip, and change its speed by 5 to 10 percent.
- Put a shadow under the feet. Without one, every character floats.
- Turn the body before it walks, and let it slow down before it stops.
- Nothing alive appears before the eyes of the player. Decide where each kind comes from: the side, the ground, far away. Far birds need an aim too: they rise, glide, land and look about. One circle looks false after minutes.
- Show realistic people from the waist up only when the face is good enough. The `rocketbox` faces look right from about two metres.
- Lips: `AA_VI_*` are the mouth shapes. Rhubarb Lip Sync (MIT) writes their times from a voice file. It was not run while this page was written.

## In a video

Render the character in Blender with a transparent background as PNG frames, and place the frames in the video. For a figure that is small on
the screen, a WebGL scene inside the composition also works if its time comes from the timeline and not from a clock.

## Limits

- `character.py` maps the skeletons in the table. For another skeleton it lists the bones it could not match.
- It does not make clothes, hair or a face that looks like a certain person. Do not use a real person's face without a written yes.
- Four-legged bodies take only the clips of their own rig. A dog cannot use the clips of a horse.
