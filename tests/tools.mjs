// The tools that look into a running game, and the checks around it, on small worlds whose answer is known. Needs Node, and Blender for one of them. node tests/tools.mjs [part of a name]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const skills = resolve(import.meta.dirname, '../skills'), work = mkdtempSync(join(tmpdir(), 'playreel ')), load = (path) => import(pathToFileURL(join(skills, path)));
const run = (command, args, cwd = work) => { const r = spawnSync(command, args, { cwd, encoding: 'utf8' }); return { status: r.status, out: r.stdout, err: r.stderr }; };

// ---- a world of boxes as three.js holds it, as far as eye.mjs reads it
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], attribute = (list, n) => ({ count: list.length / n, getX: (i) => list[i * n], getY: (i) => list[i * n + 1], getZ: (i) => list[i * n + 2], getComponent: (i, k) => list[i * n + k] });
const box = (name, [ax, ay, az], [bx, by, bz], more = {}) => {
  const at = [...Array(8).keys()].flatMap((i) => [i & 1 ? bx : ax, i & 2 ? by : ay, i & 4 ? bz : az]), index = [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5];
  const radius = Math.hypot(bx - ax, by - ay, bz - az) / 2;
  return { name, type: 'Mesh', isMesh: true, material: { type: 'MeshStandardMaterial', depthWrite: true }, matrixWorld: { elements: [...IDENTITY] }, geometry: { attributes: { position: attribute(at, 3) }, index: attribute(index, 1), drawRange: { start: 0, count: Infinity }, boundingSphere: { center: { x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2 }, radius } }, ...more };
};
const sceneOf = (...children) => { const scene = { isScene: true, children, traverse: (f) => { f(scene); children.forEach(f); }, traverseVisible: (f) => scene.traverse(f), updateWorldMatrix() {} }; for (const o of children) Object.assign(o, { parent: scene }); return scene; };
/** Puts the eye into this process, with a game that drew this scene once. `draws` are the meshes of one picture. */
async function see(scene) {
  const { eye } = await load('game/scripts/eye.mjs');
  delete globalThis.__THREE_DEVTOOLS__;
  eye();
  const renderer = { isWebGLRenderer: true, info: { render: { triangles: 0 } }, getRenderTarget: () => null, render() {}, renderBufferDirect(camera, scene, geometry) { this.info.render.triangles += geometry.index.count / 3; } };
  globalThis.__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent('observe', { detail: renderer }));
  renderer.render(scene);
  return renderer;
}
const FLOOR = box('floor', [-20, -1, -20], [20, 0, 20]);

