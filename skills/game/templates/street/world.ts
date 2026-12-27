// A street at night in the rain, put together from a few parts. Everything is made by code when the page starts, so there is nothing to download.
// Which house stands where is in road.ts, the light in lights.ts, the pictures in surfaces.ts, the lens in look.ts.
// `?off=` takes a technique away, to compare: vary, textures, mirror, rings, rooms, spill, cones, contact, shadow here and in lights.ts,
// and ao, bloom, lens, grade, grain, blur, traa, vignette in look.ts. references/night-street.md says what each one is for and what it costs.
import * as THREE from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, color, context, float, Fn, hash, mix, normalGeometry, positionGeometry, positionPrevious, positionWorld, reflector, screenSize,
  select, sin, texture, transformNormalToView, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { egg, limb, melt, mirrored, sculpt } from './hero.ts';
import { clock, hero, StreetLight, tellLights, wetAir } from './lights.ts';
import { LOOK, off } from './look.ts';
import { BAY, beside, fit, FLOOR, GROUND, HALF, KERB, LENGTH, plan, WALK, type Kind } from './road.ts';
import { makeRng } from './rng.ts';
import { asphaltTile, brickTile, furniturePicture, metalTile, noiseTile, signPicture } from './surfaces.ts';

const on = (name: string) => !off.has(name);
/** Metres of street that are drawn behind and in front of the camera. Fog hides the end. */
const BEHIND = 45, AHEAD = 200;

// ---------------------------------------------------------------- parts

type Paint = 'wall' | 'stone' | 'wood' | 'glass' | 'metal' | 'sign' | 'glow' | 'cloth';
type Part = Partial<Record<Paint, THREE.BufferGeometry>>;
/** Collects boxes and other shapes by the material they get. */
function build(fill: (add: (paint: Paint, g: THREE.BufferGeometry) => void, box: (paint: Paint, w: number, h: number, d: number, x: number, y: number, z: number) => void) => void): Part {
  const lists: Partial<Record<Paint, THREE.BufferGeometry[]>> = {};
  const add = (paint: Paint, g: THREE.BufferGeometry) => { (lists[paint] ??= []).push(g.index ? g.toNonIndexed() : g); };
  fill(add, (paint, w, h, d, x, y, z) => add(paint, new THREE.BoxGeometry(w, h, d).translate(x, y, z)));
  return Object.fromEntries(Object.entries(lists).map(([paint, list]) => [paint, mergeGeometries(list)]));
}
/** A wall with a hole. The edges of the hole are 0.3 m deep: that depth is most of what makes a window look real. */
const holed = (box: (paint: Paint, w: number, h: number, d: number, x: number, y: number, z: number) => void, h: number, w: number, low: number, high: number) => {
  const side = (BAY - w) / 2;
  for (const s of [-1, 1]) box('wall', side, h, 0.3, s * (w / 2 + side / 2), h / 2, -0.15);
  if (low > 0) box('wall', w, low, 0.3, 0, low / 2, -0.15);
  box('wall', w, h - high, 0.3, 0, (high + h) / 2, -0.15);
};
const pane = (w: number, h: number, y: number, z: number) => new THREE.PlaneGeometry(w, h).translate(0, y, z);

