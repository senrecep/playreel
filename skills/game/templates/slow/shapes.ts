// Every thing in the town as triangles. `level` 0 is for near, 1 and 2 leave out what nobody sees from further away.
import * as THREE from 'three/webgpu';
import { FLOOR, GROUND, heightOf, type House } from './plan.ts';
import { makeRng } from './rng.ts';

/** A surface is a material. One thing has one geometry for each of its surfaces. */
export type Parts = Record<string, THREE.BufferGeometry>;
export const LEVELS = 3;
/** Rows in a picture of 2048 pixels: 3.2 m each, and 25.6 m across. A trim sheet holds one row of each surface. */
export const ROWS = 8, ACROSS = 25.6;

type V = [number, number, number];
class Builder {
  private bits = new Map<string, { p: number[]; n: number[]; t: number[]; i: number[] }>();
  private bit(surface: string) { let b = this.bits.get(surface); if (!b) this.bits.set(surface, b = { p: [], n: [], t: [], i: [] }); return b; }
  /** Four corners, against the clock from the lower left. The picture goes from (u0, v0) to (u1, v1), v within one row. */
  quad(surface: string, a: V, b: V, c: V, d: V, [u0, v0, u1, v1]: number[] = [0, 0, 1, 1], row = 0): void {
    const g = this.bit(surface), at = g.p.length / 3;
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = d[0] - a[0], Y = d[1] - a[1], Z = d[2] - a[2];
    const nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X, long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    g.p.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) g.n.push(nx / long, ny / long, nz / long);
    // A little inside the row, or smaller levels of the picture mix in the neighbour.
    const v = (t: number) => (row + 0.012 + t * 0.976) / ROWS;
    g.t.push(u0, v(v0), u1, v(v0), u1, v(v1), u0, v(v1));
    g.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  box(surface: string, [x, y, z]: V, [w, h, d]: V, row = 0, back = false): void {
    const X = x + w / 2, Y = y + h / 2, Z = z + d / 2, x0 = x - w / 2, y0 = y - h / 2, z0 = z - d / 2, u = (x0 + 7 * y0) / ACROSS;
    const face = (a: V, b: V, c: V, e: V, wide: number, tall: number) => this.quad(surface, a, b, c, e, [u, 0, u + wide / ACROSS, Math.min(1, tall / FLOOR)], row);
    face([x0, y0, Z], [X, y0, Z], [X, Y, Z], [x0, Y, Z], w, h);
    face([X, y0, Z], [X, y0, z0], [X, Y, z0], [X, Y, Z], d, h);
    face([x0, y0, z0], [x0, y0, Z], [x0, Y, Z], [x0, Y, z0], d, h);
    face([x0, Y, Z], [X, Y, Z], [X, Y, z0], [x0, Y, z0], w, d);
    face([x0, y0, z0], [X, y0, z0], [X, y0, Z], [x0, y0, Z], w, d);
    if (back) face([X, y0, z0], [x0, y0, z0], [x0, Y, z0], [X, Y, z0], w, h);
  }
  /** Any geometry of three, for round things. */
  put(surface: string, geometry: THREE.BufferGeometry): void {
    const g = this.bit(surface), at = g.p.length / 3, { position, normal, uv } = geometry.attributes;
    for (let k = 0; k < position.count; k++) {
      g.p.push(position.getX(k), position.getY(k), position.getZ(k)); g.n.push(normal.getX(k), normal.getY(k), normal.getZ(k));
      g.t.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) / ROWS : 0);
    }
    const order = geometry.index ? [...geometry.index.array] : Array.from({ length: position.count }, (_, k) => k);
    for (const k of order) g.i.push(at + k);
  }
  done(): Parts {
    return Object.fromEntries([...this.bits].map(([name, { p, n, t, i }]) => {
      const g = new THREE.BufferGeometry();
      for (const [key, list, size] of [['position', p, 3], ['normal', n, 3], ['uv', t, 2]] as const) g.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
      return [name, g.setIndex(i)];
    }));
  }
}

