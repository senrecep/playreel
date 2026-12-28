// People on the pavement: some walk under umbrellas, some wait near the wall. A few bodies follow the hero along the road, so the longest street costs no more. ?off=people takes them away.
import * as THREE from 'three/webgpu';
import { attribute, color, mix, positionGeometry, texture, uv, vec2 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { off } from './look.ts';
import { createPerson, personPaint, walk, type Wear } from './person.ts';
import { beside, HALF, KERB, LENGTH, WALK } from './road.ts';
import { noiseTile } from './surfaces.ts';

/** Every body comes back after so many metres, further down the road. It must fit into LENGTH a whole number of times. */
const AGAIN = LENGTH / 16, BEHIND = 10;
/** `at` is the first place along the road, `pace` in metres per second: over zero with the hero, under zero towards him, zero waits. */
const WHO: { wear: Wear; at: number; side: number; out: number; pace: number; shade?: number }[] = [
  { wear: { top: 'coat', head: 'hair', colors: { top: 0x8a7352, trousers: 0x1c1f26, hair: 0x1d120c, skin: 0xb98464, shoe: 0x1a1512 } }, at: 14, side: 1, out: 1.2, pace: -1.2, shade: 0x8d1f1c },
  { wear: { top: 'jacket', head: 'hood', pack: true, colors: { top: 0x2f4d57, trousers: 0x23262d, skin: 0x8a5a40, pack: 0x20242a } }, at: 27, side: -1, out: 1.45, pace: 1.35 },
  { wear: { top: 'coat', head: 'beanie', gloves: true, colors: { top: 0x26282e, trousers: 0x2a2c33, gear: 0x7a5a2a, skin: 0xc09070 } }, at: 41, side: -1, out: 1.2, pace: -1.05, shade: 0x20262e },
  { wear: { top: 'jacket', head: 'beanie', colors: { top: 0x7c3a26, trousers: 0x2c3444, gear: 0x24303c, skin: 0xa06c4c } }, at: 52, side: 1, out: WALK - 0.75, pace: 0 },
  { wear: { top: 'coat', head: 'hair', colors: { top: 0x55606a, trousers: 0x17181c, hair: 0x4a2c18, skin: 0xc89a7c } }, at: 68, side: 1, out: 1.4, pace: 1.1, shade: 0xb9b2a2 },
  { wear: { top: 'coat', head: 'hood', colors: { top: 0x4c5238, trousers: 0x22242a, skin: 0x9a684a } }, at: 83, side: -1, out: WALK - 0.8, pace: 0 },
  { wear: { top: 'jacket', head: 'hair', colors: { top: 0x1f2933, trousers: 0x38322c, hair: 0x120d0a, skin: 0x7a4e36 } }, at: 97, side: 1, out: 1.25, pace: -1.3, shade: 0x2c3a40 },
];

/** Eight ribs with cloth that sags between them, a stick and a grip. The stick stands in the origin, the grip is at y = 0. `dye` 1 is cloth. */
function umbrella(): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], wide = 64, deep = 8;
  for (let r = 0; r <= deep; r++) for (let i = 0; i <= wide; i++) {
    const a = (i / wide) * Math.PI * 2, k = r / deep, between = 1 - Math.abs(Math.cos(a * 4)), reach = 0.56 * k * (1 - 0.1 * between * k * k), y = 0.93 - 0.19 * k ** 2 - 0.05 * k ** 4 - 0.03 * between * Math.sin(k * Math.PI * 0.8);
    pos.push(Math.sin(a) * reach, y, Math.cos(a) * reach);
    if (r && i) { const q = r * (wide + 1) + i; index.push(q, q - 1, q - wide - 1, q - 1, q - wide - 2, q - wide - 1); }
  }
  const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setIndex(index); cloth.computeVertexNormals();
  const hard = [new THREE.CylinderGeometry(0.0055, 0.0055, 1.02, 8).translate(0, 0.48, 0), new THREE.CylinderGeometry(0.015, 0.013, 0.13, 10), new THREE.CylinderGeometry(0.002, 0.005, 0.05, 6).translate(0, 0.97, 0),
    ...Array.from({ length: 8 }, (_, i) => new THREE.CylinderGeometry(0.0022, 0.0022, 0.36, 4).rotateZ(-1.18).translate(0.17, 0.77, 0).rotateY((i * Math.PI) / 4))];
  const all = [cloth, ...hard].map((g, i) => { const h = g.toNonIndexed(); h.deleteAttribute('uv'); h.setAttribute('cloth', new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count).fill(i ? 0 : 1), 1)); return h; });
  return mergeGeometries(all);
}

