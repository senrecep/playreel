// A mountain lake at golden hour. Everything is made by code when the page starts, so there is nothing to download.
// The shape of the land is in road.ts. `?off=` takes a technique away, to compare: displace, textures, needles, grass, shadow, sss, mirror,
// waves, mist, windows, and `bloom` from look.ts. references/landscape.md says what each one is for and what it costs.
import * as THREE from 'three/webgpu';
import {
  attribute, cameraPosition, color, float, Fn, frameId, hash, instanceIndex, interleavedGradientNoise, Loop, mix, normalViewGeometry, normalWorld, positionGeometry, positionLocal,
  positionWorld, screenCoordinate, screenSize, select, sin, texture, time, transformNormalToView, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { testMode } from './harness.ts';
import { evening, hour, lightAt, live } from './hour.ts';
import { LOOK, off } from './look.ts';
import { planarMirror } from './mirror.ts';
import { still } from './picture.ts';
import { makeRng } from './rng.ts';
import { groundY, HALF, height, HUT, inland, LENGTH, noise, roadX, ROUTE } from './road.ts';

// The light of this place. The sun stands in the gap of the western wall.
Object.assign(LOOK, {
  sunElevation: 9, sunAzimuth: 215, sunColor: 0xffc184, sunIntensity: 9, skyBrightness: 0.34, skyLight: 1.7,
  hazeDensity: 0.0002, hazeBrightest: 0.75, exposure: 0.55, shadowDistance: 150, bloom: 0.1,
});

const on = (name: string) => !off.has(name), rough = on('displace');
const land = (x: number, z: number) => height(x, z, rough);
const { lerp, clamp, smoothstep } = THREE.MathUtils;

// ---------------------------------------------------------------- pictures made by code

/** A picture that repeats without a seam, from a function of x and y in 0..1. R: height, G and B: its slope, A: whatever the second number says. */
function tileOf(steep: number, f: (u: number, v: number) => [number, number]): THREE.DataTexture {
  const N = 256, h = new Float32Array(N * N), data = new Uint8Array(N * N * 4), byte = (v: number) => clamp(v * 255, 0, 255);
  for (let k = 0; k < h.length; k++) { const [a, b] = f((k % N) / N, Math.floor(k / N) / N); h[k] = a; data[k * 4] = byte(a); data[k * 4 + 3] = byte(b); }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    data[k * 4 + 1] = byte(0.5 + (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * steep);
    data[k * 4 + 2] = byte(0.5 + (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * steep);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** One noise, read at several sizes, is every rock, meadow and wave here. Its second number is large soft patches. */
function noiseTile(): THREE.DataTexture {
  const around = (u: number, v: number, n: number, seed: number) => { // the noise at four corners, mixed so that the edges meet
    const at = (a: number, b: number) => noise((u - a) * n + seed, (v - b) * n + seed), a = smoothstep(u, 0.5, 1), b = smoothstep(v, 0.5, 1);
    return lerp(lerp(at(0, 0), at(1, 0), a), lerp(at(0, 1), at(1, 1), a), b);
  };
  return tileOf(2.1, (u, v) => {
    let h = 0;
    for (let n = 6, size = 0.5; n < 100; n *= 2, size *= 0.55) h += (0.5 - Math.abs(around(u, v, n, n * 7))) * size;
    return [(h - 0.1) * 1.65, 0.5 + (around(u, v, 5, 90) + 0.5 * around(u, v, 11, 40)) * 0.75];
  });
}
/** Gravel: round stones of three sizes, each with a shade of its own. */
function pebbleTile(): THREE.DataTexture {
  const random = makeRng(31), stones = [[7, 0.62], [14, 0.6], [26, 0.62]].map(([n, size]) => ({ n, list: Array.from({ length: n * n }, () => [random(), random(), size * (0.6 + 0.4 * random()), random()]) }));
  return tileOf(1.4, (u, v) => {
    let best = 0.04, shade = 0.25;
    stones.forEach(({ n, list }, layer) => {
      const i = Math.floor(u * n), j = Math.floor(v * n);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
        const [x, y, r, tone] = list[((j + b + n) % n) * n + ((i + a + n) % n)], far = Math.hypot(u * n - i - a - x, (v * n - j - b - y) * 1.25) / r;
        if (layer < 2 && tone > 0.55) continue; // large stones are rare
        const h = Math.sqrt(Math.max(0, 1 - far * far)) * [1, 0.7, 0.42][layer];
        if (h > best) { best = h; shade = 0.35 + tone * (layer < 2 ? 1.1 : 0.6); }
      }
    });
    return [best, shade];
  });
}

const canvas = (width: number, height: number) => {
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!;
  pen.lineCap = 'round';
  return pen;
};
/** A branch in the upper half: a stem, twigs, and needles on both sides of each. The lower half is bark. */
function drawBranch(): CanvasRenderingContext2D {
  const pen = canvas(512, 512), random = makeRng(3);
  const line = (x: number, y: number, a: number, long: number, wide: number, paint: string) => {
    pen.strokeStyle = paint; pen.lineWidth = wide; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long); pen.stroke();
  };
  const twig = (x: number, y: number, a: number, long: number) => {
    line(x, y, a, long, 2.2, '#4d4032');
    for (let i = 0; i < long; i += 3.1) for (const side of [-1, 1]) {
      line(x + Math.cos(a) * i, y + Math.sin(a) * i, a + side * (0.55 + random() * 0.5), (11 + random() * 6) * (1 - 0.4 * (i / long)), 1.7, `hsl(${112 + random() * 46} ${13 + random() * 13}% ${15 + random() * 11 + (i / long) * 9}%)`);
    }
  };
  for (let t = 0.05; t < 0.95; t += 0.083) for (const side of [-1, 1]) {
    const x = 6 + (t + random() * 0.03) * 470, a = side * (1 - t * 0.35 + random() * 0.25), long = (1 - t) ** 0.7 * 96 + 16 + random() * 20;
    twig(x, 128, a, long);
    if (long > 50) twig(x + Math.cos(a) * long * 0.45, 128 + Math.sin(a) * long * 0.45, a * 0.35, long * 0.5);
  }
  twig(4, 128, 0, 486);
  pen.fillStyle = '#54483c'; pen.fillRect(0, 288, 512, 224);
  for (let i = 0; i < 900; i++) line(random() * 512, 296 + random() * 216, 1.57 + (random() - 0.5) * 0.3, 10 + random() * 26, 2 + random() * 3, random() < 0.5 ? '#3a3029' : '#786a5a');
  return pen;
}
/** A cut-out picture. Empty places get the mean colour of the upper `rows`, or a dark line shows round every needle as soon as a smaller level is read. */
function cutOut(pen: CanvasRenderingContext2D, rows = pen.canvas.height): THREE.DataTexture {
  const { width, height } = pen.canvas, data = new Uint8Array(pen.getImageData(0, 0, width, height).data), mean = [0, 0, 0, 0];
  for (let i = 0; i < rows * width * 4; i += 4) { for (let c = 0; c < 3; c++) mean[c] += data[i + c] * data[i + 3]; mean[3] += data[i + 3]; }
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) for (let c = 0; c < 3; c++) data[i + c] = mean[c] / mean[3];
  const t = new THREE.DataTexture(data, width, height);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- the land

/** Row and column lines of the mesh: close together at the road, wide apart in the mountains. */
function lines(from: number, to: number, near: number, grow: number, most: number, calm = 0): number[] {
  const out = [0];
  for (const [end, sign] of [[to, 1], [from, -1]]) for (let v = 0; v * sign < end * sign;) out.push(v += sign * Math.min(most, near + Math.max(0, Math.abs(v) - (sign > 0 ? calm : 0)) * grow));
  return out.sort((a, b) => a - b);
}
const ROWS = lines(-700, LENGTH + 1700, 4, 0.02, 16, LENGTH + 150), COLS = lines(-2300, 1900, 0.65, 0.034, 14);
/** Square map of the land for the shaders: metres per side, and its corner. */
const MAP = { cells: 512, size: LENGTH + 2400, x: -2100, z: 600 };

/** Call what it returns with the metres travelled and the clock of the game. The rest is for a game that paints on this ground. `needles` makes the forest lighter where a grey sky is all the light there is, as in the rain of the race. */
export function buildWorld(scene: THREE.Scene, sunDirection: THREE.Vector3, needles = 1) {
  const tile = noiseTile(), pebbles = pebbleTile(), at = (p: any, size: number) => texture(tile, p.div(size)) as any, slope = (t: any) => t.gb.sub(0.5) as any;

  const pos = new Float32Array(ROWS.length * COLS.length * 3), across = new Float32Array(ROWS.length * COLS.length * 2), index: number[] = [];
  ROWS.forEach((s, r) => COLS.forEach((d, c) => {
    const i = r * COLS.length + c, x = roadX(s) + d;
    pos.set([x, land(x, -s), -s], i * 3); across.set([d, s], i * 2);
    if (r && c) index.push(i - COLS.length - 1, i - COLS.length, i - 1, i - 1, i - COLS.length, i);
  }));
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ground.setAttribute('uv', new THREE.BufferAttribute(across, 2));
  ground.setIndex(index); ground.computeVertexNormals();

  // The trees stand first, because the forest throws a shadow too.
  const trees = plant();
  const { maps, blend, cast, follow } = shadowOfTheLand(pos, trees);
  const field = (p: any) => {
    const [a, b] = maps.map((map) => texture(map, vec2(p.x.sub(MAP.x), float(MAP.z).sub(p.z)).div(MAP.size)) as any);
    return b ? mix(a, b, blend) as any : a;
  };
  /** 1 in the sun, 0 behind a mountain, for any place, in the air too. The edge gets softer with the distance to the ridge, as the sun is a disc. */
  const sunlit = (p: any, f: any) => (on('shadow') ? p.y.sub(f.r).div(f.g.mul(0.0095).add(1.2)).add(0.5).smoothstep(0, 1) : float(1));
  const sun = scene.children.find((o: any) => o.isSunLight) as any, bright = new THREE.Color();
  if (sun) {
    sun.castShadow = on('shadow');
    // Every material gets it through the light itself, the hero too. Under water the sun fades, or the bed glitters as if it were dry.
    sun.colorNode = uniform(bright).onRenderUpdate(() => bright.copy(sun.color).multiplyScalar(sun.intensity) as any).mul(sunlit(positionWorld, field(positionWorld))).mul(positionWorld.y.min(0).mul(1.1).exp());
  }

  const earth = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  if (on('textures')) {
    const p = positionWorld, n = normalWorld, d = uv().x.abs();
    // Steep rock is read from the side. From above, the same picture would be pulled into stripes.
    const flat = p.xz, wide = at(flat, 210), mid = at(flat, 17), fine = at(flat, 2.3);
    const side = n.x.abs().pow(3).div(n.x.abs().pow(3).add(n.z.abs().pow(3)).add(1e-4));
    const bent = at(flat, 1300).a.sub(0.5).mul(160); // or the same crack shows again every so many metres of a far wall
    const face = (size: number) => [at(p.zy.add(bent), size), at(p.xy.add(bent), size)], big = face(150), small = face(17);
    // On a far wall one sees many repeats of a picture side by side, as rows. So each size gives way to a larger one with the distance.
    const huge = face(640), close = cameraPosition.distance(p).smoothstep(1100, 250);
    const both = (f: any[]) => mix(f[1], f[0], side) as any, crag = mix(both(huge), both(big), close.mul(0.65).add(0.35)) as any, grain = { r: mix(float(0.5), both(small).r, close) as any };
    const steep = n.y.add(wide.a.sub(0.5).mul(0.22)).add(mid.r.sub(0.5).mul(0.1)).smoothstep(0.82, 0.68);
    const layers = sin(p.y.mul(0.16).add(crag.a.mul(9))).mul(close.mul(0.35).add(0.15)).add(0.5);
    const stone = mix(color(0x4d4a48), color(0xa39a8f), crag.r.mul(0.55).add(grain.r.mul(0.45))).mul(mix(float(0.78), float(1.12), layers));
    const moss = mix(mix(color(0x2f3a1a), color(0x5f6428), wide.a), color(0x86703a), mid.a.mul(0.75)).mul(fine.r.mul(0.7).add(0.55));
    const scree = mix(color(0x57524c), color(0x9a9186), texture(pebbles, flat.div(6)).a).mul(mid.r.mul(0.5).add(0.7));
    const high = p.y.add(wide.a.sub(0.5).mul(190)).add(crag.a.sub(0.5).mul(90));
    const snow = high.smoothstep(430, 560).mul(n.y.add(crag.r.sub(0.5).mul(0.35)).smoothstep(0.5, 0.66));
    const beach = p.y.add(mid.a.sub(0.5).mul(0.7)).smoothstep(0.75, 0.35), path = d.add(mid.a.sub(0.5).mul(1.1)).smoothstep(HALF + 0.35, HALF - 0.35);
    const ruts = d.sub(1.25).abs().smoothstep(0.75, 0.2);
    // Gravel: two pictures of stones that take turns, one of them turned round, so no row repeats. Dust fills the gaps and buries most stones where wheels run.
    const stones = mix(texture(pebbles, flat.div(0.8)), texture(pebbles, vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6))).div(0.53)), mid.r.smoothstep(0.42, 0.6)) as any;
    const bare = stones.r.add(mid.a.sub(0.5).mul(0.9)).sub(ruts.mul(0.22)).add(fine.r.sub(0.5).mul(0.35)).smoothstep(0.3, 0.62), dust = mix(color(0x5d5143), color(0x85765f), fine.r.mul(0.6).add(mid.r.mul(0.4)));
    const pebble = { gb: stones.gb.sub(0.5).mul(bare).add(0.5) }, gravel = mix(dust, mix(color(0x4a433b), color(0xa1968a), stones.a), bare.mul(0.85)).mul(ruts.mul(0.14).add(0.74)).mul(mid.a.mul(0.4).add(0.8));
    let c: any = mix(moss, scree, high.smoothstep(270, 420));
    c = mix(mix(c, gravel, beach.max(path)), stone, steep);
    c = mix(c, color(0xe9eef5), snow);
    // Wet at the edge of the water. Under it, the deeper the less light comes back.
    const wet = p.y.smoothstep(0.32, 0.05);
    earth.colorNode = c.mul(mix(vec3(1), vec3(0.5, 0.52, 0.52), wet)).mul(p.y.min(0).mul(vec3(0.95, 0.42, 0.5)).exp());
    // Smoother wet ground would mirror the bright sky through the mountains in front of it, and the shore glows in the shade.
    earth.roughnessNode = mix(mix(float(0.96), float(0.8), wet), float(0.55), snow);
    const level = mix(slope(fine).mul(0.5).add(slope(mid).mul(0.6)), slope(pebble).mul(0.6), path.max(beach)).mul(snow.mul(-0.75).add(1)) as any;
    const wall = (f: any[], much: number) => mix(vec3(slope(f[1]).x, slope(f[1]).y, 0), vec3(0, slope(f[0]).y, slope(f[0]).x), side).mul(much);
    const tilt = mix(vec3(level.x, 0, level.y), wall(big, 1.5).mul(close.mul(0.6).add(0.4)).add(wall(huge, 1.8).mul(close.oneMinus())).add(wall(small, 0.9).mul(close)).mul(snow.mul(-0.6).add(1)), steep);
    earth.normalNode = transformNormalToView(n.sub(tilt).normalize());
  } else earth.colorNode = color(0x6b6a55);
  const terrain = new THREE.Mesh(ground, earth);
  terrain.receiveShadow = true; // it throws none: the map of shadows does that for the whole land at once
  scene.add(terrain);

  const woods = forest(scene, trees, needles);
  hut(scene, at);
  stones(scene, at);
  const meadow = grass(scene);
  const water = lake(scene, sun, sunDirection, at, field, sunlit, meadow.meshes);
  if (on('mist')) mist(scene, at, field, sunlit, sunDirection);

  const last = new THREE.Vector3(), step = hour && evening(scene, sunDirection, at);
  return Object.assign((s: number, seconds: number) => {
    if (step) follow(step(seconds));
    else if (!last.equals(sunDirection)) cast(last.copy(sunDirection));
    meadow.follow(s); trees.follow(s);
  }, { terrain, water, at, pebbles, meadow: meadow.meshes, woods, map: maps[0], tile, rim: hour ? live('edge', 0) : null, sunlit: (p: any) => sunlit(p, field(p)) });
}

