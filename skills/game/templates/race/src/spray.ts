// Water that the wheels tear off the road: a rooster tail behind each car that hides the one in front of you, and rain. Only the picture knows of it, no rule does.
// Everything here stands in a scene of its own, which look.ts lays over the finished picture. So it has no depth buffer and asks the depth of the world by itself.
import * as THREE from 'three/webgpu';
import {
  attribute, cameraFar, cameraNear, cameraPosition, float, Fn, instanceIndex, Loop, mix, perspectiveDepthToViewZ, positionGeometry, positionLocal, positionView, positionWorld, screenUV, uniform, uv, varying, vec3, vec4,
} from 'three/tsl';
import type { createField } from './light.ts';
import { CARS } from './light.ts';
import { LOOK } from './look.ts';
import { createRain } from './rain.ts';
import type { Car, State } from './sim.ts';
import type { createSky } from './sky.ts';
import { heading, roadHeight } from './track.ts';
import { level, shows } from './words.ts';

/** `rate` puffs per car and second, seconds they live, metres they grow to, how thick one is, and how many drops of rain. */
export const SPRAY = { rate: 120, life: 1.5, size: 2.6, thick: 0.24, own: 0.55, rain: 4200, rainWidth: 1 };
const MOST = 1200, { lerp } = THREE.MathUtils;
const live = (key: keyof typeof SPRAY) => uniform(SPRAY[key]).onRenderUpdate(() => SPRAY[key]) as any;
/** A number between 0 and 1 for a whole number. The same puffs fly in every run. */
const dice = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createSpray(air: THREE.Scene, sky: ReturnType<typeof createSky>, field: ReturnType<typeof createField>, at: (p: any, size: number) => any, depth: any) {
  const now = uniform(0) as any, much = level('particles');
  /** Metres between this point and the solid world behind it. Below 0 it is hidden. */
  const room = positionView.z.sub(perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar)) as any;

  const quad = new THREE.PlaneGeometry(1, 1), g = Object.assign(new THREE.InstancedBufferGeometry(), { index: quad.index, attributes: { ...quad.attributes }, instanceCount: MOST });
  const born = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4).fill(-1e3), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  born.setUsage(THREE.DynamicDrawUsage); way.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('born', born); g.setAttribute('way', way);

  const b = attribute('born', 'vec4') as any, v = attribute('way', 'vec4') as any, age = now.sub(b.w).max(0), part = age.div(live('life')), own = float(instanceIndex) as any;
  const axis = (k: number) => uniform(new THREE.Vector3()).onRenderUpdate(({ camera }: any, self: any) => self.value.setFromMatrixColumn(camera.matrixWorld, k)) as any;
  const slowed = age.mul(-1.7).exp().oneMinus().div(1.7), size = part.sqrt().mul(live('size')).add(0.28).mul(v.w.fract().mul(0.6).add(0.7)), here = b.xyz.add(v.xyz.mul(slowed)).sub(vec3(0, age.mul(age).mul(0.55), 0));
  const veil = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, premultipliedAlpha: true, side: THREE.DoubleSide });
  veil.positionNode = here.add(axis(0).mul(positionLocal.x).add(axis(1).mul(positionLocal.y)).mul(size).mul(part.lessThan(1).select(float(1), float(0)))) as any;
  // Light on a puff, found once at each corner: the sky from above, the sun that shines through it from behind, and the lamps of the cars that stand in it.
  const sun = uniform(new THREE.Color()).onRenderUpdate((_: any, self: any) => self.value.set(0xe8ecf0).multiplyScalar(LOOK.sunIntensity * LOOK.sunRain) as any) as any;
  const shine = varying(Fn(() => {
    const look_ = here.sub(cameraPosition).normalize(), toward = look_.dot(sky.sun).max(0), sum = sky.seen(vec3(look_.x, 0.35, look_.z).normalize(), 5).rgb.mul(0.62).add(sun.mul(toward.pow(6).mul(0.22).add(0.035))).toVar();
    Loop(CARS, ({ i }: any) => {
      const car = field.where.element(i), brake = field.paint.element(i).w, s = car.w.sin(), c = car.w.cos(), lamp = car.xyz.add(vec3(s.mul(-2.3), 0.62, c.mul(2.3))), d = here.sub(lamp), near = d.dot(d).add(0.35);
      sum.addAssign(vec3(1, 0.05, 0.025).mul(brake.mul(1.5).add(0.07)).div(near));
      const white = car.xyz.add(vec3(s.mul(2.4), 0.5, c.mul(-2.4))), e = here.sub(white), far = e.length().add(0.4), beam = e.x.mul(s).sub(e.z.mul(c)).div(far).smoothstep(0.86, 1);
      sum.addAssign(vec3(1, 0.93, 0.8).mul(beam).mul(5).div(far.mul(far).add(3)));
    });
    return sum;
  })() as any) as any;
  const old = varying(part) as any, seed = varying(own.mul(0.6180339).fract()) as any, dense = varying(v.w.floor().div(100)) as any, c = uv().sub(0.5) as any;
  const turn = seed.mul(6.283), q = c.x.mul(turn.cos()).sub(c.y.mul(turn.sin())), r = c.x.mul(turn.sin()).add(c.y.mul(turn.cos())), spot = vec3(q, r, 0).xy.mul(0.7).add(seed.mul(13));
  const torn = at(spot, 1.1).a.mul(0.55).add(at(spot.add(old.mul(0.12)), 0.43).r.mul(0.5));
  const round = c.length().mul(2).oneMinus().clamp(0, 1), shape = round.mul(round).mul(3).sub(torn.mul(0.9)).add(0.12).clamp(0, 1);
  const alpha = shape.mul(old.oneMinus().max(0).pow(1.6)).mul(old.smoothstep(0, 0.04)).mul(live('thick')).mul(dense).mul(room.smoothstep(0, 0.9)).mul(positionView.z.negate().smoothstep(1.2, 6)).mul(much);
  veil.colorNode = vec4(shine.mul(torn.mul(0.5).add(0.72)), alpha) as any;
  const mesh = new THREE.Mesh(g, veil); mesh.frustumCulled = false; mesh.renderOrder = 1; air.add(mesh);

  // ---- rain: the drops of parts/rain.ts with another material. The camera races through them, so each one is drawn out by the way it goes while the shutter is open.
  let ground = (_x: number, _z: number) => 0;
  const rain = createRain(air as any, { most: SPRAY.rain, size: 15, wind: { x: 1.6, z: 1.2 }, stop: (x, z) => ground(x, z) });
  const drop = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, premultipliedAlpha: true }) as any, pace = uniform(new THREE.Vector3()) as any;
  drop.positionNode = positionLocal.add(pace.mul(positionGeometry.y).mul(1 / 60)) as any;
  const behind = sky.seen(positionWorld.sub(cameraPosition).normalize().add(vec3(0, 0.3, 0)).normalize(), 5).rgb;
  drop.colorNode = vec4(behind.mul(1.15).add(sun.mul(positionWorld.sub(cameraPosition).normalize().dot(sky.sun).max(0).pow(8).mul(0.35))), room.step(0).mul(0.34).mul(much)) as any;
  const splash = drop.clone(); splash.positionNode = null; // what has landed is not drawn out
  rain.streaks.material = drop; rain.splashes.material = splash;

  let next = 0, last = NaN; const due = new Float32Array(CARS), was = new Float32Array(CARS * 3).fill(NaN), eye = new THREE.Vector3(), move = new THREE.Vector3();
  const puff = (car: Car, i: number, k: number, back: number) => {
    const n = next, side = k % 3 ? (k % 3 === 1 ? -1 : 1) : 0, sin = Math.sin(car.turn), cos = Math.cos(car.turn), x = side * (0.8 + 0.12 * dice(n, 1)), z = 1.75 + dice(n, 2) * 0.5, fast = Math.min(1, car.u / 45);
    const px = lerp(car.x, was[i * 3], back), pz = lerp(car.z, was[i * 3 + 1], back), py = roadHeight(car.s, car.d);
    const drag = car.u * (0.42 + 0.2 * dice(n, 3)), out = (dice(n, 4) - 0.5) * 2.2 + side * 0.5, up = (side ? 2.9 : 2.1) * fast * (0.5 + dice(n, 5));
    born.setXYZW(n, px + cos * x - sin * z, py + 0.18 + 0.25 * dice(n, 6), pz + sin * x + cos * z, last - back * 0);
    way.setXYZW(n, sin * drag + cos * out, up, -cos * drag + sin * out, Math.floor(100 * Math.min(1, fast * fast * 1.5) * (i ? 1 : SPRAY.own)) + dice(n, 7) * 0.99);
    next = (next + 1) % MOST;
  };
  return {
    clear(): void { born.array.fill(-1e3); born.needsUpdate = true; was.fill(NaN); last = NaN; },
    /** `t` in seconds. Call after the camera is placed. */
    update({ cars }: State, t: number, dt: number, camera: THREE.Camera): void {
      const on = shows('particles'), amount = (much as { value: number }).value;
      mesh.visible = rain.streaks.visible = rain.splashes.visible = amount > 0;
      const passed = t - last; now.value = t;
      if (!on && !amount) { last = t; was.fill(NaN); return; }
      cars.slice(0, CARS).forEach((car, i) => {
        if (passed > 0 && passed < 0.3 && Number.isFinite(was[i * 3])) {
          due[i] += passed * SPRAY.rate * Math.min(1, car.u / 12);
          for (const many = Math.floor(due[i]), first = due[i]; due[i] >= 1; due[i]--) puff(car, i, Math.floor(due[i]) + Math.floor(t * 60), (due[i] - 0.5) / Math.max(1, first, many));
        }
        if (passed !== 0) was.set([car.x, car.z, 0], i * 3);
      });
      if (passed) born.needsUpdate = way.needsUpdate = true;
      last = t;
      const me = cars[0], y = roadHeight(me.s, 0), tilt = roadHeight(me.s + 5, 0) - roadHeight(me.s - 5, 0), h = heading(me.s), fx = Math.sin(h), fz = -Math.cos(h);
      ground = (x, z) => y + ((x - me.x) * fx + (z - me.z) * fz) * tilt * 0.1;
      if (dt > 0) pace.value.lerp(move.copy(camera.position).sub(eye).divideScalar(dt).clampLength(0, 60), 0.5);
      eye.copy(camera.position);
      rain.update(camera, t, amount);
    },
  };
}
