# Parts: a scene of your own, and single files to copy

## A scene of your own

For a place that no template holds, such as a harbour, a snow field or a station. The race and the muddy track were made this way: both stand on the land of the lake, with parts and rules of their own.

1. **Take one base by its light.** Its `look.ts` stays the only one, and brings the renderer, the lens and the switches.

   | The light | Base | Start as in |
   |---|---|---|
   | One sun, outside | `templates/cinematic`, with `templates/landscape` over it when it has land or a lake | `cinematic.md`, `landscape.md` |
   | Night, many lamps, wet | `templates/street` | `night-street.md` |
   | Inside, a few lamps with shadows | `templates/dungeon` | `dungeon.md` |
   | Plain, or for a phone | `templates/three` | `SKILL.md` |

2. **Keep the rules** of the starter and let its tests pass on boxes. Then write your own `world.ts` with one `buildWorld`, and a file without three.js for the shape of the place, as `road.ts` and `plan.ts` are, so that the bot can ask it.
3. **Say the picture in words** and look each one up in `words.md`. The page it names says in which file and function it stands. Copy that function, not the whole file, and a file from `templates/parts/` whole.
4. **Add them in this order,** one at a time by the rule in `techniques.md`, each with `off.has('name')`: shape, light and shadow, surfaces, water and mirrors, things that move, air, lens. Look from three places after each.
5. **Write `budget.ts`** anew: the one of the base is for its own scene.

What is known to collide: two suns (`hour.ts` moves the one of `look.ts`), a `scene.fogNode` that a mirror switches off (everything compiles again), rain and spray in the scene that is smoothed (`traa` wipes them away: a scene of their own, as in the street and the race), two lights that fill the shade of the hero, one his own and one of the house he stands at (they add up, and his coat glows),
and a material that moves without `still`. Another pair may collide in a way that nobody has seen yet: run it with `?off=webgpu` too.

## Files to copy

Files in `templates/parts/`. Copy the one you need into `src/`. What each needs in a game without the starter: `existing-game.md`. The body, the cloth and the recorder were measured with
three 0.187.0 and Rapier 0.21.0 in Chromium on macOS, the rain in Chromium on Linux. The WebM path of the recorder, Firefox, Safari and phones were not tested.

Six are for speed and size, `pool`, `levels`, `impostor`, `occlusion`, `bake-light` and `engine`: see `fast.md`.

## `ragdoll.ts`: a person falls

Use it when the rules have decided that somebody falls and no clip fits the hit. A clip is better when it fits.

First run `npm install -E @dimforge/rapier3d-compat@0.21.0`. `@types/three` brings an older Rapier with it, and `ragdoll.ts` does not compile
with that one.

```ts
const doll = createRagdoll(world, model);   // the bone names are those of Rocketbox, others go in as the third argument
doll.start(velocity, spin);                 // the moment of the fall, metres and radians per second
doll.update(dt);                            // each frame, after mixer.update() and world.step()
doll.stop();                                // back to the clip
```

- Begin with strength 0.6 and a fade of 0.8. Strength 0 is for somebody who is already unconscious.
- Give `start` the speed the person already has. For a trip add a spin of 1.5 to 2 rad/s.
- Keep the order in each step: `mixer.update`, `world.step`, `doll.update`. The muscles pull towards the pose that the mixer wrote.
- Copy a Rapier rotation into a `THREE.Quaternion` before you multiply it. Otherwise the result is NaN and the body freezes.

Limits: hands do not reach out to stop the fall, and stairs, slopes and walls were not tried. The motors of ball joints are wrapped
by hand because Rapier 0.21 does not expose them, so test again when you update Rapier.

## `cloth.ts`: a cape, a flag, a scarf

Use it for cloth that is seen from less than about 10 m. Further away a moving normal map is enough. The options of `createCloth`
are explained at the top of the file. Call `update(dt)` each frame after the bones have moved.

- Begin with 12 by 16 cells, wind of 1 to 3 m/s and gusts of 0.5.
- Add the mesh to the scene and not to the person: its points are in world space.
- Give the body capsules along the spine, the shoulders, the hips, the arms and the legs, each 2 to 3 cm wider than the body.
- Keep the pinned points outside every capsule. Otherwise the next row stands up like two ears.
- Call `reset` after a teleport or a cut.

It takes about 1 ms per frame for 221 points. The cloth does not collide with itself.

## `record.ts`: a clip of the game

Use it for a "save this moment" button or a clip for a store page.