/** How high the shade reaches above every place, found in one walk away from the sun: the ridge seen so far sinks with the angle of the sun.
 *  When the sun moves there are two such maps, for now and for a little later, and the shade is mixed from both. So it creeps up a mountain and does not jump. */
function shadowOfTheLand(pos: Float32Array, trees: Trees) {
  const N = MAP.cells, cell = MAP.size / N, h = new Float32Array(N * N), half = THREE.DataUtils.toHalfFloat;
  const find = (list: number[], v: number) => { let a = 0, b = list.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (list[m] <= v) a = m; else b = m - 1; } return a; };
  for (let j = 0; j < N; j++) {
    const s = clamp(j * cell - MAP.z, ROWS[0], ROWS[ROWS.length - 1]), r = find(ROWS, s), v = (s - ROWS[r]) / (ROWS[r + 1] - ROWS[r]), bend = roadX(s);
    for (let i = 0; i < N; i++) {
      const d = clamp(MAP.x + i * cell - bend, COLS[0], COLS[COLS.length - 1]), c = find(COLS, d), u = (d - COLS[c]) / (COLS[c + 1] - COLS[c]);
      const y = (a: number, b: number) => pos[((r + a) * COLS.length + c + b) * 3 + 1];
      h[j * N + i] = lerp(lerp(y(0, 0), y(0, 1), u), lerp(y(1, 0), y(1, 1), u), v);
    }
  }
  const top = h.slice();
  for (const t of trees.all) {
    const k = Math.round((MAP.z - t.z) / cell) * N + Math.round((t.x - MAP.x) / cell);
    if (k >= 0 && k < top.length) top[k] = Math.max(top[k], h[k] + t.size * 9);
  }
  const maps = Array.from({ length: hour ? 2 : 1 }, () => new THREE.DataTexture(new Uint16Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.HalfFloatType));
  for (const map of maps) map.magFilter = map.minFilter = THREE.LinearFilter;
  const shade = new Float32Array(N * N), far = new Float32Array(N * N);
  /** Fills the numbers of a map, sixteen lines at a time. The card gets them with `needsUpdate`. */
  function* sweep(sun: THREE.Vector3, map: THREE.DataTexture): Generator<void, void> {
    const data = map.image.data as Uint16Array;
    // In cells of the map: columns run along +x, rows along -z. The longer side of the sun's direction is walked one line at a time.
    const x = sun.x, y = -sun.z, wide = Math.abs(x) > Math.abs(y), main = wide ? x : y, slant = (wide ? y : x) / Math.abs(main);
    const step = cell * Math.hypot(1, slant), sink = (step * sun.y) / Math.hypot(sun.x, sun.z), stride = wide ? 1 : N, other = wide ? N : 1;
    for (let n = 0; n < N; n++) for (let m = 0; m < N; m++) {
      if (!m && n % 16 === 15) yield;
      const a = main > 0 ? N - 1 - n : n, k = a * stride + m * other, from = clamp(m + slant, 0, N - 1.001), q = Math.floor(from), u = from - q;
      if (!n) { shade[k] = -1e3; far[k] = 0; } else {
        const p = (a + Math.sign(main)) * stride + q * other, was = lerp(shade[p], shade[p + other], u), land = lerp(top[p], top[p + other], u);
        shade[k] = Math.max(was, land) - sink; far[k] = land > was ? step : lerp(far[p], far[p + other], u) + step;
      }
      data[k * 4] = half(shade[k]); data[k * 4 + 1] = half(far[k]); data[k * 4 + 2] = half(h[k]); data[k * 4 + 3] = half(1);
    }
  }
  const cast = (sun: THREE.Vector3) => { for (const _ of sweep(sun, maps[0])); maps[0].needsUpdate = true; };

  // The two maps take turns. While the shade goes from A to B, the one after B is worked out, a part in each picture, and it replaces A when A is no longer seen.
  const STEP = 1 / 30, blend = uniform(0), shown = [NaN, NaN]; // two minutes of the evening, half a degree of the sun
  let job: Iterator<void> | undefined, making = NaN;
  const begin = (step: number) => { if (making !== step) { making = step; job = sweep(lightAt(step * STEP), maps[step % 2]); } };
  const follow = (h: number) => {
    const t = h / STEP, now = Math.floor(t + 1e-6);
    for (const step of [now, now + 1]) if (shown[step % 2] !== step) {
      begin(step);
      while (!job!.next().done); // nothing is left to do, unless the hour jumped or runs very fast
      shown[step % 2] = step; maps[step % 2].needsUpdate = true;
    }
    if (hour!.from !== hour!.to) { begin(now + 2); job!.next(); }
    blend.value = now % 2 ? 1 - (t - now) : t - now;
  };
  return { maps, blend, cast, follow };
}

