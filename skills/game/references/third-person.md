# Third person: a figure that walks, a camera behind it, a thumb

Read this when the player sees the hero from behind: a walk, an adventure, a climb over steps. The example has poles, a hill, a mound that is
too steep, a doorway, a room, stairs, a gap and a drop. **Build the camera before the art:** the sizes of doors and gaps hang on it.

## Start

Do the 3D setup of `SKILL.md`, then copy the example over it. `perl` takes out a shell test for a player in pixels.

```bash
T="<this skill>/templates"
cp "$T"/parts/{follow,walk,stick,picture}.ts src/ && cp -R "$T/third-person/." .
perl -0pi -e "s/  test\('a second finger works.*?(?=  test\('two fingers)//s" tests/shell.spec.ts
npm run bot && npm run typecheck && npm run play
```

| File | Holds |
|---|---|
| `src/follow.ts` | The camera: `createEye()`, `follow()` once a step, `betweenEyes()`, `solid()`. No three.js |
| `src/walk.ts` | The figure: speed, slope, stairs, walls, hop. No three.js |
| `src/stick.ts` | `zone()`, the round dead zone, and `createStick()`, the stick under the thumb |
| `src/input.ts` | Keys, mouse, thumbs and gamepad in one `Input` |
| `src/place.ts` | Your world, as `ground(x, z)` and a list of boxes. **Replace this first** |
| `src/figure.ts` | A stand-in whose feet stand on the ground. A real body: `characters.md` in `playreel:assets` |

`scenario('at-36')` puts him 36 m along the way. T opens a slider for each number in `tuning.ts`.

## Who may move the camera

The order is: the hand of the player, then sight of the hero, then the picture. One owner for each thing, or they fight and it trembles. For a new move, such as a slide or a climb, leave the camera alone at first: a wider view made for a slide only threw the eye forward at its end.

| Rule | Usual failure | It works when |
|---|---|---|
| **The camera is part of the rules.** "Ahead" on the stick means its direction | It lives in the view, and a saved round goes another way | A replay ends at the same place |
| **The hand wins.** Nothing turns while a finger, button or stick is on it, and for `wait` = 1 s after | The help pulls back what he has just turned. A finger that rests is a hand too | `yaw` is the same number for that second |
| **Then it helps, slowly,** towards the way he goes and not where the stick points. Not at all when he comes towards the camera | It swings round by 180 degrees | Walk back to the camera: it stays |
| **The help rests when a wall is close behind the camera** | "Right" turns along, he circles into the wall, and the camera ends in his neck | Hold D along a wall: he walks along it |
| **The help has a switch**, "Camera turns by itself" in the menu | Some people get sick from turns they did not ask for | Off means that nothing turns, not even back from a nod |
| **It looks half a metre ahead, and nods with the slope and at an edge** | The picture slides about | He stays near the middle |
| **No dead zone.** The stick turns with this camera, and late steps feel loose. From the side or from above it is right: `glide.ts`, in `phaser.md` | A camera that waits, then jerks | A short tap moves both |
| **A hop does not lift it.** Height follows more slowly than place | The horizon jumps with each hop | The lens moves less than 1 cm in a hop |
| **It can stay:** give `follow()` a `stay` place, and it only looks at him | "Ahead" changes under the thumb with the picture. `eye.frame` keeps the old one until the stick is let go or, after the place, the hand turns the camera | He walks on straight, and the mouse steers him again |

## Walls

- **At once towards him, slowly back** (1.6 m/s). A soft one is inside the wall meanwhile.
- **Look 0.2 s ahead for walls**, along his way. In 40 rounds through the example the largest jump of the camera fell from 2.73 m to 0.55. Looking 0.5 s ahead made it 1.35: it comes in for walls he then passes by.
- **Thin things do not count:** a pole or a beam may pass between them. Only the lens itself must not stand in one.
- **Beside pillars or trees it pumps.** Along 14 pillars of 0.5 m it changed direction 16 times; with `thin` = 0.6, above their width, never. Or leave them out of `boxes` for `follow()`.
- **Ground is no wall.** Where it rises behind him the camera goes up over it. Only a look up from below brings it nearer.
- **The camera is a ball** (`lens` = 17 cm), no point, or `near` cuts a hole into the wall.
- Start the search in his head, which is never in a wall, and not at the point ahead of him that the camera looks at. That point keeps 3 cm more from the wall than the lens needs,
  or the way back begins *in* the wall: the camera fell from 4.6 m to 5 cm in one step. Only a figure steered at random showed it.
- The ball is smaller than the figure (at most 0.6 of `round`), or he counts as inside at every corner.
- Closer than 1.1 m he is drawn with dots left out, below 0.5 m not at all. Transparency sorts his limbs wrongly. In a game where his face is seen, move the lens in front of it and `near` further out, both together, or the cloth of hood and collar cuts through. Every pass that reads `near` must follow.
- In `betweenEyes()` a jump is a cut. Mixed, it would show one picture from inside the wall.

