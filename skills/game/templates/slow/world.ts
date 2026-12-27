// The town, drawn in the slow way of a first try or with the words that make it fast. Each word is one switch here: has('batch') and so on.
import * as THREE from 'three/webgpu';
import { cameraPosition, float, mix, normalLocal, normalMap, normalView, positionViewDirection, positionWorld, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { bakeImpostor, createCards } from './impostor.ts';
import { bakeLight } from './bake-light.ts';
import { createLevels } from './levels.ts';
import { bend, sodium, tunnelLights, white } from './light.ts';
import { createOcclusion } from './occlusion.ts';
import { CROSSING, HALF, HIGH, inTunnel, LAMPS, LENGTH, plan, roadTurn, roadX, ROW, SIDE, STREET, TUNNEL, type Plan } from './plan.ts';
import { house, LEVELS, ROWS, THINGS, type Parts } from './shapes.ts';
import { blotches, fading, GROUNDS, material, paint, paintGround, SHEET, toTextures, type Pictures } from './surfaces.ts';
import { fails, flag, has, number } from './words.ts';

export const SEED = 4711;
/** The town as data: made from the seed, or read from a file. `houses[i]` belongs to the kind `house<i>`. */
export interface Town { plan: Plan; kinds: Record<string, Parts[]> }
export interface Art { sheet?: Pictures; tiles?: Record<string, Pictures>; ground: Record<string, Pictures> }

export function makeTown(seed = SEED): Town {
  const p = plan(seed), kinds: Record<string, Parts[]> = {};
  for (const [name, make] of Object.entries(THINGS)) kinds[name] = Array.from({ length: LEVELS }, (_, level) => make(level));
  p.houses.forEach((h, i) => { kinds[`house${i}`] = [house(h, 0), house(h, 1)]; });
  return { plan: p, kinds };
}
export function makeArt(): Art {
  const ground = Object.fromEntries(GROUNDS.map((name) => [name, toTextures(paintGround(name))]));
  return has('trim') ? { sheet: toTextures(paint(SHEET)), ground } : { tiles: Object.fromEntries(SHEET.map((name) => [name, toTextures(paint(Array(ROWS).fill(name)))])), ground };
}

/** Every surface of the sheet in one geometry. The row of a corner becomes the row of its surface. Corners come in fours, so a four is moved as a whole. */
export function trim(parts: Parts): Parts {
  const out: Parts = {}, sheet = Object.entries(parts).filter(([name]) => SHEET.includes(name));
  for (const [name, g] of Object.entries(parts)) if (!SHEET.includes(name)) out[name] = g;
  if (!sheet.length) return out;
  const total = sheet.reduce((n, [, g]) => n + g.attributes.position.count, 0), order: number[] = [], one = new THREE.BufferGeometry();
  const place = new Float32Array(total * 3), normal = new Float32Array(total * 3), at = new Float32Array(total * 2);
  let from = 0;
  for (const [name, g] of sheet) {
    const uv = g.attributes.uv.array, row = SHEET.indexOf(name);
    place.set(g.attributes.position.array, from * 3); normal.set(g.attributes.normal.array, from * 3); at.set(uv, from * 2);
    for (let i = 1; i < uv.length; i += 8) {
      const was = Math.floor(Math.min(uv[i], uv[i + 2], uv[i + 4], uv[i + 6]) * ROWS);
      for (let k = i; k < i + 8; k += 2) at[from * 2 + k] += (row - was) / ROWS;
    }
    for (const k of g.index!.array) order.push(from + k);
    from += g.attributes.position.count;
  }
  one.setAttribute('position', new THREE.BufferAttribute(place, 3)); one.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); one.setAttribute('uv', new THREE.BufferAttribute(at, 2));
  out.sheet = one.setIndex(order);
  return out;
}

const matrixOf = ({ x, y, z, turn, size }: Plan['places'][number]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(size, size, size));

