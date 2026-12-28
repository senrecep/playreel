// The starting stretch: one road above the sea. Shapes and surfaces come from functions, so there is nothing to download.
// Replace this file for another place, and keep the pattern: a height function, one ring of grass, shared materials.
import * as THREE from 'three/webgpu';
import {
  attribute, bumpMap, cameraPosition, color, float, hash, instanceIndex, mix, mx_fractal_noise_float, mx_noise_float, mx_noise_vec3,
  normalWorld, positionLocal, positionWorld, sin, time, transformNormalToView, uniform, uv, vec2, vec3,
} from 'three/tsl';
import { still } from './picture.ts';
import { makeRng } from './rng.ts';
import { HALF, LENGTH, roadX, roadY } from './road.ts';

const wave = (x: number, y: number) => Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2) * Math.cos(y * 0.09 + Math.sin(x * 0.05) * 2);
/** Ground height at distance s along the road and offset d from its middle (d > 0 is the hill side). */
export function groundY(s: number, d: number): number {
  const a = Math.abs(d), out = Math.max(0, a - HALF - 1.2);
  const bumps = (wave(d + s * 0.3, s) * 1.4 + wave(d * 2.7, s * 2.3) * 0.5) * Math.min(1, out / 8);
  const ease = Math.min(1, out / 12);
  const side = d > 0 ? out * 0.42 * ease + 9 * (1 - Math.exp(-out / 40)) : -out * 0.5 * ease - 10 * (1 - Math.exp(-out / 30));
  return roadY(s) + side + bumps - (a > HALF ? 0.06 : 0.04);
}