const tests = {
  async 'the draws of one picture are told by name, pass and triangles'() {
    const { tally } = await load('game/scripts/measure.mjs'), crate = box('', [0, 0, 0], [1, 1, 1]), scene = sceneOf(FLOOR, crate), renderer = await see(scene), draw = (o, from) => renderer.renderBufferDirect({}, from, o.geometry, { type: 'MeshDepthMaterial' }, o, null);
    __eye.list = [];
    draw(FLOOR, scene); for (let i = 0; i < 3; i++) draw(crate, scene); draw(crate, null);
    assert.deepEqual(tally(__eye.list), [
      { name: 'Mesh without a name, MeshDepthMaterial', pass: 'screen', draws: 3, triangles: 36 }, { name: 'floor', pass: 'screen', draws: 1, triangles: 12 }, { name: 'Mesh without a name, MeshStandardMaterial', pass: 'shadow', draws: 1, triangles: 12 }]);
  },
  async 'a card that stands still fails although the page went on, and a busy processor is waited for and told'() {
    const { judge, quiet } = await load('game/scripts/measure.mjs'), good = { view: 'start', card: 'test', gpu: Array(20).fill(5), cpu: [1], frame: Array(40).fill(16), draws: 1, before: 3 }, one = (more) => judge([{ ...good, ...more }], { blank: 16.7, longest: 50 });
    assert.deepEqual([one({ run: { longest: 40, stood: 45 } }).problems, one({}).notes], [[], []]);
    assert.match(one({ run: { longest: 40, stood: 280 } }).problems.join(), /the card finished no picture for 280 ms, the limit is 50/);
    assert.match(one({ before: 60 }).notes.join(), /kept 60 % of the processor busy/);
    const log = console.log, loads = [70, 40, 8, 90]; console.log = () => {};
    try { assert.equal(await quiet(async () => loads.shift()), 8, 'it goes on as soon as it is quiet'); assert.equal(await quiet(async () => 70, 5), 70, 'and not later than after so many looks'); } finally { console.log = log; }
  },
  async 'walkers find the wall that nobody drew and the one that nobody made solid, and nothing else'() {
    const { places, walk } = await load('game/scripts/walls.mjs');
    /** He goes along x at 4 m/s, and `aside` along z, and the rules stop him at `stop`. */
    const game = async (stop, ...things) => {
      const up = things.find((o) => o.name === 'hill')?.matrixWorld.elements[1] ?? 0;
      const him = box('him', [-0.2, 0, -0.2], [0.2, 1.7, 0.2]), state = { phase: 'playing', player: { x: 0, y: 0, z: 0 } };
      await see(sceneOf(FLOOR, him, ...things));
      globalThis.__GAME__ = { advance: async (ms) => { state.player.x = Math.min(stop, state.player.x + 0.004 * ms); state.player.y = state.player.x * up; state.player.z = him.matrixWorld.elements[14] += 0.004 * ms * aside; him.matrixWorld.elements[12] = state.player.x; return structuredClone(state); } };
      const { found } = await walk({ at: 'player', seconds: 4, body: 0.25, step: 0.35, tall: 1.6 });
      return places(found.map((f) => ({ ...f, view: 'start' }))).map((r) => `${r.what} ${r.x} ${r.thing}`.trim());
    };
    let aside = 0;
    const wall = (x) => box('wall', [x, 0, -3], [x + 0.3, 2.5, 3]);
    assert.deepEqual(await game(5.5), ['INVISIBLE WALL 5.5']);
    assert.deepEqual(await game(5.7, wall(6)), [], 'he sees what stops him');
    assert.deepEqual(await game(5.7, wall(6), box('roof', [3, 2.5, -3], [9, 2.7, 3])), [], 'under a roof too, where he stands on the floor');
    assert.deepEqual(await game(Infinity, wall(6.1)), ['WALKS THROUGH 6.5 wall'], 'he goes through what is drawn');
    assert.deepEqual(await game(Infinity, box('beam', [6, 1.9, -3], [6.3, 2.2, 3]), box('kerb', [8, 0, -3], [8.3, 0.2, 3])), [], 'over his head and under his step there is room');
    assert.deepEqual(await game(Infinity, { ...wall(6), material: { transparent: true, depthWrite: false } }), [], 'light is no wall');
    assert.deepEqual(await game(19.5), [], 'where the ground ends one may be stopped');
    aside = 1;
    assert.deepEqual(await game(5.5), ['INVISIBLE WALL 5.5'], 'along this one he slides on and never stops');
    assert.deepEqual(await game(5.7, box('long wall', [6, 0, -3], [6.3, 2.5, 19])), []);
    aside = 0;
    const hill = (up) => box('hill', [0, -1, -20], [60, 0, 20], { matrixWorld: { elements: IDENTITY.map((v, i) => (i === 1 ? up : v)) } }); // leans: y grows with x
    assert.deepEqual(await game(5.5, hill(0.5)), ['INVISIBLE WALL 5.5'], 'on a slope that one can walk');
    assert.deepEqual(await game(5.5, hill(1)), [], 'and not on one that is too steep');
  },
  async 'a palm that hangs over a slope is found by its skin, and one that touches once in a round is good'() {
    const { contact, follow } = await load('game/scripts/touch.mjs');
    assert.deepEqual(contact([0.05, 0.01, 0.05, 0.05, 0.02, 0.05], 3), { deepest: 0, highest: 0.02 });
    assert.deepEqual(contact([0.05, 0.05, 0.05, -0.04], 2), { deepest: 0.04, highest: 0.05 }, 'one round without a touch, and one that sinks in');
    // A hand of three corners on one bone, and a fourth one that hangs on another. The ground rises by a half: what is level touches it with one corner and not with the rest.
    class V { set(x, y, z) { Object.assign(this, { x, y, z }); return this; } applyMatrix4() { return this; } clone() { return new V().set(this.x, this.y, this.z); } }
    const skin = [0, 0.02, 0, 0.1, 0.07, 0, 0, 0.02, 0.1, 0, -0.1, 0], slope = { ...FLOOR, name: 'slope', geometry: { ...FLOOR.geometry, index: attribute([0, 1, 2, 1, 3, 2], 1), attributes: { position: attribute([-9, -4.5, -9, 9, 4.5, -9, -9, -4.5, 9, 9, 4.5, 9], 3) } } };
    const hand = { type: 'SkinnedMesh', isMesh: true, isSkinnedMesh: true, name: 'body', material: {}, position: new V(), matrixWorld: {}, updateWorldMatrix() {}, skeleton: { bones: [{ name: 'hand' }, { name: 'arm' }] }, getVertexPosition: (i, v) => v.set(...skin.slice(i * 3, i * 3 + 3)),
      geometry: { attributes: { position: attribute(skin, 3), skinIndex: attribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], 4), skinWeight: attribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4) } } };
    await see(sceneOf(slope, hand));
    globalThis.__GAME__ = { advance: async () => ({}) };
    const { rows } = await follow({ parts: ['hand'], ms: 33, count: 4 });
    assert.deepEqual(rows.map(([gap]) => +gap.toFixed(4)), [0.02, 0.02, 0.02, 0.02], 'two centimetres over the slope, and the corner of the arm is not asked');
    assert.deepEqual((await follow({ parts: ['paw'], ms: 33, count: 4 })).names, ['hand', 'arm', 'slope']);
  },
  async 'calls of bare numbers that Firefox refuses are found in a shader'() {
    const { bare } = await load('game/scripts/browsers.mjs');
    for (const [code, count] of [['smoothstep( 0.0015, 0.0035, abs( ( 1.0 - 0.004 ) ) )', 1], ['x = mix( 0.0, 1e-3, 0.5 ) + y;', 1], ['smoothstep( 0.0, 1.0, x )', 0], ['smoothstep( 0.0, 1.0, abs( v.x ) )', 0], ['mix( f32( 0.0 ), 1.0, 0.5 )', 0], ['max( 0.1, 0.2 )', 0]]) assert.equal(bare(code).length, count, code);
  },
  async 'seconds without anything to see are counted by the walk, and the new thing goes where it helps most'() {
    const { beside, best, gaps, go, near } = await load('game/scripts/rhythm.ts'), way = [{ x: 0, z: 0 }, { x: 0, z: 100 }], things = [{ name: 'well', x: 0, z: 100, near: 10 }];
    const walk = (pace, along = way) => { const at = { x: 0, z: 0 }; return go((to) => { const x = to.x - at.x, z = to.z - at.z, far = Math.hypot(x, z) || 1, d = Math.min(far, pace(at.z) / 60); at.x += (x / far) * d; at.z += (z / far) * d; return { ...at }; }, along, { reach: 0.1 }); };
    const level = walk(() => 1), hill = walk((z) => (z > 50 ? 0.5 : 1));
    assert.deepEqual(gaps(level, things, 20).map((g) => [g.from, g.to, Math.round(g.seconds)]), [['the start', 'well', 90]]);
    assert.equal(Math.round(gaps(hill, things, 20)[0].seconds), 130, 'the same metres, and half the pace on the hill');
    const small = (me, ahead, thing) => near(me, ahead, { near: 10, ...thing }), spot = best([level], things, 50, { sees: small });
    assert.ok(spot.before > 39 && spot.after === 0 && spot.z >= 40 && spot.z <= 60, JSON.stringify(spot)); // it is there for him from 10 m before it until he passes: z - 10 and 90 - z are both at most 50
    assert.equal(best([level], [...things, { name: 'rock', x: 0, z: spot.z, near: 10 }], 50, { sees: small }), null, 'then nothing is left to do');
    assert.equal(best([level], things, 50, { sees: small, free: (x, z) => z > 200 }), null, 'nowhere that is closed');
    assert.deepEqual(beside(way, 20), [way[0], { x: -20, z: 50 }, way[1]]);
    assert.ok(gaps(walk(() => 1, beside(way, 20)), [...things, { name: 'rock', x: 5, z: 50, near: 10 }], 20)[0].seconds > 90, 'the way beside it does not come by the rock');
    assert.deepEqual(gaps(level, [{ name: 'palm', x: 0, z: 1, near: 45 }], 20).map((g) => [g.from, Math.round(g.seconds)]), [['palm', 99]], 'what he has passed is over');
    assert.throws(() => go(() => ({ x: 0, z: 0 }), way, { patience: 2 }), /never came to 0, 100/);
  },
  async 'keys and mail addresses are found before the commit, and their value is not printed'() {
    const { secrets } = await load('game/scripts/secrets.mjs'), key = `gh${'p_'}${'a'.repeat(36)}`, mail = ['someone', 'mail.test'].join('@');
    const found = (line, allow) => secrets(line, allow).map(([, kind]) => kind);
    for (const line of [key, `-----BEGIN RSA ${'PRIVATE'} KEY-----`, `api_key: "${'x1'.repeat(10)}"`, `eyJ${'a'.repeat(12)}.eyJ${'b'.repeat(12)}.c`, `postgres://me:${['hunter22', 'db.internal'].join('@')}/x`, `redis://:${['hunter22', 'db.internal'].join('@')}`, `AWS_SECRET_ACCESS_${'KEY'}=${'x1'.repeat(20)}`, `"vars": { "LEVEL_${'KEY'}": "${'x1'.repeat(10)}" }`, `fetch(url, 're${'_'}${'a1'.repeat(4)}_${'b'.repeat(24)}')`, mail]) assert.ok(found(line).length, line);
    for (const line of ['three@0.187.0', '@types/node', 'git@github.com:me/it.git', 'you@example.com', 'const password = ask();', 'npm i playwright@1.66.1', 'https://user:${password}@host/', '<img src="hero@2x.png">', 'API_KEY=process.env.API_KEY_2', 'KEY: ${{ secrets.DEPLOY_KEY_2 }}', "const SAVE_KEY = 'my-game-save-v2';"]) assert.deepEqual(found(line), [], line);
    assert.deepEqual(found(mail, [mail]), []);
    const from = performance.now(); for (const piece of ['x-', 'a.', 'KEY ', 'KEY="a', 'a://b:']) found(piece.repeat(100_000)); assert.ok(performance.now() - from < 5000, 'one long line of a packed file does not hold the commit up');
    const repo = join(work, 'repo'), script = join(skills, 'game/scripts/secrets.mjs'), git = (...args) => assert.equal(run('git', args, repo).status, 0);
    mkdirSync(repo); git('init', '-q');
    writeFileSync(join(repo, 'good.txt'), 'nothing'); git('add', 'good.txt');
    assert.equal(run('node', [script, '--staged'], repo).status, 0);
    writeFileSync(join(repo, 'bad.txt'), `one\n${key}\n`); git('add', 'bad.txt'); writeFileSync(join(repo, 'bad.txt'), 'clean again'); // the commit still holds it
    const staged = run('node', [script, '--staged'], repo);
    assert.ok(staged.status === 1 && staged.out.includes('bad.txt:2: a key of a service') && !staged.out.includes(key), staged.out + staged.err);
    assert.equal(run('node', [script], repo).status, 0);
    git('rm', '-q', '--cached', '-f', 'bad.txt'); git('init', '-q', 'other'); git('-C', 'other', '-c', 'user.name=a', '-c', 'user.email=a@example.com', 'commit', '-q', '--allow-empty', '-m', 'x'); git('add', 'other');
    assert.equal(run('node', [script, '--staged'], repo).status, 0, 'a repository inside this one is no file');
    for (const name of ['.env', '.dev.vars.preview']) { writeFileSync(join(repo, name), 'A=1'); assert.ok(run('node', [script], repo).out.includes(`${name}: a file that holds keys`), name); }
  },
  'the same rules give one digest, and a changed number is found with its step and its place'() {
    const now = join(work, 'now'), old = join(work, 'old');
    for (const to of [now, old]) cpSync(join(skills, 'game/templates/web'), to, { recursive: true, filter: (f) => !/node_modules|dist|shots/.test(f) });
    cpSync(join(skills, 'game/scripts/same.ts'), join(now, 'tests/same.ts'));
    const compare = () => run('node', ['tests/same.ts', old, '5'], now), rules = join(old, 'src/sim.ts'), same = compare();
    assert.ok(same.status === 0 && /The same in 18000 steps, digest [\da-f]{16}/.test(same.out), same.out + same.err);
    writeFileSync(rules, readFileSync(rules, 'utf8').replace('b.y += fall * 0.8', 'b.y += fall * 0.81'));
    const other = compare();
    assert.ok(other.status === 1 && /DIFFERENT at round 1, step \d+, second [\d.]+: coins\.0\.y: -?[\d.]+ was, -?[\d.]+ is/.test(other.out), other.out + other.err);
  },
  'the loading bar outlives bad lines'() {
    const r = run('node', [join(skills, 'game/templates/web/tests/download.ts')]);
    assert.equal(r.status, 0, r.err);
  },
  'two models share one sheet and keep their colours (only where Blender is installed)'() {
    if (spawnSync('blender', ['--version']).error) return console.log('     no Blender here');
    const blender = (...args) => run('blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', ...args]);
    writeFileSync(join(work, 'make.py'), `
import bpy, os
import numpy as np
def one(name, colour, scale, repeat, alpha=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(2, 0, 0.5))
    o = bpy.context.object; o.scale = scale
    picture = bpy.data.images.new("p", 16, 16); p = np.ones((16, 16, 4), np.float32); p[..., :3] = colour; picture.pixels.foreach_set(p.ravel()); picture.pack()
    for l in o.data.uv_layers.active.data: l.uv = (l.uv[0] * repeat, l.uv[1] * repeat)
    m = bpy.data.materials.new("m"); m.use_nodes = True; n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = picture
    b = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"); m.node_tree.links.new(n.outputs[0], b.inputs["Base Color"]); b.inputs["Alpha"].default_value = alpha
    o.data.materials.append(m)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(name), export_format="GLB")
one("crate.glb", (1, 0, 0), (1, 1, 1), 1); one("barrel.glb", (0, 1, 0), (-0.5, 0.5, 1.5), 3); one("glass.glb", (0, 0, 1), (1, 1, 1), 1, 0.3)`);
    writeFileSync(join(work, 'read.py'), `
import bpy, json, os
import numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath("things.glb"))
seen = {}
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    m = o.data.materials[0]; b = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"); n = b.inputs["Base Color"].links[0].from_node
    while n.type != "TEX_IMAGE": n = next(i.links[0].from_node for i in n.inputs if i.is_linked)
    w, h = n.image.size; p = np.empty(w * h * 4, np.float32); n.image.pixels.foreach_get(p); p = p.reshape(h, w, 4)
    uv = o.data.uv_layers.active.data
    at = [sum((uv[i].uv for i in f.loop_indices), start=uv[0].uv * 0) / f.loop_total for f in o.data.polygons]
    seen[o.name] = {"material": m.name, "size": [round(v, 2) for v in o.dimensions], "colour": [round(float(np.mean([p[int(v * h), int(u * w)][c] for u, v in at])), 1) for c in range(3)], "out": bool(all((o.matrix_world.to_3x3() @ f.normal).dot(o.matrix_world @ f.center - o.matrix_world @ (sum((v.co for v in o.data.vertices), start=f.center * 0) / len(o.data.vertices))) > 0 for f in o.data.polygons))}
print("READ", json.dumps(seen))`);
    assert.equal(blender('make.py').status, 0);
    const script = join(skills, 'assets/scripts/one_sheet.py'), made = blender(script, '--', 'things.glb', 'crate.glb', 'barrel.glb', '--size', '256');
    assert.equal(made.status, 0, made.out.slice(-500) + made.err);
    const report = JSON.parse(made.out.match(/^SHEET (.*)$/m)[1]), read = JSON.parse(blender('read.py').out.match(/^READ (.*)$/m)[1]);
    assert.deepEqual([report.models, report.draws_before, report.materials], [{ crate: 12, barrel: 12 }, 2, 1]);
    assert.deepEqual(read, { crate: { material: 'Sheet', size: [1, 1, 1], colour: [1, 0, 0], out: true }, barrel: { material: 'Sheet', size: [0.5, 0.5, 1.5], colour: [0, 1, 0], out: true } });
    const glass = blender(script, '--', 'more.glb', 'crate.glb', 'glass.glb', '--size', '256');
    assert.ok(glass.status === 1 && /transparent or glows/.test(glass.out + glass.err), 'glass stays a model of its own');
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  if (!name.includes(process.argv[2] ?? '')) continue;
  try { await test(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 900)}`); }
}
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
