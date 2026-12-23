// Runs every helper script on small generated files. Needs Node and ffmpeg. node tests/scripts.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'playreel '));   // the space is deliberate
const script = (path) => join(root, 'skills', path);
const run = (command, args, cwd = work) => {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 120_000, shell: false });
  if (r.error) throw r.error;
  return { status: r.status, out: r.stdout, err: r.stderr };
};
const node = (path, ...args) => run(process.execPath, [script(path), ...args]);
const ffmpeg = (...args) => {
  const r = run('ffmpeg', ['-v', 'error', '-y', ...args]);
  assert.equal(r.status, 0, r.err);
};
const h264 = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
const tests = {
  'preflight prints a verdict for every area'() {
    const r = node('playreel/scripts/preflight.mjs', '--json');
    assert.ok([0, 1].includes(r.status), r.err);
    const report = JSON.parse(r.out);
    assert.ok(report.tools.find((t) => t.name === 'node').ok);
    for (const t of report.tools) assert.ok(t.ok || t.fix, `${t.name} has a fix`);
    assert.equal(node('playreel/scripts/preflight.mjs', 'nonsense').status, 2);
  },
  'check-video accepts a good file with sound'() {
    ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=4', '-f', 'lavfi', '-i', 'sine=f=440:d=4', ...h264, '-c:a', 'aac', 'good.mp4');
    const r = node('video/scripts/check-video.mjs', 'good.mp4', '--width', '1280', '--height', '720');
    assert.equal(r.status, 0, r.out + r.err);
    const report = JSON.parse(r.out);
    assert.notEqual(report.sound, 'none');
    assert.deepEqual(report.black, []);
  },
  'check-video refuses a wrong size'() {
    assert.equal(node('video/scripts/check-video.mjs', 'good.mp4', '--width', '1920', '--height', '1080').status, 1);
  },
  'check-video sees a black start and not a dark design'() {
    ffmpeg('-f', 'lavfi', '-i', 'color=black:s=640x360:r=30:d=1', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=2', '-filter_complex', '[0][1]concat=n=2', ...h264, 'black.mp4');
    ffmpeg('-f', 'lavfi', '-i', 'color=0x14161f:s=640x360:r=30:d=2', '-vf', 'drawbox=x=40:y=80:w=280:h=60:color=white:t=fill', ...h264, 'dark.mp4');
    assert.ok(JSON.parse(node('video/scripts/check-video.mjs', 'black.mp4').out).black.length > 0);
    assert.deepEqual(JSON.parse(node('video/scripts/check-video.mjs', 'dark.mp4').out).black, []);
  },
  'sheet works from a video and from a folder'() {
    assert.equal(node('playtest/scripts/sheet.mjs', 'good.mp4', '-o', 'a.png', '--from', '1', '--to', '2', '--count', '9', '--cols', '3').status, 0);
    mkdirSync(join(work, 'shots'));
    ffmpeg('-i', 'good.mp4', '-vf', 'fps=2', join('shots', 'burst_%02d.png'));
    assert.equal(node('playtest/scripts/sheet.mjs', 'shots', '-o', 'b.png', '--match', 'burst_', '--count', '6').status, 0);
    assert.ok(statSync(join(work, 'a.png')).size > 1000 && statSync(join(work, 'b.png')).size > 1000);
  },
  'ledger finds gaps and non-commercial files'() {
    mkdirSync(join(work, 'src'));
    for (const f of ['own.png', 'nc.png']) copyFileSync(join(work, 'a.png'), join(work, 'src', f));
    const add = (...args) => node('assets/scripts/ledger.mjs', 'add', ...args);
    assert.equal(add('src/own.png', '--licence', 'own').status, 0);
    assert.equal(node('assets/scripts/ledger.mjs', 'check', 'src').status, 1, 'nc.png has no entry yet');
    assert.equal(add('src/nc.png', '--licence', 'CC-BY-NC-4.0', '--author', 'A', '--source', 'https://example.com').status, 0);
    const whole = node('assets/scripts/ledger.mjs', 'check', 'src');
    assert.equal(whole.status, 0, whole.out + whole.err);
    assert.equal(node('assets/scripts/ledger.mjs', 'check', 'src', '--commercial').status, 1);
    const icon = add('src/own.png', '--licence=CC BY 3.0', '--author=-dash-', '--source=https://example.com');
    assert.equal(JSON.parse(icon.out).verdict, 'credit', icon.err);
    assert.equal(add('src/own.png', '--licence', 'own').status, 0);
  },
  'ledger credits the sources of a file that was made from others'() {
    const add = (...args) => node('assets/scripts/ledger.mjs', 'add', ...args);
    mkdirSync(join(work, 'dl'));
    for (const f of ['dl/one.png', 'dl/two.png', 'src/mix.png']) copyFileSync(join(work, 'a.png'), join(work, f));
    assert.equal(add('dl/one.png', 'dl/two.png', '--licence', 'CC-BY-4.0', '--author', 'Ada', '--source', 'https://example.com/ada').status, 0);
    assert.equal(add('src/mix.png', '--from', 'nowhere').status, 2, 'a source without an entry is an error');
    assert.equal(add('src/mix.png', '--from', 'dl').status, 0);
    assert.match(node('assets/scripts/ledger.mjs', 'credits').out, /Ada/);
  },
  'find searches the catalog without a network'() {
    writeFileSync(join(work, 'offline.mjs'), "globalThis.fetch = () => { throw new Error('asked the network'); };");
    const packs = (...words) => run(process.execPath, ['--import', './offline.mjs', script('assets/scripts/find.mjs'), 'packs', ...words]);
    for (const [words, id] of [['soldier rifle', 'rocketbox'], ['dwarf', 'quaternius-people'], ['dog animal', 'quaternius-animated-animals']]) {
      const r = packs(words);
      assert.equal(r.status, 0, r.err);
      assert.match(r.out, new RegExp(`^${id} `, 'm'), words);
    }
    assert.match(packs('xyzzy').out, /No checked pack/);
  },
  'find downloads only after a yes, and unpacks an archive safely'() {
    // answers for one surface of ambientCG: the archive holds a picture outside its folder, a scene and two normal maps
    writeFileSync(join(work, 'answers.mjs'), `globalThis.fetch = async (url) => new Response(url.includes('/get?') ? Buffer.from('UEsDBBQAAAAIACskl10fDvMEDQAAABgBAAAMAAAAQTFfQ29sb3IuanBnS87PyS8tUkgepVApAFBLAwQUAAAAAAArJJdd7MJhLwIAAAACAAAADwAAAEExX05vcm1hbEdMLmpwZ2dsUEsDBBQAAAAAACskl11SRZYeAgAAAAIAAAAPAAAAQTFfTm9ybWFsRFguanBnZHhQSwMEFAAAAAAAKySXXYMW3IwBAAAAAQAAAA4AAAAuLi8uLi9ldmlsLnBuZ3hQSwMEFAAAAAAAKySXXfnvvnEBAAAAAQAAAAgAAABBMS5ibGVuZGJQSwECFAMUAAAACAArJJddHw7zBA0AAAAYAQAADAAAAAAAAAAAAAAAgAEAAAAAQTFfQ29sb3IuanBnUEsBAhQDFAAAAAAAKySXXezCYS8CAAAAAgAAAA8AAAAAAAAAAAAAAIABNwAAAEExX05vcm1hbEdMLmpwZ1BLAQIUAxQAAAAAACskl11SRZYeAgAAAAIAAAAPAAAAAAAAAAAAAACAAWYAAABBMV9Ob3JtYWxEWC5qcGdQSwECFAMUAAAAAAArJJddgxbcjAEAAAABAAAADgAAAAAAAAAAAAAAgAGVAAAALi4vLi4vZXZpbC5wbmdQSwECFAMUAAAAAAArJJdd+e++cQEAAAABAAAACAAAAAAAAAAAAAAAgAHCAAAAQTEuYmxlbmRQSwUGAAAAAAUABQAmAQAA6QAAAAAA', 'base64')
      : JSON.stringify({ assets: [{ id: 'A1', title: 'A 1', maps: [], downloads: [{ attributes: '1K-JPG', extension: 'zip', size: 9, url: 'https://ambientcg.com/get?file=A1_1K-JPG.zip' }] }] }));`);
    const get = (...more) => run(process.execPath, ['--import', './answers.mjs', script('assets/scripts/find.mjs'), 'get', 'ambientcg:A1', '--to', 'in', ...more]);
    assert.equal(get().status, 3);
    assert.ok(!existsSync(join(work, 'in')));
    const r = get('--yes');
    assert.equal(r.status, 0, r.err);
    assert.deepEqual(readdirSync(join(work, 'in/ambientcg/A1_1K-JPG')).sort(), ['A1_Color.jpg', 'A1_NormalGL.jpg', 'evil.png']);
    assert.equal(readFileSync(join(work, 'in/ambientcg/A1_1K-JPG/A1_Color.jpg'), 'utf8'), 'colour '.repeat(40));
    assert.equal(JSON.parse(readFileSync(join(work, 'assets.ledger.json'), 'utf8')).filter((e) => e.source === 'https://ambientcg.com/a/A1').length, 3);
  },
  'sfx writes the same sound for the same seed'() {
    writeFileSync(join(work, 'package.json'), '{"private":true}');
    const npm = spawnSync('npm install -E jsfxr@1.4.1 --no-audit --no-fund', { cwd: work, shell: true, encoding: 'utf8' });
    assert.equal(npm.status, 0, npm.stderr);
    for (const name of ['x', 'y']) assert.equal(node('assets/scripts/sfx.mjs', 'pickupCoin', name, '--count', '1', '--seed', '7', '--peak=-6').status, 0);
    const wav = (letter) => readFileSync(join(work, readdirSync(work).find((f) => f.startsWith(letter) && f.endsWith('.wav'))));
    assert.ok(wav('x').equals(wav('y')));
  },
  'inspect_glb measures a model against a picture (only where Blender is installed)'() {
    if (spawnSync('blender', ['--version']).error) return;
    const blender = (path, ...args) => run('blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', script(path), '--', ...args]);
    const inspect = (...args) => blender('assets/scripts/inspect_glb.py', 'crate.glb', 'crate', '--size', '256', ...args);
    const report = (r) => JSON.parse(r.out.match(/^GLB (.*)$/m)[1]);
    assert.equal(blender('assets/scripts/make_prop.py', 'crate.glb').status, 0);
    assert.equal(report(inspect()).reference, undefined);
    copyFileSync(join(work, 'crate_1front.png'), join(work, 'right.png'));
    copyFileSync(join(work, 'crate_5corner.png'), join(work, 'wrong.png'));
    const { reference, warnings } = report(inspect('--ref', 'front=right.png', 'side=wrong.png'));
    assert.ok(reference.front.overlap > 0.97, `front ${reference.front.overlap}`);
    assert.ok(reference.side.overlap < 0.9 && warnings.some((w) => w.includes('side view covers only')), `side ${reference.side.overlap}`);
    const broken = inspect('--ref', 'front=package.json');
    assert.ok(broken.status === 1 && broken.err.includes('not a picture'), broken.err);
  },
  'plugin files and links between skills are intact'() {
    for (const f of ['plugin.json', 'marketplace.json']) JSON.parse(readFileSync(join(root, '.claude-plugin', f), 'utf8'));
    for (const name of readdirSync(join(root, 'skills')).filter((n) => !n.startsWith('.'))) {
      const text = readFileSync(join(root, 'skills', name, 'SKILL.md'), 'utf8');
      assert.match(text, new RegExp(`^---\\r?\\nname: ${name}\\r?\\ndescription: .{40,}`));
      for (const [, path] of text.matchAll(/`((?:references|scripts|templates|template)\/[^`\s]*)`/g)) {
        assert.ok(existsSync(join(root, 'skills', name, path)), `${name}: ${path} is missing`);
      }
    }
  },
  'every page that a page names exists'() {
    const pages = readdirSync(join(root, 'skills'), { recursive: true }).filter((f) => f.endsWith('.md') && !/node_modules|\.omc/.test(f));
    const known = new Set([...pages.map((f) => basename(f)), 'README.md', 'CREDITS.md', 'LICENSE.md', 'facts.md', 'NOTES.md', 'CLAUDE.md', 'AGENTS.md', 'wall-of-shame.md', 'CATALOG.md']);   // files of a project or of another repository
    for (const page of pages) {
      for (const [, name] of readFileSync(join(root, 'skills', page), 'utf8').matchAll(/`(?:[^`\s]*\/)?([\w-]+\.md)`/g)) assert.ok(known.has(name), `${page} names ${name}`);
    }
  },
  'the repository stays small'() {
    const files = run('git', ['ls-files', '-co', '--exclude-standard', '-z'], root).out.split('\0').filter(Boolean);
    const bytes = files.reduce((sum, f) => sum + (existsSync(join(root, f)) ? statSync(join(root, f)).size : 0), 0);
    assert.ok(files.length > 20 && bytes < 5e6, `${files.length} files, ${(bytes / 1e6).toFixed(1)} MB. Models, pictures and sounds do not belong here: find.mjs downloads them.`);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 800)}`); }
}
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
