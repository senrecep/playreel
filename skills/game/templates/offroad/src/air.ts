// Aerial perspective: what the air between you and a mountain does to it. Call it before buildWorld(), so the mist lies in front of it.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, exp, float, mix, output, pmremTexture, positionWorld, uniform, vec3, vec4 } from 'three/tsl';
import { LOOK, off } from './look.ts';
import { makeRng } from './rng.ts';
import { height, roadX, roadY } from './road.ts';

/** `clear` is how many times thicker the air is than on a clean day, so that hills 1 km away look like mountains 10 km away. `layer` is the height in metres in which
 *  the haze loses two thirds of its density. */
export const AIR = { clear: 9.5, dust: 1, layer: 420 };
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
  const blue = clean.div(clean.add(dust).max(1e-6)), tint = mix(blue.div(blue.dot(vec3(1 / 3)).max(1e-3)), vec3(1), 0.68) as any;
  scene.fogNode = vec4((output as any).rgb.mul(left).add(behind.mul(tint).mul(left.oneMinus())), (output as any).a) as any;
}

/** What shiny things mirror. The light of the sky knows no mountains, so wet mud and paint would glow with a horizon that is behind a rock. This is the same sky with the
 *  true skyline of the place in front of it, measured in the height map. `at(s)` makes it new every 150 m. ?off=skyline takes it away. */
export function createSkyline(renderer: THREE.WebGPURenderer, scene: THREE.Scene, materials: THREE.MeshStandardNodeMaterial[]) {
  const sky = scene.children.find((o: any) => o.isSkyMesh || o.showSunDisc) as any, room = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer), TURNS = 360, R = 200, random = makeRng(5);
  // Four rings: the ground under the car, the foot of the trees, their tops, the ridge. Trees of one height and one green make a pool look like spilled paint.
  const ring = new THREE.BufferGeometry(), pos = new Float32Array(TURNS * 4 * 3), paint = new Float32Array(TURNS * 4 * 3), index: number[] = [];
  const tone = new THREE.Color(), crown = Array.from({ length: TURNS }, () => 0.45 + random() * 0.9), colors = [0x2c2a1a, 0x2a2c1e, 0x1d2620, 0x46536a].map((c, i) => new THREE.Color(c).multiplyScalar([7, 6, 5.5, 4][i]));
  for (let i = 0; i < TURNS; i++) for (let r = 0; r < 4; r++) {
    tone.copy(colors[r]).multiplyScalar(r === 1 || r === 2 ? 0.35 + random() * 0.75 : 1).toArray(paint, (r * TURNS + i) * 3);
    if (r) { const a = (r - 1) * TURNS + i, b = (r - 1) * TURNS + ((i + 1) % TURNS); index.push(a, a + TURNS, b, b, a + TURNS, b + TURNS); }
  }
  ring.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ring.setAttribute('tone', new THREE.BufferAttribute(paint, 3)); ring.setIndex(index);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = attribute('tone', 'vec3') as any;
  const mesh = new THREE.Mesh(ring, m); mesh.frustumCulled = false; room.add(mesh);
  let made: THREE.RenderTarget | null = null, last = NaN;
  return (s: number): void => {
    if (off.has('skyline') || Math.abs(s - last) < 150) return;
    last = s;
    const x = roadX(s), z = -s, y = roadY(s) + 1;
    for (let i = 0; i < TURNS; i++) {
      const a = (i / TURNS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let steep = 0;
      for (let t = 30; t < 2200; t *= 1.09) steep = Math.max(steep, (height(x + dx * t, z + dz * t) - y) / t);
      const trees = Math.max(0.03, Math.min(steep * 0.5, 0.16)) * crown[i];
      [[2, -20], [R, -2], [R, trees * R], [R, Math.max(steep, trees) * R]].forEach(([far, up], r) => pos.set([dx * far, up, dz * far], (r * TURNS + i) * 3));
    }
    ring.attributes.position.needsUpdate = true;
    const disc = sky.showSunDisc.value; sky.showSunDisc.value = 0; room.add(sky);
    made = pmrem.fromScene(room, 0, 0.1, 20000, { renderTarget: made } as any);
    sky.showSunDisc.value = disc; scene.add(sky);
    for (const material of materials) { if (!material.envMap) material.needsUpdate = true; material.envMap = made.texture; material.envMapIntensity = LOOK.skyLight; }
  };
}
