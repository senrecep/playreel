// Aerial perspective: what the air between you and a mountain does to it. Call it before buildWorld(), so the mist lies in front of it.
import * as THREE from 'three/webgpu';
import { cameraPosition, exp, float, mix, output, pmremTexture, positionWorld, uniform, vec3, vec4 } from 'three/tsl';
import { LOOK, off } from './look.ts';

/** `clear` is how many times thicker the air is than on a clean day, so that hills 1 km away look like mountains 10 km away. `layer` is the height in metres in which
 *  the haze loses two thirds of its density. */
export const AIR = { clear: 11, dust: 1, layer: 420 };
const live = (key: keyof typeof AIR) => uniform(AIR[key]).onRenderUpdate(() => AIR[key]);

export function createAir(scene: THREE.Scene): void {
  if (off.has('air')) return; // The plain fog of look.ts stays: one share for all colours, and the same at every height.
  const ray = positionWorld.sub(cameraPosition), far = ray.length().toVar(), view = ray.div(far);
  // How much air lies on the way, when it thins out with the height: the integral of exp(-y / layer) along the ray.
  const thick = (layer: any) => { const a = exp(cameraPosition.y.max(0).div(layer).negate()), climb = ray.y.div(layer), flat = climb.abs().lessThan(1e-3); return far.mul(a).mul(flat.select(float(1), exp(climb.negate()).oneMinus().div(flat.select(float(1), climb)))); };
  // Clean air takes blue out of what is behind it, about five times more than red, and sends blue sky light in. Dust takes all colours alike and lies low.
  const clean = vec3(5.8e-6, 13.5e-6, 33.1e-6).mul(live('clear')).mul(thick(float(7000))), dust = float(2.1e-5).mul(live('clear')).mul(live('dust')).mul(thick(live('layer')));
  const left = exp(clean.add(dust).negate());
  const behind = (pmremTexture(scene.environment!, vec3(view.x, view.y.max(0.02), view.z), float(0.35)) as any).rgb.min(LOOK.hazeBrightest);
  // Light that was scattered on the way is bluer than the sky at the horizon as long as there is little of it.
  const blue = clean.div(clean.add(dust).max(1e-6)), tint = mix(blue.div(blue.dot(vec3(1 / 3)).max(1e-3)), vec3(1), 0.55) as any;
  scene.fogNode = vec4((output as any).rgb.mul(left).add(behind.mul(tint).mul(left.oneMinus())), (output as any).a) as any;
}
