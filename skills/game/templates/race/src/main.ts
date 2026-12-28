// A race on a wet mountain road, and the ten words that made its picture. The rules are in sim.ts, the road in track.ts, and all but the car is made when the page starts.
// ?words=0..10 stops after a word, ?off=a,b takes some away, N and B step through them, ?film=1 shows all. ?cam= looks from another place: side, front, low, wheel, high, back, nose, three, road, away.
import * as THREE from 'three/webgpu';
import { atan, float, mix, normalView, positionWorld, uniform, vec2, vec3, fog as fogOf, cameraPosition, Fn, vec4 } from 'three/tsl';
import { createRoad } from './asphalt.ts';
import { createCars, TEAMS } from './cars.ts';
import { createEffects } from './effects.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { createBounce, createField } from './light.ts';
import { calm, createLook, DAY, LOOK, off } from './look.ts';
import { between, drive, Sim, type State } from './sim.ts';
import { createSky, SKY } from './sky.ts';
import { playCars, playEvent } from './sound.ts';
import { createSpray, SPRAY } from './spray.ts';
import { RAIL, START, heading, onRoad, roadHeight, spot } from './track.ts';
import * as words from './words.ts';
import { use } from './settings.ts';
import { buildWorld } from './world.ts';

const ask = new URLSearchParams(location.search), film = ask.get('film') !== null, { level, shows, built } = words;
const sim = new Sim(Date.now()), scene = new THREE.Scene(), air = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 6000), here = new THREE.Vector3(), keys = createInput();
/** In the film a driver drives, by the same rules as the rivals. */
const read = film ? () => { const { cars } = sim.state; return { ...drive(cars[0], cars, 0.74), start: false, wheel: true }; } : keys;
const harness = createHarness(sim, read, () => {
  const { x, y } = here.set(sim.state.cars[0].x, roadHeight(sim.state.cars[0].s, 0) + 0.5, sim.state.cars[0].z).project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);
// The land brings a light of its own and techniques that this picture does not need: the wet road and the air are made here.
Object.assign(LOOK, DAY);
for (const name of ['mist', 'mirror']) off.add(name);
const look = await createLook(scene, air, camera);
const world = buildWorld(scene, look.sunDirection, 2.2);
world(START, 0); // the first call finds the shadows of the mountains, and light.ts reads them
look.renderer.setClearColor(0, 0);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = look.renderer.onDeviceLost;
look.renderer.onDeviceLost = (info) => { lost.call(look.renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(look.renderer.domElement);

const sky = createSky(look.renderer, world.tile, look.sunDirection);
scene.add(sky.dome);
// The light: its shadow of the mountains comes with the word for it, and the clouds throw theirs.
const sun = look.sun as any, bright = new THREE.Color();
sun.castShadow = built('shadow');
const clear = (p: any) => mix(float(1), world.sunlit(p), level('shadow')).mul(sky.shadow(p)) as any;
sun.colorNode = uniform(bright).onRenderUpdate(() => bright.copy(sun.color).multiplyScalar(sun.intensity) as any).mul(clear(positionWorld));
const eye = positionWorld.sub(cameraPosition) as any, way = eye.length();
const haze = mix(uniform(SKY.haze).onRenderUpdate(() => SKY.haze), uniform(SKY.hazeRain).onRenderUpdate(() => SKY.hazeRain).mul(positionWorld.y.smoothstep(140, 480).mul(4).add(1)), sky.rain).mul(sky.body) as any; // the tops stand in the rain cloud
// In the rain the haze has the colour of the sky right behind, or mountains stand in it as pale shapes that are brighter than the clouds.
const past = vec3(eye.x, eye.y.abs().add(way.mul((sky.rain as any).oneMinus().mul(0.03))), eye.z).normalize();
scene.fogNode = fogOf(mix((sky.air as any)(past).mul(0.7) as any, sky.seen(past, mix(float(6), float(2.5), sky.rain)).rgb, sky.rain.mul(0.8).add(0.2) as any) as any, way.mul(haze).negate().exp().oneMinus() as any);

// The land before its words: a green sheet, then bare shapes, then rock and grass, then bumps.
const earth = world.terrain.material as any, plain = vec3(0.12, 0.17, 0.05) as any;
earth.colorNode = mix(plain, earth.colorNode, level('pbr')).mul(mix(float(1), float(0.62), sky.rain)); earth.roughnessNode = mix(earth.roughnessNode, float(0.62), sky.rain); earth.normalNode = mix(normalView, earth.normalNode, level('normal')).normalize();
// The needles of an evening are too yellow for noon, and in the rain they are dark.
for (const m of new Set(world.woods.map((o: any) => o.material))) {
  const noon = mix(vec3(0.44, 0.44, 0.62), vec3(0.34, 0.42, 0.5), sky.rain);
  m.colorNode = m.colorNode.mul(vec4(noon, 1));
  if (m.thicknessColorNode) m.thicknessColorNode = m.thicknessColorNode.mul(noon).mul(0.7); // light through a needle too, or it glows like a lime
}
const lake = world.water.material as THREE.MeshBasicNodeMaterial, own = lake.colorNode as any;
lake.lights = false;
lake.colorNode = Fn(() => { const wave = world.at(positionWorld.xz, 37).gb.sub(0.5).mul(0.06) as any, e = eye.normalize(); return vec4(mix(own.rgb as any, sky.seen(vec3(e.x.add(wave.x), e.y.abs().add(wave.y.abs()), e.z).normalize(), 2).rgb.mul(0.75) as any, 0.8) as any, 1); })() as any;

const field = createField(TEAMS.map((t) => new THREE.Color(t.main)));
createBounce(scene, world.map, look.sunDirection, field, clear);
const road = createRoad(scene, world.at, world.pebbles), cars = await createCars(scene, field, world.at);
const spray = built('particles') ? createSpray(air, sky, field, world.at, look.depth) : undefined;

// What everything mirrors: the sky, the dark line of the forest that every bonnet shows, and a grey ground. The same picture is drawn over, so no shader is made again.
const pmrem = new THREE.PMREMGenerator(look.renderer), dome = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }));
(ball.material as THREE.MeshBasicNodeMaterial).colorNode = Fn(() => {
  const d = positionWorld.normalize(), low = sky.seen(vec3(d.x, 0.1, d.z).normalize(), 6).rgb.toVar(), around_ = atan(d.x, d.z).div(6.2832);
  const line = world.at(vec2(around_.mul(4), 0.3), 1).a.mul(0.24).add(world.at(vec2(around_.mul(23), 0.7), 1).a.mul(0.05)).add(0.02), woods = mix(low.mul(0.3), low.mul(vec3(0.1, 0.13, 0.07)), level('instancing'));
  return vec4(mix(low.mul(0.22), mix(woods, sky.seen(d, 2).rgb, d.y.smoothstep(line, line.add(0.02))), d.y.smoothstep(-0.02, 0.01)) as any, 1);
 })() as any;
