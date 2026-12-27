// The shape of the land and the line of the road. No imports, so the rules and the bot can ask it in plain Node as well as the view.

/** Metres of road, and half its width. The lake lies at height 0. */
export let LENGTH = 1600, HALF = 2.6;
/** Another length and width. Call it in a module that main.ts imports before world.ts, which lays its mesh by these numbers. */
export const lay = (length: number, half: number) => { LENGTH = length; HALF = half; };
/** For another game on the same land. Set it before anything asks for a height: `bend` in metres to the side, `rise` in metres up, `bank` in metres that lake and mountains
 *  stay further away, `relief` in metres on top of the road, `bare` where no grass grows. templates/offroad/src/track.ts uses all of them. */
export const ROUTE = { bend: (_s: number) => 0, rise: (_s: number) => 0, bank: (_s: number) => 0, relief: (_s: number, _d: number) => 0, bare: (_s: number, _d: number) => false };
/** Middle of the road after s metres. The road runs along -Z, with the lake on its left. */
export const roadX = (s: number) => 24 * Math.sin(s * 0.0063) + 7 * Math.sin(s * 0.019) + ROUTE.bend(s);
export const roadY = (s: number) => 1.9 + 0.7 * Math.sin(s * 0.011 + 0.4) + ROUTE.rise(s);
/** Where the hut stands: metres along the road, and metres to its side. */
export const HUT = { s: 70, d: -16 };

const ease = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const bell = (x: number, middle: number, width: number) => Math.exp(-(((x - middle) / width) ** 2));
/** Smooth minimum: `k` is how round the corner gets. */
const least = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

const scatter = (x: number, y: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const TURN = Array.from({ length: 64 }, (_, i) => [Math.cos((i * Math.PI) / 32), Math.sin((i * Math.PI) / 32)]);
/** Gradient noise, about -0.7 to 0.7, one hill per unit. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = TURN[scatter(i, j) & 63], b = TURN[scatter(i + 1, j) & 63], c = TURN[scatter(i, j + 1) & 63], d = TURN[scatter(i + 1, j + 1) & 63];
  const p = u * u * u * (u * (u * 6 - 15) + 10), q = v * v * v * (v * (v * 6 - 15) + 10);
  const n00 = a[0] * u + a[1] * v, n01 = c[0] * u + c[1] * (v - 1);
  const top = n00 + (b[0] * (u - 1) + b[1] * v - n00) * p, low = n01 + (d[0] * (u - 1) + d[1] * (v - 1) - n01) * p;
  return top + (low - top) * q;
}

/** Metres from the shore: above 0 on land, below 0 in the lake. */
export function inland(x: number, z: number): number {
  const s = -z;
  const east = roadX(s) - 6.5 - ROUTE.bank(s) - 21 * bell(s, HUT.s + 3, 17) - 9 * (1 + noise(s / 70, 3)) * ease(100, 190, s) - x;
  const west = x + 430 + 150 * noise(s / 330, 9) - 90 * bell(s, 900, 260);
  return -least(least(east, west, 40), least(s + 150, LENGTH + 180 - s, 60), 90);
}

/** Ridges: noise folded at zero, and each finer layer only where the coarser one is high, so valleys stay calm. */
function ridges(x: number, z: number): number {
  let sum = 0, size = 0.62, wave = 1 / 980, keep = 1;
  const bend = 130 * noise(x / 420, z / 420 + 5);
  for (let i = 0; i < 5; i++) {
    const r = Math.max(0, 1 - Math.abs(noise((x + bend) * wave + i * 17, (z - bend) * wave)) * 1.8) ** 1.6 * keep;
    sum += r * size; keep = Math.min(1, r * 1.5); size *= 0.4; wave *= 2.13;
  }
  return sum;
}
function massif(x: number, z: number, shore: number): number {
  const up = ease(20, 760, shore) * 0.75 + ease(300, 1300, shore) * 0.35;
  // Gaps in the western wall, where the low sun looks through: the road runs from light into shade and back.
  const line = x * 0.819 - z * 0.574, gap = 1 - (0.86 - 0.2 * ease(-1000, -2000, x)) * Math.max(bell(line, 12, 210), bell(line, 470, 120), bell(line, 830, 110)) * ease(-300, -520, x);
  return up * gap * (110 + 830 * ridges(x, z));
}

/** Water runs down a slope in furrows side by side. Three sizes, and each one follows the slope that the larger one left. */
function furrows(x: number, z: number, dx: number, dz: number): number {
  let sum = 0;
  for (let wave = 150, deep = 22; wave > 30; wave /= 2.2, deep /= 2.1) {
    const steep = Math.hypot(dx, dz) + 1e-6, px = -dz / steep, pz = dx / steep, i = Math.floor(x / wave), j = Math.floor(z / wave);
    let c = 0, s = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      const h = scatter(i + a, j + b), ox = x / wave - i - a - (h & 255) / 255, oz = z / wave - j - b - ((h >> 8) & 255) / 255;
      const w = Math.max(0, 1 - (ox * ox + oz * oz) / 2) ** 3, turn = (ox * px + oz * pz) * 6.283;
      c += w * Math.cos(turn); s += w * Math.sin(turn);
    }
    const size = Math.hypot(c, s) + 1e-6, much = deep * ease(0.15, 0.8, steep);
    sum += (c / size) * much;
    const push = ((-s / size) * much * 6.283) / wave;
    dx += px * push; dz += pz * push;
  }
  return sum;
}

/** Height of the ground in metres. `rough = false` gives the same land as smooth hills. */
export function height(x: number, z: number, rough = true): number {
  const shore = inland(x, z), s = -z, d = x - roadX(s), bank = ROUTE.bank(s), foot = shore - bank; // the mountains begin behind the bank
  let y = shore < 0 ? -9 * (1 - Math.exp(shore / 16)) + shore * 0.012 : 1.7 * (1 - Math.exp(-shore / 5)) + foot * 0.07 * ease(0, 60, foot);
  y += 0.55 * noise(x / 13, z / 13) * ease(1, 9, shore) + ROUTE.rise(s) * ease(1, 6 + bank, shore);
  if (foot > 20) {
    if (rough) {
      const h = massif(x, z, foot), e = 4;
      y += h;
      if (h > 6) y += furrows(x, z, (massif(x + e, z, inland(x + e, z) - bank) - h) / e, (massif(x, z + e, inland(x, z + e) - bank) - h) / e) * ease(6, 90, h) * ease(720, 400, h);
    } else y += 330 * ease(20, 1100, foot) * (0.8 + 0.5 * noise(x / 900, z / 900));
  }
  // The road is cut into the slope, and the hut has level ground.
  if (s > -120 && s < LENGTH + 120) y += (roadY(s) - 0.05 - y) * ease(HALF + 6, HALF + 0.4, Math.abs(d));
  return y + (2.1 - y) * ease(11, 6.5, Math.hypot(s - HUT.s, d - HUT.d));
}
/** The same, asked by metres along the road and metres to its side. */
export const groundY = (s: number, d: number) => height(roadX(s) + d, -s) + ROUTE.relief(s, d);
