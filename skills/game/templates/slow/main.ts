// The view of the night drive: the same rules as the 2D starter. What makes it slow or fast is in world.ts, sparks.ts and files.ts, one switch for each of twelve words.
import * as THREE from 'three/webgpu';
import { uv, vec3, vec4 } from 'three/tsl';
import { createEffects } from './effects.ts';
import { createEngine } from './engine.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { progress } from './loading.ts';
import { createLook, LOOK } from './look.ts';
import { HALF, inTunnel, LENGTH, roadTurn, roadX } from './plan.ts';
import { use } from './settings.ts';
import { between, Sim, type Body, type State } from './sim.ts';
import { context, effects as effectsChannel, music, playEvent } from './sound.ts';
import { createSparks } from './sparks.ts';
import { material } from './surfaces.ts';
import { renderTune } from './tune.ts';
import { TUNING as T } from './tuning.ts';
import { flag, has, number } from './words.ts';
import { buildWorld, makeArt, makeTown, SEED } from './world.ts';

if (import.meta.env.VITE_SLOW) await import('./everything.ts');
const opened = performance.now();
const sim = new Sim(Date.now()), here = new THREE.Vector3();
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.2, 2600);
const look = await createLook(scene, camera), { renderer } = look;
const lost = renderer.onDeviceLost;
renderer.onDeviceLost = (info) => { lost.call(renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(renderer.domElement);

await progress(0.2);
// With all twelve words nothing is loaded. With fewer the town comes as files, which `node tests/files.mjs` writes.
const files = has('seed') ? undefined : await import('./files.ts');
const town = files ? await files.readTown() : makeTown(number('seed', SEED));
await progress(0.5);
const art = files ? await files.readArt() : makeArt();
await progress(0.7);
look.follow(0, 0); // the moon must stand in its place before the cards are photographed
const world = buildWorld(renderer, scene, town, art);

// The car of the player, and the cars in the way.
const hot = (surface: string) => {
  const m = material(surface);
  if (surface === 'tail') m.emissiveNode = vec3(1.5, 0.012, 0.008) as any;
  if (surface === 'head') m.emissiveNode = vec3(5, 4.6, 3.9) as any;
  return m;
};
const hero = new THREE.Group();
for (const [surface, g] of Object.entries(town.kinds.car[0])) {
  const m = hot(surface), mesh = new THREE.Mesh(g, m);
  if (surface === 'paint') m.color.setRGB(0.42, 0.012, 0.01);
  mesh.castShadow = mesh.receiveShadow = surface !== 'shade';
  hero.add(mesh);
}
// Its lamps shine on the road: white in front, and red behind as a glow that needs no light.
const beam = new THREE.SpotLight(0xfff0d8, 900, 70, 0.5, 0.9, 1.6);
beam.position.set(0, 0.75, -2); beam.target.position.set(0, -0.6, -18);
const red = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.6).rotateX(-Math.PI / 2).translate(0, 0.035, 3.6), new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
(red.material as THREE.MeshBasicNodeMaterial).colorNode = vec4(vec3(0.17, 0.004, 0.002).mul(uv().sub(0.5).length().mul(2).smoothstep(1, 0).pow(1.6)), 1) as any;
hero.add(beam, beam.target, red);
scene.add(hero);

const traffic = Object.entries(town.kinds.car[has('levels') ? 1 : 0]).map(([surface, g]) => {
  const mesh = new THREE.InstancedMesh(g, hot(surface), 64);
  if (surface === 'paint') for (let i = 0; i < 64; i++) mesh.setColorAt(i, new THREE.Color().setHSL((i * 0.37) % 1, i % 3 ? 0.08 : 0.6, 0.12 + (i % 5) * 0.08));
  mesh.castShadow = mesh.receiveShadow = surface !== 'shade'; mesh.frustumCulled = false; mesh.count = 0;
  scene.add(mesh);
  return mesh;
});
const gold = new THREE.MeshStandardNodeMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.25, emissive: 0xffa21a, emissiveIntensity: 1.4 });
const coins = new THREE.InstancedMesh(new THREE.TorusGeometry(0.62, 0.09, 12, 40), gold, 64);
coins.frustumCulled = false; coins.count = 0; scene.add(coins);
const effects = createEffects(scene, 128, 0), sparks = createSparks(scene);

// Sound: from maths, or as two recordings.
const engine = has('synth') ? createEngine(context, effectsChannel) : undefined;
let recorded: AudioBufferSourceNode | undefined;
void (async () => {
  const tune = files && !has('synth') ? await context.decodeAudioData(await files.readSound('music')) : await renderTune();
  const play = (buffer: AudioBuffer, to: AudioNode, loud: number) => { const s = new AudioBufferSourceNode(context, { buffer, loop: true }); s.connect(new GainNode(context, { gain: loud })).connect(to); s.start(); return s; };
  play(tune, music, 0.5);
  if (files && !has('synth')) recorded = play(await context.decodeAudioData(await files.readSound('engine')), effectsChannel, 0.3);
})();