// ---------------------------------------------------------------- plants

interface Tree { x: number; y: number; z: number; size: number; turn: number; tint: number }
interface Trees { all: Tree[]; follow: (s: number) => void }
/** Metres from the camera: up to `near` every branch is there, up to `mid` fewer and larger ones, and behind that one flat picture. */
const LEVELS = { near: 55, mid: 240 }, PARTS = 8;

function plant(): Trees {
  const random = makeRng(11), all: Tree[] = [];
  for (let i = 0; i < (100 * (LENGTH + 1100)) / 3; i++) {
    const s = -300 + random() * (LENGTH + 1100), d = (random() < 0.5 ? -1 : 1) * random() ** 1.5 * 1300, x = roadX(s) + d, z = -s;
    const shore = inland(x, z);
    if (shore < 5 || shore > 900 || Math.abs(d) < HALF + 4.9 || Math.hypot(s - HUT.s, d - HUT.d) < 9 || (d < 0 && d > -45 && s < 160)) continue;
    // Close to the road, clearings let the view through.
    const crowd = noise(x / 60, z / 60) + 0.5 * noise(x / 19, z / 19) + smoothstep(shore, 15, 90) * 0.55 - 0.12;
    if (crowd < random() * 0.4) continue;
    const y = land(x, z);
    if (y + 60 * noise(x / 90, z / 90) > 300) continue;
    if (Math.hypot(land(x + 3, z) - y, land(x, z + 3) - y) > 3.1) continue;
    all.push({ x, y, z, size: (0.55 + random() * 0.75) * (1 - 0.45 * smoothstep(y, 160, 330)), turn: random() * 6.28, tint: random() });
  }
  all.sort((a, b) => b.z - a.z);
  return { all, follow: () => {} };
}

