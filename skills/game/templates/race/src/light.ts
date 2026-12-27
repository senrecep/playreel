// Light that bounces: from the ground up, from a lit slope into the shade, from a red car on the wet road beside it.
// It is known beforehand and not searched in the picture. One walk over the map of the land at the start finds how much sky every place sees and what the slopes around it
// send back, and a car is a box whose sides send back their colour. `?gi=screen` in look.ts does it the other way, to compare.
import * as THREE from 'three/webgpu';
import { AnalyticLightNode } from 'three/webgpu';
import { float, Fn, Loop, mix, normalWorld, positionWorld, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import type { Car } from './sim.ts';
import { LENGTH } from './road.ts';
import { GI, LOOK } from './look.ts';
import { built, level } from './words.ts';

class BounceLight extends THREE.Light { give!: () => { light: any; open: any }; }
class BounceNode extends AnalyticLightNode<BounceLight> {
  static get type() { return 'BounceNode'; }
  setup(builder: any): any {
    const { light, open } = (this as any).light.give();
    builder.context.irradiance.addAssign(light);
    builder.context.ambientOcclusion.mulAssign(open);
  }
}

/** The colour of the land seen from a hundred metres, linear: meadow and forest, rock, snow, water. It must be the mean of what the materials show, or the bounce has a colour that is nowhere. */
const LAND = { green: [0.042, 0.058, 0.02], rock: [0.17, 0.15, 0.135], snow: [0.72, 0.76, 0.82], water: [0.02, 0.035, 0.04] };
const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Two small maps of the land. `slopes`: light of the slopes around a place for a sun of strength 1, and in a the share of the sky it sees. `ground`: what the ground there sends up. */
function walk(map: THREE.DataTexture, sun: THREE.Vector3, cells: number, size: number) {
  const M = map.image.width, step = M / cells, from = THREE.DataUtils.fromHalfFloat, data = map.image.data as Uint16Array, cell = size / cells;
  const h = new Float32Array(cells * cells), send = new Float32Array(cells * cells * 3), slopes = new Float32Array(cells * cells * 4), ground = new Float32Array(cells * cells * 4);
  const read = (i: number, j: number, c: number) => from(data[(Math.min(M - 1, Math.floor(j * step)) * M + Math.min(M - 1, Math.floor(i * step))) * 4 + c]);
  for (let j = 0, k = 0; j < cells; j++) for (let i = 0; i < cells; i++, k++) h[k] = read(i, j, 2);
  for (let j = 0, k = 0; j < cells; j++) for (let i = 0; i < cells; i++, k++) {
    const x = (h[k + (i < cells - 1 ? 1 : 0)] - h[k - (i ? 1 : 0)]) / (2 * cell), y = (h[k + (j < cells - 1 ? cells : 0)] - h[k - (j ? cells : 0)]) / (2 * cell), n = Math.hypot(x, y, 1);
    // Rows run along -z, so a slope that climbs with the rows looks towards +z.
    const facing = Math.max(0, (-x * sun.x + sun.y + y * sun.z) / n), lit = h[k] > read(i, j, 0) - 2 ? facing : 0;
    const high = smoothstep(h[k], 430, 560) * smoothstep(1 / n, 0.5, 0.66), rock = Math.max(1 - smoothstep(1 / n, 0.66, 0.82), smoothstep(h[k], 270, 420) * 0.8);
    for (let c = 0; c < 3; c++) {
      const own = h[k] < -0.5 ? LAND.water[c] : lerp(lerp(LAND.green[c], LAND.rock[c], rock), LAND.snow[c], high);
      send[k * 3 + c] = own * (lit + 0.12); ground[k * 4 + c] = send[k * 3 + c];
    }
    ground[k * 4 + 3] = 1;
  }
  const WAYS = 16, FAR = [1, 2, 3, 5, 8, 13, 21];
  for (let j = 0, k = 0; j < cells; j++) for (let i = 0; i < cells; i++, k++) {
    let sky = 0;
    for (let w = 0; w < WAYS; w++) {
      const a = (w / WAYS) * 6.2832, dx = Math.cos(a), dy = Math.sin(a);
      let low = 0; // the sine of the highest slope so far, squared: that much of the light from above is hidden
      for (const far of FAR) {
        const q = Math.round(clamp(j + dy * far, 0, cells - 1)) * cells + Math.round(clamp(i + dx * far, 0, cells - 1)), up = h[q] - Math.max(0, h[k]), s = up > 0 ? (up * up) / (up * up + (far * cell) ** 2) : 0;
        if (s <= low) continue;
        for (let c = 0; c < 3; c++) slopes[k * 4 + c] += (send[q * 3 + c] * (s - low)) / WAYS;
        low = s;
      }
      sky += (1 - low) / WAYS;
    }
    slopes[k * 4 + 3] = sky;
  }
  const picture = (list: Float32Array) => {
    const t = new THREE.DataTexture(Uint16Array.from(list, THREE.DataUtils.toHalfFloat), cells, cells, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  return { slopes: picture(slopes), ground: picture(ground) };
}

export const CARS = 6;
/** Where the cars are, for the shaders of road and spray: place and direction of the nose, and colour. */
export function createField(colours: THREE.Color[]) {
  const where = Array.from({ length: CARS }, () => new THREE.Vector4(0, -1e4, 0, 0)), paint = colours.map((c) => new THREE.Vector4(c.r, c.g, c.b, 0));
  while (paint.length < CARS) paint.push(new THREE.Vector4());
  return {
    /** xyz of the middle of the car on the road, w its turn. */
    where: uniformArray(where) as any,
    /** Colour of the paint, and in w how hard it brakes, 0 to 1. */
    paint: uniformArray(paint) as any,
    set(cars: Car[], place: (car: Car, to: THREE.Vector4) => void) { cars.forEach((car, i) => { place(car, where[i]); paint[i].w += ((car.go < -0.05 ? 1 : 0) - paint[i].w) * 0.35; }); },
  };
}

/** `sunlit` answers for any place how much of the sun gets there. */
export function createBounce(scene: THREE.Scene, map: THREE.DataTexture, sunDirection: THREE.Vector3, field: ReturnType<typeof createField>, sunlit: (p: any) => any) {
  BounceLight.registerNode(BounceNode as any);
  const size = LENGTH + 2400, { slopes, ground } = walk(map, sunDirection, 256, size), much = level('gi'), rain = level('ssr');
  const sun = uniform(new THREE.Color()).onRenderUpdate((_: any, self: any) => self.value.set(LOOK.sunColor).multiplyScalar(LOOK.sunIntensity * lerp(1, 0.3, rain.value)) as any) as any; // in the rain the same light comes through the cloud, from everywhere
  /** Light of the whole sky on a flat place, about what sky.ts shows. */
  const above = mix(vec3(0.95, 1.35, 2.0), vec3(1.15, 1.3, 1.5), rain);
  const at = (t: THREE.Texture, p: any) => texture(t, vec2(p.x.add(2100), float(600).sub(p.z)).div(size)) as any;

  const ASPHALT = vec3(0.2, 0.19, 0.175);
  /** What the cars around add to a place on the ground, and how much sky they hide, with 2 added where the place is a part of a car and has the road below it. A side of a car is a long low wall: near it, it fills half of the view. */
  const cars = Fn(([p]: any) => {
    const sum = vec3(0).toVar(), dark = float(1).toVar(), over = float(0).toVar();
    Loop(CARS, ({ i }: any) => {
      const car = field.where.element(i), paint = field.paint.element(i).rgb, d = p.xz.sub(car.xz), c = car.w.cos(), s = car.w.sin();
      const across = d.x.mul(c).add(d.y.mul(s)).toVar(), along = d.x.mul(s).sub(d.y.mul(c)).abs(), beside = across.abs().sub(0.93).max(0), past = along.sub(2.2).max(0);
      const low = p.y.sub(car.y).smoothstep(0.1, 0.6).oneMinus(), gap = beside.mul(beside).add(past.mul(past)).sqrt().add(0.03);
      const share = gap.div(gap.mul(gap).add(0.32).sqrt()).oneMinus().mul(0.5).mul(low);
      // The side that looks at the sun sends back most.
      const side = vec2(c, s).mul(across.sign()), faces = side.dot(vec2(uniform(sunDirection).x, uniform(sunDirection).z)).max(0);
      // Beside the car stands its painted side, behind it only the black tail.
      sum.addAssign(paint.mul(share).mul(beside.add(0.02).div(gap).min(1)).mul(sun.mul(faces).mul(sunlit(p)).mul(1.7).add(above.mul(0.6))).mul(4.5));
      over.assign(over.max(gap.lessThan(0.75).and(p.y.sub(car.y).greaterThan(0.1)).select(float(2), float(0))));
      dark.mulAssign(share.mul(0.9).add(gap.smoothstep(0.02, 0.35).oneMinus().mul(0.35).mul(low)).oneMinus());
    });
    return vec4(sum, dark.add(over));
  });

  const light = new BounceLight(0xffffff, 1);
  light.give = () => {
    const n = normalWorld, up = n.y.mul(0.5).add(0.5), round = at(slopes, positionWorld).toVar(), road = ASPHALT.mul(sunlit(positionWorld).mul(0.5).add(0.12));
    const near = (cars as any)(positionWorld).toVar(), below = near.a.greaterThan(1.5).select(road, at(ground, positionWorld).rgb) as any, dark = near.a.mod(2) as any, touched = n.y.smoothstep(0.2, 0.8);
    const given = round.rgb.mul(up).add(below.mul(up.oneMinus())).mul(sun).mul(1.6).add(near.rgb.mul(touched));
    return { light: given.mul(much), open: mix(float(1), round.a.mul(0.8).add(0.2).mul(mix(float(1), dark, touched)), much) };
  };
  if (built('gi') && GI !== 'screen') scene.add(light);
  return { slopes, ground };
}