function parts(): Record<Kind | 'cornice' | 'edge' | 'pipe' | 'cooler' | 'lamp' | 'bin' | 'post' | 'crates' | 'awning' | 'blade' | 'person', Part> {
  const random = makeRng(4);
  const ground = (box: any) => { box('stone', BAY, 0.2, 0.42, 0, GROUND - 0.12, -0.09); box('stone', BAY, 0.42, 0.36, 0, 0.21, -0.13); };
  return {
    sash: build((add, box) => {
      holed(box, FLOOR, 1.2, 0.72, 2.6);
      box('stone', 1.46, 0.11, 0.42, 0, 0.67, -0.1); box('stone', 1.5, 0.26, 0.34, 0, 2.73, -0.14); box('stone', 0.22, 0.32, 0.38, 0, 2.74, -0.13);
      add('glass', pane(1.2, 1.88, 1.66, -0.22));
      for (const x of [-0.56, 0.56]) box('wood', 0.08, 1.88, 0.07, x, 1.66, -0.2);
      for (const [y, h] of [[0.76, 0.09], [1.68, 0.07], [2.56, 0.08]]) box('wood', 1.2, h, 0.08, 0, y, -0.2);
      box('wood', 0.035, 1.8, 0.05, 0, 1.66, -0.2);
    }),
    works: build((add, box) => {
      holed(box, FLOOR, 2.3, 0.6, 2.7);
      box('stone', 2.56, 0.1, 0.4, 0, 0.56, -0.11); box('metal', 2.6, 0.2, 0.32, 0, 2.78, -0.135);
      add('glass', pane(2.3, 2.1, 1.65, -0.2));
      for (let i = 0; i <= 5; i++) box('metal', i % 5 ? 0.035 : 0.07, 2.1, 0.06, -1.13 + i * 0.452, 1.65, -0.18);
      for (let i = 0; i <= 4; i++) box('metal', 2.3, i % 4 ? 0.035 : 0.07, 0.06, 0, 0.63 + i * 0.51, -0.18);
    }),
    balcony: build((add, box) => {
      holed(box, FLOOR, 1.35, 0.12, 2.55);
      box('stone', 1.6, 0.2, 0.36, 0, 2.66, -0.13); box('stone', 2.3, 0.13, 0.95, 0, 0.03, 0.4); for (const x of [-0.85, 0.85]) box('stone', 0.14, 0.3, 0.55, x, -0.16, 0.25);
      add('glass', pane(1.35, 2.43, 1.33, -0.2));
      for (const x of [-0.63, 0, 0.63]) box('wood', x ? 0.09 : 0.11, 2.43, 0.07, x, 1.33, -0.18);
      for (const y of [0.32, 1.9, 2.5]) box('wood', 1.35, y < 1 ? 0.4 : 0.07, 0.06, 0, y, -0.18);
      for (let i = 0; i <= 18; i++) add('metal', new THREE.CylinderGeometry(0.009, 0.009, 0.95, 5).translate(-1.1 + i * 0.122, 0.57, 0.83));
      for (const x of [-1.1, 1.1]) for (let i = 0; i < 6; i++) add('metal', new THREE.CylinderGeometry(0.009, 0.009, 0.95, 5).translate(x, 0.57, 0.05 + i * 0.15));
      for (const y of [0.16, 1.05]) { box('metal', 2.24, 0.035, 0.035, 0, y, 0.83); for (const x of [-1.1, 1.1]) box('metal', 0.035, 0.035, 0.83, x, y, 0.42); }
    }),
    blank: build((_, box) => { box('wall', BAY, FLOOR, 0.3, 0, FLOOR / 2, -0.15); }),
    shop: build((add, box) => {
      holed(box, GROUND, 2.66, 0.42, 3.2); ground(box);
      add('glass', pane(2.66, 2.3, 1.95, -0.16));
      box('wood', 2.66, 0.44, 0.16, 0, 0.62, -0.1); box('wood', 2.72, 0.08, 0.3, 0, 0.87, -0.06);
      for (const x of [-1.29, 0.42, 1.29]) box('wood', x === 0.42 ? 0.06 : 0.12, 2.4, 0.12, x, 1.95, -0.1);
      box('wood', 2.66, 0.05, 0.08, 0, 2.55, -0.11);
      for (const x of [-1.4, 1.4]) { box('wood', 0.18, 3.0, 0.12, x, 1.7, 0.03); box('wood', 0.24, 0.2, 0.2, x, 3.1, 0.05); }
      box('wood', 2.98, 0.58, 0.16, 0, 3.36, 0.05); box('wood', 3.0, 0.09, 0.32, 0, 3.69, 0.12);
      add('sign', pane(2.72, 0.51, 3.36, 0.145));
    }),
    door: build((add, box) => {
      holed(box, GROUND, 1.2, 0.16, 3.0); ground(box);
      box('wood', 1.2, 2.2, 0.06, 0, 1.26, -0.24); add('glass', pane(1.1, 0.5, 2.68, -0.2)); box('wood', 1.2, 0.09, 0.12, 0, 2.39, -0.2); box('stone', 1.5, 0.24, 0.36, 0, 3.12, -0.11);
      for (const [x, y, w, h] of [[-0.27, 1.8, 0.38, 0.8], [0.27, 1.8, 0.38, 0.8], [-0.27, 0.7, 0.38, 0.8], [0.27, 0.7, 0.38, 0.8]]) box('wood', w, h, 0.03, x, y, -0.205);
      box('stone', 1.5, 0.16, 0.6, 0, 0.08, 0.1); for (const x of [-0.66, 0.66]) box('stone', 0.13, 2.9, 0.34, x, 1.6, -0.11);
      box('metal', 0.03, 0.2, 0.04, 0.5, 1.2, -0.17); box('metal', 0.34, 0.5, 0.1, 1.05, 1.5, 0.04);
    }),
    shutter: build((add, box) => {
      holed(box, GROUND, 2.6, 0.1, 3.0); ground(box);
      const g = new THREE.PlaneGeometry(2.6, 2.6, 1, 56).toNonIndexed(), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, -0.17 + (Math.round((p.getY(i) / 2.6 + 0.5) * 56) % 2) * 0.028);
      g.computeVertexNormals(); add('metal', g.translate(0, 1.4, 0));
      box('metal', 2.7, 0.36, 0.34, 0, 2.86, -0.02); box('metal', 2.6, 0.08, 0.08, 0, 0.14, -0.13); for (const x of [-1.3, 1.3]) box('metal', 0.08, 2.7, 0.1, x, 1.4, -0.12);
    }),
    cornice: build((_, box) => {
      box('wall', BAY, 0.7, 0.3, 0, 0.35, -0.15); box('stone', BAY, 0.16, 0.7, 0, 0.42, -0.03); box('stone', BAY, 0.12, 0.52, 0, 0.29, -0.05); box('stone', BAY, 0.1, 0.4, 0, 0.75, -0.13);
      for (let i = 0; i < 6; i++) box('stone', 0.2, 0.2, 0.22, -1.25 + i * 0.5, 0.17, 0.05);
    }),
    edge: build((_, box) => { box('wall', 0.25, FLOOR, 0.36, 0, FLOOR / 2, -0.15); }),
    pipe: build((add, box) => {
      box('wall', 0.25, FLOOR, 0.36, 0, FLOOR / 2, -0.15); add('metal', new THREE.CylinderGeometry(0.055, 0.055, FLOOR, 10).translate(0, FLOOR / 2, 0.11));
      for (const y of [0.4, 2]) { add('metal', new THREE.CylinderGeometry(0.075, 0.075, 0.09, 10).translate(0, y, 0.11)); box('metal', 0.05, 0.04, 0.12, 0, y, 0.05); }
    }),
    cooler: build((add, box) => {
      box('metal', 0.82, 0.56, 0.32, 0, 0, 0.24); for (const x of [-0.3, 0.3]) box('metal', 0.04, 0.04, 0.4, x, -0.3, 0.2);
      add('metal', new THREE.TorusGeometry(0.2, 0.014, 6, 24).translate(-0.12, 0, 0.41)); for (let i = 0; i < 6; i++) add('metal', new THREE.BoxGeometry(0.38, 0.012, 0.012).rotateZ((i * Math.PI) / 6).translate(-0.12, 0, 0.41));
    }),
    lamp: build((add) => { // +Z points over the road
      const line = new THREE.CatmullRomCurve3([[0, 5.2, 0], [0, 6.05, 0.05], [0, 6.42, 0.5], [0, 6.42, 1.5]].map((v) => new THREE.Vector3(...v)));
      add('metal', new THREE.CylinderGeometry(0.055, 0.085, 5.2, 12).translate(0, 2.6, 0)); add('metal', new THREE.CylinderGeometry(0.13, 0.15, 0.9, 12).translate(0, 0.45, 0)); add('metal', new THREE.TorusGeometry(0.13, 0.025, 8, 16).rotateX(Math.PI / 2).translate(0, 0.92, 0));
      add('metal', new THREE.TubeGeometry(line, 18, 0.04, 8)); add('metal', new THREE.CylinderGeometry(0.1, 0.26, 0.16, 20).scale(1, 1, 1.5).translate(0, 6.39, 1.8)); add('metal', new THREE.CylinderGeometry(0.07, 0.1, 0.1, 12).translate(0, 6.5, 1.7));
      add('glow', new THREE.SphereGeometry(0.2, 18, 8, 0, 6.3, Math.PI / 2, Math.PI / 2).scale(1, 0.4, 1.5).translate(0, 6.32, 1.8));
    }),
    bin: build((add) => {
      const wall = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.23, 0.05], [0.25, 0.75], [0.28, 0.78], [0.27, 0.84], [0.2, 0.93], [0, 0.97]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
      add('metal', wall); for (let i = 0; i < 14; i++) add('metal', new THREE.BoxGeometry(0.02, 0.64, 0.02).translate(0.255, 0.4, 0).rotateY((i / 14) * 6.283));
    }),
    post: build((add) => { add('metal', new THREE.LatheGeometry([[0.09, 0], [0.09, 0.12], [0.06, 0.16], [0.055, 0.78], [0.08, 0.82], [0.08, 0.86], [0.05, 0.92], [0, 0.96]].map(([x, y]) => new THREE.Vector2(x, y)), 14)); }),
    crates: build((add) => {
      const crate = (x: number, y: number, z: number, turn: number) => {
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { add('wood', new THREE.BoxGeometry(0.6, 0.085, 0.02).translate(0, 0.06 + k * 0.115, s * 0.2).rotateY(turn).translate(x, y, z)); add('wood', new THREE.BoxGeometry(0.02, 0.085, 0.4).translate(s * 0.3, 0.06 + k * 0.115, 0).rotateY(turn).translate(x, y, z)); }
        add('wood', new THREE.BoxGeometry(0.58, 0.02, 0.38).translate(0, 0.03, 0).rotateY(turn).translate(x, y, z));
      };
      crate(0, 0, 0, 0.05); crate(0.02, 0.36, 0.01, -0.08); crate(0.72, 0, 0.06, 0.3); if (random() < 2) crate(0, 0.72, 0, 0.14);
      for (const [x, y, z, r] of [[-0.66, 0.24, 0.05, 0.3], [-0.95, 0.2, 0.2, 0.25]]) { // rubbish bags
        const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.09 * Math.sin(a * 9 + b * 5) * Math.sin(c * 8 - b * 3), top = Math.max(0, b - 0.55); p.setXYZ(i, a * k * r * (1 - top * 1.5), b * k * r * 0.85 + top * 0.16, c * k * r * (1 - top * 1.5)); }
        g.computeVertexNormals(); add('cloth', g.translate(x, y, z));
      }
    }),
    awning: build((add) => {
      const g = new THREE.PlaneGeometry(2.9, 1.35, 24, 3).rotateX(-0.98).translate(0, 3.18, 0.72).toNonIndexed(), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.05 * Math.sin(((p.getX(i) + 1.45) / 2.9) * Math.PI)); g.computeVertexNormals(); add('cloth', g);
      const rim = new THREE.PlaneGeometry(2.9, 0.24, 48, 1).translate(0, 2.64, 1.1).toNonIndexed(), q = rim.attributes.position;
      for (let i = 0; i < q.count; i++) if (q.getY(i) < 2.6) q.setY(i, 2.6 - Math.abs(Math.sin(q.getX(i) * 6.5)) * 0.07); add('cloth', rim);
      for (const x of [-1.42, 1.42]) add('metal', new THREE.CylinderGeometry(0.014, 0.014, 1.2, 6).rotateX(1.25).translate(x, 2.86, 0.55));
    }),
    blade: build((add, box) => { // stands out from the wall, readable from both ends of the street
      for (const s of [-1, 1]) add('sign', new THREE.PlaneGeometry(0.78, 1.56).rotateY((s * Math.PI) / 2).translate(s * 0.085, 0, 0.72));
      box('metal', 0.15, 1.62, 0.05, 0, 0, 0.32); box('metal', 0.15, 1.62, 0.05, 0, 0, 1.12); for (const y of [-0.8, 0.8]) { box('metal', 0.15, 0.05, 0.84, 0, y, 0.72); box('metal', 0.04, 0.04, 0.4, 0, y * 0.7, 0.15); }
    }),
    person: build((add) => { // somebody in a coat under an umbrella, 1.75 m
      const bare = (g: THREE.BufferGeometry) => { g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
      const coat = melt(0.09, limb([0, 0.62, 0], [0, 1.3, 0], 0.2, 0.15), mirrored(limb([0.07, 1.4, 0], [0.17, 1.37, 0], 0.09, 0.075)), limb([-0.2, 1.34, 0], [-0.24, 0.95, 0.04], 0.07, 0.05), limb([0.2, 1.34, 0], [0.24, 1.1, 0.1], 0.07, 0.055), limb([0.24, 1.1, 0.1], [0.16, 1.2, 0.27], 0.055, 0.042), limb([0, 1.42, 0], [0, 1.52, 0.01], 0.09, 0.06));
      add('cloth', bare(sculpt((x, y, z) => coat(x, y, z * 1.25) + 0.006 * Math.sin(x * 40 + y * 6), [-0.36, 0.38, -0.28], [0.36, 1.6, 0.4], 0.03)));
      add('metal', bare(sculpt(mirrored(melt(0.03, limb([0.085, 0.08, -0.02], [0.08, 0.6, 0], 0.052, 0.075), limb([0.09, 0.045, -0.04], [0.095, 0.04, 0.12], 0.042, 0.036))), [-0.2, -0.01, -0.12], [0.2, 0.7, 0.2], 0.025)));
      add('cloth', bare(sculpt(egg([0, 1.64, 0.02], [0.082, 0.115, 0.1]), [-0.12, 1.5, -0.12], [0.12, 1.8, 0.16], 0.025)));
      const roof = new THREE.SphereGeometry(0.62, 8, 5, 0, 6.2832, 0, 1.05).toNonIndexed(); roof.computeVertexNormals();
      add('cloth', roof.scale(1, 0.72, 1).translate(0.12, 1.56, 0.2)); add('metal', new THREE.CylinderGeometry(0.008, 0.008, 0.95, 6).translate(0.12, 1.55, 0.25));
    }),
  };
}

