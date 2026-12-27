// The sky as one picture of all directions, with clouds that have a body. Rays are marched through a layer of air, a few columns of the picture in each frame, and joined
// over time. The sky dome, the haze, the light on everything and the wet road all read that picture, so the cost does not grow with the screen.
// To compare: `?clouds=screen` marches every pixel of the screen in every frame instead, `?clouds=88,1024` takes 88 steps and a picture 1024 wide.
import * as THREE from 'three/webgpu';
import {
  atan, Break, cameraPosition, float, Fn, If, interleavedGradientNoise, Loop, mix, positionWorld, screenCoordinate, screenUV, texture, texture3D, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { level } from './words.ts';

/** `cover` 0 to 1, heights in metres, `thick` is how much a metre of cloud takes away, `steps` along the ray and `lit` towards the sun. */
export const SKY = { cover: 0.3, coverRain: 0.7, low: 1050, high: 2500, thick: 0.017, steps: 44, lit: 5, wind: 11, haze: 0.00011, hazeRain: 0.00085, width: 2048, height: 512, slices: 16 };

const way = new URLSearchParams(location.search).get('clouds') ?? '', [steps, width] = way.split(',').map(Number);
if (steps) SKY.steps = steps;
if (width) { SKY.width = width; SKY.height = width / 4; }

/** The ball under the sky is smaller than the earth, so the layer comes down to the horizon after 25 km and not after 110. */
const BALL = 3e5;
const live = (key: keyof typeof SKY) => uniform(SKY[key]).onRenderUpdate(() => SKY[key]) as any;
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Billows that repeat in all three directions. R: large round heaps, G: small ones for the torn edge. Made once. */
function billows(): THREE.Data3DTexture {
  const N = 48, data = new Uint8Array(N * N * N * 4);
  const cells = (n: number, seed: number) => {
    let h = seed; const next = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 1013904223) >>> 0) / 2 ** 32;
    const at = Float32Array.from({ length: n * n * n * 3 }, next);
    return (x: number, y: number, z: number) => {
      const i = Math.floor(x * n), j = Math.floor(y * n), k = Math.floor(z * n);
      let best = 9;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const q = (wrap(i + a, n) * n * n + wrap(j + b, n) * n + wrap(k + c, n)) * 3, dx = x * n - i - a - at[q], dy = y * n - j - b - at[q + 1], dz = z * n - k - c - at[q + 2];
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
      return Math.max(0, 1 - Math.sqrt(best));
    };
  };
  const [a, b, c, d] = [cells(3, 11), cells(6, 23), cells(12, 37), cells(20, 51)];
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N, q = c(u, v, w);
    data[i] = 255 * Math.min(1, a(u, v, w) * 0.55 + b(u, v, w) * 0.32 + q * 0.2); data[i + 1] = 255 * Math.min(1, b(u, v, w) * 0.45 + q * 0.35 + d(u, v, w) * 0.3); data[i + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** `patches` is a picture whose alpha holds large soft spots, `toSun` a direction. */
export function createSky(renderer: THREE.WebGPURenderer, patches: THREE.Texture, toSun: THREE.Vector3) {
  const noise = billows(), sun = uniform(toSun) as any, drift = uniform(0) as any, rain = level('ssr'), body = level('clouds');
  const low = live('low'), high = live('high'), cover = mix(live('cover'), live('coverRain'), rain).mul(body) as any;
  /** Sunlight on the top of a cloud, and the light of the sky on it. */
  const beam = mix(vec3(8.4, 7.5, 6.2), vec3(2.9, 2.65, 2.4), rain), shine = mix(vec3(0.62, 0.74, 0.95), vec3(0.2, 0.23, 0.28), rain);

  /** The air without a cloud: deep above, pale at the horizon, warm around the sun. Before the clouds come it is one flat blue. */
  const air: any = Fn(([d]: any) => {
    const up = d.y.max(0), near = d.dot(sun).max(0);
    const clear = mix(vec3(0.66, 0.82, 1.02), vec3(0.09, 0.24, 0.62), up.pow(0.42)), dull = mix(vec3(0.44, 0.46, 0.48), vec3(0.12, 0.15, 0.2), up.pow(0.5));
    const glow = vec3(1, 0.86, 0.66).mul(near.pow(5).mul(0.35).add(near.pow(60).mul(1.1)));
    return mix(vec3(0.24, 0.5, 0.92), mix(clear, dull, rain).add(glow.mul(mix(float(1), float(0.8), rain))), body);
  });

  /** How thick the cloud is at a place. `up` is the height in the layer, 0 to 1. Large patches say where, heaps give the shape, small ones tear the edge. */
  const density: any = Fn(([p, up, fine]: any) => {
    const flat = p.xz.add(vec2(drift, drift.mul(0.35)));
    const where = (texture(patches, flat.div(21000)) as any).level(0).a.mul(0.65).add((texture(patches, flat.div(6700).add(0.37)) as any).level(0).a.mul(0.35));
    const much = where.sub(0.5).mul(1.5).add(cover).clamp(0, 1).toVar();
    // Flat below, round above, and high only where the patch is dense.
    const shape = up.smoothstep(0, 0.09).mul(up.smoothstep(much.mul(0.75).add(0.1), much.mul(0.95).add(0.3)).oneMinus());
    const heap = (texture3D(noise, vec3(flat.x, p.y.mul(1.35), flat.y).div(3900)) as any).level(0).r;
    const d = heap.mul(1.25).sub(much.oneMinus().mul(0.95)).mul(shape).toVar();
    If(d.greaterThan(0).and(fine.greaterThan(0.5)), () => {
      const torn = (texture3D(noise, vec3(flat.x, p.y.sub(drift.mul(0.4)), flat.y).div(880)) as any).level(0).g;
      d.subAssign(torn.oneMinus().mul(0.3).mul(d.mul(2.2).oneMinus().clamp(0.15, 1)));
    });
    return d.clamp(0, 1);
  });

  const lobe = (c: any, g: number) => float((1 - g * g) / (4 * Math.PI)).div(float(1 + g * g).sub(c.mul(2 * g)).pow(1.5));
  /** Light of the clouds along a ray in rgb, already dimmed by the air in front of them, and in a how much of the sky behind them is left. */
  const march: any = Fn(([d, shift]: any) => {
    const up = d.y.max(0.004).toVar(), over = (h: any) => { const b = up.mul(BALL); return b.mul(b).add(h.mul(2 * BALL)).add(h.mul(h)).sqrt().sub(b); };
    const from = over(low).toVar(), way = over(high).sub(from).min(9000).toVar(), part = way.div(SKY.steps).toVar();
    const left = float(1).toVar(), sum = vec3(0).toVar(), c = d.dot(sun);
    const ahead = lobe(c, 0.78), around = lobe(c, 0.1), some = lobe(c, 0.4);
    Loop(SKY.steps, ({ i }: any) => {
      const t = from.add(part.mul(float(i).add(shift))).toVar(), p = d.mul(t).toVar();
      const h = p.y.add(t.mul(t).mul(d.y.mul(d.y).oneMinus()).div(2 * BALL)).sub(low).div(high.sub(low)).toVar(), at = vec3(p.x, h.mul(high.sub(low)), p.z).toVar();
      const much = density(at, h, float(1)).toVar();
      If(much.greaterThan(0.004), () => {
        // Towards the sun, in steps that grow: what lies between makes the base dark and leaves the edge bright.
        const deep = float(0).toVar(), step = float(55).toVar(), q = at.toVar();
        Loop(SKY.lit, () => { q.addAssign(sun.mul(step)); deep.addAssign(density(q, q.y.div(high.sub(low)), float(0)).mul(step)); step.mulAssign(1.9); });
        deep.mulAssign(live('thick'));
        // Light that was thrown about once, a few times and often: each reaches deeper and knows less where it came from.
        const direct = deep.negate().exp().mul(ahead.mul(0.7).add(around)).add(deep.mul(-0.34).exp().mul(some).mul(0.62)).add(deep.mul(-0.09).exp().mul(around).mul(0.42));
        const light = beam.mul(direct).mul(4.2).add(shine.mul(h.clamp(0, 1).mul(0.55).add(0.2)));
        const kept = much.mul(part).mul(live('thick')).negate().exp(), far = t.div(-26000).exp();
        sum.addAssign(mix(air(d) as any, light, far).mul(left).mul(kept.oneMinus()));
        left.mulAssign(kept);
        If(left.lessThan(0.01), () => { Break(); });
      });
    });
    return vec4(sum, left);
  });
  const whole = (d: any, cloud: any) => { const clean = air(d).toVar(); return vec4(mix(clean, clean.mul(cloud.a).add(cloud.rgb), body) as any, mix(float(1), cloud.a, body)); };

  // The picture: once around from left to right, the horizon at the bottom row, and more rows near it.
  const target = (width: number, height: number, mips = false) => {
    const t = new THREE.RenderTarget(width, height, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
    t.texture.wrapS = THREE.RepeatWrapping;
    return t;
  };
  const work = target(SKY.width, SKY.height), kept = [target(SKY.width, SKY.height, true), target(SKY.width, SKY.height, true)], share = uniform(0) as any, blend = uniform(1) as any, turn = uniform(0) as any;
  const direction = (p: any) => { const a = p.x.sub(0.5).mul(Math.PI * 2), e = p.y.mul(p.y).mul(Math.PI / 2); return vec3(a.sin().mul(e.cos()), e.sin(), a.cos().mul(e.cos()).negate()); };
  const place = (d: any) => vec2(atan(d.x, d.z.negate()).div(Math.PI * 2).add(0.5), d.y.max(0).min(1).asin().div(Math.PI / 2).sqrt());
  const draw = (node: any) => { const m = new THREE.NodeMaterial(); m.fragmentNode = node; m.depthTest = m.depthWrite = false; return new THREE.QuadMesh(m); };
  const marched = draw(Fn(() => { const d = direction(uv()).toVar(); return whole(d, march(d, interleavedGradientNoise(screenCoordinate.xy.add(turn.mul(5.588)) as any))); })());
  // Each round is mixed into the ones before it. The picture belongs to the sky and not to the screen, so nothing swims when the camera turns.
  const joined = [0, 1].map((k) => draw(mix(texture(kept[1 - k].texture, uv()).level(0 as any), texture(work.texture, uv()), blend)));

  /** The sky in a direction. `soft` is the level of the smaller pictures: 0 sharp, 6 a wash. In a: how much of the sun comes through. */
  const seen = (d: any, soft: any = 0): any => { const p = place(d).toVar(); return mix((texture(kept[0].texture, p) as any).level(soft), (texture(kept[1].texture, p) as any).level(soft), share); };

  let slice = 0, round = 0, front = 0, last = NaN;
  const paint = (quad: THREE.QuadMesh, to: THREE.RenderTarget) => { renderer.setRenderTarget(to); quad.render(renderer); };
  let weather = NaN;
  const some = (first: number, count: number) => {
    const wide = SKY.width / SKY.slices;
    work.scissorTest = true; work.scissor.set(first * wide, 0, count * wide, SKY.height);
    paint(marched, work);
  };
  const join = (much: number) => { blend.value = round ? much : 1; front = 1 - front; paint(joined[front], kept[front]); round++; turn.value = round % 32; };
  /** Moves the clouds. `t` in seconds, `at once` marches the whole picture some times, for the start and for pictures that must repeat. */
  const update = (t: number, atOnce = false, passed = 1 / 60): boolean => {
    drift.value = t * SKY.wind;
    if (atOnce && t === last && round > 7) return false; // nothing moved
    if (atOnce || !round || t < last) { const before = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false; round = 0; for (let i = 0; i < 8; i++) { some(0, SKY.slices); join(1 / (i + 1)); } share.value = front; renderer.setRenderTarget(before); renderer.autoClear = clear; last = t; return true; }
    last = t;
    const before = renderer.getRenderTarget(), clear = renderer.autoClear;
    renderer.autoClear = false;
    const count = Math.min(SKY.slices - slice, Math.max(1, Math.round(passed * 60))); // as fast on a slow screen as on a quick one
    some(slice, count);
    slice = (slice + count) % SKY.slices;
    // From the older picture to the newer one, over as many frames as the next one takes.
    share.value = front ? (slice || SKY.slices) / SKY.slices : 1 - (slice || SKY.slices) / SKY.slices;
    // While the weather changes, the old picture is worth nothing.
    if (!slice) { const is = rain.value + body.value * 2; join(is === weather ? 0.22 : 0.85); weather = is; }
    renderer.setRenderTarget(before); renderer.autoClear = clear;
    return !slice;
  };

  const eye = positionWorld.sub(cameraPosition).normalize();
  const direct = way === 'screen';
  const disc = (d: any, open: any) => vec3(1, 0.9, 0.72).mul(d.dot(sun).smoothstep(0.99994, 0.99998).mul(open.pow(3)).mul(300)).mul(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, lights: false })); // without `lights: false` the light of light.ts would shade the sky too
  (dome.material as THREE.MeshBasicNodeMaterial).colorNode = Fn(() => {
    const s: any = direct ? whole(eye, march(eye, interleavedGradientNoise(screenCoordinate.xy.add(turn.mul(5.588)) as any))).toVar() : seen(eye).toVar();
    return vec4(s.rgb.add(disc(eye, s.a)), 1);
  })() as any;
  dome.frustumCulled = false; dome.renderOrder = -10;

  /** 1 in the sun, less under a cloud: the same clouds, asked at one height along the way to the sun. */
  const shadow = (p: any) => { const q = p.add(sun.mul(float(500).add(low).sub(p.y).div(sun.y.max(0.1)))); return mix(float(1), density(vec3(q.x, 480, q.z), float(0.33), float(0)).mul(-9).exp().mul(0.82).add(0.18), body); };
  return { dome, seen, air, shadow, update: (t: number, now = false, passed?: number) => { if (direct) turn.value = (turn.value + 1) % 32; return update(t, now, passed); }, sun, rain, body, screenUV };
}
