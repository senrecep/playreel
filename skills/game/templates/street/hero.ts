// A courier on a hovering sled, both shaped by code: smooth bodies come from a formula for the distance to the surface, hard parts from boxes and turned shapes.
// To use a real model, load a GLB instead of `sculpt` (playreel:assets finds one and records its licence), keep `hero` from lights.ts filled, and keep the jets.
import * as THREE from 'three/webgpu';
import { attribute, color, float, Fn, mix, normalLocal, positionGeometry, positionLocal, sin, texture, transformNormalToView, uniform, uv, varying, vec2, vec3, cameraViewMatrix } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clock, hero, inAir, lightAt } from './lights.ts';
import { off } from './look.ts';
import { makeRng } from './rng.ts';
import { metalTile, noiseTile } from './surfaces.ts';

type V = [number, number, number];
type Distance = (x: number, y: number, z: number) => number;
/** Two shapes grow together over `k` metres. */
const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const limb = ([ax, ay, az]: V, [bx, by, bz]: V, ra: number, rb: number): Distance => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - ra - (rb - ra) * t; };
};
const egg = ([cx, cy, cz]: V, [a, b, c]: V): Distance => (x, y, z) => { const k = Math.hypot((x - cx) / a, (y - cy) / b, (z - cz) / c); return (k - 1) * Math.min(a, b, c) * (k > 1 ? 1 : 0.9); };
const block = ([cx, cy, cz]: V, [a, b, c]: V, r: number): Distance => (x, y, z) => {
  const p = Math.abs(x - cx) - a + r, q = Math.abs(y - cy) - b + r, s = Math.abs(z - cz) - c + r;
  return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r;
};
const melt = (k: number, ...list: Distance[]): Distance => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = blend(d, list[i](x, y, z), k); return d; };
const mirrored = (f: Distance): Distance => (x, y, z) => f(Math.abs(x), y, z);

