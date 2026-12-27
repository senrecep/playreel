// The look of a wet night: no sun, wet air, and the lens. WebGPU where the browser has it, WebGL 2 otherwise: the same code runs on both.
import * as THREE from 'three/webgpu';
import {
  cdl, context, convertToTexture, float, Fn, hash, int, Loop, luminance, mix, mrt, normalView, output, pass, rand, renderOutput, screenUV, uniform, uv, vec2, vec3, vec4, velocity,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { use, type Settings } from './settings.ts';

export const LOOK = {
  exposure: 1, lamps: 190, shops: 34, sky: 0.7, fog: 0.0085, cones: 0.3, ambient: 1.25,
  brightest: 14, bloom: 0.09, blur: 0.5, drops: 0.45, grade: 1, grain: 0.05, vignette: 0.35,
};
const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]) as any;

/** `?off=mirror,rings` turns techniques off, so one picture can be compared with another. references/night-street.md lists them. */
export const off = new Set((new URLSearchParams(location.search).get('off') ?? '').split(','));

/** As in the cinematic look: the shutter is open for `open` of each frame. Velocity counts up the screen and from -1 to 1, hence (0.5, -0.5). */
const shutter = (sharp: any, motion: any, open: any) => Fn(() => {
  const at = uv(), move = motion.sample(at).xy.mul(vec2(0.5, -0.5)).mul(open).toVar(), sum: any = vec3(0).toVar();
  Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, ({ i }) => { sum.addAssign(sharp.sample(at.add(move.mul(float(i).div(8).sub(0.5)))).rgb); });
  return vec4(sum.div(9), 1);
})();

/** Water on the lens: how far each drop bends the picture (xy), and how much of the pixel is drop (z). Small ones sit still and dry up, large ones run down and leave a line of beads. */
const lensDrops = (at: any, t: any, much: any) => Fn(() => {
  const wide = vec2(uniform(1).onRenderUpdate(() => innerWidth / innerHeight) as any, 1), p = at.mul(wide).toVar(), bend = vec2(0).toVar(), cover = float(0).toVar();
  const add = (d: any, r: any, much: any) => { const k = d.length().div(r).toVar(), inside = k.smoothstep(0.75, 1).oneMinus().mul(much).toVar(); bend.assign(mix(bend, d.mul(k.mul(k).mul(1.5).add(0.6)), inside)); cover.assign(cover.max(inside)); };
  const rim = at.sub(0.5).length().smoothstep(0.12, 0.62).toVar(); // most of them away from the middle, where the player looks
  for (const [size, seed] of [[9, 3], [23, 11]]) {
    const q = p.mul(size).add(seed), cell = q.floor().toVar(), id = cell.x.add(cell.y.mul(97)).add(seed * 1000 + 500), age = t.div(hash(id).mul(9).add(7)).add(hash(id.add(1))).toVar(), turn = id.add(age.floor().mul(31));
    const at_ = vec2(hash(turn.add(2)), hash(turn.add(3))).mul(0.5).add(0.25), r = hash(turn.add(4)).mul(0.16).add(0.07).mul(age.fract().mul(0.4).oneMinus());
    add(q.fract().sub(at_).mul(vec2(1, 0.88)), r, much.mul(rim).mul(0.55).step(hash(turn.add(5))).mul(age.fract().smoothstep(0.8, 1).oneMinus()));
  }
  // Runners: each column has one drop. It waits, then slides, and the beads behind it get smaller.
  const x = p.x.mul(7), column = x.floor().toVar(), time_ = t.mul(hash(column.add(70)).mul(0.05).add(0.06)).add(hash(column.add(80))).toVar(), go = column.add(time_.floor().mul(53)).add(900);
  const f = time_.fract(), y = f.mul(1.3).add(f.mul(25).sin().mul(0.018)).sub(0.12).toVar(), sway = p.y.mul(21).add(go).sin().mul(0.09), there = much.mul(0.6).step(hash(go));
  const dx = x.fract().sub(hash(go.add(1)).mul(0.4).add(0.3)).sub(sway).div(7).toVar(), above = y.sub(p.y).toVar();
  const bead = p.y.mul(46), size_ = hash(bead.floor().add(go)).mul(0.0055).mul(above.smoothstep(0.02, 0.5).oneMinus()).add(1e-4);
  add(vec2(dx, bead.fract().sub(0.5).div(46)).mul(30), size_.mul(30), there.mul(above.step(0.02)));
  add(vec2(dx, p.y.sub(y).mul(0.72)).mul(30), float(0.4), there);
  return vec3(bend, cover);
})();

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
    const flat = convertToTexture(image), d = lensDrops(uv(), clock, drops.mul(live('drops'))).toVar();
    // A drop is a tiny wide lens, so it shows the picture upside down and small, and it is dark at the edge.
    const through = flat.sample(uv().sub(d.xy.mul(0.42)).clamp(0.002, 0.998)).rgb.mul(d.xy.length().smoothstep(0.25, 0.95).oneMinus().mul(0.75).add(0.3));
    image = vec4(mix(flat.rgb, through, d.z), 1);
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
  return { renderer, depth: world.getTextureNode('depth'), resize, setQuality, keepUp, 
    /** Resolves when the card has really drawn what was asked for so far. The first pictures compile all shaders, which takes seconds. */
    settled: async () => { await new Promise(requestAnimationFrame); const { device, gl } = renderer.backend as any; if (device) await device.queue.onSubmittedWorkDone(); else gl.finish(); },
    render: () => { renderer.toneMappingExposure = LOOK.exposure; pipeline.render(); } };
}
