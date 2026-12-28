// A courier on a hovering sled, both shaped by code: smooth bodies come from a formula for the distance to the surface, hard parts from boxes and turned shapes.
// To use a real model, load a GLB instead of `sculpt` (playreel:assets finds one and records its licence), keep `hero` from lights.ts filled, and keep the jets.
import * as THREE from 'three/webgpu';
import { attribute, color, float, Fn, mix, normalLocal, normalView, positionGeometry, positionViewDirection, positionLocal, sin, texture, transformNormalToView, uniform, uv, varying, vec2, vec3, cameraViewMatrix } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clock, hero, inAir, lightAt } from './lights.ts';
import { off } from './look.ts';
import { createPerson, personPaint } from './person.ts';
import { makeRng } from './rng.ts';
import { blend, block, egg, limb, melt, mirrored, sculpt, type V } from './sculpt.ts';
import { metalTile, noiseTile } from './surfaces.ts';

/** Jets: place, radius, and how far they lean back. Two small ones in front, two large ones behind. */
const JETS: { at: V; r: number; lean: number }[] = [-1, 1].flatMap((k) => [{ at: [k * 0.4, 0.55, -0.78] as V, r: 0.105, lean: 0.2 }, { at: [k * 0.43, 0.6, 0.72] as V, r: 0.17, lean: 0.95 }]);

