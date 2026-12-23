# More tools, and tools left out

Read this when the person names a tool, or when the default stack cannot do the job. Nothing in the first two tables is needed for a normal
project. Unless a row says so, it was read about on 2026-12-23 and not run.

## Add one when the job needs it

| Job | Tool | Mind |
|---|---|---|
| Animating a character in Blender by script, with timing and arcs | [blender-procedural-animation-skill](https://github.com/remi-kailli/blender-procedural-animation-skill) (MIT for code and text, not for its character and films) | An agent skill: read it first, then install the commit you read. `0b13fe9` was looked at |
| Working in a Blender scene that the person has open | `mcp-for-blender` | Start it with `DISABLE_TELEMETRY=true` and `BLENDER_MCP_SAFE_MODE=1` |
| A control rig that a person will animate by hand | GameRig for Blender (GPL) | Rigify is already inside Blender |
| A skeleton for a model that has none | UniRig (MIT) | Needs a strong graphics card. Try a ready-made body first |
| Motion from the person's own cameras | FreeMoCap (AGPL) | One or more webcams and a calibration |
| A camera that circles, zooms and flies to a place in three.js | `camera-controls` 3.1.2 (MIT) | |
| Scanned places as Gaussian splats in three.js | `@sparkjsdev/spark` 2.4.0 (MIT) | Its examples use `WebGLRenderer`, so not the cinematic template |
| three.js inside a React project | `@react-three/fiber` 9.8.2 (MIT) | Only when the project already uses React |
| The real globe with terrain | CesiumJS (Apache-2.0) | Its terrain and imagery need an account token |
| A web engine with an editor | PlayCanvas (MIT) | |
| A game in Rust | Bevy (MIT or Apache-2.0) | Its interface changes with each release |
| Whole natural scenes made by rules | Infinigen (BSD-3-Clause) | Hours of rendering |
| A town of talking characters | AI Town (MIT) | Read it for the idea. It needs a server and a language model |
| Maps drawn by hand | Tiled or LDtk | `levels.md` in `playreel:game` reads maps as text without them |
| Recording a native game | OBS Studio (GPL) | For web games use `record.ts`, see `parts.md` in `playreel:game` |

## Commercial engines with a waiting list

[Talos Engine](https://talosengine.ai/) is a closed engine that agents can drive. On 2026-12-23 it was in an early access by invitation, with an editor for
Windows and Linux. Its [price page](https://talosengine.ai/pricing) names a free tier with an income limit and a paid one from March 2027. It cannot be the base
of a set that everybody can install.

## Left out, and why

| Tool | Reason |
|---|---|
| Hunyuan3D, HY-Motion, HunyuanWorld | The licence excludes the European Union, the United Kingdom and South Korea |
| Matrix-Game | A neural network draws the frames. It needs a large graphics card, and the rules cannot be tested |
| CARLA, Genesis World | Simulators for driving and robots, not for games |
| ioquake3 | GPL, and it comes without free game data |
| Collections with dozens of agents, such as Claude Code Game Studios | Good to read for ideas. They add their weight to every session |
| Theatre.js, Motion Canvas, lottie-web, Effekseer | Little maintenance, or an editor that only works by hand |