function strip(offsets: number[], step: number, y: (s: number, d: number) => number): THREE.BufferGeometry {
  const rows = Math.round((LENGTH + 200) / step) + 1, cols = offsets.length;
  const pos: number[] = [], uvs: number[] = [], index: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const s = r * step - 60, d = offsets[c];
    pos.push(roadX(s) + d, y(s, d), -s); uvs.push(d, s);
    if (r && c) { const i = r * cols + c; index.push(i - cols - 1, i - cols, i - 1, i - 1, i - cols, i); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** Returns a function to call every frame with the distance travelled: it keeps the grass around the camera. */
export function buildWorld(scene: THREE.Scene, sunDirection: THREE.Vector3): (s: number) => void {
  const random = makeRng(7);
  // Asphalt: grain, worn tyre tracks, a dashed middle line and an edge line, all from the UV in metres.
  const asphalt = new THREE.MeshStandardNodeMaterial();
  {
    const d = uv().x, s = uv().y, p = uv();
    const grain = mx_noise_float(p.mul(38)).mul(0.5).add(0.5), patch = mx_fractal_noise_float(p.mul(0.35), 3).mul(0.5).add(0.5);
    const track = d.abs().sub(1.75).abs().smoothstep(0.75, 0.1);
    const base = mix(color(0x2b2a2b), color(0x55504c), patch.mul(0.6).add(grain.mul(0.4))).mul(track.mul(0.22).oneMinus());
    const worn = mx_noise_float(p.mul(9)).smoothstep(-0.5, 0.1);
    const dash = d.abs().smoothstep(0.075, 0.055).mul(s.div(9).fract().smoothstep(0.36, 0.34));
    const edge = d.abs().sub(HALF - 0.35).abs().smoothstep(0.06, 0.045);
    const paint = dash.add(edge).clamp(0, 1).mul(worn.mul(0.7).add(0.3));
    asphalt.colorNode = mix(base, color(0xd9cfb8), paint);
    asphalt.roughnessNode = mix(float(0.62), float(0.85), grain).sub(track.mul(0.14));
    asphalt.normalNode = bumpMap(mx_noise_float(p.mul(38)), 0.35 as any);
  }
  const road = new THREE.Mesh(strip([-HALF, -1.8, 0, 1.8, HALF], 2, (s) => roadY(s)), asphalt);
  road.receiveShadow = true;

  const earth = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  {
    const p = positionWorld.xz, patch = mx_fractal_noise_float(p.mul(0.05), 4).mul(0.5).add(0.5), fine = mx_fractal_noise_float(p.mul(1.7), 3).mul(0.5).add(0.5);
    const grass = mix(color(0x5a4d22), color(0x8a7436), patch).mul(fine.mul(0.5).add(0.7));
    const rock = mix(color(0x5b4a3c), color(0x8d7862), fine);
    const gravel = mix(color(0x6d5f50), color(0x9b8a74), fine);
    const steep = normalWorld.y.smoothstep(0.86, 0.7), verge = uv().x.abs().sub(HALF).smoothstep(1.6, 0.6);
    earth.colorNode = mix(mix(grass, rock, steep), gravel, verge);
  }
  const offsets: number[] = [];
  for (const side of [-1, 1]) for (const a of [HALF - 0.1, 4.2, 5, 6, 7.5, 9.5, 12, 15, 19, 24, 30, 38, 48, 62, 80, 110, 160, 240]) offsets.push(side * a);
  offsets.push(0); offsets.sort((a, b) => a - b);
  const ground = new THREE.Mesh(strip(offsets, 3, groundY), earth);
  ground.receiveShadow = ground.castShadow = true;

  const water = new THREE.MeshStandardNodeMaterial({ color: 0x0d3440 });
  {
    const p = positionWorld.xz, t = time.mul(0.6);
    // Three noises are the slope of the waves at once. `bumpMap` asks the next pixel for it, and out at sea that one is 30 m away: the water was a grey board with a flame on it.
    const waves = (size: number, pace: number) => mx_noise_vec3(vec3(p.div(size), t.mul(pace))).xy as any, far = positionWorld.distance(cameraPosition);
    const lean = waves(19, 0.5).mul(0.1).add(waves(3.1, 1.3).mul(0.13)).add(waves(0.8, 2.2).mul(0.12).mul(far.smoothstep(30, 250).oneMinus())).toVar();
    water.normalNode = transformNormalToView(vec3(lean.x, 1, lean.y).normalize());
    water.roughnessNode = mix(float(0.12), float(0.3), far.smoothstep(60, 900)); // what is smaller than a pixel spreads the light instead
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), water);
    scene.add(road, ground, sea);

  props(scene, random);
  return grass(scene, random, sunDirection);
}

function grass(scene: THREE.Scene, random: () => number, sunDirection: THREE.Vector3): (s: number) => void {
  const pos: number[] = [], tip: number[] = [];
  for (let b = 0; b < 7; b++) {
    const a = random() * 6.28, r = random() * 0.16, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.3 + random() * 0.4, f = random() * 3.14, w = 0.014 + random() * 0.01;
    const lean = [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3], cx = Math.cos(f) * w, cz = Math.sin(f) * w;
    const mid = [x + lean[0] * 0.35, h * 0.6, z + lean[1] * 0.35];
    const v = [[x - cx, 0, z - cz, 0], [x + cx, 0, z + cz, 0], [mid[0] - cx * 0.7, mid[1], mid[2] - cz * 0.7, 0.6], [mid[0] + cx * 0.7, mid[1], mid[2] + cz * 0.7, 0.6], [x + lean[0], h, z + lean[1], 1]];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(v[i][0], v[i][1], v[i][2]); tip.push(v[i][3]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
  g.computeVertexNormals();

  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
  const up = attribute('tip', 'float') as any, vary = hash(instanceIndex);
  const root = positionWorld.xz;
  const gust = sin(root.dot(vec2(0.22, 0.31)).add(time.mul(1.7))).mul(0.5).add(sin(root.x.mul(0.9).add(time.mul(3.1))).mul(0.2));
  m.positionNode = still(positionLocal.add(vec3(gust.mul(0.16), 0, gust.mul(0.1)).mul(up.mul(up)))); // without it the whole sway counts as the way of one picture
  m.normalNode = transformNormalToView(vec3(0, 1, 0));
  const dry = mix(color(0x7d6a2c), color(0xc9a95a), vary);
  m.colorNode = mix(dry.mul(0.55), dry, up);
  // Thin leaves let the low sun through: bright when you look towards it.
  const back = positionWorld.sub(cameraPosition).normalize().dot(uniform(sunDirection)).max(0).pow(5);
  m.emissiveNode = color(0xffa040).mul(back).mul(up.mul(up)).mul(1.1);

  // A ring of chunks: the one that falls behind is filled again in front, so a long road costs no extra memory.
  const CHUNK = 40, RING = 6, COUNT = 14000, at = new THREE.Object3D();
  const ring = Array.from({ length: RING }, () => {
    const mesh = new THREE.InstancedMesh(g, m, COUNT);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesh, chunk: NaN };
  });
  return (travelled) => {
    const first = Math.floor(travelled / CHUNK) - 1;
    for (let chunk = first; chunk < first + RING; chunk++) {
      const slot = ring[((chunk % RING) + RING) % RING];
      if (slot.chunk === chunk) continue;
      slot.chunk = chunk;
      const seeded = makeRng(chunk + 1000);
      for (let i = 0; i < COUNT; i++) {
        const s = (chunk + seeded()) * CHUNK, d = (seeded() < 0.5 ? -1 : 1) * (HALF + 0.75 + 34 * seeded() ** 2);
        at.position.set(roadX(s) + d, groundY(s, d) - 0.03, -s);
        at.rotation.y = seeded() * 6.28;
        at.scale.setScalar(0.7 + seeded() * 0.9);
        at.updateMatrix();
        slot.mesh.setMatrixAt(i, at.matrix);
      }
      slot.mesh.instanceMatrix.needsUpdate = true;
      slot.mesh.computeBoundingSphere();
    }
  };
}

function props(scene: THREE.Scene, random: () => number): void {
  const at = new THREE.Object3D(), wood = new THREE.MeshStandardNodeMaterial({ color: 0x4a3a2c, roughness: 0.9 });
  const put = (g: THREE.BufferGeometry, m: THREE.Material, n: number, each: (i: number) => void) => {
    const mesh = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) { at.rotation.set(0, 0, 0); at.scale.setScalar(1); each(i); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix); }
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  };
  const poles = Math.floor(LENGTH / 42);
  put(new THREE.CylinderGeometry(0.11, 0.16, 8.5, 8), wood, poles, (i) => { const s = i * 42; at.position.set(roadX(s) + 6.2, groundY(s, 6.2) + 4.1, -s); });
  put(new THREE.BoxGeometry(2.2, 0.12, 0.14), wood, poles, (i) => { const s = i * 42; at.position.set(roadX(s) + 6.2, groundY(s, 6.2) + 7.7, -s); });
  put(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6), new THREE.MeshStandardNodeMaterial({ color: 0xd8d2c4, roughness: 0.7 }), Math.floor(LENGTH / 8), (i) => { const s = i * 8, d = -HALF - 0.7; at.position.set(roadX(s) + d, groundY(s, d) + 0.42, -s); });
  const lines: number[] = [];
  for (const o of [-0.9, 0, 0.9]) for (let i = 0; i < poles - 1; i++) for (let k = 0; k < 8; k++) for (const q of [k / 8, (k + 1) / 8]) {
    const s = (i + q) * 42, a = i * 42, b = a + 42;
    lines.push(THREE.MathUtils.lerp(roadX(a), roadX(b), q) + 6.2 + o, THREE.MathUtils.lerp(groundY(a, 6.2), groundY(b, 6.2), q) + 7.8 - 3.2 * q * (1 - q), -s);
  }
  const wire = new THREE.BufferGeometry(); wire.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  scene.add(new THREE.LineSegments(wire, new THREE.LineBasicNodeMaterial({ color: 0x15120f })));
  put(stoneGeometry(), new THREE.MeshStandardNodeMaterial({ color: 0x8a7763, roughness: 0.95 }), 500, () => {
    const s = random() * LENGTH, d = (random() < 0.5 ? -1 : 1) * (7 + random() * 40);
    at.position.set(roadX(s) + d, groundY(s, d) + 0.1, -s); at.rotation.set(random(), random() * 6, random()); at.scale.setScalar(0.3 + random() ** 3 * 1.7);
  });
}

export function stoneGeometry(): THREE.BufferGeometry {
  const stone = new THREE.IcosahedronGeometry(1, 2), p = stone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.2 * Math.sin(x * 3 + y * 2) * Math.cos(z * 4 - y);
    p.setXYZ(i, x * k, y * k * 0.7, z * k);
  }
  stone.computeVertexNormals();
  return stone;
}
