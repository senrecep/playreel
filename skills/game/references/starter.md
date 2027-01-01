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
  message to you. For a public game add a form that sends it: `accounts.md`.
- **Fingers.** `touch.ts` presses buttons by itself, so give yours a normal `onclick`. A button in play acts at once, one in the menu when the finger leaves without a
  swipe. Zoom with two fingers is off everywhere: "Phones" in `feel.md`.
- **A hidden player.** `audit()` asks the page what lies at the place of the player, with `hidden(x, y)` from `harness.ts`. Give it the place of your hero.
- **Keys and words.** `ACTIONS` in `input.ts` is the one table of keys: the game reads it and the menu lists it. What an action is called, and every other word on the screen, stands in `text.ts`, and TypeScript names what
  is missing. For another language translate that file, and in `index.html` the title, the description, "Loading", "Try again" and the two messages, because those must be there when no module loads. `offroad`, `race`
  and `third-person` bring a `text.ts` of their own. Before you add a key, look for one that has nothing to do in that place: fingers and gamepad have it already.
- **Help for players.** "Game speed" (100, 75, 50 %) makes the same steps come slower, so rules, bot and replays do not change. With shared scores or several players take out its row in `settings.ts` and its line in `harness.ts`.
  "Pictures per second" is in 3D only.
- **Loading.** The name and the look are in `index.html`. Report real steps, `await progress(0.4)` before each heavy one. It waits for one picture. Move
  only `transform` and `opacity`, because anything else stands still while the page is busy. `harness.ready()` takes the screen away. `progress(0.4, 'A tip')` puts a line under the bar.
- **A card that refuses a part.** `WebGPURenderer` tells the console alone, leaves the thing out and goes on. The views with WebGPU call `watchCard(renderer)` from `card.ts` behind `await renderer.init()`: the player reads it once and may go on with WebGL 2. The list
  `refused` has the reasons, for your feedback and your tests.
- **A failed start** and **a lost graphics card** show a message. The listeners stand in `index.html` before the modules, because a module that fails to load
  never runs its own. The first error stands under the message, because a picture of the screen is often all a player can send. WebGL reports a lost card to the page. `WebGPURenderer` does not, so the cinematic `main.ts` passes it on from `onDeviceLost`.

## Files that come later

The one-file build holds everything, so a game of more than a few megabytes is better made with `npm run release`, its models in `public/`. Split them: **start** is what stands in the first picture and what the rules need, **later** is the rest.

```ts
import { createDownload } from './download.ts';
const files = createDownload(({ done, seconds }) => progress(done * 0.8, seconds === null ? '' : `${seconds} s`)); // the last fifth is for building
const got = await files.start([{ url: 'hero.glb', bytes: 2_400_000 }, { url: 'birds.glb', bytes: 300_000, optional: true }]);
const hero = await loader.parseAsync(await got['hero.glb']!.arrayBuffer(), '');
files.later('castle.glb').then(build); // a light shape stands there until then
```

- The bar counts bytes on the disk. A second try begins at the first byte again, and only what is new moves the bar.
- **The trap: an optional file that breaks at the same place each time.** A bar that waits for all of it never ends. Here each file has three tries, a silence of 10 s ends one, and then the game goes on with `null`. So a file that falls silent holds the start for half a minute: what can come later belongs to `later`. One that the game needs ends the start, and the screen names it.
- A late file that fails is asked for again after 10 s, then 20, then 40, so a broken one does not eat the data of a phone.
- What comes later joins a scene that is already drawn, so make its shaders before you show it: "Compile before play" in `fast.md`. Play with the later files blocked too: no wall may be missing because its picture is.
- `node tests/download.ts` runs it against lines that break, fall silent and fail. A phone on a real bad line was not tried.

## Checks for a game that has grown

Each says in its first lines how to use it. The first two and the last want the hook of the template, and the first two three.js as well.

| You want to know | Run | The trap |
|---|---|---|
| Does he stop where nothing stands, or walk through what does? | `scripts/walls.mjs start,cave --legs 40` walks at random with real keys and looks at the drawn triangles | The edge of the world is an invisible wall too, and a coin may be walked through: read the list. In the third-person example two planted faults were both found in 50 walks, in a minute and a half, and without them it named only a lamp that one may walk through. After a repair try every way that was open before, because one repair often closes another |
| Do palms, knees and soles touch the ground? | `scripts/touch.mjs --parts hand_l,calf_l,foot_l flat,slope --keys KeyW` | A clip that is right on level ground hangs in the air on a slope. Measure the skin and not the joint: a wrist was right and the palm 4 to 7 cm too high |
| How long does he see nothing new? | `scripts/rhythm.ts`, copied into your tests, lets your own rules walk, and `best` finds the one place where a new thing helps most | Metres flatter: breath and slopes made 14 planned seconds into 50. Measure ways beside the line too |
| Are the rules the same after a rewrite? | `scripts/same.ts`, copied into your tests with your own keys: `git worktree add ../old HEAD`, then `node tests/same.ts ../old` | It proves only what the rounds go through: put save, sleep and every scene into `BETWEEN` |
| Is a key or a mail address in the repository? | `scripts/secrets.mjs`, or as a hook before each commit | A key that was pushed once is known. Make a new one |
| Does it draw in Firefox and Safari? | `scripts/browsers.mjs start` | "Other browsers" in `devices.md` of `playreel:playtest` |

The page tests ran with Phaser and with the plain 3D view in Chromium on Linux, without a graphics card and with an RTX 4060. A lost WebGL card was real, by
`WEBGL_lose_context`. For WebGPU only the call was tried. A shader that WebGPU refuses was real, in the third-person example: the notice came, and its button brought the game back with WebGL 2. In Firefox 162 one second of play drew the same picture, and the page tests were not run there. Screen readers, Safari and a real phone were not tried, and nobody has listened to the tones.
