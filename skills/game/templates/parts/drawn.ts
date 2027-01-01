// The drawn look as the last pass of a 3D view: dark lines, steps of light, large pixels. Needs WebGPURenderer. See kit.md.
import * as THREE from 'three/webgpu';
import { abs, float, max, mix, mrt, normalView, output, pass, perspectiveDepthToViewZ, screenUV, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl';

export const DRAWN = {
  cell: 1, // 1 gives clean lines. 3 to 6 are pixels: the scene is drawn that much smaller, so it costs less too.
  line: 0.85, color: 0x1a1420, // How dark the line is, and its colour.
  depth: 0.04, crease: 0.3, // A line stands where the distance jumps by this share of it, and where the face turns: 0.3 is about 45 degrees.
  steps: 0, // So many steps of light, 0 leaves it smooth.
};

/** Call `render()` of what comes back in place of `renderer.render(scene, camera)`. */
export function createDrawn(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, options: Partial<typeof DRAWN> = {}): THREE.RenderPipeline {
  const look = { ...DRAWN, ...options };
  const world = pass(scene, camera, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 0 });
  world.setResolutionScale(1 / look.cell);
  world.setMRT(mrt({ output, normal: normalView }));
  const picture = world.getTextureNode('output'), turn = world.getTextureNode('normal'), depth = world.getTextureNode('depth'), texel = vec2(1).div(vec2(textureSize(picture) as any));
  const near = uniform(camera.near).onRenderUpdate(() => camera.near), far = uniform(camera.far).onRenderUpdate(() => camera.far);
  // One divided by the distance changes evenly across a flat face, however slanted. So a floor that runs far away gets no lines.
  const at = (x: number, y: number) => screenUV.add(texel.mul(vec2(x, y))), flat = (x: number, y: number) => float(1).div(perspectiveDepthToViewZ(depth.sample(at(x, y)).r, near, far)).toVar();
  const here = flat(0, 0), bend = (x: number, y: number) => abs(flat(x, y).add(flat(-x, -y)).sub(here.mul(2))).div(abs(here));
  const face = turn.sample(at(0, 0)).xyz.toVar(), crease = (x: number, y: number) => face.dot(face).sub(face.dot(turn.sample(at(x, y)).xyz)); // 0 in the sky, which has no face.
  const line = max(bend(1, 0), bend(0, 1)).greaterThan(look.depth).or(max(crease(1, 0), crease(0, 1)).greaterThan(look.crease));
  let light: any = picture.sample(at(0, 0)).rgb;
  if (look.steps) {
    const bright = max(light.r, max(light.g, light.b)).max(1e-4).toVar(), step = bright.sqrt().mul(look.steps).add(0.5).floor().max(0.5).div(look.steps);
    light = light.mul(step.mul(step).div(bright));
  }
  return new THREE.RenderPipeline(renderer, vec4(mix(light, vec3(new THREE.Color(look.color) as any), line.select(float(look.line), float(0))), 1) as any);
}
