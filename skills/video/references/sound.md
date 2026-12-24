# Sound effects for a video

The presets of `sfx.mjs` in `playreel:assets` sound like an old arcade game. An explainer needs soft, neutral sounds. ffmpeg makes them:

```
# A chime: two sine waves that fade. 523 Hz is a C. Use 659 and 784 for a higher step
ffmpeg -nostdin -f lavfi -i "aevalsrc='0.3*exp(-4*t)*sin(2*PI*523*t)+0.12*exp(-6*t)*sin(2*PI*1046*t)':s=48000:d=1.2" -af "afade=t=in:d=0.01,afade=t=out:st=0.9:d=0.3" assets/chime.wav

# A whoosh: filtered noise that rises and falls
ffmpeg -nostdin -f lavfi -i "anoisesrc=c=pink:a=0.5:d=0.9:r=48000:seed=7" -af "highpass=f=200,lowpass=f=1400,afade=t=in:d=0.45,afade=t=out:st=0.45:d=0.45" assets/whoosh.wav
```

They peak at -9 dB and -17 dB. The person must judge how they sound.

## Does each sound land where it should?

Write down the second at which something is seen to happen, and use that number for the movement and for the `data-start` of the sound. Then let the finished
video tell you what can be heard in it:

```
npx hyperframes audio out/final.mp4
```

For a click at 1.2 s and a quieter one at 4.5 s it answered 1.195 and 4.495. More than two frames away from the picture is a mistake. It does not find
sounds that start softly or lie on top of each other. A file of your own can be measured in the same way.

- Start a whoosh 0.3 to 0.4 s before the cut, so that its loudest point is near the cut. Start a chime with the movement it belongs to.
- One sound for each kind of event is enough. Not every movement needs one.

## Attributes of `<audio>`

| Attribute | Does |
|---|---|
| `id` | Required. Without it `check` reports an error |
| `data-start`, `data-duration` | When it plays, in seconds of the video |
| `data-media-start` | Where in the file it begins |
| `data-volume` | 1 is unchanged, 0.5 is 6 dB quieter. Values up to 3.98 make it louder |
| `data-fade-in`, `data-fade-out` | Seconds of fade at the two ends |

`data-track-index` changes only the view in the visual editor. `data-start`, `data-duration` and `data-volume` were rendered here. The others come from
`npx hyperframes docs audio`.

## How loud

`check-video.mjs` writes `"sparse": true` when more than half of the video is silent. It then judges the peak and not the loudness. Do not
raise a few soft effects to -14 LUFS: they become shots. Below -15 dB it warns, because a phone may not play them loud enough. These limits are
starting values.
