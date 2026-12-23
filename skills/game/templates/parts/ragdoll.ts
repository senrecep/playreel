// A person who falls: the animated skeleton becomes a physical body, and muscles still pull it towards the clip.
// View only: the rules decide that he falls, this shows how.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

/** The bones of Rocketbox bodies, as three.js names them. Print the names of your own body and change these. Fingers, neck and collar bones keep the pose they have at the start. */
export const BONES = {
  pelvis: 'Bip01_Pelvis', belly: 'Bip01_Spine1', chest: 'Bip01_Spine2', head: 'Bip01_Head',
  upperArm: 'Bip01_*_UpperArm', lowerArm: 'Bip01_*_Forearm', hand: 'Bip01_*_Hand',
  thigh: 'Bip01_*_Thigh', calf: 'Bip01_*_Calf', foot: 'Bip01_*_Foot',
};
type Name = keyof typeof BONES;
interface Rule {
  name: Name; on?: Name;
  /** Ball joint: how far it turns, in degrees, around a middle that is `forward` degrees before the bind pose. */
  most?: number; forward?: number;
  /** Hinge: 1 bends forward, -1 backward, up to `most` degrees and never past straight. */
  bend?: 1 | -1;
  /** What it is, and what it touches besides the world. Upper arms, thighs and the body overlap, so they ignore each other. */
  is: number; hits: number;
}
const HIPS = 0x0800, BODY = 0x1000, SLEEVE = 0x2000, ARM = 0x4000, THIGH = 0x8000, LEG = 0x0400, WORLD = 0x03ff;
const RULES: Rule[] = [
  { name: 'pelvis', is: HIPS, hits: ARM },
  { name: 'belly', on: 'pelvis', most: 25, forward: 12, is: HIPS, hits: ARM },
  { name: 'chest', on: 'belly', most: 25, forward: 12, is: BODY, hits: ARM | THIGH | LEG },
  { name: 'head', on: 'chest', most: 35, is: BODY, hits: ARM | THIGH | LEG },
  { name: 'upperArm', on: 'chest', most: 95, forward: 30, is: SLEEVE, hits: 0 },
  { name: 'lowerArm', on: 'upperArm', bend: 1, most: 145, is: ARM, hits: HIPS | BODY | THIGH | LEG },
  { name: 'hand', on: 'lowerArm', most: 60, is: ARM, hits: HIPS | BODY | THIGH | LEG },
  { name: 'thigh', on: 'pelvis', most: 55, forward: 25, is: THIGH, hits: BODY | ARM },
  { name: 'calf', on: 'thigh', bend: -1, most: 140, is: LEG, hits: BODY | ARM | LEG },
  { name: 'foot', on: 'calf', most: 35, is: LEG, hits: BODY | ARM | LEG },
];
const AXES = [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ];
const X = new THREE.Vector3(1, 0, 0), ZERO = new THREE.Vector3(), unbind = new THREE.Quaternion(), { clamp, degToRad } = THREE.MathUtils;

interface Part {
  rule: Rule; bone: THREE.Object3D; on?: Part; points: Float32Array;
  /** The rotation and place of the bone in the bind pose. A body has no rotation there, so all limits are in the axes of the person. */
  bind: THREE.Quaternion; place: THREE.Vector3; middle: THREE.Quaternion;
  axis: THREE.Vector3; low: number; high: number;
  clip: THREE.Quaternion; wrote: THREE.Quaternion; now: THREE.Quaternion;
  body?: RAPIER.RigidBody; joint?: RAPIER.ImpulseJoint;
}

/** The rotation that the body of this part has when it follows the clip. */
const posed = (part: Part, out = new THREE.Quaternion()) => part.bone.getWorldQuaternion(out).multiply(unbind.copy(part.bind).invert());

/** The outermost points of the skin that hangs on each part, so every body, coat and shoe gets colliders that fit, fists too. */
function fit(model: THREE.Object3D, parts: Part[]): void {
  const ways: THREE.Vector3[] = [], v = new THREE.Vector3();
  for (let i = 0; i < 125; i++) {
    const way = new THREE.Vector3(i % 5 - 2, Math.floor(i / 5) % 5 - 2, Math.floor(i / 25) - 2);
    if (Math.max(...way.toArray().map(Math.abs)) === 2) ways.push(way);
  }
  const far = parts.map(() => ways.map(() => -Infinity));
  model.traverse((mesh) => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;
    mesh.frustumCulled = false;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const owners = mesh.skeleton.bones.map((bone: THREE.Bone, b) => {
      let up: THREE.Object3D | null = bone, part: Part | undefined;
      while (up && !(part = parts.find((p) => p.bone === up))) up = up.parent;
      if (!part) return;
      const local = new THREE.Matrix4().compose(part.bone.getWorldPosition(v), posed(part), new THREE.Vector3(1, 1, 1)).invert();
      return { part, i: parts.indexOf(part), local: local.multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix) };
    });
    for (let n = 0; n < position.count; n++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(n, k) > skinWeight.getComponent(n, best)) best = k;
      const owner = owners[skinIndex.getComponent(n, best)];
      if (!owner) continue;
      v.fromBufferAttribute(position, n).applyMatrix4(owner.local);
      const { part: { points }, i } = owner;
      ways.forEach((way, w) => { const d = way.dot(v); if (d > far[i][w]) { far[i][w] = d; v.toArray(points, w * 3); } });
    }
  });
}