// ---------------------------------------------------------------- one part, a thousand places

/** Where one part stands: place and turn, then [metres along the house, own number 0..1, light or sign, number of the house 0..1], then [style, tone, a, b]. */
interface Place { x: number; y: number; z: number; turn: number; cell: number[]; look: number[]; size?: number[] }
const root = attribute('root', 'vec4') as any, cell = attribute('cell', 'vec4') as any, look = attribute('look', 'vec4') as any;
/** From the part to the street, and back. */
const turned = (v: any) => { const c = root.w.cos(), s = root.w.sin(); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) as any; };
const unturned = (v: any) => { const c = root.w.cos(), s = root.w.sin(); return vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))) as any; };
/** Puts a part in its place. Smoothing over time asks where the point was one picture ago: at the same place. */
const placed = <M extends THREE.NodeMaterial>(m: M, size: any = vec3(1)): M => {
  m.positionNode = Fn(() => { const p = turned(positionGeometry.mul(size)).add(root.xyz).toVar(); positionPrevious.assign(p); return p; })() as any;
  return m;
};

/** Keeps the parts around the camera in a buffer that is used in a circle: a part keeps its slot as long as it is seen, so nothing jumps when the street moves on. */
function street(scene: THREE.Scene) {
  const rows: { list: Place[]; most: number; from: number; to: number; meshes: THREE.Mesh[]; buffers: THREE.InstancedBufferAttribute[] }[] = [];
  const add = (list: Place[], part: Part, paints: Partial<Record<Paint, THREE.Material>>, sized = false) => {
    if (!list.length) return;
    // The street is a ring: what stands near its end stands before its beginning too, and the other way round.
    list = [-1, 0, 1].flatMap((lap) => list.map((q) => (lap ? { ...q, z: q.z - lap * LENGTH } : q))).filter((q) => -q.z > -BEHIND - 15 && -q.z < LENGTH + AHEAD + 15);
    list.sort((a, b) => b.z - a.z);
    let most = 1;
    for (let a = 0, b = 0; b < list.length; b++) { while (list[a].z - list[b].z > BEHIND + AHEAD + 12) a++; most = Math.max(most, b - a + 1); }
    const buffers = ['root', 'cell', 'look', 'size'].slice(0, sized ? 4 : 3).map((n) => new THREE.InstancedBufferAttribute(new Float32Array(most * (n === 'size' ? 3 : 4)), n === 'size' ? 3 : 4));
    const meshes = Object.entries(part).map(([paint, shape]) => {
      const g = Object.assign(new THREE.InstancedBufferGeometry(), { attributes: { ...shape.attributes }, instanceCount: 0 });
      ['root', 'cell', 'look', 'size'].slice(0, buffers.length).forEach((n, i) => g.setAttribute(n, buffers[i]));
      const mesh = new THREE.Mesh(g, paints[paint as Paint]);
      mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
      return mesh;
    });
    rows.push({ list, most, from: 0, to: 0, meshes, buffers });
  };
  let last = NaN;
  const follow = (s: number) => {
    if (Math.abs(s - last) < 4) return;
    last = s;
    for (const row of rows) {
      const { list, most, buffers, meshes } = row;
      let from = 0, to = list.length; // the list is sorted along the street
      while (from < to && -list[from].z < s - BEHIND) from++;
      while (to > from && -list[to - 1].z > s + AHEAD) to--;
      const jump = from < row.from || from > row.to;
      for (let i = jump ? from : Math.max(from, row.to); i < to; i++) {
        const p = list[i], slot = i % most;
        [[p.x, p.y, p.z, p.turn], p.cell, p.look, p.size ?? []].slice(0, buffers.length).forEach((v, k) => (buffers[k].array as Float32Array).set(v, slot * buffers[k].itemSize));
      }
      if (jump) for (let i = to; i < from + most; i++) (buffers[0].array as Float32Array).set([0, -999, 0, 0], (i % most) * 4);
      row.from = from; row.to = to;
      for (const b of buffers) b.needsUpdate = true;
      for (const m of meshes) (m.geometry as THREE.InstancedBufferGeometry).instanceCount = most;
    }
  };
  return { add, follow };
}

