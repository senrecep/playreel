# Phaser 4

Phaser 4.3.0 ships its own guides inside the package. Read `node_modules/phaser/skills/phaser4-core/SKILL.md` first,
then the one for your topic, such as `physics-arcade`, `tilemaps`, `particles`, `tweens` or `scale-and-responsive`. They
beat memory, because most examples on the web are for Phaser 3.

## Phaser 3 habits that fail

| Do not write | Write |
|---|---|
| `sprite.preFX`, `sprite.postFX`, `setPipeline` | `sprite.enableFilters()`, then `sprite.filters.internal` or `.external`. WebGL only |
| `setTintFill(c)` | `setTint(c).setTintMode(Phaser.TintModes.FILL)` |
| `setMask`, `BitmapMask` | A mask filter. See the `masks-and-stencils` guide |
| `Phaser.Geom.Point` | `Phaser.Math.Vector2` |
| `Math.PI2` in Phaser's namespace | `Math.PI * 2` |
| `this.add.mesh`, `this.add.plane` | three.js for real 3D |

- Guard filters with `this.renderer.type === Phaser.WEBGL`, because `Phaser.AUTO` can fall back to canvas.
- Call `scene.add.existing(this)` in the constructor of your own game objects.
- Remove listeners on global objects in the `SHUTDOWN` event. Otherwise each restart adds another one.
- `roundPixels` is off by default. For pixel art set `pixelArt: true` in the game config.

## "It looks flat", "it is slow"

`techniques.md` and `fast.md` are written for three.js, and their code does not run in Phaser. The rule in `techniques.md` holds: one thing at a time, the same moment before and after, switch it off and count.
In `fast.md` the first table holds: find out whether the processor, the draws or the pixels are the cause. Most of the other words need a 3D scene. For these Phaser has its own way, in its guides and not tried here:

- **Normal maps and lamps:** `lighting`. WebGL only. Call `this.lights.enable()` first, or what is lit turns black.
- **Bloom, colour grading:** `filters-and-postfx`. Each active filter costs a draw call and a picture of its own, so put it on the camera and not on every sprite.
- **Object pooling:** `groups-and-containers`.
- **Compile before play:** Phaser makes a shader when it is first needed, and another one for each number of textures in one draw. `warm()` in `main.ts` draws one text, then two, behind the loading screen. Give it your pictures too. `tests/budget.spec.ts` names what is still made during play.

## A camera that follows

A camera tied to the figure shakes with each step. `templates/parts/glide.ts` follows gently (damping), rests while he moves a little (dead zone), and shows more of the side he runs to (look-ahead). It is plain maths, so it serves a 3D view from above too.

```ts
// sim.ts: the state gets `eye: createGlide(x, y)`, with the place of the player. At the end of step():
glide(s.eye, s.player.x, s.player.y, STEP);
// between():
eye: { ...to.eye, at: [mix(from.eye.at[0], to.eye.at[0]), mix(from.eye.at[1], to.eye.at[1])] },
// main.ts, in create(): score and messages go along with the picture
this.hud = this.add.container(0, 0, [this.score, this.banner]);
// in update(): the picture stops at the edge of the world, which is WORLD wide
const x = Phaser.Math.Clamp(s.eye.at[0], T.width / 2, WORLD - T.width / 2);
this.cameras.main.centerOn(x, T.height / 2);
this.hud.setX(x - T.width / 2);
```

- The zone is higher than a jump, or the picture jumps too and stays up there when he has landed. Without a zone each tap on a key moves the whole world.
- When he stops after a run, the picture glides on a little and stays, with the way before him in view. He then stands at the edge of the zone: a step on moves the picture along, a step back does not.
- The numbers are in `GLIDE`. Too much `ahead` looks like a camera that runs away. Turn it down first when somebody feels sick.
- Phaser has `startFollow` and `setDeadzone`. They do not look ahead, and their `lerp` counts pictures and not seconds, so a screen of 144 follows faster than one of 60.
- `setScrollFactor(0)` does not hold the score in place here: the camera of the starter zooms for "Quality", and the text ends beside the screen. Take `this.hud.x` off in `audit()` too.
- Behind a figure whose camera the player turns, take `follow.ts` and no dead zone: `third-person.md`.

## Physics

The template moves things itself, which is enough for arcade rules and keeps the bot fast. When you need slopes, stacks
or many colliders, use Arcade physics and drive it by hand, so that test mode still controls time:

```ts
physics: { default: 'arcade', arcade: { customUpdate: true } }
// once per rule step, with the time in ms:
this.physics.world.update(time, 1000 / 60);
```

The bot cannot run without a page then. Keep win, lose and score rules in `sim.ts`, and test the movement with Playwright.
This snippet follows the Phaser source and was not run as part of the template.

## Assets

Import files from `src/`, so that the one-file build holds them: `import hero from './art/hero.png'` and
`this.load.image('hero', hero)`. Files in `public/` stay separate and break the one-file build.

Phones: the template is landscape. On an upright phone it fills a third of the screen. For a game that is
mostly played on phones, set a portrait size such as 540x960 in `tuning.ts` from the start.
