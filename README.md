# playreel

**Your game works, but it looks like plastic. Tell Claude Code exactly that.** You need not know what the cure is called. playreel gives Claude the techniques, a way to play your game by script, and the rule to show you the picture before and after.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/race.jpg">
  <img src="docs/race.webp" width="100%" alt="One car race in a browser. It starts as red and blue boxes on a flat green field. Ten complaints follow, each with the technique that answers it, and it ends as race cars in rain on a wet mountain road.">
</picture>

One race, while ten techniques are switched on one after the other. On the left is the complaint, on the right the technique that answers it. The race runs in a browser and comes with playreel.

Type these in Claude Code, one line at a time:

```
/plugin marketplace add senrecep/playreel
```

```
/plugin install playreel@playreel
```

playreel is free and works inside [Claude Code](https://claude.com/product/claude-code), which you need. It also makes 2D games with Phaser, Godot games, videos and 3D assets.
The cures for "plastic" and "slow" are written for three.js. For Phaser and Godot they say what to look for, but bring no code.

## Put it into the game you already have

Open Claude Code in the folder of your game and say one of these:

- "It is slow. Measure first, then repair the largest cause."
- "It looks like plastic. Add one technique at a time and show me before and after."
- "Add rain and a wet floor."

![The same second of a small delivery game, twice. Before: a red box van on a flat grey road between plain houses and cone trees. After: tyre-worn asphalt, brick and tiled roofs, fir trees with needles, high grass, long shadows, and hills under a cloudy sky.](docs/van.jpg)

A plain weekend game, written for this trial. Against "it looks like plastic" we added fourteen techniques in a few batches, from a tone curve to grass and hills on the horizon, while the rules, the van and the village stayed where they were.
It took six changed lines in the game and one new file, with nothing downloaded, on the usual `WebGLRenderer` of three.js.
We wrote the game and the new look ourselves, and the game already had a name for each material and mesh, so yours may need more than six lines.
The card now needs about 12 ms a frame instead of about 2, on an RTX 4060 at 2560x1440. Each technique has a switch, so you can drop what is too dear.

[Both versions are here to run](docs/van), and [this page](skills/game/references/existing-game.md) says what each part needs.
**No large game by somebody else was tried yet,** so start on a branch.

## What the techniques do

![Three scenes, each twice. A bare brown slope becomes a flowering meadow under mountains. A dull street becomes a rainy night with lit fog and a wet road. A brown vault gets stones, puddles and a shaft of moonlight.](docs/before-after.jpg)

These are three of the scenes that come with playreel, at the same moment of the game. On the left their techniques are switched off. That shows what the techniques add, not what Claude makes without playreel.

You can check it yourself. Tell Claude "Make the mountain lake from `landscape.md` and start it", then put `?off=mist,grass` behind its address, and both are gone. [That page](skills/game/references/landscape.md) names all its switches.
[One list](skills/game/references/words.md) leads from everyday words to the technique, and [these pictures](docs/techniques.jpg) show twelve of them one by one.

## When it is slow

![The same night street twice. Before: 7 frames per second, 134 ms of processor time, 10,662 draw calls. After: more than 150 frames per second, 5 ms, 479 draw calls.](docs/speed.jpg)

We built this town slow on purpose, with common beginner's mistakes. What you gain depends on what is slow in your game, so Claude measures first.

Here the largest cause was 10,662 separate draw calls. Joining equal things took the processor from 134 to 12 ms a frame, and [all twelve cures](skills/game/references/fast.md) together took it to 5. The street looks almost the same: 4.6 % of its pixels differ, most of them because other windows are lit.

Measured on an RTX 4060 at 2560x1440 with WebGPU. With the processor slowed six times, the town still reaches only 15 to 29 frames per second.

## Start a new game

Say one of these, and Claude starts from a small game that already runs. The longboard ride at the top left is what an agent made from such a start. The other five are the starts themselves, so yours begins there.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/ride.jpg" alt="A longboard rider slides around a bend on a coast road in low sun."><br><a href="skills/game/references/cinematic.md">"A downhill longboard ride at golden hour."</a></td>
    <td width="50%" valign="top"><img src="docs/street.jpg" alt="A courier on a hovering sled in a rainy street at night, with lit signs and light in the fog."><br><a href="skills/game/references/night-street.md">"A courier in a wet city at night."</a></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/mud.jpg" alt="A red off-road car leaves tyre marks on a muddy track between meadow and forest."><br><a href="skills/game/references/offroad.md">"A car whose wheels leave marks in the mud."</a></td>
    <td valign="top"><img src="docs/dungeon.jpg" alt="A wizard in a vaulted hall with torches, a shaft of moonlight and rows of skeletons."><br><a href="skills/game/references/dungeon.md">"A dungeon, and an army that climbs out of the floor."</a></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/evening.jpg" alt="Red clouds over mountains, a hut with lit windows, and a skater on the road beside the lake."><br><a href="skills/game/references/evening.md">"A mountain lake while the sun goes down."</a></td>
    <td valign="top"><img src="docs/tunnel.jpg" alt="A red car drives through a tiled tunnel lit by forty lamps."><br><a href="skills/game/references/fast.md">"A night drive through a town."</a></td>
  </tr>
</table>

For a 2D game, Claude starts from a small complete one with a menu, a saved round and touch.

A game is also rules. For these, Claude starts from tested parts and puts your numbers in:

| Say | What it starts from |
|---|---|
| "A card duel with a deck and energy." | [Rules by turns](skills/game/references/puzzle.md), and a test that plays 10,000 random duels and says what each card is worth |
| "Add coins, a shop and tasks." | [One table](skills/game/references/progress.md) for prices, levels and tasks, and a forecast of what a player can afford after how many minutes |
| "The enemies are stupid." | [Enemies that see, hear, search and attack](skills/game/references/enemies.md), decided by a table that you can read |
| "Waves of enemies, and towers against them." | [A forecast](skills/game/references/waves.md) that finds the wave nobody can survive, and the stretch that bores, before anybody plays |
| "A platform game, like the old ones." | [A game that runs](skills/game/references/levels.md), with a script that proves that every level has a way to the door |
| "A street where no two houses are the same." | [Seven pieces on one grid](skills/game/references/kit.md), and a test that finds an open seam of one millimetre |
| "A sword fight, and a giant at the end." | [Blows that each have an answer](skills/game/references/combat.md), one big foe in an arena, and bots that show whether pressing one key wins |
| "Two friends should play together." | [A server with rooms](skills/game/references/online.md), a lobby, rounds and invitations, a bare page to start from, and a friend played by script. It ran on one computer and is not yet published |
| "Players ask why they lost." | [A card with the one cause](skills/game/references/clear.md), and hints that come only to who is stuck |

Not sure what your idea needs? [Nineteen kinds of games](skills/game/references/genres.md), from racing to horror, each with two questions to answer first and the page to start from. It also says for which kinds playreel has no rules yet.

## Claude plays it before it says "done"

```mermaid
flowchart TD
  say["You say what is wrong,<br>or what you want"] --> step["Claude builds<br>one small step"]
  step --> play["A script plays it"]
  play --> look["Claude opens the pictures<br>and reads the numbers"]
  look -->|"not good yet"| step
  look -->|"good"| you["You play it"]
  you --> say
```

Two mistakes in the race above, and the tests that watch for them now:

- **Holding the gas was enough to win,** because the rails led the car round every bend. Now a hard hit costs speed. A bot holds only the gas for ten races, and the test fails if it wins one.
- **The forest flashed, and the script did not see it.** It stopped the world for each picture. So a new test films 12 seconds of the running race: 16 flashes without the repair, none with it.

## The skills

Claude picks the skill by itself. If it does not, start your message with `/playreel:playreel`.

| Skill | What you get |
|---|---|
| `playreel` | The right tool for the job, and a check of your machine |
| `game` | A browser game in 2D (Phaser) or 3D (three.js): one HTML file that you can send, or separate files with a notice when there is an update |
| `godot` | A Godot game for desktop, web or mobile |
| `video` | An MP4, WebM or GIF made from code, or filmed from your web game |
| `assets` | Free models, textures, fonts and sounds, with their licences written down |
| `playtest` | Your game played by a script, with pictures to look at |

You need Node 22.19 or newer. Claude tells you what else is missing, and asks before it installs a tool or downloads a pack. On Windows use Git Bash.
[The details](docs/details.md) have more things to say, and what was tested where.

## What it cannot do

- Claude cannot hear sound and cannot tell whether a game is fun. You judge both.
- **No real phone and no Safari was tried, and in Firefox only two of the templates.** The scenes above are for a desktop with a good card. On the RTX 4060 at 2560x1440 the lake, the street and the dungeon take the card 8 to 13 ms a frame.
  Where the muddy track passes standing water it takes 17 to 19 ms, too slow for 60 frames per second. The game then lowers its resolution.
- One session is enough for a small game or a short video. A story, many levels or a large cast take many. We did not measure how much of your Claude usage that takes.
- A picture close to a photograph is a project of its own. For one desert game it took [three waves of nine agents](skills/game/references/photoreal.md), and faults were still left.
- Unity and Unreal have one page that says where to start. Nothing there was tested.

## Work on it

`node tests/scripts.mjs` tests the scripts and the links between the skills, and `claude plugin validate .` checks the plugin. [The details](docs/details.md) say what the test needs.

## Licence

MIT. The tools and packages keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). GSAP is free to use but is not open source.
