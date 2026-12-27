// Runs inside a game that has three and templates/dungeon: node tests/crowd.ts
// Exporters hang mesh and bones under a node that is a hundred times smaller and lies on its back. The crowd must come out as three itself draws it.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { bake } from '../src/army.ts';

const shape = new THREE.BoxGeometry(40, 20, 180, 1, 1, 4).translate(0, 0, 90), points = shape.attributes.position, n = points.count; // centimetres, and z is up
const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
for (let i = 0; i < n; i++) { index[i * 4 + 1] = 1; weight[i * 4 + 1] = Math.max(0, points.getZ(i) / 180); weight[i * 4] = 1 - weight[i * 4 + 1]; }
shape.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); shape.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
const file = new THREE.Group(), armature = new THREE.Group(), hips = new THREE.Bone(), chest = new THREE.Bone(), body = new THREE.SkinnedMesh(shape, new THREE.MeshBasicMaterial());
file.position.set(3, 0, 1); armature.scale.setScalar(0.01); armature.rotation.x = -Math.PI / 2;
hips.name = 'hips'; chest.name = 'chest'; chest.position.z = 90;
file.add(armature); armature.add(hips, body); hips.add(chest);
file.updateMatrixWorld(true);
const local = (bone: THREE.Bone) => new THREE.Matrix4().copy(body.matrixWorld).invert().multiply(bone.matrixWorld).invert();
body.bind(new THREE.Skeleton([hips, chest], [local(hips), local(chest)]), new THREE.Matrix4()); // as GLTFLoader does it

const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.8).toArray();
const { texture, clips } = bake(file, body, [new THREE.AnimationClip('bow', 1, [new THREE.QuaternionKeyframeTrack('chest.quaternion', [0, 1], [0, 0, 0, 1, ...turn])])]);
const data = texture.image.data as Float32Array, wide = texture.image.width, crowd = new THREE.Box3();
for (const [seconds, row] of [[0, clips.bow.row], [1, clips.bow.row + clips.bow.rows]]) {
  chest.quaternion.set(0, 0, 0, 1); if (seconds) chest.quaternion.fromArray(turn);
  file.updateMatrixWorld(true);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector4(points.getX(i), points.getY(i), points.getZ(i), 1), baked = new THREE.Vector3();
    for (let bone = 0; bone < 2; bone++) for (let axis = 0; axis < 3; axis++) {
      const at = (row * wide + bone * 3 + axis) * 4;
      baked.setComponent(axis, baked.getComponent(axis) + new THREE.Vector4(...data.slice(at, at + 4)).dot(p) * weight[i * 4 + bone]);
    }
    const drawn = file.worldToLocal(body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(points, i)).applyMatrix4(body.matrixWorld));
    assert.ok(baked.distanceTo(drawn) < 1e-4, `point ${i} at second ${seconds}: the crowd has ${baked.toArray()}, three draws ${drawn.toArray()}`);
    if (!seconds) crowd.expandByPoint(baked);
  }
}
const [x, y, z] = crowd.getSize(new THREE.Vector3()).toArray();
assert.ok(Math.abs(x - 0.4) < 1e-3 && Math.abs(y - 1.8) < 1e-3 && Math.abs(z - 0.2) < 1e-3, `a body of ${x} x ${y} x ${z} m`);
console.log('the crowd stands as three draws it');
