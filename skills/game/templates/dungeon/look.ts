// The lens of the dungeon: tone curve, shade in corners, mist near the floor, glow and grading. There is no sun and no sky in here.
// WebGPU where the browser has it, WebGL 2 otherwise. `?off=ao,mist,air,bloom,grade,traa` takes an effect away, `?off=webgpu` shows WebGL 2.
import * as THREE from 'three/webgpu';
import {
  builtinAOContext, cdl, exp, float, Fn, frameId, getViewPosition, interleavedGradientNoise, Loop, mix, mrt, normalView, output, pass, renderOutput,
  screenCoordinate, screenUV, select, texture, uniform, vec2, vec3, vec4, velocity,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import type { Settings } from './settings.ts';

export const LOOK = {
  exposure: 1.2, torch: 80, bounce: 1, dark: 0.1, // `torch` in candela, `bounce` is the light that comes back from the walls, `dark` what is left without any lamp
  mist: 0.5, air: 0.0035, brightest: 8, bloom: 0.07, vignette: 0.4,
};
/** A number of LOOK that the shaders read again for every picture, so a slider can change it. */
export const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]) as any;
export const off = new Set((new URLSearchParams(location.search).get('off') ?? '').split(','));

/** What the lens must know of the lamps: the light that arrives at a point, and the light that dust throws to the eye along a ray. See torches.ts. */
export interface Lamps { glow(p: any): any; along(from: any, way: any, far: any): any }