const WALLS = ['brick', 'pale', 'plaster'];
/** The front is at z = 0 and looks along +Z, the house stands behind it. */
export function house(h: House, level: number): Parts {
  const b = new Builder(), random = makeRng(h.seed), wall = WALLS[h.wall], w = h.width, x0 = -w / 2, d = -h.depth, top = heightOf(h);
  const bays = Math.round(w / 2.4), bay = w / bays, glassy = 1.15 + random() * 0.35, near = level === 0, some = level < 2;
  const shift = Math.floor(random() * 8), u = (x: number) => (x + shift * 3.2) / ACROSS;
  const plain = (a: number, y0: number, c: number, y1: number, floor: number, from: number, z = 0) =>
    b.quad(wall, [a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z], [u(a), (y0 - from) / FLOOR, u(c), (y1 - from) / FLOOR], (floor + shift) % ROWS);
  const pane = (surface: string, x: number, y: number, wide: number, tall: number, z: number, index: number, of: number) =>
    b.quad(surface, [x, y, z], [x + wide, y, z], [x + wide, y + tall, z], [x, y + tall, z], [index / of + 0.002, 0.01, (index + 1) / of - 0.002, 0.99], surface === 'glass' ? shift : 0);

  // The ground floor: shops with a sign, or a door between windows.
  b.box('stone', [0, 0.2, 0.02], [w, 0.4, 0.12]);
  if (h.shop) {
    const shops = Math.max(1, Math.round(w / 6.4)), wide = w / shops;
    for (let i = 0; i < shops; i++) {
      const x = x0 + i * wide, kind = Math.floor(random() * 4);
      pane('shop', x + 0.35, 0.4, wide - 0.7, 2.75, -0.35, kind, 4);
      b.box('stone', [x + 0.17, 1.8, -0.1], [0.34, 3.6, 0.35]); b.box('stone', [x + wide - 0.17, 1.8, -0.1], [0.34, 3.6, 0.35]);
      b.box('metal', [x + wide / 2, 3.45, 0.05], [wide - 0.5, 0.62, 0.18], 0);
      pane('sign', x + 0.4, 3.18, wide - 0.8, 0.54, 0.15, Math.floor(random() * 4), 4);
      if (some) for (let k = 1; k < 4; k++) b.box('metal', [x + 0.35 + (k * (wide - 0.7)) / 4, 1.75, -0.31], [0.06, 2.75, 0.08]);
      if (some && random() < 0.55) { // an awning
        const a = x + 0.3, c = x + wide - 0.3;
        b.quad('metal', [a, 2.75, 1.25], [c, 2.75, 1.25], [c, 3.2, 0.1], [a, 3.2, 0.1], [0, 0.3, wide / ACROSS, 0.5]);
        b.quad('metal', [a, 2.55, 1.25], [c, 2.55, 1.25], [c, 2.75, 1.25], [a, 2.75, 1.25], [0, 0.2, wide / ACROSS, 0.3]);
        b.quad('metal', [c, 2.74, 1.25], [a, 2.74, 1.25], [a, 3.19, 0.1], [c, 3.19, 0.1], [0, 0.3, wide / ACROSS, 0.5]);
      }
      b.quad('stone', [x + 0.35, 0.4, 0], [x + wide - 0.35, 0.4, 0], [x + wide - 0.35, 0.4, -0.35], [x + 0.35, 0.4, -0.35], [0, 0.1, wide / ACROSS, 0.2]);
    }
    plain(x0, 3.6, x0 + w, GROUND, 0, 1);
  } else {
    const door = Math.floor(random() * bays);
    for (let i = 0; i < bays; i++) {
      const x = x0 + i * bay, side = (bay - glassy) / 2;
      if (i === door) {
        plain(x, 0.4, x + side, 3.6, 0, 0.4); plain(x + side + glassy, 0.4, x + bay, 3.6, 0, 0.4); plain(x + side, 2.9, x + side + glassy, 3.6, 0, 0.4);
        b.quad('metal', [x + side, 0.05, -0.3], [x + side + glassy, 0.05, -0.3], [x + side + glassy, 2.9, -0.3], [x + side, 2.9, -0.3], [0.5, 0, 0.5 + glassy / ACROSS, 0.9]);
        for (const s of [-1, 1]) b.box('stone', [x + bay / 2 + s * (glassy / 2 + 0.08), 1.5, 0], [0.2, 3, 0.4]);
        b.box('stone', [x + bay / 2, 3.05, 0.1], [glassy + 0.6, 0.22, 0.6]); b.box('stone', [x + bay / 2, 0.1, 0.35], [glassy + 0.5, 0.2, 0.7]);
      } else opening(x, 0.4, 0);
    }
    plain(x0, 3.6, x0 + w, GROUND, 0, 1);
  }
  function opening(x: number, y: number, floor: number): void {
    const side = (bay - glassy) / 2, low = y + 0.75, high = y + 2.65, a = x + side, c = a + glassy, m = (a + c) / 2, deep = -0.22;
    plain(x, y, a, y + FLOOR, floor, y); plain(c, y, x + bay, y + FLOOR, floor, y); plain(a, y, c, low, floor, y); plain(a, high, c, y + FLOOR, floor, y);
    pane('glass', a, low, glassy, high - low, deep, Math.floor(random() * 16), 16);
    if (some) { // the depth of the wall, on four sides
      b.quad(wall, [a, low, 0], [a, low, deep], [a, high, deep], [a, high, 0], [0, 0.2, 0.01, 0.8], shift); b.quad(wall, [c, low, deep], [c, low, 0], [c, high, 0], [c, high, deep], [0, 0.2, 0.01, 0.8], shift);
      b.quad('stone', [a, low, 0], [c, low, 0], [c, low, deep], [a, low, deep]); b.quad(wall, [a, high, deep], [c, high, deep], [c, high, 0], [a, high, 0], [0, 0.4, 0.05, 0.5], shift);
      b.box('stone', [m, low - 0.06, 0.06], [glassy + 0.3, 0.13, 0.26]); b.box('stone', [m, high + 0.12, 0.02], [glassy + 0.4, 0.26, 0.1]);
    }
    if (near) {
      const z = deep + 0.03;
      for (const s of [a + 0.035, m, c - 0.035]) b.box('metal', [s, (low + high) / 2, z], [0.07, high - low, 0.07]);
      for (const s of [low + 0.035, low + (high - low) * 0.55, high - 0.035]) b.box('metal', [m, s, z], [glassy, 0.07, 0.08]);
      for (const s of [low + (high - low) * 0.28, low + (high - low) * 0.78]) b.box('metal', [m, s, z - 0.01], [glassy, 0.03, 0.04]);
      b.box('stone', [m, high + 0.27, 0.07], [glassy + 0.55, 0.07, 0.2]);
      for (const s of [-1, 1]) b.box('stone', [m + s * (glassy / 2 + 0.05), low - 0.2, 0.06], [0.1, 0.16, 0.18]);
    }
  }
  for (let f = 0; f < h.floors; f++) {
    for (let i = 0; i < bays; i++) opening(x0 + i * bay, GROUND + f * FLOOR, f + 1);
    if (some && random() < 0.5) { const i = Math.floor(random() * bays); b.box('metal', [x0 + (i + 0.5) * bay, GROUND + f * FLOOR + 0.62, 0.22], [0.75, 0.5, 0.5]); }
  }
  // Cornices, corners, the other three walls and the roof.
  b.box('stone', [0, GROUND - 0.05, 0.08], [w, 0.24, 0.3]);
  b.box('stone', [0, top - 0.1, 0.16], [w, 0.3, 0.5]); b.box('stone', [0, top + 0.18, 0.24], [w, 0.26, 0.68]);
  if (near) for (let x = x0 + 0.3; x < w / 2; x += 0.55) b.box('stone', [x, top - 0.38, 0.16], [0.2, 0.26, 0.3]);
  const high = top + 0.7;
  for (let y = 0, f = 0; y < high; y += FLOOR, f++) {
    const to = Math.min(high, y + FLOOR), v = (to - y) / FLOOR;
    b.quad(wall, [x0, y, d], [x0, y, 0], [x0, to, 0], [x0, to, d], [0, 0, h.depth / ACROSS, v], (f + shift) % ROWS);
    b.quad(wall, [-x0, y, 0], [-x0, y, d], [-x0, to, d], [-x0, to, 0], [0, 0, h.depth / ACROSS, v], (f + shift) % ROWS);
    b.quad(wall, [-x0, y, d], [x0, y, d], [x0, to, d], [-x0, to, d], [0, 0, w / ACROSS, v], (f + shift) % ROWS);
  }
  for (let f = 0; f < h.floors; f++) for (let i = 0; i < bays; i += 2) { // the windows to the yard are flat
    const x = -x0 - (i + 0.3) * bay, y = GROUND + f * FLOOR + 0.8;
    b.quad('glass', [x, y, d - 0.02], [x - glassy, y, d - 0.02], [x - glassy, y + 1.7, d - 0.02], [x, y + 1.7, d - 0.02], [(i + f * 3) % 16 / 16 + 0.002, 0.01, ((i + f * 3) % 16 + 1) / 16 - 0.002, 0.99], shift);
  }
  for (let z = 0; z > d; z -= FLOOR) {
    const to = Math.max(d, z - FLOOR);
    b.quad('stone', [x0, top + 0.05, z], [-x0, top + 0.05, z], [-x0, top + 0.05, to], [x0, top + 0.05, to], [0, 0, w / ACROSS, (z - to) / FLOOR]);
  }
  if (some) for (let i = 0; i < 2 + h.roof; i++) b.box('metal', [x0 + 1.5 + random() * (w - 3), top + 0.6, d * (0.2 + random() * 0.6)], [1 + random(), 1.2, 1 + random()], 0, true);
  const cx = x0 + 1 + random() * (w - 2);
  b.box(wall, [cx, top + 1.4, d * 0.7], [0.9, 2.8, 0.7], 0, true); b.box('stone', [cx, top + 2.85, d * 0.7], [1.1, 0.16, 0.9], 0, true);
  return b.done();
}