/** The surface where the distance is 0, as triangles: one point in each cell that the surface crosses, and the normal from the slope of the distance. */
function sculpt(f: Distance, low: V, high: V, cell: number): THREE.BufferGeometry {
  const n = low.map((v, i) => Math.ceil((high[i] - v) / cell) + 1), [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], normal: number[] = [], index: number[] = [];
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = f(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let count = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of EDGES) {
      const [ai, aj, ak] = CORNERS[a], [bi, bj, bk] = CORNERS[b], p = field[at(i + ai, j + aj, k + ak)], q = field[at(i + bi, j + bj, k + bk)];
      if (p < 0 === q < 0) continue;
      const t = p / (p - q); x += ai + (bi - ai) * t; y += aj + (bj - aj) * t; z += ak + (bk - ak) * t; count++;
    }
    if (!count) continue;
    id[at(i, j, k)] = pos.length / 3;
    const px = low[0] + (i + x / count) * cell, py = low[1] + (j + y / count) * cell, pz = low[2] + (k + z / count) * cell, e = cell * 0.5;
    const gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e), l = Math.hypot(gx, gy, gz) || 1;
    pos.push(px, py, pz); normal.push(gx / l, gy / l, gz / l);
  }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => { if (turn) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !here);
    if (here !== field[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !here);
    if (here !== field[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !here);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setIndex(index);
  return g;
}
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/** Jets: place, radius, and how far they lean back. Two small ones in front, two large ones behind. */
const JETS: { at: V; r: number; lean: number }[] = [-1, 1].flatMap((k) => [{ at: [k * 0.4, 0.55, -0.78] as V, r: 0.105, lean: 0.2 }, { at: [k * 0.43, 0.6, 0.72] as V, r: 0.17, lean: 0.95 }]);

export function createHero(scene: THREE.Scene, air: THREE.Scene, surroundings: THREE.Texture, depth: any) {
  const group = new THREE.Group(), worn = metalTile(), noise = noiseTile();
  // Nothing here has a UV, so each picture is read from the side that the surface faces most.
  const onto = (t: THREE.Texture, size: number) => { const p = positionGeometry.div(size) as any, n = normalLocal.abs() as any; return mix(mix(texture(t, p.xy), texture(t, p.zy), n.x.smoothstep(0.5, 0.7)), texture(t, p.xz), n.y.smoothstep(0.5, 0.7)) as any; };
  // Rain stands on smooth things in beads.
  const bead = onto(noise, 0.17), beads = bead.r.smoothstep(0.5, 0.62), wet = (t: any, much: number) => transformNormalToView(normalLocal.add(vec3(t.g.sub(0.5), t.b.sub(0.5), t.g.sub(0.5)).mul(much)).normalize());
  const make = (over: Partial<THREE.MeshStandardNodeMaterialParameters>, much = 0.25) => { const m = new THREE.MeshStandardNodeMaterial(over); m.envMap = surroundings; m.normalNode = wet(bead, much); return m; };
  const old = onto(worn, 1.1), chip = old.a.smoothstep(0.7, 0.86), bare = old.a.smoothstep(0.34, 0.5).mul(chip.oneMinus());
  const p = positionGeometry, shell = make({ roughness: 0.25 }), metal = make({ color: 0x3b3f42, metalness: 0.85, roughness: 0.36 }), dark = make({ color: 0x0d0e10, roughness: 0.45 });
  // A yellow livery with a dark band, scratched along the edges.
  const band = p.z.add(p.y.mul(0.5)).sub(0.34).abs().smoothstep(0.075, 0.07).max(p.z.add(p.y.mul(0.5)).sub(0.16).abs().smoothstep(0.022, 0.018));
  shell.colorNode = mix(mix(mix(color(0xe08a12), color(0x15171a), band), color(0x9a9c9a), bare), color(0x3a1c0e), chip) as any;
  shell.metalnessNode = bare; shell.roughnessNode = mix(mix(float(0.3), float(0.12), beads), float(0.8), chip) as any;
  const coat = make({ roughness: 0.42 }, 0.3), folds = onto(noise, 0.55);
  coat.colorNode = mix(color(0x141a22), color(0x2c3844), folds.r) as any; coat.normalNode = wet(folds, 0.5); coat.roughnessNode = mix(float(0.55), float(0.25), beads) as any;
  const leather = make({ color: 0x17120e, roughness: 0.4 }), helmet = make({ roughness: 0.16 }, 0.12), box = make({ roughness: 0.5 }, 0.2);
  helmet.colorNode = select3(p.x.abs().smoothstep(0.024, 0.02), color(0xe08a12), color(0xd8d4c8));
  // Bands that throw the light of a lamp back where it came from: simply bright, a little by themselves.
  const reflecting = (m: THREE.MeshStandardNodeMaterial, where: any, base: any) => { m.colorNode = mix(base, color(0xd8dde0), where) as any; m.emissiveNode = vec3(0.32, 0.36, 0.4).mul(where).mul(0.35); };
  reflecting(coat, p.y.sub(1.27).add(p.z.mul(0.35)).abs().smoothstep(0.02, 0.017), coat.colorNode);
  reflecting(box, p.y.sub(1.12).abs().smoothstep(0.022, 0.019).max(p.x.abs().sub(0.17).abs().smoothstep(0.013, 0.011)), color(0x23303a));

  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; group.add(mesh); return mesh; }; // false: it does not ask for its own shadow, see lights.ts
  const seat = melt(0.16, limb([0, 0.8, -1.32], [0, 0.86, -0.55], 0.035, 0.17), egg([0, 0.97, -0.3], [0.19, 0.17, 0.36]), limb([0, 0.86, -0.1], [0, 0.88, 0.75], 0.15, 0.12), limb([0, 0.88, 0.7], [0, 0.98, 1.08], 0.1, 0.03), mirrored(limb([0.1, 0.8, -0.6], [0.2, 0.74, 0.35], 0.05, 0.09)));
  add(sculpt((x, y, z) => Math.max(seat(x, y, z), 0.67 + 0.05 * Math.cos(z * 2) - y), [-0.4, 0.55, -1.45], [0.4, 1.22, 1.2], 0.018), shell);
  add(sculpt(melt(0.05, block([0, 0.98, 0.3], [0.13, 0.05, 0.34], 0.04), egg([0, 1.02, 0.56], [0.13, 0.05, 0.1])), [-0.2, 0.88, -0.1], [0.2, 1.12, 0.75], 0.016), leather);
  // The rider: a wide coat over a bent back, arms to the grips, and a tail that hangs over the seat.
  const hips: V = [0, 1.1, 0.3], neck: V = [0, 1.55, -0.12];
  const cloth = melt(0.1, limb(hips, [0, 1.38, 0.04], 0.165, 0.185), mirrored(limb([0.06, 1.47, -0.05], [0.17, 1.46, -0.08], 0.13, 0.085)), limb([0, 1.45, -0.06], neck, 0.13, 0.07), mirrored(limb([0.2, 1.45, -0.09], [0.35, 1.22, -0.27], 0.078, 0.062)), mirrored(limb([0.35, 1.22, -0.27], [0.335, 1.17, -0.56], 0.062, 0.046)), limb([0, 1.08, 0.36], [0, 0.98, 0.56], 0.16, 0.1), mirrored(limb([0.12, 1.06, 0.3], [0.22, 0.96, 0.18], 0.13, 0.1)));
  add(sculpt((x, y, z) => cloth(x, y, z) + 0.007 * Math.sin(y * 62 + 9 * Math.sin(x * 9 + z * 7)) * Math.sin(z * 24 + x * 13) - 0.004 * Math.sin(x * 58 + y * 21), [-0.5, 0.78, -0.72], [0.5, 1.72, 0.76], 0.016), coat);
  add(sculpt(mirrored(melt(0.06, limb([0.13, 1.03, 0.22], [0.27, 0.97, -0.2], 0.095, 0.07), limb([0.27, 0.97, -0.2], [0.275, 0.68, 0.12], 0.068, 0.05), limb([0.275, 0.66, 0.13], [0.275, 0.6, -0.08], 0.052, 0.042))), [-0.45, 0.5, -0.4], [0.45, 1.2, 0.4], 0.016), leather);
  add(sculpt(mirrored(melt(0.03, limb([0.335, 1.16, -0.58], [0.3, 1.14, -0.62], 0.048, 0.04))), [-0.45, 1.05, -0.75], [0.45, 1.25, -0.48], 0.012), dark);
  add(sculpt(melt(0.05, egg([0, 1.74, -0.2], [0.128, 0.142, 0.155]), egg([0, 1.67, -0.27], [0.1, 0.09, 0.115])), [-0.2, 1.5, -0.45], [0.2, 1.95, 0.05], 0.011), helmet);
  add(sculpt(block([0, 1.16, 0.83], [0.23, 0.19, 0.2], 0.035), [-0.3, 0.92, 0.58], [0.3, 1.4, 1.08], 0.014), box);

  const hard: THREE.BufferGeometry[] = [], black: THREE.BufferGeometry[] = [], paint: THREE.BufferGeometry[] = [], plain = (g: THREE.BufferGeometry) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; };
  const rod = (a: V, b: V, r: number) => { const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from); return new THREE.CylinderGeometry(r, r, way.length(), 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...from.add(to).multiplyScalar(0.5).toArray()); };
  for (const k of [-1, 1]) {
    hard.push(rod([k * 0.07, 0.66, -1], [k * 0.07, 0.62, 0.95], 0.028), rod([k * 0.08, 0.66, -0.72], [k * 0.32, 0.57, -0.78], 0.03), rod([k * 0.08, 0.68, 0.6], [k * 0.3, 0.62, 0.7], 0.038), rod([k * 0.08, 0.76, 0.5], [k * 0.33, 0.68, 0.62], 0.02));
    hard.push(rod([k * 0.04, 1.06, -0.55], [k * 0.38, 1.13, -0.6], 0.014), rod([k * 0.2, 0.57, 0.02], [k * 0.36, 0.57, 0.02], 0.016));
    black.push(rod([k * 0.27, 1.125, -0.6], [k * 0.4, 1.14, -0.6], 0.022));
    hard.push(rod([k * 0.36, 1.13, -0.62], [k * 0.4, 1.27, -0.66], 0.006)); black.push(new THREE.SphereGeometry(0.05, 14, 8).scale(1.25, 0.7, 0.3).translate(k * 0.42, 1.29, -0.66));
    paint.push(new THREE.BoxGeometry(0.02, 0.17, 0.42).rotateZ(k * 0.5).rotateX(-0.12).translate(k * 0.2, 0.93, 0.93)); // two fins at the tail
  }
  hard.push(rod([0, 0.86, 0.95], [0, 0.96, 0.7], 0.02), new THREE.BoxGeometry(0.42, 0.02, 0.36).translate(0, 0.965, 0.84));
  for (let i = 0; i < 7; i++) black.push(new THREE.BoxGeometry(0.2, 0.012, 0.03).translate(0, 0.64, -0.55 + i * 0.16)); // cooling fins under the keel
  const nozzle = (r: number) => new THREE.LatheGeometry([[0.72, 0.2], [0.98, 0.3], [1.16, 0.62], [1.2, 1], [1.1, 1.36], [0.92, 1.44], [0.9, 1.3], [0.86, 0.7], [0.5, 0.42]].map(([x, y]) => new THREE.Vector2(x * r, (0.8 - y) * r)), 36);
  const glowing: THREE.BufferGeometry[] = [];
  for (const { at: [x, y, z], r, lean } of JETS) {
    const put = (g: THREE.BufferGeometry) => g.rotateX(-lean).translate(x, y, z);
    paint.push(plain(put(nozzle(r)))); hard.push(put(new THREE.TorusGeometry(r * 1.02, r * 0.09, 10, 36).rotateX(Math.PI / 2).translate(0, -r * 0.62, 0)), put(new THREE.SphereGeometry(r * 0.34, 16, 10).scale(1, 1.3, 1).translate(0, -r * 0.3, 0)));
    for (let i = 0; i < 9; i++) hard.push(put(new THREE.BoxGeometry(r * 0.8, r * 0.3, r * 0.05).rotateX(0.5).translate(r * 0.52, -r * 0.34, 0).rotateY((i / 9) * 6.283)));
    glowing.push(put(new THREE.CircleGeometry(r * 0.9, 32).rotateX(Math.PI / 2).translate(0, -r * 0.08, 0)));
  }
  const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(plain));
  add(merged(hard), metal); add(merged(black), dark); add(merged(paint), shell);
  const power = uniform(1), hot = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  { const beat = sin(clock.mul(57)).mul(0.06).add(sin(clock.mul(23)).mul(0.05)).add(1); hot.colorNode = mix(vec3(0.6, 2.6, 5), vec3(6, 9, 11), uv().sub(0.5).length().smoothstep(0.5, 0.1)).mul(power).mul(beat) as any; }
  add(mergeGeometries(glowing.map((g) => g.toNonIndexed())), hot);
  const red = new THREE.MeshBasicNodeMaterial(); red.colorNode = vec3(11, 0.5, 0.28);
  add(mergeGeometries([new THREE.BoxGeometry(0.34, 0.026, 0.02).translate(0, 0.925, 1.075), new THREE.BoxGeometry(0.03, 0.1, 0.012).translate(0, 1.72, -0.042)]), red);
  const white = new THREE.MeshBasicNodeMaterial(); white.colorNode = vec3(14, 13, 11);
  add(new THREE.SphereGeometry(0.055, 16, 10).scale(1.3, 0.8, 0.7).translate(0, 0.8, -1.33), white);
  scene.add(group);

  // Flames: a cone whose light is strongest where one looks through most of it.
  const flame = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const down = attribute('down', 'float') as any;
  flame.colorNode = mix(vec3(1.6, 3.2, 4.2), vec3(0.08, 0.5, 1.6), down.pow(0.6)).mul(down.oneMinus().pow(2.2)).mul(texture(noise, vec2(uv().x.mul(2), down.mul(0.5).sub(clock.mul(3.1)))).r.mul(0.9).add(0.35)).mul(power).mul(inAir(depth)).mul(0.5) as any;
  const cones = JETS.map(({ at: [x, y, z], r, lean }) => { const g = new THREE.CylinderGeometry(r * 0.8, r * 0.2, r * 3.6, 28, 8, true).translate(0, -r * 2.1, 0), q = g.attributes.position; g.setAttribute('down', new THREE.Float32BufferAttribute(Array.from({ length: q.count }, (_, i) => (-q.getY(i) - r * 0.3) / (r * 3.6)), 1)); return g.rotateX(-lean).translate(x, y, z); });
  const fire = new THREE.Mesh(mergeGeometries(cones), flame); fire.frustumCulled = false; air.add(fire);

  // Spray: what the jets blow off the wet road. Each puff is born under a jet, stays where it was in the street while the sled goes on, spreads and thins out.
  const most = 240, puff = new THREE.PlaneGeometry(1, 1), random = makeRng(8), start = Float32Array.from({ length: most * 4 }, () => random()), speed = uniform(0), sprayed = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  puff.setAttribute('start', new THREE.InstancedBufferAttribute(start, 4));
  const q = attribute('start', 'vec4') as any, life = q.w.mul(0.5).add(0.45), age = clock.div(life).add(q.x).fract(), old_ = age.mul(life), side = q.y.sub(0.5).sign(), jets = uniform(hero.jets) as any;
  const middle = jets.add(vec3(side.mul(0.43).add(side.mul(old_.mul(q.z.mul(1.6).add(0.5)))).add(q.z.sub(0.5).mul(0.15)), float(0.07).add(old_.mul(q.y.mul(0.9).add(0.25))).sub(jets.y), old_.mul(speed).add(old_.mul(1.2)))) as any;
  const eye = cameraViewMatrix as any, right = vec3(eye.element(0).x, eye.element(1).x, eye.element(2).x), top = vec3(eye.element(0).y, eye.element(1).y, eye.element(2).y), wide = old_.mul(1.7).add(0.12);
  sprayed.positionNode = middle.add(right.mul(positionLocal.x.mul(wide).mul(1.5))).add(top.mul(positionLocal.y.mul(wide)));
  sprayed.colorNode = Fn(() => { const r = uv().sub(0.5).length().mul(2), body = r.smoothstep(1, 0.1).mul(texture(noise, uv().mul(0.7).add(vec2(q.x, q.y))).a.smoothstep(0.25, 0.8)); return (varying(lightAt(middle)) as any).mul(body).mul(age.oneMinus().pow(1.4)).mul(age.smoothstep(0, 0.12)).mul(power).mul(inAir(depth)).mul(0.22); })() as any;
  const spray = new THREE.InstancedMesh(puff, sprayed, most); spray.frustumCulled = false;
  const still = new THREE.Matrix4(); for (let i = 0; i < most; i++) spray.setMatrixAt(i, still);
  if (!off.has('spray')) air.add(spray);

  const v = new THREE.Vector3();
  const spheres: [V, number][] = [[[0, 0.78, -0.75], 0.2], [[0, 0.8, 0.45], 0.36], [[0, 1.42, 0], 0.27]];
  return {
    group,
    /** After the group is placed. `metres` per second, and `push` from 0 to 1 for the jets. */
    update(metres: number, push: number): void {
      group.updateMatrixWorld();
      fire.matrixAutoUpdate = false; fire.matrix.copy(group.matrixWorld); fire.matrixWorldNeedsUpdate = true;
      speed.value = metres; power.value = 0.55 + push * 0.6;
      spheres.forEach(([place, r], i) => { v.set(...place).applyMatrix4(group.matrixWorld); hero.balls[i].set(v.x, v.y, v.z, r); });
      hero.jets.set(0, 0.38, 0.72).applyMatrix4(group.matrixWorld);
      hero.jetColor.setRGB(0.5, 2.2, 3.6).multiplyScalar(power.value);
      hero.beam.set(0, 0.8, -1.36).applyMatrix4(group.matrixWorld); hero.beamTo.set(0, -0.085, -1).transformDirection(group.matrixWorld);
      hero.beamColor.setRGB(60, 56, 48);
    },
  };
}
const select3 = (k: any, a: any, b: any) => mix(b, a, k) as any;
