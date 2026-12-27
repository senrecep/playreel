// A skeleton made by code: its shape, its bones and two clips, "walk" and "rise". To put a real model in its place, load a GLB file and hand its
// SkinnedMesh and its clips to `bake` in army.ts. It looks along +Z and stands on 0. The unit is the metre.
import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

type P = [number, number, number];
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** Name, parent and joint. +X is its left side. All bones stand unturned, so a turn around X bends a joint forwards or back. */
const JOINTS: [string, string, P][] = [
  ['hips', '', [0, 0.94, 0]], ['spine', 'hips', [0, 1.05, -0.02]], ['chest', 'spine', [0, 1.22, -0.03]], ['neck', 'chest', [0, 1.46, -0.02]], ['head', 'neck', [0, 1.55, 0]], ['jaw', 'head', [0, 1.585, 0.005]],
  ...(['L', 'R'] as const).flatMap((side): [string, string, P][] => {
    const m = side === 'L' ? 1 : -1;
    return [
      ['arm' + side, 'chest', [m * 0.18, 1.41, -0.02]], ['fore' + side, 'arm' + side, [m * 0.195, 1.12, -0.02]], ['hand' + side, 'fore' + side, [m * 0.205, 0.87, -0.01]],
      ['thigh' + side, 'hips', [m * 0.09, 0.91, 0]], ['shin' + side, 'thigh' + side, [m * 0.09, 0.49, 0]], ['foot' + side, 'shin' + side, [m * 0.09, 0.085, 0]],
    ];
  }),
];
const at = (name: string) => JOINTS.find((j) => j[0] === name)![2];
/** What a body can wear. Bit n of its number switches part n on. */
export const WEAR = { helmet: 1, shield: 2, sword: 3, spear: 4, cloth: 5, shoulder: 6, eyes: 7 } as const;

// ---------------------------------------------------------------- shapes