/** A tower of the skyline, with every window bar as a box of its own: 20 000 triangles for something that fills 60 pixels. */
export function tower(kind: number, level: number): Parts {
  const b = new Builder(), random = makeRng(kind + 77);
  const blocks = [[[36, 150, 0]], [[40, 60, 0], [26, 170, 0]], [[30, 118, 0]], [[46, 40, 0], [34, 96, 0], [20, 128, 0]]][kind];
  let from = 0;
  for (const [wide, to] of blocks) {
    const h = wide / 2, floors = Math.round((to - from) / 4), bays = Math.round(wide / 3);
    for (let side = 0; side < 4; side++) {
      const c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side], at = (x: number, y: number, z: number): V => [x * c + z * s, y, -x * s + z * c];
      for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i += 2) {
        const x = -h + (i * wide) / bays, X = -h + (Math.min(bays, i + 2) * wide) / bays, y = from + f * 4, n = Math.floor(random() * 16);
        b.quad('glass', at(x, y + 0.9, h - 0.3), at(X, y + 0.9, h - 0.3), at(X, y + 4, h - 0.3), at(x, y + 4, h - 0.3), [n / 16 + 0.002, 0.05, (n + 1) / 16 - 0.002, 0.95], (f + kind) % ROWS);
        b.quad('stone', at(x, y, h), at(X, y, h), at(X, y + 0.9, h), at(x, y + 0.9, h), [0, 0, 0.2, 0.3]);
        if (level === 0) for (const e of [x, (x + X) / 2]) {
          b.quad('stone', at(e - 0.15, y + 0.9, h), at(e + 0.15, y + 0.9, h), at(e + 0.15, y + 4, h), at(e - 0.15, y + 4, h), [0, 0, 0.02, 1]);
          b.quad('stone', at(e + 0.15, y + 0.9, h), at(e + 0.15, y + 0.9, h - 0.3), at(e + 0.15, y + 4, h - 0.3), at(e + 0.15, y + 4, h), [0, 0, 0.02, 1]);
          b.quad('stone', at(e - 0.15, y + 0.9, h - 0.3), at(e - 0.15, y + 0.9, h), at(e - 0.15, y + 4, h), at(e - 0.15, y + 4, h - 0.3), [0, 0, 0.02, 1]);
        }
      }
    }
    b.box('stone', [0, to + 0.5, 0], [wide + 0.4, 1, wide + 0.4], 0, true);
    from = to;
  }
  b.box('metal', [2, from + 5, 0], [0.5, 10, 0.5], 0, true);
  return b.done();
}

