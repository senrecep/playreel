// The rider: a person from person.ts on a longboard. Knees take up the bumps, the arms hold the balance, and the board tilts under the feet.
// For another hero load a GLB here (playreel:assets, and record its licence) and keep `group` and `ride`.
import * as THREE from 'three/webgpu';
import { createPerson, personPaint } from './person.ts';

/** A longboard: a deck with rounded ends that sags in the middle, two axles, four soft wheels. Forward is -Z. */
function board(): THREE.Group {
  const group = new THREE.Group(), long = 0.5, wide = 0.118, line = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); line[i ? 'lineTo' : 'moveTo'](Math.sign(c) * Math.abs(c) ** 0.55 * wide, Math.sign(s) * Math.abs(s) ** 0.8 * long); }
  const deck = new THREE.ExtrudeGeometry(line, { depth: 0.012, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, steps: 1, curveSegments: 1 }).rotateX(-Math.PI / 2), p = deck.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.115 + 0.05 * (p.getZ(i) / long) ** 4 + 0.35 * p.getX(i) ** 2);
  deck.computeVertexNormals();
  const add = (g: THREE.BufferGeometry, color: number, roughness: number, metalness = 0) => { const m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ color, roughness, metalness })); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  add(deck, 0x8a5a30, 0.45); const grip = add(deck.clone().scale(0.93, 1, 0.95).translate(0, 0.0032, 0), 0x17171a, 0.95); grip.castShadow = false;
  for (const z of [-0.36, 0.36]) {
    add(new THREE.CylinderGeometry(0.009, 0.009, 0.23, 8).rotateZ(Math.PI / 2).translate(0, 0.043, z), 0x9a9da0, 0.35, 0.9); add(new THREE.CylinderGeometry(0.018, 0.03, 0.07, 10).translate(0, 0.08, z), 0x7d8083, 0.4, 0.9);
    for (const x of [-0.112, 0.112]) add(new THREE.LatheGeometry([[0, -0.024], [0.03, -0.024], [0.041, -0.017], [0.043, 0], [0.041, 0.017], [0.03, 0.024], [0, 0.024]].map(([r, y]) => new THREE.Vector2(r, y)), 20).rotateZ(Math.PI / 2).translate(x, 0.043, z), 0xd8923a, 0.5);
  }
  return group;
}

export function createRider(at?: (p: any, size: number) => any, rim?: any) {
  const group = new THREE.Group(), deck = board(), who = createPerson({ top: 'jacket', head: 'helmet', pack: true, colors: { top: 0xa8402c, trousers: 0x33425a, gear: 0xd9d4c6, pack: 0x4c5540, trim: 0x1d1e22, shoe: 0x8c8578, sole: 0xe4dfd2 } }, personPaint(at, rim));
  who.mesh.rotation.y = Math.PI / 2; // the left foot leads, the chest looks to the right of the road
  group.add(deck, who.mesh);
  return {
    group,
    /** Metres travelled, seconds, and how far he leans into the curve. */
    ride(metres: number, seconds: number, lean: number): void {
      const bump = Math.sin(metres * 1.9) * Math.sin(metres * 0.73) * 0.007, breath = Math.sin(seconds * 1.1), slow = Math.sin(seconds * 0.63 + 1), hard = Math.min(1, Math.abs(lean) * 2.4);
      deck.rotation.z = -lean * 0.35; // the wheels stay on the road
      const low = 0.885 - 0.085 * hard + 0.012 * breath + bump, over = 0.02 + 0.02 * slow;
      who.pose({
        hips: [over, low, -0.045 - lean * 0.12], lean: [0.12 + 0.1 * hard, 0.28, 0], back: [0.16 + 0.14 * hard, 0.22 + 0.05 * slow, -0.03 * slow], look: [1.2 + 0.05 * Math.sin(seconds * 0.4), -0.16],
        feet: { L: { at: [0.275, 0.218, 0.0], turn: 0.62, bend: [0.55, 0, 1] }, R: { at: [-0.27, 0.218, -0.01], turn: 0.05, bend: [-0.35, 0, 1] } },
        hands: {
          L: { at: [0.5 + 0.03 * slow, 1.02 + 0.16 * hard + 0.02 * breath, 0.26 - lean * 0.25], bend: [0.3, -1, -0.5], fingers: [0.85, -0.45, 0.5], palm: [0.1, -1, -0.1], grip: 0.25 },
          R: { at: [-0.4 - 0.12 * hard, 0.98 + 0.2 * hard - 0.02 * breath, 0.1 - lean * 0.3], bend: [-0.4, -0.6, -1], fingers: [-0.55, -0.8, 0.3], palm: [0.5, -0.6, 0], grip: 0.3 },
        },
      });
    },
  };
}
