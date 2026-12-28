// A stand-in person of the right size, made of capsules. His feet stand on the ground they touch and do not slide. For a real one: characters.md in playreel:assets.
import * as THREE from 'three/webgpu';
import { interleavedGradientNoise, screenCoordinate, uniform } from 'three/tsl';
import { ahead, floorAt, type Place } from './follow.ts';
import type { Body } from './walk.ts';

const STRIDE = 1.7; // Metres for a left and a right step together.
const HIP = 0.82, BONE = 0.43, DOWN = new THREE.Vector3(0, -1, 0);

export function createFigure(scene: THREE.Scene, place: Place) {
  const solid = uniform(1), man = new THREE.Group();
  // A camera pushed against his back sees through him, by leaving out dots. Real transparency would sort his arms and legs wrongly.
  const paint = (color: number, roughness = 0.85) => Object.assign(new THREE.MeshStandardNodeMaterial({ color, roughness }), {
    maskNode: interleavedGradientNoise(screenCoordinate.xy).lessThan(solid), maskShadowNode: uniform(1).greaterThan(0),
  });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, to: THREE.Object3D = man, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  const limb = (radius: number, long: number) => new THREE.CapsuleGeometry(radius, long, 6, 14).translate(0, -long / 2, 0); // Hangs from its upper end.
  const coat = paint(0xb8432f), cloth = paint(0x2f3b52), skin = paint(0xc08a68), leather = paint(0x5a3a26), wool = paint(0xe8d9b5);
  const chest = new THREE.Group();
  man.add(chest);
  add(new THREE.CapsuleGeometry(0.165, 0.36, 8, 18), coat, chest, 0, 0.3).scale.z = 0.8;
  add(new THREE.TorusGeometry(0.11, 0.045, 8, 18).rotateX(Math.PI / 2), wool, chest, 0, 0.56);
  add(new THREE.SphereGeometry(0.115, 20, 16), skin, chest, 0, 0.73, -0.01);
  add(new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, 1.6), cloth, chest, 0, 0.755, 0.01);
  add(new THREE.BoxGeometry(0.28, 0.34, 0.15), leather, chest, 0, 0.33, 0.2); // A pack on his back, so one sees at once which way he looks.
  const arms = [-1, 1].map((side) => {
    const upper = add(limb(0.052, 0.25), coat, chest, side * 0.22, 0.48), lower = add(limb(0.042, 0.23), coat, upper, 0, -0.26);
    add(new THREE.SphereGeometry(0.048, 10, 8), skin, lower, 0, -0.27);
    return { side, upper, lower };
  });
  const legs = [-1, 1].map((side) => ({
    side, thigh: add(limb(0.075, BONE), cloth), shin: add(limb(0.056, BONE), cloth), shoe: add(new THREE.BoxGeometry(0.11, 0.08, 0.25).translate(0, 0.04, -0.05), leather),
  }));
  scene.add(man);

  const hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3(), way = new THREE.Vector3();
  const point = (mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => { mesh.position.copy(from); mesh.quaternion.setFromUnitVectors(DOWN, way.subVectors(to, from).normalize()); };
  return {
    update(body: Body, seen: number): void {
      solid.value = seen;
      const y = body.y - body.stair, [fx, , fz] = ahead(body.yaw), speed = Math.hypot(body.vx, body.vz), goes = body.ground ? Math.min(1, speed / 1.5) : 0;
      man.position.set(body.x, y, body.z);
      man.rotation.y = body.yaw;
      let lowest = 0;
      const steps = legs.map(({ side }) => {
        // The first half of the round the foot stands: it goes back under him exactly as fast as he goes on. The second half it swings to the front.
        const part = (((body.way / STRIDE + (side > 0 ? 0.5 : 0)) % 1) + 1) % 1, swing = Math.max(0, part * 2 - 1), smooth = swing * swing * (3 - 2 * swing);
        const on = body.ground ? (part < 0.5 ? 0.25 - part : smooth / 2 - 0.25) * STRIDE * goes : side * 0.2 + 0.05;
        const floor = floorAt(place, body.x + fx * on, body.z + fz * on, body.y + 0.45) - y, under = body.ground ? THREE.MathUtils.clamp(floor, -0.4, 0.4) : 0.16 + side * 0.06;
        lowest = Math.min(lowest, under);
        return { on, under: under + Math.sin(Math.PI * swing) * 0.17 * goes, swing };
      });
      const bob = Math.abs(Math.cos((2 * Math.PI * body.way) / STRIDE)) * 0.035 * goes, high = HIP + lowest * 0.8 - bob; // He sinks until the lower foot reaches the ground.
      legs.forEach(({ side, thigh, shin, shoe }, i) => {
        const { on, under, swing } = steps[i];
        hip.set(side * 0.1, high, 0);
        foot.set(side * 0.1, under + 0.08, -on);
        const long = Math.min(hip.distanceTo(foot), BONE * 2 - 0.004);
        foot.sub(hip).setLength(long).add(hip);
        knee.addVectors(hip, foot).multiplyScalar(0.5);
        way.subVectors(foot, hip).normalize();
        const bend = Math.sqrt(BONE * BONE - (long * long) / 4); // Knees bend forward, which is -Z.
        knee.y -= way.z * bend; knee.z += way.y * bend;
        point(thigh, hip, knee); point(shin, knee, foot);
        shoe.position.copy(foot); shoe.position.y -= 0.08;
        shoe.rotation.x = body.ground ? -Math.sin(Math.PI * swing) * 0.5 * goes : -0.4;
      });
      chest.position.y = high;
      chest.rotation.x = -0.02 - speed * 0.022;
      const beat = Math.cos((2 * Math.PI * body.way) / STRIDE);
      for (const { side, upper, lower } of arms) {
        upper.rotation.set(body.ground ? side * beat * 0.55 * goes : 0.5, 0, side * (body.ground ? 0.1 : 0.55));
        lower.rotation.x = 0.12 + goes * 0.5;
      }
    },
  };
}
