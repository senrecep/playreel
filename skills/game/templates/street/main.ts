// The view: the same rules as the 2D starter, seen as a courier who rides through a wet street at night.
import * as THREE from 'three/webgpu';
import { positionLocal, positionWorld, uv, varying, vec3, velocity } from 'three/tsl';
import { createEffects } from './effects.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { createHero } from './hero.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { clock, inAir, lightAt } from './lights.ts';
import { createLook, LOOK, off } from './look.ts';
import { still } from './picture.ts';
import { createRain } from './rain.ts';
import { HALF, KERB, LENGTH, roadX } from './road.ts';
import { use } from './settings.ts';
import { between, Sim, type Body, type State } from './sim.ts';
import { playEvent, playMusic } from './sound.ts';
import { TUNING as T } from './tuning.ts';
import { buildWorld } from './world.ts';

const sim = new Sim(Date.now());
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);
// `scene` is all that is solid. `air` is all that is see-through: rain, flames, spray, shards. look.ts says why they are apart.
const scene = new THREE.Scene(), air = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
const look = await createLook(scene, air, camera, clock);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = look.renderer.onDeviceLost;
look.renderer.onDeviceLost = (info) => { lost.call(look.renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(look.renderer.domElement);
const world = buildWorld(scene, look.renderer), surroundings = world.reflect();
world.paints.metal.envMap = world.paints.wood.envMap = world.paints.glass.envMap = surroundings;
world.paints.glass.envMapIntensity = 4; // a dark window shows the street and not the room
const rider = createHero(scene, air, surroundings, look.depth);

// The rules use pixels. Across the road 960 of them are the lanes, along the road 10 of them are one metre.
const ALONG = 10;
const lane = (x: number) => (x / T.width - 0.5) * 2 * (HALF - 0.8);
const travelled = (t: number) => 20 + (T.rockSpeed * t + (T.rockSpeedPerSecond * t * t) / 2) / ALONG;

function pool(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, 64);
  mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
}
// What to dodge: a roadwork drum with white bands and a lamp. What to catch: a ring of light.
const drum = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, envMap: surroundings });
{
  const y = uv().y, band = y.mul(5).fract().step(0.5).mul(y.smoothstep(0.1, 0.12)).mul(y.smoothstep(0.84, 0.86).oneMinus());
  drum.colorNode = vec3(0.7, 0.14, 0.03).mul(band.oneMinus()).add(vec3(0.8, 0.78, 0.72).mul(band)) as any; drum.emissiveNode = vec3(0.2, 0.2, 0.19).mul(band).mul(0.25);
}
const drums = pool(new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.36, 0.06], [0.29, 0.1], [0.27, 0.45], [0.25, 0.9], [0.18, 0.97], [0, 0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 28), drum);
const amber = new THREE.MeshBasicNodeMaterial(); amber.colorNode = vec3(13, 5.2, 0.6);
const blinkers = pool(new THREE.SphereGeometry(0.075, 14, 10).translate(0, 1.05, 0), amber);
const ringLight = new THREE.MeshBasicNodeMaterial(); ringLight.colorNode = vec3(5.5, 3.6, 1.1);
const rings = pool(new THREE.TorusGeometry(0.33, 0.035, 12, 48), ringLight);
for (const { material } of [drums, blinkers, rings]) (material as THREE.NodeMaterial).positionNode = still(positionLocal); // one that leaves the list moves all behind it up