const lathe = (points: number[][], around: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), around);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A car along -Z, 4.4 m long. The body is one skin over 97 cross sections, cut out over the wheels. */
export function car(level: number): Parts {
  const b = new Builder(), along = [96, 30, 12][level], around = [26, 9, 4][level], ring = [40, 14, 7][level];
  const axles = [-1.32, 1.3], RADIUS = 0.335, ARCH = 0.4;
  const half = (z: number) => 0.9 * (1 - 0.2 * smooth(-1.5, -2.2, z) - 0.1 * smooth(1.6, 2.2, z));
  const belt = (z: number) => 0.9 - 0.27 * smooth(-0.7, -2.2, z) + 0.05 * smooth(0.6, 1.9, z) - 0.06 * smooth(1.95, 2.2, z);
  const sill = (z: number) => {
    let y = 0.2 + 0.1 * smooth(1.7, 2.2, z) + 0.03 * smooth(-1.9, -2.2, z);
    for (const a of axles) if (Math.abs(z - a) < ARCH) y = Math.max(y, RADIUS + Math.sqrt(ARCH * ARCH - (z - a) ** 2));
    return y;
  };
  // Stations stand closer together at the arches, or the circle becomes a polygon.
  const stations = Array.from({ length: along + 1 }, (_, i) => -2.2 + (4.4 * i) / along);
  const skin = (from: number[], across: number, closed: boolean, point: (z: number, t: number) => V, surface: (z: number, t: number) => string) => {
    const g = new THREE.BufferGeometry(), p: number[] = [], order = new Map<string, number[]>(), wide = across + 1;
    // A closed skin goes on over both ends: rings that shrink towards the middle, 7 cm further out.
    if (closed) from = [-2.27, -2.265, -2.24, ...from, 2.24, 2.265, 2.27];
    for (const z of from) for (let j = 0; j <= across; j++) {
      const over = Math.max(0, Math.abs(z) - 2.2) / 0.07, [x, y] = point(Math.max(-2.2, Math.min(2.2, z)), j / across), shrink = closed ? 1 - (over > 0.99 ? 1 : over > 0.9 ? 0.16 : over > 0.5 ? 0.05 : 0) : 1;
      p.push(x * shrink, 0.6 + (y - 0.6) * shrink, z);
    }
    const all: number[] = [];
    for (let i = 0; i < from.length - 1; i++) for (let j = 0; j < across; j++) {
      const a = i * wide + j, name = surface((from[i] + from[i + 1]) / 2, (j + 0.5) / across), six = [a, a + wide, a + 1, a + 1, a + wide, a + wide + 1];
      all.push(...six); if (!order.has(name)) order.set(name, []); order.get(name)!.push(...six);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(all); g.computeVertexNormals();
    // Paint shows its seams by the place on the car, so its picture coordinates are metres along and up.
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.length / 3 }, (_, k) => [p[k * 3 + 2], p[k * 3 + 1] * ROWS]).flat(), 2));
    for (const [name, index] of order) b.put(name, compact(g, index));
  };
  // From the left sill over the hood to the right sill. t is 0 to 1 across.
  skin(stations, around, true, (z, t) => {
    const w = half(z), y0 = sill(z), y1 = belt(z), side = t < 0.5 ? -1 : 1, k = Math.abs(t - 0.5) * 2; // 1 at the sill, 0 in the middle
    if (k > 0.42) { // the side: bulges at the height of the hubs
      const up = (1 - k) / 0.58, y = y0 + (y1 - y0) * up, out = 1 - 0.09 * Math.max(0, (y - 0.55) / 0.4) ** 2 - 0.05 * Math.max(0, (0.5 - y) / 0.3) ** 2 + 0.018 * Math.exp(-(((y - 0.72) / 0.03) ** 2));
      return [side * w * out, y, z];
    }
    const s = k / 0.42;
    return [side * w * 0.91 * (1 - (1 - s) ** 1.05), y1 + 0.045 * (1 - s ** 3) + 0.018 * Math.exp(-(((s - 0.62) / 0.12) ** 2)) * smooth(-0.6, -1, z), z];
  }, (z, t) => (Math.abs(t - 0.5) > (z > 2.2 ? 0.4 : z < -2.2 ? 0.45 : 0.475) ? 'rubber' : 'paint'));
  // The cabin sits on it. Glass and paint are the same skin.
  const HOOD = -0.85, DECK = 1.62, top = (z: number) => 0.47 * smooth(HOOD - 0.12, 0.12, z) * (1 - smooth(0.55, DECK + 0.2, z) ** 1.15);
  skin(stations.filter((z) => z >= HOOD - 0.1 && z <= DECK + 0.1), around, false, (z, t) => {
    const side = t < 0.5 ? -1 : 1, k = Math.abs(t - 0.5) * 2, h = top(z), low = belt(z) - 0.02, w = half(z) * 0.88;
    const up = k > 0.5 ? (1 - k) / 0.5 : 1, lean = w * (1 - 0.23 * up * (h / 0.47));
    return k > 0.5 ? [side * lean, low + h * up * 0.93, z] : [side * w * (1 - 0.23 * (h / 0.47)) * Math.sin((k / 0.5) * Math.PI / 2) ** 0.9, low + h * (0.93 + 0.07 * Math.cos((k / 0.5) * Math.PI / 2)), z];
  }, (z, t) => {
    const k = Math.abs(t - 0.5) * 2;
    if (k > 0.94) return 'rubber';
    if (k > 0.58) return z > -0.42 && z < 1.12 && Math.abs(z - 0.38) > 0.045 && k < 0.92 ? 'pane' : 'paint';
    return (z < -0.06 || z > 0.78) && k < 0.46 ? 'pane' : 'paint';
  });
  // Both ends, the lamps, the plate and the pipes.
  b.box('rubber', [0, 0.3, 0], [1.5, 0.22, 3.9], 0, true); b.box('rubber', [0, 0.36, 2.2], [1.3, 0.2, 0.2], 0, true); b.box('rubber', [0, 0.4, -2.22], [1.1, 0.16, 0.12], 0, true);
  for (const s of [-1, 1]) {
    b.box('head', [s * 0.5, 0.57, -2.22], [0.3, 0.06, 0.12], 0, true);
    // Each lamp is a slim bar with a hook at the outer end, set into a dark frame.
    b.box('pane', [s * 0.5, 0.735, 2.235], [0.52, 0.16, 0.07], 0, true); b.box('tail', [s * 0.5, 0.785, 2.255], [0.46, 0.028, 0.05], 0, true); b.box('tail', [s * 0.72, 0.735, 2.25], [0.03, 0.1, 0.05], 0, true);
    if (level < 2) {
      b.box('tail', [s * 0.62, 0.685, 2.255], [0.2, 0.02, 0.05], 0, true);
      b.put('chrome', new THREE.CylinderGeometry(0.045, 0.045, 0.14, ring, 1, true).rotateX(Math.PI / 2).translate(s * 0.5, 0.29, 2.27)); b.put('rubber', new THREE.CircleGeometry(0.043, ring).translate(s * 0.5, 0.29, 2.3));
      b.put('paint', new THREE.SphereGeometry(0.1, ring, ring >> 1).scale(1.05, 0.7, 0.8).translate(s * 0.94, 0.95, -0.42)); b.box('rubber', [s * 0.86, 0.91, -0.42], [0.12, 0.03, 0.06]);
      b.box('chrome', [s * 0.885, 0.78, 0.5], [0.02, 0.025, 0.16], 0, true);
    }
  }
  if (level < 2) {
    b.box('pane', [0, 0.785, 2.25], [0.5, 0.05, 0.05], 0, true); b.box('tail', [0, 0.785, 2.262], [0.5, 0.014, 0.05], 0, true); b.box('plate', [0, 0.6, 2.275], [0.44, 0.1, 0.02], 0, true); b.box('rubber', [0, 0.6, 2.268], [0.5, 0.15, 0.02], 0, true);
    b.box('paint', [0, 0.99, 2.06], [1.3, 0.025, 0.2], 0, true); for (const s of [-1, 1]) b.box('rubber', [s * 0.5, 0.93, 2.02], [0.04, 0.1, 0.12]);
    for (const s of [-0.45, -0.15, 0.15, 0.45]) b.box('rubber', [s, 0.27, 2.28], [0.02, 0.12, 0.16], 0, true);
  }
  for (const z of axles) for (const s of [-1, 1]) {
    const tyre = lathe([[0.215, -0.1], [0.3, -0.112], [0.328, -0.085], [RADIUS, -0.04], [RADIUS, 0.04], [0.328, 0.085], [0.3, 0.112], [0.215, 0.1]], ring).rotateZ(Math.PI / 2);
    b.put('rubber', tyre.translate(s * 0.79, RADIUS, z));
    b.put('rubber', new THREE.CylinderGeometry(0.22, 0.22, 0.05, ring).rotateZ(Math.PI / 2).translate(s * 0.77, RADIUS, z));
    if (level === 2) { b.put('chrome', new THREE.CylinderGeometry(0.17, 0.17, 0.02, ring).rotateZ(Math.PI / 2).translate(s * 0.88, RADIUS, z)); continue; }
    b.put('chrome', new THREE.TorusGeometry(0.222, 0.016, level ? 4 : 10, ring).rotateY(Math.PI / 2).translate(s * 0.885, RADIUS, z));
    b.put('chrome', new THREE.CylinderGeometry(0.045, 0.055, 0.05, ring).rotateZ(Math.PI / 2).translate(s * 0.875, RADIUS, z));
    for (let k = 0; k < 10; k++) b.put('chrome', new THREE.BoxGeometry(0.03, 0.2, 0.028, 1, level ? 1 : 8, 1).translate(0, 0.12, 0).rotateX((Math.floor(k / 2) / 5) * Math.PI * 2 + (k % 2 ? 0.13 : -0.13)).translate(s * 0.87, RADIUS, z));
  }
  b.quad('shade', [-1.35, 0.03, 2.7], [1.35, 0.03, 2.7], [1.35, 0.03, -2.7], [-1.35, 0.03, -2.7]);
  return b.done();
}
/** Only the corners that these triangles use. */
function compact(g: THREE.BufferGeometry, index: number[]): THREE.BufferGeometry {
  const seen = new Map<number, number>(), order = index.map((k) => { if (!seen.has(k)) seen.set(k, seen.size); return seen.get(k)!; }), out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, new THREE.Float32BufferAttribute([...seen.keys()].flatMap((k) => Array.from({ length: a.itemSize }, (_, c) => a.getComponent(k, c))), a.itemSize));
  return out.setIndex(order);
}

