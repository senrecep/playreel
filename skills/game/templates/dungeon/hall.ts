// The hall: walls of single stones, a floor with cracks, pillars, arches and moss. Everything is made by code when the page starts.
// The measures are in plan.ts. `?off=` takes a technique away: displace, noise, moss, cracks, wet.
import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, color, float, mix, normalWorldGeometry, positionWorld, select, texture, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { off } from './look.ts';
import { open as holes } from './moon.ts';
import { BAY, BEHIND, courses, dice, PILLAR, RING, ROOF, SPRING, WALL } from './plan.ts';

const on = (name: string) => !off.has(name);
const { clamp, lerp, smoothstep } = THREE.MathUtils;

// ---------------------------------------------------------------- pictures made by code

/** Noise that repeats without a seam after `n` cells, 0..1. */
function lump(u: number, v: number, n: number, seed: number): number {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
  const at = (c: number, d: number) => dice(((c % n) + n) % n, ((d % n) + n) % n, seed);
  return lerp(lerp(at(i, j), at(i + 1, j), p), lerp(at(i, j + 1), at(i + 1, j + 1), p), q);
}
/** A picture that repeats, from two numbers per place. R: height, G and B: its slope, A: the second number. */
function tileOf(size: number, steep: number, f: (u: number, v: number) => [number, number]): THREE.DataTexture {
  const h = new Float32Array(size * size), data = new Uint8Array(size * size * 4), byte = (v: number) => clamp(v * 255, 0, 255);
  for (let k = 0; k < h.length; k++) { const [a, b] = f((k % size) / size, Math.floor(k / size) / size); h[k] = a; data[k * 4] = byte(a); data[k * 4 + 3] = byte(b); }
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) {
    data[k * 4 + 1] = byte(0.5 + (h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)]) * steep);
    data[k * 4 + 2] = byte(0.5 + (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * steep);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** Hewn stone: lumps, and pits where the finer noise is low. The second number is large soft patches: damp, dust, soot. */
export const roughTile = () => tileOf(512, 2.6, (u, v) => {
  let h = 0;
  for (let n = 5, size = 0.5, s = 1; n < 200; n = n * 2 + 1, size *= 0.6, s++) h += lump(u, v, n, s) * size;
  h /= 1.22;
  const pit = smoothstep(lump(u, v, 61, 20), 0.78, 1) * 0.22;
  return [h - pit, lump(u, v, 4, 30) * 0.55 + lump(u, v, 9, 31) * 0.3 + lump(u, v, 21, 32) * 0.15];
});
/** Metres that the picture of the floor covers. */
const SLAB = 4;
/** The floor: slabs in courses, worn at their edges, some of them cracked. The second number is the shade of each slab, and 0 in a joint or a crack. */
const slabTile = () => {
  const rows = [0, 0.22, 0.47, 0.68, 1], cols = rows.map((_, r) => { const a = [0]; for (let x = dice(r, 5) * 0.2 + 0.12; x < 0.9; x += 0.2 + dice(r, Math.round(x * 99)) * 0.16) a.push(x); return a; });
  // A crack is a walk of short lines that sometimes forks.
  const cracks: [number, number, number, number, number][] = [];
  const crack = (x: number, y: number, a: number, long: number, wide: number, seed: number) => {
    for (let i = 0; i < long; i++) {
      a += (dice(seed, i, 1) - 0.5) * 1.1;
      const bx = x + Math.cos(a) * 0.017, by = y + Math.sin(a) * 0.017;
      cracks.push([x, y, bx, by, wide * (1 - (i / long) * 0.7)]);
      if (dice(seed, i, 2) < 0.1 && wide > 0.0011) crack(x, y, a + (dice(seed, i, 3) < 0.5 ? 0.9 : -0.9), long * 0.5, wide * 0.65, seed * 7 + i);
      x = bx; y = by;
    }
  };
  for (let i = 0; i < 9; i++) crack(dice(i, 1, 9), dice(i, 2, 9), dice(i, 3, 9) * 6.28, 12 + dice(i, 4, 9) * 24, 0.0019, i + 50);
  const N = 1024, split = new Float32Array(N * N).fill(1);
  for (const [ax, ay, bx, by, wide] of cracks) {
    const reach = 0.007, dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy;
    for (let y = Math.floor((Math.min(ay, by) - reach) * N); y <= (Math.max(ay, by) + reach) * N; y++) for (let x = Math.floor((Math.min(ax, bx) - reach) * N); x <= (Math.max(ax, bx) + reach) * N; x++) {
      const px = x / N - ax, py = y / N - ay, t = clamp((px * dx + py * dy) / d2, 0, 1), k = ((y % N) + N) % N * N + ((x % N) + N) % N;
      split[k] = Math.min(split[k], smoothstep(Math.hypot(px - dx * t, py - dy * t), wide * 0.35, wide * 1.5));
    }
  }
  return tileOf(N, 5, (u, v) => {
    const bend = (lump(u, v, 23, 40) - 0.5) * 0.008, y = v + bend, r = Math.max(0, rows.findIndex((a) => a > y) - 1), a = cols[r], x = (u + dice(r, 6) + (lump(u, v, 23, 41) - 0.5) * 0.008 + 1) % 1; // each course begins somewhere else, or one joint runs down the whole hall
    let c = a.length - 1; while (c > 0 && a[c] > x) c--;
    const right = c === a.length - 1 ? 1 : a[c + 1], edge = Math.min(x - a[c], right - x, y - rows[r], rows[r + 1] - y);
    const joint = smoothstep(edge, 0.001, 0.0075), own = dice(r, c, 77), wear = lump(u, v, 6, 42) * 0.25 + lump(u, v, 33, 43) * 0.1 + lump(u, v, 90, 44) * 0.05, open = split[Math.round(v * N) % N * N + Math.round(u * N) % N];
    return [(0.45 + wear + own * 0.12) * joint * (0.45 + 0.55 * open), (0.35 + own * 0.6) * Math.min(joint, open)];
  });
};

// ---------------------------------------------------------------- stones

/** Collects blocks of stone into one mesh. */
class Mason {
  pos: number[] = []; normal: number[] = []; tone: number[] = []; index: number[] = [];
  /** A block with worn edges. `frame` puts it into the hall, `w`, `h` and `d` are its measures there, and `back` leaves out the side nobody sees. */
  block(frame: THREE.Matrix4, w: number, h: number, d: number, tone: number, back = true, round = 0.028): void {
    const half = [w / 2, h / 2, d / 2], r = Math.min(round, w / 4, h / 4, d / 4), p = new THREE.Vector3(), n = new THREE.Vector3(), seed = Math.round(tone * 1e6);
    const lines = half.map((a, i) => (i < 2 && a > 0.16 ? [-a, -a + r, -a / 3, a / 3, a - r, a] : [-a, -a + r, a - r, a]));
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      if (!back && axis === 2 && side < 0) continue;
      const u = (axis + 1) % 3, v = (axis + 2) % 3, start = this.pos.length / 3, q = [0, 0, 0];
      lines[u].forEach((a, i) => lines[v].forEach((b, j) => {
        q[axis] = side * half[axis]; q[u] = a; q[v] = b;
        const inner = q.map((c, k) => clamp(c, -half[k] + r, half[k] - r));
        n.set(q[0] - inner[0], q[1] - inner[1], q[2] - inner[2]).normalize();
        // Worn: a corner loses more than an edge, an edge more than a face.
        const corner = q.reduce((sum, c, k) => sum + (Math.abs(c) > half[k] - r * 1.01 ? 1 : 0), 0), spot = [0, 1, 2].map((k) => Math.round(q[k] * 50) + k * 777);
        const lost = (dice(spot[0] + seed, spot[1], spot[2]) ** 2) * [0, 0.02, 0.035, 0.05][corner] * (r / 0.028);
        p.set(inner[0], inner[1], inner[2]).addScaledVector(n, r - lost).applyMatrix4(frame);
        this.pos.push(p.x, p.y, p.z);
        n.set(n.x + (dice(seed, spot[0], spot[1]) - 0.5) * 0.16, n.y + (dice(seed, spot[1], spot[2]) - 0.5) * 0.16, n.z + (dice(seed, spot[2], spot[0]) - 0.5) * 0.16).transformDirection(frame);
        this.normal.push(n.x, n.y, n.z); this.tone.push(tone);
        if (i && j) { const k = start + i * lines[v].length + j, l = lines[v].length; this.index.push(...(side > 0 ? [k - l - 1, k - 1, k, k - l - 1, k, k - l] : [k - l - 1, k, k - 1, k - l - 1, k - l, k])); }
      }));
    }
  }
  make(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(this.tone, 1)); g.setIndex(this.index);
    return g;
  }
}
const ONE = new THREE.Vector3(1, 1, 1);
const frame = (x: number, y: number, z: number, turn = 0, tip = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tip, 'YXZ')), ONE);

