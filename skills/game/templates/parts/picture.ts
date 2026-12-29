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

/** Slow machines get fewer pixels instead of fewer frames, and get them back when the load is gone. `share` makes every size smaller, to measure with. */
export function createSize(renderer: THREE.WebGPURenderer, share = 1) {
  // It starts below zero, because shaders compile in the first seconds.
  let full = Math.min(devicePixelRatio, 1.5) * share, ratio = full, slow = -3, usual = 0, tried = 0, given = full, calm = 0, wait = 30;
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); };
  const setQuality = (quality: Settings['quality']) => { ratio = full = Math.min(devicePixelRatio, { low: 0.75, medium: 1.5, high: 2 }[quality]) * share; slow = -3; tried = calm = 0; wait = 30; resize(); };
  /** Call it for every picture with the seconds since the last one, but not in a test. One long picture changes nothing: fewer pixels cannot cure a stop. */
  const keepUp = (dt: number) => {
    usual += (dt - usual) * 0.1;
    slow = dt > (settings.pictures === '30' ? 1 / 22 : 1 / 45) ? slow + dt : slow > 0 ? Math.max(0, slow - dt) : slow;
    if (!slow) tried = 0; // fast enough again
    calm = slow > 0.5 ? 0 : calm + dt;
    // A screen that waits for its next picture hides how much time is left, so the only way to know is to try. A try that fails doubles the wait.
    if (calm > wait && ratio < full) { ratio = Math.min(full, ratio / 0.8); calm = slow = 0; wait *= 2; resize(); return; }
    if (slow < 1.5) return;
    if (ratio <= 0.6) {
      if (tried && usual > tried * 0.92) { ratio = given; slow = -Infinity; resize(); } // fewer pixels did not help: a browser that saves battery draws 30 pictures a second whatever they cost
      return;
    }
    if (!tried) { given = ratio; tried = usual; } // Asked only at the end: at 60 pictures a second one step from 30 to 22 ms still shows as 33.
    slow = 0.5; ratio = Math.max(0.6, ratio * 0.8); resize();
  };
  /** Resolves when the card has really drawn what was asked for so far. Behind the loading screen: the first pictures make all shaders, and the game would start and then stand still. */
  const settled = async () => { await new Promise(requestAnimationFrame); const { device, gl } = renderer.backend as any; if (device) await device.queue.onSubmittedWorkDone(); else gl.finish(); };
  /** Once behind the loading screen, when the loop runs: draws everything there is, also what is hidden, what stands behind the camera and the pools that are still empty. Else each shader is made in the moment its thing comes into view, and the game stands still for it. */
  const warm = async (scene: THREE.Scene, render: () => void) => {
    await settled(); // By now the loop has put the camera and the light in place.
    const loop = renderer.getAnimationLoop();
    // It takes the place of one picture of the loop. Drawn beside the loop it would have no shadows: three.js draws a shadow map once for each picture of the loop, and that was over.
    await new Promise<void>((done) => renderer.setAnimationLoop(() => {
      renderer.setAnimationLoop(loop);
      const before: (() => void)[] = [];
      scene.traverse((o) => {
        const mesh = o as THREE.InstancedMesh, { frustumCulled, count } = mesh;
        if (!o.visible && !o.getObjectByProperty('isLight', true)) { o.visible = true; before.push(() => { o.visible = false; }); } // One more light would make every shader again.
        if ((o as THREE.PointLight).castShadow && (o as THREE.PointLight).isLight) (o as THREE.PointLight).shadow.needsUpdate = true; // Lamps whose shadows are drawn by turns.
        if (frustumCulled) { mesh.frustumCulled = false; before.push(() => { mesh.frustumCulled = true; }); }
        if (mesh.isInstancedMesh && !count) { mesh.count = 1; before.push(() => { mesh.count = count; }); }
      });
      try { render(); } finally { for (const back of before) back(); done(); }
    }));
    for (let i = 0; i < 4; i++) await settled();
  };
  return { resize, setQuality, keepUp, settled, warm };
}
