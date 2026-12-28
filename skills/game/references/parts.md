# Parts: what the template has, a falling body, cloth, a recorder, rain, a walking figure

## What the template already has

A menu, a saved round, separate volumes and a way to send feedback are there from the first version, for 2D and 3D. When you write
your own rules, change these places:

- **The saved round.** `sim.save()` returns everything the rules need to go on: the state, the private counters and the number inside the
  random generator. `sim.load()` takes it back, and `isSaved` in `sim.ts` refuses a wrong shape. The harness saves every 5 seconds, when the
  tab is hidden and when the page closes, but only a round that was played in this tab since the last save. When another tab went on with
  the round, this one takes it over and waits in the menu. After a reload the round waits in the open menu. Forget a counter in `save()`, and the test "the
  same future" fails. After the first players, a change of `Saved` needs a higher `version` and an upgrade in `harness.ts`, see `story.md`.
- **Settings.** Add a line to `Settings` and `SETTINGS`, then listen: `use('quality', (q) => ...)` runs now and after every change. The menu shows only
  settings that somebody listens to, so no slider does nothing. `more: true` puts it under "More settings".
- **Sound.** Call `playEvent(event)` in `feedback()`, and `playMusic(harness.clock)` each frame. That also brings the three volumes into the menu.
  A new channel, such as wind or steps, is one setting and one `channel('wind', master)`. All of it goes through `limiter`: 30 hits in one second had a peak of 1.1 without it and 0.4 with it, and 1 is the most a loudspeaker plays.
- **Feedback.** The entry in the menu copies what the player wrote, with version, settings, screen and browser. The player pastes it into a
  message to you. For a public game add a form that sends it: `cloudflare.md`.
- **Fingers.** `touch.ts` presses buttons by itself, so give yours a normal `onclick`. A button in play acts at once, one in the menu when the finger leaves without a
  swipe. Zoom with two fingers is off everywhere: "Phones" in `feel.md`.
- **A hidden player.** `audit()` asks the page what lies at the place of the player, with `hidden(x, y)` from `harness.ts`. Give it the place of your hero.
- **Keys and words.** `ACTIONS` in `input.ts` is the one table of keys: the game reads it and the menu lists it. What an action is called, and every other word on the screen, stands in `text.ts`, and TypeScript names what
  is missing. For another language translate that file, and in `index.html` the title, the description, "Loading", "Try again" and the two messages, because those must be there when no module loads. `offroad`, `race`
  and `third-person` bring a `text.ts` of their own.
- **Help for players.** "Game speed" (100, 75, 50 %) makes the same steps come slower, so rules, bot and replays do not change. With shared scores or several players take out its row in `settings.ts` and its line in `harness.ts`.
  "Pictures per second" is in 3D only.
- **Loading.** The name and the look are in `index.html`. Report real steps, `await progress(0.4)` before each heavy one. It waits for one picture. Move
  only `transform` and `opacity`, because anything else stands still while the page is busy. `harness.ready()` takes the screen away.
- **A failed start** and **a lost graphics card** show a message. The listeners stand in `index.html` before the modules, because a module that fails to load
  never runs its own. The first error stands under the message, because a picture of the screen is often all a player can send. WebGL reports a lost card to the page. `WebGPURenderer` does not, so the cinematic `main.ts` passes it on from `onDeviceLost`.

The page tests ran with Phaser and with the plain 3D view in Chromium on Linux, without a graphics card and with an RTX 4060. A lost WebGL card was real, by
`WEBGL_lose_context`. For WebGPU only the call was tried. Screen readers, Safari, Firefox and a real phone were not tried, and nobody has listened to the tones.

## Files to copy

Files in `templates/parts/` that work in any three.js game. Copy the one you need into `src/`. The body, the cloth and the recorder were measured with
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

For `WebGPURenderer` only. They need the starter around them (`settings.ts`, `rng.ts`).

| File | Holds | Used by |
|---|---|---|
| `picture.ts` | `createSize`: fewer pixels on a slow machine, and `warm`, all shaders behind the loading screen. `shutter`: motion blur. `still`: the answer to "where was this point one picture ago?" | All scenes with a `look.ts` |
| `mirror.ts` | `planarMirror` for one flat surface, `tracedMirror` in the finished picture for uneven ground | Lake, mud, street. The race takes the traced one |
| `wet.ts` | `rainRings` for the normal of water, `wetLens` for drops on the glass | Street, race |
| `soft-rain.ts` | The drops of `rain.ts` as soft bands that never break into dots. Needs a scene of its own that is drawn after the smoothing | Street, race |
| `person.ts`, `sculpt.ts` | A person made by code, see below | Rider of the cinematic scene and the lake, people of the track and the street |

**A person without a download.** `createPerson({ top: 'jacket', head: 'helmet', pack: true, colors }, personPaint())` gives a skinned body with face, hair or headgear, hands and folds in the cloth. `sculpt.ts` adds round shapes softly together and lays a skin over them.
`pose({ hips, feet, hands, look })` says where feet and hands are, and the knees and elbows follow. `walk(metres)` is a stride whose feet do not slide. A person has 64,000 to 77,000 triangles, or 49,000 to 60,000 with `cell: 0.02` for those further away. Four different ones took 1.0 to 2.2 s to make at the start, and equal parts are made once.
It holds from about 3 m on. It has no fingers that move one by one, no lips and no clip. For a face that fills the screen take a real person: `characters.md` in `playreel:assets`, hang it where `createPerson` stands, and record its licence.

**A list that changes its order needs `still`.** three.js looks up the last place of an instance by its number in the list. When one thing leaves, all behind it move up, and for one picture each has the past of another: smoothing
smears it and the shutter draws a streak across the screen. Either each thing keeps its number, as the cars of the race do, or the material gets `positionNode = still(positionLocal)`. That says "it stood here before", which is exact for
all that stands in the world, and hides the own motion of what does not. A `BatchedMesh` keeps its numbers by itself. A `positionNode` that sways needs it too, or the whole sway counts as the way of one picture.

## `follow.ts`, `walk.ts`, `stick.ts`: a figure, the camera behind it, a stick under the thumb

Pure maths that also runs in Node, and a playable example around it: `third-person.md`. `stick.ts` alone helps in every game for phones.
