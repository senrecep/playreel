// The pictures of the town, painted by code, and the materials that use them.
// A picture is 2048 x 2048: eight rows of 3.2 m, 25.6 m across. Without the word `trim` each surface has a picture of its own with eight rows of the same thing.
// With it one picture holds one row of each. Both paint the first row with the same numbers, so it is the same brick.
import * as THREE from 'three/webgpu';
import { color, diffuseColor, float, Fn, interleavedGradientNoise, batchColor, materialColor, materialRoughness, screenCoordinate, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { nightLight } from './light.ts';
import { makeRng } from './rng.ts';
import { ROWS } from './shapes.ts';

export const SHEET = ['brick', 'pale', 'plaster', 'stone', 'metal', 'glass', 'shop', 'sign'];
const SIZE = 2048, TALL = SIZE / ROWS, M = TALL / 3.2; // pixels in a metre
/** Colour, height (for the normal map), and glow / roughness / metal in red, green and blue. */
export type Pens = [CanvasRenderingContext2D, CanvasRenderingContext2D, CanvasRenderingContext2D];
export interface Pictures { map: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }

const grey = (v: number) => `rgb(${v},${v},${v})`, orm = (glow: number, rough: number, metal = 0) => `rgb(${glow * 255},${rough * 255},${metal * 255})`;
let dirt: HTMLCanvasElement[] | undefined;
/** Blotches in two sizes, made once and laid over everything. */
function stains(): HTMLCanvasElement[] {
  return dirt ??= [64, 512].map((n) => {
    const c = document.createElement('canvas'), random = makeRng(n), pen = c.getContext('2d')!;
    c.width = c.height = n;
    const bits = pen.createImageData(n, n);
    for (let i = 0; i < bits.data.length; i += 4) { bits.data[i] = bits.data[i + 1] = bits.data[i + 2] = random() * 255; bits.data[i + 3] = 255; }
    pen.putImageData(bits, 0, 0);
    return c;
  });
}
function rough([map, height]: Pens, strong: number, deep: number): void {
  const [large, small] = stains();
  for (const [pen, much] of [[map, strong], [height, deep]] as const) {
    pen.save(); pen.globalCompositeOperation = 'overlay';
    pen.globalAlpha = much; pen.drawImage(large, 0, 0, 64, 8, 0, 0, SIZE, TALL);
    pen.globalAlpha = much * 0.7; for (let x = 0; x < SIZE; x += 512) pen.drawImage(small, 0, 0, 512, TALL, x, 0, 512, TALL);
    pen.restore();
  }
}
const fill = (pens: Pens, colours: [string, string, string], x = 0, y = 0, w = SIZE, h = TALL) => pens.forEach((pen, i) => { pen.fillStyle = colours[i]; pen.fillRect(x, y, w, h); });
const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

function bricks(pens: Pens, random: () => number, hue: number, strong: number, light: number): void {
  const [map, height, rest] = pens;
  fill(pens, [hsl(30, 6, light * 0.62), grey(90), orm(0, 0.95)]);
  for (let y = 0, k = 0; y < TALL; y += 8, k++) for (let x = k % 2 ? -10 : 0; x < SIZE; x += 20) {
    map.fillStyle = hsl(hue + random() * 8 - 4, strong + random() * 10, light + random() * 11 - 5 - (random() < 0.06 ? 9 : 0));
    for (const at of x < 0 ? [x, x + SIZE] : [x]) { map.fillRect(at + 1, y + 1, 18, 6); height.fillStyle = grey(165 + random() * 40); height.fillRect(at + 1, y + 1, 18, 6); rest.fillStyle = orm(0, 0.8 + random() * 0.1); rest.fillRect(at + 1, y + 1, 18, 6); }
  }
  rough(pens, 0.22, 0.25);
}
const PAINT: Record<string, (pens: Pens, random: () => number) => void> = {
  brick: (p, r) => bricks(p, r, 12, 38, 27),
  pale: (p, r) => bricks(p, r, 34, 14, 52),
  plaster(pens, random) {
    fill(pens, [hsl(36, 13, 50), grey(150), orm(0, 0.9)]);
    rough(pens, 0.2, 0.2);
    const [map, height] = pens;
    for (let i = 0; i < 26; i++) { // cracks, and water that ran down
      let x = random() * SIZE, y = random() * TALL * 0.6;
      const wide = 5 + random() * 22, run = map.createLinearGradient(0, y, 0, TALL);
      run.addColorStop(0, 'rgba(30,26,20,.28)'); run.addColorStop(1, 'rgba(30,26,20,0)'); map.fillStyle = run; map.fillRect(x, y, wide, TALL - y);
      map.strokeStyle = 'rgba(25,20,16,.7)'; height.strokeStyle = grey(60);
      for (const pen of [map, height]) { pen.lineWidth = 1; pen.beginPath(); pen.moveTo(x, y); }
      for (let k = 0; k < 7; k++) { x += random() * 16 - 8; y += random() * 14; map.lineTo(x, y); height.lineTo(x, y); }
      map.stroke(); height.stroke();
    }
  },
  stone(pens, random) {
    fill(pens, [hsl(34, 9, 46), grey(160), orm(0, 0.82)]);
    for (let x = 0; x < SIZE; x += 128) { fill(pens, [hsl(34, 8 + random() * 5, 42 + random() * 10), grey(150 + random() * 20), orm(0, 0.8)], x + 1, 0, 126, TALL); fill(pens, [hsl(30, 8, 24), grey(70), orm(0, 0.95)], x, 0, 1.5, TALL); }
    rough(pens, 0.2, 0.2);
  },
  metal(pens, random) {
    fill(pens, [hsl(205, 9, 17), grey(150), orm(0, 0.5, 0.25)]);
    for (let x = 0; x < SIZE; x += 64) fill(pens, [hsl(195 + random() * 30, 10 + random() * 14, 13 + random() * 9), grey(150 + random() * 16), orm(0, 0.42 + random() * 0.2, 0.25)], x, 0, 63, TALL);
    rough(pens, 0.2, 0.1);
  },
  glass(pens, random) {
    const [map, , rest] = pens, W = SIZE / 16;
    for (let i = 0; i < 16; i++) {
      const x = i * W, lit = random() < 0.4, warm = 24 + random() * 20, cool = random() < 0.18;
      fill(pens, [hsl(215, 25, 5 + random() * 3), grey(128), orm(0, 0.07)], x, 0, W, TALL);
      if (lit) {
        const room = map.createRadialGradient(x + W * (0.3 + random() * 0.4), TALL * 0.22, 4, x + W / 2, TALL * 0.45, TALL * 0.75);
        room.addColorStop(0, cool ? hsl(195, 40, 80) : hsl(warm + 8, 85, 74)); room.addColorStop(0.35, cool ? hsl(205, 35, 46) : hsl(warm, 62, 44)); room.addColorStop(1, cool ? hsl(210, 35, 18) : hsl(warm - 8, 55, 15));
        map.fillStyle = room; map.fillRect(x, 0, W, TALL); rest.fillStyle = orm(0.35 + random() * 0.65, 0.2); rest.fillRect(x, 0, W, TALL);
        map.fillStyle = 'rgba(28,14,8,.75)'; // a shelf, a lamp or somebody at the window
        if (random() < 0.6) map.fillRect(x + W * random() * 0.6, TALL * 0.55, W * 0.35, TALL * 0.45);
        if (random() < 0.4) { map.beginPath(); map.arc(x + W * 0.6, TALL * 0.5, 13, 0, 7); map.fill(); map.fillRect(x + W * 0.6 - 21, TALL * 0.55, 42, TALL); }
      }
      if (random() < 0.7) { // curtains, or a blind
        const colour = lit ? `hsl(${warm} ${30 + random() * 30}% ${34 + random() * 22}% / .93)` : hsl(warm, 10, 13);
        if (random() < 0.7) for (const right of [0, 1]) { const wide = W * (0.14 + random() * 0.2); map.fillStyle = colour; map.fillRect(right ? x + W - wide : x, 0, wide, TALL); map.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 2; k < wide; k += 7) map.fillRect((right ? x + W - wide : x) + k, 0, 3, TALL); }
        else { const far = TALL * (0.2 + random() * 0.6); map.fillStyle = colour; map.fillRect(x, 0, W, far); map.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 5; y < far; y += 9) map.fillRect(x, y, W, 2); }
      }
    }
  },
  shop(pens, random) {
    const [map, , rest] = pens, W = SIZE / 4;
    for (let i = 0; i < 4; i++) {
      const x = i * W, hue = [36, 28, 190, 44][i], deep = map.createLinearGradient(0, 0, 0, TALL);
      fill(pens, [grey(8), grey(128), orm(0.75, 0.1)], x, 0, W, TALL);
      deep.addColorStop(0, hsl(hue, 45, 78)); deep.addColorStop(0.25, hsl(hue, 38, 46)); deep.addColorStop(1, hsl(hue, 35, 18)); map.fillStyle = deep; map.fillRect(x, 0, W, TALL);
      for (let row = 0; row < 3; row++) { // shelves full of things
        const y = TALL * (0.42 + row * 0.2);
        for (let k = x + 8; k < x + W - 30;) { const w = 8 + random() * 20, h = 12 + random() * 26; map.fillStyle = hsl(18 + random() * 60 + (random() < 0.2 ? 150 : 0), 18 + random() * 26, 10 + random() * 30); map.fillRect(k, y - h, w, h); map.fillStyle = 'rgba(255,230,190,.16)'; map.fillRect(k, y - h, w, 3); k += w + 2 + random() * 9; }
        map.fillStyle = 'rgba(20,12,8,.85)'; map.fillRect(x, y, W, 5);
      }
      for (let k = 0; k < 4; k++) { const glow = map.createRadialGradient(x + W * (0.14 + k * 0.24), 14, 1, x + W * (0.14 + k * 0.24), 14, 46); glow.addColorStop(0, 'rgba(255,248,225,1)'); glow.addColorStop(1, 'rgba(255,240,200,0)'); map.fillStyle = glow; map.fillRect(x, 0, W, 70); }
      if (i === 2) { fill(pens, [grey(34), grey(140), orm(0, 0.5, 0.5)], x, 0, W, TALL); map.fillStyle = 'rgba(0,0,0,.45)'; for (let y = 0; y < TALL; y += 12) map.fillRect(x, y, W, 3); } // closed for the night
      else { map.fillStyle = 'rgba(18,15,12,.9)'; map.fillRect(x + W * 0.7, 0, 7, TALL); map.fillRect(x + W * 0.96, 0, 7, TALL); rest.fillStyle = orm(0, 0.5); rest.fillRect(x + W * 0.7, 0, 7, TALL); }
    }
  },
  sign(pens, random) {
    const [map, , rest] = pens, W = SIZE / 4;
    ['BAKERY', 'NIGHT BAR', 'BOOKS', 'NOODLES'].forEach((word, i) => {
      const hue = [40, 345, 165, 12][i];
      fill(pens, [hsl(hue, 30, 5), grey(140), orm(0, 0.4)], i * W, 0, W, TALL);
      for (const [pen, colour] of [[map, hsl(hue, 95, 66 + random() * 4)], [rest, orm(1, 0.4)]] as const) {
        pen.fillStyle = colour; pen.font = `700 ${TALL * 0.72}px system-ui, sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle';
        pen.save(); pen.translate((i + 0.5) * W, TALL * 0.53); pen.scale(Math.min(1.1, (W * 0.88) / pen.measureText(word).width), 1); pen.fillText(word, 0, 0); pen.restore();
      }
    });
  },
};

/** One picture out of these rows, the first at the bottom: eight times the same surface, or the whole sheet. */
export function paint(rows: string[]): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] {
  const pens = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = SIZE; c.height = rows.length * TALL; return c.getContext('2d', { willReadFrequently: true })!; }) as Pens;
  rows.forEach((name, i) => {
    const same = rows.slice(0, i).filter((n) => n === name).length;
    for (const pen of pens) { pen.save(); pen.translate(0, (rows.length - 1 - i) * TALL); pen.beginPath(); pen.rect(0, 0, SIZE, TALL); pen.clip(); }
    PAINT[name](pens, makeRng(SHEET.indexOf(name) * 100 + same));
    for (const pen of pens) pen.restore();
  });
  slopes(pens[1], 2.2);
  return pens.map((pen) => pen.canvas) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
}
/** The ground and the wall of the tunnel repeat in both directions, which no row of a sheet can. They keep pictures of their own: 1024 pixels for 6.4 m. */
export const GROUNDS = ['asphalt', 'paving', 'tiles'];
export function paintGround(name: string): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] {
  const N = 1024, random = makeRng(GROUNDS.indexOf(name) + 900), pens = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true })!; }) as Pens;
  const [map, height] = pens, noise = (much: number, size: number) => { for (const pen of [map, height]) { pen.globalAlpha = much; pen.globalCompositeOperation = 'overlay'; for (let y = 0; y < N; y += size) for (let x = 0; x < N; x += size) pen.drawImage(stains()[1], x, y, size, size); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; } };
  if (name === 'asphalt') {
    fill(pens, [grey(70), grey(128), orm(0, 0.86)], 0, 0, N, N);
    for (let i = 0; i < 26000; i++) { const x = random() * N, y = random() * N, r = 1 + random() * 2; map.fillStyle = grey(52 + random() * 46); map.fillRect(x, y, r, r); height.fillStyle = grey(90 + random() * 130); height.fillRect(x, y, r, r); }
    for (let i = 0; i < 3; i++) { let x = random() * N, y = random() * N, way = random() * 7; for (const [pen, c] of [[map, 'rgba(24,24,24,.55)'], [height, grey(80)]] as const) { pen.strokeStyle = c; pen.lineWidth = 1.2; pen.beginPath(); pen.moveTo(x, y); } for (let k = 0; k < 60; k++) { way += random() * 1.4 - 0.7; x += Math.cos(way) * 6; y += Math.sin(way) * 6; map.lineTo(x, y); height.lineTo(x, y); } map.stroke(); height.stroke(); }
    noise(0.35, 512);
  } else {
    const [w, h, joint] = name === 'tiles' ? [64, 32, 2] : [128, 128, 3];
    fill(pens, [grey(name === 'tiles' ? 62 : 40), grey(70), orm(0, 0.95)], 0, 0, N, N);
    for (let y = 0; y < N; y += h) for (let x = 0; x < N; x += w) {
      const l = name === 'tiles' ? 66 + random() * 7 : 38 + random() * 5;
      fill(pens, [hsl(name === 'tiles' ? 45 : 34, name === 'tiles' ? 12 : 6, l), grey(150 + random() * 30), orm(0, name === 'tiles' ? 0.62 + random() * 0.1 : 0.85)], x, y, w - joint, h - joint);
    }
    noise(name === 'tiles' ? 0.15 : 0.2, 512);
  }
  slopes(height, name === 'asphalt' ? 1.4 : 2);
  return pens.map((pen) => pen.canvas) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
}
/** Soft blotches from 0 to 1 that repeat every 256 points: where the road is wet, and where its paint is worn. */
export const blotches = (() => {
  const N = 256, random = makeRng(5), data = new Uint8Array(N * N), layers = [8, 16, 32, 64].map((n) => ({ n, grid: Array.from({ length: n * n }, () => random()) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sum = 0;
    for (const [i, { n, grid }] of layers.entries()) {
      const u = (x / N) * n, v = (y / N) * n, a = Math.floor(u), b = Math.floor(v), f = (u - a) ** 2 * (3 - 2 * (u - a)), g = (v - b) ** 2 * (3 - 2 * (v - b)), at = (p: number, q: number) => grid[(q % n) * n + (p % n)];
      sum += ((at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - g) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * g) / 2 ** (i + 1);
    }
    data[y * N + x] = (sum / 0.9375) * 255;
  }
  return Object.assign(new THREE.DataTexture(data, N, N, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
})();
/** Turns a picture of heights into a normal map, in place. */
function slopes(pen: CanvasRenderingContext2D, strong: number): void {
  const { width: w, height: h } = pen.canvas, bits = pen.getImageData(0, 0, w, h), d = bits.data, high = new Uint8Array(w * h);
  for (let i = 0; i < high.length; i++) high[i] = d[i * 4];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, dx = (high[y * w + ((x + 1) % w)] - high[y * w + ((x + w - 1) % w)]) * strong, dy = (high[Math.max(0, y - 1) * w + x] - high[Math.min(h - 1, y + 1) * w + x]) * strong, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 65025);
    d[i * 4] = 127.5 - dx * l; d[i * 4 + 1] = 127.5 - dy * l; d[i * 4 + 2] = 127.5 + 255 * l;
  }
  pen.putImageData(bits, 0, 0);
}
export function toTextures([map, normal, orm]: (HTMLCanvasElement | HTMLImageElement)[]): Pictures {
  // The points of a canvas as plain numbers, the last row first. Handing the canvas itself to the card took 2.7 s for nine pictures.
  const points = (c: HTMLCanvasElement) => {
    const { width: w, height: h } = c, from = c.getContext('2d')!.getImageData(0, 0, w, h).data, to = new Uint8Array(from.length);
    for (let y = 0; y < h; y++) to.set(from.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
    return new THREE.DataTexture(to, w, h);
  };
  const make = (image: HTMLCanvasElement | HTMLImageElement, space = '') => Object.assign(image instanceof HTMLCanvasElement ? points(image) : new THREE.Texture(image), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, colorSpace: space, needsUpdate: true });
  return { map: make(map, THREE.SRGBColorSpace), normal: make(normal), orm: make(orm) };
}

/** While a thing changes its level, near and far one are both drawn, and each leaves out the pixels of the other: levels.ts writes the share into the alpha of the colour. */
const fade = Fn(() => {
  const share = batchColor.a, dots = interleavedGradientNoise(screenCoordinate.xy);
  return share.greaterThanEqual(0).select(dots.lessThan(share), dots.greaterThanEqual(share.negate()));
});
const line = (x: any, at: number, wide = 0.006) => x.sub(at).abs().smoothstep(wide * 1.6, wide * 0.6);

/** A material by the name of its surface. `pictures` is the sheet, or the picture of this one surface. */
export function material(surface: string, pictures?: Pictures): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 1 }), lit = nightLight(diffuseColor.rgb, materialRoughness as any);
  m.name = surface;
  if (pictures) {
    Object.assign(m, { map: pictures.map, normalMap: pictures.normal, roughnessMap: pictures.orm, metalnessMap: pictures.orm });
    const glow = texture(pictures.orm).r;
    m.emissiveNode = lit.add(texture(pictures.map).rgb.mul(glow.mul(glow)).mul(2.6)) as any;
    return m;
  }
  const flat = (rough: number, metal: number, hex?: number) => { m.roughness = rough; m.metalness = metal; if (hex !== undefined) m.color.set(hex); m.emissiveNode = lit as any; };
  const place = vec2(uv().x, uv().y);
  if (surface === 'grass') flat(1, 0);
  if (surface === 'iron') flat(0.45, 0.3);
  if (surface === 'rubber') flat(0.85, 0, 0x0b0b0c);
  if (surface === 'chrome') flat(0.25, 0.9, 0x9a9da3);
  if (surface === 'pane') flat(0.06, 0, 0x050709);
  if (surface === 'paint') {
    flat(0.24, 0.35);
    // The seams of doors, hood and lid are lines on the paint, by metres along the car and up. No triangle is spent on them.
    const door = line(place.x, -0.5).add(line(place.x, 0.42)).add(line(place.x, 1.02)).mul(step(place.y, 0.93)).mul(step(0.3, place.y)), lid = line(place.x, -0.82).add(line(place.x, 1.66)).mul(step(0.7, place.y));
    m.colorNode = vec4(materialColor.rgb.mul(float(1).sub(door.add(lid).min(1).mul(0.85))), 1) as any;
  }
  if (surface === 'plate') { flat(0.5, 0, 0xc9c6b8); }
  if (surface === 'head') { flat(0.2, 0, 0x8a9096); }
  if (surface === 'tail') { flat(0.25, 0, 0x4a0505); m.emissiveNode = lit.add(vec3(0.1, 0.004, 0.003)) as any; }
  if (surface === 'bulb') { m.color.set(0); m.emissiveNode = color(0xffa552).mul(16) as any; }
  if (surface === 'shade') { // the dark place under a thing that stands on the ground
    Object.assign(m, { transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
    const from = vec2(uv().x, uv().y.mul(ROWS)).sub(0.5).abs().mul(2);
    m.colorNode = vec4(0, 0, 0, from.x.smoothstep(1, 0.45).mul(from.y.smoothstep(1, 0.6)).mul(0.85)) as any;
  }
  return m;
}
/** What a BatchedMesh with levels needs: the pixels that fade. */
export const fading = (m: THREE.NodeMaterial) => { m.maskNode = fade() as any; return m; };
