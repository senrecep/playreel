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