```ts
const rec = createRecorder(renderer.domElement, sound);   // sound is an audio node, and may be left out
if (rec.supported) rec.start();                  // hide the button when it is not supported
const clip = await rec.stop();                   // null when nothing was recorded
```

- Connect the master gain to the recorder as well as to the speakers. The audio context must already run after a click or a key.
- It asks for MP4 and takes WebM where MP4 is not possible, so use the file name that comes back.
- Keep clips under about 30 seconds.

For a trailer with exact frames use the test harness and `playreel:video` instead: a recording of live play drops frames when the
machine is busy. Its `scripts/film-game.mjs` steps this game and takes one picture per rule step, see `film-a-game.md` there.

## `rain.ts`: rain with splashes

Use it for anything from a drizzle to a downpour. `createRain(scene, options)` once, then `rain.update(camera, harness.clock, amount)` each frame. Numbers, roofs and cost: "Drawing it" in
`weather.md`.

## `picture.ts`, `mirror.ts`, `wet.ts`, `soft-rain.ts`: shared by the large scenes

For `WebGPURenderer` only.

| File | Holds | Used by |
|---|---|---|
| `picture.ts` | `createSize`: fewer pixels on a slow machine, and `warm`, all shaders behind the loading screen. `shutter`: motion blur. `still`: the answer to "where was this point one picture ago?" | All scenes with a `look.ts`, and the walk in `third-person.md` |
| `mirror.ts` | `planarMirror` for one flat surface. It draws the scene again, so give it `when`, and it is drawn only while the water can be seen. Also `tracedMirror` in the finished picture for uneven ground | Lake, mud, street. The race takes the traced one |
| `wet.ts` | `rainRings` for the normal of water, `wetLens` for drops on the glass | Street, race |
| `soft-rain.ts` | The drops of `rain.ts` as soft bands that never break into dots. Needs a scene of its own that is drawn after the smoothing | Street, race |
| `person.ts`, `sculpt.ts` | A person made by code, see below | Rider of the cinematic scene and the lake, people of the track and the street |

**A person without a download.** `createPerson({ top: 'jacket', head: 'helmet', pack: true, colors }, personPaint())` gives a skinned body with face, hair or headgear, hands and folds in the cloth. `sculpt.ts` adds round shapes softly together and lays a skin over them.
`pose({ hips, feet, hands, look })` says where feet and hands are, and the knees and elbows follow. `walk(metres)` is a stride whose feet do not slide. A person has 64,000 to 77,000 triangles, or 49,000 to 60,000 with `cell: 0.02` for those further away. Four different ones took 1.0 to 2.2 s to make at the start, and equal parts are made once.
It holds from about 3 m on. It has no fingers that move one by one, no lips and no clip. For a face that fills the screen take a real person: `characters.md` in `playreel:assets`, hang it where `createPerson` stands, and record its licence.

**A list that changes its order needs `still`.** three.js looks up the last place of an instance by its number in the list. When one thing leaves, all behind it move up, and for one picture each has the past of another: smoothing
smears it and the shutter draws a streak across the screen. Either each thing keeps its number, as the cars of the race do, or the material gets `positionNode = still(positionLocal)`. That says "it stood here before", which is exact for
all that stands in the world, and hides the own motion of what does not. A `BatchedMesh` keeps its numbers by itself. A `positionNode` that sways needs it too, or the whole sway counts as the way of one picture.

## `glide.ts`, `lamps.ts`: a camera from the side, and many lamps

`glide.ts` is the camera for 2D and for a view from above: "A camera that follows" in `phaser.md`. `lamps.ts` lets a few lights walk to the nearest of many lamps, and the number of lights never changes:

```ts
const lights = Array.from({ length: 8 }, () => new THREE.PointLight(0xffa562, 0, 12)); scene.add(...lights);   // before the shaders are made
const light = createLamps(lights, torches, (i) => (burns[i] ? 12 : 0));   // torches: a list of { x, y, z }
light(player.x, player.y, player.z);   // for each picture
```

## `follow.ts`, `walk.ts`, `stick.ts`, `free.ts`: a figure, the camera behind it, a stick under the thumb

Pure maths that also runs in Node, and a playable example around it: `third-person.md`. `stick.ts` alone helps in every game for phones. `free.ts` finds the nearest free place for a figure that is stuck: "When somebody is stuck" in `levels.md`.

## `blow-clip.ts`, `place-sound.ts`: a blow over walking legs, a sound from a place

See "The picture" and "Where a sound comes from" in `combat.md`.
