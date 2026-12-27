// Three people at the track who wave when the car comes. One skin over real bones each, made by code for a distance of 4 m and more.
// A ready-made person with clips is better close up: characters.md in playreel:assets. ?off=people takes them away.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionGeometry, vec2, vec3 } from 'three/tsl';
import { HALF, HUT, roadX } from './road.ts';
import { off } from './look.ts';
import { ground } from './track.ts';

/** Where they stand: metres along the track. When the car has left one place, the same three wait at the next. */
const PLACES = [HUT.s - 6, 352, 700, 1010, 1330];

const BONES = { // name: parent, and the place of its joint in metres
  hips: ['', 0, 0.96, 0], spine: ['hips', 0, 1.1, 0], chest: ['spine', 0, 1.27, -0.01], neck: ['chest', 0, 1.49, -0.015], head: ['neck', 0, 1.57, 0.005],
  armL: ['chest', 0.185, 1.43, -0.01], foreL: ['armL', 0.235, 1.15, -0.02], handL: ['foreL', 0.262, 0.9, 0.015], armR: ['chest', -0.185, 1.43, -0.01], foreR: ['armR', -0.235, 1.15, -0.02], handR: ['foreR', -0.262, 0.9, 0.015],
  legL: ['hips', 0.092, 0.93, 0], shinL: ['legL', 0.105, 0.5, 0.012], footL: ['shinL', 0.112, 0.09, -0.015], legR: ['hips', -0.092, 0.93, 0], shinR: ['legR', -0.105, 0.5, 0.012], footR: ['shinR', -0.112, 0.09, -0.015],
} as const;
type Bone = keyof typeof BONES;
const NAMES = Object.keys(BONES) as Bone[];
/** What a part is made of, as a number on each corner. */
const JACKET = 0, TROUSERS = 1, SKIN = 2, BOOT = 3, HAT = 4, DARK = 5;
/** A ring of the body: its middle, half its width and depth, the bones that hold it and how much the second one does, and what it is made of. */
type Ring = [x: number, y: number, z: number, wide: number, thick: number, a: Bone, b: Bone, share: number, of: number];