A doorway is the hardest place: over 2 m high and 1.4 m wide goes well here. In a room under 4 m the camera is always near: make rooms larger, or let it `stay` in a corner. In another game a larger room helped little: one metre more gave one percent. What helped was a
camera that stands higher and to the side, and a wider lens. Then:

- **The lens asks for the name of the room,** not for the distance to a wall, or it breathes in and out all the time.
- **Is the door the way in from here?** Nearness alone also opened the lens for somebody with his back to the outer wall. The same holds for everything that starts when one is near: ask for the wall between.
- **Two changes at once multiply.** At the door the lens narrowed while the eye came closer. Delay one of them.
- **Measure in the door and half a metre before it.** "The eye is never in stone" was true for every place on the list, and no door was on it.

## The figure

- **Start, stop and turn are three numbers.** Stopping is faster than starting. In the air only 0.4 of it works.
- **The same speed over the ground uphill,** so the feet fit the way. `body.way` counts the metres; the legs take their pose from it and not from the time. With a clip use its `ground_speed`: `characters.md`.
- **A roll, a dodge and a sprint pay what walking pays.** Slope, wind and tiredness go into one number that every move takes. With a speed of its own a roll uphill was 45 to 55 percent faster than a run, and a player found it, not a test. Let a bot press each such key without a pause, on some hundred slopes: it must not arrive first.
- **Too steep is a rule and a picture.** He slides back from more than 43 degrees and cannot hop from there, or he hops up where he cannot walk.
  `main.ts` paints exactly that ground as bare stone. Build nothing from 30 to 45 degrees.
- **Stairs** up to 32 cm need no hop. `body.stair` hands the picture the jump, which fades.
- **Two kindnesses:** a press up to 0.1 s after the edge still hops, and one up to 0.12 s before the landing is kept. Later it is forgotten. A tap goes about half as high as a held key.
- **Where ground or stairs rise under a ceiling he stops** before his head is in it.
- The hop is a height and a time to the top, and gravity follows. Measure how far it goes (here 3.08 m, held and running) and build gaps at 70 percent of it (2.1 m): `levels.md`.

## Thumb, gamepad, mouse

- **The stick comes to the thumb,** anywhere on the left half, because glass has no edges to feel. When the thumb leaves the ring, the ring comes along, or the way back is dead for a while.
- **The right half drags the camera** as far as the finger goes, and stops with it. No second stick.
- **The dead zone is a circle, and behind it the speed begins at zero.** Tested on each axis alone, a slow circle snaps to four directions; not rescaled, it starts with a jerk. 0.1 to 0.2 is usual.
- A mouse and a finger say *how far*, a stick and a key say *how fast*. Only a stick is curved, for fine aim near the middle.
- A gamepad sends no events and shows up only after a press. `input.frame()` asks it in each picture, also in the menu, and keeps short presses. Of several the one used last counts; pulled out, it opens the menu.
- P opens the menu while the page holds the mouse. Let go of the mouse there, or nobody can click.

## Your own world

`Place` is all that camera and figure know. Hand over your terrain as `ground(x, z)`, the function that builds the mesh. `collide.py` in `playreel:assets` makes boxes from a model. What one walks on must also be drawn in the far model: "Make a heavy model light" in `blender.md` there. Stuck in a wall: "When somebody is stuck" in `levels.md`.
Boxes cannot be turned, and nothing can hang in `ground`: a cave needs boxes, or a physics engine whose shape cast replaces `sweep()`, `floorAt()` and the push in `walk()` (not tried).

## Check

`npm run bot` walks 40 rounds without ever touching the camera and wins them, then steers 60 figures at random for 20 s each. It fails when:

- the line from the camera to his head is blocked in more than 1 of 100 steps (here 0 of 41,114 on the way, and 9 of 72,000 at random, all in one hop behind a lintel), or the lens is ever in something solid or underground,
- the camera turns by itself within the second, flies back too fast, or trembles at 60 to 144 pictures a second,
- one of the kindnesses, the slope, the stairs, the ceiling or the dead zone is gone.

Change `WAY` in `tests/bot.ts` with your place. Then look: `sheet.mjs` of `playreel:playtest` on the burst through the doorway, and on one along a wall. Only the pictures showed the camera in his neck.
Count how often a player turns the camera right after it turned by itself: each time the help was wrong.

**Not tried:** a real phone, a real gamepad (the test hands the page a made-up one), Safari, turned walls, moving platforms, swimming, climbing, a target that the camera locks on to. All numbers are starting values from taste. Speed was not measured. In Firefox 162 with WebGPU two views drew what Chromium draws.
