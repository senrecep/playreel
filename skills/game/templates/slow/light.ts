// The light of the night. A lamp here is a number and not a light of three: a pixel works out which lamps are near from its place along the street.
// Only the forty lamps of the tunnel are real lights, as long as nobody bakes them.
import * as THREE from 'three/webgpu';
import { cameraPosition, Fn, float, If, normalWorld, positionWorld, step, vec3 } from 'three/tsl';
import { BENDS, HALF, HIGH, LAMPS, roadX, ROW, SIDE, STREET, TUNNEL, WALK } from './plan.ts';
import { fails, has } from './words.ts';

const WHITE = new THREE.Color(1, 0.83, 0.62);
/** The colours of the street lamps and of the tunnel, for the shaders. */
export const sodium = vec3(1, 0.58, 0.25), white = vec3(1, 0.83, 0.62);
const STREET_POWER = 620, TUNNEL_POWER = 46, REACH = 20;
/** The line of the road, as `roadX` in plan.ts. */
export const bend = (s: any) => BENDS.reduce<any>((x, [far, long, from]) => x.add(s.div(long).add(from).sin().mul(far)), float(0));

/** Light of one lamp at `from`, on a thing of this colour: the same rule for matt and shiny as three has. */
const shine = (from: any, albedo: any, rough: any, power: any) => {
  const way = from.sub(positionWorld), far = way.length(), l = way.div(far), facing = normalWorld.dot(l).max(0);
  const half = l.add(cameraPosition.sub(positionWorld).normalize()).normalize(), a = rough.mul(rough).max(0.02), nh = normalWorld.dot(half).max(0), a2 = a.mul(a);
  const d = nh.mul(nh).mul(a2.sub(1)).add(1), gloss = a2.div(d.mul(d).mul(Math.PI)).mul(float(0.04).add(float(0.96).mul(float(1).sub(l.dot(half).max(0)).pow(5)))).mul(0.25);
  return albedo.div(Math.PI).add(gloss).mul(facing).mul(power(far, l));
};
const inside = (s: any, more: number) => s.greaterThan(TUNNEL[0] - more).and(s.lessThan(TUNNEL[1] + more));

/** What the lamps add to a surface. Goes into `emissiveNode`. */
export const nightLight = (albedo: any, rough: any, baked = false) => Fn(() => {
  const sum = vec3(0).toVar(), s = positionWorld.z.negate(), across = positionWorld.x.sub(bend(s)), street = across.div(STREET).round().clamp(-1, 1).mul(STREET).toVar();
  If(inside(s, 0).not(), () => {
    for (const k of [-1, 0, 1]) {
      const i = s.div(LAMPS).floor().add(k), at = i.add(0.5).mul(LAMPS), side = i.mod(2).mul(-2).add(1);
      const from = vec3(bend(at).add(street).add(side.mul(HALF - 1.7)), 8.05, at.negate());
      sum.addAssign(shine(from, albedo, rough, (far: any, l: any) => l.y.max(0).pow(1.5).mul(STREET_POWER).div(far.mul(far)).mul(far.div(44).pow(4).oneMinus().clamp(0, 1)).mul(inside(at, 6).select(0, 1))).mul(sodium));
    }
    // Shop windows light the pavement in front of them, and what is parked there.
    const wall = float(HALF + WALK).sub(across.sub(street).abs()), slot = s.div(6.4).floor().add(street).mul(12.9898).sin().mul(43758.5453).fract().smoothstep(0.35, 0.8);
    sum.addAssign(albedo.mul(vec3(1, 0.72, 0.42)).mul(wall.max(0).mul(-0.5).exp()).mul(step(-1, wall)).mul(positionWorld.y.smoothstep(3.6, 0.6)).mul(slot).mul(inside(s, 14).select(0, 0.9)));
  });
  // Once the tunnel is baked its lamps are gone. What moves through it, and what stands at its mouth, asks for the six nearest by number instead. Its floor and its vault have the light in their map.
  if (has('bake') && !baked && !fails('bake')) If(inside(s, REACH), () => { sum.addAssign(tunnelLamps(albedo, rough)); });
  return sum;
})();
const tunnelLamps = (albedo: any, rough: any) => {
  const s = positionWorld.z.negate(), near = s.sub(TUNNEL[0]).div(ROW).floor();
  let sum: any = vec3(0);
  for (const k of [-1, 0, 1]) for (const side of [-SIDE, SIDE]) {
    const i = near.add(k), at = i.add(0.5).mul(ROW).add(TUNNEL[0]), there = i.greaterThanEqual(0).and(i.lessThan((TUNNEL[1] - TUNNEL[0]) / ROW));
    sum = sum.add(shine(vec3(bend(at).add(side), HIGH, at.negate()), albedo, rough, (far: any) => far.mul(far).max(0.01).reciprocal().mul(far.div(REACH).pow(4).oneMinus().clamp(0, 1).pow(2)).mul(TUNNEL_POWER).mul(there.select(1, 0))));
  }
  return sum.mul(white);
};

/** Forty lights, as a beginner puts them there: each one is worked out for every pixel of every thing, also on the street. */
export function tunnelLights(): THREE.PointLight[] {
  return Array.from({ length: ((TUNNEL[1] - TUNNEL[0]) / ROW) * 2 }, (_, i) => {
    const light = new THREE.PointLight(WHITE, TUNNEL_POWER, REACH), s = TUNNEL[0] + (Math.floor(i / 2) + 0.5) * ROW;
    light.position.set(roadX(s) + (i % 2 ? SIDE : -SIDE), HIGH, -s);
    return light;
  });
}