function skin(): THREE.BufferGeometry {
  const pos: number[] = [], bones: number[] = [], shares: number[] = [], stuff: number[] = [], index: number[] = [], SIDES = 18;
  const loft = (rings: Ring[], square = 2) => {
    const first = pos.length / 3, middle = new THREE.Vector3(), way = new THREE.Vector3(), right = new THREE.Vector3(), front = new THREE.Vector3(), o = new THREE.Vector3();
    rings.forEach(([x, y, z, wide, thick, a, b, share, of], r) => {
      const p = rings[Math.max(0, r - 1)], n = rings[Math.min(rings.length - 1, r + 1)];
      way.set(n[0] - p[0], n[1] - p[1], n[2] - p[2]).normalize(); if (way.lengthSq() < 0.5) way.set(0, 1, 0);
      right.set(1, 0, 0).addScaledVector(way, -way.x).normalize(); front.crossVectors(right, way).normalize(); middle.set(x, y, z);
      for (let i = 0; i < SIDES; i++) {
        const t = (i / SIDES) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
        o.copy(middle).addScaledVector(right, c * k * wide).addScaledVector(front, s * k * thick);
        pos.push(o.x, o.y, o.z); bones.push(NAMES.indexOf(a), NAMES.indexOf(b), 0, 0); shares.push(1 - share, share, 0, 0); stuff.push(of);
        if (r) { const j = (i + 1) % SIDES, q = first + (r - 1) * SIDES; index.push(q + i, q + SIDES + i, q + j, q + j, q + SIDES + i, q + SIDES + j); }
      }
    });
  };
  // Trunk: a jacket that hangs over the hips, wide at the shoulders, with a hood behind the neck.
  loft([[0, 0.9, 0, 0.01, 0.01, 'hips', 'hips', 0, TROUSERS], [0, 0.89, 0, 0.13, 0.09, 'hips', 'hips', 0, TROUSERS], [0, 0.95, -0.005, 0.168, 0.118, 'hips', 'hips', 0, TROUSERS], [0, 1.02, 0, 0.16, 0.112, 'hips', 'spine', 0.4, TROUSERS]], 2.5);
  loft([[0, 0.84, 0, 0.17, 0.12, 'hips', 'spine', 0, DARK], [0, 0.835, 0, 0.196, 0.142, 'hips', 'spine', 0, JACKET], [0, 0.87, 0, 0.2, 0.146, 'hips', 'spine', 0, JACKET], [0, 0.99, 0.004, 0.19, 0.142, 'hips', 'spine', 0.35, JACKET], [0, 1.08, 0.006, 0.184, 0.138, 'spine', 'hips', 0.25, JACKET],
    [0, 1.2, 0.004, 0.194, 0.142, 'spine', 'chest', 0.6, JACKET], [0, 1.32, 0, 0.206, 0.142, 'chest', 'spine', 0.1, JACKET], [0, 1.4, -0.006, 0.2, 0.128, 'chest', 'neck', 0, JACKET], [0, 1.455, -0.012, 0.152, 0.104, 'chest', 'neck', 0.1, JACKET], [0, 1.485, -0.014, 0.098, 0.088, 'chest', 'neck', 0.35, JACKET], [0, 1.53, -0.01, 0.078, 0.082, 'neck', 'chest', 0.3, JACKET], [0, 1.525, -0.01, 0.06, 0.062, 'neck', 'chest', 0.3, DARK]], 2.4);
  loft([[0, 1.36, -0.13, 0.03, 0.01, 'chest', 'neck', 0, JACKET], [0, 1.4, -0.14, 0.1, 0.035, 'chest', 'neck', 0, JACKET], [0, 1.47, -0.125, 0.115, 0.05, 'chest', 'neck', 0.2, JACKET], [0, 1.53, -0.095, 0.098, 0.035, 'chest', 'neck', 0.4, JACKET], [0, 1.545, -0.085, 0.05, 0.01, 'chest', 'neck', 0.4, JACKET]]);
  // Head: chin, jaw, cheeks, brow, and a knitted hat with a rolled edge. The nose is a ring of its own.
  loft([[0, 1.46, -0.005, 0.054, 0.056, 'neck', 'neck', 0, SKIN], [0, 1.55, 0.0, 0.054, 0.058, 'neck', 'head', 0.5, SKIN], [0, 1.572, 0.022, 0.05, 0.068, 'head', 'head', 0, SKIN], [0, 1.592, 0.026, 0.06, 0.078, 'head', 'head', 0, SKIN], [0, 1.63, 0.016, 0.07, 0.09, 'head', 'head', 0, SKIN], [0, 1.67, 0.01, 0.075, 0.094, 'head', 'head', 0, SKIN], [0, 1.7, 0.008, 0.075, 0.094, 'head', 'head', 0, SKIN]], 2.2);
  loft([[0, 1.698, 0.004, 0.07, 0.09, 'head', 'head', 0, HAT], [0, 1.694, 0.004, 0.084, 0.103, 'head', 'head', 0, HAT], [0, 1.715, 0.002, 0.089, 0.107, 'head', 'head', 0, HAT], [0, 1.738, 0, 0.084, 0.103, 'head', 'head', 0, HAT], [0, 1.745, 0, 0.081, 0.099, 'head', 'head', 0, HAT], [0, 1.785, -0.008, 0.074, 0.088, 'head', 'head', 0, HAT], [0, 1.815, -0.014, 0.052, 0.06, 'head', 'head', 0, HAT], [0, 1.828, -0.018, 0.016, 0.02, 'head', 'head', 0, HAT], [0, 1.829, -0.018, 0.001, 0.001, 'head', 'head', 0, HAT]]);
  loft([[0, 1.672, 0.098, 0.006, 0.004, 'head', 'head', 0, SKIN], [0, 1.65, 0.108, 0.01, 0.01, 'head', 'head', 0, SKIN], [0, 1.632, 0.114, 0.015, 0.013, 'head', 'head', 0, SKIN], [0, 1.622, 0.104, 0.012, 0.008, 'head', 'head', 0, SKIN]]);
  for (const x of [-0.03, 0.03]) loft([[x, 1.674, 0.0915, 0.002, 0.002, 'head', 'head', 0, DARK], [x, 1.668, 0.0945, 0.013, 0.004, 'head', 'head', 0, DARK], [x, 1.66, 0.0945, 0.013, 0.004, 'head', 'head', 0, DARK], [x, 1.655, 0.0915, 0.002, 0.002, 'head', 'head', 0, DARK]]);
  loft([[0, 1.606, 0.0985, 0.018, 0.003, 'head', 'head', 0, DARK], [0, 1.601, 0.0985, 0.018, 0.003, 'head', 'head', 0, DARK]]);
  for (const [x, arm, fore, hand] of [[1, 'armL', 'foreL', 'handL'], [-1, 'armR', 'foreR', 'handR']] as const) {
    loft([[x * 0.11, 1.44, -0.01, 0.055, 0.075, 'chest', arm, 0, JACKET], [x * 0.16, 1.435, -0.01, 0.062, 0.078, 'chest', arm, 0.35, JACKET], [x * 0.198, 1.405, -0.01, 0.063, 0.074, 'chest', arm, 0.8, JACKET], [x * 0.21, 1.34, -0.011, 0.06, 0.068, arm, arm, 0, JACKET], [x * 0.222, 1.23, -0.015, 0.055, 0.06, arm, fore, 0.06, JACKET], [x * 0.231, 1.175, -0.019, 0.053, 0.058, arm, fore, 0.32, JACKET], [x * 0.236, 1.14, -0.021, 0.052, 0.057, arm, fore, 0.6, JACKET], [x * 0.241, 1.09, -0.016, 0.051, 0.054, arm, fore, 0.95, JACKET],
      [x * 0.25, 1.0, 0, 0.045, 0.047, fore, fore, 0, JACKET], [x * 0.258, 0.93, 0.011, 0.043, 0.045, fore, hand, 0.1, JACKET], [x * 0.26, 0.915, 0.013, 0.043, 0.045, fore, hand, 0.1, DARK], [x * 0.26, 0.917, 0.013, 0.03, 0.03, fore, hand, 0.3, DARK]]);
    loft([[x * 0.259, 0.935, 0.012, 0.024, 0.03, fore, hand, 0.4, SKIN], [x * 0.262, 0.9, 0.014, 0.02, 0.031, hand, hand, 0, SKIN], [x * 0.264, 0.86, 0.017, 0.018, 0.043, hand, hand, 0, SKIN], [x * 0.264, 0.82, 0.02, 0.015, 0.042, hand, hand, 0, SKIN], [x * 0.261, 0.775, 0.022, 0.012, 0.036, hand, hand, 0, SKIN], [x * 0.258, 0.735, 0.022, 0.009, 0.022, hand, hand, 0, SKIN], [x * 0.258, 0.73, 0.022, 0.001, 0.002, hand, hand, 0, SKIN]], 2.6);
    loft([[x * 0.262, 0.885, 0.035, 0.011, 0.011, hand, hand, 0, SKIN], [x * 0.258, 0.85, 0.064, 0.0105, 0.011, hand, hand, 0, SKIN], [x * 0.254, 0.815, 0.074, 0.009, 0.009, hand, hand, 0, SKIN], [x * 0.253, 0.803, 0.075, 0.001, 0.001, hand, hand, 0, SKIN]]);
  }
  for (const [x, leg, shin, foot] of [[1, 'legL', 'shinL', 'footL'], [-1, 'legR', 'shinR', 'footR']] as const) {
    loft([[x * 0.085, 0.97, -0.005, 0.082, 0.105, 'hips', leg, 0.2, TROUSERS], [x * 0.09, 0.88, -0.002, 0.086, 0.1, 'hips', leg, 0.65, TROUSERS], [x * 0.095, 0.78, 0.004, 0.081, 0.092, leg, leg, 0, TROUSERS], [x * 0.1, 0.62, 0.01, 0.069, 0.078, leg, shin, 0.05, TROUSERS], [x * 0.104, 0.54, 0.014, 0.064, 0.073, leg, shin, 0.3, TROUSERS], [x * 0.105, 0.48, 0.013, 0.063, 0.07, leg, shin, 0.7, TROUSERS], [x * 0.107, 0.4, 0.004, 0.062, 0.069, shin, shin, 0, TROUSERS], [x * 0.11, 0.24, -0.008, 0.057, 0.062, shin, shin, 0, TROUSERS], [x * 0.111, 0.17, -0.012, 0.062, 0.068, shin, shin, 0, TROUSERS], [x * 0.111, 0.165, -0.012, 0.05, 0.055, shin, shin, 0, DARK]]);
    loft([[x * 0.111, 0.24, -0.014, 0.047, 0.053, shin, shin, 0, BOOT], [x * 0.112, 0.15, -0.014, 0.05, 0.057, shin, foot, 0.3, BOOT], [x * 0.112, 0.1, -0.008, 0.052, 0.066, foot, foot, 0, BOOT]]);
    loft([[x * 0.112, 0.05, -0.088, 0.01, 0.02, foot, foot, 0, BOOT], [x * 0.112, 0.053, -0.08, 0.043, 0.05, foot, foot, 0, BOOT], [x * 0.113, 0.06, -0.02, 0.047, 0.057, foot, foot, 0, BOOT], [x * 0.115, 0.054, 0.06, 0.05, 0.05, foot, foot, 0, BOOT], [x * 0.117, 0.044, 0.13, 0.052, 0.041, foot, foot, 0, BOOT], [x * 0.117, 0.038, 0.175, 0.04, 0.032, foot, foot, 0, BOOT], [x * 0.117, 0.034, 0.192, 0.008, 0.012, foot, foot, 0, BOOT]], 2.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(shares, 4)); g.setAttribute('stuff', new THREE.Float32BufferAttribute(stuff, 1));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** Colours of jacket, trousers, skin, boots, hat, and how each one waves. */
const WHO = [
  { colors: [0xb8892b, 0x2d3540, 0xb07a58, 0x2a211b, 0x7a2f26, 0x16120f], tall: 1.0, d: -HALF - 1.7, s: 0, way: 'one', speed: 9.2 },
  { colors: [0x2f5f63, 0x4a4238, 0x8a5a3c, 0x33291f, 0xc9c2b0, 0x16120f], tall: 0.93, d: -HALF - 2.4, s: 1.25, way: 'both', speed: 7.6 },
  { colors: [0x7d2f2a, 0x2a2c30, 0xc79272, 0x1d1a18, 0x24303c, 0x16120f], tall: 1.04, d: -HALF - 1.9, s: 2.7, way: 'high', speed: 8.4 },
] as const;

export function createPeople(scene: THREE.Scene, at: (p: any, size: number) => any) {
  if (off.has('people')) return () => {};
  const shape = skin(), stuff = attribute('stuff', 'float') as any;
  const people = WHO.map((who) => {
    const bones = Object.fromEntries(NAMES.map((name) => [name, new THREE.Bone()])) as Record<Bone, THREE.Bone>;
    for (const name of NAMES) {
      const [parent, x, y, z] = BONES[name];
      if (parent) { const [, px, py, pz] = BONES[parent as Bone]; bones[name].position.set(x - px, y - py, z - pz); bones[parent as Bone].add(bones[name]); } else bones[name].position.set(x, y, z);
    }
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 }), g = positionGeometry, weave = at(vec2(g.x.add(g.z), g.y), 0.33);
    const paint: any = who.colors.map((c) => new THREE.Color(c)).reduce((all: any, c, i) => { const v = linear(c); return all ? mix(all, v, stuff.sub(i - 0.5).step(0)) : v; }, null as any);
    const cloth = stuff.sub(2).abs().step(0.5) as any; // everything but skin has folds, and mud from the ground up
    const seam = g.x.abs().smoothstep(0.004, 0.007).max(g.z.step(0.05).oneMinus()).max(stuff.step(0.5)); // a zip down the jacket
    m.colorNode = mix(paint.mul(mix(float(1), weave.r.mul(0.55).add(0.68), cloth)).mul(seam.mul(0.6).add(0.4)), linear(new THREE.Color(0x4a3826)), g.y.add(weave.a.sub(0.5).mul(0.3)).smoothstep(0.08, 0.42).oneMinus().mul(0.8)) as any;
    m.roughnessNode = mix(float(0.55), float(0.9), cloth) as any;
    const mesh = new THREE.SkinnedMesh(shape, m);
    mesh.add(bones.hips); mesh.bind(new THREE.Skeleton(NAMES.map((name) => bones[name])));
    mesh.scale.setScalar(who.tall); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
    return { who, bones, mesh, eager: 0, look: 0 };
  });
  let last = 0;
  return (clock: number, car: THREE.Vector3, still: boolean): void => {
    const dt = Math.min(0.1, Math.max(0, clock - last)), s = -car.z; last = clock;
    const place = PLACES.find((p) => p > s - 26) ?? PLACES[PLACES.length - 1];
    people.forEach((p, i) => {
      const { who, bones: b, mesh } = p, z = -(place + who.s), x = roadX(-z) + who.d, t = clock * who.speed + i * 2.1, slow = clock * 0.9 + i * 1.7;
      mesh.position.set(x, ground(x, z) - 0.015, z);
      const face = Math.atan2(car.x - x, car.z - z), stand = Math.PI / 2 - 0.25 * (i - 1); // they look across the track, and turn to the car
      const turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(face - stand), Math.cos(face - stand)), -1.35, 1.35), gap = Math.hypot(car.x - x, car.z - z);
      const ease = still ? 1 : 1 - Math.exp(-dt * 3.2);
      p.eager += ((gap < 48 ? 1 : 0) - p.eager) * ease; p.look += (turn - p.look) * ease;
      const e = p.eager, sway = Math.sin(slow) * 0.03, beat = Math.sin(t), after = Math.sin(t - 0.7); // the hand comes after the arm
      mesh.rotation.y = stand + p.look * 0.45;
      const shift = Math.sin(slow * 0.6) * 0.022 + (i - 1) * 0.012, hop = who.way === 'both' ? Math.max(0, Math.sin(t * 0.5)) ** 2 * 0.03 * e : 0;
      b.hips.position.set(shift, 0.945 + hop, 0); b.hips.rotation.set(0.02, p.look * 0.1, -shift * 1.6);
      // Both feet stay where they are while the hips move over them.
      for (const [side, leg, shin, foot] of [[1, b.legL, b.shinL, b.footL], [-1, b.legR, b.shinR, b.footR]] as const) {
        const bend = 0.09 + side * shift * 2.2 + hop * -2; leg.rotation.set(-bend, side * 0.16, -shift * 0.9 + side * 0.035); shin.rotation.x = bend * 2; foot.rotation.set(-bend, side * 0.1, shift * 0.9);
      }
      b.spine.rotation.set(0.03 + sway * 0.4, p.look * 0.12, shift * 1.4 + beat * 0.03 * e); b.chest.rotation.set(0.02, p.look * 0.14, beat * 0.035 * e + shift);
      b.neck.rotation.set(0.05, p.look * 0.12, 0); b.head.rotation.set(-0.02 + sway * 0.5, p.look * 0.16, -beat * 0.03 * e - shift);
      const arms = { L: [b.armL, b.foreL, b.handL], R: [b.armR, b.foreR, b.handR] };
      for (const [name, side] of [['L', 1], ['R', -1]] as const) {
        const [arm, fore, hand] = arms[name], up = (who.way === 'both' || (who.way === 'one') === (side > 0) ? 1 : 0) * e, w = side * (who.way === 'both' ? 1 : -1);
        const high = who.way === 'high' ? 2.72 : who.way === 'both' ? 2.45 : 2.05, swing = who.way === 'high' ? 0.24 : 0.12;
        arm.rotation.set(-0.12 * up + sway * (1 - up) + 0.05, 0.1 * side, side * (0.09 + (high - 0.09) * up) + beat * swing * up);
        fore.rotation.set(-0.22 * (1 - up) - 0.3 * up, 0, side * (who.way === 'one' ? 0.95 : 0.4) * up + after * 0.36 * up * w);
        hand.rotation.set(0, -side * 1.2 * up, Math.sin(t - 1.3) * 0.32 * up * w);
      }
    });
  };
}
const linear = (c: THREE.Color) => vec3(c.r, c.g, c.b) as any;
