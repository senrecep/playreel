# Playing with the body

`templates/body-control/body.ts` turns the webcam into `{ lean, crouch, armsUp, jump, seen }`. Use it for games with a
few big moves, such as dodging, ducking and jumping. Do not use it for aiming or for anything that needs exact timing.
Always keep the keyboard and touch, because many players have no camera, no room, or cannot make these moves.

## Install
Run these in the game folder. They use only Node and its npm, so no shell tools are needed on Windows, macOS or Linux.
```
npm install -E @mediapipe/tasks-vision@1.5.0
node -e "const f=require('fs'),m='node_modules/@mediapipe/tasks-vision/',w='vision_wasm_module_internal.';f.mkdirSync('public/pose',{recursive:true});for(const n of ['LICENSE','NOTICE','wasm/'+w+'js','wasm/'+w+'wasm'])f.copyFileSync(m+n,'public/pose/'+n.replace('wasm/',''))"
node -e "fetch('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task').then(r=>r.arrayBuffer()).then(b=>require('fs').writeFileSync('public/pose/pose_landmarker_lite.task',Buffer.from(b)))"
```
Copy `body.ts` into `src/`. Check that the model has 5,777,746 bytes. Copy the wasm files again after each package update.

## Wire it into `input.ts`
Add `<button id="camera">Play with your body</button>` to `index.html`, on top of the game. Then, in `createInput()`:
```ts
import { startBody } from './body.ts';   // At the top of the file.
let body: ReturnType<typeof startBody> | undefined, jumped = false;
const button = document.querySelector<HTMLButtonElement>('#camera')!;
button.addEventListener('pointerdown', (e) => e.stopPropagation()); // Or the click also starts the game.
button.addEventListener('click', async () => {
  button.blur(); // Or Space presses the button again.
  if (body) { body.stop(); body = undefined; button.textContent = 'Play with your body'; return; }
  body = startBody();
  button.textContent = 'Turn the camera off';
  if (!await body.ready) { body = undefined; button.textContent = 'No camera. Use the keys or touch'; }
});
const b = body?.read() ?? { lean: 0, jump: false };         // From here on: in the function it returns.
if (b.jump && !jumped) start = true;                        // and: x = keys || pointer || b.lean
jumped = b.jump;
```
- While `seen` is false, show "Stand still with your head, hips and hands in the picture". One still second calibrates it.
- `jump` stays true while the player is in the air, like a held key. The lines above act on the moment it becomes true.
- It calibrates again after three seconds without a player. Call `calibrate()` yourself at the start of each round.

## Tell the player before you ask for the camera
> The camera sees how you move. The pictures stay on this device and are not saved. The motion software sends Google
> technical numbers, such as your type of system and how fast it runs. You can turn the camera off at any time.

The package notice says that you must get informed consent for these numbers where the law asks for it. In a test,
version 1.5.0 sent 89 bytes to `odml.pa.googleapis.com` after 60 seconds, without any picture. To stop it, let your host
send the header `Content-Security-Policy: connect-src 'self'`, then drop that sentence. This worked in Chromium. A
`<meta>` tag with the same rule did not stop it.

## Numbers to start from
Distances are in torso lengths, from shoulder to hip. Change `RANGE` and `JUMP` in `body.ts` after a real player has tried it.
Latency: an answer took 17 ms on an Apple M3 Pro, 30 times a second, in a worker, while a nearly empty page kept 60
frames a second. The camera adds its own delay, which this test cannot show. Give moves more time than keys need.

| Value | Starts | Full | In the test film |
|---|---|---|---|
| `lean` | 0.06 | 0.28 | A clear lean gave 0.7 to 0.85 |
| `crouch` | 0.12 | 0.5 | Hips 36 cm lower gave 0.8 to 1. A step 0.5 m closer gave 0.05 |
| `armsUp` | 0.1 | 0.8 | Both arms up gave 1 |
| `jump` | 0.16 | | A 30 cm jump was seen 0.12 s after take-off |

## Test it without a person
Film yourself, or render a rigged body, and convert it: `ffmpeg -i me.mp4 -vf scale=640:480 -r 30 -pix_fmt yuv420p tests/player.y4m`.
Start the film with four still seconds. Chromium plays it as the camera, in a loop. Keep it out of git, it is large.
In a Playwright test, put these flags in `launchOptions.args`: `--use-fake-device-for-media-stream`,
`--use-fake-ui-for-media-stream` and `--use-file-for-fake-video-capture=tests/player.y4m`.
Click the button, then poll `player.x` until it moves. Test the refusal with `--deny-permission-prompts` in place of
`--use-fake-ui-for-media-stream`. The library logs one `INFO:` line as a console error, so ignore that line in tests.

## Known limits
- It was tested with rendered people in Chromium and WebKit. Real rooms, loose clothes, phones and Firefox were not tested.
- Shoulders and hips must be visible, so it does not work for a player who sits behind a desk. It follows one person.
- The build is no longer one file. Ship `pose/` (20 MB) and `body-*.js` next to `index.html`, on https or localhost.
