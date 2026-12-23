// The arms and the gun of the player. The gun leads and the hands follow with two-bone IK, so one clip with a gun
// pose is enough for every gun, and recoil and reload need no clips at all. View only: the rules live in sim.ts.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

type Point = [x: number, y: number, z: number];
export interface GunSetup {
  /** Metres, barrel along -Z. */
  gun: THREE.Object3D;
  /** Where the palms are, in the space of the gun. */
  grip: Point; fore: Point;
  /** The top of the rear and of the front sight, in the space of the gun. When the player aims, both are on the middle of the picture. */
  rear: Point; front: Point;
  /** Metres from the eye to the rear sight when the player aims. */
  eye?: number;
  /** Where the gun is when the player does not aim, in the space of the camera. */
  hip: Point;
  /** For the reload: the part that comes out, and where the hand takes it. */
  magazine?: THREE.Object3D; magazineAt?: Point;
}
/** The bones of Rocketbox bodies, as three.js names them. Print the names of your own body and change these. */
const BONES = { head: 'Bip01_Head', upper: 'Bip01_*_UpperArm', lower: 'Bip01_*_Forearm', hand: 'Bip01_*_Hand', middle: 'Bip01_*_Finger2' };

const vec = (p?: Point) => new THREE.Vector3(...(p ?? [0, 0, 0]));
const place = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const facing = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** Bends the upper and the lower bone until the end bone is at `target` with the rotation `turn`. The elbow goes towards `pole`. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, turn: THREE.Quaternion, pole: THREE.Vector3): void {
  const a = place(upper), ab = a.distanceTo(place(lower)), bc = place(lower).distanceTo(place(end));
  const to = target.clone().sub(a), d = clamp(to.length(), Math.abs(ab - bc) + 1e-3, ab + bc - 1e-3);
  to.normalize();
  const side = pole.clone().sub(a);
  side.addScaledVector(to, -side.dot(to)).normalize();
  const cos = (ab * ab + d * d - bc * bc) / (2 * ab * d);
  const elbow = a.clone().addScaledVector(to, cos * ab).addScaledVector(side, Math.sqrt(1 - cos * cos) * ab);
  const set = (bone: THREE.Object3D, world: THREE.Quaternion) => {
    bone.quaternion.copy(facing(bone.parent!).invert().multiply(world));
    bone.updateWorldMatrix(false, true);
  };
  const point = (bone: THREE.Object3D, child: THREE.Object3D, want: THREE.Vector3) => {
    const from = place(bone), now = place(child).sub(from).normalize();
    set(bone, new THREE.Quaternion().setFromUnitVectors(now, want.clone().sub(from).normalize()).multiply(facing(bone)));
  };
  point(upper, lower, elbow);
  point(lower, end, a.addScaledVector(to, d));
  set(end, turn);
}

