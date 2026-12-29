# Licences

This page is a working rule, not legal advice. Terms change: open the licence page before a commercial release.

## Assets

| Licence | Private or free project | Sold or used by a business |
|---|---|---|
| CC0, public domain, Unlicense | Use | Use |
| CC-BY, MIT, Apache, OFL (fonts) | Use, with credit | Use, with credit |
| CC-BY-SA, GPL | Ask the person | Ask the person: it can bind your own files |
| Anything with NC or ND | Ask the person | Do not use |
| No licence stated | Do not use | Do not use |

One site can hold several licences. Read the licence on the page of the item, not on the home page.

## Tools

| Tool | Licence | What it means |
|---|---|---|
| Phaser, three.js, Godot, Manim, Tone.js, inkjs | MIT | Free, also in a product you sell. Keep the notice |
| Rapier, HyperFrames, Playwright, MediaPipe | Apache-2.0 | Free. Keep the notice |
| Blender | GPL | Your models and renders are yours. A script that uses `bpy` must be GPL-compatible when you share it |
| Piper | GPL | The speech is yours. Each voice has its own licence, and some forbid commercial use: see `audio.md` in `playreel:assets` |
| LYGIA | Prosperity 3.0.0 | Not for commercial work, apart from a trial of 30 days |
| GSAP | GreenSock's own licence | Free, also commercially, but not open source. Do not put it into a tool that competes with their products |
| Remotion | Its own licence | Companies of four or more people pay |
| ffmpeg | LGPL or GPL, by build | Using it is free. Shipping it inside your app has duties |
| Unity, Unreal | Their own terms | Fees depend on income. Read the current terms with the person |

**How to keep a notice.** The build removes comments from the code. Put the full licence text of each package that ends up in the page into an HTML
comment in `index.html`, which stays, and look for it with `grep` in `dist/index.html`. The text inside a comment may not contain two hyphens in a row.
`ledger.mjs credits` covers art and sound, not packages.

## Generated content

- Some open models forbid commercial use or exclude whole regions. Among them: MusicGen, XTTS-v2, F5-TTS,
  FLUX.2 klein 9B, Qwen-Image-2.1, Hunyuan3D, HY-Motion and HunyuanVideo-Foley. FLUX.2 klein **4B** is Apache-2.0.
- The code of TRELLIS.2 and Pixal3D is MIT, but their normal setup loads parts that are not for commercial use.
- Sound effects from ElevenLabs may be part of a game or film. They may not be shared as separate files, so keep them out of a public repository.
- Clone a voice only when its owner has agreed.
- Steam and other shops ask whether a game holds AI-generated content. The ledger from `playreel:assets` answers that.
