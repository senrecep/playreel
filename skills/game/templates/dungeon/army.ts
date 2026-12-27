// A crowd that walks on the graphics card. Any SkinnedMesh with clips goes in, also one from a GLB file.
// The mixer plays each clip once at the start, and the matrices of all bones are written into a small texture: one row per moment.
// After that the processor only says what time it is. Every body reads its own row, so each one is at another moment of the clip.
import * as THREE from 'three/webgpu';
import { attribute, float, Fn, If, int, ivec2, mix, normalLocal, positionGeometry, positionLocal, positionPrevious, textureLoad, uniform, vec3, vec4 } from 'three/tsl';

/** Rows per second. Between two rows the matrices are mixed, so 30 is enough for a walk. */
const RATE = 30;
export interface Baked { texture: THREE.DataTexture; clips: Record<string, { row: number; rows: number; seconds: number }>; weights: number }

/** Plays every clip once and writes three rows of each bone matrix: 3 texels per bone. `root` is what the clips move, for a GLB file `gltf.scene`, and `skin` is one SkinnedMesh in it.
 *  The bodies come out in the space of `root`: many files hang the mesh under a node that is turned and a hundred times smaller, and the matrices hold that too. */
export function bake(root: THREE.Object3D, skin: THREE.SkinnedMesh, clips: THREE.AnimationClip[]): Baked {
  const { bones } = skin.skeleton, wide = bones.length * 3, mixer = new THREE.AnimationMixer(root), table: Baked['clips'] = {}, matrix = new THREE.Matrix4();
  const counts = clips.map((clip) => Math.max(2, Math.round(clip.duration * RATE) + 1)), rows = counts.reduce((a, b) => a + b, 0), data = new Float32Array(wide * rows * 4), home = new THREE.Matrix4();
  let row = 0;
  clips.forEach((clip, c) => {
    table[clip.name] = { row, rows: counts[c] - 1, seconds: clip.duration };
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1).play();
    action.clampWhenFinished = true;
    for (let i = 0; i < counts[c]; i++, row++) {
      mixer.setTime((clip.duration * i) / (counts[c] - 1));
      root.updateMatrixWorld(true);
      home.copy(root.matrixWorld).invert().multiply(skin.matrixWorld);
      bones.forEach((bone, b) => {
        // From the place of a point in the mesh to its place with this pose, as three does it for a SkinnedMesh.
        matrix.multiplyMatrices(bone.matrixWorld, skin.skeleton.boneInverses[b]).multiply(skin.bindMatrix).premultiply(skin.bindMatrixInverse).premultiply(home);
        const e = matrix.elements;
        for (let r = 0; r < 3; r++) data.set([e[r], e[r + 4], e[r + 8], e[r + 12]], (row * wide + b * 3 + r) * 4);
      });
    }
  });
  const texture = new THREE.DataTexture(data, wide, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  // A body whose points each hang on one bone needs a quarter of the reading.
  const w = skin.geometry.attributes.skinWeight;
  let weights = 1;
  for (let i = 0; i < w.count; i++) for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > 0.01) weights = Math.max(weights, k + 1);
  return { texture, clips: table, weights };
}

/** The clock of the crowd in seconds, and what it was one picture ago. */
export const crowdTime = uniform(0), crowdBefore = uniform(0);
/** Metres per second. The feet stand still on the floor only at the speed the clip was made for. */
export const crowdSpeed = uniform(1);

/** Moves the points of `material`. Each body needs two instanced attributes: `place` (x, height, z, turn) and `soul` (its own start in the clip 0..1,
 *  the second it is up and walking, its size, a number that says which parts it wears). A part with the attribute `part` n > 0 shows only when bit n of that number is set.
 *  `rise` is the clip that plays before that second. */
