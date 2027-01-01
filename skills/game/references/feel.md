# Feel

The rows marked Rules and the camera belong to the first grey version, all else comes after the rules are fun with circles. The numbers are starting values from taste, not measurements. Put them into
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
| Camera follow | Look a little ahead, never snap. Behind a figure: `third-person.md`. From the side or from above: `glide.ts`, in `phaser.md` | View |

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
- **Fire once.** For a cue on a timeline test `previous < cue && cue <= now`. Skip it when the time jumped by more than 0.25 s. In the rules too: a call for help that waited for `time === due` never came.
- **Gamepad:** `pad.vibrationActuator?.playEffect('dual-rumble', { duration: 180, strongMagnitude: 0.3, weakMagnitude: 0.3 })`.
  For a heavy hit use 250 ms and 0.9.

## Even on every screen

The rules go in 60 steps a second. A screen of 144 pictures shows each step two or three times, and everything trembles, most of all with a camera that follows.
**No test in `?test=1` shows it,** because there time goes in whole steps. Measured with the starter at 144 pictures a second: the speed of the player changed by 200 percent from one
picture to the next, and by less than 0.1 when drawn between two steps. The price is a picture that is at most one step, 17 ms, behind the rules.

`harness.shown` is that picture, and `between()` in `sim.ts` says what is mixed. Change it with your `State`:

- **Mix** places, times and turns. A turn goes the short way round, or a body spins once when its angle jumps from 180 to -180 degrees.
- **Never mix** a pose, the time inside a pose that has just changed, a jump to another place, a cut in a film, or something born in this step. They come from the last step.
- `trembles` in `tests/pace.ts` runs the real loop at 60 to 144 pictures a second, even and uneven, and fails above 1 percent. Call it in `tests/bot.ts` for each thing that moves by itself: a door, the camera, the eye of a film.
- Where a body leaves a list, those behind it move up. Find the last place of a body by its number and never by its place in the list, in `between()` and in the view: `still` in `parts.md`.
- The camera reads `harness.shown` too, never `sim.state`. One follows the picture and the other the rules, so together they tremble again.

**A follower stays behind.** A camera, a hip or a door on `x += (goal - x) * (1 - Math.exp(-k * dt))` is `speed / k` late while the goal moves: at 3 m/s and k = 6 half a metre. A stiffer
one trembles. Aim ahead instead, at `goal + speedOfGoal / k`. Then it arrives without delay and stays soft.

**Never start a running clip again from its beginning,** or the body jumps: "In three.js" in `characters.md` of `playreel:assets`.

## Rules

- Send all feedback through one function, such as `feedback(event)`. It picks sound, shake, flash and particles together,
  so that a small event never gets a big response.
- Give each important event at least two channels, for example sound and shape. Colour alone fails for some players.
- The setting "Shake and flashes" is off at first with `prefers-reduced-motion`. `effects.ts` follows it. Ask it for your own flashes too:
  `use('shake', (on) => ...)`. Never flash more than three times per second.
- Vary repeated sounds: three to five versions, and a random pitch within 5 percent.
- Send every sound into a channel of `sound.ts`. It also starts the audio at the first tap or key, because browsers block it before.
- Teach by the first ten seconds of the level, not by a page of text: "First minutes" in `levels.md`.
- Movement, jump and camera act on the press, menus on the release. No smoothing on aim or on a camera that a hand moves. Count the steps from the key to the first change:
  with `advance(17)` it is one, and `tests/play.spec.ts` asks for it. The rest, screen and keyboard, shows only a film of finger and picture at 240 pictures a second.

## Text and buttons over the game

`hud.ts` in the 3D templates follows these rules, and its `auditHud()` reports text that overlaps or is cut off.

- The layer has `pointer-events: none`, and only buttons turn it back on. Otherwise the game under it gets no taps.
- Order by need: staying alive first, then the goal, then feedback. Goal and time go top left, score and the menu button top right, touch
  controls into the lower corners. A message stands about 18 percent from the top, not in the middle of the action. One that is no longer true leaves the queue. A question that waits for an answer is a page of its own.
- Use `font-variant-numeric: tabular-nums`, or the score jumps sideways. Try the longest value at 390x844.
- Buttons for fingers are at least 44 CSS pixels wide and high. Respect `env(safe-area-inset-*)` on all four sides.
- A button must not wait for `click`: the browser may give none to a finger while another one is down. `touch.ts` in the web template takes care of it.
- Release a touch button on `pointerup`, `pointercancel`, `lostpointercapture` and `blur`, or it stays pressed.
- Text is at least 18 pixels high at 1080p, with a contrast of 4.5 to 1.

## Phones

The web template follows the first three rules, and its tests check them at 390x844 and 744x340.

- **No zoom by accident.** A page that grew in a menu cannot be made small again over the game. Every element needs `touch-action: pan-x pan-y`, the game `none`. The page alone is not
  enough: on the iPhone a box that scrolls forgets the ban of its parents ([WebKit](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/style/StyleAdjuster.cpp), `computeUsedTouchAction`), and
  `manipulation` allows zoom. WebKit also needs `preventDefault()` on `gesturestart`, and since iOS 10 it ignores `user-scalable=no`. Read in the sources, not yet tried on an iPhone.
- **Text that is written into** has at least 16 pixels, or the iPhone zooms in to it.
- **A swipe that begins on a slider moves the list,** not the value. `touch-action` does not do this: Chromium 161 sets the value at the first touch, whatever it says. `touch.ts` remembers
  the value on `pointerdown` and puts it back on `pointercancel`, which comes when the list moves. If you draw your own slider, decide by the direction after the first 8 pixels.
- Put the buttons on the arc of each thumb, near the lower corners. Keep displays small and at the edges, never over the hero, who stands in the middle.
- A game that needs width asks for the phone to be turned. Turned with CSS instead, Chromium no longer moved lists and sliders.