/** A closed skin around everything where `f` is below 0. `cell` is the size of its pieces: that makes the near and the far shape from one description. */
function skinOf(f: (x: number, y: number, z: number) => number, from: P, to: P, cell: number): THREE.BufferGeometry {
  const n = from.map((v, i) => Math.ceil((to[i] - v) / cell) + 1), id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k), field = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[id(i, j, k)] = f(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
  const pos: number[] = [], normal: number[] = [], index: number[] = [], point = new Int32Array(field.length).fill(-1), step = [1, n[0], n[0] * n[1]], e = cell * 0.3;
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let hits = 0, x = 0, y = 0, z = 0;
    for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
      if (c & (1 << axis)) continue;
      const a = [c & 1, (c >> 1) & 1, (c >> 2) & 1], va = field[id(i + a[0], j + a[1], k + a[2])], b = [...a]; b[axis] = 1;
      const vb = field[id(i + b[0], j + b[1], k + b[2])];
      if (va < 0 === vb < 0) continue;
      a[axis] = va / (va - vb); hits++; x += a[0]; y += a[1]; z += a[2];
    }
    if (!hits) continue;
    const p: P = [from[0] + (i + x / hits) * cell, from[1] + (j + y / hits) * cell, from[2] + (k + z / hits) * cell];
    point[id(i, j, k)] = pos.length / 3; pos.push(...p);
    normal.push(...new THREE.Vector3(f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)).normalize().toArray());
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let axis = 0; axis < 3; axis++) {
    const here = id(i, j, k), a = field[here] < 0, b = field[here + step[axis]] < 0;
    if (a === b) continue;
    const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3], q = [point[here], point[here - u], point[here - u - v], point[here - v]];
    if (q.includes(-1)) continue;
    index.push(...(a ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setIndex(index);
  return g;
}
/** Smooth union and smooth cut: `k` is how round the seam gets. */
const join = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const cut = (a: number, b: number, k: number) => -join(-a, b, k);
const egg = (x: number, y: number, z: number, c: P, r: P) => { const k = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * Math.min(...r); };
const bar = (x: number, y: number, z: number, a: P, b: P, r: number) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = [x - a[0], y - a[1], z - a[2]], t = clamp((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1);
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - r;
};

function skull(x0: number, y: number, z: number): number {
  const x = Math.abs(x0);
  let d = egg(x, y, z, [0, 1.662, -0.012], [0.071, 0.078, 0.09]);
  d = join(d, egg(x, y, z, [0, 1.612, 0.042], [0.05, 0.05, 0.045]), 0.035);
  d = join(d, bar(x, y, z, [0.028, 1.655, 0.074], [0.055, 1.645, 0.052], 0.011), 0.014);
  d = join(d, bar(x, y, z, [0.043, 1.604, 0.066], [0.066, 1.612, 0.012], 0.0095), 0.016);
  d = join(d, egg(x, y, z, [0, 1.574, 0.056], [0.029, 0.022, 0.027]), 0.014);
  d = cut(d, egg(x, y, z, [0.03, 1.629, 0.088], [0.0215, 0.0205, 0.034]), 0.007);
  d = cut(d, egg(x, y, z, [0.0045, 1.597, 0.096], [0.0095, 0.0165, 0.024]), 0.005);
  d = cut(d, egg(x, y, z, [0.093, 1.628, 0.036], [0.03, 0.03, 0.032]), 0.018);
  return cut(d, egg(x, y, z, [0, 1.555, 0.0], [0.04, 0.04, 0.05]), 0.012);
}
function jaw(x0: number, y: number, z: number): number {
  const x = Math.abs(x0);
  return join(join(bar(x, y, z, [0.058, 1.604, 0.004], [0.049, 1.553, 0.018], 0.0095), bar(x, y, z, [0.049, 1.553, 0.018], [0.018, 1.531, 0.07], 0.0105), 0.012), bar(x, y, z, [0, 1.529, 0.074], [0.018, 1.532, 0.07], 0.0125), 0.012);
}
function pelvis(x0: number, y: number, z: number): number {
  const x = Math.abs(x0);
  let d = egg(x, y, z, [0.082, 0.985, -0.012], [0.06, 0.075, 0.03]);
  d = join(d, bar(x, y, z, [0.055, 1.035, -0.05], [0.135, 1.02, 0.02], 0.012), 0.02);
  d = join(d, egg(x, y, z, [0, 0.98, -0.055], [0.045, 0.06, 0.022]), 0.03);
  d = join(d, bar(x, y, z, [0.085, 0.915, 0], [0.0, 0.9, 0.045], 0.014), 0.02);
  return cut(d, egg(x, y, z, [0.05, 0.9, 0.012], [0.017, 0.019, 0.05]), 0.01);
}

/** A round rod through `points`, one radius each. Bones, ribs, fingers and shafts are all this. */
function rod(points: P[], radii: number[], sides: number): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), v = points.map((p) => new THREE.Vector3(...p));
  v.forEach((p, i) => {
    up.subVectors(v[Math.min(v.length - 1, i + 1)], v[Math.max(0, i - 1)]).normalize();
    a.set(Math.abs(up.x) > 0.8 ? 0 : 1, 0, Math.abs(up.x) > 0.8 ? 1 : 0).cross(up).normalize(); b.crossVectors(up, a);
    for (let s = 0; s < sides; s++) {
      const t = (s / sides) * Math.PI * 2, r = Math.max(radii[i], 1e-4);
      pos.push(p.x + (a.x * Math.cos(t) + b.x * Math.sin(t)) * r, p.y + (a.y * Math.cos(t) + b.y * Math.sin(t)) * r, p.z + (a.z * Math.cos(t) + b.z * Math.sin(t)) * r);
      if (i) { const n = (s + 1) % sides, q = i * sides; index.push(q - sides + s, q - sides + n, q + s, q + s, q - sides + n, q + n); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** A long bone: thin in the middle, with a knob at both ends. */
function long(a: P, b: P, r: number, sides: number, rough: boolean): THREE.BufferGeometry {
  const shape = rough ? [[0, 0.6], [0.05, 1.9], [0.2, 1], [0.8, 1], [0.95, 1.8], [1, 0.6]] : [[-0.012, 0.1], [0.012, 1.7], [0.05, 2.1], [0.11, 1.35], [0.25, 1], [0.6, 0.95], [0.86, 1.25], [0.94, 2], [0.985, 1.6], [1.01, 0.1]];
  return rod(shape.map(([t]): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]), shape.map(([, k]) => k * r), sides);
}

/** `far` is the same body with a tenth of the triangles. */
export function skeletonShape(far = false): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], S = far ? 4 : 7;
  const add = (bone: string, g: THREE.BufferGeometry, part = 0) => {
    g.deleteAttribute('uv');
    if (!g.index) g = mergeVertices(g);
    const n = g.attributes.position.count, id = JOINTS.findIndex((j) => j[0] === bone);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, i) => (i % 4 ? 0 : id)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    all.push(g);
  };
  add('head', skinOf(skull, [-0.1, 1.52, -0.12], [0.1, 1.76, 0.11], far ? 0.021 : 0.01));
  add('jaw', skinOf(jaw, [-0.085, 1.495, -0.03], [0.085, 1.62, 0.1], far ? 0.02 : 0.0085));
  add('hips', skinOf(pelvis, [-0.17, 0.87, -0.1], [0.17, 1.09, 0.08], far ? 0.028 : 0.0125));
  if (!far) for (let i = -4; i < 4; i++) for (const up of [true, false]) {
    const a = (i + 0.5) * 0.3;
    add(up ? 'head' : 'jaw', new THREE.BoxGeometry(0.0072, 0.012, 0.005).rotateY(a).translate(Math.sin(a) * 0.027, up ? 1.5555 : 1.5445, 0.056 + Math.cos(a) * 0.026));
  }
  for (const m of [-1, 1]) add('head', new THREE.IcosahedronGeometry(0.0085, far ? 0 : 1).translate(m * 0.03, 1.628, 0.064), WEAR.eyes);
  // The spine is an S, and every vertebra has a thorn at the back.
  const back = (y: number) => -0.055 + 0.03 * Math.sin((y - 1.0) * 6.2);
  for (let i = 0, y = 1.03; y < 1.54; i++) {
    const h = lerp(0.036, 0.021, smoothstep(y, 1.1, 1.5)), r = lerp(0.024, 0.015, smoothstep(y, 1.05, 1.5)), z = back(y), bone = y < 1.13 ? 'spine' : y < 1.45 ? 'chest' : 'neck';
    if (!far || i % 2 === 0) add(bone, rod([[0, y, z], [0, y + 0.004, z], [0, y + h - 0.006, z], [0, y + h - 0.002, z]], [r * 0.7, r, r, r * 0.7], S));
    if (!far) add(bone, rod([[0, y + h / 2, z - r * 0.7], [0, y + h / 2 - 0.012, z - r - 0.028]], [0.007, 0.004], 4));
    y += far ? h * 0.98 : h;
  }
  // Ribs: from the spine around to the front, and down on the way.
  for (let i = 0; i < (far ? 5 : 10); i++) {
    const t = i / (far ? 5 : 10), y = 1.435 - t * 0.27, wide = 0.075 + 0.075 * Math.sin(Math.min(1, t * 1.25 + 0.18) * 1.9), deep = 0.062 + 0.05 * Math.sin(Math.min(1, t + 0.25) * 2), free = t > 0.72, steps = far ? 5 : 11;
    for (const m of [-1, 1]) {
      const path: P[] = [], r: number[] = [];
      for (let k = 0; k < steps; k++) {
        const u = k / (steps - 1), a = u * (free ? 1.9 : 2.75) + 0.12;
        path.push([m * Math.sin(a) * wide, y - 0.085 * u - 0.03 * Math.sin(u * 3.1), back(y) + deep * (1 - Math.cos(a)) - 0.018 * Math.sin(a)]);
        r.push(k === steps - 1 ? 0.003 : (far ? 0.0085 : 0.0068) * (1 - 0.25 * u));
      }
      add('chest', rod(path, r, far ? 3 : 5));
    }
  }
  add('chest', rod([[0, 1.41, 0.045], [0, 1.4, 0.052], [0, 1.33, 0.078], [0, 1.25, 0.09], [0, 1.215, 0.086]], [0.008, 0.021, 0.013, 0.012, 0.004], S).applyMatrix4(new THREE.Matrix4().makeScale(1.35, 1, 1)));
  for (const [side, m] of [['L', 1], ['R', -1]] as const) {
    const shoulder = at('arm' + side), elbow = at('fore' + side), wrist = at('hand' + side), hip = at('thigh' + side), knee = at('shin' + side), ankle = at('foot' + side);
    add('chest', rod([[m * 0.012, 1.412, 0.045], [m * 0.07, 1.43, 0.035], [m * 0.13, 1.437, 0.0], [m * 0.172, 1.436, -0.022]], [0.011, 0.0075, 0.008, 0.011], S));
    // The shoulder blade: a flat plate.
    add('chest', new THREE.SphereGeometry(1, far ? 5 : 9, far ? 3 : 6).scale(0.046, 0.075, 0.009).rotateZ(m * 0.3).rotateX(0.12).rotateY(m * 0.35).translate(m * 0.095, 1.355, -0.098));
    add('arm' + side, long(shoulder, elbow, 0.0115, S, far));
    add('fore' + side, long([elbow[0] - m * 0.008, elbow[1], elbow[2] - 0.006], [wrist[0] - m * 0.012, wrist[1], wrist[2]], 0.0075, S, far));
    if (!far) add('fore' + side, long([elbow[0] + m * 0.011, elbow[1] - 0.01, elbow[2] + 0.004], [wrist[0] + m * 0.01, wrist[1], wrist[2]], 0.0068, S, far));
    add('hand' + side, rod([[wrist[0], wrist[1], wrist[2]], [wrist[0], wrist[1] - 0.016, wrist[2]], [wrist[0], wrist[1] - 0.034, wrist[2]]], [0.012, 0.021, 0.012], S));
    // Fingers curl as if they held something.
    for (let f = 0; f < (far ? 2 : 4); f++) {
      const z = (f - 1.5) * 0.017 * (far ? 2.4 : 1) + wrist[2], x = wrist[0], y = wrist[1] - 0.03;
      add('hand' + side, rod([[x, y, z], [x + m * 0.004, y - 0.05, z * 1.1], [x - m * 0.012, y - 0.078, z * 1.1], [x - m * 0.036, y - 0.076, z * 1.1], [x - m * 0.042, y - 0.056, z * 1.1]], [0.0065, 0.0058, 0.006, 0.005, 0.003], far ? 3 : 5));
    }
    if (!far) add('hand' + side, rod([[wrist[0], wrist[1] - 0.025, wrist[2] + 0.018], [wrist[0] - m * 0.012, wrist[1] - 0.052, wrist[2] + 0.038], [wrist[0] - m * 0.032, wrist[1] - 0.068, wrist[2] + 0.03]], [0.007, 0.006, 0.003], 5));
    add('thigh' + side, long([hip[0] + m * 0.012, hip[1], hip[2]], knee, 0.0155, S, far));
    if (!far) add('shin' + side, new THREE.SphereGeometry(0.021, 7, 5).scale(1, 1.1, 0.6).translate(knee[0], knee[1] + 0.005, knee[2] + 0.034));
    add('shin' + side, long([knee[0], knee[1] - 0.02, knee[2]], ankle, 0.0135, S, far));
    if (!far) add('shin' + side, long([knee[0] + m * 0.027, knee[1] - 0.04, knee[2] - 0.01], [ankle[0] + m * 0.022, ankle[1], ankle[2] - 0.004], 0.006, 5, far));
    add('foot' + side, rod([[ankle[0], 0.028, -0.062], [ankle[0], 0.03, -0.045], [ankle[0], 0.06, -0.005], [ankle[0], 0.055, 0.03], [ankle[0], 0.036, 0.062]], [0.006, 0.024, 0.027, 0.022, 0.018], S));
    for (let f = 0; f < (far ? 2 : 5); f++) {
      const x = ankle[0] + m * (f - 1.8) * 0.0145 * (far ? 2.5 : 1), long = 0.19 - f * 0.012;
      add('foot' + side, rod([[lerp(ankle[0], x, 0.6), 0.036, 0.05], [x, 0.022, 0.115], [x, 0.014, long - 0.02], [x, 0.009, long]], [0.01, 0.0075, 0.0085, 0.003], far ? 3 : 5));
    }
    add('chest', new THREE.SphereGeometry(0.078, far ? 6 : 14, far ? 3 : 6, 0, Math.PI * 2, 0, 1.45).scale(1.05, 0.8, 1.1).rotateZ(-m * 0.75).translate(m * 0.19, 1.425, -0.015), WEAR.shoulder);
  }
  // What they wear and carry.
  const dome = [[0.0, 0.118], [0.03, 0.112], [0.062, 0.09], [0.084, 0.055], [0.09, 0.01], [0.0925, -0.012], [0.099, -0.014], [0.098, -0.022], [0.085, -0.018]].map(([r, y]) => new THREE.Vector2(r, y));
  add('head', new THREE.LatheGeometry(far ? dome.filter((_, i) => i % 2 === 0) : dome, far ? 7 : 20).scale(0.93, 1, 1.12).rotateX(-0.08).translate(0, 1.668, -0.008), WEAR.helmet);
  add('head', new THREE.BoxGeometry(0.013, 0.075, 0.005).rotateX(0.05).translate(0, 1.632, 0.108), WEAR.helmet);
  const disc = [[0, 0.055], [0.03, 0.05], [0.052, 0.022], [0.056, 0.012], [0.15, 0.006], [0.255, -0.02], [0.27, -0.016], [0.275, -0.03], [0.255, -0.034], [0, -0.004]].map(([r, y]) => new THREE.Vector2(r, y));
  add('foreL', new THREE.LatheGeometry(disc, far ? 9 : 26).rotateZ(-Math.PI / 2).translate(0.25, 0.98, 0.0), WEAR.shield);
  const hand = at('handR'), hold = (g: THREE.BufferGeometry) => g.translate(hand[0] + 0.022, hand[1] - 0.062, hand[2]);
  const blade = new THREE.CylinderGeometry(0.004, 0.028, 0.74, 4, 1).scale(1, 1, 0.22).rotateX(Math.PI / 2).translate(0, 0, 0.46);
  add('handR', hold(blade), WEAR.sword);
  add('handR', hold(new THREE.BoxGeometry(0.17, 0.022, 0.02).translate(0, 0, 0.08)), WEAR.sword);
  add('handR', hold(rod([[0, 0, -0.08], [0, 0, -0.065], [0, 0, -0.05], [0, 0, 0.08]], [0.004, 0.018, 0.0115, 0.0115], 6)), WEAR.sword);
  add('handR', hold(rod([[0, 0, -0.75], [0, 0, -0.74], [0, 0, 1.12]], [0.003, 0.0125, 0.0115], far ? 4 : 7)), WEAR.spear);
  add('handR', hold(rod([[0, 0, 1.05], [0, 0, 1.12], [0, 0, 1.17], [0, 0, 1.36]], [0.014, 0.012, 0.034, 0.001], 4)), WEAR.spear);
  // A rag around the hips with a torn hem.
  const rag = new THREE.CylinderGeometry(0.15, 0.2, 0.46, far ? 9 : 26, far ? 2 : 6, true).scale(1.05, 1, 0.72), p = rag.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.round(Math.atan2(p.getX(i), p.getZ(i)) * 4.14), v = 0.5 - p.getY(i) / 0.46, torn = 0.45 + 0.55 * Math.abs(Math.sin(a * 2.3) * Math.cos(a * 1.1)), fold = 1 + 0.14 * v * Math.sin(a * 1.9);
    p.setXYZ(i, p.getX(i) * fold, 1.045 - v * 0.46 * torn, p.getZ(i) * fold - 0.01);
  }
  rag.computeVertexNormals();
  add('hips', rag, WEAR.cloth);
  return mergeGeometries(all)!;
}

