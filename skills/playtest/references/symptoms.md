# From a symptom to its cause

Read this when a picture is wrong and no error appears. The rows marked with * happened while this project was built. The others
come from other people's reports and from the source of the libraries.

| You see | Look here first |
|---|---|
| Black canvas, no error | Log the canvas size, the camera position and `renderer.info.render.calls`. 0 calls: nothing is in view, so check camera, near and far. Many calls: light, material, or an element on top |
| Black only with bloom, or from one angle | A NaN in a shader. Write `pow(max(x, 0.0001), p)` and never normalise a vector of length zero |
| A metal model is black * | `scene.environment` is missing |
| One part of a GLB is black | It carries vertex colours that were meant as a mask. Set `material.vertexColors = false` and `needsUpdate = true` |
| All instances are white with `WebGPURenderer` * | `instanceColor` was made after the first frame. Make it together with the mesh |
| One thing is missing on another computer, its shadow is there, and the game shows no error | WebGPU refused its shader, which the browser writes only to the console there. Open the game in an old Chrome: `devices.md`. Often `smoothstep` has its larger limit first: write `smoothstep(low, high).oneMinus()` |
| The start fails only on slow devices | Something shared was changed across an `await`, and a frame was drawn in between: "Traps of WebGPURenderer" in `three.md` of `playreel:game` |
| The page grew on a phone and does not shrink back | A box that scrolls allows zoom again on the iPhone. See "Phones" in `feel.md` of `playreel:game` |
| "Feedback loop" error from WebGL | A mesh shows the texture that is being drawn. Hide it during that pass |
| Taps and drags do nothing | An HTML layer lies on top. Give it `pointer-events: none`, and `auto` on its buttons |
| A key or a touch button stays pressed | `pointercancel`, `lostpointercapture` or `blur` is not handled |
| A touch button does nothing while the other thumb is on the stick | It waits for `click`. Use `pointerdown` |
| Everything is twice as fast after a restart | Two loops or two sets of listeners are running |
| A character lies on its face with a new clip | The clip was made for another rest pose. Read `characters.md` in `playreel:assets` |
| Works in development, empty after the build | Absolute paths. Set `base: './'` in Vite and load assets by relative path |
| The picture shows another game * | An old server still holds the port |
| Something exists twice, or a change has only half an effect, and a fresh start is fine | The dev server ran while files changed and gave one module out under two addresses. Start it anew before each test run |
| A test fails only while the computer is busy | It waits on the clock of the game for something that fades on the real clock, or the other way round. Let both use one: `harness.clock` in the web template |
| A test fails now and then | Do not run it again and call it passed, and do not only give it more time. Look at the picture of the run that failed: what does it wait for, and who is late, the game or the browser? Wait for the state and not for half a second. Needs the fault a wind or a hill? Then the test sets them up itself, each time |
| A test fails only against the release build | Often the test: it reads a scene or a hook that the release does not have, or waits for a fixed time. Run each new page test against both builds once |
| A number is just above its limit | Something came in. Find it before you move the limit: here two things that were wanted had been added beside the lamp, and its shadow was fine |
| A repair changes nothing | It may still be right: one invisible wall had three causes on one spot. Print what the rule reads there, value by value, before you take the repair back |
| `http://localhost:5174 is already used` | Another program holds the port. Change both numbers of `port` in `playwright.config.ts` |
| A long streak across the picture after a restart * | The trail joined the old place to the new one. Reset it |
| A foot or a hand flies off for a moment when a pose ends | The new pose inherited a value of the old one, such as the last footprint, 22 m uphill after a slide. Keep such values fresh during the pose, or set them anew when it ends |

## Is there anything in the picture at all?

Scale the picture to 160 by 90, keep the upper four bits of each colour, and measure the share of the most common colour:

```
ffmpeg -nostdin -v error -i shot.png -vf scale=160:90:flags=neighbor -frames:v 1 -f rawvideo -pix_fmt rgb24 - | node -e "
const b = require('fs').readFileSync(0), n = new Map();
for (let i = 0; i < b.length; i += 3) { const k = (b[i] >> 4) << 8 | (b[i + 1] >> 4) << 4 | b[i + 2] >> 4; n.set(k, (n.get(k) ?? 0) + 1); }
console.log((Math.max(...n.values()) / (b.length / 3)).toFixed(3));"
```

An empty page gives 1.000. The plain 3D starter gives about 0.65 and the cinematic one less than 0.1. The number answers only this one
question, so still open the picture.
