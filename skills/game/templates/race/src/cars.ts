// The cars: boxes first, then the model of blender/car.py, then paint, carbon, rubber and glass. All cars of a kind of part are drawn in one call.
// A real model instead: load its GLB here, give its materials the names below, and record its licence (playreel:assets).
import * as THREE from 'three/webgpu';
import {
  attribute, color, float, floor, Fn, hash, mix, normalGeometry, normalView, positionGeometry, positionView, select, sin, texture, transformNormalToView, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { createField } from './light.ts';
import { CAR, type Car, type State } from './sim.ts';
import { roadHeight } from './track.ts';
import { level, off, shows } from './words.ts';

/** Main colour, second colour and number of each car. The first is the player's. */
export const TEAMS = [
  { main: 0xa50d0b, second: 0xf2eee4, number: '7' }, { main: 0x0d3fa8, second: 0xf0b400, number: '21' }, { main: 0xe9e7e0, second: 0x0b6e5a, number: '4' },
  { main: 0xef7a08, second: 0x16181c, number: '63' }, { main: 0x14171b, second: 0xb8e024, number: '18' }, { main: 0xf0c30a, second: 0x7a1020, number: '35' },
];
const AXLES = [-1.42, 1.33], TRACK = 0.8, FAR = 48;
const files = import.meta.glob<string>('./art/*.glb', { eager: true, query: '?url&inline', import: 'default' });
const bytes = (path: string) => Uint8Array.from(atob(files[path].slice(files[path].indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;

/** Numbers of all cars in one picture, six squares in a row. */
function numbers(): THREE.Texture {
  const pen = Object.assign(document.createElement('canvas'), { width: 768, height: 128 }).getContext('2d')!;
  pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = 'italic 800 104px system-ui, sans-serif';
  TEAMS.forEach(({ number }, i) => pen.fillText(number, i * 128 + 62, 70, 118));
  const t = new THREE.CanvasTexture(pen.canvas); t.anisotropy = 8;
  return t;
}

export async function createCars(scene: THREE.Scene, field: ReturnType<typeof createField>, at: (p: any, size: number) => any) {
  const model = await new GLTFLoader().parseAsync(bytes('./art/car.glb'), ''), rain = level('ssr'), bumps = level('normal'), time = uniform(0);
  const who = varying(attribute('who', 'float') as any) as any, p = positionGeometry as any, n = normalGeometry as any, far = positionView.z.negate();
  const mainOf = field.paint.element(who.add(0.5).toInt()) as any, seconds = TEAMS.map((t) => new THREE.Color(t.second));
  const secondOf = seconds.reduce((rest: any, c, i) => select(who.sub(i).abs().lessThan(0.5), vec3(c.r, c.g, c.b), rest), vec3(1)) as any;

  // ---- paint: colour, flakes under a clear coat, gaps between the panels, stripes and numbers, all by the place on the car
  const print = numbers(), side = n.x.abs().step(0.6), on = (cx: any, cy: any, size: number) => {
    const u = vec2(cx, cy).div(size).add(0.5) as any, inside = u.x.step(0).mul(u.x.step(1).oneMinus()).mul(u.y.step(0)).mul(u.y.step(1).oneMinus());
    return (texture(print, vec2(u.x.clamp(0.01, 0.99).add(floor(who.add(0.5))).div(6), u.y)) as any).a.mul(inside);
  };
  const flip = p.x.sign(), door = vec2(p.z.sub(0.02).mul(flip.negate()), p.y.sub(0.36)), nose = vec2(p.x, p.z.add(1.38).negate()), fin = vec2(p.z.sub(1.72).mul(flip.negate()), p.y.sub(0.83));
  const disc = door.length().smoothstep(0.205, 0.212).oneMinus().mul(side).max(nose.length().smoothstep(0.205, 0.212).oneMinus().mul(n.y.step(0.5)));
  const digits = on(door.x, door.y, 0.33).mul(side).max(on(nose.x, nose.y, 0.33).mul(n.y.step(0.5))), tail = on(fin.x, fin.y, 0.22).mul(p.x.abs().step(0.02).oneMinus()).mul(p.z.step(0.9));
  // Three ways to share two colours: a band over the middle, a wave along the side, a dark nose.
  const kind = floor(hash(who.add(3)).mul(3)), line = (v: any, a: number, b: number) => v.smoothstep(a, a + 0.006).mul(v.smoothstep(b, b + 0.006).oneMinus());
  const band = line(p.x.abs(), -1, 0.13).add(line(p.x.abs(), 0.165, 0.19)), sweep = p.y.add(p.z.mul(0.13)).add(sin(p.z.mul(1.5)).mul(0.07)), wave = line(sweep, -1, 0.3).add(line(sweep, 0.34, 0.365)), front = p.z.add(p.x.abs().mul(0.7)).smoothstep(-1.115, -1.11).oneMinus();
  const second = select(kind.lessThan(0.5), band, select(kind.lessThan(1.5), wave, front.max(line(p.z.sub(p.x.abs().mul(0.5)), 1.5, 1.62)))).clamp(0, 1);
  const gap = (v: any) => v.abs().smoothstep(0.0025, 0.007).oneMinus() as any, body = p.y.step(0.98).oneMinus();
  const gaps = gap(p.z.add(0.74)).max(gap(p.z.sub(0.70)).mul(p.x.abs().step(0.33))).max(gap(p.x.abs().sub(0.47)).mul(p.z.step(-0.74).oneMinus())).max(gap(p.y.sub(0.205)).mul(side).mul(p.z.abs().step(0.95).oneMinus())).mul(body);
  const pins = [[0.62, -0.80], [0.30, -0.80], [0.62, 0.77], [0.88, 0.77]].reduce((sum: any, [x, z]) => sum.max(vec2(p.x.abs().sub(x), p.z.sub(z)).length().smoothstep(0.011, 0.014).oneMinus()), float(0)).mul(n.y.step(0.4));
  // Slots over the wheels let the air out.
  const slot = p.z.add(1.30).div(0.055), slots = slot.fract().sub(0.5).abs().smoothstep(0.2, 0.26).oneMinus().mul(line(p.x.abs(), 0.70, 0.9)).mul(line(p.z, -1.56, -1.23)).mul(n.y.step(0.5)).toVar();
  const dirt = at(vec2(p.z.add(who.mul(3)), p.y.add(p.x)), 0.9).a.smoothstep(0.35, 0.8).mul(p.y.smoothstep(0.1, 0.55).oneMinus()).mul(0.55).add(p.z.smoothstep(1.2, 2.3).mul(0.12)).toVar();
  const lacquer = mix(mix(mix(mainOf.rgb, secondOf, second), color(0xf4f2ec), disc), color(0x0c0d0f), digits.max(tail.mul(0))) as any;
  const coat = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 0.12 }); // the coat mirrors, the colour under it hardly does
  coat.colorNode = mix(mix(mix(lacquer, color(0xf4f2ec), tail), color(0x050505), gaps.mul(0.85).max(slots)), color(0x2e2822), dirt.mul(0.7)).mul(pins.mul(0.5).oneMinus()) as any;
  coat.metalnessNode = float(0.18).mul(disc.max(digits).oneMinus()).mul(gaps.max(slots).oneMinus()) as any;
  coat.roughnessNode = mix(float(0.36), float(0.8), dirt.max(slots)) as any;
  // All of a white sky in the coat makes red paint pink. In the dry it mirrors less than real lacquer does.
  (coat as any).clearcoatNode = gaps.max(slots).max(dirt).oneMinus().mul(mix(float(0.42), float(0.9), rain));
  const grain = floor(p.mul(520)) as any, g1 = hash(grain.x.add(grain.y.mul(57)).add(grain.z.mul(131)).add(9000)), g2 = hash(grain.x.mul(3).add(grain.y.mul(17)).add(grain.z.mul(29)).add(7000));
  const flakes = vec3(g1.sub(0.5), g2.sub(0.5), g1.add(g2).fract().sub(0.5)).mul(0.07).mul(far.smoothstep(4, 16).oneMinus()); // so little that nobody sees single grains: more looks like cast iron
  const dent = vec3(0, 0, 1).mul(p.z.add(0.74).sign().mul(gap(p.z.add(0.74))).add(p.z.sub(0.70).sign().mul(gap(p.z.sub(0.70))))).mul(0.6);
  // Water on the clear coat, once it rains. Round drops with smooth lacquer between them: each cell of a grid may hold one, at a place and of a size of its own. A noise picture instead makes hammered metal.
  const drops = (q: any, cell: number, share: number) => {
    const c = q.div(cell).floor().toVar(), pick = (k: number) => hash(c.x.mul(37).add(c.y.mul(911)).add(k).add(50000)) as any, r = pick(1).mul(0.17).add(0.12), to = q.div(cell).fract().sub(0.5).sub(vec2(pick(2), pick(3)).sub(0.5).mul(0.42)).div(r) as any;
    return to.mul(to.dot(to).lessThan(1).select(float(1), float(0))).mul(pick(4).lessThan(share).select(float(1), float(0)));
  };
  // Runs: the wind of the ride pushes a drop back over the car, and it leaves a thin wet line.
  const flat2 = select(side.greaterThan(0.5), p.zy, p.zx).toVar() as any, lane = flat2.y.add(at(flat2, 0.8).r.sub(0.5).mul(0.03)).div(0.045).toVar(), own = hash(lane.floor().add(4000).add(who.mul(60))) as any, run = flat2.x.div(1.1).sub(time.mul(own.mul(0.5).add(0.25))).add(own.mul(7)).fract(), across = lane.fract().sub(0.5).div(mix(float(0.09), float(0.2), run.smoothstep(0.955, 0.985))).toVar();
  const running = across.mul(across.abs().lessThan(1).select(float(1), float(0))).mul(run.smoothstep(0.55, 0.95)).mul(own.lessThan(0.45).select(float(1), float(0))).mul(run.smoothstep(0.988, 1).oneMinus());
  const water = drops(flat2, 0.034, 0.62).add(drops(flat2.add(0.31), 0.019, 0.5).mul(0.8)).add(vec2(0, running)).mul(rain).mul(far.smoothstep(4, 12).oneMinus()).mul(0.62).toVar() as any;
  coat.normalNode = mix(normalView, transformNormalToView(n.add(flakes).add(dent).normalize()), bumps).normalize() as any;
  coat.clearcoatNormalNode = mix(normalView, transformNormalToView(n.add(dent).add(select(side.greaterThan(0.5), vec3(0, water.y, water.x), vec3(water.y, 0, water.x))).normalize()), bumps).normalize() as any;

  // ---- carbon: threads over and under, two by two, seen through a thin coat
  const weave = Fn(() => {
    const q = select(n.y.abs().greaterThan(0.6), p.xz, select(n.x.abs().greaterThan(0.6), p.zy, p.xy)).mul(170).toVar(), c = (floor(q) as any).toVar();
    const over = c.x.add(c.y).mod(4).step(1.5).oneMinus().toVar(), f = q.fract().sub(0.5) as any;
    return vec4(mix(f.x, float(0), over), mix(float(0), f.y, over), over, 1);
  })().toVar();
  const near = far.smoothstep(3, 13).oneMinus(), carbon = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 0.7, clearcoatRoughness: 0.12 });
  carbon.colorNode = mix(vec3(0.028), mix(vec3(0.016), vec3(0.05), weave.z), near) as any; carbon.roughnessNode = float(0.42) as any; carbon.metalnessNode = float(0.2) as any;
  carbon.normalNode = mix(normalView, transformNormalToView(n.add(vec3(weave.x, weave.y, weave.x.add(weave.y)).mul(0.9).mul(near)).normalize()), bumps).normalize() as any;
  carbon.clearcoatNormalNode = normalView;

  // ---- rubber: worn in the middle, a coloured line and letters on the side, wet where it rolls
  const rubber = new THREE.MeshStandardNodeMaterial(), r = p.yz.length(), angle = p.z.atan(p.y), tread = p.x.abs().step(0.108).oneMinus().mul(r.step(0.32));
  const groove = sin(angle.mul(46).add(p.x.abs().mul(40))).smoothstep(0.72, 0.95).mul(tread).max(gap(p.x.abs().sub(0.035)).mul(tread)), ring = line(r, 0.291, 0.298).mul(tread.oneMinus()), text = sin(angle.mul(60)).step(0).oneMinus().mul(sin(angle.mul(2)).step(0.75)).mul(line(r, 0.268, 0.284)).mul(tread.oneMinus());
  rubber.colorNode = mix(mix(color(0x1b1b1c), color(0x232322), at(vec2(angle, p.x), 0.8).r), color(0x050505), groove).add(vec3(0.75, 0.68, 0.2).mul(ring.add(text).mul(0.5)));
  rubber.roughnessNode = mix(float(0.86), float(0.36), rain.mul(tread.mul(0.7).add(0.3))) as any;
  rubber.normalNode = mix(normalView, transformNormalToView(n.add(vec3(at(vec2(angle.mul(3), p.x.mul(8)), 1).gb.sub(0.5).mul(0.35), 0)).normalize()), bumps).normalize() as any;

  const plain = (paint: any, roughness: number, metalness = 0) => { const m = new THREE.MeshStandardNodeMaterial({ roughness, metalness }); m.colorNode = paint; return m; };
  const brake = mainOf.w, glow = (paint: any, much: any) => { const m = plain(paint, 0.25); m.emissiveNode = paint.mul(much); return m; };
  const glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x11161a, roughness: 0.03, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
  const helmet = plain(mix(vec3(0.72), mainOf.rgb, line(p.y, 0.965, 1.02).add(line(p.x.abs(), -1, 0.022)).clamp(0, 1)), 0.12), suit = plain(mix(secondOf.mul(0.55), vec3(0.03), at(p.xy, 0.5).a.mul(0.6)), 0.85);
  const kinds: Record<string, THREE.Material> = {
    Paint: coat, Carbon: carbon, Rubber: rubber, Dark: plain(vec3(0.035), 0.5), Metal: plain(vec3(0.52, 0.53, 0.55), 0.3, 1), Rim: plain(vec3(0.36, 0.35, 0.33), 0.32, 0.6), Glass: glass, Lens: plain(vec3(0.012), 0.06), Helmet: helmet, Suit: suit,
    LampWhite: glow(vec3(1, 0.95, 0.86), mix(float(5), float(34), rain)), LampRed: glow(vec3(1, 0.012, 0.006), mix(float(1.6), float(2.8), rain).add(brake.mul(6))),
  };
  /** The same parts before the word PBR: a colour each, and nothing else. */
  const flat = Object.fromEntries(Object.keys(kinds).map((name) => [name, plain(({ Paint: mainOf.rgb, Carbon: vec3(0.06), Rubber: vec3(0.05), Dark: vec3(0.03), Metal: vec3(0.45), Rim: vec3(0.25), Glass: vec3(0.1), Lens: vec3(0.05), Helmet: vec3(0.75), Suit: vec3(0.1, 0.13, 0.3), LampWhite: vec3(0.9), LampRed: vec3(0.6, 0.03, 0.03) } as any)[name], 0.7)]));

  // ---- the parts, one mesh for each material
  interface Set { meshes: { mesh: THREE.InstancedMesh; name: string }[]; ids: THREE.InstancedBufferAttribute }
  const parts = (names: string, most: number, twice: boolean): Set => {
    const ids = new THREE.InstancedBufferAttribute(new Float32Array(most), 1), by = new Map<string, THREE.BufferGeometry[]>();
    model.scene.updateMatrixWorld(true);
    model.scene.getObjectByName(names)!.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const name = ((o as THREE.Mesh).material as THREE.Material).name, g = (o as THREE.Mesh).geometry.clone().rotateY(Math.PI), pos = g.attributes.position, nor = g.attributes.normal;
      const list = by.get(name) ?? []; by.set(name, list); list.push(g);
      if (!twice) return;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 1e-4) { const y = nor.getY(i), z = nor.getZ(i), l = Math.hypot(y, z); if (l > 0.3) nor.setXYZ(i, 0, y / l, z / l); } // no seam down the middle
      const other = g.clone(), op = other.attributes.position, on_ = other.attributes.normal, ix = other.index!;
      for (let i = 0; i < op.count; i++) { op.setX(i, -op.getX(i)); on_.setX(i, -on_.getX(i)); }
      for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
      list.push(other);
    });
    return { ids, meshes: [...by].map(([name, list]) => {
      const g = mergeGeometries(list); g.setAttribute('who', ids);
      const mesh = new THREE.InstancedMesh(g, kinds[name], most);
      mesh.castShadow = name !== 'Glass'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      return { mesh, name };
    }) };
  };
  const close = parts('near', TEAMS.length, true), away = parts('far', TEAMS.length, true), wheels = parts('wheel', TEAMS.length * 4, false);
  const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
  const crate = (list: THREE.BufferGeometry[], name: string): Set => {
    const ids = new THREE.InstancedBufferAttribute(new Float32Array(TEAMS.length), 1), g = mergeGeometries(list); g.setAttribute('who', ids);
    const mesh = new THREE.InstancedMesh(g, flat[name], TEAMS.length); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return { ids, meshes: [{ mesh, name }] };
  };
  const boxes = [crate([box(1.9, 0.5, 4.6, 0, 0.5, 0), box(1.3, 0.42, 1.7, 0, 0.96, 0.3)], 'Paint'), crate(AXLES.flatMap((z) => [-0.85, 0.85].map((x) => box(0.3, 0.66, 0.66, x, 0.33, z))), 'Rubber')];

  const o = new THREE.Object3D(), w = new THREE.Object3D(), lean = TEAMS.map(() => ({ pitch: 0, roll: 0 }));
  o.rotation.order = w.rotation.order = 'YXZ';
  const put = (set: Set, i: number, k: number, m: THREE.Matrix4) => { set.ids.setX(k, i); for (const { mesh } of set.meshes) mesh.setMatrixAt(k, m); };
  const place = (car: Car, to: THREE.Vector4) => to.set(car.x, roadHeight(car.s, car.d), car.z, car.turn);
  const spot = new THREE.Vector4(), none = new THREE.Matrix4(), nothing = new THREE.Vector3();
  return {
    place, body: o,
    update({ cars }: State, dt: number, clock: number, eye: THREE.Vector3): void {
      time.value = clock;
      // Each car keeps its place in the lists, also while it is not drawn: another place would give it the past of another car, and the motion blur smears it for one picture.
      const real = shows('blender'), count = { close: 0, away: 0, wheels: 0 };
      cars.forEach((car, i) => {
        if (i >= TEAMS.length) return;
        place(car, spot);
        const soft = 1 - Math.exp(-dt * 7), at_ = lean[i], slope = (roadHeight(car.s + 1.4, 0) - roadHeight(car.s - 1.4, 0)) / 2.8, bumpy = Math.min(1, car.u / 40) * 0.0016;
        at_.pitch += ((car.go < 0 ? car.go * 0.017 : car.go * 0.008) - at_.pitch) * soft; at_.roll += (car.spin * car.u * 0.0022 - at_.roll) * soft;
        o.position.set(spot.x, spot.y + Math.sin(clock * 31 + i * 2) * bumpy * 2, spot.z);
        o.rotation.set(Math.atan(slope) + at_.pitch + Math.sin(clock * 23 + i) * bumpy, -spot.w, -at_.roll - car.d * 0.002 + Math.sin(clock * 27 + i * 5) * bumpy);
        o.updateMatrix();
        const gap = eye.distanceTo(o.position), full = gap < FAR || off.has('level');
        if (!real) { for (const b of boxes) put(b, i, i, o.matrix); return; }
        none.copy(o.matrix).scale(nothing);
        put(away, i, i, full ? none : o.matrix); put(close, i, i, full ? o.matrix : none);
        if (full) count.close = i + 1; else count.away = i + 1;
        for (const [a, z] of AXLES.entries()) for (const x of [-1, 1]) {
          w.position.set(x * TRACK, CAR.radius, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -spot.w); w.position.add(spot as unknown as THREE.Vector3); w.position.y += slope * -z;
          // The outside of the rim looks outwards on both sides.
          w.rotation.set(0, -spot.w - (a ? 0 : car.steer) + (x > 0 ? Math.PI : 0), 0); w.rotateX((x > 0 ? 1 : -1) * car.roll); w.updateMatrix();
          put(wheels, i, i * 4 + a * 2 + (x > 0 ? 1 : 0), full ? w.matrix : none); if (full) count.wheels = i * 4 + 4;
        }
      });
      const show = (set: Set, k: number, materials: Record<string, THREE.Material>) => { set.ids.needsUpdate = true; for (const { mesh, name } of set.meshes) { mesh.count = k; mesh.visible = k > 0; mesh.material = materials[name]; mesh.instanceMatrix.needsUpdate = true; } };
      const paint = shows('pbr') ? kinds : flat;
      show(close, count.close, paint); show(away, count.away, paint); show(wheels, count.wheels, paint);
      for (const b of boxes) show(b, real ? 0 : cars.length, flat);
    },
  };
}
