// The buildings of kit.ts in three.js: one mesh and one draw for each building. Works with both renderers.
import * as THREE from 'three';
import { assemble, BAY, merge, PLANS } from './kit.ts';
import { makeRng } from './rng.ts';

/** Sets the plans side by side along x from 0, their south sides at z = 0. For the other side of the street `scene` is a group that is turned. `paint(true)` shows each kind of piece in a colour of its own. */
export function createHouses(scene: THREE.Object3D, seed = 1, gap = 2, plans = PLANS) {
  const random = makeRng(seed), material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), tint = new THREE.Color();
  let x = 0;
  const houses = plans.map((plan) => {
    const { color, kinds, index, ...rest } = merge(assemble(plan, random), plan.wall), geometry = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(rest)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
    const [plain, loud] = [color, kinds].map((list) => new Float32Array(list.flatMap((hex) => tint.setHex(hex).toArray())));
    geometry.setAttribute('color', new THREE.BufferAttribute(plain.slice(), 3));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = plan.name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, 0, -plan.rows.length * BAY);
    x += Math.max(...plan.rows.map((row) => row.length)) * BAY + gap;
    scene.add(mesh);
    return { mesh, plain, loud };
  });
  return {
    meshes: houses.map((h) => h.mesh), material,
    paint(kinds: boolean): void {
      for (const { mesh, plain, loud } of houses) { const color = mesh.geometry.attributes.color as THREE.BufferAttribute; color.copyArray(kinds ? loud : plain); color.needsUpdate = true; }
    },
  };
}