const TREE = 15; // metres of a tree of size 1
/** Branches stand round the stem in rings. Every branch is two crossed cards with the picture of a branch, bent down at the end. */
function treeShape(rings: number, each: number, width: number, seed: number) {
  const random = makeRng(seed), pos: number[] = [], normal: number[] = [], uvs: number[] = [], index: number[] = [];
  const v = new THREE.Vector3(), out = new THREE.Vector3(), aside = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const flat: { y: number; x: number; long: number; rise: number; depth: number }[] = [];
  const vertex = (p: THREE.Vector3, n: THREE.Vector3, a: number, b: number) => { pos.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uvs.push(a, b); return pos.length / 3 - 1; };
  for (let ring = 0; ring < rings; ring++) {
    const t = (ring + random() * 0.6) / rings, y = 1.1 + t * (TREE - 1.5), reach = 3 * (1 - t) ** 0.85 + 0.35;
    for (let b = 0; b < each; b++) {
      const high = y + (random() - 0.5) * 0.9, a = ((b + random() * 0.7) / each) * 6.283 + ring * 2.4, long = reach * (0.75 + random() * 0.45), rise = lerp(-0.28, 0.75, t ** 1.6) + (random() - 0.5) * 0.25;
      out.set(Math.cos(a), rise, Math.sin(a)).normalize(); aside.crossVectors(out, up).normalize();
      flat.push({ y: high, x: out.x, long, rise, depth: out.z });
      for (const roll of [-0.65, 0.65]) {
        const across = aside.clone().applyAxisAngle(out, roll).multiplyScalar(long * width), n = new THREE.Vector3(Math.cos(a) * 0.75, 0.62, Math.sin(a) * 0.75);
        let last = [0, 0];
        for (const k of [0, 0.5, 1]) {
          v.copy(out).multiplyScalar(long * k); v.y += high - k * k * long * 0.16;
          const now = [vertex(v.clone().sub(across), n, k, 0), vertex(v.clone().add(across), n, k, 0.5)];
          if (k) index.push(last[0], last[1], now[0], now[0], last[1], now[1]);
          last = now;
        }
      }
    }
  }
  // The stem reaches 1.5 m into the ground, or trees on a slope stand in the air on one side.
  const sides = 7;
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * 6.283, n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const low = vertex(n.clone().multiplyScalar(0.24).setY(-1.5), n, i / sides, 0.98), high = vertex(n.clone().multiplyScalar(0.02).setY(TREE - 0.6), n, i / sides, 0.62);
    if (i) index.push(low - 2, high - 2, low, low, high - 2, high);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index);
  return { g, flat };
}

const cutOff = (material: THREE.MeshSSSNodeMaterial, image: THREE.Texture, tint: any, inner: any) => {
  const seen = texture(image) as any, paint = seen.rgb.mul(tint).mul(inner);
  // Normals that are not turned over point away from the eye on half of the cards. There every surface is a mirror, and a tree in the shade glows pale.
  material.specularIntensity = 0;
  // The shadow pass reads the edge from the alpha of colorNode. It does not look at opacityNode, and a card would throw a square shadow.
  material.colorNode = vec4(paint, on('needles') ? seen.a : 1); material.alphaTest = 0.5;
  if (on('sss')) thin(material, paint.mul(vec3(1.4, 1.05, 0.7)), 0.1);
  return material;
};
/** Light that comes through a thin leaf from behind. */
function thin(material: THREE.MeshSSSNodeMaterial, paint: any, much: number): void {
  material.thicknessColorNode = paint; material.thicknessDistortionNode = float(0.3) as any; material.thicknessAmbientNode = float(0.04) as any;
  material.thicknessPowerNode = float(3) as any; material.thicknessScaleNode = float(1) as any; material.thicknessAttenuationNode = float(much) as any;
}

