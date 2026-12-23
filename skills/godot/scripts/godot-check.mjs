#!/usr/bin/env node
// Runs a Godot project and reads the log, because Godot can exit 0 after a script error.
// node godot-check.mjs [project] [--script res://test/balance.gd] [--capture res://test/capture.gd] [--timeout 90]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { run, sheet } from '../../playtest/scripts/sheet.mjs';

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: { script: { type: 'string', multiple: true }, capture: { type: 'string' }, timeout: { type: 'string', default: '90' } },
});
const project = resolve(positionals[0] ?? '.');
if (!existsSync(join(project, 'project.godot'))) {
  console.error(`No project.godot in ${project}`);
  process.exit(2);
}
const candidates = [process.env.GODOT, 'godot', 'godot4', 'Godot', '/Applications/Godot.app/Contents/MacOS/Godot'].filter(Boolean);
const godot = candidates.find((c) => spawnSync(c, ['--version'], { timeout: 20_000 }).status === 0);
if (!godot) {
  console.error('Godot not found. Install it, or set GODOT to the full path (on Windows: the *_console.exe file).');
  process.exit(2);
}

const shots = join(project, 'shots');
mkdirSync(shots, { recursive: true });
// Without this file Godot imports every saved frame and every npm package as part of the game.
for (const dir of [shots, join(project, 'node_modules')]) if (existsSync(dir)) writeFileSync(join(dir, '.gdignore'), '');
const BAD = /SCRIPT ERROR|Parse Error|^ERROR:|^FAILED:|Failed to load/;
const steps = [];
function step(name, args) {
  const log = join(shots, `${name}.log`);
  rmSync(log, { force: true });
  const r = spawnSync(godot, ['--path', project, '--log-file', log, ...args], { encoding: 'utf8', timeout: Number(v.timeout) * 1000, maxBuffer: 1 << 28 });
  const text = `${r.stdout}\n${r.stderr}\n${existsSync(log) ? readFileSync(log, 'utf8') : ''}`;
  const lines = [...new Set(text.split(/\r?\n/).map((l) => l.trim()))];
  const errors = lines.filter((l) => BAD.test(l));
  if (r.error?.code === 'ETIMEDOUT') errors.unshift(`Stopped after ${v.timeout} s. A script error before quit() makes Godot run forever.`);
  else if (r.status !== 0) errors.push(`Exit code ${r.status ?? r.signal}`);
  steps.push({ name, ok: errors.length === 0, errors: errors.slice(0, 12), output: lines.filter((l) => /^BALANCE /.test(l)) });
  return errors.length === 0;
}

/** The longest run of frames that are the same file, byte for byte. */
function longestStill(frames) {
  let best = { frames: 0 }, start = 0, before;
  const names = readdirSync(frames).filter((f) => f.endsWith('.png')).sort();
  names.forEach((name, i) => {
    const now = readFileSync(join(frames, name));
    if (!before?.equals(now)) start = i;
    if (i - start + 1 > best.frames) best = { frames: i - start + 1, from: names[start], to: name };
    before = now;
  });
  return best;
}

// Import first: it registers class_name types and new assets. Nothing after it is meaningful if it fails.
if (step('import', ['--headless', '--import'])) {
  step('run', ['--headless', '--quit-after', '120']);
  for (const [i, script] of (v.script ?? []).entries()) step(`script${i + 1}`, ['--headless', '--script', script]);
  if (v.capture) {
    const frames = join(shots, 'frames');
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames);
    // Never --headless here: the headless renderer has no picture to save. Linux without a display needs xvfb-run.
    if (step('capture', ['--write-movie', join(frames, 'f.png'), '--fixed-fps', '30', '--resolution', '960x540', '--script', v.capture])) {
      const last = steps.at(-1);
      last.sheet = sheet(frames, { out: join(shots, 'sheet.png'), count: 12 }).out;
      const still = longestStill(frames);
      if (still.frames >= 30) last.errors.push(`${still.from} to ${still.to} are the same picture. Godot repeats the last picture while its window is covered or minimised. Take the force_draw() line and the ticking corner from the template's test/capture.gd.`);
      last.peak = Number(/max_volume: (\S+) dB/.exec(run('ffmpeg', ['-hide_banner', '-nostats', '-i', join(frames, 'f.wav'), '-af', 'volumedetect', '-f', 'null', '-']).stderr)?.[1]);
      if (last.peak > -0.5) last.errors.push(`The sound peaks at ${last.peak} dB, so it clips. Turn the sounds down, or copy default_bus_layout.tres from the template.`);
      last.ok = last.errors.length === 0;
    }
  }
}
const ok = steps.every((s) => s.ok);
console.log(JSON.stringify({ ok, godot, steps }, null, 2));
process.exit(ok ? 0 : 1);