// ---------------------------------------------------------------- bones and clips

export function skeletonMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.SkinnedMesh {
  const bones = JOINTS.map(([name, , p]) => { const bone = new THREE.Bone(); bone.name = name; bone.position.set(...p); return bone; });
  JOINTS.forEach(([, parent], i) => { const up = JOINTS.findIndex((j) => j[0] === parent); if (up >= 0) { bones[up].add(bones[i]); bones[i].position.sub(new THREE.Vector3(...JOINTS[up][2])); } });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  return mesh;
}

/** A pose. Hips: height, forward place, lean. Legs: place of the ankle, height and forwards, and how the foot is tipped. Arms: forwards, sideways, elbow. The rest are turns. */
interface Pose { hips: number[]; back: number[]; head: number[]; legL: number[]; legR: number[]; armL: number[]; armR: number[]; jaw: number[] }
const THIGH = 0.42, SHIN = 0.405;
/** Turns each joint so that the ankles come to lie where the pose wants them. That is why no foot slides. */
function turns(p: Pose): Record<string, THREE.Euler> {
  const [height, forth, lean] = p.hips, out: Record<string, THREE.Euler> = {};
  out.hips = new THREE.Euler(lean, 0, 0);
  out.spine = new THREE.Euler(p.back[0], p.back[1], p.back[2]); out.chest = new THREE.Euler(p.back[0], p.back[1], p.back[2]);
  out.neck = new THREE.Euler(p.head[0] * 0.5, p.head[1] * 0.5, 0); out.head = new THREE.Euler(p.head[0] * 0.5, p.head[1] * 0.5, p.head[2]); out.jaw = new THREE.Euler(p.jaw[0], 0, 0);
  for (const side of ['L', 'R'] as const) {
    const m = side === 'L' ? 1 : -1, [y, z, tip] = p[`leg${side}`], arm = p[`arm${side}`];
    // The hip joint moves with the lean of the hips.
    const top = height - 0.03 * Math.cos(lean), dy = top - y, dz = z - forth + 0.03 * Math.sin(lean), far = clamp(Math.hypot(dy, dz), 0.2, THIGH + SHIN - 0.0005);
    const bend = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1, 1)), open = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1, 1));
    const thigh = -(Math.atan2(dz, dy) + open);
    out['thigh' + side] = new THREE.Euler(thigh - lean, 0, 0); out['shin' + side] = new THREE.Euler(bend, 0, 0); out['foot' + side] = new THREE.Euler(tip - thigh - bend, 0, 0);
    out['arm' + side] = new THREE.Euler(-arm[0], arm[3] ?? 0, m * arm[1], 'YXZ'); out['fore' + side] = new THREE.Euler(-arm[2], 0, 0);
  }
  return out;
}
function clipOf(name: string, seconds: number, keys: number, pose: (t: number) => Pose): THREE.AnimationClip {
  const times = Array.from({ length: keys + 1 }, (_, i) => (i / keys) * seconds), poses = times.map((_, i) => pose(i / keys)), all = poses.map(turns), q = new THREE.Quaternion();
  return new THREE.AnimationClip(name, seconds, [
    new THREE.VectorKeyframeTrack('hips.position', times, poses.flatMap((p) => [0, p.hips[0], p.hips[1]])),
    ...Object.keys(all[0]).map((bone) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, all.flatMap((t) => q.setFromEuler(t[bone]).toArray()))),
  ]);
}