// ---------------------------------------------------------------- surfaces

export function buildWorld(scene: THREE.Scene, renderer: THREE.WebGPURenderer) {
  const noise = noiseTile(), brick = brickTile(), tar = asphaltTile(), worn = metalTile(), signs = signPicture(), furniture = furniturePicture();
  const at = (p: any, size: number) => texture(noise, p.div(fit(size))) as any, slope = (t: any) => t.gb.sub(0.5) as any;
  const city = plan(on('vary'));
  tellLights(city.lamps, city.shops);
  scene.add(new StreetLight());
  const ambient = new THREE.HemisphereLight(0x4c6796, 0x2e2a2c, 1);
  scene.add(ambient);
  scene.fogNode = wetAir(noise);

  const p = positionGeometry, n = normalGeometry, front = n.z.abs().step(0.5).oneMinus(); // 1 on faces that look along the street or up
  /** Bricks run on from bay to bay and round the corner into the hole of a window. */
  const face = vec2(cell.x.add(p.x).add(p.z.mul(n.x.abs())), root.y.add(p.y).add(p.z.mul(n.y.abs())));
  const bent = (tilt: any) => transformNormalToView(turned(n.add(vec3(tilt.x.negate(), tilt.y.negate(), 0).mul(front.oneMinus())).add(vec3(0, tilt.y.negate(), tilt.x.negate()).mul(front)).normalize()));
  const high = positionWorld.y, soak = high.smoothstep(0.1, 2.2).oneMinus(); // wet from the pavement up

  const wall = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.9 })), stone = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.75 }));
  const wood = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.4 })), metal = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.5 })), cloth = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.7, side: THREE.DoubleSide }));
  const own = hash(cell.w.mul(4096).add(7)) as any, hue = (list: number[]) => { let c: any = color(list[0]); list.slice(1).forEach((h, i) => { c = select(own.greaterThan((i + 1) / list.length), color(h), c); }); return c; };
  const facade = (where: any, style: any, tone: any) => {
    const b = texture(brick, where.div(1.8)) as any, big = at(where, 9.7), fine = at(where, 1.3), body = b.a.smoothstep(0.02, 0.2);
    const red = mix(mix(color(0x33211c), color(0x7a4a3a), b.a), mix(color(0x40302a), color(0x8a6a55), b.a), tone), dark = mix(color(0x2b2420), color(0x6d5a4c), b.a);
    const bricks = mix(color(0x6b655c), select(style.lessThan(0.5), red, dark), body).mul(big.a.mul(0.7).add(0.6));
    const plaster = mix(mix(color(0x8f8570), color(0x6d7a78), tone.step(0.5)), color(0x4d463b), big.r.mul(0.5)).mul(fine.r.mul(0.35).add(0.75));
    const fallen = big.a.add(fine.r.mul(0.18)).smoothstep(0.4, 0.42).oneMinus(), smooth = style.greaterThan(1.5).select(fallen.oneMinus(), 0) as any;
    // Rain draws dirt down the wall, so the stain is long and thin.
    const run = at(where.mul(vec2(1, 0.09)), 2.6).r.smoothstep(0.35, 0.75), dirt = mix(float(1), float(0.55), run.mul(0.75).add(soak.mul(0.35)).clamp(0, 1));
    return { paint: mix(bricks, plaster, smooth).mul(dirt), tilt: mix(slope(b).mul(1.5), slope(fine).mul(0.35), smooth), rough: mix(float(0.86), float(0.42), soak.max(run.mul(0.5))) };
  };
  if (on('textures')) {
    const f = facade(face, look.x, look.y);
    wall.colorNode = f.paint; wall.normalNode = bent(f.tilt); wall.roughnessNode = f.rough;
    const grain = at(face, 1.1), soot = at(face.mul(vec2(1, 0.2)), 1.9).r;
    stone.colorNode = mix(color(0x5d574e), color(0xa39a8a), grain.r.mul(0.6).add(own.mul(0.4))).mul(mix(float(1), float(0.4), soot.smoothstep(0.4, 0.75))); stone.normalNode = bent(slope(grain).mul(0.4));
    stone.roughnessNode = mix(float(0.75), float(0.35), soak);
    const old = texture(worn, face.div(2.4)) as any, chipped = old.a.smoothstep(0.6, 0.72), bare = old.a.smoothstep(0.25, 0.5).mul(chipped.oneMinus());
    wood.colorNode = mix(mix(hue([0x16302a, 0x3d1512, 0x14233c, 0x4a4334, 0x2a2a2c, 0x0f3a3a]), color(0x6e5a45), bare.mul(0.6)), color(0x4b3a2a), chipped).mul(grain.r.mul(0.4).add(0.75)); wood.normalNode = bent(slope(old).mul(0.5));
    wood.roughnessNode = mix(float(0.3), float(0.85), chipped);
    metal.colorNode = mix(mix(hue([0x3a4642, 0x5b6166, 0x2c3a4d, 0x54493a, 0x46504a]), color(0xaaa9a4), bare), mix(color(0x2c140b), color(0x8a4119), at(face, 0.6).r), chipped);
    metal.metalnessNode = bare; metal.roughnessNode = mix(mix(float(0.38), float(0.3), bare), float(0.9), chipped); metal.normalNode = bent(slope(old).mul(0.8));
  } else { wall.colorNode = color(0x6b4a3e); stone.colorNode = color(0x8a8276); wood.colorNode = hue([0x16302a, 0x3d1512, 0x14233c]); metal.colorNode = color(0x4a5250); for (const m of [wall, stone, wood, metal]) m.normalNode = transformNormalToView(turned(n)); }
  const stripe = p.x.mul(3.45).fract().step(0.5);
  cloth.colorNode = select(cell.z.greaterThan(0.5), mix(hue([0x7a1c14, 0x14443a, 0x1d3158, 0x6a5316]), color(0xb8ad97), stripe), hue([0x0c0d10, 0x101820, 0x1c1210, 0x15151a])) as any; cloth.normalNode = transformNormalToView(turned(n)); cloth.roughnessNode = select(cell.z.greaterThan(0.5), float(0.7), float(0.22)) as any;

  // Signs shine by themselves. What they do to the ground is a light of its own in lights.ts: without it they look like stickers.
  const sign = placed(new THREE.MeshBasicNodeMaterial()), upright = cell.x.greaterThan(0.5), tired = hash(cell.y.mul(999).add(3)).lessThan(0.14).and(sin(clock.mul(31)).add(sin(clock.mul(47.3))).lessThan(-1.1)).select(float(0.15), float(1)); // one in seven flickers
  // A number that comes from the instance reaches the pixel as 13.9999 or 14.0001. Without the rounding half of a sign shows the picture of its neighbour.
  const which = cell.z.add(0.5).floor(), spot = select(upright, vec2(uv().x.add(which).mul(0.125), uv().y.oneMinus().mul(0.25).add(0.75)), vec2(uv().x.add(which.mod(2)).mul(0.5), uv().y.oneMinus().add(which.mul(0.5).floor()).mul(0.09375))) as any;
  const lit = texture(signs, vec2(spot.x, spot.y.oneMinus())) as any;
  sign.colorNode = lit.rgb.mul(select(upright, float(7), look.x)).mul(tired).add(vec3(0.004)) as any;
  const glow = placed(new THREE.MeshBasicNodeMaterial()); glow.colorNode = select(look.x.greaterThan(0.5), vec3(9, 11.5, 14), vec3(16, 8.2, 3)) as any;

  const glass = placed(new THREE.MeshStandardNodeMaterial({ color: 0x020303, roughness: 0.08 }));
  glass.normalNode = transformNormalToView(turned(vec3(slope(at(face, 3.1)).mul(0.016), 1).normalize()));
  glass.emissiveNode = on('rooms') ? rooms(furniture, at) : mix(vec3(0.004), vec3(1, 0.62, 0.3).mul(0.8), cell.z);

  const paints = { wall, stone, wood, metal, cloth, sign, glow, glass }, all = parts(), rows = street(scene), random = makeRng(77);

  // ---------------------------------------------------------------- which part goes where
  const gathered: Record<string, Place[]> = {};
  const push = (kind: keyof typeof all, place: Place) => { (gathered[kind] ??= []).push(place); };
  const bodies: Place[] = [];
  for (const h of city.houses) {
    const c = Math.cos(h.turn), s = Math.sin(h.turn), id = (h.seed % 997) / 997, style = [h.style, h.tone, h.height, 0];
    const from = (along: number, out: number) => ({ x: h.x + c * along + s * out, z: h.z - s * along + c * out });
    for (const b of h.bays) {
      push(b.kind, { x: b.x, y: b.y + KERB, z: b.z, turn: h.turn, cell: [b.along, b.seed, b.lit ? 1 : 0, id], look: style });
      if (b.kind === 'sash' && b.seed > 0.86) push('cooler', { x: b.x + s * 0.02, y: b.y + KERB + 0.28, z: b.z + c * 0.02, turn: h.turn, cell: [b.along, b.seed, 0, b.seed], look: style });
      if (b.kind === 'shop' && b.seed > 0.55) push('awning', { x: b.x, y: KERB, z: b.z, turn: h.turn, cell: [b.along, b.seed, 1, id], look: style });
    }
    for (let i = 0; i < h.bays.filter((b) => !b.y).length; i++) push('cornice', { ...from(-h.width / 2 + 0.25 + (i + 0.5) * BAY, 0), y: h.height + KERB, turn: h.turn, cell: [i * BAY, 0, 0, id], look: style });
    for (const side of [-1, 1]) for (let y = 0; y < h.height + 0.5; y += FLOOR) push(side > 0 && h.tone > 0.35 ? 'pipe' : 'edge', { ...from(side * (h.width / 2 - 0.125), 0), y: y + KERB, turn: h.turn, cell: [side > 0 ? h.width : 0, 0, 0, id], look: style });
    const deep = 9; // the body behind the front: its sides show in an alley and above a lower neighbour
    bodies.push({ ...from(0, -deep / 2 - 0.28), y: (h.height + 0.4) / 2, turn: h.turn, cell: [0, 0, 0, id], look: style, size: [h.width - 0.02, h.height + 0.4, deep] });
  }
  for (const b of city.blades) push('blade', { ...b, y: b.y + KERB + 0.8, cell: [1, random(), b.sign, random()], look: [1, 0, 0, 0] });
  city.lamps.forEach((l) => push('lamp', { x: l.x, y: KERB, z: l.z, turn: l.turn, cell: [0, random(), 0, 0.3], look: [l.cool ? 1 : 0, 0, 0, 0] }));
  for (let s = 0; s < LENGTH; s += 4.5) for (const side of [-1, 1]) {
    const pick = random(), stand = beside(s + random() * 2, side * (pick < 0.7 ? HALF + 0.35 : HALF + WALK - 0.5)), turn = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const place = { x: stand.x, y: KERB, z: stand.z, turn: turn + (random() - 0.5) * 0.3, cell: [random() * 9, random(), 0, random()], look: [0, 0, 0, 0] };
    if (pick < 0.5) push('post', place); else if (pick < 0.6) push('bin', place); else if (pick > 0.9) push('crates', place);
  }
  for (const s of city.shops) if (random() < 0.45) {
    const out = 0.7 + random() * 1.1, along = (random() - 0.5) * 2.4; // looking at the window, or waiting with the back to it
    push('person', { x: s.x + Math.sin(s.turn) * out + Math.cos(s.turn) * along, y: KERB, z: s.z + Math.cos(s.turn) * out - Math.sin(s.turn) * along, turn: s.turn + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 1.6, cell: [random() * 9, random(), 0, random()], look: [0, 0, 0, 0] });
  }
  // A sign over a shop takes its picture from the number of the shop, and is dark when the shop is closed.
  for (const place of gathered.shop) {
    const shop = city.shops.find((s) => Math.abs(s.x - place.x) + Math.abs(s.z - place.z) < 0.01);
    place.cell = [...place.cell]; place.look = [...place.look];
    place.look[3] = shop ? shop.sign : Math.floor(place.cell[1] * 16);
  }
  for (const [kind, list] of Object.entries(gathered)) {
    if (kind === 'shop') { // two lists, because the board needs other numbers than the wall
      const { sign: board, ...rest } = all.shop;
      rows.add(list, rest, paints);
      rows.add(list.map((q) => ({ ...q, cell: [0, q.cell[1], q.look[3], 0], look: [q.cell[2] ? 7 : 0.02, 0, 0, 0] })), { sign: board }, paints);
    } else rows.add(list, all[kind as Kind], paints);
  }
  const size = attribute('size', 'vec3') as any, body = placed(new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), size);
  { const q = p.mul(size), f = facade(vec2(q.x.mul(n.z.abs()).add(q.z.mul(n.x.abs())), root.y.add(q.y).add(q.z.mul(n.y.abs()))), float(1), look.y); body.colorNode = on('textures') ? f.paint : color(0x4a3a34); body.normalNode = transformNormalToView(turned(n)); }
  rows.add(bodies, { wall: new THREE.BoxGeometry(1, 1, 1).toNonIndexed() }, { wall: body }, true);

  // Wires from house to house. They hang a little, and they tell the eye how wide the street is.
  const wires: THREE.BufferGeometry[] = [];
  for (let s = 5; s < LENGTH - 8; s += 13 + random() * 22) {
    const a = beside(s, -HALF - WALK), b = beside(s + (random() - 0.5) * 9, HALF + WALK), y = 6.6 + random() * 4, points = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(THREE.MathUtils.lerp(a.x, b.x, i / 8), y - 2.4 * (i / 8) * (1 - i / 8), THREE.MathUtils.lerp(a.z, b.z, i / 8)));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.013, 4);
    wires.push(g); if (s < AHEAD) wires.push(g.clone().translate(0, 0, -LENGTH)); if (s > LENGTH - BEHIND) wires.push(g.clone().translate(0, 0, LENGTH));
  }
  const wire = new THREE.Mesh(mergeGeometries(wires), new THREE.MeshStandardNodeMaterial({ color: 0x0c0c0d, roughness: 0.5 })); wire.receiveShadow = true; scene.add(wire);
  const floor = road(scene, at, slope, tar);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), new THREE.MeshBasicNodeMaterial({ color: 0, side: THREE.BackSide }));
  dome.frustumCulled = false; scene.add(dome);

  // What metal, glass and paint mirror: the street itself, taken once from the middle of the road.
  const pmrem = new THREE.PMREMGenerator(renderer);
  /** Call once, when everything stands. */
  const reflect = () => {
    rows.follow(200); ambient.intensity = LOOK.ambient;
    floor.visible = false; // its mirror belongs to the camera of the player
    const all = pmrem.fromScene(scene, 0, 0.1, 700, { position: new THREE.Vector3(beside(204, 0).x, 1.6, -204) }).texture;
    floor.visible = true;
    return all;
  };
  return {
    paints, reflect,
    update(s: number, eye: THREE.Vector3): void { rows.follow(s); dome.position.copy(eye); ambient.intensity = LOOK.ambient; },
  };
}

