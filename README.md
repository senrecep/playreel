# playreel

**Tell Claude Code "it looks like plastic" or "it is slow". With playreel it knows which technique to add, plays the game, and shows you the change as a picture and a number.**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/race.jpg">
  <img src="docs/race.webp" width="100%" alt="One car race in a browser. It starts as red and blue boxes on a flat green field. Ten captions follow, from Blender to bloom, and it ends as race cars in rain on a wet mountain road.">
</picture>

One race, one drive, ten words. It runs in a browser, and code makes all of it. The car comes from a Blender script and weighs 249 kB.

```
/plugin marketplace add senrecep/playreel
/plugin install playreel@playreel
```

Type both lines in Claude Code, then say what you want, in any language. playreel is a free set of skills for browser games, Godot games, videos and 3D assets.

## The same second, twice

![Three scenes, each twice. A bare brown slope becomes a flowering meadow under mountains. A dull street becomes a rainy night with lit fog and a wet road. A brown vault gets stones, puddles and a shaft of moonlight.](docs/before-after.jpg)

Left and right are the same game at the same moment. These words make the difference:

- The lake got displacement, rock and moss textures, cut-out needles, grass, soft shadows, light through leaves, a mirror, waves, mist and lit windows.
- The street got rain, light from signs, houses that differ, brick, a wet road, rings in the puddles, rooms behind the windows, cones of light, two kinds of shadow, darker doorways, glow, people, drops on the lens and colour grading.
- The dungeon got displaced stones, torch shadows, light from the walls, moonlight, darker joints, noise, moss, cracks, puddles, glass, mist, halos and grading.

You need not know them. [One list](skills/game/references/words.md) leads from the everyday word to the technique, its usual failure and how to see that it works.
Every technique has a switch, so you can check it yourself: `?off=mist,grass` takes two away. [Twelve more pairs](docs/techniques.jpg) show one technique each.

## Say this, start from that

Each place below ships with the plugin as a small game that runs. Claude starts from it and makes it yours. The first picture is what an agent made from such a start.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/ride.jpg" alt="A longboard rider slides around a bend on a coast road in low sun."><br>"Make a downhill longboard ride on a coast road at golden hour. It should look like a film."<br><a href="skills/game/references/cinematic.md">How it is made</a></td>
    <td width="50%" valign="top"><img src="docs/street.jpg" alt="A courier on a hovering sled in a rainy street at night, with lit signs and light in the fog."><br>"A courier in a wet city at night, with lit signs."<br><a href="skills/game/references/night-street.md">How it is made</a></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/mud.jpg" alt="A red off-road car leaves tyre marks on a muddy track between meadow and forest."><br>"A car on a muddy mountain track. The wheels must leave marks." Beside a pool it misses 60 pictures a second at 2560x1440: see the limits below.<br><a href="skills/game/references/offroad.md">How it is made</a></td>
    <td valign="top"><img src="docs/dungeon.jpg" alt="A wizard in a vaulted hall with torches, a shaft of moonlight and rows of skeletons."><br>"A dungeon by torchlight, and an army that climbs out of the floor." It has 420 skeletons.<br><a href="skills/game/references/dungeon.md">How it is made</a></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/evening.jpg" alt="Red clouds over mountains, a hut with lit windows, and a skater on the road beside the lake."><br>"A mountain lake, and the sun goes down while I ride."<br><a href="skills/game/references/evening.md">How it is made</a></td>
    <td valign="top"><img src="docs/tunnel.jpg" alt="A red car drives through a tiled tunnel lit by forty lamps."><br>"A night drive through a town made from one number." The town and the game are 1.08 MB.<br><a href="skills/game/references/fast.md">How it is made</a></td>
  </tr>
</table>

There is also [a hero seen from behind](skills/game/references/third-person.md), with a camera that gives way to your hand, and [a wide world](skills/game/references/open-world.md), planned by what comes into view on the way. 2D games start from a small complete one, with a menu, a saved round and touch.

## From 7 pictures a second to more than 150

![The same night street twice. Before: 7 pictures a second, 134 ms of the processor, 10,662 draws, 295.8 MB to load. After: over 150 pictures a second, 5 ms, 479 draws, 1.08 MB.](docs/speed.jpg)