// The rules use pixels: 960 of them are the width of the road between the parked cars, and 5 along the road are one metre.
const ALONG = 5, RUN = number('speed', 34), lane = (x: number) => (x / T.width - 0.5) * 2 * (HALF - 3.6);
let start = number('at', 20);
/** Faster than what comes towards you, so the cars in front drive too and you pass them. */
const travelled = (t: number) => 1.35 * (T.rockSpeed * t + (T.rockSpeedPerSecond * t * t) / 2) / ALONG;
const at = new THREE.Object3D();
function place(meshes: THREE.InstancedMesh[], { player, time }: State, bodies: Body[], s: number, size: number, lift: number, spin: number): void {
  const count = Math.min(bodies.length, 64);
  for (let i = 0; i < count; i++) {
    const b = bodies[i], ahead = s + (player.y - b.y) / ALONG;
    at.position.set(roadX(ahead) + lane(b.x), lift, -ahead); at.rotation.y = roadTurn(ahead) + spin * time; at.scale.setScalar(size); at.updateMatrix();
    for (const mesh of meshes) mesh.setMatrixAt(i, at.matrix);
  }
  for (const mesh of meshes) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
}

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 72 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);

const timer = new THREE.Timer(), eye = number('eye', 1.75), back = number('back', 6.2), turn = number('turn', 0), cap = number('cap', 0);
let lean = 0, follow = lane(sim.state.player.x), shown = 0;
function frame(now: number): void {
  // ?cap=30: a game nobody looks at closely need not draw 144 times a second. This is what keeps a laptop cool.
  if (cap && now - shown < 1000 / cap - 2) return;
  shown = now;
  timer.update(now);
  const dt = timer.getDelta();
  harness.tick(dt * 1000);
  const state = harness.shown, run = flag('run') || flag('at');
  showHud(state);
  // ?at=300 begins there, and ?run drives from there with the clock and not with the rules: the same ride for every measurement.
  // shortcut: near the end of the town the road starts again with a cut, a longer game needs a road that closes
  const s = run ? start + (flag('run') ? harness.clock * RUN : 0) : 20 + travelled(state.time) % (LENGTH - 260), x = run ? 0 : lane(state.player.x), speed = run ? RUN : 1.35 * (T.rockSpeed + T.rockSpeedPerSecond * state.time) / ALONG;
  const catchUp = testMode ? 1 : 1 - Math.exp(-dt * 6);
  lean += (THREE.MathUtils.clamp((follow - x) * 0.4, -0.1, 0.1) - lean) * catchUp;
  follow += (x - follow) * catchUp;
  hero.position.set(roadX(s) + x, 0, -s);
  hero.rotation.set(0, roadTurn(s) + lean, 0);
  place(traffic, state, state.rocks, s, 1, 0, 0);
  place([coins], state, state.coins, s, 1, 0.95, 3);

  const from = s - back, look2 = s + 14;
  camera.position.set(roadX(from) + follow * 0.9, eye, -from);
  camera.lookAt(roadX(look2) + follow * 0.6, 1.1, -look2);
  if (turn) camera.rotateOnWorldAxis(camera.up, THREE.MathUtils.degToRad(turn));
  camera.updateMatrixWorld();
  here.copy(hero.position).y += 0.7;
  look.follow(hero.position.x, hero.position.z);
  world.update(camera.position, (innerHeight * renderer.getPixelRatio()) / 1440 * (55 / camera.fov), inTunnel(from));
  // The car hits the ground in the tunnel and where a side street crosses.
  sparks((run || state.phase === 'playing') && (inTunnel(s, -6) || s % 100 < 14), hero.position.x, hero.position.z + 1.9, speed, harness.clock);
  const pull = state.phase === 'playing' ? 0.75 : 0.1;
  engine?.set(state.phase === 'playing' ? 2600 + ((speed * 90) % 3600) : 900, pull);
  if (recorded) recorded.playbackRate.value = state.phase === 'playing' ? 0.75 + ((speed * 90) % 3600) / 3600 : 0.3;
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'coin') { effects.burst(here, harness.clock, { color: 0xffd166 }); effects.kick(0.15); }
    if (event === 'hit') { effects.burst(here, harness.clock, { color: 0xef476f, count: 40, speed: 6, life: 0.9 }); effects.kick(0.8); }
  }
  effects.update(harness.clock);
  effects.shake(camera, harness.clock, 0.15);
  if (!testMode) look.keepUp(dt);
  look.render();
}
await progress(0.9);
// Compile before play: every shader is made here, behind the loading screen, and not in the first curve. ?cold leaves it out.
if (!flag('cold')) for (const s of [40, 300, 600]) {
  camera.position.set(roadX(s), eye, -s); camera.lookAt(roadX(s + 20), 1, -s - 20); camera.updateMatrixWorld();
  // What is not there yet needs its shader too. With a count of 0 nothing would be compiled.
  sparks(true, roadX(s), -s, RUN, 0.1); for (const mesh of [...traffic, coins]) mesh.count = 1;
  look.follow(roadX(s), -s); world.update(camera.position, 1, inTunnel(s)); look.render();
  await progress(0.9 + s / 6000);
}
// The card still works on what the start gave it. Without this line the first seconds of play had a pause of half a second or more. WebGL has no such call.
await (renderer.backend as any).device?.queue.onSubmittedWorkDone();
look.renderer.setAnimationLoop(frame);
harness.ready({ Look: LOOK });
Object.assign(window, testMode ? { __SLOW__: { renderer, scene, seen: world.seen, go: (s: number) => { start = s; }, openMs: performance.now() - opened, write: async () => (await import('./files.ts')).write(),
  /** How bright the walls and the floor are, from 0 to 255: the scene without the lens. */
  shine: async () => { const { shine } = await import('./check.ts'); return shine(renderer, scene, camera); },
  check: async () => { const c = await import('./check.ts'); return { cards: await c.tryCards(renderer), light: await c.tryBake(renderer), towers: await Promise.all(world.cards.map((card) => c.covered(renderer, card.picture, card.views))) }; } } } : {});