/** Call it once after loading, with a model that looks along +Z in its bind pose, as glTF bodies do. */
export function createRagdoll(world: RAPIER.World, model: THREE.Object3D, bones = BONES) {
  const parts: Part[] = [], bind = new Map<THREE.Object3D, THREE.Matrix4>();
  model.updateWorldMatrix(true, true);
  model.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.bones.forEach((b, i) => bind.set(b, o.skeleton.boneInverses[i].clone().invert())); });
  for (const side of ['L', 'R']) for (const rule of RULES) {
    const paired = bones[rule.name].includes('*');
    if (!paired && side === 'R') continue;
    const bone = model.getObjectByName(bones[rule.name].replace('*', side)), matrix = bone && bind.get(bone);
    if (!bone || !matrix) throw new Error(`No skinned bone ${bones[rule.name].replace('*', side)}`);
    const part: Part = {
      rule, bone, on: [...parts].reverse().find((p) => p.rule.name === rule.on), points: new Float32Array(98 * 3),
      bind: new THREE.Quaternion(), place: new THREE.Vector3(), axis: new THREE.Vector3(), low: 0, high: 0,
      middle: new THREE.Quaternion().setFromAxisAngle(X, degToRad((rule.forward ?? 0) * (rule.name === 'belly' || rule.name === 'chest' ? 1 : -1))),
      clip: new THREE.Quaternion(), wrote: new THREE.Quaternion(), now: new THREE.Quaternion(),
    };
    matrix.decompose(part.place, part.bind, new THREE.Vector3());
    parts.push(part);
  }
  for (const part of parts) if (part.rule.bend) {
    const end = parts.find((p) => p.on === part)!;
    const upper = part.place.clone().sub(part.on!.place).normalize(), lower = end.place.clone().sub(part.place).normalize();
    part.axis.crossVectors(upper, lower.clone().add(new THREE.Vector3(0, 0, 0.15 * part.rule.bend))).normalize();
    const bent = Math.atan2(upper.clone().cross(lower).dot(part.axis), upper.dot(lower));
    // A hard landing pushes a joint a few degrees past its limit, so stop a little before straight.
    part.low = 0.12 - bent;
    part.high = degToRad(part.rule.most!) - bent;
  }

  const pelvis = parts[0], q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = new THREE.Vector3(), at = new THREE.Vector3();
  const small = new Map<THREE.Object3D, THREE.Quaternion>();
  let time = 0;
  /** The rotation from the parent part to this one in the clip, and where the joint is. */
  const wanted = (part: Part) => {
    posed(part.on!, q).invert();
    part.bone.getWorldPosition(at).sub(part.on!.bone.getWorldPosition(v)).applyQuaternion(q);
    return q.multiply(posed(part, part.now));
  };
  const angle = (turn: THREE.Quaternion, axis: THREE.Vector3) => {
    const a = 2 * Math.atan2(v.set(turn.x, turn.y, turn.z).dot(axis), turn.w);
    return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
  };
  const limit = (part: Part, turn: THREE.Quaternion) => {
    const most = degToRad(part.rule.most!), a = part.middle.angleTo(turn);
    if (a <= most) return false;
    turn.slerpQuaternions(part.middle, turn.clone(), most / a);
    return true;
  };

  const doll = {
    /** 0 is a sack, 1 holds the pose of the clip well. It fades by two thirds every `fade` seconds after `start`. */
    strength: 0.6, fade: 0.8,
    /** For a hit: `doll.body('chest')?.applyImpulse(...)`. The first of a pair is the left one. */
    body: (name: Name) => parts.find((p) => p.rule.name === name)?.body,
    /** Call it when the clip has its pose for this frame. `velocity` in m/s, `spin` in radians per second around the pelvis: a trip or a push turns him over. */
    start(velocity: THREE.Vector3, spin = ZERO): void {
      doll.stop();
      time = 0;
      model.updateWorldMatrix(true, true);
      fit(model, parts);
      for (const bone of bind.keys()) if (!parts.some((p) => p.bone === bone)) small.set(bone, bone.quaternion.clone());
      for (const part of parts) {
        const { is, hits } = part.rule, p = part.bone.getWorldPosition(at);
        const speed = pelvis.bone.getWorldPosition(v).sub(p).negate().cross(spin).negate().add(velocity);
        part.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(posed(part, q))
          .setLinvel(speed.x, speed.y, speed.z).setAngvel(spin).setAngularDamping(0.5).setAdditionalSolverIterations(12).setSoftCcdPrediction(0.3));
        const hull = RAPIER.ColliderDesc.convexHull(part.points) ?? RAPIER.ColliderDesc.ball(0.05);
        // Real hands weigh so little that the body behind them pushes them through the floor.
        const density = part.rule.name === 'hand' || part.rule.name === 'foot' ? 3000 : 1000;
        world.createCollider(hull.setDensity(density).setFriction(0.8).setContactSkin(0.01).setCollisionGroups((is << 16 | hits | WORLD) >>> 0), part.body);
        part.clip.copy(part.bone.quaternion);
        part.wrote.copy(part.bone.quaternion);
      }
      for (const part of parts) {
        if (!part.on) continue;
        const turn = wanted(part), hinge = part.rule.bend !== undefined;
        const joint = world.createImpulseJoint(hinge ? RAPIER.JointData.revolute(at, ZERO, part.axis) : RAPIER.JointData.spherical(at, ZERO), part.on.body!, part.body!, true);
        // Rapier 0.21 hands out ball joints as `GenericImpulseJoint`, which has no motors, so wrap the same joint in the right class.
        part.joint = hinge ? joint : new RAPIER.SphericalImpulseJoint(world.impulseJoints.raw, world.bodies, joint.handle);
        part.joint.setContactsEnabled(false);
        if (part.joint instanceof RAPIER.RevoluteImpulseJoint) {
          // The clip also twists the elbow a little. That rest goes into the second frame, or the joint snaps at the start.
          const frame = new THREE.Quaternion().setFromUnitVectors(X, part.axis);
          const rest = new THREE.Quaternion().setFromAxisAngle(part.axis, -angle(turn, part.axis)).multiply(turn);
          part.joint.setLocalFrame1(at, frame);
          part.joint.setLocalFrame2(ZERO, rest.invert().multiply(frame));
          part.joint.setLimits(part.low, part.high);
          part.joint.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
        } else if (part.joint instanceof RAPIER.SphericalImpulseJoint) for (const axis of AXES) part.joint.configureMotorModel(axis, RAPIER.MotorModel.AccelerationBased);
      }
    },
    /** Each frame, after `mixer.update()` and `world.step()`. */
    update(dt: number): void {
      if (!pelvis.body) return;
      time += dt;
      // A mixer writes only what changed. When a clip stands still, the bone still has our pose, so use the last pose of the clip.
      for (const { bone, clip, wrote } of parts) { if (bone.quaternion.equals(wrote)) bone.quaternion.copy(clip); else clip.copy(bone.quaternion); }
      // Or the fingers of a man who lies still go on running.
      for (const [bone, held] of small) bone.quaternion.copy(held);
      model.updateWorldMatrix(true, true);
      const pull = 40 * doll.strength * Math.exp(-time / doll.fade);
      // Every change of a motor wakes the body, so a tired body that lies still is left alone and can fall asleep.
      const still = pull < 0.5 && parts.every(({ body }) => v.copy(body!.linvel()).lengthSq() < 0.01);
      if (!still) for (const { joint, ...part } of parts) {
        if (!joint) continue;
        const turn = wanted(part as Part);
        if (joint instanceof RAPIER.RevoluteImpulseJoint) {
          joint.configureMotorPosition(clamp(angle(turn, part.axis), part.low, part.high), pull * pull, 2 * pull + 2);
        } else if (joint instanceof RAPIER.SphericalImpulseJoint) {
          // Rapier has no limits for ball joints in JavaScript, so past the limit the muscle turns stiff and pulls back.
          const now = part.now.copy(part.on!.body!.rotation()).invert().multiply(r.copy(part.body!.rotation()));
          const over = limit(part as Part, now), k = over ? 60 : pull;
          if (!over) limit(part as Part, turn);
          joint.setLocalFrame1(at, over ? now : turn);
          for (const axis of AXES) joint.configureMotorPosition(axis, 0, k * k, 2 * k + 2);
        }
      }
      for (const { bone, body, bind: rest, wrote } of parts) {
        bone.parent!.updateWorldMatrix(true, false);
        if (bone === pelvis.bone) bone.position.copy(bone.parent!.worldToLocal(at.copy(body!.translation())));
        bone.quaternion.copy(bone.parent!.getWorldQuaternion(q).invert().multiply(r.copy(body!.rotation())).multiply(rest));
        wrote.copy(bone.quaternion);
      }
      model.updateWorldMatrix(false, true);
    },
    /** Takes the bodies out of the world. The next frame of the mixer shows the clip again. */
    stop(): void {
      for (const part of parts) { if (part.body) world.removeRigidBody(part.body); part.body = part.joint = undefined; }
    },
  };
  return doll;
}