function forest(scene: THREE.Scene, trees: Trees, needles: number): THREE.Object3D[] {
  const branch = drawBranch(), near = treeShape(30, 7, 0.34, 5), mid = treeShape(17, 5, 0.42, 6);
  // The flat picture for far away is painted with the same branches, so both have one outline.
  const pen = canvas(256, 512), scale = 500 / TREE;
  pen.fillStyle = '#221c16'; pen.fillRect(126, 40, 4, 472); // dark, because the light passes over a card but not into a tree
  for (const b of [...mid.flat].sort((p, q) => p.depth - q.depth)) {
    const long = Math.hypot(b.x, 0.35) * b.long * scale;
    pen.save(); pen.translate(128, 508 - b.y * scale); pen.rotate(Math.atan2(-(b.rise * 0.8 - 0.1) * b.long * scale * 0.7, Math.sign(b.x) * long));
    pen.filter = `brightness(${0.5 + 0.28 * (b.depth + 1)})`; pen.drawImage(branch.canvas, 0, 0, 512, 256, 0, -long * 0.3 - 5, long, long * 0.6 + 10); pen.restore();
  }
  const cards = cutOut(branch, 256), picture = cutOut(pen);
  // No two trees alike: a blue spruce, a green one, a dry brownish one, each darker or brighter. Every 25th is a larch in autumn.
  const tint = (v: any) => { const own = hash(v.mul(9973).floor()) as any; return mix(mix(vec3(0.74, 0.86, 1), vec3(0.98, 0.83, 0.7), own), vec3(2.6, 1.35, 0.4), v.step(0.96).oneMinus()).mul(v.mul(0.5).add(0.62).mul(needles)) as any; };
  const out = positionGeometry.xz.length();

  const closeUp = cutOff(new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 }), cards, tint(attribute('tint', 'float')), out.smoothstep(0.1, 2.2).mul(0.75).add(0.35));
  closeUp.normalNode = normalViewGeometry; // turned with the tree, but not turned over on the back of a card, or half of the needles go black
  closeUp.positionNode = still(positionLocal); // follow() gives a tree another place in the list, and three.js takes the matrix that stood there for its past
  closeUp.receivedShadowNode = Fn(([shadow]: any) => shadow.mul(0.75).add(0.25)) as any; // needles let some sun past
  // One mesh for each stretch of the road, or the whole forest is one thing and three.js can leave out nothing: not what is behind you, nor what throws no shadow into the picture.
  const sets = ([[near.g, LEVELS.near, 100], [mid.g, LEVELS.mid, 600]] as const).map(([shape, reach, most]) => ({ reach, most, parts: Array.from({ length: PARTS }, () => {
    const g = shape.clone(), mesh = new THREE.InstancedMesh(g, closeUp, most), tints = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    g.setAttribute('tint', tints);
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return { mesh, tints, count: 0 };
  }) }));

  // Far trees never move from one list to another: each is one card that turns to the camera, and closes when the camera comes near.
  const card = new THREE.PlaneGeometry(TREE * 0.512, TREE * 1.024).translate(0, TREE * 0.5, 0), v = card.attributes.uv;
  for (let i = 0; i < 4; i++) v.setY(i, 1 - v.getY(i)); // the rows of a DataTexture run from the top
  // 1.75: as bright as the real trees at the place where one takes over from the other.
  const away = cutOff(new THREE.MeshSSSNodeMaterial({ roughness: 0.9 }), picture, tint(attribute('tint', 'float')), float(1.75));
  const root = attribute('root', 'vec4') as any, to = cameraPosition.xz.sub(root.xz), gap = to.length(), face = to.div(gap.max(0.01));
  const right = vec3(face.y, 0, face.x.negate());
  away.positionNode = still(root.xyz.add(right.mul(positionLocal.x).add(vec3(0, positionLocal.y, 0)).mul(root.w)).mul(select(gap.greaterThan(LEVELS.mid - 4), float(1), float(0))));
  const turn = uv().x.sub(0.5).mul(1.7);
  away.normalNode = transformNormalToView(right.mul(turn).add(vec3(face.x, 0, face.y).mul(0.55)).add(vec3(0, 0.5, 0)).normalize());
  card.setAttribute('root', new THREE.InstancedBufferAttribute(Float32Array.from(trees.all.flatMap((t) => [t.x, t.y - 0.25, t.z, t.size])), 4));
  card.setAttribute('tint', new THREE.InstancedBufferAttribute(Float32Array.from(trees.all, (t) => t.tint), 1));
  const wall = new THREE.Mesh(Object.assign(new THREE.InstancedBufferGeometry(), { index: card.index, attributes: card.attributes, instanceCount: trees.all.length }), away);
  wall.frustumCulled = false; scene.add(wall);

  const o = new THREE.Object3D();
  let last = NaN;
  trees.follow = (s) => {
    if (Math.abs(s - last) < 3) return;
    last = s;
    const x = roadX(s - 4), z = 4 - s;
    for (const set of sets) for (const part of set.parts) part.count = 0;
    for (const t of trees.all) {
      if (t.z - z > LEVELS.mid) continue;
      if (z - t.z > LEVELS.mid) break;
      const gap = Math.hypot(t.x - x, t.z - z), set = sets[gap < LEVELS.near ? 0 : 1];
      if (gap >= LEVELS.mid) continue;
      const part = set.parts[Math.floor(((z - t.z) / set.reach + 1) * PARTS / 2)];
      if (part.count >= set.most) continue;
      o.position.set(t.x, t.y - 0.1, t.z); o.rotation.y = t.turn; o.scale.setScalar(t.size); o.updateMatrix();
      part.mesh.setMatrixAt(part.count, o.matrix); part.tints.setX(part.count++, t.tint);
    }
    for (const { parts } of sets) for (const { mesh, tints, count } of parts) { mesh.count = count; mesh.instanceMatrix.needsUpdate = tints.needsUpdate = true; mesh.computeBoundingSphere(); }
  };
  return [...sets.flatMap((set) => set.parts.map((part) => part.mesh)), wall];
}