/** `arms` comes from character.py: `--only "body=left upper arm+right upper arm"` and a clip that holds and aims a gun. */
export function createViewmodel(camera: THREE.PerspectiveCamera, arms: GLTF, clip: string, setup: GunSetup, bones = BONES) {
  const body = arms.scene, find = (name: string, side = '') => {
    const bone = body.getObjectByName(name.replace('*', side));
    if (!bone) throw new Error(`No bone ${name.replace('*', side)}`);
    return bone;
  };
  const pose = THREE.AnimationClip.findByName(arms.animations, clip);
  if (!pose) throw new Error(`No clip ${clip}. There are: ${arms.animations.map((a) => a.name).join(', ')}`);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(pose).play();
  mixer.setTime(0.05);
  body.updateMatrixWorld(true);

  // glTF bodies look along +Z and cameras along -Z. The eyes are a little above and before the head bone.
  const about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const hands = ['R', 'L'].map((side) => {
    const hand = find(bones.hand, side);
    return {
      upper: find(bones.upper, side), lower: find(bones.lower, side), hand, turn: about.clone().multiply(facing(hand)),
      palm: hand.worldToLocal(place(find(bones.middle, side))).multiplyScalar(0.85).multiply(hand.getWorldScale(new THREE.Vector3())),
    };
  });
  body.position.copy(place(find(bones.head)).add(new THREE.Vector3(0, 0.08, 0.09)).applyQuaternion(about).negate());
  body.quaternion.copy(about);
  body.traverse((o) => { o.frustumCulled = false; });

  const gun = new THREE.Group(), hip = vec(setup.hip), level = new THREE.Quaternion();
  level.setFromUnitVectors(vec(setup.front).sub(vec(setup.rear)).normalize(), new THREE.Vector3(0, 0, -1));
  const sights = vec(setup.rear).applyQuaternion(level).negate().setZ(-(setup.eye ?? 0.4) - setup.rear[2]), moved = new THREE.Quaternion(), turn = new THREE.Euler();
  gun.add(setup.gun);
  camera.add(body, gun);
  const grip = vec(setup.grip), fore = vec(setup.fore), magazineAt = vec(setup.magazineAt), magazineHome = setup.magazine?.position.clone();
  // The left hand during a reload: to the magazine, down to the belt, back with a new one, back to the gun.
  const belt = magazineAt.clone().add(vec([-0.08, -0.35, 0.12]));
  const path: [number, THREE.Vector3][] = [[0, fore], [0.18, magazineAt], [0.4, belt], [0.62, magazineAt], [0.72, magazineAt], [1, fore]];
  let aim = 0, back = 0, speed = 0, walked = 0, yaw = 0, pitch = 0;

  return {
    gun,
    /** Call it for each shot. */
    kick(strength = 1): void { speed += 2.2 * strength; },
    /** `aiming` 0 to 1, `walk` in m/s, `reload` 0 to 1 while it lasts, `turned` how far the look moved in this frame, in radians. */
    update(dt: number, { aiming = 0, walk = 0, reload = 0, turned = [0, 0] as [number, number] } = {}): void {
      aim += (aiming - aim) * (1 - Math.exp(-dt * 14));
      // A spring brings the gun back. Small steps keep it stable when a frame is late.
      for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) { speed += (-420 * back - 26 * speed) / 240; back += speed / 240; }
      walked += walk * dt;
      const loose = 1 - 0.85 * aim, follow = 1 - Math.exp(-dt * 10);
      yaw += (clamp(turned[0] * 1.5, -0.06, 0.06) - yaw) * follow;
      pitch += (clamp(turned[1] * 1.5, -0.06, 0.06) - pitch) * follow;
      const bob = Math.min(1, walk / 4) * loose, tilt = Math.sin(Math.PI * smoothstep(reload, 0, 1));
      gun.position.lerpVectors(hip, sights, aim).add(vec([
        Math.sin(walked * 2.2) * 0.012 * bob - tilt * 0.05, tilt * 0.08 - Math.abs(Math.cos(walked * 2.2)) * 0.012 * bob, back * lerp(1, 0.6, aim)]));
      moved.setFromEuler(turn.set(back * lerp(0.9, 0.12, aim) + tilt * 0.35 + pitch * loose, yaw * loose, -tilt * 0.6));
      gun.quaternion.identity().slerp(level, aim).premultiply(moved);
      gun.updateWorldMatrix(true, true);

      let i = path.findIndex(([t]) => reload < t);
      if (i < 1) i = path.length - 1;
      const [t0, p0] = path[i - 1], [t1, p1] = path[i];
      const left = p0.clone().lerp(p1, reload > 0 && reload < 1 ? smoothstep((reload - t0) / (t1 - t0), 0, 1) : 0);
      if (reload <= 0 || reload >= 1) left.copy(fore);
      if (setup.magazine && magazineHome) {
        setup.magazine.position.copy(magazineHome);
        if (reload > 0.18 && reload < 0.62) setup.magazine.position.add(left).sub(magazineAt);
      }
      hands.forEach(({ upper, lower, hand, turn, palm }, n) => {
        const world = facing(gun).multiply(turn), at = gun.localToWorld((n ? left : grip).clone());
        reach(upper, lower, hand, at.sub(palm.clone().applyQuaternion(world)), world, camera.localToWorld(vec([n ? -0.45 : 0.5, -1, 0])));
      });
    },
  };
}
