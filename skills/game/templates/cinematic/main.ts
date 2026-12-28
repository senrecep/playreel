// The cinematic view: the same rules as the 2D starter, seen as a ride down a coast road.
import * as THREE from 'three/webgpu';
import { mrt, positionLocal, vec4 } from 'three/tsl';
import { createEffects } from './effects.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { createLook, LOOK } from './look.ts';
import { still } from './picture.ts';
import { HALF, LENGTH, roadX, roadY } from './road.ts';
import { use } from './settings.ts';
import { between, Sim, type Body, type State } from './sim.ts';
import { playEvent, playMusic } from './sound.ts';
import { TUNING as T } from './tuning.ts';
import { buildWorld, stoneGeometry } from './world.ts';

const sim = new Sim(Date.now());
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
const look = await createLook(scene, camera);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = look.renderer.onDeviceLost;
look.renderer.onDeviceLost = (info) => { lost.call(look.renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(look.renderer.domElement);
const world: (s: number, seconds: number) => void = buildWorld(scene, look.sunDirection);

// The rules use pixels. Across the road 960 of them are the lanes, along the road 10 of them are one metre.
const ALONG = 10;
const lane = (x: number) => (x / T.width - 0.5) * 2 * (HALF - 0.4);
const travelled = (t: number) => 20 + (T.rockSpeed * t + (T.rockSpeedPerSecond * t * t) / 2) / ALONG;

const paint = (color: number, roughness = 0.8) => new THREE.MeshStandardNodeMaterial({ color, roughness });
// A stand-in rider in the right size and pose. Replace it with a GLB model.
const rider = new THREE.Group();
{
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, [x, y, z]: number[], [rx, rz]: number[] = [0, 0]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    rider.add(mesh);
  };
  const limb = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 6, 14);
  const jeans = paint(0x34465e), shirt = paint(0xb5442f), skin = paint(0xb98363), shoe = paint(0xe6e0d2);
  add(new THREE.BoxGeometry(0.25, 0.025, 1.05), paint(0x6b4526, 0.5), [0, 0.115, 0]);
  for (const z of [-0.42, 0.42]) for (const x of [-0.11, 0.11]) add(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 14).rotateZ(Math.PI / 2), paint(0xd9a441), [x, 0.036, z]);
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.27, 0.08, 0.1), shoe, [0, 0.165, side * 0.27]);
    add(limb(0.055, 0.3), jeans, [0.05, 0.37, side * 0.25], [side * 0.1, 0.25]);
    add(limb(0.075, 0.28), jeans, [0.04, 0.68, side * 0.16], [side * -0.45, -0.35]);
    add(limb(0.042, 0.42), skin, [-0.02, 1.2, side * 0.42], [side * -1.05, 0]);
  }
  add(limb(0.145, 0.32), shirt, [-0.02, 1.07, 0], [0, -0.16]);
  add(new THREE.SphereGeometry(0.105, 24, 16), skin, [0.03, 1.49, -0.02]);
  add(new THREE.SphereGeometry(0.128, 24, 12, 0, Math.PI * 2, 0, 1.75), paint(0x20262b, 0.35), [0.03, 1.52, -0.02]);
}
scene.add(rider);

function pool(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, 64);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
const rocks = pool(stoneGeometry(), paint(0x7d6b59, 0.95));
const gold = paint(0xffc14d, 0.25);
gold.metalness = 1;
gold.emissive.set(0x6b3d00);
const coins = pool(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 28).rotateX(Math.PI / 2), gold);
for (const { material } of [rocks, coins]) (material as THREE.NodeMaterial).positionNode = still(positionLocal); // one that leaves the list moves all behind it up

const at = new THREE.Object3D();
function place(mesh: THREE.InstancedMesh, { player, time }: State, bodies: Body[], s: number, size: number, lift: number, spin: number): void {
  mesh.count = Math.min(bodies.length, 64);
  for (let i = 0; i < mesh.count; i++) {
    const b = bodies[i], ahead = s + (player.y - b.y) / ALONG;
    at.position.set(roadX(ahead) + lane(b.x), roadY(ahead) + lift, -ahead);
    at.rotation.y = b.id + time * spin;
    at.scale.setScalar(size);
    at.updateMatrix();
    mesh.setMatrixAt(i, at.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 70 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);

// The floor for the shards is far below, because this road goes up and down. They write no motion, or motion blur smears them.
const effects = createEffects(scene, 256, -1e4), here = new THREE.Vector3();
Object.assign(effects.mesh.material, { mrtNode: mrt({ velocity: vec4(0) }) });

const timer = new THREE.Timer();
let lean = 0, follow = lane(sim.state.player.x);
look.renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = timer.getDelta();
  harness.tick(dt * 1000);
  playMusic(harness.clock);
  const state = harness.shown;
  showHud(state);
  // shortcut: after LENGTH metres the road starts again with a cut, long runs need a longer or looping road
  const s = travelled(state.time) % (LENGTH - 200);
  const x = lane(state.player.x);

  // The camera arrives a little later than the rider. In test mode it is always there, so pictures repeat.
  const catchUp = testMode ? 1 : 1 - Math.exp(-dt * 6);
  lean += (THREE.MathUtils.clamp((follow - x) * 0.9, -0.45, 0.45) - lean) * catchUp;
  follow += (x - follow) * catchUp;

  rider.position.set(roadX(s) + x, roadY(s), -s);
  rider.rotation.set(0, -Math.atan2(roadX(s + 1) - roadX(s - 1), 2), lean);
  world(s, harness.clock);
  place(rocks, state, state.rocks, s, 0.32, 0.08, 0);
  place(coins, state, state.coins, s, 1, 0.55, 3);

  camera.position.set(roadX(s - 4.2) + follow * 0.85, roadY(s - 4.2) + 1.7, -s + 4.2);
  camera.lookAt(roadX(s + 12) + follow * 0.5, roadY(s + 12) + 1.2, -s - 12);
  here.copy(rider.position).y += 0.8;
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'coin') { effects.burst(here, harness.clock, { color: 0xffd166 }); effects.kick(0.15); }
    if (event === 'hit') { effects.burst(here, harness.clock, { color: 0xef476f, count: 40, speed: 5, life: 0.9 }); effects.kick(0.7); }
  }
  effects.update(harness.clock);
  effects.shake(camera, harness.clock, 0.15);
  if (!testMode) look.keepUp(dt);
  look.render();
});
harness.ready({ Look: LOOK });
