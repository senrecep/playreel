// Smooth bodies by code: each shape is a formula for the distance to its surface, shapes melt into each other, and `sculpt` turns the result into triangles.
// For whatever is round and has no straight edge: people, cloth, stone, clay. Boxes and turned shapes are cheaper from three.js itself.
import * as THREE from 'three/webgpu';

export type V = [number, number, number];
export type Distance = (x: number, y: number, z: number) => number;
/** Math.hypot takes ten times as long, and this runs millions of times at the start. */
export const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
/** Two shapes grow together over `k` metres. */
export const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const limb = ([ax, ay, az]: V, [bx, by, bz]: V, ra: number, rb: number): Distance => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l)); return long(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - ra - (rb - ra) * t; };
};
export const egg = ([cx, cy, cz]: V, [a, b, c]: V): Distance => (x, y, z) => { const k = long((x - cx) / a, (y - cy) / b, (z - cz) / c); return (k - 1) * Math.min(a, b, c) * (k > 1 ? 1 : 0.9); };
export const block = ([cx, cy, cz]: V, [a, b, c]: V, r: number): Distance => (x, y, z) => {
  const p = Math.abs(x - cx) - a + r, q = Math.abs(y - cy) - b + r, s = Math.abs(z - cz) - c + r;
  return long(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r;
};
export const melt = (k: number, ...list: Distance[]): Distance => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = blend(d, list[i](x, y, z), k); return d; };
export const mirrored = (f: Distance): Distance => (x, y, z) => f(Math.abs(x), y, z);

/** The surface where the distance is 0, as triangles: one point in each cell that the surface crosses, and the normal from the slope of the distance. */
export function sculpt(f: Distance, low: V, high: V, cell: number): THREE.BufferGeometry {
  const n = low.map((v, i) => Math.ceil((high[i] - v) / cell) + 1), [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], normal: number[] = [], index: number[] = [];
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  // First one look per box of 5 cells. A box that is far from the surface keeps that one number, and most boxes are.
  const B = 5, far = B * cell * 1.4;
  for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
    const middle = f(low[0] + (a + 2) * cell, low[1] + (b + 2) * cell, low[2] + (c + 2) * cell), empty = Math.abs(middle) > far;
    for (let k = c; k < Math.min(c + B, nz); k++) for (let j = b; j < Math.min(b + B, ny); j++) for (let i = a; i < Math.min(a + B, nx); i++)
      field[at(i, j, k)] = empty ? middle : f(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (Math.abs(field[at(i, j, k)]) > cell * 3) continue; // no corner of this cell can be on the other side
    let count = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of EDGES) {
      const [ai, aj, ak] = CORNERS[a], [bi, bj, bk] = CORNERS[b], p = field[at(i + ai, j + aj, k + ak)], q = field[at(i + bi, j + bj, k + bk)];
      if (p < 0 === q < 0) continue;
      const t = p / (p - q); x += ai + (bi - ai) * t; y += aj + (bj - aj) * t; z += ak + (bk - ak) * t; count++;
    }
    if (!count) continue;
    id[at(i, j, k)] = pos.length / 3;
    const px = low[0] + (i + x / count) * cell, py = low[1] + (j + y / count) * cell, pz = low[2] + (k + z / count) * cell, e = cell * 0.5;
    const gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e), l = Math.hypot(gx, gy, gz) || 1;
    pos.push(px, py, pz); normal.push(gx / l, gy / l, gz / l);
  }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => { if (Math.min(a, b, c, d) < 0) return; if (turn) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !here);
    if (here !== field[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !here);
    if (here !== field[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !here);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setIndex(index);
  return g;
}
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