export function buildWorld(renderer: THREE.WebGPURenderer, scene: THREE.Scene, { plan: map, kinds: full }: Town, art: Art) {
  const kinds: Record<string, Parts[]> = has('trim') ? Object.fromEntries(Object.entries(full).map(([name, levels]) => [name, levels.map(trim)])) : full;
  const pictures = (surface: string) => art.sheet && surface === 'sheet' ? art.sheet : art.tiles?.[surface];
  const all = flag('meshlets') ? 1 : has('levels') ? LEVELS : 1, isTower = (kind: string) => kind.startsWith('tower');
  const cards = has('cards'), places = map.places.filter((p) => !(cards && isTower(p.kind)));
  const town = new THREE.Group(), updates: ((eye: THREE.Vector3, sharp: number, hidden: Uint8Array | undefined) => void)[] = [];
  scene.add(town);

  if (has('batch')) {
    // One BatchedMesh for each surface. Equal kinds stand together, so the same car at the same level is one draw.
    const order = [...places].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0)), surfaces = new Set(places.flatMap((p) => Object.keys(kinds[p.kind][0])));
    for (const surface of surfaces) {
      const mine = order.filter((p) => kinds[p.kind][0][surface]), names = [...new Set(mine.map((p) => p.kind))], shade = surface === 'shade';
      const levels = names.map((name) => ({ levels: shade ? [kinds[name][0].shade] : kinds[name].slice(0, all).map((parts) => parts[surface]).filter(Boolean) }));
      const plain = material(surface, pictures(surface)), many = levels.some((k) => k.levels.length > 1), fade = many && !fails('pop');
      const batch = createLevels(fade ? fading(plain) : plain, levels, mine.map((p) => ({ kind: names.indexOf(p.kind), matrix: matrixOf(p), tint: new THREE.Color(...(shade ? [1, 1, 1] : p.tint) as [number, number, number]) })), LIMITS, fade ? 0.12 : 0);
      batch.mesh.castShadow = !shade && surface !== 'bulb'; batch.mesh.receiveShadow = !shade;
      batch.mesh.perObjectFrustumCulled = has('cull');
      batch.mesh.frustumCulled = false; // it is as large as the town, so a test of the whole never says no
      if (shade) batch.mesh.renderOrder = 1;
      town.add(batch.mesh);
      updates.push((eye, sharp, hidden) => batch.update(eye, sharp, hidden && ((i) => hidden[mine[i].cell] === 1)));
    }
  } else {
    // The first try: a mesh for every part of every thing, and a material of its own for each, because each has its own colour.
    const first = new Map<string, THREE.MeshStandardNodeMaterial>(), centre = new THREE.Vector3();
    for (const p of places) {
      const levels = kinds[p.kind].slice(0, all), matrix = matrixOf(p), group = new THREE.Group();
      const parts = Object.keys(levels[0]).map((surface) => {
        if (!first.has(surface)) first.set(surface, material(surface, pictures(surface)));
        const own = first.get(surface)!.clone() as THREE.MeshStandardNodeMaterial, mesh = new THREE.Mesh(levels[0][surface], own);
        if (!['shade', 'tail', 'head', 'rubber', 'chrome', 'pane', 'bulb', 'plate'].includes(surface)) own.color.setRGB(...p.tint);
        mesh.castShadow = !['shade', 'bulb'].includes(surface); mesh.receiveShadow = surface !== 'shade';
        // Things vanished at the edge of the picture once, and this line made it stop. It also draws everything that is behind you.
        mesh.frustumCulled = has('cull');
        group.add(mesh);
        return { surface, mesh };
      });
      matrix.decompose(group.position, group.quaternion, group.scale);
      group.updateMatrixWorld(true); group.matrixAutoUpdate = false;
      town.add(group);
      levels[0][parts[0].surface].computeBoundingSphere();
      const size = Math.max(...Object.values(levels[0]).map((g) => (g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!)).radius)) * p.size;
      let now = 0;
      if (has('hide') || levels.length > 1) updates.push((eye, sharp, hidden) => {
        group.visible = !(hidden && hidden[p.cell]);
        const far = centre.set(p.x, p.y, p.z).distanceTo(eye) / (size * sharp), level = Math.min(levels.length - 1, far > LIMITS[1] ? 2 : far > LIMITS[0] ? 1 : 0);
        if (level === now) return;
        now = level;
        for (const { surface, mesh } of parts) { const g = levels[level][surface]; mesh.visible = !!g; if (g) mesh.geometry = g; }
      });
    }
  }

  if (cards) {
    const room = new THREE.Scene();
    room.environment = scene.environment; room.environmentIntensity = scene.environmentIntensity;
    for (const light of scene.children) if ((light as THREE.DirectionalLight).isDirectionalLight) { const copy = new THREE.DirectionalLight((light as THREE.Light).color, (light as THREE.Light).intensity); copy.position.copy(light.position).normalize(); room.add(copy); }
    for (const name of Object.keys(kinds).filter(isTower)) {
      const thing = new THREE.Group();
      for (const [surface, g] of Object.entries(kinds[name][0])) thing.add(new THREE.Mesh(g, material(surface, pictures(surface))));
      town.add(createCards(bakeImpostor(renderer, thing, room, fails('card') ? 1 : 16, 256), map.places.filter((p) => p.kind === name)));
    }
  }

  // The ground and the tunnel are the same in every case.
  const { lit } = ground(scene, art.ground), lights = has('bake') ? [] : tunnelLights();
  if (lights.length) scene.add(...lights);
  scene.updateMatrixWorld(true);
  if (has('bake')) for (const mesh of lit) {
    const m = mesh.material as THREE.MeshStandardNodeMaterial;
    m.lightMap = bakeLight(renderer, mesh, tunnelLights(), 2048, 256); m.lightMapIntensity = Math.PI;
  }

  // ?fail=wall takes the hill for one solid block and forgets that a road goes through it.
  const gate = roadX(TUNNEL[1]), walls = fails('wall') ? [...map.walls, { corners: [[gate - 14, 1 - TUNNEL[1]], [gate + 14, 1 - TUNNEL[1]], [gate + 14, -TUNNEL[1]], [gate - 14, -TUNNEL[1]]] as [number, number][], top: 11 }] : map.walls;
  const behind = has('hide') ? createOcclusion(walls, map.cells) : undefined, seen = { cells: map.cells.length, hidden: 0 };
  return {
    seen,
    update(eye: THREE.Vector3, sharp: number, inHill: boolean): void {
      // Under the roof of the tunnel nothing is seen over its walls, however high it is.
      if (inHill !== wasInHill) { wasInHill = inHill; for (const w of map.walls.slice(-hillWalls)) w.top = inHill ? 1e4 : 11; }
      const hidden = behind?.look(eye.x, eye.y, eye.z, 14);
      if (flag('count') && hidden) seen.hidden = hidden.reduce((n, h) => n + h, 0);
      for (const update of updates) update(eye, sharp, hidden);
    },
  };
}
const LIMITS = [number('near', 9), number('far', 26)], hillWalls = 2 * Math.ceil((TUNNEL[1] - TUNNEL[0]) / 40);
let wasInHill = false;

