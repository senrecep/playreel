#!/usr/bin/env node
// Facts about a finished video, and a contact sheet to look at.
// node check-video.mjs out/final.mp4 [--sheet out/sheet.png] [--width 1920 --height 1080] [--max-still 3]
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { run, sheet } from '../../playtest/scripts/sheet.mjs';

const { values: v, positionals: [file] } = parseArgs({
  allowPositionals: true,
  options: { sheet: { type: 'string' }, width: { type: 'string' }, height: { type: 'string' }, 'max-still': { type: 'string', default: '3' } },
});
if (!file) { console.error('Usage: node check-video.mjs <video> [--sheet sheet.png] [--width w --height h] [--max-still s]'); process.exit(2); }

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
  if (v.width && video.width !== Number(v.width)) problems.push(`Width is ${video.width}, expected ${v.width}.`);
  if (v.height && video.height !== Number(v.height)) problems.push(`Height is ${video.height}, expected ${v.height}.`);
  if (black.some(([s]) => s < 0.05)) problems.push('The video starts on black, so its thumbnail is black.');
  else if (black.length) warnings.push('There is black in the video: see "black".');
  if (frozen.length) warnings.push(`The picture stands still for more than ${still} s: see "frozen". That is right for an end card, wrong elsewhere.`);
  if (/\.(mp4|m4v|mov)$/i.test(file) && !startsFast(file)) warnings.push('The index is at the end. Remux with: ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4');

  const report = {
    ok: problems.length === 0, problems, warnings, file, seconds: duration, megabytes: +(Number(probe.format.size) / 1e6).toFixed(2),
    size: `${video.width}x${video.height}`, fps: +(n / d).toFixed(3), codec: video.codec_name, sound: sound ?? 'none', black, frozen,
  };
  if (v.sheet) report.sheet = sheet(file, { out: v.sheet, count: Math.min(30, Math.max(6, Math.ceil(duration))), cols: 6 });
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
} catch (e) { console.error(e.message); process.exit(1); }
