// Runs every helper script on small generated files. Needs Node and ffmpeg. node tests/scripts.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { stripTypeScriptTypes } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { mock } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'playreel '));   // the space is deliberate
const script = (path) => join(root, 'skills', path);
const all = readdirSync(join(root, 'skills'), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => !/node_modules|\.omc/.test(f)), pages = all.filter((f) => f.endsWith('.md'));
const skills = readdirSync(join(root, 'skills')).filter((n) => !n.startsWith('.')), read = (...path) => readFileSync(join(root, 'skills', ...path), 'utf8');
const plain = (text) => text.replace(/\s+/g, ' ').replace(/[`*]/g, ''); // how a title reads when somebody quotes it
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
  'preflight hands a Chromium that is not Google Chrome to the browser tool'() {
    const dir = join(work, 'bin');
    mkdirSync(dir);
    for (const f of ['chromium', 'chromium.exe', 'own browser']) writeFileSync(join(dir, f), '');
    const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['PATH', 'CHROME'].includes(k.toUpperCase())));
    const row = (env) => JSON.parse(spawnSync(process.execPath, [script('playreel/scripts/preflight.mjs'), 'web', '--json'], { env: { ...base, PATH: dir, ...env }, encoding: 'utf8' }).stdout)
      .tools.find((t) => t.name === 'Google Chrome');
    const own = row({ CHROME: join(dir, 'own browser') });
    assert.ok(own.fix.includes(`--executablePath=${JSON.stringify(join(dir, 'own browser'))}`), own.fix);
    assert.ok(readFileSync(script('playreel/references/tool-list.md'), 'utf8').includes(own.fix.match(/chrome-devtools-mcp@[\d.]+/)[0]), 'both name the same version');
    const found = row({ CHROME: join(dir, 'missing') });   // a wrong path is not passed on
    assert.ok(found.ok || found.command.startsWith(join(dir, 'chromium')), found.command);
    const none = row({ PATH: work });
    assert.ok(none.ok || none.command !== null || /then run this check again/.test(none.fix), none.fix);
  },
  'sheet works from a video and from a folder'() {
    assert.equal(node('playtest/scripts/sheet.mjs', 'good.mp4', '-o', 'a.png', '--from', '1', '--to', '2', '--count', '9', '--cols', '3').status, 0);
    mkdirSync(join(work, 'shots'));
    ffmpeg('-i', 'good.mp4', '-vf', 'fps=2', join('shots', 'burst_%02d.png'));
    assert.equal(node('playtest/scripts/sheet.mjs', 'shots', '-o', 'b.png', '--match', 'burst_', '--count', '6').status, 0);
    assert.ok(statSync(join(work, 'a.png')).size > 1000 && statSync(join(work, 'b.png')).size > 1000);
  },
  'compare puts two pictures side by side and holds the new one to its limits'() {
    // 10 percent white and 2 percent black on grey; then a green sky over a white ground
    ffmpeg('-f', 'lavfi', '-i', 'color=0x808080:s=200x100', '-vf', 'format=rgb24,drawbox=0:90:200:10:white:fill,drawbox=0:0:4:100:black:fill', '-frames:v', '1', 'old.png');
    ffmpeg('-f', 'lavfi', '-i', 'color=0x406040:s=400x200', '-vf', 'format=rgb24,drawbox=0:100:400:100:white:fill', '-frames:v', '1', 'new.png');
    const limits = ['--max-white', '20', '--max-dark', '0.12', '--max-green', '0.5'];
    const good = node('playtest/scripts/compare.mjs', 'new.png', 'old.png', '-o', 'pair.png', ...limits);
    assert.equal(good.status, 0, good.out + good.err);
    const [green, grey] = JSON.parse(good.out).pictures;
    assert.ok(Math.abs(grey.whitePercent - 9.8) < 0.01 && grey.darkest === 0 && grey.greenSkyPercent === 0, JSON.stringify(grey));
    assert.ok(Math.abs(grey.mean - (0.098 + 0.882 * 128 / 255)) < 0.01, JSON.stringify(grey));
    assert.ok(green.whitePercent === 50 && green.greenSkyPercent === 100 && green.darkest > 0.3, JSON.stringify(green));
    assert.equal(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', 'pair.png']).out.trim(), '408,100');
    const bad = node('playtest/scripts/compare.mjs', 'old.png', 'new.png', '-o', 'pair.png', ...limits);
    assert.equal(bad.status, 1);
    assert.equal(JSON.parse(bad.out).over.length, 3, bad.out);
    // one box of 20x10 changes 1 percent of 200x100; a step of 8 of 255 is under the threshold
    ffmpeg('-i', 'old.png', '-vf', 'drawbox=50:20:20:10:red:fill,drawbox=100:20:40:40:0x888888:fill', '-frames:v', '1', 'box.png');
    const box = JSON.parse(node('playtest/scripts/compare.mjs', 'old.png', 'box.png', '-o', 'pair.png', '--threshold', '10').out);
    assert.ok(box.changed.percent === 1 && !box.notes.length, JSON.stringify(box));
    assert.equal(node('playtest/scripts/compare.mjs', 'old.png', 'package.json').status, 1, 'not a picture');
    assert.equal(node('playtest/scripts/compare.mjs', 'old.png', 'new.png', '--max-white', 'five').status, 2);
    const kept = readFileSync(join(work, 'new.png')), over = node('playtest/scripts/compare.mjs', 'old.png', 'new.png', '-o', join(work, 'new.png'));
    assert.ok(over.status === 2 && /replace/.test(over.err) && kept.equals(readFileSync(join(work, 'new.png'))), 'the output never replaces a picture that is compared');
  },
  'compare reads the photograph of a phone as it is seen'() {
    // Stored lying, with the note "turn me" (EXIF orientation 6) behind the first two bytes. Its left half is green, so the upper half of what is seen.
    ffmpeg('-f', 'lavfi', '-i', 'color=0x406040:s=400x200', '-vf', 'drawbox=200:0:200:200:white:fill', '-frames:v', '1', 'lying.jpg');
    const jpeg = readFileSync(join(work, 'lying.jpg')), exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
    writeFileSync(join(work, 'turned.jpg'), Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]));
    ffmpeg('-f', 'lavfi', '-i', 'color=0x406040:s=200x400', '-vf', 'drawbox=0:200:200:200:white:fill', '-frames:v', '1', 'upright.jpg');
    const r = JSON.parse(node('playtest/scripts/compare.mjs', 'upright.jpg', 'turned.jpg', '-o', 'pair.png', '--threshold', '10').out), [, turned] = r.pictures;
    assert.deepEqual([turned.width, turned.height, turned.greenSkyPercent, r.sameSize], [200, 400, 100, true]);
    assert.ok(r.changed.percent < 2, JSON.stringify(r.changed));
  },
  'compare counts the pixels that changed and draws the box around them'() {
    const picture = (name, filter) => ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=200x100', '-vf', `format=rgb24${filter}`, '-frames:v', '1', name);
    picture('one.png', '');
    picture('two.png', '');
    picture('glow.png', ',drawbox=30:40:20:10:0x010203:fill');
    const pair = (...args) => { const r = node('playtest/scripts/compare.mjs', ...args, '-o', 'pair.png'); return { status: r.status, ...JSON.parse(r.out) }; };
    const same = pair('one.png', 'two.png', '--max-changed', '0');
    assert.equal(same.status, 0);
    assert.deepEqual(same.changed, { pixels: 0, percent: 0, box: null, largest: 0, threshold: 0 });
    const effect = pair('one.png', 'glow.png', '--max-changed', '0');
    assert.equal(effect.status, 1);
    assert.deepEqual([effect.changed.pixels, effect.changed.percent, effect.changed.box], [200, 1, { x: 30, y: 40, width: 20, height: 10 }]);
    assert.equal(pair('one.png', 'glow.png', '--threshold', String(effect.changed.largest), '--max-changed', '0').status, 0, 'the threshold takes the difference away');
    assert.equal(pair('old.png', 'new.png').changed, null, 'different sizes');
    assert.equal(pair('old.png', 'new.png', '--max-changed', '100').status, 1, 'different sizes cannot pass');
  },
  'compare warns when the threshold is too high to be noise'() {
    ffmpeg('-i', 'one.png', '-vf', 'drawbox=30:40:1:50:white:fill', '-frames:v', '1', 'edge.png');
    ffmpeg('-i', 'one.png', '-vf', 'format=rgb24,lutrgb=r=val*0.8:g=val*0.8:b=val*0.8', '-frames:v', '1', 'dim.png');
    const pair = (...args) => JSON.parse(node('playtest/scripts/compare.mjs', ...args, '-o', 'pair.png').out);
    const { largest } = pair('one.png', 'edge.png').changed, hidden = pair('one.png', 'dim.png', '--threshold', String(largest));
    assert.ok(largest > 60 && hidden.changed.pixels === 0 && pair('one.png', 'dim.png').changed.percent > 50, 'one edge hides the whole picture');
    assert.match(hidden.notes.join(), /hides every change/);
    assert.deepEqual(pair('one.png', 'dim.png', '--threshold', '10').notes, []);
  },
  'seen measures the hero against the ring around him'() {
    const ground = 'color=0x808080:s=200x100';
    const picture = (name, hero, input = ground) => ffmpeg('-f', 'lavfi', '-i', input, '-vf', `format=rgb24${hero && `,drawbox=90:30:20:40:${hero}:fill`}`, '-frames:v', '1', name);
    for (const [name, hero] of [['flat', '0xff00ff'], ['lost', '0x828282'], ['hue', '0xc86464'], ['bright', 'white'], ['bare', '']]) picture(`${name}.png`, hero);
    const seen = (shot, flat, ...args) => { const r = node('playtest/scripts/seen.mjs', shot, flat, ...args); return { ...r, ...(r.out && JSON.parse(r.out)) }; };
    const limits = ['--min-ratio', '1.5', '--min-colour', '0.05', '--threshold', '1'];
    const lost = seen('lost.png', 'flat.png', ...limits);
    assert.equal(lost.status, 1, lost.out + lost.err);
    assert.ok(lost.under.length === 2 && lost.ratio < 1.1 && lost.colour < 0.02, lost.out);
    assert.deepEqual([lost.height, lost.pixels, lost.box], [40, 800, { x: 90, y: 30, width: 20, height: 40 }]);
    const hue = seen('hue.png', 'flat.png', '--min-colour', '0.05');
    assert.ok(hue.status === 0 && hue.ratio < 1.1 && hue.colour > 0.08, hue.out + hue.err);
    assert.equal(seen('hue.png', 'flat.png', '--min-ratio', '1.5').status, 1, 'the same brightness passes by its colour alone');
    assert.equal(seen('bright.png', 'flat.png', ...limits).status, 0);
    assert.equal(seen('bright.png', 'flat.png', '--min-height', '50').status, 1);
    const none = seen('bare.png', 'bare.png');
    assert.ok(none.status === 1 && /No pixel differs/.test(none.err), none.out + none.err);
    picture('small.png', '', 'color=0x808080:s=100x100');
    const sizes = seen('lost.png', 'small.png');
    assert.ok(sizes.status === 1 && /different sizes/.test(sizes.err), sizes.out + sizes.err);
    assert.equal(node('playtest/scripts/seen.mjs', 'lost.png', 'flat.png', '--min-ratio', 'much').status, 2);
  },
  'an unknown option prints the usage and ends with 2'() {
    for (const path of ['playtest/scripts/compare.mjs', 'playtest/scripts/flicker.mjs', 'playtest/scripts/motion.mjs', 'playtest/scripts/sheet.mjs', 'playtest/scripts/blind.mjs', 'playtest/scripts/trial.mjs', 'playtest/scripts/seen.mjs', 'video/scripts/check-video.mjs', 'video/scripts/film-game.mjs']) {
      const r = node(path, '--bogus');
      assert.ok(r.status === 2 && /bogus/.test(r.err) && /\nUsage: /.test(r.err) && !/\n\s+at /.test(r.err), `${path}: ${r.err}`);
    }
  },
  'a script that is started through a link still does its work'() {
    symlinkSync(join(root, 'skills'), join(work, 'linked'), 'junction');   // skills are often installed as links
    for (const path of ['playtest/scripts/compare.mjs', 'playtest/scripts/flicker.mjs', 'playtest/scripts/motion.mjs', 'playtest/scripts/sheet.mjs', 'playtest/scripts/trial.mjs', 'playtest/scripts/seen.mjs', 'video/scripts/film-game.mjs', 'game/scripts/measure.mjs']) {
      const r = run(process.execPath, [join(work, 'linked', path), '--bogus']);
      assert.ok(r.status && /bogus/.test(r.err), `${path}: ${r.status} ${r.out}${r.err}`);
    }
  },
  'check-video finds a stray frame and leaves cuts, flashes and noise alone'() {
    const film = (name, input, filter) => ffmpeg('-f', 'lavfi', '-i', input, '-vf', filter, ...h264, name);
    const check = (name, ...args) => JSON.parse(node('video/scripts/check-video.mjs', name, ...args).out);
    const moving = 'testsrc2=s=640x360:r=60:d=1';
    film('stray.mp4', moving, "drawbox=color=black:t=fill:enable='eq(n,30)'");
    const [black, ...more] = check('stray.mp4').stray;
    assert.deepEqual([black.frame, black.at, black.frames, black.blocks, more.length], [30, 0.5, 1, 18, 0]);
    assert.deepEqual(check('stray.mp4').black, [], 'one frame is too short for the other check');
    assert.deepEqual(check('stray.mp4', '--known', '0.5').stray, []);
    film('corner.mp4', moving, "drawbox=x=0:y=0:w=150:h=120:color=white:t=fill:enable='between(n,30,32)'");
    const [corner] = check('corner.mp4').stray;
    assert.ok(corner.frame === 30 && corner.frames === 3 && corner.rightPercent <= 33 && corner.bottomPercent === 33, JSON.stringify(corner));
    film('clean.mp4', moving, 'null');
    film('flash.mp4', moving, "eq=brightness='if(gte(n,20),0.7*exp(-(n-20)/6),0)':eval=frame");
    film('noise.mp4', 'color=gray:s=640x360:r=60:d=1', 'noise=alls=60:allf=t+u');
    ffmpeg('-i', 'clean.mp4', '-f', 'lavfi', '-i', 'smptebars=s=640x360:r=60:d=1', '-filter_complex', 'concat', ...h264, 'cut.mp4');
    for (const quiet of ['clean', 'flash', 'noise', 'cut']) assert.deepEqual(check(`${quiet}.mp4`).stray, [], quiet);
    assert.equal(node('video/scripts/check-video.mjs', 'clean.mp4', '--known', 'soon').status, 2);
  },
  'check-video reads the colour tags'() {
    const warned = (name) => JSON.parse(node('video/scripts/check-video.mjs', name).out).warnings.filter((w) => w.includes('Colour tags')).join();
    const tagged = (name, space) => ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=1', '-vf', `setparams=color_primaries=bt709:color_trc=bt709:colorspace=${space}`, '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', space, ...h264, name);
    tagged('hd.mp4', 'bt709');
    tagged('sd.mp4', 'smpte170m');
    assert.equal(warned('hd.mp4'), '');
    assert.match(warned('sd.mp4'), /not bt709: matrix is smpte170m\./);
    assert.doesNotMatch(warned('sd.mp4'), /guess/, 'a tag that is there leaves nothing to guess');
    assert.match(warned('good.mp4'), /missing: matrix.* guess/);
  },
  'flicker tells a patch that flickers from steady motion'() {
    ffmpeg('-f', 'lavfi', '-i', "nullsrc=s=900x500,geq=lum='128+60*sin(X/60)*cos(Y/50)+30*sin((X+Y)/35)':cb=128:cr=128", '-frames:v', '1', 'wall.png');
    const pan = (name, more = '') => ffmpeg('-loop', '1', '-framerate', '60', '-i', 'wall.png', '-t', '1', '-vf', `crop=640:360:n:n*0.5${more}`, ...h264, name);
    const check = (name, ...args) => { const r = node('playtest/scripts/flicker.mjs', name, ...args); return { status: r.status, ...(r.out && JSON.parse(r.out)) }; };
    pan('pan.mp4');
    const steady = check('pan.mp4');
    assert.ok(steady.status === 0 && steady.whole > 1.8 && steady.moving > 100, JSON.stringify(steady));
    pan('patch.mp4', ",drawbox=x=320:y=160:w=80:h=40:color=white@0.25:t=fill:enable='gt(random(1),0.5)'");
    const patch = check('patch.mp4');
    assert.equal(patch.status, 1);
    assert.ok(patch.low >= 1 && patch.low <= 4 && patch.look.every((b) => Math.abs(b.leftPercent - 53) <= 7 && Math.abs(b.topPercent - 44) <= 12), JSON.stringify(patch));
    // A game with 30 frames in a film of 60: each picture comes twice.
    const twice = (name, more = '') => ffmpeg('-loop', '1', '-framerate', '30', '-i', 'wall.png', '-t', '1', '-vf', `crop=640:360:n:n*0.5${more},fps=60`, ...h264, name);
    twice('patch30.mp4', ",drawbox=x=320:y=160:w=80:h=40:color=white@0.25:t=fill:enable='gt(random(1),0.5)'");
    const slow = check('patch30.mp4');
    assert.ok(slow.status === 1 && slow.low >= 1 && slow.low <= 4 && slow.repeats > 20, JSON.stringify(slow));
    assert.match(slow.notes.join(), /frames repeat/);
    twice('pan30.mp4');
    assert.equal(check('pan30.mp4').status, 0);
    pan('grain.mp4', ',noise=alls=40:allf=t+u');
    assert.match(check('grain.mp4').notes.join(), /grain/);
    ffmpeg('-f', 'lavfi', '-i', 'color=gray:s=640x360:r=60:d=1', ...h264, 'still.mp4');
    assert.match(check('still.mp4').notes.join(), /Nothing moves/);
    assert.equal(check('pan.mp4', '--from', '3', '--to', '1').status, 2);
    assert.equal(check('missing.mp4').status, 1);
  },
  'blind shuffles the pairs, adds an unchanged one and keeps the key outside'() {
    for (const side of ['before', 'after']) { mkdirSync(join(work, side)); for (let i = 0; i < 12; i++) writeFileSync(join(work, side, `v${i}.png`), `${side} ${i}`); }
    writeFileSync(join(work, 'after', 'only-new.png'), '');
    const blind = (key, out = 'judge') => node('playtest/scripts/blind.mjs', 'before', 'after', '-o', out, '--key', key).status;
    assert.equal(blind(join('judge', 'key.json')), 2, 'the judge would see the key');
    assert.equal(blind('key.json'), 0);
    assert.equal(blind('key.json'), 2, 'an old round is in the folder');
    const kept = readFileSync(join(work, 'key.json'), 'utf8');
    assert.equal(blind('key.json', 'judge2'), 2, 'the key of the first round stays');
    assert.equal(readFileSync(join(work, 'key.json'), 'utf8'), kept);
    assert.ok(!existsSync(join(work, 'judge2')));
    assert.equal(blind(join('keys', 'deep', 'k.json'), 'judge2'), 0, 'the folder of the key is made');
    const typo = node('playtest/scripts/blind.mjs', 'befor', 'after', '-o', 'judge3', '--key', 'k3.json');
    assert.ok(typo.status === 1 && /befor/.test(typo.err) && !/\n\s+at /.test(typo.err) && !existsSync(join(work, 'judge3')), typo.err);
    const key = JSON.parse(readFileSync(join(work, 'key.json'), 'utf8')), text = (pair, letter) => readFileSync(join(work, 'judge', `${pair}-${letter}.png`), 'utf8');
    assert.equal(readdirSync(join(work, 'judge')).length, 26);
    for (const { pair, view, X, Y } of key) {
      const number = view.match(/\d+/)[0];
      for (const [letter, which] of [['X', X], ['Y', Y]]) assert.equal(text(pair, letter), `${which === 'new' ? 'after' : 'before'} ${number}`);
    }
    assert.equal(key.filter((k) => k.X === 'same' && text(k.pair, 'X') === text(k.pair, 'Y')).length, 1);
    assert.equal(new Set(key.map((k) => k.view)).size, 12);
  },
  async 'trial plays with real keys, counts seconds of play and not commands, and tells the player nothing about the state'() {
    const { createTrial, read } = await import(pathToFileURL(script('playtest/scripts/trial.mjs')));
    for (const wrong of ['', 'hold KeyW', 'jump 3', 'wait 5; press', 'click 3', 'constructor 1']) assert.throws(() => read(wrong), /command/, wrong);
    const seen = [], places = [];
    const does = (name) => async (...args) => { seen.push([name, ...args.slice(0, 2)].join(' ')); };
    let x = 0, locked = false;
    const page = { keyboard: { down: does('down'), up: does('up') }, mouse: { move: does('move'), down: does('mouse down'), up: does('mouse up') },
      evaluate: async (_, ms) => { if (ms === undefined) return locked; seen.push(`${ms} ms`); return { player: { x: x += ms } }; } };
    const trial = createTrial({ page, minutes: 0.01, size: [100, 60], note: (t, state) => places.push([t, state.player.x]) });
    await assert.rejects(trial.play('press Space; fly'), /Not a command/);
    assert.deepEqual(seen, [], 'nothing is played when a part of the line is wrong');
    assert.deepEqual(await trial.play('hold KeyW+ShiftLeft 120; turn 200 -5'), { played: 0.17, left: 0.43 });
    assert.deepEqual(seen.splice(0), ['down KeyW', 'down ShiftLeft', '50 ms', '50 ms', '20 ms', 'up KeyW', 'up ShiftLeft', 'move 250 25', '50 ms']);
    assert.deepEqual(places.splice(0), [[0.05, 50], [0.1, 100], [0.12, 120], [0.17, 170]]);
    assert.deepEqual(await trial.play('drag 10 0; wait 9000; press Space'), { played: 0.6, left: 0 }, 'the time ends in the middle of a command');
    assert.ok(seen.includes('mouse up') && !seen.includes('down Space'), seen.join());
    assert.deepEqual(trial.first, { KeyW: 0, ShiftLeft: 0, turn: 0.12, drag: 0.17 }, 'the second of the first use, and Space was never used');
    const free = createTrial({ page, minutes: 1, size: [100, 60], note() {} });
    seen.length = 0;
    await free.play('click 10 20; turn 5 0');
    locked = true;
    await free.play('click 90 50; drag 7 0; turn 1 0');
    assert.deepEqual(seen, ['move 10 20', 'mouse down', '50 ms', 'mouse up', 'move 15 20', '50 ms',
      'mouse down', '50 ms', 'mouse up', 'mouse down', 'move 22 20', '50 ms', 'mouse up', 'move 23 20', '50 ms'], 'a locked mouse moves only by turn and drag, or a click turns the view');
    page.evaluate = async () => { throw new Error('gone'); };
    const broken = createTrial({ page, minutes: 1, size: [100, 60], note() {} });
    seen.length = 0;
    await assert.rejects(broken.play('hold KeyW 100'), /gone/);
    assert.deepEqual(seen, ['down KeyW', 'up KeyW'], 'no key stays down after an error');
    const start = (...args) => node('playtest/scripts/trial.mjs', 'start', 'http://localhost:1', '--task', 'x', ...args);
    assert.match(start('-o', 'player', '--track', join('player', 'track.jsonl')).err, /outside the folder/);
    assert.match(node('playtest/scripts/trial.mjs', 'do', 'player', 'wait 1').err, /No trial in player/);
  },
  async 'film-game holds the clock of a page, and names a film only when it is whole'() {
    const { clock, writer } = await import(pathToFileURL(script('video/scripts/film-game.mjs')));
    // A page of its own: a draw loop that writes down what it sees. The loading takes longer in the second take.
    const take = async (loading, seed) => {
      // Stand-ins for the animations of a page, with the rules of the standard: rate 0 cannot finish, and setting a time on one that has ended starts nothing here.
      const timeline = { currentTime: 500 };
      const move = (more) => ({ timeline, currentTime: 0, playState: 'running', playbackRate: 1, ends: 0, effect: { getComputedTiming: () => ({ endTime: 60 }) },
        finish() { assert.notEqual(this.playbackRate, 0); this.playState = 'finished'; this.currentTime = 60; this.ends++; }, ...more });
      const css = { plain: move({ currentTime: loading }), over: move({ playState: 'finished', currentTime: 60 }), paused: move({ playState: 'paused', currentTime: 20 }),
        fast: move({ playbackRate: 2 }), endless: move({ effect: { getComputedTiming: () => ({ endTime: Infinity }) } }) }, late = move({ currentTime: 30 }), all = Object.values(css);
      const page = createContext({ performance: { now: () => performance.now() }, requestAnimationFrame: (f) => setImmediate(() => f(performance.now())), document: { timeline, getAnimations: () => all } });
      runInContext(`(${clock})(${seed}); const seen = []; requestAnimationFrame(function draw(t) { seen.push([t, performance.now(), Date.now(), new Date().getTime(), Date(), Math.random()]); requestAnimationFrame(draw); });`, page);
      for (let i = 0; i < loading; i++) await new Promise((r) => setImmediate(r));
      const early = runInContext('seen.length', page);
      runInContext('seen.length = 0; __film.start(); let rules = 0;', page);
      const plain = [];
      for (let i = 0; i < 6; i++) {
        if (i === 3) all.push(late); // it has run in real time since a key was pressed 30 ms ago
        timeline.currentTime += 40;
        await runInContext('__film.step(1000 / 60, () => { rules++; })', page);
        plain.push(css.plain.currentTime);
      }
      return { early, css, late, plain, date: runInContext('[new Date(0).getTime(), new Date() instanceof Date, new (new Date().constructor)().getTime() === Date.now()].join()', page), rules: runInContext('rules', page), seen: JSON.parse(runInContext('JSON.stringify(seen)', page)) };
    };
    const a = await take(5, 1), b = await take(40, 1), other = await take(5, 2);
    assert.ok(a.early > 0 && b.early > a.early, 'the loading runs in real time');
    assert.deepEqual(a.seen, b.seen);
    assert.notDeepEqual(a.seen, other.seen);
    assert.ok(a.seen.length === 6 && a.rules === 6 && a.seen.every(([t, now], i) => t === now && Math.abs(t - 1e6 - (i + 1) * 1000 / 60) < 1e-6), JSON.stringify(a.seen));
    assert.equal(a.date, '0,true,true');
    assert.deepEqual(a.plain.map(Math.round), [17, 33, 50, 60, 60, 60], 'an animation of 60 ms begins anew with the film, however long the loading took');
    assert.deepEqual(b.plain, a.plain);
    assert.deepEqual(Object.fromEntries(Object.entries(a.css).map(([name, c]) => [name, [c.playState, Math.round(c.currentTime), c.ends]])), {
      plain: ['finished', 60, 1], over: ['finished', 60, 0], paused: ['paused', 20, 0], fast: ['finished', 60, 1], endless: ['running', 100, 0],
    }, 'one that has ended stays so, a paused one stands, the rate counts, and the end comes once');
    assert.ok(a.css.paused.currentTime > 20, 'the time of a paused one moves a hair, or Chromium draws it without its effect');
    assert.equal(Math.round(a.late.currentTime), 33, 'a new one starts at its beginning');

    ffmpeg('-f', 'lavfi', '-i', 'color=red:s=64x36:r=10:d=1', join('shots', 'red_%02d.png'));
    const red = readdirSync(join(work, 'shots')).filter((f) => f.startsWith('red_')).map((f) => readFileSync(join(work, 'shots', f)));
    const out = join(work, 'takes', 'red.mp4'), whole = writer(out, 10);
    for (const png of red) await whole.add(png);
    assert.ok(!existsSync(out), 'no name before the end');
    await whole.finish();
    const { colour, seconds, stray } = JSON.parse(node('video/scripts/check-video.mjs', out).out);
    assert.deepEqual([colour, seconds, stray, readdirSync(join(work, 'takes'))], [{ matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' }, 1, [], ['red.mp4']]);
    // the matrix is the one that the tag names: red comes back as red
    const pixel = spawnSync('ffmpeg', ['-v', 'error', '-i', out, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', '-f', 'rawvideo', '-'], { cwd: work }).stdout;
    assert.ok(pixel[0] > 248 && pixel[1] < 8 && pixel[2] < 8, `red is ${[...pixel.subarray(0, 3)]}`);
    const broken = writer(join(work, 'takes', 'broken.mp4'), 10);
    for (const png of red) { await broken.add(png); await new Promise((r) => setTimeout(r, 40)); } // ffmpeg is at work now and waits for the next picture
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('cancel() does not come back')), 5000); });
    await Promise.race([broken.cancel(), late]).finally(() => clearTimeout(timer));
    const wrong = writer(join(work, 'takes', 'wrong.mp4'), 10);
    await wrong.add(Buffer.from('not a picture'));
    await assert.rejects(wrong.finish(), /ffmpeg failed/);
    assert.deepEqual(readdirSync(join(work, 'takes')), ['red.mp4'], 'a broken take leaves nothing behind');
    assert.equal(node('video/scripts/film-game.mjs').status, 2);
    assert.equal(node('video/scripts/film-game.mjs', '2', '--size', '1281x720').status, 2, 'an odd size');
  },
  'motion passes a clean walk and names every fault put into it'() {
    // One second at 60 pictures: the hips go 1.5 m/s, the foot stands from 0.2 to 0.6 s and swings in between.
    const ease = (x) => x * x * x * (10 + x * (6 * x - 15)), foot = (t) => (t < 0.2 ? 0.3 * ease((t + 0.4) / 0.6) : t < 0.6 ? 0.3 : 0.3 + 1.5 * ease((t - 0.6) / 0.6));
    const make = (change = {}, bend = (tracks) => tracks) => {
      const at = Array.from({ length: 61 }, (_, i) => i / 60);
      const tracks = bend({ hips: at.map((t) => [0, 1 + 0.03 * Math.sin(t * 4 * Math.PI), 1.5 * t]), foot: at.map((t) => [0.1, 0, foot(t)]) });
      writeFileSync(join(work, 'walk.json'), JSON.stringify({ fps: 60, height: 1.8, points: tracks, planted: { foot: [[0.2, 0.6]] }, body: 'hips', ...change }));
      const r = node('playtest/scripts/motion.mjs', 'walk.json');
      return { status: r.status, err: r.err, ...(r.out && JSON.parse(r.out)) };
    };
    const has = (r, ...words) => { assert.equal(r.status, 1, JSON.stringify(r)); for (const w of words) assert.ok(r.problems.some((p) => p.includes(w)), `${w}: ${JSON.stringify(r)}`); };
    const clean = make();
    assert.equal(clean.status, 0, JSON.stringify(clean));
    assert.equal(clean.planted[0].ratio, 1);
    const skip = (tracks) => { tracks.hips = tracks.hips.map(([x, y, z], i) => [x, y, z + (i >= 50 ? 0.1 : 0)]); return tracks; };
    has(make({}, skip), 'hips: speed jumps at 0.8');
    assert.equal(make({ expected: [0.82] }, skip).status, 0, 'an expected jump is no problem');
    has(make({}, (tracks) => { tracks.hips.forEach((p, i) => { p[0] = i % 2 ? 0.01 : 0; }); return tracks; }), 'hips: speed jumps');
    assert.equal(make({}, (tracks) => { tracks.nod = tracks.hips.map((_, i) => [0, i % 10 < 5 ? 0.002 * (i % 10) : 0.002 * (10 - i % 10), 0]); return tracks; }).status, 0, 'corners too small to see');
    const drag = make({}, (tracks) => { for (let i = 12; i <= 60; i++) tracks.foot[i][2] += 0.3 * (Math.min(i, 36) - 12) / 60; return tracks; });
    has(drag, 'foot: slides 0.12', '0.8 of the speed of the body');
    // a clip on the spot: the foot goes back 0.6 m in 0.4 s, so it fits 1.5 m/s and not 3
    const spot = (tracks) => ({ foot: tracks.foot.map((_, i) => [0, 0, -1.5 * i / 60]) }), clip = { body: undefined };
    assert.equal(make({ ...clip, speed: 1.5 }, spot).status, 0);
    has(make({ ...clip, speed: 3 }, spot), '0.5 of the speed');
    const round = (turns) => () => ({ hand: Array.from({ length: 61 }, (_, i) => [Math.cos(i / 60 * turns * 2 * Math.PI), Math.sin(i / 60 * turns * 2 * Math.PI)]) }), loop = { body: undefined, planted: {}, loop: true };
    assert.equal(make(loop, round(1)).status, 0);
    has(make(loop, round(0.75)), 'away from its start', 'where the loop starts again');
    has(make({ body: undefined, planted: {} }, () => ({ hand: Array(30).fill([1, 2]) })), 'Nothing moves');
    const holes = make({}, (tracks) => { tracks.foot[7][1] = NaN; return tracks; });
    assert.ok(holes.status === 1 && holes.err.includes('foot has no usable position in frame 7'), holes.err);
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
  async 'measure times the passes of a page from outside, and refuses what proves nothing'() {
    const { found, judge, probe, refusal, versus } = await import(pathToFileURL(script('game/scripts/measure.mjs')));
    // A stand-in for the browser: every pass of this card takes 2 ms.
    const kept = {}, frames = [], times = [];
    const fake = (name, value) => { kept[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
    const buffer = () => ({ mapAsync: async () => {}, getMappedRange: () => new BigUint64Array(times).buffer, unmap() {} });
    const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} };
    class Pass { draw() {} end() {} }
    class Encoder {
      beginRenderPass(plan) { const w = plan.timestampWrites; if (w) { times[w.beginningOfPassWriteIndex] = 5_000_000n; times[w.endOfPassWriteIndex] = 7_000_000n; } return new Pass(); }
      beginComputePass() { return pass; }
      resolveQuerySet() {} copyBufferToBuffer() {} finish() {}
    }
    class Adapter {
      features = new Set(['timestamp-query']);
      info = { vendor: 'test' };
      async requestDevice({ requiredFeatures }) {
        return { features: new Set(requiredFeatures), createQuerySet: () => ({}), createBuffer: buffer, createCommandEncoder: () => new Encoder(), createShaderModule() {}, createComputePipeline: () => ({ getBindGroupLayout() {} }), createBindGroup() {}, queue: { submit() {}, onSubmittedWorkDone: async () => {} } };
      }
    }
    for (const [name, value] of Object.entries({ GPUAdapter: Adapter, GPUCommandEncoder: Encoder, GPURenderPassEncoder: Pass, requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {} })) fake(name, value);
    try {
      probe();
      const device = await new Adapter().requestDevice(), plan = {};
      const picture = () => { for (let i = 0; i < 3; i++) device.createCommandEncoder().beginRenderPass(plan).draw(3); requestAnimationFrame(picture); };
      requestAnimationFrame(picture);
      __measure.on = true;
      for (let i = 0; i < 20; i++) { frames.shift()(i * 16); await new Promise((r) => setImmediate(r)); }
      assert.equal(plan.timestampWrites, undefined, 'the plan of the game is as it was');
      const seen = { view: 'start', ...structuredClone(__measure) };
      assert.ok(seen.gpu.length > 10 && seen.gpu.every((ms) => ms === 6), `3 passes of 2 ms, not ${seen.gpu}`);
      const wait = { pictures: 20, ms: 0 };
      assert.deepEqual([found(wait), found({ ...wait, pictures: 21 }), found({ ...wait, ms: 60_000 })], ['alone', '', ''], 'a game without a hook, as soon as it has drawn enough');
      fake('__GAME__', { ready: false });
      assert.equal(found(wait), '', 'a hook that is not ready is waited for, whatever was drawn');
      __GAME__.ready = true;
      assert.equal(found(wait), 'hook');
      const icon = 'Failed to load resource: 404';
      assert.match(refusal({ hook: false, pictures: 0 }, [icon, icon]), /^window.__GAME__ is missing, and the page drew nothing.*\nErrors in the page:\nFailed to load resource: 404$/);
      assert.match(refusal({ hook: true, pictures: 9 }, []), /^window.__GAME__ is there, but its `ready` never became true/);
      const good = judge([{ ...seen, mhz: 2800, most: 3000 }], { blank: 16.7, limit: 11 });
      assert.deepEqual([good.rows[0].gpuMs, good.rows[0].draws, good.rows[0].frameMs, good.problems, good.notes], [6, 3, 16, [], []]);
      const wrong = (more, limit = 11) => judge([{ ...seen, ...more }], { blank: 16.7, limit }).problems.join();
      assert.match(wrong({}, 5), /6 ms, the limit is 5/);
      const stood = (longest) => judge([{ ...seen, run: { longest: 180 } }], { blank: 16.7, longest }).problems.join();
      assert.match(stood(50), /stood for 180 ms, the limit is 50/);
      assert.equal(stood(), '', 'without a limit the longest picture is only shown');
      assert.match(wrong({ card: 'google swiftshader' }), /software/);
      assert.match(wrong({ gpu: [] }), /only 0 times/);
      const slow = judge([{ ...seen, gpu: [9, 9, 9], frame: [800, 800, 800, 800] }], { blank: 16.7 });
      assert.deepEqual(slow.problems, [], 'a slow game is no broken measurement');
      assert.match(slow.notes.join(), /only 1.3 pictures a second.*3 times/);
      assert.match(wrong({ gpu: [9, 9, 9], frame: Array(100).fill(16) }), /only 3 times/);
      assert.match(judge([{ ...seen, mhz: 900, most: 3000 }], { blank: 37 }).notes.join(), /900 of 3000 MHz.*27 pictures/);
    } finally {
      for (const [name, old] of Object.entries(kept)) if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name];
      delete globalThis.__measure;
    }
    const turns = (old, fresh, ready = [900, 900]) => old.flatMap((ms, i) => [{ side: 'old', ready: ready[0] + i, views: { start: ms } }, { side: 'new', ready: ready[1] + i, views: { start: fresh[i] } }]);
    assert.deepEqual(versus(turns([4, 4.2, 4.1, 4.1], [4.6, 4.4, 4.5, 4.5], [900, 700])).map((r) => [r.change, r.verdict]), [[0.4, 'new is slower'], [-200, 'new is faster']]);
    assert.equal(versus(turns([4, 4.2, 9, 4.1], [4.6, 4.4, 4.5, 4.5]))[0].verdict, 'no difference shown', 'one picture of the old build was slower than all new ones');
    assert.equal(versus(turns([4, null], [4, 4]))[0].verdict, 'not measured');
    assert.equal(node('game/scripts/measure.mjs', 'start', '--against', 'http://localhost:1').status, 2, 'the new build needs an address too');
    assert.equal(node('game/scripts/measure.mjs', 'start', '--limit', 'fast').status, 2);
    assert.equal(node('game/scripts/measure.mjs', 'start', '--longest', '50').status, 2, 'without --run nobody plays');
    assert.match(node('game/scripts/measure.mjs', 'start', '--url', 'http://localhost:1', '--against', 'http://localhost:2', '--rounds', '3').err, /4 or more/, 'three rounds find a difference between equal builds in one line of ten');
    assert.equal(node('game/scripts/measure.mjs').status, 2, 'no game in this folder');
  },
  'model scripts find holes, floating parts, black faces and a wrong walking speed (only where Blender is installed)'() {
    if (spawnSync('blender', ['--version']).error) return;
    // a pile, a gate, a part in the air with black points, a rock of 20,000 triangles, and a walker whose feet push back 1 m/s
    writeFileSync(join(work, 'models.py'), `
import bpy, math
from mathutils import noise
def start(): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
def save(name): bpy.ops.export_scene.gltf(filepath=name, export_format="GLB", export_vertex_color="ACTIVE", export_all_vertex_colors=True)
def box(name, x, y, z, w, d, h, black=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2)); o = bpy.context.object; o.name = name; o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=True, scale=True)
    m = bpy.data.materials.new(name); m.use_nodes = True; o.data.materials.append(m)
    if black is not None:
        c = o.data.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
        for d in c.data: d.color = (0, 0, 0, 1) if black else (.8, .8, .8, 1)
        o.data.color_attributes.active_color = c
    return o