/** Tufts of grass and flowers in a ring of chunks: the one that falls behind is filled again in front. */
function grass(scene: THREE.Scene) {
  const random = makeRng(7), meshes: THREE.InstancedMesh[] = [];
  const shape = (list: number[][], end: string) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((v) => v.slice(0, 3)), 3)); g.setAttribute(end, new THREE.Float32BufferAttribute(list.map((v) => v[3]), 1));
    g.computeVertexNormals();
    return g;
  };
  const blade = (list: number[][], x: number, z: number, h: number, w: number, lean: number[], f: number) => {
    const a = Math.cos(f) * w, b = Math.sin(f) * w, m = [x + lean[0] * 0.35, h * 0.6, z + lean[1] * 0.35];
    const v = [[x - a, 0, z - b, 0], [x + a, 0, z + b, 0], [m[0] - a * 0.7, m[1], m[2] - b * 0.7, 0.6], [m[0] + a * 0.7, m[1], m[2] + b * 0.7, 0.6], [x + lean[0], h, z + lean[1], 1]];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) list.push(v[i]);
  };
  const tuft: number[][] = [], flower: number[][] = [];
  for (let b = 0; b < 9; b++) blade(tuft, (random() - 0.5) * 0.26, (random() - 0.5) * 0.26, 0.16 + random() * 0.3, 0.006 + random() * 0.006, [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3], random() * 3.14);
  // A flower: a stem and two leaves, then six petals that stand up as a cup. The last number is below 0 on the green parts.
  blade(flower, 0, 0, 0.5, 0.005, [0.02, 0], 0); blade(flower, 0, 0, 0.5, 0.005, [0.02, 0], 1.57); blade(flower, 0, 0, 0.2, 0.012, [0.1, 0.05], 1); blade(flower, 0, 0, 0.17, 0.012, [-0.1, 0.02], 2);
  for (const v of flower) v[3] = -1;
  for (let k = 0; k < 6; k++) {
    const p = (turn: number, r: number, y: number, t: number) => [0.02 + Math.cos(k * 1.047 + turn) * r, 0.48 + y, Math.sin(k * 1.047 + turn) * r, t];
    const root = p(0, 0.004, 0, 0), low = p(-0.55, 0.026, 0.02, 0.4), low2 = p(0.55, 0.026, 0.02, 0.4), left = p(-0.42, 0.04 + (k % 2) * 0.01, 0.05, 0.75), right = p(0.42, 0.04 + (k % 2) * 0.01, 0.05, 0.75), top = p(0, 0.05 + (k % 2) * 0.014, 0.078, 1);
    flower.push(root, low, low2, low, left, low2, low2, left, right, left, top, right);
  }
  const CHUNK = 20, RING = 9;
  const kinds = [
    { g: shape(tuft, 'tip'), count: on('grass') ? 7000 : 0, low: 0.7, more: 0.9, wide: 34 },
    { g: shape(flower, 'tip'), count: on('grass') ? 900 : 0, low: 0.6, more: 0.55, wide: 15 },
  ];
  const vary = hash(instanceIndex), tip = attribute('tip', 'float') as any;
  const bend = tip.abs().mul(positionGeometry.y).mul(sin(positionWorld.xz.dot(vec2(0.22, 0.31)).add(time.mul(1.3))).mul(0.12));
  const leaf = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), petal = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  leaf.specularIntensity = 0.25; // all blades have a normal that points up, and with a full mirror a meadow in the shade shows the sky as frost
  // A blade thinner than a pixel flickers. Far away it gets wider.
  const root = attribute('root', 'vec3') as any, wider = root.xz.distance(cameraPosition.xz).div(18).clamp(1, 4);
  leaf.positionNode = still(root.add(positionLocal.sub(root).mul(vec3(wider, 1, wider))).add(vec3(bend, 0, bend.mul(0.6))));
  const dry = mix(mix(color(0x4c5a20), color(0x8f8a3c), vary), color(0xb4934c), hash(instanceIndex.add(91)).smoothstep(0.55, 1)) as any;
  leaf.colorNode = mix(dry.mul(0.3), dry, tip); leaf.normalNode = transformNormalToView(vec3(0, 1, 0));
  petal.positionNode = still(positionLocal.add(vec3(bend, 0, bend.mul(0.6))));
  const hue = select(vary.lessThan(0.45), color(0xa04fc8), select(vary.lessThan(0.72), color(0xf0a826), color(0xe8dfe8))) as any;
  petal.colorNode = select(tip.lessThan(0), color(0x4d6a24), hue.mul(tip.mul(0.75).add(0.25)));
  petal.normalNode = transformNormalToView(vec3(0, 1, 0));
  if (on('sss')) { thin(leaf, dry.mul(tip.mul(tip)), 0.75); thin(petal, select(tip.lessThan(0), color(0x5d7a24), hue.mul(tip.mul(0.8).add(0.2))), 0.9); }

  const o = new THREE.Object3D();
  const ring = Array.from({ length: RING }, () => ({ chunk: NaN, job: undefined as Iterator<void> | undefined, meshes: kinds.map((kind, k) => {
    const g = kind.g.clone(), mesh = new THREE.InstancedMesh(g, k ? petal : leaf, Math.max(1, kind.count));
    g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, kind.count) * 3), 3));
    mesh.receiveShadow = true; mesh.castShadow = k === 1; scene.add(mesh); meshes.push(mesh);
    return mesh;
  }) }));
  /** Fills a piece, a thousand tufts at a time. What stood there before stays until all is ready: it lies behind the camera. */
  function* fill(meshes: THREE.InstancedMesh[], chunk: number): Generator<void, void> {
    const seeded = makeRng(chunk + 1000);
    for (const [k, mesh] of meshes.entries()) {
      const kind = kinds[k], roots = mesh.geometry.attributes.root as THREE.InstancedBufferAttribute;
      let n = 0;
      for (let i = 0; i < kind.count; i++) {
        if (i % 1000 === 999) yield;
        const s = (chunk + seeded()) * CHUNK, middle = !k && i % 16 === 0, edge = HALF - 0.1 + 0.5 * noise(s / 1.7, k), x0 = seeded(), far = seeded();
        const d = middle ? (x0 - 0.5) * 0.9 : (x0 < 0.5 ? -1 : 1) * (edge + kind.wide * far ** 2), x = roadX(s) + d, turn = seeded() * 6.28, size = (kind.low + seeded() * kind.more) * (middle ? 0.4 : 1);
        if (inland(x, -s) < 1.6 || ROUTE.bare(s, d) || (k && noise(x / 7, s / 7) + 0.4 * noise(x / 2, s / 2) < 0.02) || Math.hypot(s - HUT.s, d - HUT.d) < 5.6) continue;
        const here = ROUTE.relief(s, d), sunk = Math.min(0, ROUTE.relief(s, d - 0.3) - here, ROUTE.relief(s, d + 0.3) - here, ROUTE.relief(s, d - 0.6) - here, ROUTE.relief(s, d + 0.6) - here); // at the edge of a track no blade hangs in the air
        o.position.set(x, groundY(s, d) - 0.02 + sunk, -s); o.rotation.y = turn; o.scale.setScalar(size); o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix); roots.setXYZ(n++, x, o.position.y, -s);
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = roots.needsUpdate = true; mesh.computeBoundingSphere();
    }
  }
  const follow = (travelled: number) => {
    const first = Math.floor(travelled / CHUNK) - 1;
    for (let chunk = first; chunk < first + RING; chunk++) {
      const slot = ring[((chunk % RING) + RING) % RING];
      if (slot.chunk !== chunk) { slot.chunk = chunk; slot.job = fill(slot.meshes, chunk); }
      // The piece furthest in front has time: a part of it in each picture. All others are needed now, and so is every piece in a test.
      const now = testMode || chunk < first + RING - 1;
      while (!slot.job!.next().done && now);
    }
  };
  return { meshes, follow };
}