export function createPeople(scene: THREE.Scene, surroundings: THREE.Texture): (s: number, clock: number) => void {
  if (off.has('people')) return () => {};
  const noise = noiseTile(), paint = personPaint((p, size) => texture(noise, p.div(size)));
  paint.envMap = surroundings;
  paint.roughnessNode = (paint.roughnessNode as any).mul(0.62); // everybody is wet
  // Only the hero throws a true shadow. Without this dark spot under their feet the others hang in the air.
  const spot = new THREE.MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false }), ground = new THREE.PlaneGeometry(1.2, 1).rotateX(-Math.PI / 2).translate(0, 0.006, 0.02);
  spot.opacityNode = (uv().distance(vec2(0.5)) as any).smoothstep(0.12, 0.5).oneMinus().pow(1.3).mul(0.8);
  const roof = umbrella(), cloths = new Map<number, THREE.Material>();
  const people = WHO.map((who) => {
    const body = createPerson({ cell: 0.02, ...who.wear }, paint), group = new THREE.Group(); group.add(body.mesh, new THREE.Mesh(ground, spot)); scene.add(group);
    if (who.shade !== undefined) {
      let m = cloths.get(who.shade) as THREE.MeshStandardNodeMaterial | undefined;
      if (!m) {
        cloths.set(who.shade, m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, envMap: surroundings, roughness: 0.34 }));
        m.colorNode = mix(color(0x17181a), (color(who.shade) as any).mul(texture(noise, (positionGeometry as any).xz).r.mul(0.5).add(0.75)), attribute('cloth', 'float') as any) as any;
      }
      const u = new THREE.Mesh(roof, m); u.receiveShadow = true; u.position.set(-0.135, 1.17, 0.36); u.rotation.set(-0.2, 0, -0.1); group.add(u);
    }
    return { who, body, group };
  });
  return (s, clock) => people.forEach(({ who, body, group }, i) => {
    const gone = who.pace * clock, from = s - BEHIND, along = from + ((((who.at + gone - from) % AGAIN) + AGAIN) % AGAIN), near = along - s;
    group.visible = near < AGAIN - BEHIND - 2;
    if (!group.visible) return;
    const { x, z } = beside(along, who.side * (HALF + who.out)), next = beside(along + 0.5, who.side * (HALF + who.out)), road = Math.atan2(next.x - x, next.z - z);
    group.position.set(x, KERB, z);
    group.rotation.y = who.pace > 0 ? road : who.pace < 0 ? road + Math.PI : road + who.side * (Math.PI / 2 + 0.5 * Math.sin(i * 3));
    if (who.pace) {
      const step = walk(Math.abs(gone)); step.look = [0.12 * Math.sin(clock * 0.4 + i), 0.05];
      if (who.shade !== undefined) step.hands.R = { at: [-0.19, 1.17 + 0.008 * Math.cos(gone * 10), 0.27], bend: [-0.5, -1, -0.3], fingers: [0.45, 0.1, 1], palm: [1, 0, -0.4], grip: 0.95 };
      body.pose(step);
    } else {
      const slow = Math.sin(clock * 0.5 + i), look = Math.sin(clock * 0.23 + i * 2);
      body.pose({ hips: [0.035, 0.93, 0], lean: [0, 0, -0.05], back: [0.08, 0.04 * slow, 0.07], look: [0.55 * look, 0.12],
        feet: { L: { at: [0.1, 0.085, 0], turn: 0.2 }, R: { at: [-0.14, 0.085, 0.09], turn: -0.35 } },
        hands: { L: { at: [0.13, 1.09 + 0.004 * slow, 0.24], bend: [1, -0.8, -0.4], fingers: [-1, 0.2, 0.3], palm: [0, 0.2, -1], grip: 0.4 }, R: { at: [-0.12, 1.13 + 0.004 * slow, 0.27], bend: [-1, -0.8, -0.4], fingers: [1, 0.1, 0.3], palm: [0, 0.2, -1], grip: 0.4 } } });
    }
  });
}
