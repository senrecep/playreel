# Phones, old browsers and slow machines

Read this before a game goes to people you do not know, or when it fails on a device you do not have. The faults behind these rules came from one
desert game with three.js 0.187.0 and WebGPU, whose tests all passed.

The tests of the web template already do the slow processor, two fingers, zoom and 744x340. For your own game or another one:

| Check | How | What only this one shows |
|---|---|---|
| A slow machine | Slow the processor down 5 to 6 times and watch the whole start: `const cdp = await page.context().newCDPSession(page)`, then `await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })`. Chromium only | Work that a fast machine always finishes in time |
| Every time limit | Set each one ("start anyway after 8 s") to 0 in its own test | The path behind the limit, which never ran on your computer |
| What a repair leans on | Try each repair without it: storage blocked, no network, no sound. "The page loads again and waits" was right while the browser kept the round, and did nothing where it may not | The player whose browser is why he needs the repair |
| An old browser | `npx @puppeteer/browsers install chrome@129`, and give its path to Playwright as `launchOptions.executablePath`. Take the same pictures as with the new one and compare them | Shaders that only new browsers accept. WebGPU then leaves the thing out and the game goes on |
| Another device | Copy screen, pixel ratio, touch **and** user agent. `devices['Pixel 7']` of Playwright sets all four | Libraries choose another path by the name of the browser: `WebGPUBackend.js` of three.js compares shadows differently when it reads "Android" |
| The real size of a phone | Lying down, with the bars of the browser: about 744x340, not 844x390. Ask for more than "it fits": is the hero in view, does nothing cover him, can the thumbs reach every button | Displays over the head of the hero |
| Turning the phone | Change the size of the page while it still loads, and again in play | A picture that fills half of the screen |
| Two fingers | Hold the stick with one finger and press every button with another, with `Input.dispatchTouchEvent` over CDP. `page.touchscreen` has one finger | Buttons that wait for `click`: browsers may give none while another finger is down |
| Zoom by accident | Read the computed `touch-action` of every element. Artificial fingers did not zoom even an empty page in Chromium | A menu that lets the page grow, which the player cannot undo in the game: "Phones" in `feel.md` of `playreel:game` |
| Heat | Measure the frame rate again after 5 to 10 minutes of play on a real phone | One phone showed 60 frames per second at first and about 40 four minutes later. Heat is the likely cause, not a proven one |

- **Look before you trust a speed.** A scene with missing parts is fast. One phone reported 13 to 16 frames per second while most of the scene was not drawn, and 3 to 5 when it was.
- **Collect the errors of the graphics card in every run** and let the test fail on one. `three.md` in `playreel:game` says where they arrive.
- **Ask for a screenshot.** From a device you do not have it may be the only evidence, so the error on the screen must name its cause, the version and the browser. Look at all of it: what the player did not mention may be the larger fault.
- **Try the advice too.** A message was to say "close the browser". Loading the page again turned out to be enough.
- An emulated phone has your graphics card and your browser engine. Say which real devices were tried, and that the others were not.
