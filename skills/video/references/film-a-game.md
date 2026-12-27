# Film a running game

Read this for a trailer, a store clip or a film of a fault, when the game has the test hook `window.__GAME__` of the web template. A recording of
live play drops pictures when the computer is busy. Here the clock of the game waits for each picture, so even a slow computer gives a smooth film,
and the same seed gives the same film again.

Run it in the folder of the game. It starts the dev server and a visible Chromium window by itself:

```
node "<this skill>/scripts/film-game.mjs" route.mjs -o out/take.mp4 --seed 1
node "<this skill>/scripts/check-video.mjs" out/take.mp4 --sheet out/take.png
```

Then open the sheet, and the moments that matter at full size. A number instead of the route, such as `5`, films five seconds without a key.
`--scenario name` begins in a state that takes long to reach, `--query off=grain` adds to the address, `--url` takes a server that already runs.

```js
// route.mjs
export default async ({ page, film, until, mark }) => {
  await film(0.5);                                          // seconds of film
  await page.keyboard.down('Space');                        // real keys, as in a test
  await until((s) => s.phase === 'playing', 1);             // films until the state fits, here for 1 s at most
  await page.keyboard.up('Space');
  mark('start');                                            // its second is printed at the end
  await page.keyboard.down('ArrowRight');
  await until((s) => s.player.x > 900, 5);
  await page.keyboard.up('ArrowRight');
  await film(1);
};
```

**Looking for a rare moment,** such as a fall that catches an edge? Do not hunt for it with keys. Let the rules play thousands of random rounds without a browser, stop at the first that has it, and keep that round with
`createRecorder` from `replay.ts`. Then `__GAME__.replay(round, seconds)` shows exactly that moment.

## Rules, each with its reason

- **Wait for a state, not for a picture number.** After the next change to the rules picture 212 shows something else. `until` finds the moment again, and
  stops with an error when it never comes.
- **Only forwards.** A game cannot show second 7 before it has played second 6. Tools that ask for frames in any order or in parts, such as
  HyperFrames, do not fit. Film first, then use the finished file there as a clip.
- **`advance(ms)` must run the rules before its first `await`,** as the template does. The picture is taken straight after.
- **Effects follow the clock of the draw loop.** The script holds `requestAnimationFrame`, `performance.now()`, `Date`, `Math.random()` and the
  animations of the page. An animation that still runs when the loading is over begins anew, one that has ended or is paused stays as it is. It does not
  hold `setTimeout`, `setInterval`, a `<video>`, a worker or an answer from the network. An effect with one of these differs from take to take.
- **Use `--fps` 60, 30, 20 or 15.** The rules of the template run 60 times a second. At 24 a picture gets two or three steps by turns, so the motion is
  uneven, and at 120 every second picture shows the same moment.
- **The film has its name only when it is whole.** Until then it is `take.part.mp4`, and an error removes it. So no half film is taken for a finished one.
- **No sound.** `mark()` prints the seconds where a sound belongs. Lay it under the film as `sound.md` describes.

To test your own game, film the same route twice. The two lines must be the same:

```
ffmpeg -v error -i out/one.mp4 -f md5 -
ffmpeg -v error -i out/two.mp4 -f md5 -
```

If not, `compare.mjs` in `playreel:playtest` shows where two pictures differ.

## Colour

ffmpeg turns pictures into video with the old matrix bt601 and writes no tag, unless it is told otherwise. A player then guesses, and red and green shift a little.
Say both, the matrix and the tags. `film-game.mjs` does it, and for your own pictures it is:

```
ffmpeg -framerate 60 -i shots/%04d.png -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" -c:v libx264 -crf 16 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart film.mp4
```

Tags alone on a film that was made with bt601 make it worse: the film then claims a matrix that it does not have. Render it again from the pictures.

## One wrong picture

`check-video.mjs` lists under `stray` where the picture jumps and is back after one to three pictures: a black frame, a missing texture, an object in the
wrong place for a moment. A cut, a flash that fades and noise stay quiet. A flash of one to three pictures, or a thing that shoots past, looks the same as a
fault. Look at it, and when it belongs there, name its second: `--known 1.25,3.5`.

It misses a wrong first or last picture, a wrong picture during a fast camera move, and things much smaller than a block, which is 1/18 of the picture.
Look at those yourself.

## What was tried

The 2D web template on Linux, in a visible Chromium window, with a route like the one above, and with a CSS transition of random length and an endless CSS
animation added to its page. Two takes of seed 1 were the same file, byte for byte. Seed 2 gave another film. A take of 212 pictures at 1280x720 took about
40 seconds. The same page then got an animation that had ended, one that was paused and later let go, one that was stopped in the middle of the take and one
at double speed. Each stood or moved as it should, and two takes were again the same file. The start of its own dev server was tried only with a stand-in for
the browser. The 3D and cinematic templates, WebGPU, `--headless`, `--scenario`, macOS and Windows were not tried with it.

The check for wrong pictures was quiet on 10 real films and found a black picture and a red box planted in each of them.
