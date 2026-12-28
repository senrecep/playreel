// A small game as somebody makes it on a weekend: drive the van with the arrow keys and collect the ten parcels.
import * as THREE from 'three';
import { dress } from './look.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 200 });
scene.add(sun, sun.target, new THREE.AmbientLight(0xffffff, 1.2));

const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
const MATERIAL = { grass: paint(0x55a044), road: paint(0x666666), line: paint(0xffffff), wall: paint(0xe8d8b8), brick: paint(0xb5654a), roof: paint(0x9c4030), door: paint(0x5a3a22), glass: paint(0x88bbdd),
  trunk: paint(0x7a5230), leaves: paint(0x2f7d32), van: paint(0xe03a2a), white: paint(0xf4f4f4), tyre: paint(0x222222), parcel: paint(0xd9a05b) };
const add = (geometry, material, x, y, z, parent = scene) => {
  const mesh = new THREE.Mesh(geometry, MATERIAL[material]);
  mesh.position.set(x, y, z); mesh.name = material; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
};
const box = (material, w, h, d, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

// The village: one road, eight houses, sixty trees
box('grass', 400, 1, 400, 0, -0.55, 0);
box('road', 8, 0.1, 400, 0, -0.05, 0);
for (let z = -195; z < 200; z += 8) box('line', 0.2, 0.02, 3, 0, 0.01, z);
const HOUSES = [[-13, 14], [14, 4], [-14, -10], [13, -20], [-13, -36], [14, -46], [-14, -62], [13, -72]];
HOUSES.forEach(([x, z], i) => {
  const house = new THREE.Group(), side = -Math.sign(x);
  house.position.set(x, 0, z); scene.add(house);
  box(i % 2 ? 'brick' : 'wall', 8, 5, 10, 0, 2.5, 0, house);
  const roof = add(new THREE.CylinderGeometry(5.4, 5.4, 11, 3, 1).rotateX(-Math.PI / 2).scale(1, 0.62, 1), 'roof', 0, 6.65, 0, house);
  roof.geometry.computeVertexNormals();
  box('brick', 1, 2.6, 1, -side * 1.6, 8.6, 2.5, house);
  box('door', 0.1, 2.2, 1.2, side * 4.02, 1.1, 0, house);
  for (const at of [-3, 3]) { box('white', 0.1, 1.7, 1.9, side * 4.02, 2.6, at, house); box('glass', 0.1, 1.4, 1.6, side * 4.06, 2.6, at, house); }
});
const near = (list, x, z, far) => list.some(([a, b]) => Math.hypot(a - x, b - z) < far);
const TREES = [];
for (let i = 1; TREES.length < 60; i++) {
  const x = Math.sin(i * 12.9) * 60, z = Math.sin(i * 78.2) * 75 - 35;
  if (Math.abs(x) > 8 && !near(HOUSES, x, z, 9) && !near(TREES, x, z, 5)) TREES.push([x, z, 0.8 + 0.4 * Math.abs(Math.sin(i))]);
}
for (const [x, z, size] of TREES) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z); tree.scale.setScalar(size); scene.add(tree);
  add(new THREE.CylinderGeometry(0.3, 0.4, 2), 'trunk', 0, 1, 0, tree);
  add(new THREE.ConeGeometry(2.4, 4.5, 12), 'leaves', 0, 3.8, 0, tree); add(new THREE.ConeGeometry(1.8, 3.8, 12), 'leaves', 0, 6.2, 0, tree);
}

const van = new THREE.Group();
scene.add(van);
box('van', 2, 1.5, 3, 0, 1.45, 0.7, van); box('van', 2, 0.8, 1.6, 0, 1.1, -1.5, van); box('glass', 1.8, 0.7, 1.1, 0, 1.75, -1.2, van);
box('white', 2.02, 0.35, 3.02, 0, 1.5, 0.7, van); box('white', 0.4, 0.2, 0.1, -0.7, 1, -2.3, van); box('white', 0.4, 0.2, 0.1, 0.7, 1, -2.3, van);
for (const x of [-1, 1]) for (const z of [-1.5, 1.4]) add(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 20).rotateZ(Math.PI / 2), 'tyre', x, 0.45, z, van);
const parcels = Array.from({ length: 10 }, (_, i) => box('parcel', 0.9, 0.7, 0.9, i % 2 ? 2.2 : -2.2, 0.5, 16 - i * 10));

// The rules
const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code));
let speed = 0, time = 0;
function start() { speed = time = 0; van.position.set(2, 0, 30); van.rotation.y = 0; for (const p of parcels) p.visible = true; }
function step(dt) {
  if (parcels.some((p) => p.visible)) time += dt;
  const push = keys.has('ArrowUp') - keys.has('ArrowDown'), turn = keys.has('ArrowLeft') - keys.has('ArrowRight');
  const most = Math.abs(van.position.x) < 4 ? 16 : 7;   // slow on the grass
  speed += (push * most - speed) * Math.min(1, dt * 1.5);
  van.rotation.y += turn * dt * 1.4 * Math.min(1, speed / 5);
  const { x, z } = van.position;
  van.translateZ(-speed * dt);
  if (HOUSES.some(([a, b]) => Math.abs(van.position.x - a) < 5.2 && Math.abs(van.position.z - b) < 6.5)) { van.position.set(x, 0, z); speed = 0; }
  for (const p of parcels) if (p.position.distanceTo(van.position) < 2) p.visible = false;
}

function draw() {
  camera.position.set(-Math.sin(van.rotation.y - 0.35) * -9, 3.6, Math.cos(van.rotation.y - 0.35) * 9).add(van.position);
  camera.lookAt(van.position.x - Math.sin(van.rotation.y) * 4, 1.6, van.position.z - Math.cos(van.rotation.y) * 4);
  sun.target.position.copy(van.position); sun.position.set(-30, 50, 20).add(van.position);
  hud.textContent = `Parcels ${parcels.filter((p) => !p.visible).length} / 10   ${time.toFixed(1)} s`;
  if (look) look.render(test ? time : performance.now() / 1000); else renderer.render(scene, camera);
}
function size() {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  look?.size();
}
const hud = document.getElementById('hud'), query = new URLSearchParams(location.search);
const look = query.has('plain') ? null : dress({ renderer, scene, camera, sun, van, parcels, TREES, MATERIAL, off: new Set((query.get('off') ?? '').split(',')) });
addEventListener('resize', size); size(); start();
const test = query.has('test');
let was = 0;
function loop(now) {
  if (!test) step(Math.min(0.05, (now - was) / 1000));
  was = now; draw(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// The hook of references/existing-game.md
let left = 0;
if (test) window.__GAME__ = {
  ready: true, seed: start, state: () => ({ x: van.position.x, z: van.position.z, time }), audit: () => [],
  async advance(ms) {
    for (left += ms / 1000; left >= 1 / 60; left -= 1 / 60) step(1 / 60);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  },
  scenario() {},
};
