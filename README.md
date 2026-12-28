# playreel

Skills that let Claude Code make games, videos, animations and 3D assets, and check them by playing and looking at the result.

You describe what you want. Claude picks the engine, starts from a template that already runs, and builds it in small steps. After each
step a script plays the game or renders the video, and Claude opens the pictures before it goes on.

![A longboard rider slides around a bend on a coast road in low sun](docs/ride.jpg)

An agent made this ride in a browser from the cinematic template. It uses no downloaded models or pictures.

![One courtyard twice, flat and finished, and twelve pairs that show what each technique adds](docs/techniques.jpg)

"Make it realistic" tells Claude little, so it adds [techniques by name](skills/game/references/techniques.md), one at a time from the same camera, and keeps what a count of the pixels and a look at the pair can defend.
[One list](skills/game/references/words.md) leads from each word a person may say, from normal map to suspension, to the place that explains it.
Whole places to start from, all made by code: [a mountain lake](skills/game/references/landscape.md) where [the sun goes down](skills/game/references/evening.md), [an off-road car in the mud](skills/game/references/offroad.md),
[a wet street at night](skills/game/references/night-street.md), [a dungeon by torchlight](skills/game/references/dungeon.md) with an army of 420, and [a car race](skills/game/references/race.md) that goes from plain boxes to rain, spray and bloom in ten words.
"Fix the lag" tells it as little: for that there are [twelve words that make a game fast](skills/game/references/fast.md), from frustum culling to a town made from one number.
And a new game starts with [a budget](skills/playreel/references/brief.md) for draws, triangles and download, held by a test.

## Install

In Claude Code:

```
/plugin marketplace add senrecep/playreel
/plugin install playreel@playreel
```

Then describe what you want, in any language. Claude reads the skills itself. If it does not, start your message with `/playreel:playreel`.

To get the newest version later, run `claude plugin update playreel@playreel` in your shell and restart Claude Code.

You need Node 22.19 or newer. It was tested with Node 24. The other tools depend on what you make, and Claude tells you which ones are missing. To check them
yourself, clone the repository and run this in its folder:

```
node skills/playreel/scripts/preflight.mjs
```

It installs nothing. The commands in the skills are written for bash or zsh, so on Windows use Git Bash.

## Use it

Ask in your own words:

- "Make a small arcade game where a fox catches falling stars. I want to send it as one file."
- "Make a downhill longboard ride on a coast road at golden hour. It should look like a film."
- "Make a 20 second video that explains how a hash table works."
- "Make a video about the history of chess."
- "Film my game for a trailer, smooth even on this slow computer."
- "Make a short film in Blender: a traveller walks over desert dunes in low sun, and the wind moves the cape."
- "Film this three.js scene as a loop of 8 seconds, and prove that the end meets the start."
- "Make a photo-like walk through a desert. I reject it if the feet slide or the stones float."
- "Make a military shooting range in first person."
- "Make a game where developers fight AI agents."
- "Put my game online without a server of my own, and let two friends play in one room."
- "Add rain and a wet floor to the three.js game in this folder."
- "I need a dwarf with an axe who can walk, swing and fall over." It works the same way for people, animals and robots.
- "Model a wooden crate for my game and export it as GLB."
- "Model this chair from my front and side pictures, and measure how close it is."

| Skill | What you get |
|---|---|
| `/playreel:playreel` | The right tool for the job, and a check of your machine |
| `/playreel:game` | A browser game in 2D (Phaser) or 3D (three.js), as one HTML file, or as separate files with an update notice. Menu, settings, saved round, loading screen and touch are there from the first version |
| `/playreel:godot` | A Godot game for desktop, web or mobile |
| `/playreel:video` | An MP4, WebM or GIF made with HyperFrames, Manim, Blender or ffmpeg, or filmed from a running web game, one picture per rule step |
| `/playreel:assets` | People, animals, weapons, textures, fonts and sounds that Claude finds and checks, models from Blender, scans made light, shapes that stop the player, and a licence ledger |
| `/playreel:playtest` | A game played by script, contact sheets to look at, numbers for picture and motion, pictures judged blind, and strangers who play from pictures alone |