/** An arch of wedge stones. `turn` 0 spans along X, a quarter turn along Z. */
function arch(m: Mason, x: number, z: number, radius: number, deep: number, thick: number, turn: number, seed: number): void {
  const count = Math.round((Math.PI * radius) / 0.42) | 1, spin = new THREE.Matrix4().makeRotationY(turn);
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI, key = i === count >> 1, out = radius + thick / 2 + (key ? 0.04 : (dice(seed, i) - 0.5) * 0.035);
    const f = frame(Math.cos(a) * out, SPRING + Math.sin(a) * out, 0, 0, a - Math.PI / 2).premultiply(spin).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
    m.block(f, (Math.PI * (radius + thick / 2)) / count - 0.012, thick + (key ? 0.08 : 0), deep + (dice(seed, i, 3) - 0.5) * 0.04, dice(seed, i, 7));
  }
}

/** Middle of the side aisle. */
const AISLE = (PILLAR + WALL) / 2 + 0.15;
/** The vault over one bay: two half barrels that go through each other, one along the hall and one across. It starts on the backs of the arches, so wall, arch and roof close without a gap.
 *  The stones are drawn, not built: `course` holds metres across the courses and metres along them, and the material makes joints of these. */
function vault(): THREE.BufferGeometry {
  const pos: number[] = [], normal: number[] = [], course: number[] = [], index: number[] = [], N = 36, long = BAY / 2 - 0.25;
  for (const [x0, wide] of [[0, PILLAR - 0.3], [AISLE, 2.1], [-AISLE, 2.1]]) {
    const start = pos.length / 3;
    // Along the hall and across it, by the angle of the barrel, because near the pillars it stands almost upright.
    const point = (i: number, j: number) => {
      const a = (i / N) * Math.PI, b = (j / N) * Math.PI, x = -Math.cos(a) * wide, z = Math.cos(b) * long, p = Math.sin(a) * wide, q = Math.sin(b) * long, h = Math.max(0.12 - Math.abs(p - q), 0) / 0.12;
      return { x, z, y: Math.max(p, q) + h * h * 0.03, across: p < q, a: a * wide, b: b * long };
    };
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const p = point(i, j), d = p.across ? new THREE.Vector3(0, -p.y, -p.z) : new THREE.Vector3(-p.x, -p.y, 0);
      d.normalize(); pos.push(x0 + p.x, SPRING + p.y, p.z - BAY / 2); normal.push(d.x, d.y, d.z); course.push(...(p.across ? [p.b, p.x + 40] : [p.a, p.z]));
      if (i && j) { const k = start + i * (N + 1) + j, l = N + 1; index.push(k - l - 1, k, k - 1, k - l - 1, k - l, k); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('course', new THREE.Float32BufferAttribute(course, 2)); g.setIndex(index);
  return g;
}

/** The stones of one bay, z from 0 to -BAY. `flat` draws the same wall as a board, to show what the stones are worth. */
function bay(k: number, flat: boolean): THREE.BufferGeometry {
  const m = new Mason();
  for (const side of [-1, 1]) {
    if (!flat) for (const s of courses(BAY, ROOF, k * 2 + (side > 0 ? 1 : 0) + 11)) {
      // The front of the stone looks into the hall: its z axis is turned to -side X.
      m.block(frame(side * (WALL + 0.12 - s.out), s.y, -s.x, (-side * Math.PI) / 2), s.w - 0.014, s.h - 0.014, 0.24, s.tone, false);
    }
    // A pier on the wall between two bays. The courses of two bays do not know of each other, and it stands over the seam.
    if (!flat) for (let y = 0, i = 0; y < ROOF - 0.05; i++) {
      const h = Math.min(0.4 + dice(k, side, i + 120) * 0.16, ROOF - y);
      m.block(frame(side * (WALL + 0.02), y + h / 2, 0), 0.5 + dice(k, side, i + 140) * 0.05, h - 0.012, 0.66 + (i % 2) * 0.2 + dice(k, side, i + 160) * 0.05, dice(k, side, i + 180));
      y += h;
    }
    // A pillar: a foot, rough blocks laid crosswise, a head.
    const x = side * PILLAR;
    m.block(frame(x, 0.11, 0), 1.24, 0.3, 1.24, dice(k, side, 1), true, 0.05);
    m.block(frame(x, 0.33, 0, 0.01), 1.08, 0.18, 1.08, dice(k, side, 2), true, 0.05);
    m.block(frame(x, SPRING / 2, 0), 0.72, SPRING - 0.5, 0.72, 0); // the core, or a torch behind the pillar shines through its joints
    for (let y = 0.42, i = 0; y < SPRING - 0.31; i++) {
      const h = Math.min(0.34 + dice(k, side, i + 20) * 0.14, SPRING - 0.3 - y), wide = 0.86, cut = 0.32 + dice(k, side, i + 40) * 0.22, turn = (i % 2 ? Math.PI / 2 : 0) + (dice(k, side, i + 60) - 0.5) * 0.035;
      for (const half of [0, 1]) {
        const w = wide * (half ? 1 - cut : cut), c = half ? cut * wide + w / 2 - wide / 2 : w / 2 - wide / 2;
        m.block(frame(x + Math.cos(turn) * c, y + h / 2, -Math.sin(turn) * c, turn), w - 0.012, h - 0.012, wide - dice(k, i, half) * 0.03, dice(k + 9, side * 5 + half, i));
      }
      y += h;
    }
    m.block(frame(x, SPRING - 0.21, 0), 1.0, 0.17, 1.0, dice(k, side, 3), true, 0.04);
    m.block(frame(x, SPRING - 0.06, 0), 1.18, 0.15, 1.18, dice(k, side, 4), true, 0.04);
    // The arch to the next pillar and the wall above it, up to the roof.
    const radius = BAY / 2 - 0.45;
    arch(m, x, -BAY / 2, radius, 0.7, 0.42, Math.PI / 2, k * 3 + side);
    arch(m, side * AISLE, 0, 1.75, 0.6, 0.36, 0, k * 7 + side); // and one from the pillar to the wall
  }
  arch(m, 0, 0, PILLAR - 0.5, 0.66, 0.4, 0, k + 70); // the arch over the nave
  // What fell down: stones along the walls and around the feet of the pillars.
  for (let i = 0; i < 26; i++) {
    const side = dice(k, i, 90) < 0.5 ? -1 : 1, wall = dice(k, i, 91) < 0.6, size = 0.05 + 0.24 * dice(k, i, 92) ** 3, a = dice(k, i, 93) * 6.28;
    const x = wall ? side * (WALL - 0.18 - 0.5 * dice(k, i, 94) ** 2) : side * PILLAR + Math.cos(a) * (0.72 + 0.35 * dice(k, i, 95)), z = wall ? -dice(k, i, 96) * BAY : Math.sin(a) * (0.72 + 0.35 * dice(k, i, 95));
    const f = new THREE.Matrix4().compose(new THREE.Vector3(x, size * 0.36, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((dice(k, i, 97) - 0.5) * 0.9, a, (dice(k, i, 98) - 0.5) * 0.9)), ONE);
    m.block(f, size * 1.5, size, size * 1.1, dice(k, i, 99), true, size * 0.2);
  }
  return m.make();
}

export interface Hall { follow(s: number): void; rough: THREE.DataTexture; stone: THREE.MeshStandardNodeMaterial }
export function buildHall(scene: THREE.Scene): Hall {
  const rough = roughTile(), slabs = slabTile();
  const p = positionWorld, n = normalWorldGeometry as any;
  // One plane per point, the one it faces most. A picture laid on from one side only would be pulled into stripes on the other two.
  const flatOn = n.y.abs().greaterThan(0.62), sideOn = n.x.abs().greaterThan(n.z.abs());
  const at = select(flatOn, p.xz, select(sideOn, p.zy, p.xy)) as any;
  const U = select(flatOn, vec3(1, 0, 0), select(sideOn, vec3(0, 0, 1), vec3(1, 0, 0))) as any, V = select(flatOn, vec3(0, 0, 1), vec3(0, 1, 0)) as any;
  const read = (size: number, shift = 0) => texture(rough, at.div(size).add(shift)) as any, slope = (t: any) => t.gb.sub(0.5) as any;
  /** Where it is damp: large patches that go through floor and walls alike, wettest near the ground, and in runs below a leak. */
  const patch = texture(rough, vec2(p.x.add(p.y.mul(0.35)), p.z.add(p.y.mul(0.2))).div(17)).a as any;
  const leak = texture(rough, vec2(p.z.mul(0.21).add(p.x.mul(0.13)), p.y.mul(0.012))).a.smoothstep(0.56, 0.7) as any;
  const damp = patch.smoothstep(0.4, 0.62).mul(p.y.smoothstep(0, 3.2).oneMinus().mul(0.75).add(0.25)).max(leak.mul(p.y.smoothstep(0.5, 5.5).oneMinus()).mul(0.8)).toVar() as any;
  const tint = (dark: number, light: number, t: any) => mix(color(dark), color(light), t) as any;
  /** Moss grows where three things meet: damp, a face that looks up, and a hold for its roots. On a dry or upright stone there is none. */
  const moss = (facing: any, hold: any) => (on('moss') ? damp.mul(facing.y.smoothstep(0.12, 0.7).mul(0.9).add(p.y.smoothstep(0, 1.1).oneMinus().mul(0.34))).add(hold.mul(damp).mul(0.35)).add(read(0.9, 0.3).r.sub(0.5).mul(0.9)).smoothstep(0.42, 0.62) : float(0)) as any;
  const green = (t: any) => tint(0x1c2a0e, 0x66803a, t);
  const view = (v: any) => (cameraViewMatrix as any).transformDirection(v);

  const stone = new THREE.MeshStandardNodeMaterial();
  {
    const big = read(2.3).toVar(), small = read(0.55, 0.37).toVar(), tone = attribute<'float'>('tone', 'float') as any;
    const s = slope(big).mul(1.5).add(slope(small).mul(1.1)), bumped = on('noise') ? n.sub(U.mul(s.x)).sub(V.mul(s.y)).normalize() as any : n, m = moss(bumped, small.r.oneMinus()).toVar();
    const fuzz = slope(read(0.16)).mul(2.4), soft = bumped.sub(U.mul(fuzz.x)).sub(V.mul(fuzz.y)).normalize();
    const bare = on('noise') ? tint(0x35363a, 0x97958f, tone.mul(0.5).add(big.r.mul(0.55)).add(small.r.mul(0.35)).sub(0.2)).mul(big.a.mul(0.5).add(0.72)) : color(0x6a6864);
    // Soot above, dark where it is damp.
    const dark = on('wet') ? damp.mul(0.5).oneMinus() : float(1);
    stone.colorNode = mix((bare as any).mul(dark).mul(p.y.smoothstep(3.5, 6.5).oneMinus().mul(0.5).add(0.5)), green(small.r.mul(1.3).sub(0.2)), m);
    stone.normalNode = view((mix(bumped, soft, m) as any).normalize());
    stone.roughnessNode = mix(on('wet') ? float(0.9).sub(damp.mul(0.42)).sub(small.r.mul(damp).mul(0.2)) : float(0.9), float(0.97), m) as any;
  }
  const vaulted = new THREE.MeshStandardNodeMaterial({ shadowSide: THREE.DoubleSide });
  {
    const c = attribute<'vec2'>('course', 'vec2') as any, any = (v: any) => v.mul(12.9898).sin().mul(43758.5453).fract() as any;
    const row = c.x.div(0.34), r = row.floor().add(3).toVar(), along = c.y.div(any(r).mul(0.25).add(0.6)).add(any(r.add(7))).toVar(), own = any(r.mul(1.7).add(along.floor().mul(3.1)).add(p.z.div(BAY).floor().mod(RING).mul(5.3))).toVar();
    const edge = row.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(0.34).min(along.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(0.7)), big = read(1.7).toVar(), small = read(0.5, 0.2).toVar(), open = edge.add(small.r.sub(0.5).mul(0.012)).smoothstep(0.004, 0.02);
    const s = slope(big).mul(1.3).add(slope(small)).mul(on('noise') ? 1 : 0) as any, lean = vec3(any(own.add(1)), any(own.add(2)), any(own.add(3))).sub(0.5).mul(0.3); // no stone lies quite like the next one
    vaulted.colorNode = tint(0x35363a, 0x97958f, own.mul(0.45).add(big.r.mul(0.5)).add(small.r.mul(0.35)).sub(0.2)).mul(open.mul(0.8).add(0.2)).mul(p.y.smoothstep(3.5, 6.5).oneMinus().mul(0.4).add(0.6)).mul(on('wet') ? damp.mul(0.4).oneMinus() : float(1)) as any;
    vaulted.normalNode = view((n.add(lean).sub(U.mul(s.x)).sub(V.mul(s.y)) as any).normalize()); vaulted.roughnessNode = float(0.9);
    holes(vaulted, rough);
  }
  const paving = new THREE.MeshStandardNodeMaterial();
  {
    const t = texture(slabs, p.xz.div(SLAB)) as any, big = read(3.1).toVar(), small = read(0.6, 0.2).toVar();
    const open = (on('cracks') ? t.a.smoothstep(0.1, 0.32) : float(1)) as any;
    // Water stands in the low places of the damp patches, and there the surface is even.
    const pool = (on('wet') ? patch.add(big.r.mul(-0.32)).add(t.r.mul(-0.1)).smoothstep(0.31, 0.37) : float(0)).toVar() as any;
    const s = (on('cracks') ? slope(t).mul(2.6) : vec2(0)).add(slope(small).mul(0.7)) as any, up = vec3(0, 1, 0);
    const bumped = (mix(up.sub(vec3(s.x, 0, s.y)), up, pool.mul(0.96)) as any).normalize(), m = moss(up, open.oneMinus().mul(2.6)).mul(pool.oneMinus()).mul(p.x.abs().smoothstep(0.6, 3.4).mul(0.75).add(0.25)).toVar();
    const fuzz = slope(read(0.16)).mul(2.2);
    const bare = on('noise') ? tint(0x313133, 0x8b8880, t.a.mul(0.5).add(big.r.mul(0.5)).add(small.r.mul(0.3)).sub(0.15)) : color(0x5b5955);
    paving.colorNode = mix((bare as any).mul(open.mul(0.75).add(0.25)).mul(mix(float(1), float(0.42), damp.mul(0.6).max(pool))), green(small.r.mul(1.3).sub(0.2)), m);
    paving.normalNode = view((mix(bumped, up.sub(vec3(fuzz.x, 0, fuzz.y)).normalize(), m) as any).normalize());
    paving.roughnessNode = mix(mix(float(0.82).sub(damp.mul(0.3)).sub(small.r.mul(0.15)), float(0.06), pool), float(0.97), m) as any;
  }
  // Behind the joints of the walls: dark mortar.
  const mortar = new THREE.MeshStandardNodeMaterial({ roughness: 1, shadowSide: THREE.DoubleSide });
  mortar.colorNode = tint(0x14120f, 0x2c2823, read(0.8).r);

  const flat = !on('displace'), backing: THREE.BufferGeometry[] = [], plane = (w: number, h: number, x: number, y: number, z: number, rx: number, ry: number) =>
    new THREE.PlaneGeometry(w, h).rotateX(rx).rotateY(ry).translate(x, y, z);
  for (const side of [-1, 1]) {
    const board = plane(BAY, ROOF, side * (WALL + (flat ? 0 : 0.045)), ROOF / 2, -BAY / 2, 0, (-side * Math.PI) / 2);
    backing.push(board);
    for (const face of [-1, 1]) {
      const shape = new THREE.Shape([new THREE.Vector2(-BAY / 2, 0), new THREE.Vector2(-BAY / 2, ROOF - SPRING), new THREE.Vector2(BAY / 2, ROOF - SPRING), new THREE.Vector2(BAY / 2, 0)]);
      shape.holes.push(new THREE.Path().absarc(0, 0, BAY / 2 - 0.3, 0, Math.PI, false) as THREE.Path);
      backing.push(new THREE.ShapeGeometry(shape, 16).rotateY((face * Math.PI) / 2).translate(side * PILLAR + face * 0.27, SPRING, -BAY / 2));
    }
  }
  const behind = mergeGeometries(backing.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }))!;
  behind.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(behind.attributes.position.count).fill(0.4), 1));
  const roof = vault();
  const group = Array.from({ length: RING }, (_, k) => {
    const walls = new THREE.Mesh(bay(k, flat), stone), back = new THREE.Mesh(behind, flat ? stone : mortar), over = new THREE.Mesh(roof, vaulted), one = new THREE.Group();
    walls.castShadow = walls.receiveShadow = back.castShadow = back.receiveShadow = over.castShadow = over.receiveShadow = true;
    one.add(walls, back, over); scene.add(one);
    return one;
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL + 1, RING * BAY).rotateX(-Math.PI / 2), paving);
  floor.receiveShadow = true; scene.add(floor);

  // The ring ends somewhere. A black curtain stands there, or the eye sees a slit of nothing between floor and roof.
  const end = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL + 1, ROOF).translate(0, ROOF / 2, 0), new THREE.MeshBasicNodeMaterial({ color: 0x000000 }));
  scene.add(end);

  const follow = (s: number) => {
    const first = Math.floor(s / BAY) - BEHIND;
    for (let b = first; b < first + RING; b++) group[((b % RING) + RING) % RING].position.z = -b * BAY;
    floor.position.z = -(first + RING / 2) * BAY; end.position.z = -(first + RING) * BAY + 0.5;
  };
  follow(0);
  return { follow, rough, stone };
}
