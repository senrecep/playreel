// An off-road car on a muddy mountain track. The rules are in sim.ts, the ground in track.ts, and everything you see is made by code.
// ?off= takes a technique away, ?cam= looks from another place: side, front, low, wheel, high, far, people.
import * as THREE from 'three/webgpu';
import { AIR, createAir, createSkyline } from './air.ts';
import { createCar } from './car.ts';
import { createEffects } from './effects.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { createLook, LOOK, off } from './look.ts';
import { createMud } from './mud.ts';
import { createPeople } from './people.ts';
import { use } from './settings.ts';
import { axes, Sim, STEP } from './sim.ts';
import { playCar, playEvent } from './sound.ts';
import { createSpray } from './spray.ts';
import { FINISH, GATE, ground, START } from './track.ts';
import { roadX } from './road.ts';
import { buildWorld } from './world.ts';

const sim = new Sim(Date.now()), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 6000), here = new THREE.Vector3();
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.set(...sim.state.car.at).project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
});
// After the rain: the sun stands higher than at the lake, and the air is clean.
Object.assign(LOOK, { sunElevation: 19, sunAzimuth: 216, sunColor: 0xffdcb4, sunIntensity: 7.6, skyBrightness: 0.36, skyLight: 1.5, exposure: 0.5, bloom: 0.06, shadowDistance: 110, blur: 0.5 });
const look = await createLook(scene, camera);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = look.renderer.onDeviceLost;
look.renderer.onDeviceLost = (info) => { lost.call(look.renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(look.renderer.domElement);

createAir(scene);
const world = buildWorld(scene, look.sunDirection), mud = createMud(scene, world, camera), car = createCar(scene, world.at), spray = createSpray(scene, world.at), wave = createPeople(scene, world.at);
const skyline = createSkyline(look.renderer, scene, [...mud.materials, ...car.materials]);
if (off.has('shadow')) car.body.traverse((o) => { o.castShadow = false; });

// Gates: two poles with a flag each. The next one is orange, the others are pale.
const poles: { s: number; paint: THREE.MeshStandardNodeMaterial }[] = [];
for (let s = START + GATE; s <= FINISH; s += GATE) {
  const paint = new THREE.MeshStandardNodeMaterial({ color: 0xd8d2c4, roughness: 0.7, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const x = roadX(s) + side * 3.5, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.9, 10), paint), flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.3, 6, 6), paint), p = flag.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.sin(p.getX(i) * 9 + p.getY(i) * 2));
    flag.geometry.computeVertexNormals();
    pole.position.set(x, ground(x, -s) + 1.1, -s); flag.position.set(side * 0.27, 0.72, 0); pole.add(flag);
    pole.castShadow = flag.castShadow = true; scene.add(pole);
  }
  poles.push({ s, paint });
}

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 66 : 48;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);
const effects = createEffects(scene, 1, -1e4); // only its shake is used here

/** Other places to look from: metres to the right of the car, up, and behind it, and the point to look at. */
const CAMS: Record<string, [number[], number[]]> = {
  side: [[6.2, 0.7, 0.4], [0, 0, 0]], front: [[2.6, 0.35, -5.6], [0, 0, 0.3]], low: [[-1.9, -0.25, 5.2], [0, -0.1, -2]], wheel: [[2.5, 0.05, 3.3], [0.75, -0.45, 1.1]], high: [[1.5, 6.5, 6.5], [0, -0.5, -2.5]], back: [[1.2, 1.2, -5.5], [0, -0.8, 6]],
};
const cam = testMode ? new URLSearchParams(location.search).get('cam') ?? '' : '', chase = new THREE.Vector3(), aim = new THREE.Vector3(), nose = new THREE.Vector3();
let heading = NaN, wide = 0;
function follow(dt: number): void {
  const { at, speed, turn } = sim.state.car, [, , back] = axes(turn), pace = Math.hypot(speed[0], speed[2]);
  if (cam === 'people' || cam === 'far') {
    const s = cam === 'people' ? -at[2] + 9 : -at[2];
    if (cam === 'people') { camera.position.set(roadX(s) + 1.2, ground(roadX(s) + 1.2, -s) + 1.5, -s); camera.lookAt(roadX(s + 4) - 4.6, ground(roadX(s + 4) - 4.6, -s - 4) + 1.05, -s - 4); }
    else { camera.position.set(at[0] + 9, at[1] + 5, at[2] + 13); camera.lookAt(at[0] - 60, at[1] + 22, at[2] - 200); }
    return;
  }
  if (CAMS[cam]) {
    const [from, to] = CAMS[cam], n = Math.hypot(back[0], back[2]), bx = back[0] / n, bz = back[2] / n, put = (v: THREE.Vector3, [x, y, z]: number[]) => v.set(at[0] + bz * x + bx * z, at[1] + y, at[2] - bx * x + bz * z);
    put(camera.position, from); camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.28); camera.lookAt(put(aim, to));
    return;
  }
  // The camera follows where the car goes more than where it points, and arrives late. In test mode it is always there, so pictures repeat.
  const want = pace > 2.5 && speed[0] * back[0] + speed[2] * back[2] < 0 ? Math.atan2(speed[0] * 0.5 - back[0] * pace * 0.5, speed[2] * 0.5 - back[2] * pace * 0.5) : Math.atan2(-back[0], -back[2]);
  if (Number.isNaN(heading) || testMode || Math.hypot(chase.x - at[0], chase.z - at[2]) > 12) { heading = want; chase.set(...at); wide = pace; }
  heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * (1 - Math.exp(-dt * 3.4));
  chase.x = at[0]; chase.z = at[2]; chase.y += (at[1] - chase.y) * (1 - Math.exp(-dt * 7)); wide += (pace - wide) * (1 - Math.exp(-dt * 2));
  const far = 5.6 + wide * 0.075;
  nose.set(Math.sin(heading), 0, Math.cos(heading));
  camera.position.copy(chase).addScaledVector(nose, -far); camera.position.y += 1.5;
  camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.9);
  camera.lookAt(aim.copy(chase).addScaledVector(nose, 4).setY(chase.y + 0.42));
}

const timer = new THREE.Timer();
let clock = 0, seed = sim.seed, round = 0;
look.renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.max(0, timer.getDelta());
  harness.tick(dt * 1000);
  const { state } = sim;
  if (state.time < round || sim.seed !== seed) { mud.clear(); spray.clear(); heading = NaN; }
  seed = sim.seed; round = state.time;
  const running = harness.clock > clock;
  clock = harness.clock;
  showHud(state);
  playCar(state, running && !testMode);
  // The part of a step that has not been played yet, so the car does not stutter on a screen that is faster than the rules.
  car.drive(state, testMode || !running ? 0 : Math.min(STEP, clock % STEP));
  const s = -state.car.at[2];
  world(s, harness.clock);
  skyline(s);
  follow(dt);
  mud.update(look.renderer, state, sim.marks.splice(0), car.body);
  spray.update(state, clock);
  wave(clock, car.body.position, testMode);
  for (const p of poles) p.paint.color.set(p.s === START + (state.score + 1) * GATE ? 0xf0641e : 0xd8d2c4);
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'bump') effects.kick(0.45);
    if (event === 'splash') effects.kick(0.2);
  }
  effects.update(clock);
  effects.shake(camera, clock, 0.12);
  if (!testMode) look.keepUp(dt);
  look.render();
});
harness.ready({ Look: LOOK, Air: AIR });