dome.add(ball);
let around: THREE.RenderTarget | null = null;
const mirror = () => { around = pmrem.fromScene(dome, 0, 0.1, 200, { renderTarget: around } as any); scene.environment = around.texture; };
if (film) { words.go(0); words.fade(0, true); }
sky.update(0, true); mirror();

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 68 : 50;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);
const effects = createEffects(scene as any, 1, -1e4); // only its shake is used here
addEventListener('keydown', (e) => { if (!e.repeat && (e.code === 'KeyN' || e.code === 'KeyB')) words.go(words.step + (e.code === 'KeyN' ? 1 : -1)); });

/** Other places to look from: metres to the right of the car, up from the road and behind it, and the point to look at. */
const CAMS: Record<string, [number[], number[]]> = {
  side: [[-4.2, 0.85, 0.5], [0, 0.42, 0]], front: [[2.7, 0.7, -5.4], [0, 0.45, 0.4]], low: [[-1.6, 0.32, 4.6], [0.2, 0.6, -3]], wheel: [[2.2, 0.5, 2.9], [0.7, 0.35, 0.9]], high: [[2, 9, 11], [0, 0, -8]], back: [[1.4, 1.5, -6], [0, 0.6, 8]], nose: [[0, 1.12, -0.9], [0, 1.0, -20]], three: [[-3.4, 1.15, 5.2], [0.3, 0.55, -1.2]], away: [[-1.05, 1, 1.4], [-2.4, 0, 1.4]],
};
const cam = ask.get('cam') ?? '', chase = new THREE.Vector3(), aim = new THREE.Vector3(), nose = new THREE.Vector3(), nearby = new THREE.Vector4();
let turn = NaN, wide = 0;
function follow({ cars: [car] }: State, dt: number, clock: number): void {
  const { x, y, z } = cars.place(car, nearby), h = heading(car.s);
  const at = (v: THREE.Vector3, [right, up, back]: number[], a: number) => v.set(x + Math.cos(a) * right - Math.sin(a) * back, y + up, z + Math.sin(a) * right + Math.cos(a) * back);
  if (cam === 'road') { const [px, pz] = spot(car.s + 26, -4.2); camera.position.set(px, roadHeight(car.s + 26, 4) + 0.75, pz); camera.lookAt(x, y + 0.6, z); return; }
  if (CAMS[cam]) {
    at(camera.position, CAMS[cam][0], car.turn); camera.position.y = Math.max(camera.position.y, roadHeight(car.s, 5) + 0.25); camera.lookAt(at(aim, CAMS[cam][1], car.turn));
    return;
  }
  // It follows the road more than the nose, and arrives late. In test mode it is always there, so pictures repeat.
  const want = h + (car.turn - h) * (calm ? 0 : 0.35);
  if (Number.isNaN(turn) || testMode || chase.distanceTo(aim.set(x, y, z)) > 12) { turn = want; chase.y = y; wide = car.u; }
  turn += (want - turn) * (1 - Math.exp(-dt * 5)); chase.set(x, chase.y + (y - chase.y) * (1 - Math.exp(-dt * 10)), z); wide += (car.u - wide) * (1 - Math.exp(-dt * 2.2));
  // The film goes slowly from one side of the car to the other.
  const swing = film && !calm ? 0.36 * Math.sin(clock * 0.28 - 0.9) : 0, far = 5.7 + wide * 0.022, up = 1.62 + (film ? 0.35 : 0);
  const a = turn + swing;
  camera.position.set(x - Math.sin(a) * far, chase.y + up, z + Math.cos(a) * far);
  // A car that hugs a rail must not push the camera behind it.
  const [s, d] = onRoad(camera.position.x, camera.position.z);
  if (Math.abs(d) > RAIL - 0.7) [camera.position.x, camera.position.z] = spot(s, Math.sign(d) * (RAIL - 0.7));
  camera.lookAt(nose.set(x + Math.sin(turn) * 7, chase.y + 0.78, z - Math.cos(turn) * 7));
}

