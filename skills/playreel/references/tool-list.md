# Tool list

Read this when you follow `more-tools.md`, or to look up the address of a tool. Sources, versions and licences were checked on 2026-12-23 and 24, Mirror, LLM for Unity and Autopilot on 2026-12-29. Only
the browser libraries with a size were also tried. For the rest, prove it with something small first. Newer versions exist by now: take the version named here, or do
step 3 of `more-tools.md` again.

Read only the part you need: `grep -n '^## '` on this file shows the parts.

## Browser libraries

Rows with a size were tried on those days: the import line below compiled, `vite-plugin-singlefile` built it into one HTML file, and a small call worked in
Chromium. The size is that of the finished page, with three.js where it needs it. All the three.js rows accept three 0.187.0. Install with `npm install -E`.

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Many sparks, fires, smoke trails in three.js | [three.quarks](https://github.com/Alchemist0823/three.quarks) 0.18.0, MIT | `three.quarks@0.18.0 quarks.core@0.18.0`. `import { BatchedRenderer, ParticleSystem } from 'three.quarks'`, and `update(delta)` every frame. 0.7 MB | For `WebGPURenderer` import from `'three.quarks/webgpu'`. That entry was not tried |
| Lens effects and colour correction for the plain 3D view | [postprocessing](https://github.com/pmndrs/postprocessing) 6.39.6, Zlib | `import { EffectComposer, RenderPass, EffectPass, BloomEffect } from 'postprocessing'`, with `frameBufferType: HalfFloatType`. 0.6 MB | Only `WebGLRenderer`, so not the cinematic template, which has its own. Accepts three below 0.188. Set the tone mapping there and not on the renderer. |
| A still with soft shadows and bounced light, in the browser | [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) 0.0.31, MIT | `three-gpu-pathtracer@0.0.31 three-mesh-bvh@0.10.1`. `import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'` | Read, not tried. Needs WebGPU and a graphics card. Its author calls that version not stable. For a film take Blender |
| Ready-made pieces of shader code, from noise to shading | [LYGIA](https://github.com/patriciogonzalezvivo/lygia) 1.4.1, Prosperity 3.0.0 | `lygia@1.4.1`, and a bundler plug-in that understands `#include` | Read, not tried. **Not for commercial work**, apart from a trial of 30 days |
| Enemies walk around walls in a 3D level | [recast-navigation](https://github.com/isaac-mason/recast-navigation-js) 0.44.0, MIT | `recast-navigation@0.44.0 @recast-navigation/three@0.44.0`. `import { init, NavMeshQuery } from 'recast-navigation'`, `import { threeToSoloNavMesh } from '@recast-navigation/three'`, first `await init()`. 1.1 MB | For ramps and several floors. `cs`, `ch` set the cell size, `walkableRadius` counts cells. On one flat floor take `distances()`, see `enemies.md` in `playreel:game` |
| The camera glides to a place or fits an object | [camera-controls](https://github.com/yomotsu/camera-controls) 3.1.2, MIT | `import CameraControls from 'camera-controls'`, once `CameraControls.install({ THREE })`, and `update(delta)` every frame. 0.8 MB | Instead of `OrbitControls`, not beside it |
| A scanned real place or object (Gaussian splats) | [Spark](https://github.com/sparkjsdev/spark) 2.4.0, MIT | `import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark'`. 3.2 MB plus the scan | Only `WebGLRenderer`, so not the cinematic template. For one file pass `fileBytes`, not `url`. A scan has its own licence |
| Soft bodies, or a vehicle that Rapier did not do well enough | [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) 1.1.2, MIT | `import initJolt from 'jolt-physics/asm'`, `const Jolt = await initJolt()`. 5.3 MB | Try `DynamicRayCastVehicleController` of Rapier first. The plain `'jolt-physics'` import breaks inside one HTML file and works only as separate files. Free objects with `Jolt.destroy` |
| Models are still too big after `gltf-transform` | [gltfpack](https://github.com/zeux/meshoptimizer) 1.3.0, MIT | `npx --yes gltfpack@1.3.0 -i in.glb -o out.glb -cc -kn`. `-si 0.5` halves the triangles | Loads only after `loader.setMeshoptDecoder(MeshoptDecoder)` from `three/addons/libs/meshopt_decoder.module.js`. Keep the original |
| Levels that grow from a small sample picture | [wavefunctioncollapse](https://github.com/kchapelier/wavefunctioncollapse) 2.1.0, MIT, after the [original](https://github.com/mxgmn/WaveFunctionCollapse) | `import wfc from 'wavefunctioncollapse'`, `new wfc.OverlappingModel(…)`. 0.01 MB | No types, last change in 2021. `generate` can return `false`: try again with a limit. Check every level for a way through. The sample pictures are not free |
| The rules of chess | [chess.js](https://github.com/jhlywa/chess.js) 1.4.0, BSD-2-Clause | `import { Chess } from 'chess.js'`. 0.05 MB | It knows the rules and does not play: "Against the computer" in `puzzle.md` of `playreel:game` says how. `isThreefoldRepetition()` misses a repetition when a pin forbade the first en passant. Count the first four fields of `fen()` yourself |
| A long story with many branches | [inkjs](https://github.com/y-lohse/inkjs) 2.4.1, MIT | `npx inkjs-compiler -o story.json story.ink`, then `import { Story } from 'inkjs'` and `import text from './story.json?raw'`. 0.13 MB | Remove the first character, a BOM: `text.replace(/^\uFEFF/, '')`. Short talks: `story.md` in `playreel:game` |
| Music that code plays and changes | [Tone.js](https://github.com/Tonejs/Tone.js) 15.1.22, MIT | `import * as Tone from 'tone'`, and `await Tone.start()` in the first click. 0.2 MB | A track that only loops needs no package: `audio.md` in `playreel:assets` |
| Sound effects in very few bytes | [ZzFX](https://github.com/KilledByAPixel/ZzFX) 1.4.0, MIT | `import { zzfx } from 'zzfx'`. 3 KB | jsfxr is the default. No types. The import opens an `AudioContext`, so it fails in tests that run in Node |
| A very small 2D game, a jam with a size limit | [LittleJS](https://github.com/KilledByAPixel/LittleJS) 1.31.5, MIT | `littlejsengine@1.31.5`, `import * as LJS from 'littlejsengine'`. 0.1 MB | Its Box2D plug-in loads two extra files, so it breaks the one-file rule |
| The person has a PlayCanvas project | [PlayCanvas engine](https://github.com/playcanvas/engine) 2.25.0, MIT | `import * as pc from 'playcanvas'`. 2.1 MB | It replaces three.js, so the templates and parts do not fit. The editor is a website with an account |
| 3D in a project that already uses React 19 | [react-three-fiber](https://github.com/pmndrs/react-three-fiber) 9.8.2, MIT | `@react-three/fiber@9.8.2`, `import { Canvas, useFrame } from '@react-three/fiber'` | React 18 needs the 8.x line. Do not add React for this |
| A real globe with real terrain | [CesiumJS](https://github.com/CesiumGS/cesium) 1.148.1, Apache-2.0 | `cesium@1.148.1`, and serve its `Workers` and `Assets` folders | Not one file. The token inside is for trials and ends on 2027-02-01: the person needs their own, or use the bundled Natural Earth picture. Show the credits |
| Townspeople that talk by themselves | [AI Town](https://github.com/a16z-infra/ai-town) at commit `9a1bd4c`, MIT | Read it for ideas | A whole app with a server and a language model. Its art comes from several places with their own terms |
| Food on a table that cooks, browns and goes mouldy | [FoodsJS](https://github.com/maxliebscher/FoodsJS) 0.3.0, MIT | It is not on npm: `npm install -E https://github.com/maxliebscher/FoodsJS/releases/download/v0.3.0/foodsjs-0.3.0.tgz`. `import { createPantry, planFood, buildFood } from 'foodsjs'` | Read, not run. Made by code, no model files. Accepts three 0.185.1 to 0.187, for WebGPU and WebGL 2. No install script, and the library loads nothing from the net |
| A sword fight: combo, guard, dodge, lock on, a boss | [Bellfall](https://github.com/thats2easyyy/bellfall) at commit `8dd5fa4`, code MIT | Read it for ideas: attack times and reach in `src/play/blade.js`, the guard in `warden.js`, and the page in `study/` that slows each strike and shows the bones | Read, not run. The models are from Tripo and not under MIT: do not take them. `npm ci` runs the install script of esbuild |
| An ocean with surf, a sky with clouds, plants far away, in WebGPU | [Tidewater](https://github.com/dgreenheck/tidewater) at commit `4811ba4`, code MIT | Read it for ideas: `src/ocean`, `src/sky`, and its credits page for the art | Read, not run. It has its own engine and no three.js, so no part fits as it is. Art and sounds have their own licences. Its README says that the first start can take over a minute. The page loads fonts from Google |
| A coast from the air: worn cliffs, forest, surf, all from shaders | [napali](https://github.com/Leonxlnx/napali) at commit `4afb7c3`, MIT | Read it for ideas: `tools/v3_geo.glsl` and `v4_water.glsl`. `tools/video.mjs` renders the flight to a file | Read, not run. For a film, not for ground to walk on: its README gives 1 to 2 seconds a picture on a built-in graphics chip |
| Shots, reload, shells, steps and rain without sound files | [fable52-fps-repro](https://github.com/wquguru/fable52-fps-repro) at commit `a7e1df3`, MIT | Read `demos/01-audio/index.html`: 14 sounds made with Web Audio in one page | Read, not run. Do not start `scripts/run.sh`: it lets an agent work alone on the person's plan or money |

## Godot add-ons and level editors

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Any other add-on | [Godot Asset Store](https://store.godotengine.org/), the official one | See "Search the Godot stores" below | The licence field is only a label. Read the licence file in the download |
| Large landscape with painted ground | [Terrain3D](https://github.com/TokisanGames/Terrain3D) v1.1.0, MIT, Godot 4.5 to 4.8 | [Zip of the release](https://github.com/TokisanGames/Terrain3D/releases/download/v1.1.0-stable/Terrain3D_v1.1.0-stable.zip), 46 MB: only `addons/terrain_3d`. Switch it on and restart | The project calls its web export very experimental. The macOS files are not signed |
| Ground that can be dug, block worlds | [godot_voxel](https://github.com/Zylann/godot_voxel) v1.7x, MIT | [Zip of the release](https://github.com/Zylann/godot_voxel/releases/download/v1.7x/GodotVoxelExtension.zip), 54 MB, into the project folder | No web export. Godot 4.8 is not confirmed |
| Playing effects that an artist made in Effekseer | [EffekseerForGodot4](https://github.com/effekseer/EffekseerForGodot4) 1.80.5.1, MIT | [Zip of the release](https://github.com/effekseer/EffekseerForGodot4/releases/download/1.80.5.1/EffekseerForGodot4-180_5_1.zip): `addons/effekseer` | It only plays effects. A person makes them by hand in the [Effekseer editor](https://github.com/effekseer/Effekseer), release 1805, or an agent with the next row |
| Making such effects by script: fire, slashes, beams, shields | [effekseer-vfx-skill](https://github.com/kanaworksai-hue/effekseer-vfx-skill) at commit `b0eea10`, MIT | Copy the folders `skills/effekseer-vfx` and `skills/vfx-review`. `sh scripts/vfx doctor` in the first says what is missing | Read, not run. Builds only on Apple silicon and Windows x64; Linux can write effects and not build them. `setup.sh` loads about 250 MB into `~/.cache`, and `vfx init` the Godot add-on |
| A person draws the levels | [Tiled](https://github.com/mapeditor/tiled) 1.12.2, free | Phaser: see `levels.md` in `playreel:game`. Godot: [YATI](https://github.com/Kiamo2/YATI) v2.2.9, MIT | Switch off "Use multiple threads" for the import with YATI |
| The same, with entities and rules | [LDtk](https://github.com/deepnight/ldtk) 1.5.3, MIT | The `.ldtk` file is JSON, so read it yourself. Godot: [godot-ldtk-importer](https://github.com/heygleeson/godot-ldtk-importer) | Release 2.0.1 of the importer fails when LDtk saves levels to separate files: switch that off |
| Test framework | gdUnit4 | `testing.md` in `playreel:godot` | |
| An agent starts the editor and reads its errors | [godot-mcp](https://github.com/Coding-Solo/godot-mcp) 0.1.1, MIT | `claude mcp add godot -e GODOT_PATH=<path to godot> -- npx -y @coding-solo/godot-mcp@0.1.1` | The template does not need it. Below 0.1.1 a crafted path can run commands. Do not copy its list of automatic approvals |

**Search the Godot stores.** Both answer with JSON and need no key. Keep the slash at the end of an address:

```
curl -s 'https://store.godotengine.org/api/v1/search/query/?query=dialogue&compatibility=4.8&stable_only=true'
curl -s 'https://store.godotengine.org/api/v1/releases/PUBLISHER/ASSET/?stable_only=true'
curl -s 'https://godotengine.org/asset-library/api/asset?filter=dialogue&godot_version=4.5&max_results=20'
```

The last one is the older library. There `cost` holds the licence, `/asset-library/api/asset/ID` shows one entry, and entries can lag behind the project.

## Other engines

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Unity or Unreal | Tools by Unity, Epic and CoplayDev | `unity-unreal.md` | |
| Several players in Unity | [Mirror](https://github.com/MirrorNetworking/Mirror) v96.11.6, MIT | From the Unity Asset Store, as its README says | Read, not run. Its README names Unity 2019 to 2022 LTS and 6000.1 |
| Characters in Unity that talk through a language model | [LLM for Unity](https://github.com/undreamai/LLMUnity) v3.0.3, Apache-2.0 | The steps in its README. It loads a `.gguf` model | Read, not run. The language model has its own licence: read it before you ship. Models take gigabytes |
| An agent plays a game in the editor and reports | [Autopilot](https://github.com/ramenvr/autopilot) v1.0.0-0a8a6a3, Apache-2.0 | The build for Unreal 5, Unity 6, Godot 4.7 or newer, or Roblox Studio, from the page its README names | Read, not run. Builds only for Windows and macOS. Needs an account or a key. Not for browser games: `playreel:playtest` |
| The person wants Rust | [Bevy](https://github.com/bevyengine/bevy) 0.20.1, MIT or Apache-2.0 | `cargo add bevy@=0.20.1`, Rust 1.97.1 or newer | Breaking changes about every three months. Read the examples of the same tag, not of `main` |
| Roblox, Defold, LÖVE, pygame, PixiJS, Ebitengine | A skill for that engine | "Skill packs" below | |

## Blender, characters and motion

Start with `blender.md` and `characters.md` in `playreel:assets`. They cover most needs without any of these.

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Hair, clothes, terrain, modular kits, weather | [blender-skills](https://github.com/EL4CTEO/blender-skills) 2.1.2, MIT | The line in `blender.md` in `playreel:assets`. Always add `blender-core` | Blender 5.2 or newer |
| A short film with an animated character: acting, staging, camera | [blender-procedural-animation-skill](https://github.com/remi-kailli/blender-procedural-animation-skill) | Ten skills. Begin with the folder `skills/procedural-blender-animation` at commit `0b13fe9` | MIT covers code and text only. Its character Octet, films and voices may not be used |
| The person watches Blender and works along | [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) 2.7.0, GPL-3.0 | `claude mcp add blender -e DISABLE_TELEMETRY=true -e BLENDER_MCP_SAFE_MODE=1 -- uvx mcp-for-blender@2.7.0`, and `addon.py` at commit `ed60f22` | It runs Python in Blender, and port 9876 has no password. Use a saved copy, and keep it on this machine |
| The same, from the makers of Blender. It also searches the Python and user manuals | [Blender MCP](https://projects.blender.org/lab/blender_mcp) v1.0.3, GPL-3.0 | From the release: `mcp-1.0.3.zip` as an add-on in Blender, `blender-1.0.3.mcpb` for the Claude app | Blender 5.1 or newer. It runs Python without any guard, and its makers advise a virtual machine. Same port 9876, so not together with the one above |
| Hard parts, or models for a 3D printer, without Blender | [sculta](https://github.com/wrong-nebula/sculta) 0.4.7, GPL-3.0 | `npx -y sculta-3d@0.4.7 eval --strict --out part.glb part.sculta` | No skeletons, no animation |
| Exact parts with measurements, STEP files | [build123d](https://github.com/build123d/build123d) 0.15.0, Apache-2.0 | `pip install build123d==0.15.0`, Python 3.12 or newer | |
| A control rig for a custom creature, to animate by hand | [GameRig](https://github.com/Arminando/GameRig) v2.1, GPL-2.0 | The zip, as a feature set of Rigify | Blender 4.5 and 5.0. Newer ones are not confirmed |
| A skeleton for a model that has none | [UniRig](https://github.com/VAST-AI-Research/UniRig) at commit `6793c66`, MIT | `generate_skeleton.sh`, `generate_skin.sh`, `merge.sh` in `launch/inference/` | NVIDIA card with 8 GB. Not on a Mac. Bend every joint and repair by hand: a [survey of 2026](https://mit-cdfg.github.io/Survey-AI-for-3D-modeling-Robotics/) found that automatic skeletons still need it. The makers point to [SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) as the successor, 14 GB |
| A machine with hinges, legs or hydraulics that move | [AnyMachine](https://github.com/apekshik/anymachine) at commit `13dfead`, MIT | Read its pipeline page and `stilt/build_stilt.py`: a walker of 160 parts from one Blender script, with checks for parts that go through each other | Read, not run. Blender 5.2. The makers call it experiments, and two of three backpacks failed their checks. New reference pictures need a paid fal key. The repository has almost 300 MB |
| Motion from the person's own cameras | [FreeMoCap](https://github.com/freemocap/freemocap) v2.0.0-alpha.26, AGPL-3.0 | The person installs it and records. You retarget the file it exports | Sends usage data unless it is switched off in the settings |
| Motion of people from one video | [MOV2RIG](https://github.com/dextune/mov2rig) at commit `281a6af`, MIT, its Blender part GPL-3.0 | Follow "Quick start" in its README, in a virtual environment. `scripts/run.py` makes a video or a page, `replay.py` an FBX for a character with a skeleton | Read, not run. Python 3.12, and Blender 4.3 for FBX. Runs on the person's machine, without a service. Depth is a guess from one camera. The robots, the example character and the music are not free. The video needs a licence too |
| Motion for a dragon, a wolf, a T-rex | [anymove](https://github.com/patch-gg/anymove) at commit `8b42c48`, Apache-2.0 | Python 3.11, Blender 5, a key from the person for fal, a paid service. The steps are in its README | Read, not run. NVIDIA card with 12 GB, better 24. By its own numbers about 3 dollars and 7 clips for one good move. Weak at walking on eight legs, bird wings and firm feet. Pictures and clips go to fal |
| Plants, rocks, corals, rooms from rules | [Infinigen](https://github.com/princeton-vl/infinigen) at commit `3a33ea7`, BSD-3-Clause | Python 3.11, `INFINIGEN_MINIMAL_INSTALL=True pip install -e ".[infinigen1]"`, then one object at a time | Slow and large. The export bakes the materials and loses some. No animation |
| Sand, water, cloth and soft bodies that push each other, for a film | [Genesis World](https://github.com/Genesis-Embodied-AI/genesis-world) 1.7.0, Apache-2.0 | In a virtual environment with PyTorch: `pip install genesis-world==1.7.0`, Python 3.12 to 3.14. Write the points of each frame to a file and load them in Blender | Read, not tried. Its aim is to train robots, and PyTorch alone takes gigabytes. Try the simulations inside Blender first |
| An anime figure that the person designs | [VRoid Studio](https://vroid.com/en/studio), free, not open source | The person exports a `.vrm` file | Windows and macOS only. Not CC0: read the terms |

## Pictures, 3D models, sound and voice

The choice between them, the price and the steps are in `generate.md` and `audio.md` in `playreel:assets`.

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Pictures on the person's own machine | [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) `master-1288-addada6`, MIT | One program from that release, and the weights named in `generate.md` | Several GB. The licence of the weights is separate |
| Many generators in one place | [ComfyUI](https://github.com/Comfy-Org/ComfyUI) v0.49.0, GPL-3.0 | In a virtual environment: `pip install comfy-cli==1.33.0`, then `comfy --skip-prompt --workspace=./comfy install --version 0.49.0` with `--nvidia`, `--m-series` or `--cpu` | Custom nodes run any code. Start it with `--offline`, and never with `--listen` |
| Pixel explosions, spells, weather as sprite sheets | [pixelfx](https://github.com/patch-gg/pixelfx) at commit `5294518`, MIT | The steps in `generate.md` | It is not on npm. Its skill offers to install a tool and publish the game: skip that part |
| A 3D model from a picture | [TRELLIS.2](https://github.com/microsoft/TRELLIS.2), [TRELLIS](https://github.com/microsoft/TRELLIS), [Pixal3D](https://github.com/TencentARC/Pixal3D) | Linux, NVIDIA card with 16 to 24 GB. TRELLIS.2 needs at least 24 GB by its README | The code is MIT, but the normal setup needs parts that forbid commercial use |
| The same, paid | [Tripo](https://developers.tripo3d.ai/en/docs/introduction) | A key from the person, in an environment variable | On the free plan the result belongs to Tripo. Files disappear after 7 days |
| Pictures, music and speech, paid | [Gemini API](https://ai.google.dev/gemini-api/docs) | A key from the person, in an environment variable | The terms bar apps that are aimed at people under 18 |
| Music on the person's own machine | [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) at commit `2e59c9d`, MIT | `uv sync`, then `uv run acestep` | About 10 GB. The `start_*` scripts look for updates, this command does not. The PyPI package `ace-step` is an old version |
| Sound effects from a sentence, paid | [ElevenLabs](https://elevenlabs.io/docs/overview/capabilities/sound-effects) | A key from the person, in an environment variable | Free plan: not commercial. Also when paid, do not put the files into a public repository |
| Speech | [Piper](https://github.com/OHF-Voice/piper1-gpl) 1.9.2, [Kokoro](https://github.com/hexgrad/kokoro) 0.9.4 | `audio.md` in `playreel:assets` | Kokoro has no Turkish and no German |

## Video

| Need | Tool | Take it | Mind |
|---|---|---|---|
| The project already uses Remotion | [Remotion](https://github.com/remotion-dev/remotion) 4.0.551 | `npm i -E remotion@4.0.551 @remotion/cli@4.0.551`. Its [skills](https://github.com/remotion-dev/skills) at commit `2d81424`: copy one folder | Companies with four or more people pay. The skills carry no licence file, so do not republish them. `npx remotion skills add` brings the newest files, not the ones you have read |
| The person has a Lottie file from a designer | [lottie-web](https://github.com/airbnb/lottie-web) 5.13.0, MIT | `import lottie from 'lottie-web/build/player/lottie_light.js'`, `autoplay: false`, and `goToAndStop(t * fps, true)`. 0.2 MB | For new work take GSAP. No release since May 2025. Expressions in a file are code: the light build leaves them out |
| Subtitles from speech in a video | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) 1.2.1, MIT | `pip install faster-whisper==1.2.1` in a virtual environment | `npx hyperframes transcribe` is often enough. Names come out wrong: the person reads them |
| Recording the screen with camera and sound | [OBS Studio](https://github.com/obsproject/obs-studio) 33.0.3, GPL-2.0 | The person installs and uses it | For the game alone use the recorder in `parts.md` in `playreel:game` |

## Testing in a browser

| Need | Tool | Take it | Mind |
|---|---|---|---|
| Why is it slow, what fills the memory | [chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) 1.17.0, BSD-3-Clause | `claude mcp add chrome-devtools --env CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1 -- npx -y chrome-devtools-mcp@1.17.0 --no-usage-statistics --no-performance-crux` | Without the two flags it sends data to Google. It finds only Google Chrome: for Chromium `preflight.mjs web` prints this line with `--executablePath` |
| Clicking through a page without a test file | [playwright-mcp](https://github.com/microsoft/playwright-mcp) 0.0.88, Apache-2.0 | `claude mcp add playwright -- npx -y @playwright/mcp@0.0.88 --isolated` | The tests in `playreel:playtest` are repeatable, so prefer them |
| Hands, gestures, face or objects from the camera | [MediaPipe](https://github.com/google-ai-edge/mediapipe) | `body-control.md` in `playreel:game` | |

## Skill packs

Each holds skills for one subject. Read a folder, copy only that one, as step 4 of `more-tools.md` says.

| Pack | Good for | Mind |
|---|---|---|
| [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) at commit `2edd54a`, Apache-2.0 | 82 skills in `skills/<group>/<name>/`: Unity, Unreal, Roblox, Bevy, Defold, LÖVE, pygame, PixiJS, Ebitengine, multiplayer, shaders, saves, dialogue, publishing on Steam and itch.io | Its install line copies all 82, from the newest version |
| [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) at commit `def2d5b`, MIT | Graphics, effects, menus and speed in three.js: `threejs-aaa-graphics-builder`, `threejs-aaa-vfx-builder`, `threejs-game-ui-designer`, `threejs-debug-profiler` | Written for `WebGLRenderer`, so not for the cinematic template. Do not run `install.sh`. It reads files from its neighbours `threejs-game-director` and `threejs-aaa-graphics-builder`. With a Tripo or Gemini key in the environment it makes paid models |
| [MengTo/Skills](https://github.com/mengto/skills) at commit `e822e1e`, MIT | About 300 skills for pages, 3D scenes, games and films. Read single ones for their checks, such as how they look for a bad frame or let pictures be judged, and write the idea anew | Read, not run: the skills that check films, compare pixels and give scores, and the one for shipping. No script was started. Do not install the lot, because an install brings whatever is there that day. Its 3D effects are GLSL for WebGL, not for `WebGPURenderer`. Some mention a paid service, a few need a Mac. **Never install `workflow-ship-change`:** it tells an agent to push and publish without asking |

## Worth a look, not a tool

- [Game UI Database](https://www.gameuidatabase.com/): menus of many games. For the person to browse: the site does not allow agents.
