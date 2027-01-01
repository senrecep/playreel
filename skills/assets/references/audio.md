# Music, loops and voice

## Files

- Effects: mono, WAV when they are short. Music: stereo, OGG or M4A at 128 to 192 kbit/s.
  For a claude.ai artifact use MP3 or WAV, as `ship.md` in `playreel:game` says.
- Browsers start sound only after a tap or a key press.
- Mix: voice loudest, effects next, music about 12 dB below the voice. Give the player separate volume settings.
- Rank the sounds: danger is louder than the rest, or the rest gets quieter while it lasts. `sound.ts` of the web template keeps the sum below the limit, and it cannot say what matters.

## Loops

A loop must be a whole number of bars. One bar in 4/4 lasts 240 / BPM seconds, so 8 bars at 120 BPM are 16 seconds. Cut it at that length and listen across
the seam. MP3 adds silence at the start, so use OGG or WAV for loops.

```
ffmpeg -nostdin -i track.wav -t 16 -c:a libvorbis -q:a 5 loop.ogg
```

If your ffmpeg has no `libvorbis`, use M4A: `-c:a aac -b:a 160k loop.m4a`.

## Look at a sound

```
ffmpeg -nostdin -i coin.wav -af volumedetect -f null -
ffmpeg -nostdin -i coin.wav -lavfi showspectrumpic=s=800x400 coin.png
```

A picture shows silence, clipping and length. It does not show whether a sound is pleasant.

## A step on stone sounds like metal

Look at the echo before you change the sound. A long echo that is thin and the same in both ears makes every hit ring. Record one hit through the whole chain into a WAV, with an `OfflineAudioContext`, and measure it:

```
ffmpeg -nostdin -i hit.wav -af volumedetect -f null -                          # max_volume, for example -3 dB
ffmpeg -nostdin -i hit.wav -af silencedetect=noise=-63dB:d=0.2 -f null -       # 60 dB below it: silence_start is the length of the echo
ffmpeg -nostdin -i hit.wav -af "pan=mono|c0=c0-c1,volumedetect" -f null -      # -91 dB: both ears hear the same
```

In one game a stone room had 3 seconds, and about 1 second replaced it. The three lines ran on made sounds of known length. Whether the step now sounds like stone only a person can say.

Before you look for a new sound, hold the old one against it: record a real step on that ground and compare the two `showspectrumpic` pictures. In one game stone was far off and wood was not, so only one new file came.

## Sound that follows a number

Engines, wind, wheels and rain change all the time, so they are not files that you start. Make one loop of noise in the browser and let the
speed move its filter and its volume. This was built and measured in a ride game, and nobody has judged its sound yet:

```ts
const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
noise.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 300 });
const gain = new GainNode(ctx, { gain: 0 });
source.connect(filter).connect(gain).connect(master);
source.start();
// each frame, speed from 0 to 1
gain.gain.setTargetAtTime(0.3 * speed, ctx.currentTime, 0.06);
filter.frequency.setTargetAtTime(300 + 900 * speed, ctx.currentTime, 0.06);
```

For wind let the volume grow with the square of the speed. Create or resume the `AudioContext` in the first click or key.

## A gun, a door, a hit: layers

A real shot is three sounds together: the crack, the body and the tail of the place. The catalog pack `gun-sounds` has them as separate files.
Play them at the same moment, change the pitch of the first two by a few percent each time, and let the tail ring while the next shot starts.
Recipes for chimes and whooshes with ffmpeg are in `sound.md` in `playreel:video`.

## Music

1. A CC0 track. The catalog has `kenney-music-loops` and `kenney-music-jingles`: `find.mjs packs music`.
2. A model on the person's machine: ACE-Step 1.5 (MIT) needs a graphics card with 4 GB, better 6 GB, or a Mac with Apple Silicon, and about 10 GB of disk.
   The address is in `tool-list.md` in `playreel:playreel`. Stable Audio 3 small has its own licence: read it first.
3. Lyria through the Gemini API. It costs money, so ask. Its terms bar apps that are aimed at people under 18.
4. Music that follows the game, such as a drum that joins when danger comes: Tone.js, `npm install -E tone@15.1.22` (MIT). Start it with
   `await Tone.start()` in the first click. It was not run while this page was written.

## Voice

1. The person's own recording is best, and the only free choice in many languages.
2. Kokoro through `npx hyperframes tts`, in eight languages. Turkish, German, Korean, Arabic and Russian are missing.
3. Piper 1.9.2, on the person's machine without a graphics card. A voice is about 63 MB.
4. Gemini TTS, paid, with many more languages.

```
python -m venv .venv && .venv/bin/pip install piper-tts==1.9.2
.venv/bin/python -m piper_tts.download_voices de_DE-thorsten-medium
.venv/bin/python -m piper_tts -m de_DE-thorsten-medium -f line.wav -- 'Guten Tag'
```

On Windows the folder is `.venv\Scripts`. Piper itself is GPL, which does not touch the sound it makes. Each voice has its own licence, and
the page of the voice names two things, "License" and "Training". Read both. In the medium quality these were read:

| Voices | Use |
|---|---|
| en_US-ljspeech, en_US-joe, de_DE-thorsten, es_ES-davefx, ru_RU-denis, nl_NL-pim, sv_SE-nst, pl_PL-darkman, pt_BR-cadu, ja_JP-kokoro | No credit needed |
| ru_RU-dmitri, pl_PL-gosia, pt_BR-faber, it_IT-paola, zh_CN-chaowen | Credit "Hi-Fi TTS, CC BY 4.0, openslr.org/109" |
| fr_FR-siwis, en_GB-alba | Credit Hi-Fi TTS and the dataset that the voice page names |
| tr_TR-dfki (the only Turkish one), ko_KR-kss, en_US-ryan, en_US-hfc | Not for commercial work |

Japanese needs `piper-tts[ja]`, Chinese needs `piper-tts[zh]`.

Never clone a voice without the consent of its owner. None of the music and voice models was run while this page was written.
