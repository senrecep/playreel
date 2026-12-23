# Generated images and models

Nothing on this page was run while it was written. Use it when CC0 packs and code are not enough. The addresses are in `tool-list.md` in
`playreel:playreel`.

| Need | Without a strong graphics card | With 8 GB or more | With 16 GB or more |
|---|---|---|---|
| Image, texture, background | Gemini image API (paid) | stable-diffusion.cpp with FLUX.2 klein 4B or Z-Image-Turbo | The same, larger |
| Pixel explosion, spell, weather | pixelfx, see below | | |
| Sprite sheet of a figure | Draw one image and move it by code | | |
| 3D model | Tripo (paid) | | TRELLIS.2 or Pixal3D, not for something that will be sold |

1. Say what it costs or how much it downloads, and wait for a yes.
2. Generate one test image for the style. Get a yes for it, then reuse its prompt and settings for everything else.
3. Ask for one object on a plain background, and cut it out afterwards.
4. Look at each result at the size at which it appears. Check hands, text and edges.
5. A generated model needs the same inspection as any other. Expect too many triangles, no clean base and baked-in shadows.
6. Record it with `--licence ai:<tool>` and the address of the terms.

**A character from a picture.** Generators guess every side they do not see.

1. Draw the front first and get a yes. Then make side and back from that picture, each as its own file, at the same height.
2. Arms away from the body in an A-pose, legs apart, hands empty, mouth closed, nothing that hangs loose. Make weapon, cape and bag as models of their own.
3. Flat light and a plain background, without a shadow on the ground.
4. Clean the model before it gets a skeleton: one connected body, no loose pieces inside, feet on the ground, real height in metres, fewer
   triangles. `inspect_glb.py` names most of these faults, and `--ref front=front.png` shows what the generator changed.
5. Then the skeleton. `characters.md` says which ones fit the free clips, `tool-list.md` names tools that make one.

Do not ask for the style of a living artist, a brand or a character that belongs to someone else.

## Images on the person's own machine

Take the program for the system from the release of `stable-diffusion.cpp` that `tool-list.md` names. Three files from Hugging Face make up FLUX.2 klein 4B,
about 5.2 GB together, all Apache-2.0:

- `flux-2-klein-4b-Q4_0.gguf` from [leejet/FLUX.2-klein-4B-GGUF](https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF)
- `Qwen3-4B-Q4_K_M.gguf` from [unsloth/Qwen3-4B-GGUF](https://huggingface.co/unsloth/Qwen3-4B-GGUF)
- `full_encoder_small_decoder.safetensors` from [black-forest-labs/FLUX.2-small-decoder](https://huggingface.co/black-forest-labs/FLUX.2-small-decoder)

```
sd-cli --diffusion-model flux-2-klein-4b-Q4_0.gguf --llm Qwen3-4B-Q4_K_M.gguf --vae full_encoder_small_decoder.safetensors \
  -p "a wooden crate, plain grey background" --cfg-scale 1.0 --steps 4 --offload-to-cpu -o crate.png
```

## Pixel effects with pixelfx

It holds 244 finished effects and draws them into sprite sheets, without a graphics card. It is not on npm, so never run `npm i pixelfx`.

```
git clone https://github.com/patch-gg/pixelfx "<new folder>/pixelfx"
git -C "<new folder>/pixelfx" checkout 5294518ce7c72e48b6100a744596e0acf57f2826
```

Search `docs/CATALOG.md` with `grep` for an effect. Then run `node tools/render.mjs ice/frost-nova --sheet` in that folder. It needs no `npm install`, and
writes three files below `records/ice/frost-nova/`. Look at `contact.png`, and copy the other two into `src/art/` of the game. The figure in `contact.png` is not in the sheet.

This ran in the web template, also as one built file. Play the effect by the clock of the game, so that `advance()` in a test moves it too:

```ts
import nova from './art/frost-nova.png';
import sheet from './art/frost-nova.json';
const { frameSize: [frameWidth, frameHeight], pivot, frames, fps } = sheet.meta.pixelfx;
// preload()
this.load.spritesheet('nova', nova, { frameWidth, frameHeight });
// create()
this.nova = this.add.sprite(0, 0, 'nova').setOrigin(pivot[0] / frameWidth, pivot[1] / frameHeight).setVisible(false);
// when it happens: this.nova.setPosition(x, y); this.novaAt = this.harness.clock;   novaAt starts at -1
// update()
const frame = Math.floor((this.harness.clock - this.novaAt) * fps);
this.nova.setVisible(this.novaAt >= 0 && frame < frames);
if (this.nova.visible) this.nova.setFrame(frame);
```

- `createFromAseprite` of Phaser does not work with this JSON. It looks for frames called "0" and "1", and they are called "frost-nova 0".
- The sheet of `ice/frost-nova` has 0.8 MB, that of `explosions/nuke` 6.7 MB. 15 of the 244 are wider or higher than 4096 pixels, which is too much for some phones.
  `--fps 15` brings all of them below that, except `explosions/nuke`.
- Record the sheet with `--licence MIT --author "Patch"`. If the top of the file of that effect in `src/fx/` names someone else, add that name.

## Paid services

- **Tripo:** on the free plan the result belongs to Tripo. Download at once, because files disappear after 7 days.
- **Gemini:** the terms bar apps that are aimed at people under 18.
