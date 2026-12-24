# The stack

Versions were current on 2026-12-23. "Run" means the tool did real work on macOS 26 with Apple Silicon while
this skill was written. HyperFrames, Blender and the helper scripts also ran on Linux with an NVIDIA RTX 4060. "Docs" means the choice rests on the project's documentation and was not run.

Everything in the Default column works on a laptop without a graphics card and without a paid key.

| Job | Default | Checked | When you need more |
|---|---|---|---|
| 2D web game | Phaser 4.3.0 with Vite 8.4.5 | Run | LittleJS for very small games |
| 3D web game | three 0.187.0, `@dimforge/rapier3d-compat` 0.21.0 for physics. A template for a cinematic look is in `playreel:game` | Run | recast-navigation 0.44.0 for paths over ramps and floors, three.quarks 0.18.0 for particles |
| Native game | Godot 4.8, GDScript, Compatibility renderer | Run | Terrain3D (its web export is experimental), godot_voxel (no web export) |
| Godot unit tests | A plain script, as in the template | Run | gdUnit4 v6.2.3 for a large suite (run) |
| Video and motion graphics | HyperFrames 0.10.63 with GSAP 3.15.1 | Run | Remotion, if the project already uses React |
| Maths and algorithm explainers | Manim Community 0.22.1 | Run | |
| Cutting and converting footage | ffmpeg 6.1 or newer | Run | faster-whisper for captions |
| 3D models and renders | Blender 4.5 LTS or newer, headless, Cycles on the graphics card or the processor | Run (5.3.1, card: Metal, OptiX and CUDA) | build123d for exact mechanical parts |
| Checking and shrinking GLB files | `@gltf-transform/cli` 4.5.1 | `inspect` and `copy` run | gltfpack |
| Heavy scans, shapes that stop a player | `shrink_glb.py --tris` and `collide.py` in `playreel:assets` | Run on Linux | |
| Ready-made assets | `find.mjs` in `playreel:assets`: a catalog of checked packs (people, animals, weapons, rooms, sounds), then Poly Haven, ambientCG and GitHub, and a search of Sketchfab whose files the person downloads | Run, except downloads from ambientCG | Sites that need a person, listed in `sources.md` |
| People and animals | Rocketbox (MIT), Quaternius, KayKit, Mesh2Motion (CC0), joined by `character.py` | Run | VRoid for anime figures |
| Sound effects | jsfxr 1.4.1, Kenney audio | Run | ZzFX for effects in a few bytes of code, ElevenLabs (paid) |
| Music | A CC0 track | Docs | Tone.js 15.1.22 (MIT) for music that follows the game, ACE-Step 1.5 on a strong machine, Lyria through the Gemini API (paid) |
| Voice | The person's own recording | | Kokoro through `hyperframes tts`, Piper 1.9.2, Gemini TTS (paid) |
| Story with choices | `story.ts` in `playreel:game` | Run | inkjs 2.4.1 (MIT) for long texts |
| Steering with the body | `@mediapipe/tasks-vision` 1.5.0 (Apache-2.0) | Run with a test video, not with a player | |
| Images | SVG or canvas drawn by code | Run | stable-diffusion.cpp with FLUX.2 klein 4B or Z-Image-Turbo, about 8 GB of graphics memory |
| A web game online, with saves and rooms | wrangler 4.177.0 (MIT or Apache-2.0) and the server template in `playreel:game` | Run on Linux without an account. Nothing was deployed | Any static host, when nothing is stored |
| Browser play test | `@playwright/test` 1.66.1 | Run | `chrome-devtools-mcp` for performance traces. It finds only Google Chrome: `preflight.mjs` prints the line for Chromium |

## Why these and not the famous ones

- **MCP servers for engines and Blender.** Godot, Blender and ffmpeg all work from the command line and with
  text files. That needs no server, works in CI, and leaves files you can review. Add one for Blender only
  when the person has it open and wants to work in the same scene. `tool-list.md` compares the official one
  and `mcp-for-blender`. Start the second with `DISABLE_TELEMETRY=true` and `BLENDER_MCP_SAFE_MODE=1`.
- **`@coding-solo/godot-mcp`** lets a crafted project path run commands in versions before 0.1.1
  (GHSA-8jx2-rhfh-q928). The template does not need it. If a project uses it, check the version.
- **[awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)** (Apache-2.0, 82 skills) goes
  deeper into single engines and genres: Unity, Unreal, Bevy, Roblox, save systems, inventories. Install only the skills the
  project needs, from a commit you have read. `2edd54a` was read for this page and not installed.
- **WebGPU in three.js.** `WebGPURenderer` falls back to WebGL 2 by itself, and the cinematic template ran on both. For simple 3D keep
  `WebGLRenderer`: most examples and passes on the web are written for it.
- **three 0.188 removed some post-processing passes.** Stay on 0.187.0 until you have checked the ones you use.
- **Everything else**, with address, version and traps: `tool-list.md`. What to do when nothing there fits, and what was left out: `more-tools.md`.

## Telemetry

```
export DO_NOT_TRACK=1 HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_NO_WARM_CHECK=1
```

In PowerShell: `$env:DO_NOT_TRACK=1; $env:HYPERFRAMES_NO_TELEMETRY=1; $env:HYPERFRAMES_NO_UPDATE_CHECK=1; $env:HYPERFRAMES_NO_WARM_CHECK=1`.
`chrome-devtools-mcp` takes the flags `--no-usage-statistics --no-performance-crux`.

## Windows and Linux

- The commands on these pages are written for bash or zsh. On Windows use Git Bash, or translate them for PowerShell.
- The helper scripts are plain Node and start programs without a shell. The tests run them on Linux, macOS
  and Windows after each push.
- Godot on Windows: use the `*_console.exe` file, and set `GODOT` to its path. The other one prints nothing.
- Godot and Playwright capture on a Linux server without a display: put `xvfb-run` in front.
- Homebrew's `ffmpeg` has no `drawtext` or `subtitles` filter. Install `ffmpeg-full` and call it by its path.
- Blender 5 has no build for Intel Macs. Use 4.5 LTS there.
