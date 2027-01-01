# Details

What the [front page](../README.md) leaves out: more things to say, how the parts work, and what was tested where.

## Install, update, check

To get the newest version later, run `claude plugin update playreel@playreel` in your shell and restart Claude Code.

You need Node 22.19 or newer. It was tested with Node 24. The other tools depend on what you make, and Claude tells you which ones are missing.
To check them yourself, clone the repository and run this in its folder. It installs nothing.

```
node skills/playreel/scripts/preflight.mjs
```

## More things to say

Games:

- "Make a small arcade game where a fox catches falling stars. I want to send it as one file."
- "Make a photo-like walk through a desert. I reject it if the feet slide or the stones float."
- "Make a military shooting range in first person."
- "Make a game where developers fight AI agents."
- "Put my game online without a server of my own, and let two friends play in one room."
- "Add rain and a wet floor to the three.js game in this folder."
- "Give my game coins, a shop and tasks, and tell me after how many minutes a player can buy the car."
- "Make a card duel by turns, and tell me which card is too strong."
- "The enemies are stupid. Let them search for me after they lose sight of me, and flee when they are hurt."
- "It stops for a moment at the first shot. Find out why."
- "The camera of my 2D game shakes with every small step."
- "I have forty lamps and it is slow."
- "Players do not know what to do next. Help only the one who is stuck."
- "My player gets stuck in walls. Find the places."
- "Let my players sign in with a passkey, and take the save along."

Videos and films:

- "Make a 20 second video that explains how a hash table works."
- "Make a video about the history of chess."
- "Film my game for a trailer, smooth even on this slow computer."
- "Make a short film in Blender: a traveller walks over desert dunes in low sun, and the wind moves the cape."
- "Film this three.js scene as a loop of 8 seconds, and prove that the end meets the start."

Models and people:

- "I need a dwarf with an axe who can walk, swing and fall over." It works the same way for people, animals and robots.
- "Model a wooden crate for my game and export it as GLB."
- "Model this chair from my front and side pictures, and measure how close it is."

## What is in the scenes

These are the techniques that the front page switches off on the left:

- **Lake, 11:** displacement, rock and moss textures, cut-out needles, grass, soft shadows, light through leaves, a mirror, waves, mist, lit windows and glow. Its page counts windows and glow as one.
- **Street, 15:** light from signs, houses that differ, brick, a wet road, rings in the puddles, rooms behind the windows, cones of light, two kinds of shadow, darker doorways, glow, people, drops on the lens, colour grading and rain. The two shadows are two switches.
- **Dungeon, 14:** displaced stones, torch shadows, light from the walls, moonlight, darker joints, noise, moss, cracks, puddles, glass, mist, halos, glow and grading. Its army has 420 skeletons.

The small delivery game got fourteen: tone curve, light from the sky, clouds, haze, soft shadows, textures, normal maps, roughness maps, dusty paint with round edges, cut-out needles, grass, hills with a forest, ambient occlusion and colour grading.
Glow was tried as well. It changed nothing here, so it went out again.

There is also [a hero seen from behind](../skills/game/references/third-person.md), with a camera that gives way to your hand, and [a wide world](../skills/game/references/open-world.md) with far places that you see and walk to.

At 2560x1440 on the RTX 4060 the lake takes 8.0 to 8.7 ms, the street 11.2 and the dungeon 12.8.

The slow town also loaded 295.8 MB, because it came as a model and PNG pictures. That is the worst case. Made by code instead, the town and the game are 1.08 MB. With the processor slowed six times it went from about 1 to between 15 and 29 frames per second.

## How it works

- **The rules are separate from the picture.** They run without a browser or a window, so a bot can play 100 games in a few
  seconds and show whether the game can be won and lost.
- **Steps are fixed and random numbers have a seed.** The same input gives the same game, so a bug can be repeated.
- **Each new game gets a budget.** You agree on [time, draws, triangles and download](../skills/playreel/references/brief.md) before it starts, and a test fails when a picture or the page grows past it. It also fails when something seen for the first time would make the game stand still.
- **Each technique is measured.** You get the share of pixels that changed and the time on the graphics card. One that changes nothing is taken out again, and the pages say which those were.
- **Pictures are part of the test.** Every play test saves screenshots, and Claude has to open them. Scripts count the pixels that an effect changes, and find a
  single wrong frame or flicker in a film.
