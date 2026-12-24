#!/usr/bin/env node
// Says which tools are here, which are missing, and one command that fixes each gap. Installs nothing.
// node preflight.mjs [web] [godot] [video] [manim] [blender] [audio] [--json]
import { spawnSync } from 'node:child_process';
import { existsSync, statfsSync } from 'node:fs';
import { arch, homedir, platform, release, totalmem } from 'node:os';
import { delimiter, join } from 'node:path';

const args = process.argv.slice(2);
const json = args.includes('--json');
const areas = ['web', 'godot', 'video', 'manim', 'blender', 'audio'];
const asked = args.filter((a) => a !== '--json');
const unknown = asked.filter((a) => !areas.includes(a));
if (unknown.length) { console.error(`Unknown area: ${unknown.join(', ')}. Choose from: ${areas.join(', ')}`); process.exit(2); }
const wanted = new Set(asked.length ? asked : areas);
const os = platform();

const text = (commands, commandArgs) => {
  for (const command of commands.filter(Boolean)) {
    const r = spawnSync(command, commandArgs, { encoding: 'utf8', timeout: 30_000, maxBuffer: 1 << 26 });
    if (!r.error && r.status === 0) return { command, out: `${r.stdout}${r.stderr}` };
  }
  return null;
};
const numbers = (s) => (/(\d+)\.(\d+)(?:\.(\d+))?/.exec(s) ?? [0, 0, 0, 0]).slice(1).map((n) => Number(n ?? 0));
const atLeast = (have, want) => {
  for (let i = 0; i < 3; i++) if ((have[i] ?? 0) !== (want[i] ?? 0)) return (have[i] ?? 0) > (want[i] ?? 0);
  return true;
};
const fix = (mac, windows, linux) => ({ darwin: mac, win32: windows })[os] ?? linux;

const rows = [];
function check(name, use, areaList, found, minimum, how, optional = false) {
  if (!areaList.some((a) => wanted.has(a))) return;
  const version = found ? numbers(found.out) : null;
  const ok = !!version && atLeast(version, minimum);
  rows.push({
    name, use, ok, optional, version: version?.join('.') ?? null, command: found?.command ?? null,
    fix: ok ? null : `${version ? `Needs ${minimum.join('.')} or newer. ` : ''}${how}`,
  });
}

check('node', 'games, video, all helper scripts', ['web', 'godot', 'video', 'audio'], { command: 'node', out: process.version }, [22, 19, 0],
  fix('brew install node@24', 'winget install OpenJS.NodeJS.LTS', 'Install Node 24 from https://nodejs.org or your version manager'));

const ffmpegHow = fix('brew install ffmpeg', 'winget install Gyan.FFmpeg', 'sudo apt install ffmpeg');
check('ffmpeg', 'encoding, contact sheets, checks', ['web', 'godot', 'video', 'manim', 'blender', 'audio'], text(['ffmpeg'], ['-version']), [6, 1, 0], ffmpegHow);
check('ffprobe', 'reads length, size and sound', ['web', 'godot', 'video', 'manim', 'audio'], text(['ffprobe'], ['-version']), [6, 1, 0], ffmpegHow);

if (wanted.has('video')) {
  const full = ['/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg', '/usr/local/opt/ffmpeg-full/bin/ffmpeg'].filter(existsSync);
  const able = ['ffmpeg', ...full].find((c) => {
    const list = text([c], ['-hide_banner', '-filters'])?.out ?? '';
    return / drawtext /.test(list) && / subtitles /.test(list);
  });
  rows.push({
    name: 'ffmpeg text filters', use: 'burned-in captions with ffmpeg', ok: !!able, optional: true, version: null, command: able ?? null,
    fix: able ? null : fix('brew install ffmpeg-full, then call /opt/homebrew/opt/ffmpeg-full/bin/ffmpeg', 'Use the "full" build from gyan.dev', 'Use a build with libfreetype and libass'),
  });
}
check('godot', 'native games', ['godot'], text([process.env.GODOT, 'godot', 'godot4', 'Godot', '/Applications/Godot.app/Contents/MacOS/Godot'], ['--version']), [4, 8, 0],
  fix('brew install godot', 'winget install GodotEngine.GodotEngine', 'Download from https://godotengine.org/download/linux and set GODOT to its path'));
check('blender', '3D models and renders', ['blender'], text([process.env.BLENDER, 'blender', '/Applications/Blender.app/Contents/MacOS/Blender'], ['--version']), [4, 5, 0],
  os === 'darwin' && arch() === 'x64'
    ? 'Blender 5 has no Intel Mac build. Install 4.5 LTS from https://download.blender.org/release/Blender4.5/'
    : fix('brew install --cask blender', 'winget install BlenderFoundation.Blender', 'sudo snap install blender --classic'));
check('uv', 'isolated Python for Manim', ['manim'], text(['uv'], ['--version']), [0, 5, 0],
  fix('brew install uv', 'winget install astral-sh.uv', 'See https://docs.astral.sh/uv/getting-started/installation/'));

if (wanted.has('web')) {
  // Looks for files and starts nothing: on Windows even "chrome --version" opens a window.
  const programs = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const usual = fix(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'], programs.map((p) => join(p, 'Google/Chrome/Application/chrome.exe')), ['/opt/google/chrome/chrome']);
  const names = os === 'win32' ? ['chrome.exe', 'chromium.exe'] : ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'];
  const folders = Object.entries(process.env).find(([k]) => k.toUpperCase() === 'PATH')?.[1]?.split(delimiter).filter(Boolean) ?? [];
  const own = [process.env.CHROME].filter((p) => p && existsSync(p));
  const chrome = usual.find(existsSync);
  const other = [...own, ...names.flatMap((n) => folders.map((f) => join(f, n))), '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...programs.map((p) => join(p, 'Microsoft/Edge/Application/msedge.exe'))].find(existsSync);
  const ready = !!chrome && !own.length;
  rows.push({
    name: 'Google Chrome', use: 'speed and memory reports with chrome-devtools-mcp', ok: ready, optional: true, version: null, command: (ready ? chrome : other) ?? null,
    fix: ready ? null : other
      ? `That tool looks only for Google Chrome in its usual place. Give it the browser that is here:\n        claude mcp add chrome-devtools --env CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1 -- npx -y chrome-devtools-mcp@1.17.0 --no-usage-statistics --no-performance-crux --executablePath=${JSON.stringify(other)}`
      : fix('brew install --cask google-chrome', 'winget install Google.Chrome', 'Install chromium with the package manager of the system, or set CHROME to the path of a Chromium browser') + ', then run this check again',
  });
}

const disk = statfsSync(homedir());
const machine = {
  system: `${os} ${release()} ${arch()}`, memoryGB: Math.round(totalmem() / 2 ** 30), freeDiskGB: Math.round((disk.bavail * disk.bsize) / 1e9),
};
const ok = rows.every((r) => r.ok || r.optional);
if (json) console.log(JSON.stringify({ ok, machine, tools: rows }, null, 2));
else {
  console.log(`${machine.system}, ${machine.memoryGB} GB memory, ${machine.freeDiskGB} GB free`);
  for (const r of rows) console.log(`${r.ok ? 'ok     ' : r.optional ? 'option ' : 'MISSING'} ${r.name}${r.version ? ` ${r.version}` : ''}: ${r.use}${r.fix ? `\n        fix: ${r.fix}` : ''}`);
}
process.exit(ok ? 0 : 1);
