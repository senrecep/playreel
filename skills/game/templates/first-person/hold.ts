// Poses the hands of the arms around a gun with code, for arms that come without a "holds a gun" clip.
// Directions are in the space of the gun: barrel -Z, up +Y, right +X.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

type P = [number, number, number];
export interface Grip {
  /** From the wrist to the knuckle of the middle finger. */
  fingers: P;
  /** Out of the palm. */
  palm: P;
  /** Bend in degrees of the three joints, from the index to the little finger. */
  curl: P[];
  /** Thumb in degrees: across the palm, then towards the fingers. */
  thumb: [number, number];
}
const { degToRad } = THREE.MathUtils, vec = (p: P) => new THREE.Vector3(...p);

/** Returns a copy of the arms with a one-frame clip called Hold, ready for createViewmodel. */
export function hold(arms: GLTF, right: Grip, left: Grip): GLTF {
  const scene = clone(arms.scene) as THREE.Group, tracks: THREE.KeyframeTrack[] = [];
  scene.updateMatrixWorld(true);
  const bone = (name: string) => { const b = scene.getObjectByName(name); if (!b) throw new Error(`No bone ${name}`); return b; };
  const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
  /** Turns a bone in world space and keeps the result as a track. */
  const turn = (b: THREE.Object3D, by: THREE.Quaternion) => {
    const world = by.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()));
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    b.updateMatrixWorld(true);
    const name = `${b.name}.quaternion`, old = tracks.findIndex((t) => t.name === name);
    if (old >= 0) tracks.splice(old, 1);
    tracks.push(new THREE.QuaternionKeyframeTrack(name, [0, 1], [...b.quaternion.toArray(), ...b.quaternion.toArray()]));
  };
  const about = (axis: THREE.Vector3, degrees: number) => new THREE.Quaternion().setFromAxisAngle(axis, degToRad(degrees));
  /** Columns: fingers, palm, and the side of the index finger. */
  const frame = (f: THREE.Vector3, p: THREE.Vector3) => {
    const x = f.clone().normalize(), y = p.clone().addScaledVector(x, -p.dot(x)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  };
  for (const [side, grip] of [['R', right], ['L', left]] as const) {
    const hand = bone(`Bip01_${side}_Hand`), finger = (n: string) => bone(`Bip01_${side}_Finger${n}`);
    const f = at(finger('2')).sub(at(hand)).normalize(), across = at(finger('1')).sub(at(finger('4')));
    const palm = side === 'R' ? across.cross(f) : f.clone().cross(across);
    palm.addScaledVector(f, -palm.dot(f)).normalize();
    const bend = f.clone().cross(palm);
    grip.curl.forEach((joints, i) => joints.forEach((degrees, j) => turn(finger(`${i + 1}${['', '1', '2'][j]}`), about(bend, degrees))));
    turn(finger('0'), about(f, (side === 'R' ? -1 : 1) * grip.thumb[0]));
    turn(finger('0'), about(palm, (side === 'R' ? 1 : -1) * grip.thumb[1]));
    // The clip looks along +Z, as a glTF body does, and the gun along -Z.
    const back = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    turn(hand, back.multiply(frame(vec(grip.fingers), vec(grip.palm))).multiply(frame(f, palm).invert()));
  }
  return { ...arms, scene, animations: [new THREE.AnimationClip('Hold', 1, tracks)] };
}
