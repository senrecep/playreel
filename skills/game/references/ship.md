# Build and ship

## One HTML file

`npm run build` writes `dist/index.html` with code and imported assets inside. It opens from a link, a mail
attachment or a file. Above about 15 MB, build separate files instead: remove `viteSingleFile()` from `vite.config.ts`.

Before you share it:

1. `PLAYREEL_BUILD=1 npm run play` passes. It tests a production build that still has the test hook.
   In PowerShell: `$env:PLAYREEL_BUILD=1; npm run play; Remove-Item Env:PLAYREEL_BUILD`.
2. `node "<this skill>/../assets/scripts/ledger.mjs" check --commercial` passes, and the game shows its credits.
3. The title, the icon and the description in `index.html` are yours.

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
- **Your own site:** any static host works.
- **Desktop:** wrap it with Electron, or with Tauri for a light 2D game. If desktop is the main target, use
  `playreel:godot` from the start.
- **Phone:** try the browser first, with `viewport-fit=cover` and touch input. Capacitor turns it into an app.

itch.io, Electron, Tauri and Capacitor were not run while this page was written.
