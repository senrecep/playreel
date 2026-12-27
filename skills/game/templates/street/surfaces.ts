// Every picture of the street, painted by code when the page starts: brick, asphalt, worn metal, noise, signs, and what stands in the rooms.
// To use a photographed texture instead, give the material a colour, a normal and a roughness map (playreel:assets) and record its licence.
import * as THREE from 'three/webgpu';
import { makeRng } from './rng.ts';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** Noise that repeats after `n` cells, from -1 to 1. */
function lattice(seed: number) {
  const random = makeRng(seed), table = Float32Array.from({ length: 4096 }, () => random() * 2 - 1);
  const at = (i: number, j: number, n: number) => table[((i % n) * 131 + (j % n) * 57 + n * 17) & 4095]; // u and v are never negative here
  return (u: number, v: number, n: number) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
    return lerp(lerp(at(i, j, n), at(i + 1, j, n), p), lerp(at(i, j + 1, n), at(i + 1, j + 1, n), p), q);
  };
}
const soft = lattice(3);
const fbm = (u: number, v: number, n: number, layers: number) => { let sum = 0, size = 0.5; for (let i = 0; i < layers; i++, n *= 2, size *= 0.55) sum += soft(u, v, n) * size; return sum; };

/** A picture that repeats without a seam. R: height, G and B: its slope, A: the second number of `f`. */
function tileOf(N: number, steep: number, f: (u: number, v: number) => [number, number]): THREE.DataTexture {
  const h = new Float32Array(N * N), data = new Uint8Array(N * N * 4), byte = (v: number) => clamp(v * 255, 0, 255);
  for (let k = 0; k < h.length; k++) { const [a, b] = f((k % N) / N, Math.floor(k / N) / N); h[k] = a; data[k * 4] = byte(a); data[k * 4 + 3] = byte(b); }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    data[k * 4 + 1] = byte(0.5 + (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * steep);
    data[k * 4 + 2] = byte(0.5 + (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * steep);
  }
  return ready(new THREE.DataTexture(data, N, N));
}
function ready<T extends THREE.Texture>(t: T, repeat = true): T {
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Painted once, however many ask for it. */
const once = <T>(make: () => T): (() => T) => { let made: T | undefined; return () => (made ??= make()); };

/** Fine noise with its slope, and in A large soft patches. */
export const noiseTile = once(() => tileOf(256, 2.2, (u, v) => [0.5 + fbm(u, v, 8, 5) * 0.75, 0.5 + fbm(u + 0.37, v + 0.11, 4, 3) * 0.85]));

/** 8 by 24 bricks, 1.8 m wide and high. A: the shade of each brick, and 0 in the mortar. */
export function brickTile(): THREE.DataTexture {
  const random = makeRng(5), list = Array.from({ length: 8 * 24 }, () => [random(), random(), random(), random()]);
  return tileOf(1024, 1.7, (u, v) => {
    const wobble = fbm(u, v, 24, 3) * 0.05, row = Math.floor(v * 24), y = v * 24 - row, shift = row % 2 ? 0.5 : 0;
    const column = Math.floor(u * 8 + shift), x = u * 8 + shift - column, [tone, lift, tilt, chip] = list[row * 8 + (column % 8)];
    const edge = Math.min(Math.min(x, 1 - x) * 3, Math.min(y, 1 - y)) + wobble, body = smoothstep(edge, 0.05, 0.16 + (chip > 0.86 ? 0.18 : 0));
    const grain = fbm(u, v, 96, 3) * 0.16;
    return [clamp(0.22 + grain * 0.6 + body * (0.42 + lift * 0.2 + (x - 0.5) * (tilt - 0.5) * 0.16 + grain), 0, 1), body * (0.25 + tone * 0.7)];
  });
}

/** Stones of 6 to 14 mm in tar, 1.5 m wide, with a few cracks. A: the shade of each stone. */
export function asphaltTile(): THREE.DataTexture {
  const random = makeRng(9), n = 118, list = Array.from({ length: n * n }, () => [random(), random(), 0.45 + random() * 0.55, random()]);
  return tileOf(1024, 1.5, (u, v) => {
    const i = Math.floor(u * n), j = Math.floor(v * n);
    let best = 0, shade = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      const [x, y, r, tone] = list[((j + b + n) % n) * n + ((i + a + n) % n)], dx = u * n - i - a - x, dy = v * n - j - b - y, far = (dx * dx + dy * dy) / (r * r * 0.64);
      if (far >= 1) continue;
      const h = Math.sqrt(1 - far) * (0.5 + 0.5 * tone);
      if (h > best) { best = h; shade = tone; }
    }
    const crack = (1 - smoothstep(Math.abs(fbm(u, v, 3, 5)), 0, 0.012)) * smoothstep(soft(u, v, 5), 0.1, 0.4);
    return [clamp(0.3 + best * 0.45 + fbm(u, v, 6, 3) * 0.2 - crack * 0.4, 0, 1), best * shade * (1 - crack)];
  });
}

/** Painted metal after many winters. R: height, A: 0 paint, 0.5 bare metal in a scratch, 1 rust. */
export const metalTile = once((): THREE.DataTexture => {
  const N = 512, pen = canvas(N, N), random = makeRng(12);
  pen.fillStyle = '#000'; pen.fillRect(0, 0, N, N); pen.lineCap = 'round';
  for (let i = 0; i < 230; i++) {
    const x = random() * N, y = random() * N, a = random() < 0.7 ? (random() - 0.5) * 0.7 : random() * 6.28, long = 8 + random() ** 3 * 190, bright = 90 + random() * 165;
    pen.strokeStyle = `rgb(${bright} ${bright} ${bright})`; pen.lineWidth = 0.5 + random() ** 4 * 2.6;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { pen.beginPath(); pen.moveTo(x + dx, y + dy); pen.quadraticCurveTo(x + dx + Math.cos(a) * long * 0.5, y + dy + Math.sin(a) * long * 0.5 + 3, x + dx + Math.cos(a) * long, y + dy + Math.sin(a) * long); pen.stroke(); }
  }
  const drawn = pen.getImageData(0, 0, N, N).data;
  return tileOf(N, 1.6, (u, v) => {
    const scratch = drawn[(Math.floor(v * N) * N + Math.floor(u * N)) * 4] / 255, patch = fbm(u, v, 7, 6) + 0.45 * fbm(u, v, 34, 3), rust = smoothstep(patch, 0.27, 0.36), blister = rust * (0.5 + fbm(u, v, 50, 3));
    return [clamp(0.45 - scratch * 0.2 + blister * 0.16 + fbm(u, v, 9, 2) * 0.05, 0, 1), Math.max(rust * (0.8 + 0.2 * soft(u, v, 60)), scratch * 0.5)];
  });
});

function canvas(width: number, height: number): CanvasRenderingContext2D {
  return Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!;
}

/** Words, colour, and how it is made: a tube of light, a lit box, or single letters. */
export const SIGNS: [string, string, 'tube' | 'box' | 'letters'][] = [
  ['NOODLES', '#ff4a2e', 'tube'], ['PHARMACY', '#38f08a', 'letters'], ['TAILOR', '#ffd9a0', 'box'], ['RADIO REPAIR', '#58c8ff', 'tube'],
  ['BAKERY', '#ffb45a', 'letters'], ['OPEN 24 H', '#ff3f6e', 'tube'], ['BOOKS', '#ffe2b8', 'box'], ['TEA HOUSE', '#9dff70', 'tube'],
  ['LAUNDRY', '#cfe8ff', 'box'], ['HARBOUR BAR', '#ff8a2a', 'tube'], ['KEYS CUT', '#ffef9a', 'box'], ['FISH', '#4ae0ff', 'letters'],
  ['HOTEL', '#ff5a3c', 'letters'], ['CLOCKS', '#ffd28a', 'box'], ['FLOWERS', '#ff7ac0', 'tube'], ['GROCER', '#e6ffd8', 'box'],
];
/** Upright signs. SUITS in road.ts says which one hangs over which shop. */
export const BLADES: [string, string][] = [['HOTEL', '#ff4a30'], ['BAR', '#ff9a30'], ['+', '#30f088'], ['TEA', '#90ff80'], ['ROOMS', '#70c8ff'], ['CAFE', '#ffc070'], ['FOOD', '#ff5a90'], ['24', '#f2f6ff']];
/** 16 signs of 512x96 in two columns, and below them 8 upright ones of 128x256. */
export function signPicture(): THREE.CanvasTexture {
  const pen = canvas(1024, 1024);
  pen.fillStyle = '#050505'; pen.fillRect(0, 0, 1024, 1024); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = pen.lineCap = 'round';
  const tube = (text: string, x: number, y: number, size: number, paint: string) => {
    pen.font = `600 ${size}px "Trebuchet MS", "DejaVu Sans", sans-serif`;
    pen.shadowColor = paint; pen.shadowBlur = 16; pen.strokeStyle = paint; pen.lineWidth = 7; pen.strokeText(text, x, y);
    pen.shadowBlur = 0; pen.strokeStyle = '#fff'; pen.globalAlpha = 0.75; pen.lineWidth = 2.2; pen.strokeText(text, x, y); pen.globalAlpha = 1;
  };
  SIGNS.forEach(([text, paint, kind], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 96;
    pen.save(); pen.beginPath(); pen.rect(x + 2, y + 2, 508, 92); pen.clip();
    if (kind === 'tube') { tube(text, x + 256, y + 50, text.length > 9 ? 54 : 64, paint); pen.strokeStyle = paint; pen.lineWidth = 4; pen.strokeRect(x + 16, y + 12, 480, 72); }
    else if (kind === 'box') {
      const g = pen.createLinearGradient(0, y, 0, y + 96); g.addColorStop(0, paint); g.addColorStop(0.5, '#fff'); g.addColorStop(1, paint);
      pen.globalAlpha = 0.8; pen.fillStyle = g; pen.fillRect(x + 6, y + 8, 500, 80); pen.globalAlpha = 1;
      pen.fillStyle = '#1a0f0a'; pen.font = `700 56px Georgia, "DejaVu Serif", serif`; pen.fillText(text, x + 256, y + 51);
    } else { pen.font = '800 66px "Arial Narrow", "DejaVu Sans", sans-serif'; pen.shadowColor = paint; pen.shadowBlur = 14; pen.fillStyle = paint; pen.fillText(text, x + 256, y + 51); pen.shadowBlur = 0; }
    pen.restore();
  });
  BLADES.forEach(([text, paint], i) => {
    const x = i * 128, letters = [...text], step = letters.length < 3 ? 92 : 220 / letters.length;
    pen.save(); pen.beginPath(); pen.rect(x + 2, 770, 124, 252); pen.clip();
    pen.fillStyle = paint; pen.globalAlpha = 0.09; pen.fillRect(x, 768, 128, 256); pen.globalAlpha = 1;
    pen.strokeStyle = paint; pen.lineWidth = 5; pen.strokeRect(x + 9, 777, 110, 238);
    pen.font = `800 ${text === '+' ? 150 : letters.length < 3 ? 96 : 58}px "Trebuchet MS", "DejaVu Sans", sans-serif`; pen.shadowColor = paint; pen.shadowBlur = 10; pen.fillStyle = paint; pen.globalAlpha = 1;
    letters.forEach((c, k) => pen.fillText(c, x + 64, 900 + (k - (letters.length - 1) / 2) * step));
    pen.restore();
  });
  const t = ready(new THREE.CanvasTexture(pen.canvas), false);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** What stands in the middle of a room, four pictures side by side: shelves, a plant and a lamp, somebody at a table, a kitchen. A is the outline. */
export function furniturePicture(): THREE.DataTexture {
  const W = 1024, H = 256, pen = canvas(W, H), random = makeRng(21), shade = (l: number, hue = 28, s = 25) => `hsl(${hue} ${s}% ${l}%)`;
  const box = (x: number, y: number, w: number, h: number, paint: string) => { pen.fillStyle = paint; pen.fillRect(x, H - y - h, w, h); };
  const round = (x: number, y: number, a: number, b: number, paint: string, turn = 0) => { pen.fillStyle = paint; pen.beginPath(); pen.ellipse(x, H - y, a, b, turn, 0, 6.3); pen.fill(); };
  box(24, 0, 120, 190, shade(16));
  for (let r = 0; r < 5; r++) { box(30, 8 + r * 36, 108, 30, shade(7)); for (let x = 33; x < 130;) { const w = 3 + random() * 7; box(x, 8 + r * 36, w, 16 + random() * 12, shade(20 + random() * 35, random() * 360, 35)); x += w + (random() < 0.12 ? 12 : 1); } }
  box(168, 0, 70, 62, shade(20)); round(203, 82, 18, 22, shade(75, 40, 60)); box(200, 60, 6, 12, shade(30));
  box(296, 0, 46, 44, shade(30, 15)); for (let i = 0; i < 26; i++) { const a = random() * 3.14, r = 30 + random() * 64; round(319 + Math.cos(a) * r * 0.55, 56 + Math.sin(a) * r, 5, 20, shade(14 + random() * 16, 100 + random() * 30, 40), 1.57 - a); }
  box(436, 0, 5, 150, shade(12)); pen.fillStyle = shade(88, 42, 80); pen.beginPath(); pen.moveTo(412, H - 146); pen.lineTo(465, H - 146); pen.lineTo(452, H - 192); pen.lineTo(425, H - 192); pen.fill();
  box(530, 58, 150, 7, shade(26)); box(540, 0, 7, 60, shade(20)); box(662, 0, 7, 60, shade(20));
  round(610, 142, 13, 17, shade(38, 22, 35)); round(610, 152, 15, 12, shade(8)); round(610, 88, 27, 42, shade(24, 210, 30)); box(560, 64, 24, 20, shade(55, 210, 10)); round(640, 70, 6, 8, shade(70, 20, 20));
  box(770, 0, 230, 62, shade(48, 40, 12)); box(765, 62, 240, 6, shade(22)); box(775, 130, 100, 66, shade(40, 40, 14)); box(900, 130, 96, 66, shade(40, 40, 14)); box(820, 68, 34, 24, shade(60, 0, 0)); round(940, 76, 14, 10, shade(35, 10, 50)); round(975, 82, 8, 14, shade(30, 130, 30));
  const t = ready(new THREE.DataTexture(new Uint8Array(pen.getImageData(0, 0, W, H).data), W, H), false);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
