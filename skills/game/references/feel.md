# Feel

Work on this after the rules are fun with circles. The numbers are starting values from taste, not measurements. Put them into
`tuning.ts` (in Godot: the constants at the top of `sim.gd`), press T in the running game and move the sliders.

| Effect | Start with | Where |
|---|---|---|
| Coyote time: jump shortly after leaving a ledge | 100 ms | Rules |
| Input buffer: a press shortly before landing counts | 100 to 150 ms | Rules |
| Short jump when the key is released early | Cut the upward speed by half | Rules |
| Hit stop: time almost stands still on impact | See the next table | Rules |
| Screen shake | One number from 0 to 1, see below | View |
| Squash and stretch | 1.15 high at take-off, 0.9 at landing, back in 180 ms | View |
| Flash on damage | 60 to 80 ms | View |
| Wider lens on a boost | 4 to 8 degrees more, never above 10, back in about 0.2 s | View |
| Camera follow | Look a little ahead, never snap | View |

## How strong each event is

| Event | Hit stop | Shake | Particles | Also |
|---|---|---|---|---|
| Pickup | None | 0.15 | A few | The item grows to 1.6, rises and fades in 0.28 s. The score jumps to 1.2 and back in 120 ms |
| Landing | None | 0.2 | A little dust | Squash |
| Hit | 70 ms | 0.4 | 14 | Flash |
| Enemy defeated | 40 ms | 0.4 | 25 | |
| Explosion, defeat of the player | 90 ms | 0.7 | 40 | A ring that opens |

`effects.ts` in the 3D templates holds bursts, trails and shake. It draws all bursts in one draw call. It has room for 256 shards, so for large
bursts pass a higher number to `createEffects`: shards per hit, times hits per second, times life. It has no smoke. For that take `three.quarks`
from `tool-list.md` in `playreel:playreel`. In first person make shards smaller below 4 m, or a hit on a near wall fills the picture with them.

- **Shake** adds up, stops at 1 and falls by 1.4 per second. The movement is the square of that number times the reach: 12 pixels
  in 2D, 0.15 m behind a person, 0.3 m above a field. Apply it after the camera has its place for this frame.
- **Hit stop** runs the rules at about 5 percent speed while particles and camera go on in real time. Never stop the render loop.
  Use it only for hits that matter.
- **Squash** keeps the volume: when the height is `s`, both other axes are `1 / Math.sqrt(s)`.
- **A big effect has five parts:** it gathers, it warns, it holds for 50 to 110 ms, it bursts, and dust stays behind. The burst
  opens in 30 to 70 ms and dies in 400 to 1200 ms. Never use the same curve for both.
- **Fire once.** For a cue on a timeline test `previous < cue && cue <= now`. Skip it when the time jumped by more than 0.25 s.
- **Gamepad:** `pad.vibrationActuator?.playEffect('dual-rumble', { duration: 180, strongMagnitude: 0.3, weakMagnitude: 0.3 })`.
  For a heavy hit use 250 ms and 0.9.

## Rules

- Send all feedback through one function, such as `feedback(event)`. It picks sound, shake, flash and particles together,
  so that a small event never gets a big response.
- Give each important event at least two channels, for example sound and shape. Colour alone fails for some players.
- The setting "Shake and flashes" is off at first with `prefers-reduced-motion`. `effects.ts` follows it. Ask it for your own flashes too:
  `use('shake', (on) => ...)`. Never flash more than three times per second.
- Vary repeated sounds: three to five versions, and a random pitch within 5 percent.
- Send every sound into a channel of `sound.ts`. It also starts the audio at the first tap or key, because browsers block it before.
- Teach by the first ten seconds of the level, not by a page of text.

## Text and buttons over the game

`hud.ts` in the 3D templates follows these rules, and its `auditHud()` reports text that overlaps or is cut off.

- The layer has `pointer-events: none`, and only buttons turn it back on. Otherwise the game under it gets no taps.
- Order by need: staying alive first, then the goal, then feedback. Goal and time go top left, score and the menu button top right, touch
  controls into the lower corners. A message stands about 18 percent from the top, not in the middle of the action.
- Use `font-variant-numeric: tabular-nums`, or the score jumps sideways. Try the longest value at 390x844.
- Buttons for fingers are at least 44 CSS pixels wide and high. Respect `env(safe-area-inset-*)` on all four sides.
- Release a touch button on `pointerup`, `pointercancel`, `lostpointercapture` and `blur`, or it stays pressed.
- Text is at least 18 pixels high at 1080p, with a contrast of 4.5 to 1.
