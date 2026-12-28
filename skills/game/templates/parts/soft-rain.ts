// Rain that never breaks into dots: the drops of rain.ts, drawn in another way. For three.js 0.187.0 with WebGPURenderer.
// A streak is thinner than a pixel a few metres away, and drawn as a solid it is a row of steps and dots. So it is a soft band that always faces the lens, never thinner than a pixel and a half,
// and fainter instead. It is drawn out by the way that it goes over the lens while the shutter is open, so rain leans towards a camera that drives fast.
import * as THREE from 'three/webgpu';
import {
  attribute, cameraFar, cameraNear, cameraProjectionMatrix, cameraViewMatrix, float, instanceIndex, mix, perspectiveDepthToViewZ, positionGeometry, screenSize, screenUV, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { createRain, type Rain } from './rain.ts';

export interface SoftRain extends Omit<Rain, 'color' | 'opacity'> {
  /** Depth of the solid world, a texture node of its pass. The rain stands in a scene without a depth buffer: drawn before the smoothing over time it would be wiped out. */
  depth: any;
  /** Its light at a place in the world, a shader function. It runs for every pixel: wrap what is expensive in `varying`. */
  light: (place: any) => any;
  /** How strong streaks and splashes are, as numbers or nodes. */
  streak?: any; splash?: any;
}

/** Call `update(camera, t, amount, dt)` once per frame, after the camera is placed. `dt` is the time since the last picture, 0 while the game stands still. */
export function createSoftRain(air: THREE.Scene, { depth, light, streak = 0.6, splash = 0.3, ...rest }: SoftRain) {
  const rain = createRain(new THREE.Scene() as any, rest), pace = uniform(new THREE.Vector3()) as any, quad = new THREE.PlaneGeometry(1, 1);
  const thin = (from: THREE.InstancedMesh, falls: boolean) => {
    const list = new THREE.InstancedInterleavedBuffer(from.instanceMatrix.array as Float32Array, 16, 1), g = Object.assign(new THREE.InstancedBufferGeometry(), { index: quad.index, attributes: { ...quad.attributes }, instanceCount: 0 });
    list.setUsage(THREE.DynamicDrawUsage);
    ['wide', 'along', 'mid'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(list, 3, [0, 4, 12][i])));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, premultipliedAlpha: true, side: THREE.DoubleSide }), wide = (attribute('wide', 'vec3') as any).length(), long = attribute('along', 'vec3') as any, mid = attribute('mid', 'vec3') as any;
    const q = positionGeometry as any, eye = (p: any) => cameraViewMatrix.mul(vec4(p, 1)).xyz as any, half = falls ? long.add(pace.mul(1 / 80)).mul(0.5) : vec3(0, long.length().mul(0.7), 0);
    const a = eye(mid.sub(half)).toVar(), b = eye(mid.add(half)).toVar(), at = (mix(a, b, q.y.add(0.5)) as any).toVar(), far = at.z.negate().max(0.05), pixel = far.mul(2).div((cameraProjectionMatrix as any).element(1).y).div(screenSize.y);
    const way = b.xy.div(b.z.negate().max(0.05)).sub(a.xy.div(a.z.negate().max(0.05))), across = vec2(way.y, way.x.negate()).div(way.length().max(1e-5));
    const real = falls ? float(0.0016).add((instanceIndex as any).mul(0.618).fract().pow(3).mul(0.004)) : wide.mul(1.1), drawn = real.max(pixel.mul(1.6));
    const there = falls ? wide.div(far.mul(0.0015)).clamp(0, 1).mul(far.smoothstep(0.8, 2.2)) : wide.mul(1e3).min(1).mul(far.smoothstep(2.5, 6)).mul(far.smoothstep(9, 14).oneMinus());
    m.vertexNode = cameraProjectionMatrix.mul(vec4(at.x.add(across.x.mul(q.x).mul(drawn)), at.y.add(across.y.mul(q.x).mul(drawn)), at.z, there.greaterThan(0.001).select(float(1), float(0)))) as any;
    const c = uv().sub(0.5).mul(2) as any, z = varying(at.z) as any, dim = varying(real.div(drawn).pow(0.7).mul(there).mul(falls ? long.length().div(half.length().mul(2)).min(1) : 1)) as any; // a longer streak is the same water, so it is fainter: else fast rain looks like scratches
    const clear = z.sub(perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar)).step(0) as any, soft = c.x.mul(c.x).oneMinus().max(0).mul(c.y.mul(c.y).oneMinus().max(0).sqrt());
    m.colorNode = vec4(light(mid), soft.mul(dim).mul(clear).mul(falls ? streak : splash)) as any;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; air.add(mesh);
    return { mesh, update() { g.instanceCount = from.count; list.needsUpdate = true; } };
  };
  const all = [thin(rain.streaks, true), thin(rain.splashes, false)], eye = new THREE.Vector3(), move = new THREE.Vector3();
  return {
    update(camera: THREE.Camera, t: number, amount: number, dt: number): void {
      for (const { mesh } of all) mesh.visible = amount > 0;
      if (dt > 0 && move.copy(camera.position).sub(eye).length() < 10) pace.value.lerp(move.divideScalar(dt).clampLength(0, 60), 0.5);
      eye.copy(camera.position);
      if (amount <= 0) return;
      rain.update(camera, t, amount);
      for (const part of all) part.update();
    },
    /** For the end of a level. */
    dispose(): void { rain.dispose(); quad.dispose(); for (const { mesh } of all) { air.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } },
  };
}