const at = new THREE.Object3D();
const under = new THREE.Matrix4().makeTranslation(0, -50, 0);
function place(mesh: THREE.InstancedMesh, { player, time }: State, bodies: Body[], s: number, lift: number, spin: number): void {
  const many = Math.min(bodies.length, 64);
  mesh.count = Math.max(many, 1); mesh.setMatrixAt(0, under); // one below the road, so its shader is ready before the first one comes
  for (let i = 0; i < many; i++) {
    const b = bodies[i], ahead = s + (player.y - b.y) / ALONG;
    at.position.set(roadX(ahead) + lane(b.x), lift, -ahead);
    at.rotation.y = b.id + time * spin;
    at.updateMatrix(); mesh.setMatrixAt(i, at.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 74 : 58;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);

const see = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false } as const;
const effects = createEffects(air, 256, 0), here = new THREE.Vector3();
// Rain from the shared part, in light of this street: a drop is bright near a lamp and gone in the dark.
const rain = createRain(air, { most: 6000, size: 16, wind: { x: 1.4, z: 0.6 }, stop: (x, z) => (Math.abs(x - roadX(-z)) > HALF ? KERB : 0) });
const drop = new THREE.MeshBasicNodeMaterial(see); drop.colorNode = (varying(lightAt(positionWorld)) as any).mul(inAir(look.depth)).mul(0.55) as any;
for (const mesh of [rain.streaks, rain.splashes]) mesh.material = drop as any;
if (off.has('rain')) rain.streaks.visible = rain.splashes.visible = false;

const timer = new THREE.Timer();
let past = 0, lean = 0, follow = lane(sim.state.player.x), before = follow;
look.renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.max(0, timer.getDelta()); // the first picture can carry a time from before the shaders compiled, and the rules would wait for that long
  harness.tick(dt * 1000);
  playMusic(harness.clock);
  clock.value = harness.clock;
  const state = harness.shown;
  showHud(state);
  const s = travelled(state.time) % LENGTH, x = lane(state.player.x), speed = state.phase === 'playing' ? (T.rockSpeed + T.rockSpeedPerSecond * state.time) / ALONG : 0;

  if (s < past - LENGTH / 2) {
    // The ring is closed and the numbers start again. Everything looks the same there, so smoothing and shutter are told that the last picture was taken there too.
    for (const o of [camera, rider.group]) { o.position.z += LENGTH; o.updateMatrixWorld(); }
    velocity.update({ frameId: -1, camera, object: camera } as any); rider.group.traverse((object) => { velocity.updateAfter({ object } as any); });
  }
  past = s;
  // The camera arrives a little later than the sled. In test mode it is always there, so pictures repeat.
  const catchUp = testMode ? 1 : 1 - Math.exp(-dt * 6);
  const bend = Math.atan2(roadX(s + 1) - roadX(s - 1), 2);
  lean += (THREE.MathUtils.clamp((x - follow) * 0.55 + bend * 0.25, -0.5, 0.5) - lean) * catchUp;
  follow += (x - follow) * catchUp;

  // It floats: slow swings of a few centimetres, a nose that lifts with speed, and a lean into the curve.
  const t = harness.clock;
  rider.group.position.set(roadX(s) + x, 0.05 + 0.035 * Math.sin(t * 2.1) + 0.012 * Math.sin(t * 5.3), -s);
  rider.group.rotation.set(0.02 * Math.sin(t * 1.7) + speed * 0.0012, -bend, -lean + 0.015 * Math.sin(t * 1.3), 'YXZ');
  rider.update(speed, Math.min(1, speed / 26) * 0.7 + Math.min(0.3, Math.abs(x - before) * 2));
  before = x;
  world.update(s, camera.position);
  place(drums, state, state.rocks, s, 0, 0); place(blinkers, state, state.rocks, s, 0, 0);
  place(rings, state, state.coins, s, 0.95, 3);

  camera.position.set(roadX(s - 4.4) + follow * 0.8, 1.95, -s + 4.4);
  camera.lookAt(roadX(s + 11) + follow * 0.45, 1.35, -s - 11);
  here.copy(rider.group.position).y += 1;
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'coin') { effects.burst(here, t, { color: 0xffc860 }); effects.kick(0.12); }
    if (event === 'hit') { effects.burst(here, t, { color: 0xff8a30, count: 40, speed: 5, life: 0.9 }); effects.kick(0.7); }
  }
  effects.update(t);
  effects.shake(camera, t, 0.12);
  camera.updateMatrixWorld();
  rain.update(camera, t, 0.8);
  if (!testMode) look.keepUp(dt);
  look.render();
});
for (let i = 0; i < 4; i++) await look.settled(); // behind the loading screen, or the game starts and then stands still
harness.ready({ Look: LOOK });
