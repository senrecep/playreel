// What every view with WebGPURenderer needs: fewer pixels on a slow machine, the open shutter, and an answer for smoothing over time. For three.js 0.187.0.
import type * as THREE from 'three/webgpu';
import { float, Fn, int, Loop, positionPrevious, uv, vec2, vec3, vec4 } from 'three/tsl';
import { settings, type Settings } from './settings.ts';

/** A place that a shader works out, for `positionNode`. Smoothing over time and motion blur ask where the point was one picture ago, and without an answer every edge stays jagged.
 *  `still(positionLocal)` is for lists of instances that change their order: three.js takes the matrix that stood at this place of the list for the past, also when it belonged to another thing. */
export const still = (place: any) => Fn(() => { const p = place.toVar(); positionPrevious.assign(p); return p; })() as any;

/** The shutter is open for `open` of each frame, 0..1. Velocity counts up the screen and from -1 to 1, the picture counts down and
 *  from 0 to 1, hence (0.5, -0.5). MotionBlur.js of three 0.187.0 does not turn it, and its 16 samples make the picture about 6 % brighter. */
export const shutter = (sharp: any, motion: any, open: any) => Fn(() => {
  const at = uv(), move = motion.sample(at).xy.mul(vec2(0.5, -0.5)).mul(open).toVar(), sum: any = vec3(0).toVar();
  Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, ({ i }) => { sum.addAssign(sharp.sample(at.add(move.mul(float(i).div(8).sub(0.5)))).rgb); });
  return vec4(sum.div(9), 1);
})();

/** Slow machines get fewer pixels instead of fewer frames, and get them back when it was only a busy moment. `share` makes every size smaller, to measure with. */
export function createSize(renderer: THREE.WebGPURenderer, share = 1) {
  // `slow` starts below zero, because shaders compile in the first seconds. `full` is the size of the chosen quality.
  let full = Math.min(devicePixelRatio, 1.5) * share, ratio = full, slow = -3, usual = 0, tried = 0, given = ratio;
  // The way back up: quiet seconds so far, how many it takes, whether the last step up still has to prove itself, long pictures one after the other.
  let calm = 0, wait = 30, rose = false, long = 0;
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); };
  const setQuality = (quality: Settings['quality']) => { ratio = full = Math.min(devicePixelRatio, { low: 0.75, medium: 1.5, high: 2 }[quality]) * share; slow = -3; tried = calm = 0; wait = 30; rose = false; resize(); };
  /** Call it for every picture with the seconds since the last one, but not in a test. */
  const keepUp = (dt: number) => {
    long = dt > 1 ? long + 1 : 0;
    if (long && long < 4) return; // a hidden tab or a laptop that slept, not a slow card
    usual += (dt - usual) * Math.min(1, dt * 3); // by time and not by picture, or a very slow card has too few pictures to show that a step helped
    const late = dt > (settings.pictures === '30' ? 1 / 22 : 1 / 45);
    slow = late ? slow + dt : slow > 0 ? Math.max(0, slow - dt) : slow;
    calm = late ? Math.max(0, calm - dt * 10) : calm + dt; // one late picture costs a little, many leave nothing
    if (!slow) tried = 0; // fast enough again
    if (calm >= (rose ? 30 : wait)) {
      if (rose) wait = 30; // the last step up has held
      calm = slow = tried = 0;
      rose = ratio < full;
      if (rose) { ratio = Math.min(full, ratio / 0.8); resize(); }
      return;
    }
    if (slow < 1.5) return;
    if (rose) { wait = Math.min(240, wait * 2); rose = false; } // too early: a card that is always slow must not change its size all the time
    calm = 0;
    if (tried && usual > tried * 0.92) { ratio = given; slow = -Infinity; resize(); return; } // fewer pixels did not help: a browser that saves battery draws 30 pictures a second whatever they cost
    if (ratio <= 0.6) return;
    given = ratio; tried = usual; slow = 0.5; ratio = Math.max(0.6, ratio * 0.8); resize();
  };
  /** Resolves when the card has really drawn what was asked for so far. Behind the loading screen: the first pictures make all shaders, and the game would start and then stand still. */
  const settled = async () => { await new Promise(requestAnimationFrame); const { device, gl } = renderer.backend as any; if (device) await device.queue.onSubmittedWorkDone(); else gl.finish(); };
  /** Once behind the loading screen, when the loop runs: draws everything there is, also what stands behind the camera and the pools that are still empty. Else each shader is made in the moment its thing comes into view, and the game stands still for it. */
  const warm = async (scene: THREE.Scene, render: () => void) => {
    await settled(); // By now the loop has put the camera and the light in place.
    const before: (() => void)[] = [];
    scene.traverse((o) => {
      const mesh = o as THREE.InstancedMesh, { frustumCulled, count } = mesh;
      if (frustumCulled) { mesh.frustumCulled = false; before.push(() => { mesh.frustumCulled = true; }); }
      if (mesh.isInstancedMesh && !count) { mesh.count = 1; before.push(() => { mesh.count = count; }); }
    });
    render();
    for (const back of before) back();
    for (let i = 0; i < 4; i++) await settled();
  };
  return { resize, setQuality, keepUp, settled, warm };
}
