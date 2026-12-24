// Bursts, trails and camera shake for a 3D view. View only: no rule may read it.
// Everything is computed from a clock you pass in, so the same seed gives the same pictures. Works with WebGLRenderer and WebGPURenderer.
import * as THREE from 'three';
import { makeRng } from './rng.ts';
import { use } from './settings.ts';

let calm = false;
use('shake', (on) => { calm = !on; });

export interface Burst { color: number; count?: number; speed?: number; size?: number; life?: number; gravity?: number }

/** Call `update(t)` and then `shake(camera, t)` once per frame, after the camera is placed. */
export function createEffects(scene: THREE.Scene, most = 256, floor = 0) {
  const random = makeRng(1);
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5).scale(0.4, 1, 0.25), material, most);
  mesh.frustumCulled = false;
  // WebGPURenderer ignores colours that appear after the first frame, so make the buffer now.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  scene.add(mesh);
  const bits = Array.from({ length: most }, () => ({ born: 0, life: 0, size: 0, gravity: 0, from: new THREE.Vector3(), speed: new THREE.Vector3(), axis: new THREE.Vector3() }));
  const at = new THREE.Object3D(), tint = new THREE.Color();
  let next = 0, trauma = 0, last = 0;

  return {
    mesh,
    /** Shards that fly out from `where`. A full pool reuses the oldest ones. */
    burst(where: THREE.Vector3, t: number, { color, count = 14, speed = 4, size = 0.16, life = 0.5, gravity = -9.8 }: Burst): void {
      for (let i = 0; i < (calm ? count / 2 : count); i++) {
        const bit = bits[next], angle = random() * Math.PI * 2, up = random();
        bit.born = t; bit.life = life * (0.6 + random() * 0.4); bit.size = size * (0.5 + random()); bit.gravity = gravity;
        bit.from.copy(where);
        bit.speed.set(Math.cos(angle), 0.4 + up, Math.sin(angle)).multiplyScalar(speed * (0.4 + random() * 0.6));
        bit.axis.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
        mesh.setColorAt(next, tint.set(color));
        next = (next + 1) % most;
      }
      mesh.instanceColor!.needsUpdate = true;
    },
    /** 0.15 for a small event, 0.4 for a hit, 0.7 for an explosion. Several add up, and never pass 1. */
    kick(amount: number): void { if (!calm) trauma = Math.min(1, trauma + amount); },
    update(t: number): void {
      if (t < last) { trauma = 0; for (const bit of bits) bit.life = 0; }
      trauma = Math.max(0, trauma - Math.max(0, t - last) * 1.4);
      last = t;
      bits.forEach((bit, i) => {
        const age = t - bit.born, left = bit.life > 0 ? 1 - age / bit.life : 0;
        at.scale.setScalar(left > 0 ? bit.size * Math.sqrt(left) : 0);
        at.position.copy(bit.from).addScaledVector(bit.speed, age);
        at.position.y = Math.max(floor + 0.03, at.position.y + (bit.gravity * age * age) / 2);
        at.quaternion.setFromAxisAngle(bit.axis, age * 14);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    /** `reach` is the most it moves, in metres. Set the camera position again every frame, or the shake adds up. */
    shake(camera: THREE.Camera, t: number, reach = 0.3): void {
      const power = trauma * trauma * reach;
      camera.translateX(power * Math.sin(t * 71) * Math.cos(t * 43));
      camera.translateY(power * Math.sin(t * 59 + 1) * Math.cos(t * 37));
    },
  };
}

/** A ribbon behind a fast thing. It keeps the last `seconds`, whatever the frame rate is. */
export function createTrail(scene: THREE.Scene, color: number, width = 0.3, seconds = 0.35, points = 24) {
  const geometry = new THREE.BufferGeometry(), place = new Float32Array(points * 6), shade = new Float32Array(points * 8), order: number[] = [];
  for (let i = 0; i < points; i++) {
    for (const k of [0, 1]) shade.set([1, 1, 1, (1 - i / (points - 1)) * 0.7], (i * 2 + k) * 4);
    if (i < points - 1) { const a = i * 2; order.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 4));
  geometry.setIndex(order);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const path: THREE.Vector3[] = [], along = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3();
  let last = -1;

  return {
    mesh,
    /** Call after a jump to another place or a restart, or the ribbon crosses the whole level. */
    reset(): void { path.length = 0; last = -1; },
    update(head: THREE.Vector3, camera: THREE.Camera, t: number): void {
      if (t < last || t - last > seconds) path.length = 0;   // a new round, or a jump in time
      if (!path.length) for (let i = 0; i < points; i++) path.push(head.clone());
      if (last < 0 || t - last >= seconds / points || t < last) { path.unshift(path.pop()!.copy(head)); last = t; }
      path[0].copy(head);
      for (let i = 0; i < points; i++) {
        along.subVectors(path[Math.max(0, i - 1)], path[Math.min(points - 1, i + 1)]);
        side.crossVectors(along, look.subVectors(camera.position, path[i]));
        const half = side.lengthSq() > 1e-10 ? (width / 2) * (1 - i / (points - 1)) : 0;
        side.normalize().multiplyScalar(half);
        path[i].clone().add(side).toArray(place, i * 6);
        path[i].clone().sub(side).toArray(place, i * 6 + 3);
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