export function createHero(scene: THREE.Scene, air: THREE.Scene, surroundings: THREE.Texture, depth: any) {
  const group = new THREE.Group(), worn = metalTile(), noise = noiseTile();
  // Nothing here has a UV, so each picture is read from the side that the surface faces most.
  const onto = (t: THREE.Texture, size: number) => { const p = positionGeometry.div(size) as any, n = normalLocal.abs() as any; return mix(mix(texture(t, p.xy), texture(t, p.zy), n.x.smoothstep(0.5, 0.7)), texture(t, p.xz), n.y.smoothstep(0.5, 0.7)) as any; };
  // Rain stands on smooth things in beads.
  const bead = onto(noise, 0.17), beads = bead.r.smoothstep(0.5, 0.62), wet = (t: any, much: number) => transformNormalToView(normalLocal.add(vec3(t.g.sub(0.5), t.b.sub(0.5), t.g.sub(0.5)).mul(much)).normalize());
  const make = (over: Partial<THREE.MeshStandardNodeMaterialParameters>, much = 0.25) => { const m = new THREE.MeshStandardNodeMaterial(over); m.envMap = surroundings; m.normalNode = wet(bead, much); return m; };
  const old = onto(worn, 0.9), bare = old.a.smoothstep(0.3, 0.5).mul(old.a.smoothstep(0.52, 0.6).oneMinus()).mul(0.7);
  const p = positionGeometry, shell = make({ roughness: 0.25 }), metal = make({ color: 0x3b3f42, metalness: 0.85, roughness: 0.36 }), dark = make({ color: 0x0d0e10, roughness: 0.45 });
  // A yellow livery with a dark band, scratched along the edges.
  const band = p.z.add(p.y.mul(0.5)).sub(0.34).abs().smoothstep(0.07, 0.075).oneMinus().max(p.z.add(p.y.mul(0.5)).sub(0.16).abs().smoothstep(0.018, 0.022).oneMinus());
  shell.colorNode = mix(mix(color(0xe08a12), color(0x15171a), band.max(p.y.smoothstep(0.768, 0.775).oneMinus().mul(p.x.abs().smoothstep(0.29, 0.3).oneMinus()))), color(0x9a9c9a), bare) as any;
  shell.metalnessNode = bare; shell.roughnessNode = mix(float(0.3), float(0.12), beads) as any;
  const folds = onto(noise, 1.1);
  const leather = make({ color: 0x17120e, roughness: 0.4 }), helmet = make({ roughness: 0.16 }, 0.12), box = make({ roughness: 0.5 }, 0.2), glass = make({ color: 0x050608, roughness: 0.06 }, 0.06);
  helmet.colorNode = select3(p.x.abs().smoothstep(0.02, 0.024).oneMinus(), color(0xe08a12), color(0xd8d4c8));
  // Bands that throw the light of a lamp back where it came from: simply bright, a little by themselves.
  const reflecting = (m: THREE.MeshStandardNodeMaterial, where: any, base: any) => { m.colorNode = mix(base, color(0xd8dde0), where) as any; m.emissiveNode = vec3(0.32, 0.36, 0.4).mul(where).mul(0.35); };
  reflecting(box, p.y.sub(1.24).abs().smoothstep(0.01, 0.012).oneMinus().max(p.x.abs().sub(0.13).abs().smoothstep(0.007, 0.009).oneMinus().mul(0.4)), mix(color(0x2f4a4a), color(0x1d2d30), folds.r));

  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; group.add(mesh); return mesh; }; // false: it does not ask for its own shadow, see lights.ts
  const seat = melt(0.16, limb([0, 0.8, -1.32], [0, 0.86, -0.55], 0.035, 0.17), egg([0, 0.97, -0.3], [0.19, 0.17, 0.36]), limb([0, 0.86, -0.1], [0, 0.88, 0.75], 0.15, 0.12), limb([0, 0.86, 0.7], [0, 0.88, 1.04], 0.1, 0.035), mirrored(limb([0.1, 0.8, -0.6], [0.2, 0.74, 0.35], 0.05, 0.09)));
  add(sculpt((x, y, z) => Math.max(seat(x, y, z), 0.67 + 0.05 * Math.cos(z * 2) - y), [-0.4, 0.55, -1.45], [0.4, 1.22, 1.2], 0.018), shell);
  add(sculpt(melt(0.05, block([0, 0.98, 0.3], [0.13, 0.05, 0.34], 0.04), egg([0, 1.02, 0.56], [0.13, 0.05, 0.1])), [-0.2, 0.88, -0.1], [0.2, 1.12, 0.75], 0.016), leather);
  // The rider: a person from person.ts on the seat, hands on the grips. The helmet hangs on the bone of the head and turns with it.
  const rider = createPerson({ top: 'jacket', head: 'bare', gloves: true, colors: { top: 0x2b3a4a, trim: 0xb9c0c4, trousers: 0x1b1d22, shoe: 0x141210, sole: 0x2a2622 } }, personPaint((q, size) => texture(noise, q.div(size)))), wear = rider.mesh.material as THREE.MeshStandardNodeMaterial;
  wear.envMap = surroundings; wear.roughnessNode = (wear.roughnessNode as any).mul(0.6);
  rider.mesh.rotation.y = Math.PI; rider.mesh.receiveShadow = false; group.add(rider.mesh);
  const inside = rider.mesh.skeleton.boneInverses[rider.mesh.skeleton.bones.indexOf(rider.bones.head)].clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, -0.05, 0.2));
  const head = melt(0.05, egg([0, 1.74, -0.2], [0.128, 0.142, 0.155]), egg([0, 1.665, -0.275], [0.098, 0.082, 0.12]), limb([0, 1.86, -0.24], [0, 1.8, -0.05], 0.03, 0.022)), visor = egg([0, 1.735, -0.3], [0.135, 0.062, 0.15]), rim = limb([-0.075, 1.63, -0.16], [0.075, 1.63, -0.16], 0.035, 0.035);
  // The edge of the opening is rounded over 1.5 cm. A sharp one becomes a row of steps, however small the cells are.
  const shellOf = melt(0.03, head, rim);
  const hull = add(sculpt((x, y, z) => -blend(-shellOf(x, y, z), visor(x, y, z) + 0.004, 0.015), [-0.2, 1.5, -0.5], [0.2, 1.97, 0.05], 0.007), helmet);
  const screen = add(sculpt((x, y, z) => Math.max(visor(x, y, z), head(x, y, z) + 0.006), [-0.2, 1.62, -0.5], [0.2, 1.85, -0.1], 0.0095), glass);
  for (const m of [hull, screen]) { m.applyMatrix4(inside); rider.bones.head.add(m); }
  add(sculpt(block([0, 1.14, 0.84], [0.2, 0.165, 0.18], 0.03), [-0.3, 0.92, 0.58], [0.3, 1.4, 1.08], 0.014), box);

  const hard: THREE.BufferGeometry[] = [], black: THREE.BufferGeometry[] = [], paint: THREE.BufferGeometry[] = [], plain = (g: THREE.BufferGeometry) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; };
  const rod = (a: V, b: V, r: number) => { const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from); return new THREE.CylinderGeometry(r, r, way.length(), 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...from.add(to).multiplyScalar(0.5).toArray()); };
  for (const k of [-1, 1]) {
    hard.push(rod([k * 0.07, 0.66, -1], [k * 0.07, 0.72, 0.5], 0.028), rod([k * 0.08, 0.66, -0.72], [k * 0.32, 0.57, -0.78], 0.03), rod([k * 0.08, 0.68, 0.6], [k * 0.3, 0.62, 0.7], 0.038), rod([k * 0.08, 0.76, 0.5], [k * 0.33, 0.68, 0.62], 0.02));
    hard.push(rod([k * 0.04, 1.06, -0.55], [k * 0.38, 1.13, -0.6], 0.014), rod([k * 0.2, 0.57, 0.02], [k * 0.36, 0.57, 0.02], 0.016));
    black.push(rod([k * 0.27, 1.125, -0.6], [k * 0.4, 1.14, -0.6], 0.022));
    hard.push(rod([k * 0.36, 1.13, -0.62], [k * 0.4, 1.27, -0.66], 0.006)); black.push(new THREE.SphereGeometry(0.05, 14, 8).scale(1.25, 0.7, 0.3).translate(k * 0.42, 1.29, -0.66));
    paint.push(new THREE.BoxGeometry(0.014, 0.1, 0.3).rotateZ(k * 0.75).translate(k * 0.185, 0.9, 0.92)); // two fins at the tail
  }
  hard.push(rod([0, 0.86, 0.95], [0, 0.9, 0.7], 0.02), new THREE.BoxGeometry(0.42, 0.02, 0.36).translate(0, 0.965, 0.84));
  for (let i = 0; i < 7; i++) black.push(new THREE.BoxGeometry(0.2, 0.012, 0.03).translate(0, 0.64, -0.55 + i * 0.16)); // cooling fins under the keel
  const nozzle = (r: number) => new THREE.LatheGeometry([[0, -0.1], [0.45, 0.02], [0.72, 0.2], [0.98, 0.3], [1.16, 0.62], [1.2, 1], [1.1, 1.36], [0.92, 1.44], [0.9, 1.3], [0.86, 0.7], [0.5, 0.42]].map(([x, y]) => new THREE.Vector2(x * r, (0.8 - y) * r)), 36);
  const glowing: THREE.BufferGeometry[] = [];
  for (const { at: [x, y, z], r, lean } of JETS) {
    const put = (g: THREE.BufferGeometry) => g.rotateX(-lean).translate(x, y, z);
    hard.push(plain(put(nozzle(r))), put(new THREE.TorusGeometry(r * 1.02, r * 0.09, 10, 36).rotateX(Math.PI / 2).translate(0, -r * 0.62, 0)), put(new THREE.TorusGeometry(r * 1.2, r * 0.035, 8, 40).rotateX(Math.PI / 2).translate(0, -r * 0.16, 0)));
    glowing.push(put(new THREE.CircleGeometry(r * 0.9, 32).rotateX(Math.PI / 2).translate(0, -r * 0.08, 0)));
  }
  const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(plain));
  add(merged(hard), metal); add(merged(black), dark); add(merged(paint), shell);
  const power = uniform(1), hot = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  { const beat = sin(clock.mul(57)).mul(0.06).add(sin(clock.mul(23)).mul(0.05)).add(1); hot.colorNode = mix(vec3(0.15, 0.9, 2.6), vec3(7, 10, 12), uv().sub(0.5).length().smoothstep(0.08, 0.5).oneMinus().pow(1.6)).mul(power).mul(beat) as any; }
  add(mergeGeometries(glowing.map((g) => g.toNonIndexed())), hot);
  const red = new THREE.MeshBasicNodeMaterial(); red.colorNode = vec3(4.2, 0.1, 0.05);
  add(mergeGeometries([new THREE.BoxGeometry(0.34, 0.026, 0.02).translate(0, 0.925, 1.075), new THREE.BoxGeometry(0.03, 0.1, 0.012).translate(0, 1.72, -0.042)]), red);
  const white = new THREE.MeshBasicNodeMaterial(); white.colorNode = vec3(14, 13, 11);
  add(new THREE.SphereGeometry(0.055, 16, 10).scale(1.3, 0.8, 0.7).translate(0, 0.8, -1.33), white);
  scene.add(group);

  // Flames: a cone whose light is strongest where one looks through most of it.
  const flame = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const down = attribute('down', 'float') as any;
  flame.colorNode = mix(vec3(1.6, 3.2, 4.2), vec3(0.08, 0.5, 1.6), down.pow(0.6)).mul(down.oneMinus().pow(2.2)).mul(texture(noise, vec2(uv().x.mul(2), down.mul(0.5).sub(clock.mul(3.1)))).r.mul(0.9).add(0.35)).mul(power).mul(inAir(depth)).mul((normalView as any).dot(positionViewDirection).abs().pow(1.7)).mul(0.42) as any;
  const cones = JETS.map(({ at: [x, y, z], r, lean }) => { const g = new THREE.CylinderGeometry(r * 0.8, r * 0.2, r * 3.6, 28, 8, true).translate(0, -r * 2.1, 0), q = g.attributes.position; g.setAttribute('down', new THREE.Float32BufferAttribute(Array.from({ length: q.count }, (_, i) => (-q.getY(i) - r * 0.3) / (r * 3.6)), 1)); return g.rotateX(-lean).translate(x, y, z); });
  const fire = new THREE.Mesh(mergeGeometries(cones), flame); fire.frustumCulled = false; air.add(fire);

  // Spray: what the jets blow off the wet road. Each puff is born under a jet, stays where it was in the street while the sled goes on, spreads and thins out.
  const most = 240, puff = new THREE.PlaneGeometry(1, 1), random = makeRng(8), start = Float32Array.from({ length: most * 4 }, () => random()), speed = uniform(0), sprayed = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  puff.setAttribute('start', new THREE.InstancedBufferAttribute(start, 4));
  const q = attribute('start', 'vec4') as any, life = q.w.mul(0.5).add(0.45), age = clock.div(life).add(q.x).fract(), old_ = age.mul(life), side = q.y.sub(0.5).sign(), jets = uniform(hero.jets) as any;
  const middle = jets.add(vec3(side.mul(0.43).add(side.mul(old_.mul(q.z.mul(1.6).add(0.5)))).add(q.z.sub(0.5).mul(0.15)), float(0.07).add(old_.mul(q.y.mul(0.9).add(0.25))).sub(jets.y), old_.mul(speed).add(old_.mul(1.2)))) as any;
  const eye = cameraViewMatrix as any, right = vec3(eye.element(0).x, eye.element(1).x, eye.element(2).x), top = vec3(eye.element(0).y, eye.element(1).y, eye.element(2).y), wide = old_.mul(1.7).add(0.12);
  sprayed.positionNode = middle.add(right.mul(positionLocal.x.mul(wide).mul(1.5))).add(top.mul(positionLocal.y.mul(wide)));
  sprayed.colorNode = Fn(() => { const r = uv().sub(0.5).length().mul(2), body = r.smoothstep(0.1, 1).oneMinus().mul(texture(noise, uv().mul(0.7).add(vec2(q.x, q.y))).a.smoothstep(0.25, 0.8)); return (varying(lightAt(middle)) as any).mul(body).mul(age.oneMinus().pow(1.4)).mul(age.smoothstep(0, 0.12)).mul(power).mul(inAir(depth)).mul(0.16); })() as any;
  const spray = new THREE.InstancedMesh(puff, sprayed, most); spray.frustumCulled = false;
  const still = new THREE.Matrix4(); for (let i = 0; i < most; i++) spray.setMatrixAt(i, still);
  if (!off.has('spray')) air.add(spray);

  const v = new THREE.Vector3();
  const spheres: [V, number][] = [[[0, 0.78, -0.75], 0.2], [[0, 0.8, 0.45], 0.36], [[0, 1.42, 0], 0.27]];
  return {
    group,
    /** After the group is placed. `metres` per second, `push` from 0 to 1 for the jets, `lean` as the sled leans, `time` in seconds. */
    update(metres: number, push: number, lean: number, time: number): void {
      const low = metres / 90, sway = 0.006 * Math.sin(time * 2.1 + 0.6), grip = (k: number) => ({ at: [k * 0.338, 1.165, 0.5] as V, bend: [k, -0.55, -0.35] as V, fingers: [k * 0.1, -0.12, 1] as V, palm: [-k * 0.25, -1, 0] as V, grip: 0.9 });
      const foot = (k: number) => ({ at: [k * 0.275, 0.655, -0.03] as V, bend: [k * 0.35, 0.3, 1] as V, turn: k * 0.05 });
      // He hangs into the curve with the hips and keeps the head upright: the sled turns under him.
      rider.pose({ hips: [lean * 0.16, 1.09 + sway, -0.31], lean: [0.3 + low * 0.4, 0, -lean * 0.12], back: [0.24 + low * 0.5 + sway, 0, -lean * 0.3], look: [lean * 0.5, -0.3 - low * 0.6], hands: { L: grip(1), R: grip(-1) }, feet: { L: foot(1), R: foot(-1) } });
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