/** A strip along the road. `line` gives points across it, `[metres to the side, height]`, from left to right. */
function strip(line: (s: number) => [number, number][], from: number, to: number, step: number, tile = 6.4): THREE.BufferGeometry {
  const rows = Math.max(1, Math.round((to - from) / step)), p: number[] = [], t: number[] = [], bake: number[] = [], order: number[] = [], wide = line(from).length;
  for (let r = 0; r <= rows; r++) {
    const s = from + ((to - from) * r) / rows;
    let along = 0;
    line(s).forEach(([out, y], k, all) => {
      if (k) along += Math.hypot(out - all[k - 1][0], y - all[k - 1][1]);
      p.push(roadX(s) + out, y, -s); t.push(s / tile, along / tile); bake.push(r / rows, k / (wide - 1));
    });
    if (r) for (let k = 0; k < wide - 1; k++) { const a = (r - 1) * wide + k, b = a + wide; order.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', p, 3], ['uv', t, 2], ['uv1', bake, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(order); g.computeVertexNormals();
  return g;
}

function ground(scene: THREE.Scene, art: Record<string, Pictures>) {
  const s = positionWorld.z.negate(), across = positionWorld.x.sub(bend(s)), lit: THREE.Mesh[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = has('cull'); scene.add(mesh); return mesh; };
  const road = (street: number, dry = false) => {
    const m = material('asphalt', art.asphalt), x = across.sub(street * STREET), metres = vec2(s, x);
    // Worn lines, wet places, and stripes for people at every side street.
    const large = texture(blotches, metres.div(vec2(90, 37))).r, small = texture(blotches, metres.div(9)).r, pool = large.add(small.mul(0.12)).smoothstep(0.56, 0.64), wet: any = dry ? float(0) : pool.mul(0.45).add(0.55);
    const under = (value: any, edge: number) => step(value, edge) as any, stripe = (at: number, half: number) => under(x.abs().sub(at).abs(), half), near = s.add(CROSSING / 2).mod(CROSSING).sub(CROSSING / 2).abs();
    const zebra = under(x.div(1.1).fract(), 0.5).mul(under(near.sub(8.5).abs(), 1.5)).mul(under(x.abs(), HALF - 0.5)), lines = stripe(0, 0.07).mul(under(s.div(9).fract(), 0.42)).mul(step(10, near)).max(stripe(HALF - 2.45, 0.06).mul(step(7, near)));
    const paint = (dry ? lines : lines.max(zebra)).mul(small.smoothstep(0.3, 0.42)).mul(0.8);
    m.colorNode = vec4(mix(texture(art.asphalt.map).rgb.mul(wet.mul(0.5).oneMinus()), vec3(0.4), paint), 1) as any;
    m.roughnessNode = (dry ? texture(art.asphalt.orm).g.mul(0.8) : mix(float(0.42), float(0.1), pool).add(small.mul(0.1))) as any;
    m.normalNode = normalMap(texture(art.asphalt.normal), vec2(wet.oneMinus().mul(1.1).add(0.06))) as any;
    return m;
  };
  const paving = material('paving', art.paving), hill = (at: number) => at >= TUNNEL[0] && at < TUNNEL[1];
  for (const street of [-1, 0, 1]) {
    const c = street * STREET, wet = road(street), flat: [number, number][] = [-HALF, -HALF / 2, 0, HALF / 2, HALF].map((x) => [c + x, 0]);
    for (let from = -100; from < LENGTH + 300; from += 100) {
      const a = Math.max(from + 6, from < TUNNEL[0] ? -Infinity : from + 100 > TUNNEL[1] ? TUNNEL[1] : from), b = Math.min(from + 94, from < TUNNEL[0] && from + 100 > TUNNEL[0] ? TUNNEL[0] : Infinity), start = hill(from) ? TUNNEL[1] : from, end = !hill(from) && hill(from + 99) ? TUNNEL[0] : from + 100;
      if (end > start) add(strip(() => flat, start, end, 4), wet);
      const middle = (side: number): [number, number] => [c + side * HALF, c + side * STREET / 2];
      for (const side of [-1, 1]) {
        const [kerb, far] = middle(side), k = kerb + side * 0.16, line: [number, number][] = [[kerb, 0], [kerb, 0.15], [kerb, 0.15], [k, 0.15], [k, 0.15], [far, 0.15]];
        if (!hill(from)) add(strip(() => (side < 0 ? [[far, 0], [kerb, 0]] : [[kerb, 0], [far, 0]]), from - 6, from + 6, 4), wet); // the side street
        if (b > a) add(strip(() => (side < 0 ? [...line].reverse() : line), a, b, 4), paving);
      }
    }
  }
  // The tunnel: a floor and a vault, each with room for baked light. Then the hill above it with a wall at both ends.
  const [IN, OUT] = TUNNEL, vault: [number, number][] = [[8.3, 0.15], [8.3, 1.5], [8.3, 3], [8.3, 4.2]];
  for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI; vault.push([8.3 * Math.cos(a), 4.2 + 3 * Math.sin(a)]); }
  vault.push([-8.3, 4.2], [-8.3, 3], [-8.3, 1.5], [-8.3, 0.15]);
  const floor = add(strip(() => [[-8.3, 0.15], [-7.5, 0.15], [-7.5, 0.15], [-7.5, 0], [-7.5, 0], [-3.7, 0], [0, 0], [3.7, 0], [7.5, 0], [7.5, 0], [7.5, 0.15], [7.5, 0.15], [8.3, 0.15]], IN, OUT, 4), road(0, true));
  const tiles = material('tiles', art.tiles), high = positionWorld.y;
  tiles.colorNode = vec4(mix(mix(texture(art.tiles.map).rgb, texture(art.paving.map).rgb.mul(1.6), high.smoothstep(3.5, 3.55)).mul(high.smoothstep(0.1, 1.1).mul(0.5).add(0.5)), vec3(0.5, 0.16, 0.02), step(high.sub(1.25).abs(), 0.09)), 1) as any;
  lit.push(floor, add(strip(() => vault, IN, OUT, 4, 3.2), tiles));
  for (const end of TUNNEL) {
    const face = new THREE.Shape([[-90, -0.2], [90, -0.2], [90, 11], [-90, 11]].map((p) => new THREE.Vector2(...p))), hole = new THREE.Path([[-8.3, 0], [8.3, 0], ...vault.slice(3, -3)].map((p) => new THREE.Vector2(...p)));
    face.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(face, { depth: 0.8, bevelEnabled: false }), t = g.attributes.uv;
    for (let k = 0; k < t.count; k++) t.setXY(k, t.getX(k) / 6.4, t.getY(k) / 6.4);
    add(g.translate(roadX(end), 0, end === IN ? -end : -end - 0.8), paving).castShadow = true;
  }
  const mound = strip((at) => Array.from({ length: 31 }, (_, k): [number, number] => { const x = (k - 15) * 6, rise = Math.sin(Math.min(1, (at - IN) / 60, (OUT - at) / 60) * Math.PI / 2) * Math.cos(x / 60) ** 2; return [x, Math.abs(k - 15) === 15 ? 0 : 10.6 + rise * 15 + Math.sin(x * 0.35 + at * 0.21) * rise * 0.8]; }), IN, OUT, 7);
  add(mound, Object.assign(material('grass'), { roughness: 1, metalness: 0, color: new THREE.Color(0x0c110a) }));
  const all = add(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2).translate(0, -0.06, -LENGTH / 2), new THREE.MeshStandardNodeMaterial({ color: 0x0b0b0c, roughness: 1 }));
  all.frustumCulled = false;

  // The lamps of the tunnel as things, and the light that street lamps leave in the air.
  const at = new THREE.Object3D(), bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.09, 1.5), new THREE.MeshBasicNodeMaterial(), ((OUT - IN) / ROW) * 2);
  (bulbs.material as THREE.MeshBasicNodeMaterial).colorNode = vec4(white.mul(normalLocal.y.lessThan(-0.5).select(9, 0.05)), 1) as any;
  for (let i = 0; i < bulbs.count; i++) { const d = IN + (Math.floor(i / 2) + 0.5) * ROW; at.position.set(roadX(d) + (i % 2 ? SIDE : -SIDE), HIGH + 0.16, -d); at.rotation.y = roadTurn(d); at.updateMatrix(); bulbs.setMatrixAt(i, at.matrix); }
  scene.add(bulbs);
  const posts = Array.from({ length: Math.floor(LENGTH / LAMPS) }, (_, i) => i).filter((i) => !inTunnel((i + 0.5) * LAMPS, 16)), air = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const slant = normalView.dot(positionViewDirection).abs();
  air.colorNode = vec4(sodium.mul(slant.pow(2.5)).mul(uv().y.pow(3)).mul(0.09).mul(positionWorld.sub(cameraPosition).length().smoothstep(3, 16)), 1) as any;
  const cones = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 4.4, 8, 24, 1, true).translate(0, 4, 0), air, posts.length);
  posts.forEach((i, k) => { const d = (i + 0.5) * LAMPS; at.position.set(roadX(d) + (i % 2 ? -1 : 1) * (HALF - 1.7), 0, -d); at.rotation.y = 0; at.updateMatrix(); cones.setMatrixAt(k, at.matrix); });
  cones.frustumCulled = false;
  scene.add(cones);
  return { lit };
}
