# What the template already has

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
  and `third-person` bring a `text.ts` of their own. Before you add a key, look for one that has nothing to do in that place: fingers and gamepad have it already.
- **Help for players.** "Game speed" (100, 75, 50 %) makes the same steps come slower, so rules, bot and replays do not change. With shared scores or several players take out its row in `settings.ts` and its line in `harness.ts`.
  "Pictures per second" is in 3D only.
- **Loading.** The name and the look are in `index.html`. Report real steps, `await progress(0.4)` before each heavy one. It waits for one picture. Move
  only `transform` and `opacity`, because anything else stands still while the page is busy. `harness.ready()` takes the screen away.
- **A failed start** and **a lost graphics card** show a message. The listeners stand in `index.html` before the modules, because a module that fails to load
  never runs its own. The first error stands under the message, because a picture of the screen is often all a player can send. WebGL reports a lost card to the page. `WebGPURenderer` does not, so the cinematic `main.ts` passes it on from `onDeviceLost`.

The page tests ran with Phaser and with the plain 3D view in Chromium on Linux, without a graphics card and with an RTX 4060. A lost WebGL card was real, by
`WEBGL_lose_context`. For WebGPU only the call was tried. Screen readers, Safari, Firefox and a real phone were not tried, and nobody has listened to the tones.