start(); box("Big", 0, 0, 0, 3, 3, 3); box("Small", 3, 1, 0, .7, .7, .9); box("Pebble", 3, -2, 0, .4, .4, .2)
legs = [box("Gate", 6, 0, 0, .5, .5, 3), box("LegR", 8, 0, 0, .5, .5, 3), box("Beam", 7, 0, 3, 2.5, .5, .4)]
for o in legs: o.select_set(True)
bpy.context.view_layer.objects.active = legs[0]; bpy.ops.object.join(); save("pile.glb")
start(); box("Stone", 0, 0, 0, 1, 1, 1, False); box("Beside", 2, 0, 0, 1, 1, 1, False); box("Burnt", 4, 0, 0, 1, 1, 1, True); box("Kite", 0, 0, 1.5, .5, .5, .5, False); save("faults.glb")
start(); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6); o = bpy.context.object
for v in o.data.vertices: v.co *= 5 + noise.fractal(v.co * 1.5, 1, 2, 5)
save("rock.glb")
start(); bpy.ops.object.armature_add(); arm = bpy.context.object; bpy.ops.object.mode_set(mode="EDIT"); b = arm.data.edit_bones; b[0].name = "Root"
for n, x in (("L", .15), ("R", -.15)):
    e = b.new(n); e.head, e.tail, e.parent = (x, 0, 0), (x, 0, .1), b["Root"]
