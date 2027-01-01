# Build and ship

## One HTML file

`npm run build` writes `dist/index.html` with code and imported assets inside. It opens from a link, a mail
attachment or a file. This is right for jams, artifacts and games up to about 15 MB.

Before you share it:

1. `PLAYREEL_BUILD=1 npm run play` passes. It tests a production build that still has the test hook.
   In PowerShell: `$env:PLAYREEL_BUILD=1; npm run play; Remove-Item Env:PLAYREEL_BUILD`.
2. `node "<this skill>/../assets/scripts/ledger.mjs" check --commercial` passes, and the game shows its credits.
3. The title, the icon and the description in `index.html` are yours: `npm run live` names what is left over. For a link in a chat add `og:image`, a real picture of the game, 1200x630, with its full address. Look at it as small as a thumb.
4. Somebody who has never seen the game reads the page that presents it and says what it is. Somebody else tries each claim on that page in the game.
5. Look as a stranger does, who has seen many games made with AI: hands, wrists and steps from near, the sound that comes again and again, a weak machine. Would he open it a second time?

## Separate files, for a game that gets updates

A browser asks for a page again at each visit. When one line of a 50 MB page changes, everybody downloads 50 MB again. Cloudflare Workers also
take [at most 25 MiB per file](https://developers.cloudflare.com/workers/platform/limits/) (read on 2026-12-24). Then use:

```
npm run release     # writes dist-release/
npm run update      # builds two versions, updates from one to the other and checks that the round goes on
```

- `index.html` has a few KB. Every other file has a name made from its content, so browsers may keep it for ever.
- `_headers` says so, in the form that Cloudflare and Netlify read. On Cloudflare browsers ask again
  for all other files by default. Netlify's default was not read. On another server set it yourself: `/assets/*` gets `public, max-age=31536000, immutable`, `index.html` and `version.json` get `no-cache`.
- `version.json` holds the version, which is made from the page, so you have no number to raise. An open game asks for it when the player
  comes back to the tab and every 5 minutes. For another version it shows "A new version is ready" with "Update" and "Later". It never interrupts, and "Update" saves the round first.
- Import large files with `?url`. With `?url&inline` they stay inside the script. Files in `public/` keep their names, so a change there is no
  new version and may come late.
- A part that the game loads late can be gone after an update. The notice then comes at once, but the game must survive the missing part.

- **A part that waits for the file that waits for it never starts, and there is no error.** `main.ts` says `await import('./late.ts')` at its top level, and `late.ts` takes a value from `main.ts`. In a large game the bundler
  had put a shared file into the waiting one, so only the release build stood still and the dev server ran. Let a late file take only types from the game, or put what both need into a third file, and open every late part in the release build too.
- **After publishing ask for every file, more than once.** New files can answer 404 for a minute, so do not go back after one error, and never leave the question out. How to ask without getting the stored 404 again: "Traps" in `cloudflare-publish.md`.

How to publish on Cloudflare: `cloudflare.md`. The update test ran against a small server with these headers. `wrangler dev` sent them too.
The template itself was not deployed to Cloudflare or Netlify.

**The first start on a slow line.** 41 MB took 43 seconds at 9 Mbit/s, before anybody could play. `npm run live -- --slow` prints `secondsUntilPlay` on such a line, beside `megabytes`, `longestMs` and `over50`, the
pictures above 50 ms. That is a target and no measured limit. Compare them with the last release, because the median hides a single pause.
Work behind the loading screen makes the start longer and the first minute smooth. Show the person both numbers and let him choose.

- Write down two lists: what the first minute needs, and what may come while the person plays, such as far places, music and large textures. Load the second list after the start.
- Test the start with the second list held back and with one of its files missing. The game must run with a stand-in. The stand-in shows everything that
  is solid: where the rules stop the player and nothing is drawn, he meets an invisible wall.

## Let the person play while you work

The dev server reloads the page at every edit and throws the player out. Give a built copy on its own port:

```
npm run stable                         # on the computer with the game: builds, then serves http://localhost:4180
npx vite build --mode playtest --outDir dist-play   # there too, in a second terminal: puts a new version in place
```

The open page does not reload by itself. The person reloads when it suits them, and the round goes on. This copy has the sliders (T) and "Save replay", and so the test hook too: it is a preview, never the release.

**From another device.** Say for every command on which computer to type it.

| Way | On the computer with the game | On the other device |
|---|---|---|
| SSH, for a laptop | `npm run stable` | `ssh -N -L 4180:localhost:4180 user@game-computer`, leave it open, then open `http://localhost:4180` |
| Same Wi-Fi, for a phone | `npm run stable -- --host`. It prints a "Network" address | Open that address |

Browsers give WebGPU only to `https` and `localhost`. So a WebGPU game needs the SSH way, or it falls back to WebGL. With `--host` everybody in the same
network can open the game. `npm run stable` was run on Linux, the two ways to other devices were not.

## As a claude.ai artifact

A game can be an artifact: a page on claude.ai that starts private and that the person shares when they choose. The single
HTML file from `npm run build` fits as it is. Publish it with the artifact tool of the session, and read that tool's own
guide first, because these limits can change. They were read on 2026-12-23.

- One page can hold up to 16 MiB. Larger games use several files, loaded by relative path: 32 MiB for each file, and up to
  256 files and 64 MiB in one publish call. More files can follow in a second call.
- The page cannot fetch from other sites. Put assets into the page or beside it. Scripts may also come from cdnjs, jsDelivr and
  unpkg, fonts from Google Fonts.
- Pictures as PNG, JPEG or WebP, sound as MP3 or WAV, video as MP4 or WebM.
- It runs in a sandboxed frame. Start sound, fullscreen and pointer lock from a click. `alert()` and downloads do not work, and
  `localStorage` can throw, so wrap it in `try`. `story.md` has a tested module for saves.
- Give the page a real `<title>` and one `<meta name="claude:search" content="...">` that says what the game is.
- For large data show the progress in megabytes, and try again when a file fails. A black screen for ten seconds looks broken.

## Where to

Publishing is visible to others. Ask first, and let the person press the button or approve the exact command.

- **itch.io:** zip the content of `dist` so that `index.html` is at the top level. Choose "This file will be played in
  the browser". `butler push dist user/game:html5` uploads later versions.
- **Your own site:** any static host works. Without a server, or when the game needs saves on every device, scores or rooms, read `cloudflare.md`.
  A `Content-Security-Policy` stops text that gets into the page from running as code. Set it with the first release. The code, and a rule under which both starters ran: "Content rule" in `accounts.md`. `-Report-Only` is only for the first look. Then play the whole game under the real rule: in one game the first stayed quiet, because what workers report does not reach the console of the page, and under the real rule it did not start.
  In `script-src` WebAssembly needs `'wasm-unsafe-eval'`, and the script that stands in `index.html` itself needs its hash. Workers made by a loader need `worker-src blob:`. The KTX2 decoder of three 0.187.0 writes functions as text and asks for `'unsafe-eval'`, which opens the door again: change those two places in the build instead, or take WebP. That decoder was not tried with the rule of `accounts.md`.
- **Desktop:** wrap it with Electron, or with Tauri for a light 2D game. If desktop is the main target, use
  `playreel:godot` from the start.
- **Phone:** try the browser first. `devices.md` in `playreel:playtest` lists what to check. Capacitor turns it into an app.

itch.io, Electron, Tauri and Capacitor were not run while this page was written.