// ---------------------------------------------------------------- things people built, and stones

function hut(scene: THREE.Scene, at: (p: any, size: number) => any): void {
  const home = new THREE.Object3D(), parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  home.position.set(roadX(HUT.s) + HUT.d, 2.1, -HUT.s); home.rotation.y = 0.42;
  const wood = (dark: number, light: number, boards: number, along: 'x' | 'y') => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 }), p = positionGeometry, t = p[along].mul(boards) as any, grain = at(vec2(p.x.add(p.z), p.y).mul(along === 'y' ? vec2(0.25, 2) : vec2(2, 0.25)), 1.6);
    const seam = t.fract().sub(0.5).abs().smoothstep(0.36, 0.5);
    m.colorNode = mix(color(dark), color(light), grain.r.mul(0.7).add(hash(t.floor()).mul(0.3))).mul(seam.mul(-0.7).add(1));
    return m;
  };
  const logs = wood(0x3b2a1c, 0x7d5d40, 3.6, 'y'), planks = wood(0x4a4238, 0x8b7f70, 4, 'x'), roof = wood(0x2b2622, 0x5c5148, 2.6, 'x'), rock = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  rock.colorNode = mix(color(0x4c4844), color(0x918a80), at(positionGeometry.xy.add(positionGeometry.z), 1.4).r) as any;
  // Parts of one material become one mesh at the end: 45 meshes would be drawn four times each, for the eye, the mirror and two shadows.
  const part = new THREE.Object3D(), root = new THREE.Object3D();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, [px, py, pz]: number[], [rx, rz]: number[] = [0, 0], to: THREE.Object3D = root) => {
    part.position.set(px, py, pz); part.rotation.set(rx, 0, rz); part.updateMatrix(); to.updateMatrix();
    parts.set(m, [...(parts.get(m) ?? []), (g.index ? g.toNonIndexed() : g).applyMatrix4(part.matrix).applyMatrix4(to.matrix)]);
  };
  const W = 7, D = 5.4, H = 2.5, PEAK = 2.3;
  add(new THREE.BoxGeometry(W + 0.3, 1.6, D + 0.3), rock, [0, -0.5, 0]);
  add(new THREE.BoxGeometry(W, H, D), logs, [0, 0.3 + H / 2, 0]);
  const gable = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, PEAK)]);
  add(new THREE.ExtrudeGeometry(gable, { depth: W, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-W / 2, 0, 0), logs, [0, 0.3 + H, 0]);
  const pitch = Math.atan2(PEAK, D / 2), run = Math.hypot(PEAK, D / 2) + 0.75;
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(W + 1.3, 0.16, run), roof, [0, 0.3 + H + PEAK + 0.1 - (Math.sin(pitch) * run) / 2, side * Math.cos(pitch) * run / 2], [side * pitch, 0]);
  add(new THREE.BoxGeometry(0.8, 2.6, 0.8), rock, [-1.9, 0.3 + H + PEAK - 0.2, -0.7]);
  add(new THREE.BoxGeometry(1.05, 2, 0.12), planks, [1.1, 1.35, D / 2 + 0.02]);
  add(new THREE.BoxGeometry(W + 0.3, 0.14, 1.7), planks, [0, 0.24, D / 2 + 0.9]);
  for (const x of [-W / 2, W / 2]) add(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8), planks, [x * 0.98, 1.5, D / 2 + 1.6]);
  // Windows: brighter than any white wall, so that only they pass into the bloom, and a real lamp for what they light.
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0x0b0d10, roughness: 0.2 }), frame = planks;
  if (on('windows')) glass.emissiveNode = mix(vec3(1, 0.36, 0.09), vec3(1, 0.62, 0.26), positionGeometry.y.sub(1.25)).mul(at(positionGeometry.xy, 2.4).a.mul(0.7).add(0.6)).mul(14).mul(live('window', 1)) as any;
  const window = (px: number, pz: number, turn: number) => {
    const w = new THREE.Object3D(); w.position.set(px, 1.75, pz); w.rotation.y = turn;
    add(new THREE.BoxGeometry(1.1, 1, 0.04), glass, [0, 0, 0.02], [0, 0], w);
    for (const [bx, by, bw, bh] of [[0, 0.52, 1.3, 0.1], [0, -0.52, 1.3, 0.1], [-0.58, 0, 0.1, 1.1], [0.58, 0, 0.1, 1.1], [0, 0, 0.05, 1], [0, 0, 1.1, 0.05]]) add(new THREE.BoxGeometry(bw, bh, 0.1), frame, [bx, by, 0.05], [0, 0], w);
  };
  window(-1.7, D / 2, 0); window(2.6, D / 2, 0); window(W / 2, 0.9, Math.PI / 2); window(W / 2, -1.2, Math.PI / 2);
  if (on('windows')) {
    const lamp = new THREE.PointLight(0xff8a35, 26, 16, 2);
    lamp.position.set(0.4, 1.9, D / 2 + 1.5); home.add(lamp);
  }
  // A landing stage over the water. Its posts show whether the mirror meets the real thing.
  const stage = new THREE.Object3D(); stage.position.set(-1, 0, D / 2 + 1); stage.rotation.y = -0.5;
  add(new THREE.BoxGeometry(1.5, 0.1, 13), planks, [0, -1.45, 7], [0, 0], stage);
  for (let i = 0; i < 5; i++) for (const x of [-0.7, 0.7]) add(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), logs, [x, -2.6, 2.6 + i * 2.6], [0, 0], stage);
  for (const [m, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; home.add(mesh); }
  scene.add(home);
}

export function stoneGeometry(): THREE.BufferGeometry {
  const stone = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute('uv').deleteAttribute('normal')), p = stone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.2 * Math.sin(x * 3 + y * 2) * Math.cos(z * 4 - y) + 0.12 * noise(x * 2.3 + 9, y * 2.3 + z * 3.1);
    p.setXYZ(i, x * k, y * k * 0.7, z * k);
  }
  stone.computeVertexNormals();
  return stone;
}
function stones(scene: THREE.Scene, at: (p: any, size: number) => any): void {
  const random = makeRng(23), o = new THREE.Object3D(), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 }), p = positionWorld, n = normalWorld;
  const grain = at(p.xz.add(p.y.mul(0.7)), 1.7), moss = n.y.add(grain.a.sub(0.5).mul(0.9)).smoothstep(0.55, 0.85);
  m.colorNode = mix(mix(color(0x57534f), color(0xa09789), grain.r), color(0x55601f), moss.mul(0.8)).mul(mix(float(0.45), float(1), p.y.smoothstep(0.02, 0.3)));
  const mesh = new THREE.InstancedMesh(stoneGeometry(), m, 1500);
  let k = 0;
  for (let i = 0; i < 60000 && k < 1500; i++) {
    const s = -60 + random() * (LENGTH + 100), d = -HALF - 1.5 - random() * 34, x = roadX(s) + d, shore = inland(x, -s);
    if (shore < -5 || shore > 3 || Math.hypot(s - HUT.s, d - HUT.d) < 6) continue;
    const size = 0.1 + random() ** 6 * 0.7;
    o.position.set(x, groundY(s, d) + size * 0.15, -s); o.rotation.set(random() * 0.6, random() * 6.28, random() * 0.6); o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(k++, o.matrix);
  }
  mesh.count = k; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
}