bpy.ops.object.mode_set(mode="OBJECT")
parts = [box("L", .15, 0, 0, .1, .25, .1), box("R", -.15, 0, 0, .1, .25, .1), box("Root", 0, 0, .8, .4, .2, .8)]
for o in parts: o.vertex_groups.new(name=o.name).add(range(8), 1, "REPLACE"); o.modifiers.new("A", "ARMATURE").object = arm; o.parent = arm
arm.animation_data_create(); arm.animation_data.action = bpy.data.actions.new("walk")
for f in range(31):
    for n, t in (("L", f / 30 % 1), ("R", (f / 30 + .5) % 1)):
        arm.pose.bones[n].location = (0, .15 * math.sin((t - .5) * 2 * math.pi) if t > .5 else 0, .25 - t if t < .5 else t - .75)
        arm.pose.bones[n].keyframe_insert("location", frame=f)
save("walker.glb")
`);
    const python = (file, ...args) => run('blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', file, '--', ...args]);
    const tool = (name, ...args) => python(script(`assets/scripts/${name}`), ...args);
    const line = (r, word) => JSON.parse((r.out.match(new RegExp(`^${word} (.*)$`, 'm')) ?? assert.fail(r.out + r.err))[1]);
    const made = python('models.py');
    assert.equal(made.status, 0, made.err);

    const good = tool('collide.py', 'pile.glb', 'pile.json');
    assert.equal(good.status, 0, good.out + good.err);
    assert.deepEqual([line(good, 'COLLIDE').shapes, line(good, 'COLLIDE').blocks], [{ box: 4 }, []]);
    // only the big rock stops the player, and one wall closes the whole gate
    const { shapes } = JSON.parse(readFileSync(join(work, 'pile.json'), 'utf8'));
    writeFileSync(join(work, 'bad.json'), JSON.stringify({ shapes: [...shapes.filter((s) => s.size[0] > 2), { type: 'box', centre: [7, 1.5, 0], size: [2.5, 3, 0.5] }] }));
    const bad = tool('collide.py', 'pile.glb', 'bad.json', '--check');
    assert.equal(bad.status, 1);
    const { passes, blocks } = line(bad, 'COLLIDE');
    assert.deepEqual(passes.map((p) => p.part), ['Small']);
    assert.ok(Math.hypot(passes[0].at[0] - 3, passes[0].at[2] + 1) < 0.1 && blocks.length === 1 && Math.abs(blocks[0].at[0] - 7) < 0.2, JSON.stringify({ passes, blocks }));

    const { warnings } = line(tool('inspect_glb.py', 'faults.glb', 'faults', '--size', '64'), 'GLB');
    const about = (text) => warnings.filter((w) => w.includes(text)).join();
    assert.match(about('touch neither'), /^1 part.*Kite/);
    assert.match(about('baked black'), /Burnt/);
    assert.ok(!/Stone|Beside/.test(about('touch neither') + about('baked black')), warnings.join('\n'));

    const light = line(tool('shrink_glb.py', 'rock.glb', 'light.glb', '128', '--tris', '2000', '--height', '3', '--far', '60', '--change', '15'), 'LIGHT');
    assert.ok(light.triangles.near <= 2000 && light.triangles.far <= 60 && light.size_m.height === 3, JSON.stringify(light));
    assert.ok(light.warnings.some((w) => w.includes('outlines differ')), 'a far level of 60 triangles is seen from 15 m');
    const rock = readFileSync(join(work, 'rock.glb'));
    copyFileSync(join(work, 'rock.glb'), join(work, 'moon_far.glb'));
    for (const [from, to] of [['rock.glb', './rock.glb'], ['moon_far.glb', 'moon.glb']]) {
      const same = tool('shrink_glb.py', from, to, '128', '--tris', '2000', '--far', '60', '--change', '15');
      assert.ok(same.status !== 0 && same.err.includes('is the original'), same.out + same.err);
      assert.ok(readFileSync(join(work, from)).equals(rock), 'the original is untouched');
    }
    const small = line(tool('inspect_glb.py', 'light.glb', 'light', '--size', '64'), 'GLB');
    assert.ok(Math.abs(small.size_m.height - 3) < 0.03);
    assert.deepEqual(small.warnings, []);

    const walk = (speed) => line(tool('character.py', '--body', 'walker.glb', '-o', 'walked.glb', '--speed', `walk=${speed}`), 'CHARACTER');
    const right = walk(1.05);
    assert.ok(Math.abs(right.clips.walk.ground_speed - 1) < 0.05 && !right.warnings.some((w) => w.includes('the game at')), JSON.stringify(right));
    assert.ok(walk(2).warnings.some((w) => w.includes('the game at 2')));
  },
  'find searches Sketchfab, leaves out NoAI models and records a download'() {
    const model = (n, more = {}) => ({ uid: String(n).repeat(32), name: `Model ${n}`, user: { displayName: `Author ${n}` }, faceCount: 1000 * n, tags: [], viewerUrl: `https://sketchfab.com/3d-models/m-${String(n).repeat(32)}`,
      license: { slug: 'by', label: 'CC Attribution', url: 'http://creativecommons.org/licenses/by/4.0/' }, thumbnails: { images: [{ width: 256, url: 'https://media.sketchfab.com/a.png' }] }, ...more });
    const all = [model(1), model(2, { tags: [{ slug: 'noai' }] }), model(3, { license: { slug: 'by-nc', label: 'CC Attribution-NonCommercial' } }), model(4, { faceCount: 0 })];
    ffmpeg('-f', 'lavfi', '-i', 'color=red:s=256x144', '-frames:v', '1', 'thumb.png');
    writeFileSync(join(work, 'sketchfab.mjs'), `import { readFileSync } from 'node:fs';
      const all = ${JSON.stringify(all)};
      globalThis.fetch = async (url) => new Response(url.endsWith('.png') ? readFileSync('thumb.png') : JSON.stringify(url.includes('/search?')
        ? { results: url.includes('license=by&') ? all.filter((m) => m.license.slug === 'by') : [] } : all.find((m) => url.endsWith(m.uid))));`);
    const find = (...args) => run(process.execPath, ['--import', './sketchfab.mjs', script('assets/scripts/find.mjs'), ...args]);
    const r = find('sketchfab', 'petra', '--sheet', 'shots/petra.jpg');
    assert.equal(r.status, 0, r.err);
    assert.match(r.out, /Model 1\n +Author 1 \| CC-BY-4\.0 \| 1,000 triangles/);
    assert.ok(!/Model [24]/.test(r.out) && r.out.includes('1 of 1 models. 1 more are marked NoAI'), r.out);
    assert.ok(statSync(join(work, 'shots/petra.jpg')).size > 0);
    const file = join('src', 'scan.png');
    copyFileSync(join(work, 'thumb.png'), join(work, file));
    for (const [n, why] of [[2, /NoAI/], [3, /NonCommercial/]]) {
      const no = find('took', all[n - 1].viewerUrl, file);
      assert.ok(no.status === 2 && why.test(no.err), no.err);
    }
    assert.equal(find('took', all[0].viewerUrl, file).status, 0);
    const entry = JSON.parse(readFileSync(join(work, 'assets.ledger.json'), 'utf8')).find((e) => e.file === 'src/scan.png');
    assert.deepEqual([entry.author, entry.licence, entry.source], ['Author 1', 'CC-BY-4.0', all[0].viewerUrl]);
  },
  'plugin files are intact, and no page names a file that is missing'() {
    for (const f of ['plugin.json', 'marketplace.json']) JSON.parse(readFileSync(join(root, '.claude-plugin', f), 'utf8'));
    for (const name of skills) assert.match(read(name, 'SKILL.md'), new RegExp(`^---\\r?\\nname: ${name}\\r?\\ndescription: .{40,}`));
    const elsewhere = new Set(['README.md', 'CREDITS.md', 'LICENSE.md', 'facts.md', 'NOTES.md', 'CLAUDE.md', 'AGENTS.md', 'wall-of-shame.md', 'CATALOG.md']);   // files of a project or of another repository
    const known = new Set(pages.map((f) => basename(f))), lost = [];
    for (const page of pages) {
      const text = read(page), skill = page.split('/')[0];
      for (const [, name] of text.matchAll(/`(?:[^`\s]*\/)?([\w-]+\.md)`/g)) if (!known.has(name) && !elsewhere.has(name)) lost.push(`${page}: ${name}`);
      // Paths from this skill, with or without its name before them. `playreel:game` beside one, or in the line above, means that it stands there. The list of tools names files of others.
      if (!page.endsWith('tool-list.md')) for (const [n, line] of text.split('\n').entries()) for (const [, own, path] of line.matchAll(/(<this skill>"?\/|[`"/ ])((?:references|scripts|templates|template)\/[\w./{},-]*[\w}])/g)) {
        if (own === '/' || path.includes('NAME')) continue; // the end of a longer path, of another place
        const [, before, list, after] = path.match(/^([^{]*)(?:\{([^}]*)\})?(.*)$/), spelled = list ? list.split(',').map((one) => before + one + after) : [path];
        const homes = [skill, ...skills.filter((other) => (text.split('\n')[n - 1] + line).includes(`playreel:${other}`))];
        for (const one of spelled) if (!all.some((f) => homes.some((home) => f === `${home}/${one}` || f.startsWith(`${home}/${one}.`)))) lost.push(`${page}: ${one}`);
      }
      for (const [, path] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g)) if (!existsSync(join(root, 'skills', dirname(page), path))) lost.push(`${page}: ${path}`);
    }
    for (const [, path] of readFileSync(join(root, 'README.md'), 'utf8').matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) if (!existsSync(join(root, path))) lost.push(`README.md: ${path}`);
    assert.deepEqual(lost, []);
  },
  'every page is reached from its SKILL.md, and a title in quotes stands on the page it names'() {
    const lost = [];
    for (const page of pages.filter((f) => !f.endsWith('SKILL.md') && f.includes('references'))) if (!read(page.split('/')[0], 'SKILL.md').includes(basename(page))) lost.push(`no way to ${page}`);
    for (const page of pages) for (const [, title, name] of read(page).replace(/\s+/g, ' ').matchAll(/"([^"]{3,80})" (?:in|of) `(?:[^`\s]*\/)?([\w-]+\.md)`/g)) {
      const there = pages.filter((f) => basename(f) === name);
      if (there.length && !there.some((f) => plain(read(f)).includes(plain(title)))) lost.push(`${page}: "${title}" is not in ${name}`);
    }
    assert.deepEqual(lost, []);
  },
  'one dictionary: every technique of a table has one line in words.md, and each line leads to one place'() {
    const rows = read('game/references/words.md').split('\n').filter((l) => l.startsWith('| **')).map((l) => l.split('|').map((c) => c.trim())), wrong = [];
    const names = rows.map((r) => r[1].match(/^\*\*(.+?)\*\*/)[1].toLowerCase());
    assert.ok(rows.length > 80, `${rows.length} words`);
    assert.deepEqual(names, [...new Set(names)].sort(), 'each word once, in the order of the alphabet');
    for (const [, word, , where] of rows) {
      const [name, ...more] = [...where.matchAll(/`([\w-]+\.md)`/g)].map((m) => m[1]), page = pages.find((f) => basename(f) === name);
      if (!page || more.length) { wrong.push(`${word} leads to ${where}`); continue; }
      const title = where.match(/"(.+)"/)?.[1] ?? word.match(/^\*\*(.+?)\*\*/)[1].split(',')[0];
      if (!plain(read(page)).toLowerCase().includes(plain(title).toLowerCase())) wrong.push(`${word}: ${name} does not say "${title}"`);
    }
    const heads = ['Without it', 'Usual failure', 'It works when', 'ms', '%'];
    for (const page of pages.filter((f) => f.startsWith('game') && !f.endsWith('words.md'))) for (const table of read(page).matchAll(/^\| Technique.*\n\|[-|]+\n(?:\|.*\n)+/gm)) {
      const [head, , ...lines] = table[0].trim().split('\n'), cells = head.split('|').slice(2, -1).map((c) => c.trim());
      if (cells.length !== 5 || heads.some((h, i) => !cells[i].startsWith(h))) wrong.push(`${page}: another head, ${head}`);
      for (const line of lines) for (const name of line.match(/^\| \*\*(.+?)\*\*/)?.[1].split(', ') ?? [line]) if (!rows.some((r) => r[1].toLowerCase().includes(name.toLowerCase()))) wrong.push(`${page}: ${name} is not in words.md`);
    }
    assert.deepEqual(wrong, []);
  },
  'a switch that a page names is known to a file'() {
    const code = all.filter((f) => /^game.templates.*\.(ts|mjs|html)$/.test(f)).map((f) => read(f)).join('\n'), wrong = [];
    const asked = new Set([...code.matchAll(/(?:\b(?:get|has|flag|number|list)\()'([a-z]+)'/g)].map((m) => m[1]));
    const words = new Set([...code.matchAll(/\b(?:off\.has|on|built|shows|has|fails)\('([a-z]+)'/g)].map((m) => m[1]));
    for (const [, list] of code.matchAll(/WORDS = \[([\s\S]*?)\] as const/g)) for (const [, word] of list.matchAll(/'([a-z]+)'/g)) words.add(word);
    for (const page of pages.filter((f) => f.startsWith('game') || f.startsWith('playtest'))) {
      const text = read(page);
      for (const [, query] of text.matchAll(/[`/]\?([a-z]+[^`\s"']*)/g)) for (const part of query.split('&')) {
        const [key, value = ''] = part.split('=');
        if (!/^[a-z]+$/.test(key) || ['url', 'inline', 'user', 't'].includes(key)) continue; // of Vite, of an address that a page warns of, of a game that is not ours
        if (!asked.has(key)) wrong.push(`${page}: ?${part}`);
        else if (['off', 'on', 'fail'].includes(key)) for (const word of value.split(',').filter(Boolean)) if (!words.has(word)) wrong.push(`${page}: ?${key}=${word}`);
      }
      for (const [, cell] of text.matchAll(/^\| \*\*[^|]*?\*\* ((?:`[a-z,]+`(?:, )?)+)[^|]*\|/gm)) for (const word of cell.match(/[a-z]+/g)) if (page.includes('references') && !/words\.md|techniques\.md/.test(page) && !words.has(word)) wrong.push(`${page}: the switch ${word}`);
    }
    assert.deepEqual(wrong, []);
  },
  async 'every scene has a budget with the same five numbers'() {
    const templates = script('game/templates'), scenes = readdirSync(templates, { recursive: true }).filter((f) => basename(f) === 'main.ts' && !/node_modules/.test(f)).map((f) => join(templates, dirname(f)));
    assert.ok(scenes.length >= 9, `${scenes.length} scenes`);
    for (const scene of scenes) {
      if (basename(scene) === 'three') continue; // the plain view keeps the numbers of the starter
      const { BUDGET } = await import(pathToFileURL(join(scene, 'budget.ts')));
      assert.deepEqual(Object.keys(BUDGET), ['device', 'ms', 'draws', 'triangles', 'megabytes'], scene);
      assert.ok(BUDGET.ms <= 16.7 && BUDGET.draws > 0 && BUDGET.triangles > 0 && BUDGET.megabytes > 0, scene);
    }
  },
  'the repository stays small'() {
    const files = run('git', ['ls-files', '-co', '--exclude-standard', '-z'], root).out.split('\0').filter(Boolean);
    const bytes = files.reduce((sum, f) => sum + (existsSync(join(root, f)) ? statSync(join(root, f)).size : 0), 0);
    assert.ok(files.length > 20 && bytes < 5e6, `${files.length} files, ${(bytes / 1e6).toFixed(1)} MB. Models, pictures and sounds do not belong here: find.mjs downloads them.`);
  },
  async 'the land of the mountain lake keeps the road dry, the hut level and the mountains rough'() {
    const { groundY, height, HUT, inland, LENGTH, roadX, roadY } = await import(pathToFileURL(script('game/templates/landscape/road.ts')));
    for (let s = 0; s <= LENGTH; s += 10) {
      assert.ok(roadY(s) > 1 && inland(roadX(s), -s) > 3, `${s} m: the road is in the lake`);
      assert.ok(Math.abs(groundY(s, 0) - roadY(s)) < 0.1, `${s} m: the ground is ${groundY(s, 0)}, the road ${roadY(s)}`);
      assert.ok(height(-250, -s) < -5, `${s} m: no water in the middle of the lake`);
    }
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) assert.ok(Math.abs(groundY(HUT.s + a, HUT.d + b) - 2.1) < 0.01, 'the hut stands on a slope');
    const top = (rough) => Math.max(...Array.from({ length: 400 }, (_, i) => height(300 + (i % 20) * 60, -100 * Math.floor(i / 20), rough)));
    assert.ok(top(true) > 600 && top(false) < 450, `${top(true)} and ${top(false)} m`);
  },
  async 'the race road is wide, bends, and leaves the lake land as it was for others'() {
    const templates = join(work, 'race-land');
    for (const from of ['landscape/road.ts', 'race/src/track.ts']) cpSync(script(`game/templates/${from}`), join(templates, basename(from)));
    const flat = await import(pathToFileURL(script('game/templates/landscape/road.ts'))), before = flat.groundY(300, 0);
    const { bendAt, FINISH, groundY, onRoad, RAIL, roadHeight, spot, START } = await import(pathToFileURL(join(templates, 'track.ts')));
    let left = 0, right = 0;
    for (let s = START; s <= FINISH; s += 5) {
      for (const d of [-RAIL, 0, RAIL]) {
        const [along, across] = onRoad(...spot(s, d));
        assert.ok(Math.abs(along - s) < 0.05 && Math.abs(across - d) < 0.05, `${s} m, ${d}: found at ${along}, ${across}`);
      }
      assert.ok(Math.abs(groundY(s, 0) - roadHeight(s, 0)) < 0.25, `${s} m: the ground is ${groundY(s, 0)}, the road ${roadHeight(s, 0)}`);
      if (bendAt(s) < -0.006) left++; else if (bendAt(s) > 0.006) right++;
    }
    assert.ok(left > 40 && right > 40, `${left} and ${right} places in bends`);
    assert.equal(flat.groundY(300, 0), before);
    assert.ok(statSync(script('game/templates/race/src/art/car.glb')).size <= 250000);
  },
  'the evening of the mountain lake begins with the light of the lake, and is dark where the moon takes over'() {
    const read = (f) => readFileSync(script(`game/templates/landscape/${f}`), 'utf8'), hour = read('hour.ts'), world = read('world.ts');
    const rows = runInContext(hour.match(/const ROWS = (\[\n[^]*?\n\]);/)[1], createContext({}));
    const [first] = rows, look = (key) => Number(world.match(new RegExp(`${key}: ([\\d.]+)`))[1]);
    assert.deepEqual([first.sun, first.light, first.sky, first.exposure, first.haze, first.hazeMost], ['sunElevation', 'sunIntensity', 'skyLight', 'exposure', 'hazeDensity', 'hazeBrightest'].map(look));
    for (const key of ['shade', 'lit']) assert.ok(world.includes(`live('${key}', vec3(${first[key].join(', ')}))`), `${key} in the first row is not the colour of the lake`);
    rows.forEach((r, i) => assert.ok(!i || (r.sun < rows[i - 1].sun && Object.keys(r).join() === Object.keys(first).join()), `row ${i}`));
    const change = Number(hour.match(/heightOf\(sunAt\(h, out\)\) > (-[\d.]+)/)[1]), i = rows.findIndex((r) => r.sun < change);
    for (const r of [rows[i - 1], rows[i]]) assert.ok(r.light === 0 && r.beam === 0 && r.glint.every((v) => v === 0), `light at ${r.sun} degrees, where the sun gives way to the moon at ${change}`);
  },
  async 'the muddy track is wide, holds water and leaves the lake land as it was for others'() {
    const templates = join(work, 'offroad-land');
    for (const from of ['landscape/road.ts', 'offroad/src/track.ts']) cpSync(script(`game/templates/${from}`), join(templates, basename(from)));
    const flat = await import(pathToFileURL(script('game/templates/landscape/road.ts'))), before = flat.groundY(300, 0);
    const { FINISH, ground, POOLS, softness, waterAt } = await import(pathToFileURL(join(templates, 'track.ts'))), { roadX, roadY } = await import(pathToFileURL(join(templates, 'road.ts')));
    let soft = 0, wet = 0;
    for (let s = 0; s <= FINISH; s += 5) {
      const middle = ground(roadX(s), -s);
      assert.ok(Math.abs(middle - roadY(s)) < 0.6, `${s} m: the ground is ${middle}, the track ${roadY(s)}`);
      if (softness(roadX(s), -s) > 0.6) soft++;
      if (Math.min(...[-0.8, 0, 0.8].map((d) => ground(roadX(s) + d, -s))) < waterAt(s)) wet++;
    }
    assert.ok(POOLS.length > 5 && soft > 20 && wet > 10, `${POOLS.length} pools, ${soft} soft and ${wet} wet places`);
    assert.equal(flat.groundY(300, 0), before);
  },
  async 'the plan of the night street leaves no gap, and each light stands where the shader looks for it'() {
    const game = join(work, 'street');   // the page copies road.ts beside the rng.ts of the web template
    mkdirSync(game, { recursive: true });
    for (const f of ['web/src/rng.ts', 'street/road.ts']) cpSync(script(`game/templates/${f}`), join(game, basename(f)));
    const { beside, fit, HALF, KERB, LAMP, LENGTH, plan, roadX, SLOT, WALK } = await import(pathToFileURL(join(game, 'road.ts')));
    assert.ok(KERB > 0);
    const { houses, lamps, shops } = plan();
    for (const side of [-1, 1]) {
      const row = houses.filter((h) => Math.sign(h.x - roadX(-h.z)) === side), ends = row.map((h) => [1, -1].map((k) => [h.x - side * k * Math.cos(h.turn) * h.width / 2, h.z + side * k * Math.sin(h.turn) * h.width / 2]).sort((p, q) => q[1] - p[1]));
      assert.ok(row.length > 100, `${row.length} houses`);
      for (let i = 1; i < row.length; i++) { const gap = Math.hypot(ends[i][0][0] - ends[i - 1][1][0], ends[i][0][1] - ends[i - 1][1][1]); assert.ok(gap < 3, `house ${i}: ${gap.toFixed(2)} m to the one before it`); }
      for (const h of row) assert.ok(Math.abs(h.x - roadX(-h.z)) > HALF + WALK - 1, `the house at ${-h.z} m stands on the road`);
    }
    // The street is a ring, and one drives over the seam without seeing it: line, houses, lamps, grids and signs go on.
    assert.ok(Math.abs(roadX(0) - roadX(LENGTH)) < 1e-6 && Math.abs((roadX(1) - roadX(0)) - (roadX(LENGTH + 1) - roadX(LENGTH))) < 1e-6, 'the street has a kink at its seam');
    assert.ok(LENGTH % (2 * LAMP) === 0 && LENGTH % 16 === 0 && LENGTH % SLOT === 0, `${LENGTH} m: lamps or rain do not close`);
    for (const size of [1.24, 0.95, 13]) assert.ok(Math.abs(LENGTH / fit(size) - Math.round(LENGTH / fit(size))) < 1e-9 && Math.abs(fit(size) / size - 1) < 0.01, `slabs of ${size} m`);
    for (const side of [-1, 1]) {
      const row = houses.filter((h) => Math.sign(h.x - roadX(-h.z)) === side), closing = LENGTH - row[0].z - row[0].width / 2 - (-row.at(-1).z + row.at(-1).width / 2);
      assert.ok(closing > -1 && closing < 4, `${closing.toFixed(2)} m between the last house and the first`);
      const lit = shops.filter((x) => x.side === side);
      lit.forEach((x, i) => { const next = lit[(i + 1) % lit.length]; assert.ok(x.sign !== next.sign && (x.blade == null || x.blade !== next.blade), `the shop at ${-x.z} m has the sign of its neighbour`); });
    }
    // A pixel asks for its lamps and shops by floor(metres / LAMP) and floor(metres / SLOT). One in the wrong cell lights nothing.
    lamps.forEach((l, i) => assert.equal(Math.floor(-l.z / LAMP), i, `lamp ${i}`));
    for (const s of shops) assert.equal(Math.floor(-s.z / SLOT), s.slot, `the shop at ${-s.z} m`);
    assert.equal(new Set(shops.map((s) => `${s.slot} ${s.side}`)).size, shops.length, 'two lit shops in one slot');
    assert.deepEqual(plan(), plan(), 'the same street twice');
    assert.equal(new Set(plan(false).houses.map((h) => `${h.floors} ${h.style} ${h.width}`)).size, 1, 'without variation all houses are equal');
    assert.ok(new Set(houses.map((h) => `${h.floors} ${h.style} ${h.width}`)).size > 20);
    assert.ok(beside(LENGTH, 0).z === -LENGTH);
  },
  'a slow card gets fewer pixels and gets them back, and a browser held at 30 pictures a second loses none'() {
    const part = stripTypeScriptTypes(readFileSync(script('game/templates/parts/picture.ts'), 'utf8')), from = part.indexOf('function createSize');
    assert.ok(from > 0);
    /** Draws for this long and gives the size at the end. `seconds(size, time)` says how long the next picture takes, `seen` hears of each. */
    const ends = (seconds, pictures = 'all', length = 120, seen = () => {}) => {
      let ratio;
      const renderer = { setPixelRatio: (to) => { ratio = to; }, setSize() {} }, page = createContext({ settings: { pictures }, devicePixelRatio: 1, innerWidth: 1600, innerHeight: 900 }), { resize, keepUp } = runInContext(`${part.slice(from)}; createSize`, page)(renderer);
      resize();
      for (let t = 0; t < length;) { const s = seconds(ratio, t); t += s; keepUp(s); seen(ratio, t); }
      return ratio;
    };
    assert.equal(ends(() => 1 / 30), 1, 'a limit of 30');
    assert.ok(ends((r) => 0.004 + 0.03 * r * r) < 0.8, 'a slow card');
    const calls = (cost, pictures) => { let n = 0, seen = 1; ends((r) => { n += seen !== r; seen = r; return cost; }, pictures); return n; };
    assert.equal(calls(1 / 30, '30'), 0, 'a player who asked for 30 loses no pixel, not even for a try');
    assert.ok(ends((r) => 0.02 + 0.04 * r * r, '30') < 0.8, 'a card that is too slow for 30');
    const screen = (cost) => (r, t) => Math.ceil(cost(r, t) * 60) / 60; // a screen of 60 pictures a second shows 17, 33 or 50 ms and nothing between
    for (const ms of [26, 30]) { let last; ends(screen((r) => last = (ms / 1000) * (0.2 + 0.8 * r * r))); assert.ok(last <= 1 / 60, `${ms} ms on a screen of 60: it still takes ${last * 1000} ms`); }
    // Pixels come back. A card that another program keeps busy for a while, on a screen of 60 pictures a second.
    const busy = (until) => (r, t) => (t < until ? Math.max(1 / 60, 0.05 * r * r) : 1 / 60);
    let least = 1;
    assert.equal(ends(busy(20), 'all', 200, (r) => { least = Math.min(least, r); }), 1, 'the full size after 20 busy seconds');
    assert.ok(least < 0.7, `the load took only ${least}`);
    assert.equal(ends(busy(1200), 'all', 1200 + 400), 1, 'the full size after 20 busy minutes');
    const away = new Set([10, 60]); // two times behind another tab, each comes as one long picture
    assert.equal(ends((r, t) => { for (const s of away) if (t > s) { away.delete(s); return s; } return 1 / 60; }), 1, 'a hidden tab');
    assert.ok(ends((r) => 1.5 * r * r) < 1, 'pictures of more than a second, one after the other, do count');
    const changes = (cost) => { let n = 0, last = 1; ends(cost, 'all', 3600, (r) => { n += last !== r; last = r; }); return n; };
    const slow = changes((r) => Math.max(1 / 60, 0.035 * r * r));
    assert.ok(slow > 2 && slow < 45, `a card that is always slow changed its size ${slow} times in an hour`);
    assert.ok(changes(() => 1 / 30) <= 4, 'a limit of 30 is tried once, three steps down and back, and not again');
    assert.equal(ends((r, t) => (t < 300 ? Math.ceil(3 * r * r) / 60 : 1 / 60), 'all', 300 + 100), 1, 'the full size 100 seconds after a load that stayed too much for the smallest picture');
    let more; // The load grows after fewer pixels have helped: that does not prove that they do not help.
    ends((r, t) => Math.max(1 / 60, (t < 20 ? 0.03 : 0.09) * r * r), 'all', 40, (r) => { more = r; });
    assert.ok(more <= 0.64, `under a growing load it went back to ${more}`);
  },
  'the words around the game are the same in every text.ts, and the copy for the person has the sliders'() {
    const words = (path) => {
      const text = stripTypeScriptTypes(readFileSync(script(`game/templates/${path}/src/text.ts`), 'utf8')).replace(/^import .*$/gm, '').replace('export const TEXT', 'globalThis.TEXT');
      const page = createContext({});
      runInContext(text, page);
      const { lang, caps, settings, choices, menu, trouble, update } = page.TEXT;
      return JSON.stringify({ lang, caps, settings, choices, menu, trouble, update });
    };
    for (const view of ['offroad', 'race', 'third-person']) assert.equal(words(view), words('web'), view);
    assert.match(JSON.parse(readFileSync(script('game/templates/web/package.json'), 'utf8')).scripts.stable, /--mode playtest/);
  },
  'every view draws the picture between two steps, and as few as the player wants'() {
    for (const view of ['three', 'cinematic', 'street', 'dungeon', 'slow', 'offroad/src', 'race/src', 'third-person/src']) {
      const main = readFileSync(script(`game/templates/${view}/main.ts`), 'utf8');
      assert.match(main, /\bbetween\);/, `${view} does not hand over between()`);
      assert.match(main, /harness\.shown/, `${view} draws the bare steps`);
      assert.match(main, /harness\.skip\(now\)/, `${view} ignores "Pictures per second"`);
      assert.doesNotMatch(main, /\bSTEP\b|\bstate \} = sim;/, `${view} works out a clock of its own`);
    }
  },
  '?words=, ?on= and ?off= mean the same in the race and in the town'() {
    const asks = (view, call, search) => {
      const text = stripTypeScriptTypes(readFileSync(script(`game/templates/${view}/words.ts`), 'utf8')).replace(/^import .*$/m, '').replace(/^export /gm, '');
      return runInContext(`(() => { ${text}; return JSON.stringify(WORDS.map((w) => ${call}(w))); })()`, createContext({ URLSearchParams, location: { search }, uniform: (value) => ({ value }) }));
    };
    const race = (search) => JSON.parse(asks('race/src', 'shows', search)).slice(1), town = (search) => JSON.parse(asks('slow', 'has', search)); // the race counts what stands there before the first word as 0
    const first = (n, of) => Array.from({ length: of }, (_, i) => i < n);
    for (const [of, look, a, b] of [[10, race, 'pbr', 'bloom'], [12, town, 'cull', 'cards']]) {
      for (const search of ['', '?words=99', '?words=-1', '?words=abc', '?words=2.5']) assert.deepEqual(look(search), first(of, of), `${of} words: ${search}`);
      for (const n of [0, 3, of]) assert.deepEqual(look(`?words=${n}`), first(n, of));
      assert.equal(look(`?on=${a},${b}`).filter(Boolean).length, 2);
      assert.equal(look(`?on=${a},${b}&off=${b}`).filter(Boolean).length, 1);
      assert.equal(look(`?off=${a}`).filter(Boolean).length, of - 1);
    }
  },
  async 'the walls of the dungeon have no holes, and a torch keeps its light until the shadow has faded'() {
    const { BAY, courses, torchAt } = await import(pathToFileURL(script('game/templates/dungeon/plan.ts'))), { takeSeats } = await import(pathToFileURL(script('game/templates/parts/lamps.ts')));
    for (let seed = 0; seed < 40; seed++) {
      const stones = courses(6, 6.7, seed), area = stones.reduce((sum, s) => sum + s.w * s.h, 0);
      assert.ok(Math.abs(area - 6 * 6.7) < 1e-6 && stones.every((s) => s.w >= 0.2 && s.h > 0.1 && s.x + s.w / 2 < 6 + 1e-6), `wall ${seed}: ${area} m2`);
    }
    const seats = [{ id: null, share: 0 }, { id: null, share: 0 }, { id: null, share: 0 }];
    let moved = 0;
    for (let s = 0; s < 120; s += 0.1) {
      const before = seats.map((seat) => ({ ...seat })), near = Array.from({ length: 30 }, (_, k) => ({ id: k, far: Math.abs(-torchAt(k).z - s - 5) }));
      takeSeats(seats, near, BAY * 0.75);
      assert.equal(new Set(seats.map((seat) => seat.id)).size, 3, `${s} m: two lights at one torch`);
      if (s) seats.forEach((seat, i) => { if (seat.id === before[i].id) return; moved++; assert.ok(before[i].share < 0.05 && seat.share < 0.05, `${s.toFixed(1)} m: a shadow of ${before[i].share} jumps to ${seat.share}`); });
    }
    assert.ok(moved > 15 && moved < 25, `${moved} times in 120 m`);
  },
  async 'forty lamps share eight lights: the nearest are lit, and none jumps'() {
    const { createLamps } = await import(pathToFileURL(script('game/templates/parts/lamps.ts')));
    const lamps = Array.from({ length: 40 }, (_, i) => ({ x: i % 2 ? 4 : -4, y: 3, z: -i * 3 })), lights = Array.from({ length: 8 }, () => ({ intensity: 0, position: { set(...at) { this.at = at; } } }));
    const update = createLamps(lights, lamps, (lamp) => (lamp === 5 ? 0 : 30));
    let before;
    for (let z = 0; z > -120; z -= 0.05) {
      update(0, 1.7, z);
      const lit = lights.filter((l) => l.intensity > 0).map((l) => [String(l.position.at), l.intensity]), now = new Map(lit);
      assert.equal(now.size, lit.length, `${z}: two lights at one lamp`);
      for (const [at, light] of now) if (before) assert.ok(Math.abs(light - (before.get(at) ?? 0)) < 1, `${z}: the lamp at ${at} jumps from ${before.get(at) ?? 0} to ${light}`);
      const [near] = lamps.map((l, i) => [Math.hypot(l.x, l.y - 1.7, l.z - z), i]).sort((a, b) => a[0] - b[0]);
      assert.ok(near[1] === 5 || now.has(Object.values(lamps[near[1]]).join()), `${z}: the nearest lamp is dark`);
      assert.ok(!now.has(Object.values(lamps[5]).join()), 'a lamp that is out gives light');
      before = now;
    }
    const few = [{ intensity: 0, position: { set() {} } }, { intensity: 0, position: { set() {} } }];
    createLamps(few, lamps.slice(0, 1), () => 5)(0, 0, 0);
    assert.deepEqual(few.map((l) => l.intensity), [5, 0], 'more lights than lamps');
  },
  async 'a camera from the side rests in its dead zone, looks ahead of who runs, and glides'() {
    const { createGlide, glide, GLIDE } = await import(pathToFileURL(script('game/templates/parts/glide.ts')));
    const run = (way, seconds, dt = 1 / 60, eye = createGlide(...way(0))) => { const seen = []; for (let t = dt; t < seconds; t += dt) { glide(eye, ...way(t), dt); seen.push([...eye.at]); } return seen; };
    assert.ok(run((t) => [500 + 59 * Math.sin(t * 5), 300 - 99 * Math.abs(Math.sin(t * 4))], 10).every(([x, y]) => x === 500 && y === 300), 'steps and hops inside the zone move the picture');
    const right = run((t) => [t * 420, 300], 4), last = right.at(-1)[0] - 4 * 420;
    assert.ok(last > 60 && last < GLIDE.most[0], `running at 420 a second it looks ${last} ahead`);
    assert.ok(Math.abs(run((t) => [t * 420, 300], 4, 1 / 120).at(-1)[0] - 4 * 420 - last) < 8, 'twice the steps, the same picture');
    const fast = run((t) => [t * 4000, 300], 4).at(-1)[0] - 4 * 4000;
    assert.ok(fast <= GLIDE.most[0], `he is ${fast} from the middle: never further than \`most\``);
    // Run, stop, three taps to go on and one back.
    const feet = (t) => 420 * (Math.min(t, 2) + [5, 7, 9].reduce((sum, at) => sum + Math.min(1 / 12, Math.max(0, t - at)), 0) - Math.min(1 / 12, Math.max(0, t - 11))), stops = run((t) => [feet(t), 300], 13), eyeAt = (t) => stops[Math.round(t * 60) - 1][0];
    assert.ok(stops.every(([x], i) => !i || x >= stops[i - 1][0] - 1e-9), 'the picture slides back after a stop or a tap');
    assert.ok(eyeAt(5) - eyeAt(2) < 420 / GLIDE.quick[0], `it runs on by ${eyeAt(5) - eyeAt(2)} after the stop`);
    for (const t of [5, 7, 9]) assert.ok(Math.abs(eyeAt(t + 2) - eyeAt(t) - 35) < 1, `a tap of 35 moves the picture by ${eyeAt(t + 2) - eyeAt(t)}`);
    assert.ok(Math.abs(eyeAt(12.9) - eyeAt(11)) < 0.01, 'a step back from the edge moves the picture');
    const turn = run((t) => [t < 2 ? t * 420 : t < 4 ? 1680 - t * 420 : 0, 300], 8), steps = turn.map(([x], i) => (i ? x - turn[i - 1][0] : 0)), jerk = Math.max(...steps.map((v, i) => (i ? Math.abs(v - steps[i - 1]) : 0)));
    assert.ok(jerk < 420 / 60 / 2, `the picture jerks by ${jerk} in one step`);
    assert.ok(turn.at(-1)[0] <= GLIDE.zone[0] + 1 && Math.abs(turn.at(-1)[0] - turn.at(-60)[0]) < 1, 'it comes to rest with him in the zone');
  },
  'the bot of the web template counts every event and names the one that never happens'() {
    const game = join(work, 'game');
    cpSync(script('game/templates/web'), game, { recursive: true, filter: (f) => !/node_modules|dist|test-results|shots/.test(basename(f)) });
    const good = run(process.execPath, ['tests/bot.ts'], game);
    assert.equal(good.status, 0, good.err);
    const { happened } = JSON.parse(good.out.split('\n').find((line) => line.includes('happened')));
    assert.ok(happened.start === 100 && happened.coin > 100 && happened.hit + happened.win === 100, good.out);
    const rules = join(game, 'src/sim.ts'), text = readFileSync(rules, 'utf8');
    assert.ok(text.includes("'hit', 'win']"));
    writeFileSync(rules, text.replace("'hit', 'win']", "'hit', 'win', 'thirst']"));
    const lacking = run(process.execPath, ['tests/bot.ts'], game);
    assert.ok(lacking.status === 1 && lacking.err.includes('never happened in 100 games: thirst'), lacking.err);
  },
  'the camera behind a figure stays out of walls and leaves the hand alone, and its bot notices when it does not'() {
    const game = join(work, 'walk');
    cpSync(script('game/templates/web'), game, { recursive: true, filter: (f) => !/node_modules|dist|test-results|shots/.test(basename(f)) });
    for (const file of ['follow', 'walk', 'stick']) cpSync(script(`game/templates/parts/${file}.ts`), join(game, `src/${file}.ts`));
    cpSync(script('game/templates/third-person'), game, { recursive: true });
    const bot = () => run(process.execPath, ['tests/bot.ts', '10'], game), good = bot();
    assert.equal(good.status, 0, good.err);
    for (const [file, right, wrong, says] of [
      ['follow', 'const free = full * sweep(place, at, behind(full), look);', 'const free = full;', /does not see him/],
      ['follow', 'eye.rest = hand.hand || dx || dy ? 0 :', 'eye.rest =', /after the hand/],
      ['walk', 'body.air <= w.late + 1e-9', 'body.ground', /after the edge/],
      ['walk', 'body.ground && !slips', 'body.ground', /hops up what is too steep/],
      ['walk', 'if (low(body.x, body.z))', 'if (false)', /in the ceiling/],
      ['follow', 'else if (!hand.stay)', 'else if (false)', /not his way/],
    ]) {
      const path = join(game, `src/${file}.ts`), text = readFileSync(path, 'utf8');
      assert.ok(text.includes(right), right);
      writeFileSync(path, text.replace(right, wrong));
      const bad = bot();
      assert.ok(bad.status === 1 && says.test(bad.err), `${wrong}: ${bad.err.slice(0, 400)}`);
      writeFileSync(path, text);
    }
  },
  async 'a stuck figure gets out at his height, past pockets and steep faces, and never into a wall'() {
    const { nearestFree } = await import(pathToFileURL(script('game/templates/parts/free.ts'))), { createBody, walk, WALK } = await import(pathToFileURL(script('game/templates/parts/walk.ts')));
    const box = (x, z, wide, deep, low = 0, high = 3) => ({ a: [x - wide / 2, low, z - deep / 2], b: [x + wide / 2, high, z + deep / 2] }), at = (place, x = 0, z = 0) => nearestFree(place, createBody(x, z, 2, place));
    const flat = (...boxes) => ({ ground: () => 0, boxes }), far = (b) => Math.hypot(b.x, b.z);
    assert.deepEqual([far(at(flat())), at(flat()).yaw], [0, 2], 'who is free stays, and looks the same way');
    const cliff = { ground: (x) => (x > 1.6 ? -20 : 0), boxes: [box(0, 0, 3, 3)] }, up = at(cliff, 1.3);
    assert.ok(up.y === 0 && up.x < 1.6, `beside the cliff he lands at ${up.x}, ${up.y}`);
    // A rock between two closed pockets of 1 by 1.5 m.
    const pockets = flat(box(0, 0, 1, 1.5), ...[-1.1, -0.6, 0.6, 1.7, -1.7].map((x) => box(x, 0, 0.1, 1.7)), box(0, 0.8, 3.5, 0.1), box(0, -0.8, 3.5, 0.1));
    assert.ok(Math.abs(at(pockets).z) > 1 || Math.abs(at(pockets).x) > 1.9, 'he lands in the next pocket');
    assert.equal(at(flat(box(0, 0, 40, 40))), undefined, 'no place is no answer');
    const face = { ground: (x, z) => (z > 4 ? 2.4 : x * 1.2), boxes: [box(2, 0, 3, 3, -9, 9)] }, rest = at(face, 2), was = { ...rest };   // the nearest gap lies on a face that is too steep, a ledge further on
    for (let i = 0; i < 120; i++) walk(rest, { move: [0, 0], jump: false, held: false }, 0, face, 1 / 60);
    assert.ok(Math.hypot(rest.x - was.x, rest.z - was.z) < 0.05, `he slides away to ${rest.x}, ${rest.z}`);
    assert.ok(far(nearestFree(flat(box(0, 0, 1, 1)), createBody(0, 0, 0, flat()), { ...WALK, round: 0.8 })) >= 1.3, 'the numbers of the game count');
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let heap = 0; heap < 60; heap++) {
      const place = flat(...Array.from({ length: 40 }, () => box(random() * 8 - 4, random() * 8 - 4, 0.3 + random() * 2, 0.3 + random() * 2))), out = at(place);
      assert.ok(out && place.boxes.every(({ a, b }) => Math.hypot(out.x - Math.min(b[0], Math.max(a[0], out.x)), out.z - Math.min(b[2], Math.max(a[2], out.z))) >= WALK.round), `heap ${heap}`);
    }
  },
  async 'the client of a room leaves a line that went silent, and calls again'() {
    const { joinRoom } = await import(pathToFileURL(script('game/templates/cloudflare/client/online.ts')));
    const lines = [], before = globalThis.WebSocket;
    mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'] });
    globalThis.location = { origin: 'http://localhost' };
    globalThis.WebSocket = class { readyState = 1; sent = []; constructor() { lines.push(this); } send(text) { this.sent.push(text); } close() { this.closed = true; } };
    try {
      let lost = 0;
      const room = joinRoom('room1', { message() {}, lost: () => lost++ });
      const pass = (seconds) => { for (let i = 0; i < seconds; i++) mock.timers.tick(1000); };
      pass(20);
      lines[0].onmessage({ data: 'pong' });
      pass(20);
      assert.deepEqual([lost, lines.length, lines[0].sent.length], [0, 1, 4], 'an answer keeps the line');
      pass(11);   // no answer and no close event, as when a phone changes its network
      assert.deepEqual([lost, lines.length, lines[0].closed], [1, 2, true]);
      room.leave();
      pass(60);
      assert.equal(lines.length, 2, 'and nothing calls after leaving');
    } finally { mock.timers.reset(); globalThis.WebSocket = before; delete globalThis.location; }
  },
  async 'a slow town made fast: one number makes it, hiding never takes away what can be seen, a pool makes nothing new'() {
    const at = join(work, 'fast');
    mkdirSync(at, { recursive: true });
    for (const file of ['slow/plan.ts', 'parts/occlusion.ts', 'parts/pool.ts', 'web/src/rng.ts']) cpSync(script(`game/templates/${file}`), join(at, file.split('/').pop()));
    const load = (name) => import(pathToFileURL(join(at, name)));
    const { plan, roadX, inTunnel, HALF } = await load('plan.ts'), { createOcclusion } = await load('occlusion.ts'), { createPool } = await load('pool.ts');
    const town = plan(7);
    assert.deepEqual(plan(7), town);
    assert.notDeepEqual(plan(8).houses, town.houses);
    assert.ok(town.places.length > 1000 && town.places.every((p) => p.cell < town.cells.length), 'every thing has its cell');
    assert.ok(!town.places.some((p) => p.kind === 'car' && Math.abs(p.x - roadX(-p.z)) < HALF - 2.7), 'no parked car on the lanes');
    // The slow and sure answer: a line from the eye to the roof of a cell, and every wall on the way.
    const blocked = (eye, to) => town.walls.some(({ corners, top }) => {
      const cuts = corners.flatMap(([ax, az], i) => {
        const [bx, bz] = corners[(i + 1) % corners.length], dx = to[0] - eye[0], dz = to[2] - eye[2], ex = bx - ax, ez = bz - az, d = dx * ez - dz * ex;
        const t = ((ax - eye[0]) * ez - (az - eye[2]) * ex) / d, u = ((ax - eye[0]) * dz - (az - eye[2]) * dx) / d;
        return t > 0 && t < 1 && u >= 0 && u <= 1 ? [t] : [];
      });
      return cuts.length > 0 && eye[1] + (to[1] - eye[1]) * Math.min(...cuts) < top + 0.2;
    });
    const hide = createOcclusion(town.walls, town.cells);
    let hidden = 0;
    for (let s = 30; s < 1250; s += 95) if (!inTunnel(s, 5)) {
      const eye = [roadX(s), 1.75, -s];
      hide.look(...eye).forEach((h, i) => {
        if (!h) return;
        hidden++;
        const { min, max, top } = town.cells[i];
        for (let k = 0; k <= 4; k++) for (let l = 0; l <= 4; l++) {
          const to = [min[0] + (max[0] - min[0]) * k / 4, top, min[1] + (max[1] - min[1]) * l / 4];
          assert.ok(blocked(eye, to), `from ${s} m the cell ${i} is hidden and can be seen`);
        }
      });
    }
    assert.ok(hidden > 500, `only ${hidden} cells hidden`);
    let made = 0;
    const pool = createPool(3, () => ({ id: made++ })), used = [];
    for (let i = 0; i < 100; i++) used.push(pool.take().id);
    pool.give(1);
    const left = [];
    pool.each((thing) => left.push(thing.id));
    assert.deepEqual([made, new Set(used).size, left], [3, 3, [0, 2]]);
    const few = createPool(4, (id) => ({ id })), [first, second, third] = [few.take(), few.take(), few.take()];
    few.give(second.id); few.give(third.id);
    const free = [few.take().id, few.take().id, few.take().id];
    assert.deepEqual([new Set(free).size, free.includes(first.id)], [3, false], 'nothing in use is given out while others are free');
    assert.equal(few.take(), first, 'a full pool takes back the oldest');
  },
  'the accounts of the Cloudflare server hold against the attacks, and the test sees a guard that is gone'() {
    const server = join(work, 'accounts');
    cpSync(script('game/templates/cloudflare'), server, { recursive: true, filter: (f) => !/node_modules|\.wrangler/.test(f) });
    const check = () => run(process.execPath, ['account.test.mjs'], server), good = check();
    assert.equal(good.status, 0, good.out + good.err);
    const file = join(server, 'src/account.ts'), text = readFileSync(file, 'utf8');
    for (const [guard, gone] of [['c.challenge !== challenge ||', ''], ['AND tries < ?', 'AND ? > 0'], ['> LIMITS.fresh', '> Infinity'], ["DB.prepare('DELETE FROM saves WHERE player = ?').bind(id), ", '']]) {
      assert.ok(text.includes(guard), guard);
      writeFileSync(file, text.replace(guard, gone));
      assert.equal(check().status, 1, `without ${guard}`);
    }
  },
  'the rules of playing together, and the names, hold without a server'() {
    for (const file of ['test-rules.mjs', 'names.test.mjs']) {
      const r = run(process.execPath, [file], script('game/templates/cloudflare'));
      assert.equal(r.status, 0, r.out + r.err);
    }
  },
  'the Cloudflare server keeps saves and refuses impossible moves, without an account'() {
    const server = join(work, 'server');
    cpSync(script('game/templates/cloudflare'), server, { recursive: true, filter: (f) => !/node_modules|\.wrangler/.test(f) });
    const npm = spawnSync('npm install --no-audit --no-fund', { cwd: server, shell: true, encoding: 'utf8' });
    assert.equal(npm.status, 0, npm.stderr);
    const types = spawnSync('npm run typecheck', { cwd: server, shell: true, encoding: 'utf8' });
    assert.equal(types.status, 0, types.stdout.slice(-700));
    const check = () => run(process.execPath, ['test.mjs'], server);
    const good = check();
    assert.equal(good.status, 0, good.out.slice(0, 700) + good.err);
    const rules = join(server, 'src/rules.ts'), text = readFileSync(rules, 'utf8');
    assert.ok(text.includes('<= reach + 1e-6'));
    writeFileSync(rules, text.replace('<= reach + 1e-6', '<= Infinity'));   // now a player can jump anywhere
    const broken = check();
    assert.ok(broken.status === 1 && broken.out.includes('impossible move'), broken.out + broken.err);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  if (!name.includes(process.argv[2] ?? '')) continue; // node tests/scripts.mjs dictionary
  try { await test(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 800)}`); }
}
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
