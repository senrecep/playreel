// The view of the example: a figure, the camera that follow.ts gives, and a plain place in evening light. WebGPU where the browser has it, WebGL 2 otherwise or with ?off=webgpu.
import * as THREE from 'three/webgpu';
import { color, float, mix, normalWorld, positionWorld, rangeFogFactor, smoothstep, vec3, fog } from 'three/tsl';
import { createEffects } from './effects.ts';
import { createFigure } from './figure.ts';
import { solid } from './follow.ts';
import { watchCard } from './card.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { ground, PLACE, poles, roof, steps, walls } from './place.ts';
import { createSize } from './picture.ts';
import { use } from './settings.ts';
import { between, Sim, type GameEvent } from './sim.ts';
import { playEvent, playMusic } from './sound.ts';

const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: (new URLSearchParams(location.search).get('off') ?? '').split(',').includes('webgpu') });
await renderer.init();
watchCard(renderer);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = renderer.onDeviceLost;
renderer.onDeviceLost = (info) => { lost.call(renderer, info); dispatchEvent(new Event('webglcontextlost')); };
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.querySelector('#game')!.append(renderer.domElement);

const sim = new Sim(Date.now());
let harness: ReturnType<typeof createHarness>;
const input = createInput(renderer.domElement, (on) => harness?.pause(on));
harness = createHarness(sim, input.read, () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.08, 300);
const air = color(0xe9c9a0);
scene.backgroundNode = mix(air, color(0x5f8fc0), smoothstep(0, 0.55, normalWorld.y)) as any;
scene.fogNode = fog(air, rangeFogFactor(35, 170));
scene.add(new THREE.HemisphereLight(0x9dbbe0, 0x8a7350, 1.6));
const sun = new THREE.DirectionalLight(0xffdcae, 4.2), SUN = new THREE.Vector3(22, 26, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
scene.add(sun, sun.target);

// Fields of one metre everywhere: without them nobody sees how fast he goes and how high a step is.
const metre = (way: any) => way.floor().mod(2).abs();
const field = mix(float(0.9), float(1.06), metre(positionWorld.x.add(0.01).floor().add(positionWorld.y.add(0.01).floor()).add(positionWorld.z.add(0.01).floor())) as any);
const paint = (tint: any, roughness = 0.9) => Object.assign(new THREE.MeshStandardNodeMaterial({ roughness }), { colorNode: vec3(tint).mul(field) });
// Grass where he can walk, bare stone where it is too steep: the picture tells the rule.
const land = paint(mix(color(0x9a8f80), color(0x7f9150), smoothstep(0.7, 0.78, normalWorld.y) as any));

const floor = new THREE.PlaneGeometry(29, 86, 116, 344).rotateX(-Math.PI / 2).translate(0, 0, -34), spots = floor.attributes.position;
for (let i = 0; i < spots.count; i++) spots.setY(i, ground(spots.getX(i), spots.getZ(i)));
floor.computeVertexNormals();
const still = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
};
still(floor, land);
still(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2).translate(0, -1, -34), land).castShadow = false;
const kinds = [[walls, paint(color(0xd8c6a4))], [[roof], paint(color(0xa85f45))], [steps, paint(color(0xb9b2a6))], [poles, paint(color(0x6b4a30))]] as const;
for (const [boxes, material] of kinds) for (const { a, b } of boxes) {
  still(new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), material);
}

// A lamp on a post, and a beam that shows it from afar. The one that was taken goes dark: a second ball that waits hidden, because warm() makes the shaders of what is in the scene and knows of no material that comes later.
const glass = new THREE.SphereGeometry(0.13, 18, 12), post = new THREE.CylinderGeometry(0.03, 0.04, 1.1, 8).translate(0, 0.55, 0), shaft = new THREE.CylinderGeometry(0.1, 0.1, 9, 10, 1, true).translate(0, 5.7, 0);
const iron = paint(color(0x3a3532)), dark = paint(color(0x4a4640)), bright = new THREE.MeshBasicNodeMaterial({ color: 0xffd98a });
const beam = new THREE.MeshBasicNodeMaterial({ color: 0xffd98a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
const lamps = sim.state.lamps.map(() => {
  const lamp = new THREE.Group(), ball = new THREE.Mesh(glass, bright), burnt = new THREE.Mesh(glass, dark), light = new THREE.Mesh(shaft, beam);
  ball.position.y = burnt.position.y = 1.2;
  lamp.add(still(post, iron), ball, burnt, light);
  scene.add(lamp);
  return { lamp, ball, burnt, light };
});

const man = createFigure(scene, PLACE), effects = createEffects(scene, 256, -1e4), here = new THREE.Vector3(), at = new THREE.Vector3();

const size = createSize(renderer);
function resize(): void {
  size.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 66 : 50; // A phone held upright would see only his back.
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', size.setQuality);

function feedback(event: GameEvent): void {
  playEvent(event);
  if (event === 'land') effects.burst(at.copy(here).setY(here.y - 1), harness.clock, { color: 0xb9ab8a, count: 6, speed: 1.2, size: 0.08, life: 0.35 });
  if (event === 'coin') { effects.burst(here, harness.clock, { color: 0xffd98a }); effects.kick(0.12); }
}

const timer = new THREE.Timer();
function draw(): void {
  const s = harness.shown, { player, eye } = s;
  here.set(player.x, player.y - player.stair + 1, player.z);
  for (const event of sim.events.splice(0)) feedback(event);
  showHud(s);
  man.update(player, solid(eye));
  s.lamps.forEach(({ x, y, z, on }, i) => {
    const { lamp, ball, burnt, light } = lamps[i];
    lamp.position.set(x, y, z);
    burnt.visible = on;
    ball.visible = light.visible = !on;
  });
  // The shadows go along in jumps of 4 m. Moved with every picture, their edges would crawl.
  sun.target.position.set(Math.round(player.x / 4) * 4, 0, Math.round(player.z / 4) * 4);
  sun.position.copy(sun.target.position).add(SUN);
  camera.position.set(...eye.at);
  camera.lookAt(...eye.look);
  effects.update(harness.clock);
  effects.shake(camera, harness.clock, 0.05); // Less than the lens in follow.ts keeps from a wall.
  renderer.render(scene, camera);
}
renderer.setAnimationLoop((now) => {
  input.frame(); // In each picture of the screen, or a short press on a gamepad is lost.
  if (harness.skip(now)) return;
  timer.update(now);
  const dt = Math.max(0, timer.getDelta());
  harness.tick(dt * 1000);
  playMusic(harness.clock);
  draw();
  if (!testMode) size.keepUp(dt);
});
await size.warm(scene, () => renderer.render(scene, camera)); // The first seconds of play should not stop for a shader.
harness.ready();