- **Your computer is not the only one.** The page tests also slow the processor down six times and press buttons with two fingers on a small screen. For old
  browsers and real phones there is [a list of checks](../skills/playtest/references/devices.md).
- **Much is there from the first version** of a browser game: menu, settings, saved round, loading screen and touch.
- **Ready-made before home-made.** Claude searches a catalog of checked free packs and the open libraries behind it, shows you names, size and licence, and
  downloads after your yes. The packs are not part of this repository, which stays below 5 MB.
- **It asks before it builds.** The first questions settle what kind of game it is and what "no interface" means, and a film gets a shot brief
  with eight questions. The last one is how you would see that it failed.
- **You can turn the knobs.** Press T in a running web game for sliders of every important number, and send the changes back to Claude.
- **Models are measured.** A scan is made light, shapes stop the player, and a model from your pictures is compared with their outline.
- **A film of a web game** gets one picture per rule step, so a slow computer drops none.
- **Each downloaded asset goes into a ledger** with its source and licence. A check fails when something is missing or cannot be sold.
- **The set can grow.** When no template or page covers your idea, Claude looks into [a checked list of about 70 tools and skill packs](../skills/playreel/references/tool-list.md),
  then searches further. It tells you licence, size and risks before it adds one.
- **No server and no key are needed.** Godot, Blender and ffmpeg run from the command line. To publish a game with saves, rooms and accounts on Cloudflare you need a free
  account there, and you approve each publish: [the Cloudflare page](../skills/game/references/cloudflare.md) comes with a server that was tested on one computer, not yet published.

[The stack page](../skills/playreel/references/stack.md) lists every tool with its version, why it was chosen, and whether it was run or only read about.
For a large game there is [a way to work with several agents](../skills/playreel/references/big-build.md), with the times it took once.

## What was tested where

- The first version was tested by hand on macOS with Apple Silicon. The scripts, the web templates and the video tools also ran on Linux with
  an NVIDIA RTX 4060. What came later (menu, saves, touch, updates, the server) was run by hand on Linux only.
- `.github/workflows/check.yml` runs most of them again after each push: the scripts, the 2D game template and the Cloudflare server on
  Linux, macOS and Windows, the 3D and video templates on Linux. Godot and Blender are not installed there. Pages that describe something untested say so.
- The newest parts were run by hand on Linux only. The numbers of [the techniques](../skills/game/references/techniques.md) come from one small
  scene on the RTX 4060. Each scene page says how far its numbers can be trusted.
- [Filming a running game](../skills/video/references/film-a-game.md) was tried with the 2D template in a visible Chromium, not with the 3D templates.
- The checks for films and pictures have tests on made files. No real judges have judged blind yet.
- The phone part of the templates was tested in Chromium with artificial fingers, not on a real phone. Safari was not tried. In Firefox 162 on Linux the 2D template and the third-person example drew what Chromium draws; the tests were not run there.
- A film from Blender renders for minutes to hours. Claude measures one frame and tells you the time first. A graphics card shortens it. Apple's
  and one from NVIDIA were tried, not those of AMD and Intel.
- The cinematic template gives you low sun, haze, long shadows and motion blur without a single downloaded file.

## Work on the repository

```
node tests/scripts.mjs
claude plugin validate .
```

The first command tests the helper scripts and the links between the skills. It needs ffmpeg, npm with a network connection, and a git clone: in a ZIP download the size check fails.
Where Blender is installed, it tests the model check too. `tools/pictures.mjs` takes the pictures of the front page again.

## The pictures

Most pictures of the front page come from the templates, with their interface hidden. Nothing is painted in but the captions. `tools/pictures.mjs` plays the games, takes the pictures and lays them out.
The film grain is off in the moving one, because grain doubles the size of the file. `ride.jpg` is from a game that an agent made from the cinematic template, without downloaded models or pictures. It shows the interface of that game.
`van.jpg` is [the delivery game in this folder](van), 3.7 seconds after the start, with the up arrow held down. `main.js` is the game, `look.js` all that was added. Copy the folder, then:

```
npm install
npm run dev
```

Put `?plain` behind the address for the game as it was, or `?off=grass,clouds` to take techniques away. The switches are `tone`, `sky`, `clouds`, `haze`, `shadow`, `textures`, `normal`, `rough`, `paint`, `needles`, `grass`, `hills`, `ao` and `grade`.

`techniques.jpg` is the scene of "Twelve for the scene" in [the techniques](../skills/game/references/techniques.md).
`preview.jpg` is the picture for links to the repository.
