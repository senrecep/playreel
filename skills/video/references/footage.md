# Footage with ffmpeg

Never write over the source file. Look at it first: `ffprobe -v error -show_format -show_streams -of json in.mp4`, and make a contact
sheet with `playreel:playtest`.

`-nostdin` stops ffmpeg from waiting for a key when no person is there to press one. An output file that exists already is then an error: add `-y`
when you mean to replace it.

```
# Cut from 12.5 s, 8 s long, exact to the frame
ffmpeg -nostdin -ss 12.5 -i in.mp4 -t 8 -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart cut.mp4

# Join files with the same size and frame rate. list.txt: file 'a.mp4' per line
ffmpeg -nostdin -f concat -safe 0 -i list.txt -c copy joined.mp4

# Landscape to portrait, with a blurred copy behind it
ffmpeg -nostdin -i in.mp4 -filter_complex "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=30[b];[0:v]scale=1080:-2[f];[b][f]overlay=(W-w)/2:(H-h)/2" -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a copy tall.mp4

# Even out loudness
ffmpeg -nostdin -i in.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:v copy -c:a aac -b:a 192k level.mp4

# GIF, 640 px wide
ffmpeg -nostdin -i in.mp4 -vf "fps=15,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" out.gif

# Burn in captions. Needs a build with the subtitles filter
ffmpeg -nostdin -i in.mp4 -vf "subtitles=captions.srt:force_style='FontSize=22,Outline=2'" -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a copy captioned.mp4
```

- These commands keep the colour tags of the source. If the source has none, `check-video.mjs` warns, and only its maker knows the right ones.
- On a Mac, Homebrew's plain `ffmpeg` lacks `subtitles` and `drawtext`. Use `ffmpeg-full` by its path, or draw captions in HyperFrames.
- For captions from speech, use `faster-whisper` in its own `uv` environment. Read the result: names are often wrong.
- Titles and graphics over footage are easier in HyperFrames, with the footage as a `<video>` clip.
- A GIF over 10 MB is better as an MP4 with `autoplay muted loop playsinline`.
- A person in the footage must have agreed to it being published. Ask when you are not sure.
