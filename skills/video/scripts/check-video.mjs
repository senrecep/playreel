#!/usr/bin/env node
// Facts about a finished video, and a contact sheet to look at.
// node check-video.mjs out/final.mp4 [--sheet out/sheet.png] [--width 1920 --height 1080] [--max-still 3] [--known 4.2,9]
// --known lists seconds where the picture may jump and come back at once, such as a muzzle flash.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { difference, frames } from '../../playtest/scripts/flicker.mjs';
import { run, sheet } from '../../playtest/scripts/sheet.mjs';

const usage = (why = '') => { console.error(`${why}Usage: node check-video.mjs <video> [--sheet sheet.png] [--width w --height h] [--max-still s] [--known s,s]`); process.exit(2); };
let parsed;
try { parsed = parseArgs({
  allowPositionals: true,
  options: { sheet: { type: 'string' }, width: { type: 'string' }, height: { type: 'string' }, 'max-still': { type: 'string', default: '3' }, known: { type: 'string', default: '' } },
}); } catch (e) { usage(`${e.message}\n`); }
const { values: v, positionals: [file] } = parsed;
const known = v.known.split(',').filter((t) => t.trim()).map(Number);
if (!file || known.some(Number.isNaN)) usage();

/** True when the index comes before the picture data, so a browser can start playing at once. */
function startsFast(path) {
  const fd = openSync(path, 'r');
  try {
    const end = statSync(path).size;
    const head = Buffer.alloc(16);
    for (let at = 0; at + 8 <= end;) {
      readSync(fd, head, 0, 16, at);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      const size = head.readUInt32BE(0);
      const length = size === 1 ? Number(head.readBigUInt64BE(8)) : size;
      if (length < 8) return false;
      at += length;
    }
    return false;
  } finally { closeSync(fd); }
}

/**
 * Frames that do not belong: a block of the picture jumps, and one to three frames later it is back where it was. A cut does not come back, a flash
 * fades over more frames, and noise and motion are as far from the old picture after the jump as during it.
 * shortcut: a jump of less than 8 of 255 over a block (1/18 of the picture), or less than 3 times its normal change, is not found: small things, fast camera moves.
 * shortcut: a wrong first or last frame looks like a cut and is not found. Look at both in the contact sheet.
 */
async function strayFrames(path, fps) {
  const JUMP = 8, BACK = 3, LONGEST = 3, COLS = 6; // of 255 on average; so many times nearer when it is back; frames; blocks in a row
  const found = new Map(), kept = [], free = new Array(18).fill(0);
  let i = 0;
  for await (const now of frames(path)) {
    kept.push(now);
    if (kept.length > LONGEST + 3) kept.shift();
    // The newest frame is the one that may be back. `start` is the last frame before the jump.
    for (let n = 1; n <= LONGEST && n + 2 <= kept.length; n++) {
      const at = i - n, start = kept.at(-n - 2), older = kept.at(-n - 3);
      const back = difference(start, now), calm = older && difference(older, start), off = kept.slice(-n - 1, -1).map((f) => difference(start, f));
      back.forEach((b, k) => {
        const jump = Math.min(...off.map((d) => d[k]));
        if (at < free[k] || jump < JUMP || jump < BACK * b || (calm && jump < BACK * calm[k])) return;
        free[k] = i;
        const id = `${at} ${n}`;
        found.set(id, [...(found.get(id) ?? []), k]);
      });
    }
    i++;
  }
  // shortcut: seconds are exact for a constant frame rate only, as every renderer writes it
  return [...found].map(([id, blocks]) => {
    const [at, count] = id.split(' ').map(Number), x = blocks.map((k) => k % COLS), y = blocks.map((k) => Math.floor(k / COLS)), share = (n, of) => Math.round((100 * n) / of);
    return { at: +(at / fps).toFixed(3), frame: at, frames: count, blocks: blocks.length, leftPercent: share(Math.min(...x), COLS), rightPercent: share(Math.max(...x) + 1, COLS), topPercent: share(Math.min(...y), 3), bottomPercent: share(Math.max(...y) + 1, 3) };
  }).filter((s) => !known.some((t) => Math.abs(s.at - t) <= 2 / fps + 1e-6)).sort((a, b) => a.frame - b.frame);
}

