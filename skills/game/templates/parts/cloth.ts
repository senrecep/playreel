// Cloth for a cape, flag, coat tail or scarf: a grid of points that hang on an object, with wind and simple bodies to lie on.
// View only: no rule may read where the cloth is.
import * as THREE from 'three';

export interface ClothOptions {
  /** The bone or object that carries it. */
  anchor: THREE.Object3D;
  /** Where a point is in the world now. `u` goes across, `v` goes down, both 0..1. The distances between the points become the size of the cloth. */
  place(u: number, v: number): THREE.Vector3;
  /** Which points stay fixed to the anchor. Keep them outside the solids, or the next row is pushed up into spikes. The top row by default; `(u) => u === 0` for a flag. */
  pinned?(u: number, v: number): boolean;
  /** What it cannot pass: a sphere at `from`, or a capsule from `from` to `to`. Use a radius 2 or 3 cm larger than the limb, because the skin can come through between two points. */
  solids?: { from: THREE.Object3D; to?: THREE.Object3D; radius: number }[];
  material: THREE.Material;
  across?: number; down?: number;
}

const STEP = 1 / 120, ROUNDS = 6;

/** Add `mesh` to the scene itself, not to the person: its points are in world space. */
export function createCloth({ anchor, place, pinned = (_u, v) => v === 0, solids = [], material, across = 12, down = 16 }: ClothOptions) {
  const geometry = new THREE.PlaneGeometry(1, 1, across, down), count = (across + 1) * (down + 1);
  const now = geometry.attributes.position.array as Float32Array, before = new Float32Array(count * 3), home = new Float32Array(count * 3);
  const normal = geometry.attributes.normal as THREE.BufferAttribute, free = new Float32Array(count).fill(1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // the points leave the bounds that three.js measured
  material.side = THREE.DoubleSide;

  const p = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  anchor.updateWorldMatrix(true, false);
  const matrix = anchor.matrixWorld.clone(), last = matrix.clone(), back = matrix.clone().invert();
  for (let i = 0; i < count; i++) {
    const u = (i % (across + 1)) / across, v = Math.floor(i / (across + 1)) / down;
    p.copy(place(u, v)).toArray(now, i * 3);
    p.applyMatrix4(back).toArray(home, i * 3);
    if (pinned(u, v)) free[i] = 0;
  }
  before.set(now);
  geometry.computeVertexNormals();
  // Threads: next to each other, across the corners against shear, and two apart against sharp folds.
  const threads: { i: number; j: number; rest: number; stiff: number }[] = [];
  for (let i = 0; i < count; i++) for (const [x, y, stiff] of [[1, 0, 1], [0, 1, 1], [1, 1, 0.5], [-1, 1, 0.5], [2, 0, 0.15], [0, 2, 0.15]]) {
    const col = i % (across + 1) + x, row = Math.floor(i / (across + 1)) + y, j = row * (across + 1) + col;
    if (col < 0 || col > across || row > down || !(free[i] + free[j])) continue;
    threads.push({ i: i * 3, j: j * 3, stiff, rest: p.fromArray(now, i * 3).distanceTo(q.fromArray(now, j * 3)) });
  }

  let left = 0, time = 0;
  const cloth = {
    mesh,
    /** Metres per second in the world. It swells and drops by `gust` (0..1) in waves that travel over the cloth. */
    wind: new THREE.Vector3(), gust: 0.5,
    /** Puts it back in its first shape on the anchor. Call it after a teleport or a cut. */
    reset(): void {
      anchor.updateWorldMatrix(true, false);
      for (let i = 0; i < count; i++) p.fromArray(home, i * 3).applyMatrix4(anchor.matrixWorld).toArray(now, i * 3);
      before.set(now);
      last.copy(anchor.matrixWorld);
    },
    /** Each frame, after the mixer or the ragdoll has moved the bones. */
    update(dt: number): void {
      left += Math.min(dt, 0.05);
      const steps = Math.floor(left / STEP);
      if (!steps) return;
      left -= steps * STEP;
      anchor.updateWorldMatrix(true, false);
      matrix.copy(anchor.matrixWorld);
      const bodies = solids.map(({ from, to = from, radius }) => {
        const start = from.getWorldPosition(new THREE.Vector3());
        return { start, line: to.getWorldPosition(new THREE.Vector3()).sub(start), radius };
      });
      for (let s = 1; s <= steps; s++) step(s / steps, bodies);
      last.copy(matrix);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    dispose(): void { geometry.dispose(); mesh.removeFromParent(); },
  };

  function step(part: number, bodies: { start: THREE.Vector3; line: THREE.Vector3; radius: number }[]): void {
    time += STEP;
    for (let i = 0; i < count; i++) {
      p.fromArray(now, i * 3);
      if (!free[i]) {
        // The bone moves once per frame, so the pins glide there over the steps, or the cloth shakes.
        a.fromArray(home, i * 3).applyMatrix4(last).lerp(b.fromArray(home, i * 3).applyMatrix4(matrix), part).toArray(now, i * 3);
        continue;
      }
      a.copy(p).sub(q.fromArray(before, i * 3));
      p.toArray(before, i * 3);
      const wave = Math.sin(time * 2.1 + p.x) * 0.5 + Math.sin(time * 5.3 - p.x * 4 - p.z * 4 + p.y * 3) * 0.5;
      // Air pushes only against the face of the cloth. This also brakes it when it swings.
      b.fromBufferAttribute(normal, i);
      const air = q.copy(cloth.wind).multiplyScalar(1 + cloth.gust * wave).addScaledVector(a, -1 / STEP).dot(b) * 5;
      p.addScaledVector(a, 0.995).addScaledVector(b, air * STEP * STEP);
      p.y -= 9.81 * STEP * STEP;
      p.toArray(now, i * 3);
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (const { i, j, rest, stiff } of threads) {
        const x = now[j] - now[i], y = now[j + 1] - now[i + 1], z = now[j + 2] - now[i + 2], fi = free[i / 3], fj = free[j / 3];
        const long = Math.hypot(x, y, z) || 1e-6, pull = (long - rest) / long / (fi + fj) * stiff;
        now[i] += x * pull * fi; now[i + 1] += y * pull * fi; now[i + 2] += z * pull * fi;
        now[j] -= x * pull * fj; now[j + 1] -= y * pull * fj; now[j + 2] -= z * pull * fj;
      }
      if (round < ROUNDS - 2) continue; // the last rounds are enough for the bodies, and they cost the most
      // shortcut: the cloth does not collide with itself or the floor, upgrade to a cloth solver for a robe or a sail.
      for (let i = 0; i < count; i++) if (free[i]) for (const { start, line, radius } of bodies) {
        a.fromArray(now, i * 3).sub(start);
        a.addScaledVector(line, -THREE.MathUtils.clamp(a.dot(line) / (line.lengthSq() || 1), 0, 1));
        const deep = radius - a.length();
        if (deep <= 0) continue;
        p.fromArray(now, i * 3).addScaledVector(a.normalize(), deep).toArray(now, i * 3);
        // Friction: it loses a part of its speed where it touches.
        q.fromArray(before, i * 3).lerp(p, 0.1).toArray(before, i * 3);
      }
    }
  }
  return cloth;
}
