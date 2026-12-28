// The evening of the mountain lake: golden hour, sunset, blue hour and night in one unbroken shot. Without `?hour=` in the address nothing here runs.
// `?hour=20.3` stands still. `?hour=19.4-21&seconds=90` runs. The sun touches the horizon at 20.0. `?off=` knows dusk, stars, moon, clouds, grade.
import * as THREE from 'three/webgpu';
import { Fn, fract, max, mix, normalize, positionWorld, cameraPosition, screenSize, select, sin, step, time, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { lens, LOOK, off } from './look.ts';

const { clamp, degToRad, lerp } = THREE.MathUtils, on = (name: string) => !off.has(name);
const asked = new URLSearchParams(location.search), [first, last] = (asked.get('hour') ?? '').split('-').map(Number);
/** The evening begins with the light of LOOK, and ends before the moon goes behind the western wall. */
const inside = (h: number) => clamp(h, 19.37, 21.1);
/** The hours of the shot and how long it takes, or null: the light of LOOK stands still. */
export const hour = first > 0 ? { from: inside(first), to: inside(last || first), seconds: Number(asked.get('seconds')) || 90 } : null;

/** One row for each height of the sun, in degrees. Everything between two rows is mixed, so all of it changes together.
 *  Light and sky are in the units of LOOK: row one is the picture without `?hour=`. `edge` is the light on the outline of the hero, on the side of the moon. */
const ROWS = [
  // The light of the sun, or of the moon in the last two rows. It is 0 where one gives way to the other.
  { sun: 9, light: 9, tone: [1, 0.53, 0.23], day: 1, sky: 1.7, exposure: 0.55, haze: 0.0002, hazeMost: 0.75, zenith: [0, 0, 0], rim: [0, 0, 0], glow: [0, 0, 0], warm: 0, belt: 0, cloud: [0, 0, 0], shade: [0.2, 0.25, 0.34], lit: [1.3, 0.92, 0.62], beam: 1, glint: [1, 0.434, 0.162], water: 1, stars: 0, dim: 0, grain: 0.12, window: 1, lamp: 1, edge: [0, 0, 0] },
  { sun: 5, light: 8.5, tone: [1, 0.36, 0.12], day: 1, sky: 2, exposure: 0.72, haze: 0.0002, hazeMost: 8, zenith: [0.01, 0.025, 0.06], rim: [0.02, 0.035, 0.07], glow: [0.6, 0.2, 0.05], warm: 1, belt: 0.2, cloud: [0.5, 0.25, 0.12], shade: [0.17, 0.2, 0.3], lit: [1.2, 0.68, 0.36], beam: 1, glint: [1, 0.34, 0.1], water: 0.85, stars: 0, dim: 0, grain: 0.12, window: 1, lamp: 1, edge: [0, 0, 0] },
  { sun: 1.5, light: 8, tone: [1, 0.2, 0.06], day: 0.8, sky: 2.3, exposure: 0.78, haze: 0.00018, hazeMost: 3, zenith: [0.02, 0.055, 0.14], rim: [0.06, 0.08, 0.15], glow: [1.7, 0.46, 0.07], warm: 1, belt: 0.9, cloud: [1, 0.3, 0.12], shade: [0.13, 0.14, 0.23], lit: [0.8, 0.3, 0.13], beam: 1, glint: [0.8, 0.16, 0.03], water: 0.65, stars: 0, dim: 0.1, grain: 0.12, window: 1, lamp: 1, edge: [0, 0, 0] },
  { sun: -1, light: 0, tone: [1, 0.12, 0.02], day: 0.4, sky: 2.5, exposure: 0.82, haze: 0.00016, hazeMost: 3, zenith: [0.018, 0.058, 0.17], rim: [0.05, 0.075, 0.16], glow: [1.6, 0.36, 0.04], warm: 1, belt: 0.8, cloud: [0.85, 0.16, 0.1], shade: [0.08, 0.1, 0.19], lit: [0.8, 0.3, 0.13], beam: 0, glint: [0, 0, 0], water: 0.45, stars: 0, dim: 0.35, grain: 0.1, window: 0.95, lamp: 1.1, edge: [0, 0, 0] },
  { sun: -4, light: 0, tone: [0.42, 0.63, 1], day: 0, sky: 2.5, exposure: 0.95, haze: 0.00015, hazeMost: 3, zenith: [0.009, 0.038, 0.14], rim: [0.018, 0.055, 0.15], glow: [0.8, 0.17, 0.02], warm: 1, belt: 0.1, cloud: [0.06, 0.03, 0.07], shade: [0.03, 0.055, 0.125], lit: [0.045, 0.075, 0.13], beam: 0, glint: [0, 0, 0], water: 0.25, stars: 0.1, dim: 0.75, grain: 0.07, window: 0.8, lamp: 1.4, edge: [0.006, 0.011, 0.024] },
  { sun: -8, light: 1.1, tone: [0.42, 0.63, 1], day: 0, sky: 2.4, exposure: 1.6, haze: 0.00015, hazeMost: 3, zenith: [0.004, 0.017, 0.064], rim: [0.019, 0.058, 0.14], glow: [0.1, 0.028, 0.012], warm: 1, belt: 0, cloud: [0.004, 0.005, 0.012], shade: [0.012, 0.022, 0.05], lit: [0.045, 0.075, 0.13], beam: 1, glint: [0.02, 0.027, 0.035], water: 0.12, stars: 0.75, dim: 0.95, grain: 0.05, window: 0.65, lamp: 1.5, edge: [0.05, 0.075, 0.12] },
  { sun: -13, light: 2.1, tone: [0.42, 0.63, 1], day: 0, sky: 2.4, exposure: 2.05, haze: 0.00015, hazeMost: 3, zenith: [0.0034, 0.0125, 0.044], rim: [0.021, 0.062, 0.145], glow: [0.004, 0.004, 0.006], warm: 1, belt: 0, cloud: [0.002, 0.003, 0.006], shade: [0.007, 0.014, 0.034], lit: [0.05, 0.085, 0.15], beam: 1, glint: [0.04, 0.052, 0.068], water: 0.08, stars: 1, dim: 1, grain: 0.04, window: 0.6, lamp: 1.6, edge: [0.075, 0.11, 0.17] },
];
type Row = (typeof ROWS)[number];
/** The row for a height of the sun. */
export function rowAt(sun: number): Row {
  let i = 1;
  while (i < ROWS.length - 1 && ROWS[i].sun > sun) i++;
  const a = ROWS[i - 1], b = ROWS[i], k = clamp((a.sun - sun) / (a.sun - b.sun), 0, 1), out: any = {};
  for (const key of Object.keys(a) as (keyof Row)[]) {
    const p = a[key], q = b[key];
    out[key] = typeof p === 'number' ? lerp(p, q as number, k) : p.map((v, c) => lerp(v, (q as number[])[c], k));
  }
  return out;
}

// ---------------------------------------------------------------- where sun, moon and stars stand

/** Sun, moon and stars all turn round one axis, 15 degrees an hour. The axis lies low, so the sun goes down steeply and stays in the gap of the western wall. */
const AXIS = new THREE.Vector3().setFromSphericalCoords(1, degToRad(90 - 18), degToRad(212 - 90)), WEST = new THREE.Vector3().setFromSphericalCoords(1, degToRad(90), degToRad(212));
/** Where the moon stands when the sun touches the horizon: above it and to its right, so it follows the sun down as a crescent, and comes into the picture from above. */
const MOON = new THREE.Vector3().setFromSphericalCoords(1, degToRad(90 - 33), degToRad(190));
const turned = (from: THREE.Vector3, h: number, out: THREE.Vector3) => out.copy(from).applyAxisAngle(AXIS, degToRad((20 - h) * 15));
export const sunAt = (h: number, out = new THREE.Vector3()) => turned(WEST, h, out);
const heightOf = (d: THREE.Vector3) => Math.asin(clamp(d.y, -1, 1)) / degToRad(1);
/** The direction that light and shadow come from. The change from sun to moon happens where neither gives light. */
export const lightAt = (h: number, out = new THREE.Vector3()) => (heightOf(sunAt(h, out)) > -2.5 ? out : turned(MOON, h, out));

// ---------------------------------------------------------------- numbers for the shaders

const now = rowAt(9), paints = new Map<string, { value: any }>();
const read = (key: keyof Row) => { const v = now[key]; return typeof v === 'number' ? v : new THREE.Vector3(...v); };
/** A number of the row that a material reads. Without an hour it is `plain`, and the shader is the one it was before. */
export function live(key: keyof Row, plain: any): any {
  if (!hour) return plain;
  if (!paints.has(key)) paints.set(key, uniform(read(key) as any));
  return paints.get(key);
}

/** Paints the sky after the sun and moves everything with the hour. Returns the step for each picture, which tells the hour. */
export function evening(scene: THREE.Scene, sunDirection: THREE.Vector3, at: (p: any, size: number) => any): (seconds: number) => number {
  const sky = scene.children.find((o: any) => o.isSkyMesh) as any, light = scene.children.find((o: any) => o.isSunLight) as any;
  const sun = new THREE.Vector3(), moon = new THREE.Vector3(), turn = [0, 1, 2].map(() => new THREE.Vector3()), sunNow = uniform(sun), moonNow = uniform(moon);
  const material = sky.material as THREE.NodeMaterial, noon = (material.colorNode as any).rgb;
  material.colorNode = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), h = d.y.max(0).toVar();
    // 1 towards the place where the sun went down, 0 on the other side of the sky.
    const side = normalize(d.xz.add(1e-5)).dot(normalize(sunNow.xz)).mul(0.5).add(0.5).toVar(), away = side.oneMinus();
    // The sky of look.ts belongs to the light. When that becomes the moon it would be day again, so it is gone before.
    const c = vec3(noon).mul(live('day', 1)).mul(sunNow.y.smoothstep(-0.0436, -0.03)).toVar();
    if (on('dusk')) {
      c.addAssign(mix(live('zenith', 0), live('rim', 0), h.mul(-3.6).exp()));
      // Near the sun the long way through the air takes the blue away first. Glow added to a blue sky would be pink.
      c.mulAssign(mix(vec3(1), vec3(0.95, 0.62, 0.28), side.pow(5).mul(h.mul(-3).exp()).mul(live('warm', 0))));
      // Red at the horizon, then gold, then a pale arch that reaches high up. The red ends first.
      const glow = live('glow', 0) as any, low = side.pow(9), arch = glow.dot(vec3(0.3, 0.6, 0.1));
      c.addAssign(glow.mul(h.mul(-9).exp()).mul(low).add(vec3(1, 0.62, 0.26).mul(arch).mul(h.mul(-4.5).exp()).mul(side.pow(4)).mul(0.7)).add(vec3(0.42, 0.5, 0.66).mul(arch).mul(h.mul(-2).exp()).mul(side.pow(2)).mul(0.3)));
      // Opposite the sun the shadow of the earth climbs, blue and dull, with a rose band on top of it.
      const edge = sunNow.y.mul(-1.2).add(0.1), band = h.sub(edge).div(0.1);
      c.addAssign(vec3(0.17, 0.065, 0.09).mul(band.mul(band).negate().exp()).mul(away.pow(1.5)).mul(live('belt', 0)));
    }
    // A sunset has gold and rose, and hardly any yellow-green between them.
    if (on('dusk')) c.y.assign(mix(c.y, c.y.min(c.x.mul(0.76).max(c.z.mul(0.86))), live('warm', 0)));
    if (on('clouds')) {
      // Thin high cloud, lit from below when the ground is already dark.
      const p = d.xz.div(h.add(0.16)), wisp = at(p.mul(vec2(1, 0.42)).add(vec2(time.mul(0.0006), 0)), 2.7).a.mul(0.65).add(at(p.mul(vec2(1.3, 0.5)), 0.83).r.mul(0.35));
      const thick = wisp.smoothstep(0.47, 0.75).mul(h.smoothstep(0.03, 0.2)).mul(0.7);
      c.assign(mix(c, c.mul(0.75).add((live('cloud', 0) as any).mul(side.pow(2).mul(0.85).add(0.15))), thick));
    }
    const eye = sky.showSunDisc as any; // 0 while the light from the sky is made: points as small as stars would make it flicker
    const space = vec3(0).toVar();
    if (on('stars')) {
      const t = turn.map((v) => d.dot(uniform(v))), s = vec3(t[0], t[1], t[2]).toVar(), a = s.abs().toVar();
      // The sky as six sides of a box, each a grid with one star in a cell. No star reaches the edge of its cell, so none is cut.
      const x = a.x.greaterThan(a.y.max(a.z)), y = a.y.greaterThan(a.z);
      const flat = select(x, s.yz.div(a.x), select(y, s.xz.div(a.y), s.xy.div(a.z))).mul(46).toVar(), face = select(x, step(0, s.x), select(y, step(0, s.y).add(2), step(0, s.z).add(4)));
      const cell = flat.floor(), random = (n: number) => fract(sin(cell.dot(vec2(12.99, 78.23)).add(face.mul(37.7)).add(n)).mul(43758.5)) as any;
      const gap = flat.sub(cell).sub(vec2(random(1), random(2)).mul(0.8).add(0.1)).length().mul(screenSize.y.div(46 * 1.04)); // pixels, for a lens of 55 degrees
      const power = random(3).pow(11).mul(random(8).step(0.6)).toVar();
      const twinkle = sin(time.mul(random(5).mul(5).add(3)).add(random(6).mul(6.28))).mul(h.mul(-3).exp().mul(0.45)).add(1);
      const star = mix(vec3(1, 0.78, 0.56), vec3(0.7, 0.82, 1), random(7)).mul(gap.div(power.mul(0.55).add(0.62)).pow(2).negate().exp()).mul(power.mul(2.2).add(random(4).pow(3).mul(0.3))).mul(twinkle);
      const across = s.dot(normalize(vec3(0.42, 0.75, -0.5))), milk = at(vec2(s.x.sub(s.z), s.y.add(s.x)), 1.9).a.mul(at(vec2(s.x.add(s.y), s.z), 0.6).r.mul(0.8).add(0.5));
      space.assign(star.add(vec3(0.05, 0.05, 0.07).mul(across.div(0.17).pow(2).negate().exp()).mul(milk.smoothstep(0.25, 0.8))).mul(h.smoothstep(0.04, 0.4)).mul(live('stars', 0)));
    }
    if (on('moon')) {
      const R = 0.0105, aside = d.sub(moonNow.mul(d.dot(moonNow))).div(R).toVar(), r = aside.length(), disc = r.smoothstep(1, 0.93).mul(step(0, d.dot(moonNow))).toVar();
      const ball = aside.sub(moonNow.mul(max(r.mul(r).oneMinus(), 0).sqrt())), lit = ball.dot(sunNow).smoothstep(0, 0.35), seas = at(aside.xy.add(aside.z), 5.3).a.smoothstep(0.35, 0.7).mul(0.45).oneMinus();
      space.assign(mix(space, vec3(1, 0.95, 0.86).mul(seas).mul(lit.mul(2.6).add(0.012)).mul((live('stars', 0) as any).mul(0.85).add(0.15)), disc));
    }
    return vec4(c.add(space.mul(eye)), 1);
  })();
  material.needsUpdate = true;

  const angle = new THREE.Quaternion(), lamps: { lamp: THREE.PointLight; strength: number; reach: number }[] = [];
  scene.traverse((o: any) => { if (o.isPointLight) lamps.push({ lamp: o, strength: o.intensity, reach: o.distance }); });
  let lit = NaN;
  return (seconds) => {
    const h = lerp(hour!.from, hour!.to, clamp(seconds / hour!.seconds, 0, 1));
    sunAt(h, sun); turned(MOON, h, moon);
    angle.setFromAxisAngle(AXIS, degToRad((h - 20) * 15));
    turn.forEach((v, i) => v.set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(angle.clone().invert()));
    Object.assign(now, rowAt(heightOf(sun)));
    for (const [key, node] of paints) { const v = now[key as keyof Row]; if (typeof v === 'number') node.value = v; else node.value.set(...v); }

    lightAt(h, sunDirection);
    light.position.copy(sunDirection); sky.sunPosition.value.copy(sunDirection);
    // The light from the sky is made again after every twentieth of a degree: more often costs time, less often shows as steps.
    if (!(Math.abs(h - lit) < 0.0033)) { lit = h; LOOK.sunElevation = heightOf(sunDirection); LOOK.sunAzimuth = Math.atan2(sunDirection.x, sunDirection.z) / degToRad(1); }
    LOOK.sunIntensity = now.light; LOOK.sunColor = new THREE.Color(...(now.tone as [number, number, number])).getHex();
    LOOK.skyLight = now.sky; LOOK.exposure = now.exposure; LOOK.hazeDensity = now.haze; LOOK.hazeBrightest = now.hazeMost; LOOK.grain = now.grain; // grain only adds light, and a dark sky shows it most
    for (const { lamp, strength, reach } of lamps) { lamp.intensity = strength * now.lamp; lamp.distance = reach * (2 * now.lamp - 1); }
    return h;
  };
}

// In weak light the eye loses colour, red first, and dark things turn blue. Lamps keep theirs.
if (hour && on('grade')) lens.grade = (image) => {
  const dark = live('dim', 0) as any, bright = image.rgb.dot(vec3(0.2126, 0.7152, 0.0722)).toVar(), shade = bright.smoothstep(0.25, 0).mul(dark);
  return vec4(mix(image.rgb, vec3(0.62, 0.86, 1.5).mul(image.rgb.dot(vec3(0.1, 0.5, 0.4))), shade.mul(0.55)), 1);
};
