// The mud: a fine piece of ground around the car, the marks of the tyres in it, water in the hollows, and the dark under the car.
// Every mark is a strip in a list. For each picture all of them are drawn from above into two height maps, a sharp one of 32 m and a wide one of 160 m.
// So nothing is lost when the car comes back, and every mark can sink away by its own age. ?off= takes away: ruts, rim, tread, wet, pools, puddle, under.
import * as THREE from 'three/webgpu';
import {
  attribute, color, float, Fn, instanceIndex, int, ivec2, mix, normalLocal, normalWorld, positionLocal, positionPrevious, positionWorld, reflector, select, sin, texture, textureLoad, time,
  transformNormalToView, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { off } from './look.ts';
import { HALF, height, LENGTH, noise, roadX, roadY, ROUTE } from './road.ts';
import type { Mark, State } from './sim.ts';
import { FINISH, poolNear, softAt, waterAt, WHEEL } from './track.ts';
import type { buildWorld } from './world.ts';

const on = (name: string) => !off.has(name);
/** Seconds until a mark has lost two thirds of its depth: in deep mud, which flows back, and in firm ground. */
const LIFE = { mud: 240, firm: 1500 };
const MOST = 12288, TYRE = 0.135;

/** The track as a picture: height, softness, water level and the turn of the road, along s and across d. */
const FROM = -60, TO = LENGTH + 60, WIDE = 7.2, ALONG = 4096, ACROSS = 96;
function trackMap(): THREE.DataTexture {
  const data = new Uint16Array(ALONG * ACROSS * 4), half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < ALONG; i++) {
    const s = FROM + ((i + 0.5) / ALONG) * (TO - FROM), soft = half(softAt(s)), water = half(Math.max(-1, waterAt(s) - roadY(s) + 0.05)), turn = half(roadX(s + 0.5) - roadX(s - 0.5));
    for (let j = 0; j < ACROSS; j++) data.set([half(ROUTE.relief(s, ((j + 0.5) / ACROSS - 0.5) * WIDE)), soft, water, turn], (j * ALONG + i) * 4);
  }
  const t = new THREE.DataTexture(data, ALONG, ACROSS, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** The list of marks on the card, and the two maps they are drawn into. */
function printer(at: (p: any, size: number) => any) {
  const old: number[][] = [];
  // Two cars went before you. Their marks are worn, and they stay.
  for (const [lane, seed] of [[-0.12, 5], [0.16, 60]]) for (const side of [-WHEEL, WHEEL]) for (let s = -30; s < FINISH + 90; s += 0.5) {
    const d = (t: number) => lane + side + 0.5 * noise(t / 17, seed) + 0.1 * noise(t / 3, seed), x = (t: number) => roadX(t) + d(t), soft = softAt(s);
    const end = (t: number) => { const a = x(t + 0.25) - x(t - 0.25), n = Math.hypot(a, 0.5); return [x(t), -t, a / n, -0.5 / n]; };
    old.push([...end(s), ...end(s + 0.5), 0.012 + 0.045 * soft, 0.012 + 0.045 * softAt(s + 0.5), s, s + 0.5, 0.6, -1, soft, 0]);
  }
  const total = old.length + MOST, data = Float32Array.from({ length: total * 16 }, (_, i) => old[i >> 4]?.[i & 15] ?? 0);
  const buffer = new THREE.InstancedInterleavedBuffer(data, 16, 1).setUsage(THREE.DynamicDrawUsage), plane = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
  const strip = Object.assign(new THREE.InstancedBufferGeometry(), { index: plane.index, attributes: { ...plane.attributes }, instanceCount: old.length });
  ['markA', 'markB', 'markMuch', 'markHow'].forEach((name, i) => strip.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4) as any));

  const now = uniform(0), scene = new THREE.Scene(), lens = new THREE.OrthographicCamera(), center = uniform(new THREE.Vector2()), reach = uniform(16);
  const material = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide });
  Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const from = attribute('markA', 'vec4') as any, to = attribute('markB', 'vec4') as any, much = attribute('markMuch', 'vec4') as any, how = attribute('markHow', 'vec4') as any, REACH = 0.5;
  const t = positionLocal.y, u = positionLocal.x.mul(REACH) as any, place = mix(from.xy, to.xy, t) as any, ahead = mix(from.zw, to.zw, t) as any;
  const spot = place.add(vec2(ahead.y.negate(), ahead.x).mul(u));
  // The honest rule: a mark loses depth with its age, quickly where the mud is soft. The marks of the cars before you have a time below 0 and do not change.
  const age = select(how.y.lessThan(0), float(0), now.sub(how.y).max(0)), left = varying(age.div(mix(float(LIFE.firm), float(LIFE.mud), how.z)).negate().exp());
  const clip = spot.sub(center).div(reach);
  material.vertexNode = vec4(clip.x, clip.y.negate(), 0, 1);
  const side = varying(u) as any, rolled = varying(mix(much.z, much.w, t)) as any, deep = varying(mix(much.x, much.y, t)) as any, slip = varying(how.x) as any, soft = varying(how.z) as any, where = varying(spot) as any;
  material.fragmentNode = Fn(() => {
    const far = side.abs().toVar(), rough = at(where, 0.7).toVar(), inside = far.smoothstep(TYRE - 0.014, TYRE + 0.012).oneMinus().toVar();
    // Blocks in a V, with open shoulders. A wheel that spins smears them.
    const v = rolled.add(far.mul(0.55)).div(0.125).add(side.step(0).mul(0.5)).fract().sub(0.5).abs().mul(2);
    const block = v.smoothstep(0.38, 0.56).mul(far.sub(0.012).abs().smoothstep(0.003, 0.012)).mul(far.sub(0.082).abs().smoothstep(0.002, 0.009)), crisp = slip.div(-7).exp().mul(left).mul(on('tread') ? 1 : 0);
    const floor = deep.negate().add(block.oneMinus().mul(crisp).mul(deep.mul(0.4).min(0.022)));
    // What the tyre pushes aside stands beside it, torn and never even.
    const out = far.sub(TYRE).max(0), torn = rough.r.mul(1.5).add(at(where, 2.1).a.mul(0.8)).sub(0.35).max(0.1);
    const rim = deep.mul(0.62).mul(torn).mul(slip.mul(0.07).add(1).min(1.6)).mul(out.smoothstep(0, 0.035)).mul(out.div(0.12).pow(2).negate().exp()).mul(on('rim') ? 1 : 0);
    const cover = inside.max(out.smoothstep(0.1, 0.3).oneMinus()).mul(left.mul(3).min(1)).mul(deep.mul(80).min(1));
    const tall = mix(rim, floor, inside).mul(left);
    const churned = mix(rim.mul(18).min(0.8), float(0.75), inside).mul(soft.mul(0.75).add(0.3)).mul(left);
    return vec4(vec3(tall as any, churned as any, inside.mul(crisp) as any).mul(cover) as any, cover as any);
  })() as any;
  const mesh = new THREE.Mesh(strip, material); mesh.frustumCulled = false; scene.add(mesh);

  const maps = [16, 80].map((size) => {
    const target = new THREE.RenderTarget(2048, 2048, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    return { size, target, center: uniform(new THREE.Vector2()), step: (size * 2) / 2048 };
  });
  const last: (Mark | null)[] = [null, null, null, null];
  let next = 0;
  return {
    maps,
    /** Adds new marks and draws both maps around this place. */
    print(renderer: THREE.WebGPURenderer, marks: Mark[], x: number, z: number, clock: number): void {
      const first = next;
      for (const m of marks) {
        const a = m.joined ? last[m.wheel] : null;
        last[m.wheel] = m;
        if (!a) continue;
        const i = old.length + (next++ % MOST);
        data.set([a.x, a.z, ...a.ahead, m.x, m.z, ...m.ahead, a.depth, m.depth, a.rolled, a.rolled + Math.hypot(m.x - a.x, m.z - a.z), Math.min(12, (a.slip + m.slip) / 2), m.time, m.soft, 0], i * 16);
        buffer.addUpdateRange(i * 16, 16);
      }
      if (next !== first) { strip.instanceCount = old.length + Math.min(next, MOST); buffer.needsUpdate = true; }
      now.value = clock;
      for (const map of maps) {
        const grid = map.step * 8;
        center.value.set(Math.round(x / grid) * grid, Math.round(z / grid) * grid); map.center.value.copy(center.value); reach.value = map.size;
        renderer.setRenderTarget(map.target); renderer.render(scene, lens);
      }
      renderer.setRenderTarget(null);
    },
    /** A new round: all marks but the old ones go. */
    clear(): void { next = 0; strip.instanceCount = old.length; last.fill(null); },
  };
}

