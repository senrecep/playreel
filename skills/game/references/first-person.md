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

The gun, the hands and the sound of a shot: `gun-in-view.md`. A walk without a gun does not need it.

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
