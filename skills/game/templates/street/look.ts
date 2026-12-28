// The look of a wet night: no sun, wet air, and the lens. WebGPU where the browser has it, WebGL 2 otherwise: the same code runs on both.
import * as THREE from 'three/webgpu';
import {
  cdl, context, convertToTexture, float, luminance, mix, mrt, normalView, output, pass, rand, renderOutput, screenUV, uniform, uv, vec3, vec4, velocity,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { createSize, shutter } from './picture.ts';
import { use } from './settings.ts';
import { wetLens } from './wet.ts';

export const LOOK = {
  exposure: 1, lamps: 190, shops: 34, sky: 0.7, fog: 0.0085, cones: 0.3, ambient: 1.25,
  brightest: 14, bloom: 0.09, blur: 0.5, drops: 0.45, grade: 1, grain: 0.05, vignette: 0.35,
};
const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]) as any;

/** `?off=mirror,rings` turns techniques off, so one picture can be compared with another. references/night-street.md lists them. */
export const off = new Set((new URLSearchParams(location.search).get('off') ?? '').split(','));

export async function createLook(scene: THREE.Scene, air: THREE.Scene, camera: THREE.PerspectiveCamera, clock: any) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: off.has('webgpu') });
  await renderer.init();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // Depth and normals first. Two shadows are read from them: the soft one in corners, and the thin one where a thing touches another.
  const before = pass(scene, camera, { samples: 0 });
  before.setMRT(mrt({ output: normalView })); before.transparent = false;
  // `bare` tells our own light, fog and rooms to stay out: nobody sees their colour here, and each would be compiled once more.
  // It is drawn in the middle of the picture that asks for it, and would inherit its shadows: a pass that reads the depth it is just writing. WebGPU refuses that.
  before.contextNode = context({ getAO: undefined, depthBefore: undefined, bare: true }) as any;
  const near = before.getTextureNode('depth'), told: Record<string, unknown> = {};
  if (!off.has('ao')) {
    const shade = ao(near, before.getTextureNode(), camera);
    shade.resolutionScale = 0.5; shade.radius.value = 0.7; shade.useTemporalFiltering = true;
    const dark = shade.getTextureNode().sample(screenUV).r;
    told.getAO = (given: any, { material }: any) => (material.transparent ? given : given ? given.mul(dark) : dark);
  }
  // A function, not the node itself: three looks through the nodes in a context for more contexts, finds the empty one of `before`, and that one wins.
  if (!off.has('contact')) told.depthBefore = () => near;
  const world = pass(scene, camera, { samples: 0 });
  world.contextNode = context(told) as any;
  world.setMRT(mrt({ output, velocity }));
  const motion = world.getTextureNode('velocity');

  let image: any = world.getTextureNode('output');
  if (!off.has('traa')) image = (traa(image, world.getTextureNode('depth'), motion, camera) as any).getTextureNode();
  if (!off.has('blur')) image = shutter(image, motion, live('blur'));
  // Rain comes after the smoothing over time. That mixes a little of the new picture into many old ones, and a drop that is somewhere else each time would be gone.
  const wet = pass(air, camera, { samples: 0, depthBuffer: false } as any);
  image = vec4(image.rgb.add(wet.rgb).min(live('brightest')), 1);
  if (!off.has('bloom')) image = vec4(mix(image.rgb, (bloom(image, 1, 0.75, 0) as any).rgb.div(3), live('bloom')) as any, 1);
  const drops = uniform(0);
  if (!off.has('lens')) {
    image = vec4(wetLens(convertToTexture(image), uv(), clock, drops.mul(live('drops'))), 1);
  }
  // From here on in finished colours: the tone curve runs now, and the pipeline must not run it again.
  image = renderOutput(image);
  if (!off.has('grade')) {
    const plain = image.rgb, graded = (cdl as any)(vec4(plain, 1), vec3(1.05, 1.0, 0.96), vec3(-0.006, 0.0, 0.014), vec3(1.06, 1.02, 0.95), float(1)), light = luminance(plain);
    // Cool in the dark, warm in the light. The blacks stay black: a lifted black is fog, and fog is there already.
    const split = mix(vec3(0.9, 1.0, 1.13), vec3(1.07, 1.0, 0.9), light.smoothstep(0.05, 0.6));
    image = vec4((mix(plain, graded.rgb.mul(split), live('grade')) as any).max(0), 1);
  }
  // Grain that takes as much as it gives, most of it in the middle tones. `film` of three only adds light.
  if (!off.has('grain')) image = vec4(image.rgb.add((rand(uv().add(clock.fract()) as any) as any).sub(0.5).mul(live('grain')).mul(luminance(image.rgb).sqrt().mul(0.8).add(0.25))), 1);
  if (!off.has('vignette')) image = vec4(image.rgb.mul(screenUV.sub(0.5).length().smoothstep(0.35, 0.85).mul(live('vignette')).oneMinus()), 1);
  const pipeline = new THREE.RenderPipeline(renderer, image);
  pipeline.outputColorTransform = false;
  // Drops on the lens are the first thing that makes somebody sick or hides the road. The setting "Shake and flashes" takes them away.
  use('shake', (on) => { drops.value = on ? 1 : 0; });

  return { renderer, depth: world.getTextureNode('depth'), ...createSize(renderer),
    /** Resolves when the card has really drawn what was asked for so far. The first pictures compile all shaders, which takes seconds. */
    settled: async () => { await new Promise(requestAnimationFrame); const { device, gl } = renderer.backend as any; if (device) await device.queue.onSubmittedWorkDone(); else gl.finish(); },
    render: () => { renderer.toneMappingExposure = LOOK.exposure; pipeline.render(); } };
}