/** Metres per second of the walk. Give the same number to the crowd. */
export const WALK = 0.95;
/** Seconds from the first finger to standing. */
export const RISE = 4.2;
const STEP_TIME = 1.3, DOWN = 0.62;
export function skeletonClips(): THREE.AnimationClip[] {
  const wave = (t: number, shift = 0) => Math.sin((t + shift) * Math.PI * 2);
  /** An ankle: on the floor it goes back exactly as fast as the body goes forward, then it swings to the front. */
  const step = (t0: number, drag: number): number[] => {
    const t = ((t0 % 1) + 1) % 1, long = WALK * STEP_TIME * DOWN;
    if (t < DOWN) { const u = t / DOWN, heel = smoothstep(u, 0.7, 1); return [0.085 + heel * 0.075, long * (0.5 - u), -0.16 * smoothstep(0.12 - u, 0, 0.12) + heel * 0.5]; }
    const u = (t - DOWN) / (1 - DOWN), go = u * u * (3 - 2 * u);
    return [0.085 + lerp(0.075, 0, u) + Math.sin(u * Math.PI) * drag, long * (go - 0.5), lerp(0.5, -0.16, smoothstep(u, 0, 0.75))];
  };
  const walk = clipOf('walk', STEP_TIME, 26, (t) => ({
    hips: [0.888 + 0.014 * Math.cos((t - 0.31) * Math.PI * 4), 0, 0.09], back: [0.09, 0.05 * wave(t, 0.1), 0.035 * wave(t, 0.05)], head: [-0.12 + 0.05 * wave(t * 2), -0.05 * wave(t, 0.1), 0.1 + 0.05 * wave(t, 0.3)],
    legL: step(t, 0.1), legR: step(t + 0.5, 0.075), armL: [0.35 + 0.12 * wave(t, 0.25), 0.2, 1.15 + 0.08 * wave(t), -0.35], armR: [0.12 + 0.16 * wave(t, 0.75), 0.12, 1.3 + 0.1 * wave(t, 0.6)], jaw: [0.1 + 0.07 * wave(t * 2, 0.2)],
  }));
  // Out of the floor: a hand, the head, both arms press, one foot, up.
  const keys: [number, Pose][] = [
    [0, { hips: [-1.3, -0.1, 0.1], back: [0.1, 0, 0], head: [0.3, 0, 0], legL: [-2, 0, 0.6], legR: [-2, 0, 0.6], armL: [0.4, 0.3, 2.2], armR: [3.0, 0.1, 0.1], jaw: [0] }],
    [0.16, { hips: [-1.02, -0.1, 0.1], back: [0.1, 0, 0], head: [0.3, 0, 0], legL: [-1.75, 0, 0.6], legR: [-1.75, 0, 0.6], armL: [0.6, 0.3, 2.3], armR: [2.95, 0.1, 0.25], jaw: [0] }],
    [0.34, { hips: [-0.66, -0.12, 0.12], back: [0.12, -0.1, 0.05], head: [-0.35, 0.25, 0.1], legL: [-1.4, 0, 0.6], legR: [-1.35, 0, 0.6], armL: [1.5, 0.75, 1.5], armR: [1.5, 0.6, 1.0], jaw: [0.35] }],
    [0.54, { hips: [-0.12, -0.12, 0.35], back: [0.22, 0.05, 0], head: [-0.5, -0.2, 0.1], legL: [-0.85, -0.15, 0.6], legR: [-0.72, 0.05, 0.6], armL: [0.75, 0.55, 0.35], armR: [0.75, 0.45, 0.3], jaw: [0.15] }],
    [0.72, { hips: [0.4, -0.15, 0.6], back: [0.25, 0.1, 0], head: [-0.6, 0.1, 0], legL: [-0.2, -0.45, 1.0], legR: [0.085, 0.2, 0], armL: [0.9, 0.35, 0.3], armR: [1.0, 0.2, 0.5], jaw: [0.05] }],
    [0.86, { hips: [0.66, -0.05, 0.5], back: [0.2, 0, 0], head: [-0.4, 0, 0.05], legL: [0.12, -0.3, 0.7], legR: [0.085, 0.17, 0], armL: [0.5, 0.25, 0.8], armR: [0.4, 0.15, 1.0], jaw: [0.05] }],
    [1, { hips: [0.88, 0, 0.09], back: [0.09, 0, 0], head: [-0.1, 0, 0.1], legL: [0.085, -0.08, 0], legR: [0.085, 0.12, 0], armL: [0.35, 0.2, 1.15, -0.35], armR: [0.12, 0.12, 1.3], jaw: [0.1] }],
  ];
  const rise = clipOf('rise', RISE, 48, (t) => {
    const i = Math.max(1, keys.findIndex(([at]) => at >= t - 1e-9)), [ta, a] = keys[i - 1], [tb, b] = keys[i], u = smoothstep(t, ta, tb) * 0.6 + clamp((t - ta) / (tb - ta), 0, 1) * 0.4;
    // While it climbs it shakes a little: bones have no strength to spare.
    const shake = 0.03 * Math.sin(t * 71) * Math.sin(t * Math.PI);
    return Object.fromEntries(Object.keys(a).map((k) => [k, Array.from({ length: Math.max(a[k as keyof Pose].length, b[k as keyof Pose].length) }, (_, j) => lerp(a[k as keyof Pose][j] ?? 0, b[k as keyof Pose][j] ?? 0, u) + (k === 'head' || k === 'back' ? shake : 0))])) as unknown as Pose;
  });
  return [walk, rise];
}