export function march(material: THREE.NodeMaterial, baked: Baked, walk: string, rise?: string): void {
  const place = attribute<'vec4'>('place', 'vec4'), soul = attribute<'vec4'>('soul', 'vec4');
  const index = attribute<'vec4'>('skinIndex', 'vec4'), weight = attribute<'vec4'>('skinWeight', 'vec4');
  const W = baked.clips[walk], R = rise ? baked.clips[rise] : undefined;
  /** Three rows of one bone at a moment between two rows of the texture. */
  const bone = (id: any, at: any) => {
    const low = at.floor(), part = at.sub(low), x = int(id).mul(3), y = int(low);
    const read = (r: number, dy: number) => textureLoad(baked.texture, ivec2(x.add(r), y.add(dy))) as any;
    return [0, 1, 2].map((r) => mix(read(r, 0), read(r, 1), part));
  };
  const pose = (at: any) => {
    const sum = [0, 1, 2].map(() => vec4(0).toVar());
    for (let k = 0; k < baked.weights; k++) {
      const rows = bone((index as any)['xyzw'[k]], at);
      rows.forEach((r, i) => sum[i].addAssign(baked.weights > 1 ? r.mul((weight as any)['xyzw'[k]]) : r));
    }
    return sum;
  };
  const c = place.w.cos(), s = place.w.sin();
  const turned = (v: any) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
  /** Point and normal at one time. */
  const stand = (t: any, wantNormal: boolean) => {
    const at = t.div(W.seconds).add(soul.x).fract().mul(W.rows).add(W.row).toVar();
    const rows = pose(at).map((r) => r.toVar()), p4 = vec4(positionGeometry, 1);
    if (R) {
      // Before it walks it climbs out of the floor. Afterwards this costs one question.
      const age = t.sub(soul.y).add(R.seconds).toVar();
      If(age.lessThan(R.seconds), () => {
        const up = pose(age.clamp(0, R.seconds - 0.001).div(R.seconds).mul(R.rows).add(R.row)), walks = age.smoothstep(R.seconds - 0.45, R.seconds);
        rows.forEach((r, i) => r.assign(mix(up[i], r, walks)));
      });
    }
    const p = vec3(rows[0].dot(p4), rows[1].dot(p4), rows[2].dot(p4)).mul(soul.z);
    // It climbs out at the place where its rank will be when it is ready, and joins it there.
    const late = soul.y.sub(t).max(0).mul(crowdSpeed);
    const out = turned(p).add(place.xyz).add(vec3(0, 0, late));
    if (!wantNormal) return { out };
    const n = vec4(normalLocal, 0);
    return { out, normal: turned(vec3(rows[0].dot(n), rows[1].dot(n), rows[2].dot(n))).normalize() };
  };
  material.positionNode = Fn(() => {
    const now = stand(crowdTime, true), part = attribute<'float'>('part', 'float');
    // What this body does not wear shrinks to one point.
    const worn = part.lessThan(0.5).or(soul.w.div(part.exp2()).add(0.001).floor().mod(2).greaterThan(0.5));
    const show = worn.select(float(1), float(0));
    normalLocal.assign(now.normal!);
    // `traa` and motion blur ask where this point was one picture ago. The way of the whole squad comes from its mesh, the pose from here.
    positionPrevious.assign(mix(place.xyz, stand(crowdBefore, false).out, show));
    positionLocal.assign(mix(place.xyz, now.out, show));
    return positionLocal;
  })();
}

export interface Soul { x: number; z: number; turn: number; phase: number; up: number; size: number; wears: number }
/** One squad: up to a few dozen bodies in one draw. Keep squads small, because a squad is drawn or left out as a whole, by the eye and by each side of each shadow. */
export function squad(shape: THREE.BufferGeometry, material: THREE.Material, souls: Soul[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(shape.index);
  for (const [name, a] of Object.entries(shape.attributes)) geometry.setAttribute(name, a);
  if (!shape.attributes.part) geometry.setAttribute('part', new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count), 1)); // a file of a model has none: all of it is worn
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(souls.flatMap((s) => [s.x, 0, s.z, s.turn])), 4));
  geometry.setAttribute('soul', new THREE.InstancedBufferAttribute(new Float32Array(souls.flatMap((s) => [s.phase, s.up, s.size, s.wears])), 4));
  const mesh = Object.assign(new THREE.Mesh(geometry, material), { count: souls.length });
  const box = new THREE.Box3();
  for (const s of souls) { box.expandByPoint(new THREE.Vector3(s.x - 0.7, 0, s.z - 0.7)); box.expandByPoint(new THREE.Vector3(s.x + 0.7, 2.4, s.z + 0.7)); }
  // The shape itself is one body at the origin. Without this the squad disappears as soon as that one is out of the picture.
  geometry.boundingBox = box; geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