function lamp(level: number): Parts {
  const b = new Builder(), ring = [28, 10, 5][level];
  b.put('iron', lathe([[0.19, 0], [0.19, 0.12], [0.14, 0.16], [0.13, 0.9], [0.09, 1], [0.085, 1.1], [0.055, 7.5], [0.05, 8]], ring));
  const arm = new THREE.CatmullRomCurve3([[0, 7.6, 0], [0, 8.1, 0.25], [0, 8.25, 1], [0, 8.12, 2.05]].map((p) => new THREE.Vector3(...p)));
  b.put('iron', new THREE.TubeGeometry(arm, [32, 10, 4][level], 0.04, [12, 6, 3][level]));
  b.box('iron', [0, 8.14, 2.3], [0.3, 0.12, 0.85], 0, true);
  b.quad('bulb', [-0.11, 8.075, 1.98], [0.11, 8.075, 1.98], [0.11, 8.075, 2.62], [-0.11, 8.075, 2.62]);
  b.quad('bulb', [-0.11, 8.075, 2.62], [0.11, 8.075, 2.62], [0.11, 8.075, 1.98], [-0.11, 8.075, 1.98]);
  if (level < 2) b.box('iron', [0, 0.75, 0.13], [0.12, 0.35, 0.04]);
  b.quad('shade', [-0.6, 0.02, 0.6], [0.6, 0.02, 0.6], [0.6, 0.02, -0.6], [-0.6, 0.02, -0.6]);
  return b.done();
}
/** A trash can with 36 real slats. Six thousand triangles in the first level, as a shop for models sells it. */
function can(level: number): Parts {
  const b = new Builder(), ring = [48, 16, 7][level], slats = [36, 18, 0][level];
  b.put('iron', lathe([[0, 0.04], [0.24, 0.04], [0.24, 0.1], [0.23, 0.1], [0.23, 0.9]], ring));
  b.put('iron', new THREE.TorusGeometry(0.3, 0.025, level ? 5 : 12, ring).rotateX(Math.PI / 2).translate(0, 0.93, 0));
  b.put('iron', new THREE.TorusGeometry(0.27, 0.018, level ? 4 : 10, ring).rotateX(Math.PI / 2).translate(0, 0.12, 0));
  for (let k = 0; k < slats; k++) b.put('iron', new THREE.BoxGeometry(0.03, 0.82, 0.012, 1, level ? 1 : 8, 1).translate(0, 0.52, 0.285).rotateY((k / slats) * Math.PI * 2));
  b.put('iron', lathe([[0.33, 1.02], [0.33, 1.05], [0.25, 1.13], [0.1, 1.17], [0, 1.18]], ring));
  for (const s of [-1, 1]) b.box('iron', [s * 0.27, 0.98, 0], [0.02, 0.12, 0.05]);
  b.quad('shade', [-0.6, 0.02, 0.6], [0.6, 0.02, 0.6], [0.6, 0.02, -0.6], [-0.6, 0.02, -0.6]);
  return b.done();
}
function hydrant(level: number): Parts {
  const b = new Builder(), ring = [32, 12, 6][level];
  b.put('iron', lathe([[0.17, 0], [0.17, 0.06], [0.11, 0.08], [0.11, 0.5], [0.15, 0.52], [0.15, 0.56], [0.13, 0.6], [0.11, 0.69], [0.05, 0.75], [0.04, 0.8], [0, 0.81]], ring));
  if (level < 2) for (const [turn, r] of [[0, 0.075], [Math.PI / 2, 0.055], [-Math.PI / 2, 0.055]]) b.put('iron', lathe([[r * 0.8, 0], [r * 0.8, 0.09], [r, 0.09], [r, 0.14], [0.02, 0.15], [0.02, 0.18], [0, 0.18]], ring).rotateX(Math.PI / 2).translate(0, 0.38, 0.08).rotateY(turn));
  b.quad('shade', [-0.4, 0.02, 0.4], [0.4, 0.02, 0.4], [0.4, 0.02, -0.4], [-0.4, 0.02, -0.4]);
  return b.done();
}
function bench(level: number): Parts {
  const b = new Builder();
  if (level === 2) { b.box('iron', [0, 0.42, 0], [1.7, 0.05, 0.42], 0, true); b.box('iron', [0, 0.72, -0.24], [1.7, 0.34, 0.04], 0, true); } else {
    for (let k = 0; k < 5; k++) b.box('iron', [0, 0.43, 0.18 - k * 0.095], [1.7, 0.035, 0.075], 0, true);
    for (let k = 0; k < 4; k++) b.box('iron', [0, 0.54 + k * 0.1, -0.24 - k * 0.018], [1.7, 0.075, 0.03], 0, true);
  }
  for (const s of [-1, 1]) for (const z of [0.16, -0.2]) b.box('iron', [s * 0.7, 0.21, z], [0.06, 0.42, 0.06], 0, true);
  b.quad('shade', [-1.1, 0.02, 0.5], [1.1, 0.02, 0.5], [1.1, 0.02, -0.5], [-1.1, 0.02, -0.5]);
  return b.done();
}

export const THINGS: Record<string, (level: number) => Parts> = { car, lamp, can, hydrant, bench, ...Object.fromEntries([0, 1, 2, 3].map((k) => [`tower${k}`, (level: number) => tower(k, level)])) };
export const triangles = (parts: Parts) => Object.values(parts).reduce((sum, g) => sum + g.index!.count / 3, 0);
