// A recorded blow for the upper body, while the legs go their own way. Which second to show: landing() in melee.ts.
import * as THREE from 'three';

/** Only the bones over the hips, or only the rest. `spine` is the lowest bone that carries no leg. */
export function part(root: THREE.Object3D, clip: THREE.AnimationClip, spine: string, which: 'upper' | 'lower'): THREE.AnimationClip {
  const names = new Set<string>();
  root.getObjectByName(spine)!.traverse((o) => names.add(o.name));
  return new THREE.AnimationClip(`${clip.name}_${which}`, clip.duration, clip.tracks.filter((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.'))) === (which === 'upper')));
}
/** The upper half of a blow with the turn of the hips put into `spine`. Call it while `root` stands as it does between the blows. */
export function carried(root: THREE.Object3D, clip: THREE.AnimationClip, spine: string): THREE.AnimationClip {
  const out = part(root, clip, spine, 'upper'), chain: { rest: THREE.Quaternion; track?: THREE.KeyframeTrack; at?: THREE.Interpolant }[] = [];
  for (let o: THREE.Object3D | null = root.getObjectByName(spine)!; o && o !== root; o = o.parent) {
    const track = clip.tracks.find((t) => t.name === `${o!.name}.quaternion`);
    chain.unshift({ rest: o.quaternion.clone(), track, at: track && new THREE.QuaternionLinearInterpolant(track.times, track.values, 4, new Float32Array(4)) });
  }
  const times = [...new Set(chain.flatMap(({ track }) => [...(track?.times ?? [])]))].sort((a, b) => a - b), one = new THREE.Quaternion();
  const back = chain.slice(0, -1).reduce((q, { rest }) => q.multiply(rest), new THREE.Quaternion()).invert();
  const values = times.flatMap((time) => chain.reduce((q, { rest, at }) => q.multiply(at ? one.fromArray(at.evaluate(time)) : rest), back.clone()).toArray());
  out.tracks = [...out.tracks.filter((t) => t.name !== `${spine}.quaternion`), new THREE.QuaternionKeyframeTrack(`${spine}.quaternion`, times, values)];
  return out;
}
