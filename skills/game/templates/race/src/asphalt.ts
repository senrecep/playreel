// The road and what stands beside it: asphalt with patches, joints and tyre marks, water on it once it rains, kerbs, rails, arrows in the bends, two gantries.
import * as THREE from 'three/webgpu';
import {
  attribute, color, float, floor, Fn, hash, mix, normalView, positionGeometry, positionView, positionWorld, select, texture, time, transformNormalToView, uniform, uv, varying, vec2, vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bendAt, FINISH, heading, LENGTH, RAIL, roadHeight, spot, START, WIDE } from './track.ts';
import { makeRng } from './rng.ts';
import { level, shows } from './words.ts';

/** Broken stone in tar, a third of a metre of it: chips of 4 to 10 mm with flat tops that lean each its own way, and dark gaps. R: height, G and B: its slope, A: how light the chip is. */
function chips(): THREE.DataTexture {
  const N = 512, h = new Float32Array(N * N), data = new Uint8Array(N * N * 4), random = makeRng(5), byte = (v: number) => Math.min(255, Math.max(0, v * 255));
  const sizes = [44, 86].map((n) => ({ n, list: Array.from({ length: n * n }, () => [random(), random(), random(), random() - 0.5, random() - 0.5]) }));
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    h[k] = 0.1; data[k * 4 + 3] = 50 + random() * 40;
    for (const [i, { n, list }] of sizes.entries()) {
      const u = (x / N) * n, v = (y / N) * n, a = Math.floor(u), b = Math.floor(v);
      let one = 9, two = 9, best = list[0], dx = 0, dy = 0;
      for (let j = b - 1; j < b + 2; j++) for (let q = a - 1; q < a + 2; q++) {
        const c = list[((j + n) % n) * n + ((q + n) % n)], ex = u - q - c[0], ey = v - j - c[1], far = Math.hypot(ex, ey);
        if (far < one) { two = one; one = far; best = c; dx = ex; dy = ey; } else if (far < two) two = far;
      }
      const top = Math.min(1, (two - one) / 0.22); // the edge between two neighbours is a straight line, so a chip has corners
      if (best[2] < (i ? 0.25 : 0.45)) continue; // no chip here, but smaller ones or tar
      const high = top * (0.5 + best[2] * 0.4) + top * (dx * best[3] + dy * best[4]) * 0.9;
      if (high > h[k]) { h[k] = high; data[k * 4 + 3] = byte(0.22 + top * (0.2 + 0.3 * ((best[2] * 7.3) % 1)) + random() * 0.12); }
    }
  }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const at = (i: number, j: number) => h[((y + j + N) % N) * N + ((x + i + N) % N)];
    data[k * 4] = byte(h[k]); data[k * 4 + 1] = byte(0.5 + (at(1, 0) - at(-1, 0)) * 0.6); data[k * 4 + 2] = byte(0.5 + (at(0, 1) - at(0, -1)) * 0.6);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export function createRoad(scene: THREE.Scene, at: (p: any, size: number) => any, pebbles: THREE.Texture) {
  const pbr = level('pbr'), bumps = level('normal'), rain = level('ssr');
  const group = new THREE.Group(), extras = new THREE.Group(); // the plain start has only the road
  scene.add(group, extras);

  /** A band along the road between two distances from the middle. `uv` is metres to the right and metres along. */
  const band = (across: { d: number; y: number }[], from: number, to: number, step: number, raise = (_s: number) => 1) => {
    const pos: number[] = [], uvs: number[] = [], index: number[] = [], n = across.length;
    for (let s = from, r = 0; s <= to; s += step, r++) for (const [c, { d, y }] of across.entries()) {
      const [x, z] = spot(s, d);
      pos.push(x, roadHeight(s, d) + y * raise(s), z); uvs.push(d, s);
      if (r && c) { const i = r * n + c; index.push(i - n - 1, i - n, i - 1, i - 1, i - n, i); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals();
    return g;
  };

  // ---- the asphalt
  const m = new THREE.MeshStandardNodeMaterial(), p = uv() as any, d = p.x, s = p.y, far = positionView.z.negate(), wide = d.abs();
  const patch = at(vec2(d.mul(0.8), s), 13), large = at(vec2(d, s.mul(0.35)), 61);
  // Two layers of the same stone, turned against each other, so the eye finds no rows. The small pictures of a texture are flat, so grain fades by itself where it is smaller than a pixel.
  const stones = chips(), turned = (v: any, a: number) => vec2(v.x.mul(Math.cos(a)).sub(v.y.mul(Math.sin(a))), v.x.mul(Math.sin(a)).add(v.y.mul(Math.cos(a)))) as any;
  const grit = texture(stones, turned(p, 0.35).div(0.36)) as any, grit2 = texture(stones, turned(p, 1.9).div(0.53)) as any, blend = at(p, 3.1).a.smoothstep(0.4, 0.6) as any;
  const light = mix(float(0.42), mix(grit.a, grit2.a, blend), bumps).toVar(); // before the word "normal map" the colour is even
  // Repairs: long rectangles in another grey, one half of the road wide.
  const cell = vec2(floor(d.div(WIDE)), floor(s.div(23))), dice = hash(cell.x.add(cell.y.mul(7)).add(400)), inside = s.div(23).fract().sub(0.5).abs().smoothstep(0.18, 0.183).oneMinus().mul(dice.step(0.3).oneMinus());
  const joint = Fn(() => { // cracks and seams, 1 where the road is open
    const middle = d.add(at(vec2(d, s), 9).a.sub(0.5).mul(0.05)).abs().smoothstep(0.006, 0.03).oneMinus();
    const wander = at(vec2(d, s), 31).a.sub(0.5).mul(2.4), cross = s.add(wander).add(hash(floor(s.div(17))).mul(9)).div(17).fract().sub(0.5).abs().mul(17).smoothstep(0.008, 0.035).oneMinus().mul(hash(floor(s.div(17)).add(9)).step(0.62));
    const edge = s.div(23).fract().sub(0.5).abs().sub(0.1815).abs().mul(23).smoothstep(0.01, 0.045).oneMinus().mul(dice.step(0.3).oneMinus());
    return middle.max(cross).max(edge);
  })().toVar();
  const lines = wide.sub(WIDE - 0.28).abs().smoothstep(0.06, 0.075).oneMinus().mul(at(p, 1.1).r.mul(1.3).add(patch.a.mul(0.5)).smoothstep(0.35, 0.6)).toVar();
  // Rubber lies where everybody drives, and dark stripes where somebody braked or slid.
  const bend = varying(attribute('bend', 'float') as any) as any, lane = d.sub(bend.mul(170).clamp(-1, 1).mul(2.6)).toVar();
  const groove = lane.abs().sub(0.8).abs().smoothstep(0.1, 0.7).oneMinus();
  const streak = (shift: number, long: number) => { const k = floor(s.div(long)), off = hash(k.add(shift * 91 + 300)).sub(0.5).mul(3.2), there = hash(k.add(shift * 57 + 700)).step(0.42).oneMinus(), along = s.div(long).fract(); return lane.sub(off).sub(along.mul(along).mul(hash(k.add(shift)).sub(0.5)).mul(2.2)).abs().sub(0.8).abs().smoothstep(0.09, 0.14).oneMinus().mul(along.smoothstep(0, 0.15)).mul(along.smoothstep(0.55, 1).oneMinus()).mul(there); };
  const rubber = groove.mul(0.32).add(streak(1, 38).max(streak(2, 61)).max(streak(3, 27)).mul(0.62)).mul(light.mul(0.5).add(0.75)).clamp(0, 0.85).toVar();
  const tone = mix(color(0x55534f), color(0x7c7973), patch.a.mul(0.6).add(large.a.mul(0.4))).mul(mix(float(1), float(0.72), inside)).mul(light.mul(1.05).add(0.44));
  const dry = mix(mix(tone, color(0xd9d6cc), lines), color(0x141414), rubber.max(joint.mul(0.75)));
  // Water: a film everywhere, and puddles where the road sinks in, most of them in the grooves and at the edge.
  const pool = large.a.mul(0.55).add(at(vec2(d.mul(0.55), s.mul(0.16)), 5.2).a.mul(0.5)).add(groove.mul(0.07)).add(wide.smoothstep(3.2, 5).mul(0.08)).toVar();
  const puddle = pool.smoothstep(0.52, 0.68).mul(rain).toVar(), film = pool.smoothstep(0.36, 0.56).mul(rain).toVar();
  const soaked = dry.mul(mix(vec3(1), vec3(0.4, 0.41, 0.43), rain)).mul(mix(float(1), float(0.55), puddle));
  m.colorNode = mix(color(0x6a6a6a), soaked, pbr) as any;
  m.roughnessNode = mix(float(0.9), mix(mix(float(0.9).sub(rubber.mul(0.2)), float(0.42), rain), mix(float(0.26), float(0.07), puddle), film), pbr) as any;
  // Rings of drops: squares of a grid, each with one ring at a time at a place of its own.
  const rings = Fn(() => {
    const sum: any = vec2(0).toVar();
    for (const [size, pace, seed] of [[0.34, 1.7, 3], [0.23, 2.3, 41], [0.47, 1.3, 77]]) {
      const q = p.div(size).add(seed), id = floor(q) as any, n = id.x.add(id.y.mul(131)).add(5000), t = time.mul(pace).add(hash(n)).toVar(), k = n.add(floor(t).mul(17));
      const from = q.fract().sub(vec2(hash(k), hash(k.add(1))).mul(0.5).add(0.25)), r = from.length().max(1e-3), age = t.fract(), edge = r.sub(age.mul(0.42)).div(0.045);
      sum.addAssign(from.div(r).mul(edge.mul(3).sin()).mul(edge.mul(edge).negate().exp()).mul(age.oneMinus().pow(2)));
    }
    return sum.mul(far.smoothstep(7, 24).oneMinus());
  })();
  const slope = (t: any) => t.gb.sub(0.5) as any;
  const soft = (size: number) => slope((at(p, size) as any).bias(3.5)) as any; // the sharp picture has ridges of a hand's width, and wet asphalt with those is wrinkled skin
  const wave = soft(7.5).mul(0.09).add(soft(17).mul(0.07)); // long and flat: this is what makes a mirrored lamp a tall streak
  const rough = mix(turned(slope(grit), -0.35), turned(slope(grit2), -1.9), blend as any).mul(0.9).mul(mix(mix(float(1), float(0.34), film), float(0.02), puddle));
  const tilt = (rough as any).add(wave.mul(mix(float(1), float(0.25), puddle))).add(vec2(d.sign(), 0).mul(d.abs().smoothstep(0, 0.02)).mul(joint).mul(0.4).mul(rain.oneMinus())).add(rings.mul(film).mul(level('particles')).mul(0.16));
  const k = varying(attribute('lean', 'vec2') as any) as any; // the way of the road, to turn its right and its ahead into the world
  m.normalNode = mix(normalView, transformNormalToView(vec3(tilt.x.mul(k.x).add(tilt.y.mul(k.y)).negate(), 1, tilt.x.mul(k.y).sub(tilt.y.mul(k.x)).negate()).normalize()), bumps).normalize() as any;
  const asphalt = band([-WIDE, -4.6, -3, -1.5, 0, 1.5, 3, 4.6, WIDE].map((x) => ({ d: x, y: 0 })), -100, LENGTH + 100, 1.5);
  const along = asphalt.attributes.uv, bends = new Float32Array(along.count), leans = new Float32Array(along.count * 2);
  for (let i = 0; i < along.count; i++) { const h = heading(along.getY(i)); bends[i] = bendAt(along.getY(i)); leans.set([Math.cos(h), Math.sin(h)], i * 2); }
  asphalt.setAttribute('bend', new THREE.BufferAttribute(bends, 1)); asphalt.setAttribute('lean', new THREE.BufferAttribute(leans, 2));
  const road = new THREE.Mesh(asphalt, m);
  road.receiveShadow = true; group.add(road);

  // ---- crushed stone between the asphalt and the grass
  const loose = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 }), stone = texture(pebbles, p.div(0.15)) as any, stone2 = texture(pebbles, p.div(0.33).add(0.4)) as any, worn2 = at(vec2(d, s), 3.7), trodden = wide.smoothstep(5, 6.4).oneMinus();
  loose.colorNode = mix(vec3(0.1), mix(color(0x45433f), color(0x99948b), stone.a.mul(0.5).add(stone2.a.mul(0.3)).add(worn2.r.mul(0.2))).mul(worn2.a.mul(0.5).add(0.6)).mul(mix(float(1), float(0.7), trodden)).mul(mix(float(1), float(0.45), rain)), pbr) as any;
  loose.opacityNode = wide.add(worn2.a.sub(0.5).mul(1.6)).add(stone.a.mul(0.25)).step(7.1).oneMinus() as any;
  loose.roughnessNode = mix(float(0.92), float(0.5), rain) as any;
  loose.normalNode = mix(normalView, transformNormalToView(vec3(slope(stone).x.add(slope(stone2).x), 1.2, slope(stone).y.add(slope(stone2).y).negate()).normalize()), bumps).normalize() as any;
  for (const side of [-1, 1]) {
    const row = [4.97, 5.6, 6.3, 7.2, 8.1].map((x, i) => ({ d: x * side, y: [-0.012, 0.03, 0.05, 0.06, 0.05][i] }));
    const strip = new THREE.Mesh(band(side > 0 ? row : row.reverse(), -100, LENGTH + 100, 3), loose); strip.receiveShadow = true; extras.add(strip);
  }

  // ---- a flat field for the plain start
  const sheet = new THREE.PlaneGeometry(6000, LENGTH + 2600, 1, 400).rotateX(-Math.PI / 2).translate(0, 0, -LENGTH / 2), up = sheet.attributes.position;
  for (let i = 0; i < up.count; i++) up.setY(i, roadHeight(-up.getZ(i), 5) - 0.06);
  const lawn = new THREE.Mesh(sheet, new THREE.MeshStandardNodeMaterial({ color: 0x4f8a3c, roughness: 1 }));
  lawn.receiveShadow = true; scene.add(lawn);

  // ---- kerbs on the inside of the bends
  const worn = at(p.add(vec2(3, 0)), 1.4), stripe = s.div(2.4).fract().step(0.5).oneMinus();
  const paint = new THREE.MeshStandardNodeMaterial();
  paint.colorNode = mix(mix(color(0xd8d4c8), color(0xa81d18), stripe), color(0x3c3a38), mix(float(0), worn.a.smoothstep(0.5, 0.8).mul(0.55), pbr)).mul(mix(float(1), float(0.62), rain)) as any;
  paint.roughnessNode = mix(float(0.75), float(0.24), rain) as any;
  for (const side of [-1, 1]) {
    let from = NaN;
    for (let q = START; q < FINISH + 40; q += 2) {
      const on = bendAt(q) * side > 0.0062;
      if (on && Number.isNaN(from)) from = q;
      if (on || Number.isNaN(from)) continue;
      const a = from - 8, b = q + 6;
      from = NaN;
      if (b - a < 24) continue;
      const row = [{ d: 4.98, y: 0.005 }, { d: 5.06, y: 0.035 }, { d: 5.5, y: 0.075 }, { d: 5.62, y: 0.05 }, { d: 5.66, y: -0.06 }].map((o) => ({ d: o.d * side, y: o.y }));
      const kerb = new THREE.Mesh(band(side > 0 ? row : row.reverse(), a, b, 1.5, (t) => Math.min(1, (t - a) / 4, (b - t) / 4)), paint);
      kerb.receiveShadow = true; extras.add(kerb);
    }
  }

  // ---- rails: a folded sheet on posts, on both sides
  const zinc = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), rust = at(positionWorld.xz.add(positionWorld.y), 2.7), streaks = at(vec2(s, positionWorld.y.mul(0.2)), 1.9);
  zinc.colorNode = mix(color(0x9a9c9e), mix(mix(color(0x8d9296), color(0xb4b8ba), streaks.r), color(0x5b4030), rust.a.smoothstep(0.62, 0.86).mul(0.6)), pbr) as any;
  zinc.roughnessNode = mix(float(0.7), mix(float(0.52), float(0.3), rain), pbr) as any; zinc.metalnessNode = mix(float(0), float(0.75).sub(rust.a.smoothstep(0.62, 0.86).mul(0.6)), pbr) as any;
  const fold = [[0.02, 0.44], [0.055, 0.47], [0.055, 0.54], [0.0, 0.585], [0.0, 0.615], [0.055, 0.66], [0.055, 0.73], [0.02, 0.76]];
  const posts: THREE.Matrix4[] = [], o = new THREE.Object3D();
  for (const side of [-1, 1]) {
    const row = fold.map(([out, y]) => ({ d: side * (RAIL + 0.1 - out), y }));
    const rail = new THREE.Mesh(band(side > 0 ? row : row.reverse(), -60, LENGTH + 60, 2), zinc);
    rail.castShadow = rail.receiveShadow = true; extras.add(rail);
    for (let q = -60; q < LENGTH + 60; q += 4) { const [x, z] = spot(q, side * (RAIL + 0.2)); o.position.set(x, roadHeight(q, RAIL) + 0.32, z); o.rotation.y = -heading(q); o.scale.set(1, 1, 1); o.updateMatrix(); posts.push(o.matrix.clone()); }
  }
  const many = (g: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[]) => { const mesh = new THREE.InstancedMesh(g, material, list.length); list.forEach((q, i) => mesh.setMatrixAt(i, q)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; extras.add(mesh); };
  many(new THREE.BoxGeometry(0.1, 0.95, 0.14), zinc, posts);

  // ---- arrows on the outside of the sharp bends
  const board = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }), b = positionGeometry, arrow = b.x.mul(varying(attribute('way', 'float') as any) as any).add(b.y.sub(0).abs().mul(0.9)).add(0.1).abs().smoothstep(0.12, 0.13).oneMinus();
  board.colorNode = mix(color(0xe8e6de), color(0xb01a16), arrow.oneMinus()) as any;
  const signs: THREE.Matrix4[] = [], ways: number[] = [];
  for (let q = START + 40; q < FINISH; q += 9) {
    const c = bendAt(q + 6);
    if (Math.abs(c) < 0.0125) continue;
    const side = -Math.sign(c), [x, z] = spot(q, side * (RAIL + 0.55));
    o.position.set(x, roadHeight(q, RAIL) + 1.25, z); o.rotation.y = -heading(q) + side * 0.35; o.scale.set(1, 1, 1); o.updateMatrix(); signs.push(o.matrix.clone()); ways.push(-Math.sign(c));
  }
  const plate = new THREE.BoxGeometry(0.75, 0.75, 0.03);
  plate.setAttribute('way', new THREE.InstancedBufferAttribute(Float32Array.from(ways), 1));
  many(plate, board, signs);
  many(new THREE.BoxGeometry(0.06, 1.3, 0.06), zinc, signs.map((q) => q.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.95, -0.05))));

  // ---- two gantries: a frame of tubes, a sign, and the five red lamps
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x2b2e33, roughness: 0.45, metalness: 0.6 }), lamps = uniform(0) as any;
  const gate = (q: number, word: string) => {
    const root = new THREE.Group(), [x, z] = spot(q, 0), parts: THREE.BufferGeometry[] = [], half = RAIL + 0.9, bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number) => {
      const from = new THREE.Vector3(x0, y0, z0), way = new THREE.Vector3(x1, y1, z1).sub(from), g = new THREE.CylinderGeometry(r, r, way.length(), 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())); g.translate(...from.addScaledVector(way, 0.5).toArray()); parts.push(g);
    };
    for (const [y, dz] of [[5.2, -0.25], [5.2, 0.25], [6.1, -0.25], [6.1, 0.25]]) bar(-half, y, dz, half, y, dz, 0.045);
    for (const side of [-1, 1]) for (const dz of [-0.25, 0.25]) bar(side * half, -0.6, dz, side * half, 6.1, dz, 0.06);
    for (let i = 0; i < 14; i++) { const a = -half + (i * 2 * half) / 14, c = a + (2 * half) / 14; for (const dz of [-0.25, 0.25]) bar(a, i % 2 ? 5.2 : 6.1, dz, c, i % 2 ? 6.1 : 5.2, dz, 0.025); }
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) bar(side * half, i * 0.62, i % 2 ? -0.25 : 0.25, side * half, (i + 1) * 0.62, i % 2 ? 0.25 : -0.25, 0.022);
    const frame = new THREE.Mesh(mergeGeometries(parts), steel); frame.castShadow = true; root.add(frame);
    const pen = Object.assign(document.createElement('canvas'), { width: 1024, height: 96 }).getContext('2d')!;
    pen.fillStyle = '#15181d'; pen.fillRect(0, 0, 1024, 96);
    for (let i = 0; i < 128; i++) { pen.fillStyle = (i + Math.floor(i / 2)) % 2 ? '#e9e6dc' : '#15181d'; const cx = i % 64 < 32 ? Math.floor((i % 64) / 2) * 16 : 1024 - 256 + Math.floor(((i % 64) - 32) / 2) * 16; pen.fillRect(cx, (i % 2) * 48 + (Math.floor(cx / 16) % 2) * 24, 16, 24); }
    pen.fillStyle = '#e9e6dc'; pen.font = '700 78px system-ui, sans-serif'; pen.textAlign = 'center'; pen.fillText(word, 512, 76, 480);
    const cloth = new THREE.CanvasTexture(pen.canvas); cloth.colorSpace = THREE.SRGBColorSpace; cloth.anisotropy = 8;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 0.04), new THREE.MeshStandardNodeMaterial({ map: cloth, roughness: 0.7 })); banner.position.set(0, 5.65, 0.32); banner.castShadow = true; root.add(banner);
    root.position.set(x, roadHeight(q, 0), z); root.rotation.y = -heading(q); extras.add(root);
    return root;
  };
  const start = gate(START + 12, 'START');
  gate(FINISH, 'FINISH');
  const bulb = new THREE.MeshStandardNodeMaterial({ color: 0x1a0505, roughness: 0.3 }), id = attribute('id', 'float') as any;
  bulb.emissiveNode = vec3(1, 0.02, 0.01).mul(select(id.lessThan(lamps), float(26), float(0))) as any;
  const round = mergeGeometries(Array.from({ length: 10 }, (_, i) => { const g = new THREE.SphereGeometry(0.15, 16, 10); g.scale(1, 1, 0.5); g.translate(((i % 5) - 2) * 0.62, i < 5 ? 0 : -0.4, 0.1); g.setAttribute('id', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i % 5), 1)); return g; }));
  const row = new THREE.Mesh(round, bulb), box = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.95, 0.12), steel);
  row.position.set(0, 4.65, 0.35); box.position.set(0, 4.45, 0.33); start.add(row, box);

  return {
    materials: { road: m },
    /** `burning` red lamps over the start. */
    update(burning: number): void {
      lamps.value = burning;
      extras.visible = shows('blender'); lawn.visible = !extras.visible;
    },
  };
}