## How it works

- **The rules are separate from the picture.** They run without a browser or a window, so a bot can play 100 games in a few
  seconds and show whether the game can be won and lost.
- **Steps are fixed and random numbers have a seed.** The same input gives the same game, so a bug can be repeated.
- **Pictures are part of the test.** Every play test saves screenshots, and Claude has to open them. Scripts count the pixels that an effect changes, and find a
  single wrong frame or flicker in a film.
- **Your computer is not the only one.** The page tests also slow the processor down six times and press buttons with two fingers on a small screen. For old
  browsers and real phones there is [a list of checks](skills/playtest/references/devices.md).
- **Ready-made before home-made.** Claude searches a catalog of checked free packs and the open libraries behind it, shows you names, size and licence, and
  downloads after your yes. The packs are not part of this repository, which stays below 5 MB.
- **It asks before it builds.** The first questions settle what kind of game it is and what "no interface" means, and a film gets a shot brief
  with eight questions. The last one is how you would see that it failed.
- **You can turn the knobs.** Press T in a running web game for sliders of every important number, and send the changes back to Claude.
- **Each downloaded asset goes into a ledger** with its source and licence. A check fails when something is missing or cannot be sold.
- **The set can grow.** When no template or page covers your idea, Claude looks into [a checked list of about 70 tools and skill packs](skills/playreel/references/tool-list.md),
  then searches further. It tells you licence, size and risks before it adds one.
- **No server and no key are needed.** Godot, Blender and ffmpeg run from the command line. To publish a game with saves and rooms on Cloudflare you need a free
  account, and you approve each publish: [the Cloudflare page](skills/game/references/cloudflare.md) comes with a server that was tested on one computer, not yet published.

[The stack page](skills/playreel/references/stack.md) lists every tool with its version, why it was chosen, and whether it was run or only
read about.

## What to expect

- A small game or a short video takes one session. A game with a story, many levels or a cast of characters takes many. For a large one there is
  [a way to work with several agents](skills/playreel/references/big-build.md), with the times it took once.
- The cinematic template gives you low sun, haze, long shadows and motion blur without a single downloaded file. A picture close
  to a photograph also needs a rigged character, scanned textures and baked light. That is a project of its own.
- Claude cannot hear sound and cannot tell whether a game is fun. You have to judge both.
- A film from Blender renders for minutes to hours. Claude measures one frame and tells you the time first. A graphics card shortens it. Apple's
  and one from NVIDIA were tried, not those of AMD and Intel.
- The first version was tested by hand on macOS with Apple Silicon. The scripts, the web templates and the video tools also ran on Linux with
  an NVIDIA RTX 4060. What came later (menu, saves, touch, updates, the server) was run by hand on Linux only. `.github/workflows/check.yml` runs most of them again after each push: the scripts, the 2D game template and the Cloudflare server on
  Linux, macOS and Windows, the 3D and video templates on Linux. Godot and Blender are not installed there. Pages that describe something untested say so.
- The newest parts were run by hand on Linux only. The numbers of [the techniques](skills/game/references/techniques.md) come from one small
  scene on the RTX 4060. [Filming a running game](skills/video/references/film-a-game.md) was tried with the 2D template in a visible Chromium, not with the 3D
  templates. The checks for films and pictures have tests on made files; no real judges have judged blind yet.
- The phone part of the templates was tested in Chromium with artificial fingers, not on a real phone. Safari and Firefox were not tried.
- Unity and Unreal have one page that says where to start. Nothing there was tested.

## Work on it

```
node tests/scripts.mjs
claude plugin validate .
```

The first command tests the helper scripts and the links between the skills. It needs ffmpeg, npm with
a network connection, and a git clone. In a ZIP download the size check fails. Where Blender is installed, it tests the model check too.

## Licence

MIT. The tools and packages keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). GSAP is free to use but is not open
source.
