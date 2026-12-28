import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createEffects, createTrail } from './effects.ts';
import { createHarness, hidden } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { settings, use } from './settings.ts';
import { between, Sim, type GameEvent } from './sim.ts';
import { playEvent, playMusic } from './sound.ts';
import { TUNING as T } from './tuning.ts';

const sim = new Sim(Date.now());
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping;
document.querySelector('#game')!.append(renderer.domElement);

// 1 unit = 1 m, Y up. The rules use pixels, so the view divides by SCALE.
const SCALE = 60;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10131c);
// Metal shows what is around it. Without surroundings it is black.
const surroundings = new THREE.PMREMGenerator(renderer);
scene.environment = surroundings.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
surroundings.dispose();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 9, 11);
camera.lookAt(0, 0, 1);

const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(4, 10, 6);
sun.castShadow = true;
sun.shadow.camera.left = -10; sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
scene.add(sun);

const floor = new THREE.Mesh(new THREE.BoxGeometry(T.width / SCALE, 0.4, T.height / SCALE), new THREE.MeshStandardMaterial({ color: 0x2a3042 }));
floor.position.y = -0.2;
floor.receiveShadow = true;
scene.add(floor);

function pool(geometry: THREE.BufferGeometry, color: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), 64);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
const rocks = pool(new THREE.IcosahedronGeometry(T.rockRadius / SCALE), 0x8892a6);
const coins = pool(new THREE.CylinderGeometry(T.coinRadius / SCALE, T.coinRadius / SCALE, 0.12), 0xffd166);
const player = pool(new THREE.SphereGeometry(T.playerRadius / SCALE), 0x4cc9f0);

const at = new THREE.Matrix4();
function place(mesh: THREE.InstancedMesh, bodies: { x: number; y: number }[], radius: number): void {
  mesh.count = Math.min(bodies.length, 64);
  for (let i = 0; i < mesh.count; i++) {
    mesh.setMatrixAt(i, at.makeTranslation((bodies[i].x - T.width / 2) / SCALE, radius / SCALE, (bodies[i].y - T.height / 2) / SCALE));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function resize(): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, { low: 0.75, medium: 1.25, high: 2 }[settings.quality]));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  // Below 3:2 keep the horizontal view constant, so narrow screens still show the whole floor.
  const half = Math.tan(THREE.MathUtils.degToRad(25)) * Math.max(1, 1.6 / camera.aspect);
  camera.fov = THREE.MathUtils.radToDeg(Math.atan(half)) * 2;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
use('quality', resize);

const home = camera.position.clone();
const effects = createEffects(scene), trail = createTrail(scene, 0x4cc9f0), here = new THREE.Vector3();
function feedback(event: GameEvent): void {
  playEvent(event);
  if (event === 'start') trail.reset();
  if (event === 'coin') { effects.burst(here, harness.clock, { color: 0xffd166 }); effects.kick(0.15); }
  if (event === 'hit') { effects.burst(here, harness.clock, { color: 0xef476f, count: 40, speed: 7, life: 0.9 }); effects.kick(0.7); }
}

// The first seconds of play should not stop for a shader. What you add to the scene goes above this line, also what is still out of view.
await renderer.compileAsync(scene, camera);
renderer.render(scene, camera); // compileAsync leaves out the shader of the shadows.
const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  if (harness.skip(now)) return;
  timer.update(now);
  harness.tick(timer.getDelta() * 1000);
  playMusic(harness.clock);
  const s = harness.shown;
  here.set((s.player.x - T.width / 2) / SCALE, T.playerRadius / SCALE, (s.player.y - T.height / 2) / SCALE);
  for (const event of sim.events.splice(0)) feedback(event);
  showHud(s);
  place(rocks, s.rocks, T.rockRadius);
  place(coins, s.coins, T.coinRadius);
  place(player, [s.player], T.playerRadius);
  camera.position.copy(home);
  effects.update(harness.clock);
  trail.update(here, camera, harness.clock);
  effects.shake(camera, harness.clock);
  renderer.render(scene, camera);
});
harness.ready();