/** Rows of the fine ground, 0.1 m apart along the road, from behind the camera to in front of the car. Columns are close together on the track. */
const ROW = 0.1, ROWS = 460, BEHIND = 170, COLS: number[] = [];
for (let d = 0, gap = 0.07; d < 11; d += gap) { if (d > 3.3) gap *= 1.08; COLS.push(...(d ? [d, -d] : [0])); }
COLS.sort((a, b) => a - b);
/** Half the width of the fine ground, and how far inside its ends the coarse ground stops: metres along the road and across it. */
const EDGE = COLS[COLS.length - 1], HOLE = { along: 3, across: 1 };

export function createMud(scene: THREE.Scene, world: ReturnType<typeof buildWorld>, eye: THREE.Camera) {
  const { at, pebbles, terrain } = world, map = trackMap(), marks = printer(at), earth = terrain.material as THREE.MeshStandardNodeMaterial;
  const slope = (t: any) => t.gb.sub(0.5) as any;
  const track = (s: any, d: any) => texture(map, vec2(s.sub(FROM).div(TO - FROM), d.div(WIDE).add(0.5))) as any;
  /** Height, churned mud and tread of the marks at a place, from the sharp map near the car and from the wide one behind it. */
  const [sharp, broad] = marks.maps, look = (m: typeof sharp, p: any, lod = false) => { const t = texture(m.target.texture, p.sub(m.center).div(m.size * 2).add(0.5)) as any; return lod ? t.level(0) : t; };
  const inMap = (m: typeof sharp, p: any) => p.sub(m.center).abs().toVar(), edge = (m: typeof sharp, p: any) => { const e = inMap(m, p); return e.x.max(e.y).smoothstep(m.size * 0.86, m.size * 0.98).oneMinus(); };
  const printed = (p: any, lod = false) => (on('ruts') ? mix(look(broad, p, lod).mul(edge(broad, p)), look(sharp, p, lod), edge(sharp, p)) : vec4(0)) as any;

  const box = uniform(new THREE.Matrix4()), mirrorY = uniform(-1e3);
  let mirror: any = null;
  if (on('puddle')) {
    mirror = reflector({ resolutionScale: 0.35, bounces: false });
    mirror.target.rotation.x = -Math.PI / 2; scene.add(mirror.target);
    const base = mirror.reflector, draw = base.updateBefore.bind(base), sun = scene.children.find((o: any) => o.isSunLight) as any;
    // One more drawing of the scene, so only when a pool is near and only for the eye of the player. Grass, spray and the lake stay out of it.
    base.updateBefore = (frame: any) => {
      if (frame.camera !== eye || mirrorY.value < -100) return;
      const out = scene.children.filter((o: any) => o.visible && (world.meadow.includes(o) || o === world.water || o.material?.mrtNode));
      for (const o of out) o.visible = false;
      sun.shadow.autoUpdate = false;
      draw(frame);
      sun.shadow.autoUpdate = true;
      for (const o of out) o.visible = true;
    };
  }

  /** Lays the mud over a ground material. `close` is the fine piece around the car. */
  const lay = (m: THREE.MeshPhysicalNodeMaterial | THREE.MeshStandardNodeMaterial, close: boolean) => {
    const p = positionWorld as any, q = p.xz, s = p.z.negate(), d = uv().x as any, here = track(s, d).toVar(), print = printed(q).toVar();
    const wide = at(q, 17), fine = at(q, 1.9), grit = at(q, 0.53), pebble = texture(pebbles, q.div(1.1)) as any;
    const path = d.abs().add(wide.a.sub(0.5).mul(1.1)).add(fine.r.sub(0.5).mul(0.35)).smoothstep(HALF - 0.2, HALF + 0.35).oneMinus(), mud = path.max(print.g.mul(1.6).min(1)).toVar();
    const tall = here.r.add(print.r), over = on('pools') ? here.b.sub(tall) : float(-1), pool = over.smoothstep(0, 0.012).toVar();
    // How it slopes: the track in its own directions, the marks in those of the world.
    const es = 0.42, ed = 0.075, fs = track(s.add(es), d).r.sub(track(s.sub(es), d).r).div(2 * es), fd = track(s, d.add(ed)).r.sub(track(s, d.sub(ed)).r).div(2 * ed);
    const e = select(edge(sharp, q).greaterThan(0.5), float(sharp.step), float(broad.step)).mul(1.2).toVar();
    const px = printed(q.add(vec2(e, 0))).r.sub(printed(q.sub(vec2(e, 0))).r), pz = printed(q.add(vec2(0, e))).r.sub(printed(q.sub(vec2(0, e))).r);
    const tilt = vec2(fd, fd.mul(here.a).sub(fs)).add(vec2(px, pz).div(e.mul(2)));

    const soft = here.g.max(print.g), firm = soft.smoothstep(0.15, 0.5).oneMinus();
    const damp = on('wet') ? over.smoothstep(-0.13, -0.005).max(soft.mul(0.9).add(wide.a.sub(0.5).mul(0.7))).max(print.g).clamp(0, 1) : float(0);
    const clay = mix(color(0x6a5138), color(0x8a7253), fine.r.mul(0.6).add(wide.a.mul(0.4))), stones = mix(color(0x5a5046), color(0xa79a88), pebble.a);
    const dry = mix(clay, stones, firm.mul(0.65).add(0.12).mul(pebble.r.smoothstep(0.1, 0.45))).mul(grit.r.mul(0.35).add(0.75));
    const tone = dry.mul(mix(vec3(1), vec3(0.42, 0.34, 0.27), damp));
    // Standing water hides its bed after a few centimetres: it carries clay.
    const deep = over.max(0).mul(-22).exp(), brew = mix((color(0x4a3822) as any).mul(0.55), tone.mul(0.6), deep);
    m.colorNode = mix(m.colorNode as any, mix(tone, brew, pool), mud) as any;
    // It shines where water runs together: low places and fresh prints. High places have drained and are only dark.
    const low = tall.add(wide.a.sub(0.5).mul(0.08)).smoothstep(-0.12, 0.015).oneMinus().mul(damp).max(over.smoothstep(-0.05, 0)), polish = low.mul(0.62).add(print.b.mul(damp).mul(0.12));
    m.roughnessNode = mix(m.roughnessNode as any, mix(float(0.93).sub(polish).add(grit.r.sub(0.5).mul(0.22)), float(0.05), pool), mud) as any;
    if (close) (m as THREE.MeshPhysicalNodeMaterial).specularIntensityNode = mix(float(0.35), float(1), low.max(pool)) as any; // crumbs shade each other
    const crumbs = slope(fine).mul(0.42).add(slope(grit).mul(0.6)).add(slope(pebble).mul(firm.mul(0.45))).mul(print.b.mul(-0.75).add(1)).mul(damp.mul(-0.35).add(1));
    const ripple = slope(at(q.add(time.mul(vec2(0.05, 0.03))), 1.3)).add(slope(at(q.sub(time.mul(vec2(0.04, 0.06))), 0.8))).mul(0.012);
    const flat = normalWorld as any, total = mix(tilt.add(crumbs), ripple, pool), bare = m.normalNode as any;
    const own = vec3(flat.x.mul(pool.oneMinus()).sub(total.x), flat.y, flat.z.mul(pool.oneMinus()).sub(total.y)).normalize();
    m.normalNode = mix(bare, transformNormalToView(own), mud).normalize() as any;
    // A rut sees less of the sky than the open ground.
    let open: any = tall.smoothstep(-0.2, 0.02).mul(0.5).add(0.5).max(pool);
    if (close && on('under')) {
      // The dark under the car: how much of the sky its floor takes away. The sun has its own shadow, this one is there under clouds too.
      const c = box.mul(vec4(p, 1)).xyz, gap = c.y.add(0.35).negate().max(0.05), hide = (v: any, half: number) => v.abs().smoothstep(float(half).sub(gap.mul(0.8)), gap.mul(0.9).add(half)).oneMinus();
      open = open.mul(hide(c.x, 0.86).mul(hide(c.z, 2)).mul(gap.div(-1.6).exp()).mul(0.93).oneMinus());
    }
    m.aoNode = mix(float(1), open, mud.max(close ? 1 : 0)) as any;
    if (close && mirror) {
      const eyeRay = p.sub(uniform(new THREE.Vector3()).onRenderUpdate((_: any, self: any) => self.value.setFromMatrixPosition(eye.matrixWorld)) as any).normalize();
      const face = eyeRay.y.negate().max(0.02), share = float(0.02).add(float(0.98).mul(face.oneMinus().pow(5)));
      const mine = pool.mul(p.y.sub(mirrorY).abs().step(0.06));
      mirror.uvNode = mirror.uvNode.add(ripple.mul(vec2(0.9, 1.6)));
      m.emissiveNode = mirror.rgb.min(3).mul(share).mul(mine) as any;
      (m as THREE.MeshPhysicalNodeMaterial).specularIntensityNode = mix(float(0.35), float(1), low.max(pool)).mul(mine.oneMinus()) as any;
    }
    return m;
  };

  // The fine ground. It lies along the road, so one row can be made new in front while the last one behind goes.
  const near = new THREE.MeshPhysicalNodeMaterial();
  Object.assign(near, { colorNode: earth.colorNode, roughnessNode: earth.roughnessNode, normalNode: earth.normalNode });
  lay(earth, false); lay(near, true);
  const heights = new Float32Array(COLS.length * ROWS * 2), land = new THREE.DataTexture(heights, COLS.length, ROWS, THREE.RGFormat, THREE.FloatType), start = uniform(0, 'int');
  const pos = new Float32Array(COLS.length * ROWS * 3), across = new Float32Array(COLS.length * ROWS * 2), index: number[] = [];
  for (let r = 0; r < ROWS; r++) COLS.forEach((d, c) => {
    const i = r * COLS.length + c;
    pos.set([c, 0, r], i * 3); across.set([d, 0], i * 2);
    if (r && c) index.push(i - COLS.length - 1, i - COLS.length, i - 1, i - 1, i - COLS.length, i);
  });
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sheet.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => +(i % 3 === 1)), 3));
  sheet.setAttribute('uv', new THREE.BufferAttribute(across, 2)); sheet.setIndex(index);
  near.positionNode = Fn(() => {
    const c = int(positionLocal.x.add(0.5)).toVar(), r = int(positionLocal.z.add(0.5)).toVar(), d = uv().x;
    const cell = (a: any, b: any) => textureLoad(land, ivec2(a.clamp(0, COLS.length - 1), b.clamp(0, ROWS - 1).add(start).add(ROWS * 4).mod(ROWS))).xy as any;
    const here = cell(c, r).toVar(), s = float(start.add(r)).mul(ROW).toVar();
    const l = cell(c.sub(1), r).toVar(), o = cell(c.add(1), r).toVar(), b = cell(c, r.sub(1)).toVar(), f = cell(c, r.add(1)).toVar();
    // In the world: across is +X, along is -Z and a little X where the road bends.
    const alongRoad = vec3(f.y.sub(b.y), f.x.sub(b.x), -2 * ROW), acrossRoad = vec3(o.y.sub(l.y), o.x.sub(l.x), 0);
    normalLocal.assign(acrossRoad.cross(alongRoad).normalize());
    const q = vec2(here.y, s.negate()), t = track(s, d).level(0).toVar(), tall = t.r.add(printed(q, true).r).max(on('pools') ? t.b : float(-1));
    // Metres to the end of the sheet. Marks and lumps are gone where the hole in the coarse ground ends (HOLE), and only outside of it the sheet dives below the coarse one.
    // Between the two both lie at the same height. Dive earlier, and a flat look passes between them: a bright line across the road that travels with the car.
    const end = float(r).min(float(ROWS - 1).sub(r)).mul(ROW).toVar(), rand = float(EDGE).sub(d.abs()).toVar();
    const rim = end.smoothstep(HOLE.along, HOLE.along + 3).mul(rand.smoothstep(HOLE.across, HOLE.across + 1.2)), dive = end.smoothstep(0, HOLE.along * 0.3).mul(rand.smoothstep(0, HOLE.across * 0.4)).oneMinus();
    const place = vec3(here.y, here.x.add(tall.mul(rim)).sub(dive.mul(0.4)), s.negate()).toVar();
    positionPrevious.assign(place);
    return place;
  })() as any;
  const patch = new THREE.Mesh(sheet, near); patch.frustumCulled = false; patch.receiveShadow = true; scene.add(patch);
  const row = positionWorld.z.negate().div(ROW).sub(float(start)); // the coarse ground leaves a hole for the fine one
  (earth as any).maskNode = row.greaterThan(HOLE.along / ROW).and(row.lessThan(ROWS - 1 - HOLE.along / ROW)).and(uv().x.abs().lessThan(EDGE - HOLE.across)).not();

  let from = NaN;
  return {
    clear: marks.clear, materials: [near, earth],
    update(renderer: THREE.WebGPURenderer, { car, time }: State, list: Mark[], body: THREE.Object3D): void {
      const first = Math.round(-car.at[2] / ROW) - BEHIND;
      if (first !== from) {
        const all = !(Math.abs(first - from) < ROWS), a = all || first > from ? Math.max(first, all ? first : from + ROWS) : first, b = all || first > from ? first + ROWS : from;
        for (let k = a; k < b; k++) {
          const s = k * ROW, x = roadX(s), slot = ((k % ROWS) + ROWS) % ROWS;
          COLS.forEach((d, c) => { const i = (slot * COLS.length + c) * 2; heights[i] = height(x + d, -s); heights[i + 1] = x + d; });
        }
        from = first; start.value = first; land.needsUpdate = true;
      }
      marks.print(renderer, list, car.at[0], car.at[2], time);
      body.updateMatrixWorld(); box.value.copy(body.matrixWorld).invert();
      const pool = poolNear(-car.at[2] - 9);
      if (mirror) { const ahead = pool.s + car.at[2]; mirrorY.value = ahead > -pool.long - 6 && ahead < 34 ? pool.level : -1e3; mirror.target.position.set(car.at[0], pool.level, car.at[2]); }
    },
  };
}