const timer = new THREE.Timer();
let clock = 0, seed = sim.seed, round = 0, drawn = -1;
const tick = (now: number) => {
  if (harness.skip(now)) return;
  timer.update(now);
  const dt = Math.max(0, timer.getDelta());
  harness.tick(dt * 1000);
  if (film && harness.clock && sim.state.phase === 'ready') sim.scenario('at-420'); // it begins in the middle of the field, and not behind the loading screen: what plays there is taken for a saved round and waits in the menu
  const state = harness.shown, passed = harness.clock - clock, running = passed > 0;
  clock = harness.clock;
  if (state.time < round || sim.seed !== seed) { spray?.clear(); turn = NaN; }
  seed = sim.seed; round = state.time;
  if (film) words.go(Math.floor(clock / 2));
  words.fade(testMode ? passed : dt, testMode && !film && !passed);
  look.relight();
  showHud(state, film);
  playCars(state, (level('ssr') as any).value, running && !testMode);
  const { s } = state.cars[0];
  world(s, clock);
  for (const o of [...world.woods, ...world.meadow]) o.visible = shows('instancing');
  world.terrain.visible = world.water.visible = shows('blender');
  field.set(state.cars, cars.place);
  follow(state, testMode ? passed : dt, clock);
  cars.update(state, testMode ? passed : dt, clock, camera.position);
  sky.dome.position.copy(camera.position);
  if (sky.update(clock, testMode && !film && clock !== drawn, passed) || drawn < 0) mirror();
  drawn = clock;
  road.update(state.lamps, clock);
  spray?.update(state, clock, passed, camera);
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'touch') effects.kick(0.3);
    if (event === 'rail') effects.kick(0.5);
  }
  effects.update(clock);
  effects.shake(camera, clock, 0.1);
  if (!testMode) look.keepUp(dt);
  look.render();
};
look.renderer.setAnimationLoop(tick);
await look.warm(scene, look.render);
harness.ready({ Look: LOOK, Sky: SKY, Spray: SPRAY });
