// Two mirrors for wet and polished ground. The planar one draws the scene a second time from below the ground: for one flat surface, and it also shows what is above the screen. The traced
// one searches in the finished picture: for uneven or sloping ground, and it knows only what is on the screen. What each costs: "Two that come with rain" in techniques.md. three.js 0.187.0.
import * as THREE from 'three/webgpu';
import { context, convertToTexture, float, reflector, vec4 } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';

export interface Plane {
  /** Share of the screen in each direction, and whether smaller copies are made of it, for `mirror.level(blur)`. */
  scale?: number; smooth?: boolean;
  /** Things that nobody misses in the mirror, such as grass. What has an `mrtNode` stays out in any case: here is no velocity to write, and WebGPU refuses the shader. */
  out?: (thing: THREE.Object3D) => boolean;
  /** Its shadow map stays with the camera of the player. */
  sun?: { shadow: { autoUpdate: boolean } };
  /** Is the mirror needed for this camera now? It costs one more drawing of the scene. */
  when?: (camera: THREE.Camera) => boolean;
}
/** One for all mirrors. three.js keeps what it has built for a drawing by the kind of its target, so two mirrors share it, and with a context each everything was built anew in every picture: 170 ms. */
const plain = context({});
/** A level mirror at the height of `mirror.target`. Read it in a material as `mirror.rgb`, and push `mirror.uvNode` with the waves. */
export function planarMirror(scene: THREE.Scene, { scale = 0.5, smooth = true, out = () => false, sun, when = () => true }: Plane = {}): any {
  const mirror = reflector({ resolutionScale: scale, generateMipmaps: smooth, bounces: false }) as any, base = mirror.reflector, draw = base.updateBefore.bind(base);
  mirror.target.rotation.x = -Math.PI / 2; scene.add(mirror.target);
  base.updateBefore = (frame: any) => {
    if (!when(frame.camera)) return;
    const { renderer } = frame, before = renderer.contextNode, hidden = scene.children.filter((o: any) => o.visible && (o.material?.mrtNode || out(o)));
    for (const o of hidden) o.visible = false;
    if (sun) sun.shadow.autoUpdate = false;
    renderer.contextNode = plain; // shade in corners and contact shadows are read from the picture of the player. In the mirror they would lie in the wrong places
    draw(frame);
    renderer.contextNode = before;
    if (sun) sun.shadow.autoUpdate = true;
    for (const o of hidden) o.visible = true;
  };
  return mirror;
}

/** Lays the traced mirror over a picture. `wet` is a texture of the pass with the share that a point mirrors in r and its roughness in g, `much` fades it in, `far` and `thick` are metres.
 *  Before haze, smoothing and bloom. */
export function tracedMirror(image: any, depth: any, normal: any, wet: any, camera: THREE.Camera, { much = float(1) as any, gain = 1, far = 60, thick = 0.5, scale = 0.5, quality = 0.5 } = {}) {
  const traced = ssr(convertToTexture(image), depth, normal, { metalnessNode: wet.r, roughnessNode: wet.g, camera } as any) as any;
  traced.resolutionScale = scale; traced.maxDistance.value = far; traced.thickness.value = thick; traced.quality.value = quality;
  const seen = traced.getTextureNode(); // alpha is above 0 where a ray hit something, and there the sky that the ground showed has to go
  return { traced, image: vec4(image.rgb.mul(float(1).sub(wet.r.mul(seen.a.min(1)).mul(much))).add(seen.rgb.mul(wet.r.step(0.002)).mul(gain).mul(much)), 1) as any };
}