// ---------------------------------------------------------------- rooms without geometry

/** Interior mapping. The pane is flat. For each pixel the line of sight goes on into a box that is only a formula, and meets a wall, the floor, the ceiling or a piece of furniture there.
 *  So the side walls show when you look from the side. The number of the window picks size, colours, lamp, curtain and furniture. */
function rooms(furniture: THREE.Texture, at: any): any {
  return Fn((builder: any) => {
    if (builder.context.bare) return vec3(0);
    const id = cell.y.mul(8191).add(11).toVar(), pick = (k: number) => hash(id.add(k)) as any, shop = root.y.lessThan(1), high = select(shop, float(GROUND - 0.5), float(FLOOR - 0.35)) as any;
    const eye = unturned(positionWorld.sub(cameraPosition)).toVar(), way = eye.div(eye.length()).toVar(), from = positionGeometry.toVar(), deep = select(shop, float(6), pick(1).mul(1.8).add(2.8)) as any;
    const wide = select(shop, float(BAY * 0.55), pick(2).mul(0.5).add(1.25)) as any, z = way.z.min(-0.02);
    // Distance along the line of sight to each pair of walls, and the nearest of the three.
    const tx = way.x.sign().mul(wide).sub(from.x).div(select(way.x.abs().lessThan(1e-3), float(1e-3), way.x)).toVar(), ty = select(way.y.greaterThan(0), high, float(0.05)).sub(from.y).div(select(way.y.abs().lessThan(1e-3), float(1e-3), way.y)).toVar(), tz = deep.negate().div(z).toVar();
    const t = tx.min(ty).min(tz).toVar(), q = from.add(way.mul(t)).toVar();
    const side = tx.lessThan(ty.min(tz)), flat = ty.lessThan(tx.min(tz)), wall = mix(mix(vec3(0.62, 0.5, 0.36), vec3(0.36, 0.46, 0.44), pick(3)), vec3(0.6, 0.32, 0.24), pick(4).step(0.8)) as any;
    const paper = select(side, q.z, q.x), lines = paper.mul(9).fract().sub(0.5).abs().smoothstep(0.1, 0.3).mul(0.14).mul(pick(5).step(0.5)).oneMinus();
    const boards = q.x.mul(7).fract().smoothstep(0, 0.08).mul(0.4).add(0.6).mul(at(q.xz.mul(vec2(1, 0.15)), 0.7).r.mul(0.6).add(0.6));
    const paint = select(flat, select(way.y.greaterThan(0), vec3(0.7, 0.66, 0.6), vec3(0.28, 0.16, 0.09).mul(boards)), wall.mul(lines).mul(q.y.smoothstep(0.1, 0.13).mul(0.5).add(0.5))).toVar();
    // Two pictures on the back wall, or shelves of goods in a shop.
    const frame = vec2(q.x.sub(pick(6).sub(0.5)).abs(), q.y.sub(1.7).abs()), back = side.or(flat).not();
    paint.assign(select(back.and(frame.x.lessThan(0.34)).and(frame.y.lessThan(0.25)).and(shop.not()), mix(vec3(0.1, 0.16, 0.2), vec3(0.7, 0.5, 0.3), at(q.xy.add(id), 1.7).a).mul(frame.x.lessThan(0.3).and(frame.y.lessThan(0.21)).select(float(1), float(0.12))), paint));
    const shelf = q.y.mul(2.4), box = select(side, q.z, q.x).mul(pick(17).mul(7).add(4)).add(shelf.floor().mul(3.7)), goods = shelf.fract().smoothstep(0.08, 0.1).mul(box.fract().sub(0.5).abs().smoothstep(0.42, 0.48).oneMinus());
    const thing = hash(box.floor().add(300)).toVar(), tall = shelf.fract().smoothstep(thing.mul(0.45).add(0.37), thing.mul(0.45).add(0.4)).oneMinus(), dye = thing.mul(2.2).add(pick(18).mul(6.28)).add(vec3(0, 2.1, 4.2)).cos().mul(0.17).add(vec3(0.42, 0.36, 0.28)).mul(hash(box.floor().add(900)).mul(0.8).add(0.35));
    const wares = mix(vec3(0.1, 0.065, 0.04).mul(shelf.fract().smoothstep(0.2, 1).oneMinus().mul(0.8).add(0.2)), dye.mul(box.fract().sub(0.35).abs().smoothstep(0, 0.7).oneMinus().mul(0.7).add(0.45)), goods.mul(tall)) as any;
    paint.assign(select(shop.and(flat.not()).and(q.y.lessThan(2.55)), wares, paint));
    // The lamp hangs under the ceiling. Its light falls off to the corners.
    const lamp = vec3(pick(7).sub(0.5).mul(0.8), high.sub(0.5), deep.mul(-0.5)), gap = q.sub(lamp).length(), warm = mix(vec3(1, 0.6, 0.28), vec3(1, 0.86, 0.62), pick(8)).mul(select(pick(9).greaterThan(0.93), vec3(0.45, 0.65, 1.5), vec3(1))) as any;
    const light = float(2.3).div(gap.mul(gap).add(0.7)).add(0.12).toVar(), seen = paint.mul(light).toVar();
    // Furniture stands on two upright planes in the room: a person or a shelf in front of the wall moves against it.
    for (const [k, share] of [[20, 0.72], [30, 0.42]]) {
      const w = from.add(way.mul(deep.mul(-share).div(z))).toVar(), put_ = pick(k).sub(0.5).mul(1.2), u = w.x.sub(put_).div(2).add(0.5).toVar(), v = w.y.sub(0.05).div(2).toVar(), kind = pick(k + 1).mul(4).floor();
      const item = (texture(furniture, vec2(u.clamp(0.01, 0.99).add(kind).div(4), v.clamp(0.01, 0.99).oneMinus())) as any).level(0).toVar(), inside = u.greaterThan(0).and(u.lessThan(1)).and(v.greaterThan(0)).and(v.lessThan(1)).and(w.x.abs().lessThan(wide)).and(item.a.greaterThan(0.5)).and(pick(k + 2).greaterThan(share - 0.35));
      const g = w.sub(lamp).length();
      seen.assign(select(inside, item.rgb.mul(float(2).div(g.mul(g).add(0.7)).add(0.08)), seen));
    }
    const bulb = lamp.sub(from).cross(way).length(); // how far the line of sight passes the lamp
    seen.addAssign(vec3(bulb.smoothstep(0.13, 0.17).oneMinus().mul(5)));
    // Curtains hang 10 cm behind the pane and let some of the light through. A blind instead in every fifth window.
    const c = from.add(way.mul(float(-0.1).div(z))).toVar(), open = pick(10).mul(0.75).add(0.08), fold = sin(c.x.mul(46).add(sin(c.x.mul(13).add(id)).mul(2))).mul(0.22).add(0.78);
    const cloth_ = mix(vec3(0.75, 0.62, 0.45), mix(vec3(0.62, 0.2, 0.14), vec3(0.35, 0.42, 0.34), pick(11)), pick(12)).mul(fold).mul(c.y.mul(0.13).add(0.35)) as any, drawn = c.x.abs().greaterThan(open).and(pick(13).greaterThan(0.25)).and(shop.not());
    const slats = c.y.mul(22).fract().smoothstep(0.15, 0.4).mul(0.55).add(0.12), down = pick(14).lessThan(0.2).and(shop.not()).and(c.y.greaterThan(pick(15).mul(1.6).add(0.7)));
    seen.assign(select(down, vec3(0.62, 0.55, 0.42).mul(slats), select(drawn, cloth_, seen)));
    const power = select(shop, float(1.25), pick(16).mul(0.7).add(0.35)) as any;
    return seen.mul(warm).mul(power).mul(cell.z).add(select(drawn.or(down), vec3(0.006), vec3(0.0015))).mul(at(from.xy, 1.9).r.mul(0.3).add(0.8));
  })();
}