try {
  const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]).stdout);
  const video = probe.streams.find((s) => s.codec_type === 'video');
  const audio = probe.streams.find((s) => s.codec_type === 'audio');
  if (!video) throw new Error('There is no video stream.');
  const [n, d] = video.avg_frame_rate.split('/').map(Number);
  const duration = Number(probe.format.duration);
  const still = Number(v['max-still']);

  const look = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-an', '-vf', `blackdetect=d=0.2:pix_th=0.10:pic_th=0.995,freezedetect=n=-60dB:d=${still}`, '-f', 'null', '-']).stderr;
  const black = [...look.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const freezeStarts = [...look.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const freezeEnds = [...look.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const frozen = freezeStarts.map((s, i) => [s, freezeEnds[i] ?? duration]);

  const problems = [];
  const warnings = [];
  let sound = null;
  if (audio) {
    const heard = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'silencedetect=n=-45dB:d=1,ebur128=peak=true', '-f', 'null', '-']).stderr;
    const summary = heard.slice(heard.lastIndexOf('Summary:'));
    const lufs = Number(/I:\s+(-?[\d.]+|-inf) LUFS/.exec(summary)?.[1]);
    const peak = Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(summary)?.[1]);
    sound = { codec: audio.codec_name, lufs, peak, silences: [...heard.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1])) };
    const silent = [...heard.matchAll(/silence_duration: ([\d.]+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    if (!(lufs > -70)) problems.push('The audio track is silent.');
    // Between a few effects the video is silent on purpose, so its average loudness says nothing.
    else if (silent > duration / 2) {
      sound.sparse = true;
      if (peak < -15) warnings.push(`There are only a few sounds, and the loudest peaks at ${peak} dBFS. On a phone that may be too quiet: aim for -12 to -6.`);
    } else if (lufs < -18 || lufs > -11) warnings.push(`Loudness is ${lufs} LUFS. Online video sits near -14.`);
    if (peak > -1) warnings.push(`Peak is ${peak} dBFS. Keep it at -1 or below.`);
    const gap = Math.abs(Number(audio.duration ?? duration) - Number(video.duration ?? duration));
    if (gap > 0.5) warnings.push(`Audio and picture differ in length by ${gap.toFixed(2)} s.`);
  }
  if (video.pix_fmt !== 'yuv420p') problems.push(`Pixel format is ${video.pix_fmt}. Many players need yuv420p.`);
  const colour = { matrix: video.color_space, primaries: video.color_primaries, transfer: video.color_transfer };
  const none = Object.keys(colour).filter((name) => !colour[name] || colour[name] === 'unknown'), other = Object.keys(colour).filter((name) => !none.includes(name) && colour[name] !== 'bt709');
  if (none.length) warnings.push(`Colour tags are missing: ${none.join(', ')}. Players then guess, and the same film looks different in each. See "Colour" in film-a-game.md.`);
  if (other.length) warnings.push(`Colour tags are not bt709: ${other.map((name) => `${name} is ${colour[name]}`).join(', ')}. That is right for HDR or old SD footage, wrong for a film from pictures.`);
  const stray = await strayFrames(file, n / d);
  if (stray.length) warnings.push(`${stray.length} time${stray.length > 1 ? 's' : ''} the picture jumps and is back within 3 frames: see "stray". Look at them with sheet.mjs. Name the ones that belong there with --known.`);
  if (v.width && video.width !== Number(v.width)) problems.push(`Width is ${video.width}, expected ${v.width}.`);
  if (v.height && video.height !== Number(v.height)) problems.push(`Height is ${video.height}, expected ${v.height}.`);
  if (black.some(([s]) => s < 0.05)) problems.push('The video starts on black, so its thumbnail is black.');
  else if (black.length) warnings.push('There is black in the video: see "black".');
  if (frozen.length) warnings.push(`The picture stands still for more than ${still} s: see "frozen". That is right for an end card, wrong elsewhere.`);
  if (/\.(mp4|m4v|mov)$/i.test(file) && !startsFast(file)) warnings.push('The index is at the end. Remux with: ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4');

  const report = {
    ok: problems.length === 0, problems, warnings, file, seconds: duration, megabytes: +(Number(probe.format.size) / 1e6).toFixed(2),
    size: `${video.width}x${video.height}`, fps: +(n / d).toFixed(3), codec: video.codec_name, colour, sound: sound ?? 'none', black, frozen, stray: stray.slice(0, 20),
  };
  if (v.sheet) report.sheet = sheet(file, { out: v.sheet, count: Math.min(30, Math.max(6, Math.ceil(duration))), cols: 6 });
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
} catch (e) { console.error(e.message); process.exit(1); }