This town was built slow on purpose, with the mistakes a beginner makes. [Twelve words](skills/game/references/fast.md) cured it, and 4.6 % of the pixels in the street changed.
The script measures first, because the cure depends on the cause. Draw call batching alone took the processor from 134 to 12 ms.

Measured on an RTX 4060 at 2560x1440 with WebGPU. With the processor slowed six times it went from about 1 to between 15 and 29 pictures a second, still not smooth. The download counts PNG pictures and a model, the worst case.

## Put it into the game you already have

Open Claude Code in the folder of your game. It keeps your renderer, your loop and your build. Say one of these first:

1. "It is slow. Measure first, then repair the largest cause."
2. "It looks like plastic. Add one technique at a time and show me before and after."
3. "Add rain and a wet floor."

[The page for existing games](skills/game/references/existing-game.md) says what each part needs. Rain, cloth and the camera work with the usual `WebGLRenderer` of three.js, the mirrored floor needs `WebGPURenderer`.
It was tried on one small game in plain JavaScript, which got rain and then a floor that mirrors.

## It plays the game before it says "done"

```mermaid
flowchart TD
  say["You say what is wrong,<br>or what you want"] --> step["Claude builds<br>one small step"]
  step --> play["A script plays it"]
  play --> look["Claude opens the pictures<br>and reads the numbers"]
  look -->|"not good yet"| step
  look -->|"good"| you["You play it"]
  you --> say
```

- **It plays.** The rules run without a picture, so a bot plays 100 rounds in a few seconds. In the race, holding the gas was once enough to win. After the repair the bot loses all ten races that way.
- **It looks.** A test filmed 12 seconds of the race and found a forest that flashed: 16 times before the repair, 0 after it.
- **It measures.** For each technique you get the share of pixels that changed and the time on the graphics card. What gives nothing goes out again, and the pages say which those were.

Before a new game starts, you agree on [a budget](skills/playreel/references/brief.md) for time, draws, triangles and download. A test fails when a picture or the page grows past it.

## The skills

Claude picks the skill by itself. If it does not, start your message with `/playreel:playreel`.

| Skill | What you get |
|---|---|
| `/playreel:playreel` | The right tool for the job, and a check of your machine |
| `/playreel:game` | A browser game in 2D (Phaser) or 3D (three.js), as one HTML file, or as separate files with an update notice |
| `/playreel:godot` | A Godot game for desktop, web or mobile |
| `/playreel:video` | An MP4, WebM or GIF made with HyperFrames, Manim, Blender or ffmpeg, or filmed from a running web game |
| `/playreel:assets` | People, animals, weapons, textures, fonts and sounds from free packs, models from Blender, and a licence ledger |
| `/playreel:playtest` | A game played by script, contact sheets to look at, and strangers who play from pictures alone |

You need Node 22.19 or newer. Claude tells you what else is missing, and asks before it installs a tool or downloads a pack. The commands are written for bash or zsh, so on Windows use Git Bash.
[More things to say, how it works and what was tested](docs/details.md) has the rest.

## What it cannot do

- Claude cannot hear sound and cannot tell whether a game is fun. You judge both.
- A small game or a short video takes one session. A story, many levels or a large cast take many.
- **No phone was measured, and no real phone, Safari or Firefox was tried.** The scenes above are for a desktop with a good card. At 2560x1440 the lake takes 8.0 to 8.7 ms, the street 11.2 and the dungeon 12.8 on the RTX 4060.
  The muddy track needs 17 to 19 ms at a pool, too slow for 60 pictures a second at that size. It then lowers its resolution.
- A picture close to a photograph also needs scanned textures, a rigged character and baked light. That is a project of its own.
- Unity and Unreal have one page that says where to start. Nothing there was tested.

## Work on it

```
node tests/scripts.mjs
claude plugin validate .
```

The first command tests the helper scripts and the links between the skills. It needs ffmpeg, npm with a network connection, and a git clone: in a ZIP download the size check fails.
Where Blender is installed, it tests the model check too. `tools/pictures.mjs` takes the pictures of this page again.

## Licence

MIT. The tools and packages keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). GSAP is free to use but is not open source.