// ---------------------------------------------------------------- the road

function road(scene: THREE.Scene, at: any, slope: any, tar: THREE.Texture): THREE.Object3D {
  const strip = (offsets: [number, number][], step = 3) => {
    const pos: number[] = [], uvs: number[] = [], index: number[] = [], cols = offsets.length;
    for (let r = 0, s = -80; s < LENGTH + 280; r++, s += step) offsets.forEach(([d, y], c) => {
      const q = beside(s, d); pos.push(q.x, y, q.z); uvs.push(d + (y < KERB && Math.abs(d) >= HALF ? y : 0), s);
      if (r && c) { const i = r * cols + c; index.push(i - cols - 1, i - cols, i - 1, i - 1, i - cols, i); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals();
    return g;
  };
  const m = new THREE.MeshStandardNodeMaterial(), p = positionWorld, upright = (normalGeometry as any).y.lessThan(0.5), d = uv().x, s = uv().y, a = d.abs(), eye = p.sub(cameraPosition), far = eye.length();
  const walk = p.y.smoothstep(KERB - 0.02, KERB - 0.005), stone = texture(tar, select(upright, vec2(s, p.y), p.xz).div(1.5)) as any, wide = at(p.xz, 7.3), mid = at(p.xz, 2.1), huge = at(p.xz, 31);
  // Water collects where the road is low: along the kerb, in the two worn tracks, and in hollows.
  const track = a.sub(2.05).abs().smoothstep(0.1, 0.75).oneMinus(), gutter = a.sub(HALF).abs().smoothstep(0.05, 0.85).oneMinus();
  const level = wide.a.mul(0.5).add(huge.a.mul(0.55)).add(mid.r.mul(0.07)).sub(0.04), low = mix(level.add(track.mul(0.075)).add(gutter.mul(0.2)), wide.a.mul(0.5).add(huge.a.mul(0.45)).add(0.03), walk);
  const pool = low.add(stone.r.sub(0.5).mul(-0.035)).smoothstep(0.585, 0.625).toVar(), damp = low.smoothstep(0.3, 0.6);
  // Pavement: slabs of 0.6 by 0.9 m in rows, each with a shade of its own.
  const long = fit(1.24) / 2, row = s.div(long).floor().mod(LENGTH / long), across = a.sub(HALF + 0.16).div(0.86).add(row.mod(2).mul(0.5)), joint = across.fract().sub(0.5).abs().mul(0.86).max(s.div(long).fract().sub(0.5).abs().mul(0.62).add(0.12)).smoothstep(0.418, 0.426), slab = hash(row.add(900).mul(13).add(across.floor().add(40)).add(d.sign().mul(5)));
  const kerb = a.smoothstep(HALF + 0.15, HALF + 0.17).oneMinus(), seam = kerb.mul(s.div(fit(0.95)).fract().sub(0.5).abs().smoothstep(0.488, 0.494));
  if (on('textures')) {
    const patch = huge.r.smoothstep(0.5, 0.53), tone = mix(color(0x23221f), color(0x5a564e), stone.a.mul(0.8).add(mid.r.mul(0.25))).mul(mix(float(1), float(0.68), patch)).mul(track.mul(-0.2).add(1));
    const worn = mid.r.add(stone.r.mul(0.4)).smoothstep(0.52, 0.72), dash = a.smoothstep(0.06, 0.075).oneMinus().mul(s.div(6).fract().smoothstep(0.49, 0.5).oneMinus()), line = a.sub(HALF - 0.42).abs().smoothstep(0.045, 0.055).oneMinus();
    const tarred = mix(tone, color(0xb9b09a), dash.max(line).mul(worn));
    const paved = mix(color(0x4a4741), color(0x7d776b), slab.mul(0.6).add(mid.r.mul(0.4))).mul(stone.r.mul(0.5).add(0.72)).mul(joint.max(seam).mul(-0.7).add(1)).mul(kerb.mul(0.25).add(1));
    m.colorNode = mix(tarred, paved, walk).mul(mix(float(0.78), float(0.42), damp)).mul(pool.mul(-0.55).add(1));
  } else m.colorNode = mix(color(0x2c2b29), color(0x4f4b45), walk);
  const rain = on('rings') ? rings(p.xz, far) : vec2(0), wash = vec2(p.xz.sub(uniform(hero.jets).xz)).toVar(), gap = wash.length();
  // Water that the jets push away runs outwards in small, fast waves.
  const pushed = wash.div(gap.max(0.05)).mul(sin(gap.mul(15).sub(clock.mul(24))).mul(gap.mul(1.1).negate().exp()).mul(0.4)).mul(on('rings') ? 1 : 0);
  const rough = on('textures') ? slope(stone).mul(0.8).mul(walk.mul(-0.5).add(1)).add(slope(mid).mul(0.25)) : vec2(0), water = rain.add(pushed).add(slope(at(p.xz.add(clock.mul(vec2(0.13, 0.07))), 1.9)).mul(0.035)).toVar();
  const tilt = (mix(rough.add(rain.mul(0.25)), water, pool) as any).toVar();
  m.normalNode = transformNormalToView(select(upright, normalGeometry.add(vec3(0, tilt.x, tilt.y)), vec3(tilt.x.negate(), 1, tilt.y.negate())).normalize());
  const dull = on('textures') ? mix(mix(float(0.62), float(0.34), damp), float(0.05), pool).toVar() : float(0.4).toVar();
  m.roughnessNode = dull;
  if (on('mirror')) {
    // The road is flat, so one second picture from below the ground holds every reflection, also of signs that stand above the upper edge of the screen. Those are the brightest ones.
    const mirror = reflector({ resolutionScale: 0.5, generateMipmaps: true, bounces: false }) as any, base = mirror.reflector;
    mirror.target.rotation.x = -Math.PI / 2; scene.add(mirror.target);
    const draw = base.updateBefore.bind(base), plain = context({}) as any;
    // Corners and contact shadows are read from the picture of the player. In the mirror they would lie in the wrong places.
    base.updateBefore = (frame: any) => { const { renderer } = frame, before = renderer.contextNode; renderer.contextNode = plain; const done = draw(frame); renderer.contextNode = before; return done; };
    const way = eye.div(far), flatness = way.y.negate().clamp(0.01, 1);
    // The pavement lies higher than the mirror. Look a little lower there, as far as it matters for things 3 m behind the reflecting point.
    const q = p.add(vec3(way.x, way.y, way.z).mul(3)), there = (v: any) => { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(v, 1))).toVar(); return c.xy.div(c.w).mul(vec2(-0.5, -0.5)) as any; }, lift = there(q.sub(vec3(0, walk.mul(KERB * 2), 0))).sub(there(q));
    const push = vec2(tilt.x, tilt.y).mul(mix(float(0.05), float(0.2), pool)).mul(vec2(1, 0.6)).div(far.mul(0.12).add(1)), uv_ = mirror.uvNode.add(lift).add(push);
    // Wet asphalt is a thousand small mirrors that lean a little. Seen at a low angle they draw every light out into a long upright streak, so the blur is taller than wide.
    const blur = dull.smoothstep(0.03, 0.62).toVar(), tall = blur.mul(0.13).mul(flatness.mul(-0.6).add(1)), step = blur.mul(3.4).exp2().mul(1.6).div(screenSize.y);
    let sum: any = vec3(0);
    const looks: [number, number][] = [[-1, 0.06], [-0.62, 0.11], [-0.3, 0.17], [-0.08, 0.2], [0.1, 0.18], [0.34, 0.14], [0.66, 0.09], [1, 0.05]];
    for (const [k, share] of looks) { const t = mirror.sample(uv_.add(vec2(0, tall.mul(k).add(step)))); sum = sum.add(t.level(blur.mul(4.2)).rgb.min(24).mul(share)); }
    const facing = float(1).sub(way.negate().dot(vec3(tilt.x.negate(), 1, tilt.y.negate()).normalize()).saturate()).pow(5), share = float(0.02).add(facing.mul(0.98)).mul(mix(damp.mul(0.35).add(0.32), float(1), pool));
    m.emissiveNode = sum.mul(share).mul((normalGeometry as any).y.smoothstep(0.5, 0.9));
  }
  const mesh = new THREE.Mesh(mergeGeometries([
    strip([[-HALF, 0], [-2.2, 0], [0, 0], [2.2, 0], [HALF, 0]]),
    ...[-1, 1].map((k) => strip(([[HALF, 0], [HALF + 0.02, KERB - 0.015], [HALF + 0.04, KERB], [HALF + 0.17, KERB], [HALF + WALK + 5, KERB]] as [number, number][]).map(([x, y]) => [k * x, y] as [number, number]).sort((x, y) => x[0] - y[0]))),
  ]), m);
  mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
}

/** Rain rings. Each square of a grid gets one drop at a time, somewhere else each time. Its ring grows and gets weaker. Three grids of different sizes, and no grid can be seen. */
function rings(p: any, far: any): any {
  return Fn(() => {
    const sum = vec2(0).toVar();
    for (const [about, seed, life, k] of [[0.34, 1, 0.62, 1], [0.23, 40, 0.45, 0.8], [0.47, 90, 0.85, 1]]) {
      const size = fit(about), q = p.div(size).add(seed), box = q.floor(), id = box.x.add(box.y.mod(LENGTH / size).mul(311)).add(500000).toVar(), age = clock.div(life).add(hash(id)).toVar(), turn = id.add(age.floor().mul(1709)).toVar();
      const from = q.fract().sub(vec2(hash(turn.add(1)), hash(turn.add(2))).mul(0.4).add(0.3)).mul(size).toVar(), r = from.length().max(1e-4).toVar(), young = age.fract();
      const gap = r.sub(young.mul(size * 0.33)).toVar(), wave = sin(gap.mul(190)).mul(gap.mul(gap).mul(-3000).exp());
      sum.addAssign(from.div(r).mul(wave).mul(young.oneMinus().pow(1.5)).mul(k * 1.3));
    }
    return sum.mul(far.smoothstep(9, 26).oneMinus());
  })();
}
