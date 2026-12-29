---
name: playreel
description: Choose the right tools for a game, video, animation or 3D request and check that they are installed. Use when someone wants to make a game or a video and has not named an engine, gives only a subject ("a video about the history of chess"), or asks what to install, which engine fits, or which licences are safe.
---

# playreel

Pick the tool, check the machine, then hand over to the skill that does the work.

## 1. Pick the skill

| The person wants | Use |
|---|---|
| A game that opens from a link, 2D or 3D, new or to be made better | `playreel:game` |
| A desktop, mobile or larger game | `playreel:godot` |
| A video, an animated explainer, a GIF, edited footage | `playreel:video` |
| People, animals, models, textures, sprites, sound, music, a voice | `playreel:assets` |
| Proof that a game works, or a visual review | `playreel:playtest` |

Choose the engine by the first line that matches:

1. The project already uses an engine: keep it.
2. Consoles, a Unity asset the person owns, or a Unity team: Unity. Read `references/unity-unreal.md`.
3. Photoreal 3D that need not open in a browser, and a strong graphics card: Unreal. Read `references/unity-unreal.md`.
4. The result must open in a browser: web, with Phaser for 2D and three.js for 3D.
5. Anything else: Godot.

Two requests belong elsewhere. A static design that should move inside a web page is web animation, and a
landing page driven by scrolling is web design. Do those as ordinary front-end work.

## 2. Check the machine

```
node "<this skill>/scripts/preflight.mjs" web video
```

Areas: `web`, `godot`, `video`, `manim`, `blender`, `audio`. Without an area it checks all of them. It
installs nothing. Each gap comes with one command. Show the person those commands and run them only
after they agree.

## 3. Agree on the result

Ask only what changes the work, four questions at most. Take the defaults for the rest and say which ones
you took.

- Game: what the player does every few seconds, whether it is a calm trip, survival or a fight, how it is won and lost, keyboard or touch, the weakest machine it must run on.
- Video: where it is shown, how long, which language, voice or no voice.

When the person gives a subject and not a design, read `references/brief.md` first. It turns a subject into a form,
a list of checked facts, a look and a list of parts. It also has the shot brief for a film, and four lines that make a request hard to misread.

Write the answers as a brief of about ten lines and get a yes before you build.

## Rules for every project

- **Look at it.** A clean build proves nothing about a game or a video. Open the screenshots and the
  contact sheets, and describe what you see before you call something finished.
- **Pin versions.** Install the versions in `references/stack.md`. Do not use `@latest`, and do not pipe a
  downloaded script into a shell.
- **Turn telemetry off.** Set `DO_NOT_TRACK=1` and `HYPERFRAMES_NO_TELEMETRY=1` before you run these tools.
- **Ask before you spend.** A paid API call or a download over 1 GB needs a yes first, with the price or the size.
- **Keys stay in environment variables.** Never ask for a key in chat, and never read shell profiles to find one.
- **What goes into a prompt has left this computer.** A chat, an agent, a generator for pictures or voices and every service between them may write it down, whatever they promise about deleting. So paste no keys, no passwords, no letters or
  data of players, and private code only where its owner agreed. Write `API_KEY` for a key and invent the names in an example. A key that was in a prompt once counts as known: make a new one and end the old one.
- **Record every asset when you download it.** See `playreel:assets`.
- **Somebody else's skill is code that runs as you.** Before you install one, read `SKILL.md` and every script, pin the commit you have read, and get a yes: step 4 of
  `references/more-tools.md`.
- **Say on which machine a command belongs** when the person uses two. A tunnel that is started on the wrong one looks like a broken game.
- **Say what you did not check.** You cannot hear sound or judge whether a game is fun. Ask the person to do both.

## More detail

| When | Read |
|---|---|
| The request is a subject and not yet a design | `references/brief.md` |
| A large game with parts that can be built at the same time | `references/big-build.md`: several agents, a part behind a switch, work that is cut off, a reference book |
| Installing something, or choosing between two tools | `references/stack.md` |
| The result will be sold or published | `references/licences.md` |
| No page or template covers the request, the default is not enough, or the person names another tool | `references/more-tools.md`: how to find, check and add a tool or a skill |
| The address, version and traps of a tool | `references/tool-list.md`. It is long: `grep` it for the word you need |
| The project uses Unity or Unreal | `references/unity-unreal.md` |