export async function createLook(scene: THREE.Scene, camera: THREE.PerspectiveCamera, rough: THREE.Texture, lamps: Lamps) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: off.has('webgpu') });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene.background = new THREE.Color(0x000000);

  const world = pass(scene, camera, { samples: 0 });
  world.setMRT(mrt({ output, velocity }).setBlendMode('velocity', new THREE.BlendMode(THREE.MaterialBlending)));
  const depth = world.getTextureNode('depth');
  if (!off.has('ao')) {
    // A pass of its own for the normals. It darkens the light that comes back from the walls, never the torch itself.
    const before = pass(scene, camera, { samples: 0 });
    before.setMRT(mrt({ output: normalView })); before.transparent = false;
    const shade = ao(before.getTextureNode('depth'), before.getTextureNode(), camera);
    shade.resolutionScale = 0.5; shade.radius.value = 0.6; shade.useTemporalFiltering = !off.has('traa');
    world.contextNode = builtinAOContext((shade.getTextureNode() as any).sample(screenUV).r);
  }
  let image: any = world.getTextureNode('output'), now = 0;

  // Air and mist in one drawing over the whole picture. In the material of each thing it would be counted again for every bone behind a bone.
  if (!off.has('mist') || !off.has('air')) {
    const inverse = uniform(camera.projectionMatrixInverse), eye = uniform(camera.matrixWorld), clock = uniform(0).onRenderUpdate(() => now), TOP = 1.7, STEPS = 6;
    image = Fn(() => {
      const clear = world.getTextureNode('output').toVar() as any, view = getViewPosition(screenUV, (depth as any).r, inverse as any), end = (eye as any).mul(vec4(view, 1)).xyz;
      // Not `cameraPosition`: in a full-screen drawing that is the place of the camera of the full-screen triangle.
      const from = (eye as any).mul(vec4(0, 0, 0, 1)).xyz.toVar(), ray = end.sub(from).toVar(), far = ray.length().toVar(), way = ray.div(far).toVar(), sum = vec3(0).toVar(), left = float(1).toVar();
      if (!off.has('mist')) {
        // Only the part of the ray inside the low layer is looked at.
        const slant = select(ray.y.abs().lessThan(1e-3), float(1e-3), ray.y), a = from.y.negate().div(slant), b = float(TOP).sub(from.y).div(slant);
        const start = a.min(b).clamp(0, 1).toVar(), part = a.max(b).clamp(0, 1).sub(start).div(STEPS).toVar(), metres = part.mul(far).toVar();
        // Every pixel starts a little elsewhere and in every picture again. `traa` makes one smooth veil of it.
        const shift = interleavedGradientNoise(screenCoordinate.add(float(frameId.mod(16)).mul(5.588)) as any);
        Loop(STEPS, ({ i }: any) => {
          const p = from.add(ray.mul(start.add(part.mul(float(i).add(shift))))).toVar();
          const bank = texture(rough, p.xz.div(11).add(clock.mul(vec2(0.006, 0.011)))).a.mul(0.7).add(texture(rough, p.xz.div(3.7).sub(clock.mul(vec2(0.013, 0.007)))).a.mul(0.3)).smoothstep(0.42, 0.62) as any;
          const thick = p.y.max(0).div(bank.mul(0.26).add(0.08)).negate().exp().mul(bank.mul(0.93).add(0.07)).mul(float(TOP).sub(p.y).smoothstep(0, 0.5)).mul(live('mist'));
          const kept = exp(thick.mul(metres).negate()).toVar();
          sum.addAssign(lamps.glow(p).mul(vec3(0.62, 0.8, 1.02)).add(vec3(0.02, 0.019, 0.02)).mul(left).mul(kept.oneMinus()).mul(0.5));
          left.mulAssign(kept);
        });
      }
      let lit: any = clear.rgb;
      if (!off.has('air')) {
        const thin = exp(far.mul(live('air')).negate());
        lit = lit.mul(thin).add(lamps.along(from, way, far).mul(live('air')));
      }
      return vec4(lit.mul(left).add(sum), 1);
    })();
    image = (image as any).toTexture?.() ?? image;
  }
  if (!off.has('traa')) image = traa(image, depth, world.getTextureNode('velocity'), camera);
  image = vec4(image.rgb.min(live('brightest')), 1);
  if (!off.has('bloom')) image = vec4(mix(image.rgb, (bloom(image, 1, 0.7, 0) as any).rgb.div(3), live('bloom')) as any, 1);
  const edge = screenUV.sub(0.5).length().smoothstep(0.3, 0.9).mul(live('vignette')).oneMinus();
  image = vec4(image.rgb.mul(edge), 1);
  // The tone curve runs here, because grading works on finished colours. The pipeline must not run it again.
  image = renderOutput(image);
  // Dark places go to blue, bright ones to amber: the offset moves the dark end, the slope the bright one.
  if (!off.has('grade')) image = vec4((cdl as any)(image, vec3(1.07, 1.0, 0.93), vec3(-0.024, -0.002, 0.03), vec3(1.08, 1.03, 0.97), float(1)).rgb, 1);
  const pipeline = new THREE.RenderPipeline(renderer, image);
  pipeline.outputColorTransform = false;

  // Slow machines get fewer pixels instead of fewer frames. It starts below zero, because shaders compile in the first seconds.
  let ratio = Math.min(devicePixelRatio, 1.5), slow = -3, usual = 0, tried = 0, given = ratio;
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); };
  const setQuality = (quality: Settings['quality']) => { ratio = Math.min(devicePixelRatio, { low: 0.75, medium: 1.5, high: 2 }[quality]); slow = -3; tried = 0; resize(); };
  const keepUp = (dt: number) => {
    usual += (dt - usual) * 0.1;
    slow = dt > 1 / 45 ? slow + dt : slow > 0 ? Math.max(0, slow - dt) : slow;
    if (!slow) tried = 0; // fast enough again
    if (slow < 1.5) return;
    if (tried && usual > tried * 0.92) { ratio = given; slow = -Infinity; resize(); return; } // fewer pixels did not help: a browser that saves battery draws 30 pictures a second whatever they cost
    if (ratio <= 0.6) return;
    given = ratio; tried = usual; slow = 0.5; ratio = Math.max(0.6, ratio * 0.8); resize();
  };
  return {
    renderer, resize, setQuality, keepUp,
    /** `t`: seconds of the game. The mist drifts by them and not by a clock of its own, so a paused game stands still and test pictures repeat. */
    render: (t: number) => { now = t; renderer.toneMappingExposure = LOOK.exposure; pipeline.render(); },
  };
}