// ---------------------------------------------------------------- water and air

function lake(scene: THREE.Scene, sun: any, sunDirection: THREE.Vector3, at: any, field: any, sunlit: any, meadow: THREE.Object3D[]): THREE.Mesh {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true }), p = positionWorld, view = p.sub(cameraPosition), far = view.length();
  // Two layers of small waves that run in different directions. Between the gusts the water lies still.
  const drift = (x: number, y: number) => vec2(x, y).mul(time);
  const gust = at(p.xz.add(drift(1.2, 0.5)), 310).a.smoothstep(0.42, 0.75).mul(0.85).add(0.15);
  const small = at(p.xz.add(drift(0.22, 0.13)), 5.3).gb.sub(0.5).add(at(p.xz.add(drift(-0.16, 0.2)), 8.7).gb.sub(0.5)) as any;
  const swell = at(p.xz.add(drift(0.5, -0.3)), 41).gb.sub(0.5) as any;
  const wave = (on('waves') ? small.mul(0.17).add(swell.mul(0.1)).mul(gust) : vec2(0)) as any;
  const normal = vec3(wave.x.negate(), 1, wave.y.negate()).normalize();
  const eye = view.div(far), share = float(0.02).add(float(0.98).mul(float(1).sub(eye.negate().dot(normal).saturate()).pow(5)));
  let seen: any = vec3(0.32, 0.36, 0.42).mul(live('water', 1));
  if (on('mirror')) {
    const mirror = planarMirror(scene, { sun, out: (o) => meadow.includes(o) });
    // A wave shifts what is seen up and down more than sideways. That draws the mirrored lights out into columns.
    // Rough water is read from a smaller picture. The step down keeps that blur off the shore line, behind which the mirror has only sky.
    const blur = gust.mul(far.smoothstep(5, 160)).mul(2.6).toVar(), step = blur.exp2().mul(3).div(screenSize.y);
    mirror.uvNode = mirror.uvNode.add(vec2(wave.x.mul(0.35), wave.y.abs().mul(0.9)).mul(far.div(60).min(1).mul(0.5).add(0.5))).add(vec2(0, step));
    seen = mirror.level(blur).rgb;
  }
  const deep = vec3(0.012, 0.05, 0.055).mul(live('water', 1)), thick = share.add(field(p).b.smoothstep(-0.2, -3).mul(0.65).add(0.25)).min(1);
  const to = uniform(sunDirection) as any, back = (eye as any).reflect(normal);
  // In the evening a low light makes a road of sparks on the waves and no round pool: a wide one for the sun, a narrow one for the moon.
  const road = (wide: number, long: number, least: number) => back.x.mul(to.z).sub(back.z.mul(to.x)).div(wide).pow(2).add(back.y.sub(to.y).div(long).pow(2)).negate().exp().mul(small.x.add(small.y).mul(2.2).smoothstep(least, 0.6));
  // The sun goes behind the ridge within a second. Its road is weaker already while it has 30 m left, or the light on the water goes out like a lamp.
  const setting = () => p.y.sub(field(p).r).div(30).smoothstep(0, 1);
  const glint = (hour ? mix(road(0.05, 0.17, -0.5).mul(setting()), road(0.02, 0.11, 0), live('dim', 0)) : back.dot(to).max(0).pow(900)).mul(60).mul(sunlit(p, field(p)));
  material.colorNode = mix(deep, seen, share.div(thick)).add(live('glint', color(0xffb070)).mul(glint)) as any;
  material.opacityNode = thick;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(700, LENGTH + 700, 1, 1).rotateX(-Math.PI / 2).translate(-300, 0, -LENGTH / 2 - 100), material);
  scene.add(water);
  return water;
}

/** Mist that lies on the lake: twelve looks along each ray, only inside the low layer. It thins out with the height above the water and ends where the land
 *  rises, so there is no plane that could cut the shore. Where the sun comes over the ridge it is lit, and in the shade it is blue. */
function mist(scene: THREE.Scene, at: any, field: any, sunlit: any, sunDirection: THREE.Vector3): void {
  const TOP = 26, STEPS = 12, before = scene.fogNode as any;
  scene.fogNode = Fn(() => {
    const clear = before.toVar(), from = cameraPosition, ray = positionWorld.sub(from).toVar();
    // Below the water is nothing: the camera of the mirror stands there.
    const slant = select(ray.y.abs().lessThan(1e-3), float(1e-3), ray.y), a = from.y.negate().div(slant), b = float(TOP).sub(from.y).div(slant);
    const start = a.min(b).clamp(0, 1).toVar(), end = a.max(b).clamp(0, 1), part = end.sub(start).div(STEPS).toVar(), metres = part.mul(ray.length()).toVar();
    const left = float(1).toVar(), sum = vec3(0).toVar();
    const glow = ray.normalize().dot(uniform(sunDirection)).max(0).pow(8).mul(1.5).add(0.3).toVar();
    // Every pixel starts a little elsewhere and in every picture again, or the twelve looks show as twelve sheets.
    const shift = interleavedGradientNoise(screenCoordinate.add(float(frameId.mod(16)).mul(5.588)) as any);
    Loop(STEPS, ({ i }: any) => {
      const p = from.add(ray.mul(start.add(part.mul(float(i).add(shift.mul(0.7).add(0.15)))))).toVar(), f = field(p).toVar();
      const banks = at(p.xz.add(time.mul(vec2(0.9, 0.4))), 260).a.smoothstep(0.3, 0.72);
      const thick = p.y.negate().div(banks.mul(4).add(1)).exp().mul(banks.mul(0.9).add(0.1)).mul(f.b.smoothstep(7, 0)).mul(0.0042);
      const kept = thick.mul(metres).negate().exp();
      sum.addAssign(mix(live('shade', vec3(0.2, 0.25, 0.34)), live('lit', vec3(1.3, 0.92, 0.62)).mul(glow), sunlit(p, f).mul(live('beam', 1))).mul(left).mul(kept.oneMinus()));
      left.mulAssign(kept);
    });
    return vec4(clear.rgb.mul(left).add(sum), clear.a);
  })();
}
