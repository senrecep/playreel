// Mud and water that the wheels throw. How much depends on how fast the tyre slides over the ground, how soft it is there, and how hard the wheel presses.
// Every clod gets its start and its speed once, and the shader works out the rest of the flight. ?off=spray takes it away.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, float, Fn, mix, mrt, positionLocal, positionPrevious, uniform, uv, varying, vec3, vec4 } from 'three/tsl';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { off } from './look.ts';
import { makeRng } from './rng.ts';
import { use } from './settings.ts';
import { roadX } from './road.ts';
import { axes, type State } from './sim.ts';
import { ground, waterAt } from './track.ts';
import { TUNING as T } from './tuning.ts';

let calm = false;
use('shake', (on) => { calm = !on; });

export function createSpray(scene: THREE.Scene, at: (p: any, size: number) => any) {
  const random = makeRng(9), now = uniform(0);
  /** A pool of flying bits. The oldest one is used again. */
  const pool = (shape: THREE.BufferGeometry, material: THREE.Material, most: number) => {
    const g = Object.assign(new THREE.InstancedBufferGeometry(), { index: shape.index, attributes: { ...shape.attributes }, instanceCount: most });
    const born = new THREE.InstancedBufferAttribute(new Float32Array(most * 4).fill(-1e3), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    g.setAttribute('born', born); g.setAttribute('way', way);
    const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; scene.add(mesh);
    let next = 0;
    return { mesh, clear: () => { born.array.fill(-1e3); born.needsUpdate = true; }, throw: (p: number[], t: number, v: number[], size: number) => { born.setXYZW(next, p[0], p[1], p[2], t); way.setXYZW(next, v[0], v[1], v[2], size); next = (next + 1) % most; born.needsUpdate = way.needsUpdate = true; } };
  };
  const born = attribute('born', 'vec4') as any, way = attribute('way', 'vec4') as any, age = now.sub(born.w).max(0), size = way.w;
  /** Air slows small bits down: speed falls by `slow` per second. */
  const flight = (t: any, slow: number, fall: number) => { const k = t.mul(-slow).exp().oneMinus().div(slow); return born.xyz.add(way.xyz.mul(k)).add(vec3(0, float(-fall).mul(t.sub(k).div(slow)) as any, 0)); };

  const lump = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal')), v = lump.attributes.position;
  for (let i = 0; i < v.count; i++) { const k = 0.62 + 0.55 * random(); v.setXYZ(i, v.getX(i) * k, v.getY(i) * k, v.getZ(i) * k); } // torn off, so no two sides are alike
  lump.computeVertexNormals();
  const clay = new THREE.MeshStandardNodeMaterial({ roughness: 0.42, color: 0x3a2b1c, flatShading: true });
  // Below 0 the size means water.
  const wetBit = varying(way.w.step(0)) as any, tone = varying(born.x.mul(91.7).add(born.z.mul(57.3)).fract()) as any;
  clay.colorNode = mix(color(0x707872), mix(color(0x2c1d11), color(0x5c4128), tone), wetBit) as any; // water is dark, and bright only where it mirrors
  clay.roughnessNode = mix(float(0.12), float(0.85), wetBit) as any;
  clay.positionNode = Fn(() => {
    const here = flight(age, 0.9, 9.81).toVar(), before = flight(age.sub(1 / 60).max(0), 0.9, 9.81).toVar(), move = here.sub(before), pace = move.length().max(1e-4), ahead = move.div(pace);
    // A wet clod is pulled long in its flight.
    // Nothing flies into the lens: what comes nearer than 2.5 m shrinks away.
    // Each piece is flattened in its own way and tumbles. Drops are round.
    const own = born.x.mul(91.7).add(born.z.mul(57.3)).fract(), angle = age.mul(own.mul(22).add(6)).add(own.mul(40)), c = angle.cos(), s_ = angle.sin(), flat = mix(vec3(1), vec3(1.25, own.mul(0.5).add(0.35), own.mul(7).fract().mul(0.6).add(0.55)), way.w.step(0));
    const q = (positionLocal as any).mul(flat), tumbled = vec3(q.x.mul(c).sub(q.y.mul(s_)), q.x.mul(s_).add(q.y.mul(c)), q.z) as any, shape = vec3(tumbled.x, tumbled.y.mul(c).sub(tumbled.z.mul(s_)), tumbled.y.mul(s_).add(tumbled.z.mul(c))).mul(size.abs()).mul(here.distance(cameraPosition).smoothstep(1, 2.5)), long = shape.add(ahead.mul(shape.dot(ahead)).mul(pace.mul(10).min(1.7))).mul(age.lessThan(2.2).select(float(1), float(0)));
    positionPrevious.assign(before.add(long));
    return here.add(long);
  })() as any;
  const clods = pool(lump, clay, 5000); clods.mesh.castShadow = true;

  // The fine part hangs in the air as a brown veil, and over water as a white one.
  const veil = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide }), kind = varying(size.sign()) as any, old = varying(age) as any, turn = varying(born.x.add(born.z)) as any;
  const grown = size.abs().mul(age.mul(2.6).add(0.35).min(2.4));
  veil.positionNode = Fn(() => {
    const here = flight(age, 2.4, 5).toVar(), right = uniform(new THREE.Vector3()).onRenderUpdate(({ camera }: any, self: any) => self.value.setFromMatrixColumn(camera.matrixWorld, 0)) as any, up = uniform(new THREE.Vector3()).onRenderUpdate(({ camera }: any, self: any) => self.value.setFromMatrixColumn(camera.matrixWorld, 1)) as any;
    return here.add(right.mul(positionLocal.x).add(up.mul(positionLocal.y)).mul(grown).mul(age.lessThan(0.9).select(float(1), float(0))));
  })() as any;
  const c = uv().sub(0.5) as any, torn = at(c.mul(0.5).add(turn), 0.9).r.mul(0.65).add(at(c.mul(0.5).add(turn.mul(1.7)).add(old.mul(0.1)), 0.35).r.mul(0.6));
  veil.colorNode = vec4(mix(color(0x6d5236), color(0xaeb4b4), kind.step(0)) as any, c.length().smoothstep(0.05, 0.5).oneMinus().mul(torn.smoothstep(0.35, 0.85)).mul(old.mul(-4.2).exp()).mul(old.smoothstep(0, 0.03)).mul(0.62)) as any;
  veil.fog = false; // it hangs beside the car, and the mist is worked out anew for every layer of it: that was 3 ms
  Object.assign(veil, { mrtNode: mrt({ velocity: vec4(0) }) });
  const veils = pool(new THREE.PlaneGeometry(1, 1), veil, 900);

  const owed = [0, 0, 0, 0];
  let last = 0;
  return {
    clear(): void { clods.clear(); veils.clear(); last = 0; },
    update({ car, wet }: State, clock: number): void {
      const dt = clock < last || clock - last > 0.5 ? 0 : clock - last; // a new round, or a jump in time
      last = now.value = clock;
      if (!dt || off.has('spray')) return;
      const [right, up, back] = axes(car.turn), pace = Math.hypot(...car.speed);
      car.wheels.forEach((w, i) => {
        if (!w.load) return;
        const deep = waterAt(-w.z, w.x - roadX(-w.z)) - w.y, water = deep > 0.02 && deep < 1, press = Math.min(1.5, w.load / (T.mass * 2.45)), slip = Math.max(0, w.slide - 0.35), roll = Math.abs(w.spin) * T.wheelRadius;
        // Slip throws most. A wheel that only rolls still lifts a little, the more the faster it turns.
        const much = (water ? 0.25 : w.soft ** 1.3 * (0.8 + wet * 0.4)) * press * (Math.min(6, slip) * 330 + Math.max(0, roll - 2.5) * 60) + (water ? Math.max(0, pace - 1.5) * 260 * Math.min(1, deep * 9) : 0);
        owed[i] += much * dt * (calm ? 0.5 : 1);
        let held: { from: number[]; v: number[] } | null = null;
        const dir = Math.sign(w.spin) || 1, tyre = Math.min(17, roll * 0.62 + slip * 0.35);
        for (; owed[i] >= 1; owed[i]--) {
          const past = random() * dt, t = clock - past, across = (random() - 0.5) * 0.26, a = random() ** 1.4 * 1.25, side = (random() - 0.5) * 2.2;
          // It leaves the tread behind the wheel, at some height, along the turn of the tyre.
          const from = [0, 1, 2].map((k) => [w.x, w.y, w.z][k] - car.speed[k] * past + right[k] * across + back[k] * dir * Math.sin(a) * T.wheelRadius + up[k] * (1 - Math.cos(a)) * T.wheelRadius + (k === 1 ? 0.02 : 0));
          const v = [0, 1, 2].map((k) => car.speed[k] * 0.72 + back[k] * dir * Math.cos(a) * tyre * (0.55 + random() * 0.5) + up[k] * (Math.sin(a) * tyre * (0.35 + random() * 0.5) + random() * 1.3) + right[k] * side);
          if (water) { const out = Math.sign(i % 2 ? 1 : -1) * (1 + random() * 3) * Math.min(1.4, pace / 8); for (let k = 0; k < 3; k++) v[k] = car.speed[k] * (0.35 + random() * 0.35) + right[k] * out * (random() < 0.75 ? 1 : -0.7) + (k === 1 ? 0.8 + random() * 3.2 * Math.min(1.3, pace / 9) : 0); }
          // Mud comes off in clumps: most pieces fly close to the one before.
          if (!water && held && random() < 0.6) for (let k = 0; k < 3; k++) { from[k] = held.from[k] + (random() - 0.5) * 0.07; v[k] = held.v[k] * (0.93 + random() * 0.14); }
          else held = water ? null : { from: [...from], v: [...v] };
          if (from[1] < ground(from[0], from[2]) - 0.05) from[1] = ground(from[0], from[2]);
          if (random() < 0.9) clods.throw(from, t, v, water ? -0.003 - random() ** 4 * 0.0095 : 0.005 + random() ** 6 * 0.028);
          else veils.throw(from, t, v.map((s) => s * 0.7), (0.35 + random() * 0.5) * (water ? 1 : -1));
        }
      });
    },
  };
}
