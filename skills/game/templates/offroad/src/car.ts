// The car, made by code: sides cut from a profile, a cabin with windows, wheels with real blocks. Swap it for a GLB with the same parts (body, four wheels)
// and call `drive` on those. The rules know nothing of all this. ?off=dirt leaves it clean.
import * as THREE from 'three/webgpu';
import { cameraPosition, color, float, Fn, mix, modelWorldMatrixInverse, positionGeometry, select, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { off } from './look.ts';
import { HUBS, type State } from './sim.ts';
import { TUNING as T } from './tuning.ts';

type At = [number, number, number];
const bit = new THREE.Object3D();
/** Parts of one material become one mesh, or a hundred small parts would be drawn five times each. */
class Parts {
  private lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry, at: At = [0, 0, 0], turn: At = [0, 0, 0], both = false): this {
    for (const side of both ? [1, -1] : [1]) {
      const copy = (g.index ? g.toNonIndexed() : g.clone());
      bit.position.set(at[0] * side, at[1], at[2]); bit.rotation.set(turn[0], turn[1] * side, turn[2] * side); bit.updateMatrix();
      copy.applyMatrix4(bit.matrix);
      for (const name of Object.keys(copy.attributes)) if (!['position', 'normal', 'uv'].includes(name)) copy.deleteAttribute(name);
      this.lists.set(m, [...(this.lists.get(m) ?? []), copy]);
    }
    return this;
  }
  into(group: THREE.Object3D): void {
    for (const [m, list] of this.lists) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  }
}
const box = (x: number, y: number, z: number, round = 0.02) => new RoundedBoxGeometry(x, y, z, 2, Math.min(round, x / 2.01, y / 2.01, z / 2.01));
const rod = (r: number, long: number, sides = 10) => new THREE.CylinderGeometry(r, r, long, sides);
/** A shape seen from the side, [z, y] with the front at small z, as wide as `wide`. `lean` is how much narrower it is 1 m further up. */
function slab(points: number[][], wide: number, round: number, lean = 0, holes: number[][][] = []): THREE.BufferGeometry {
  const line = (list: number[][]) => list.map(([z, y]) => new THREE.Vector2(z, y)), shape = new THREE.Shape(line(points));
  for (const hole of holes) shape.holes.push(new THREE.Path(line(hole)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: wide - round * 2, bevelEnabled: round > 0, bevelSize: round, bevelOffset: -round, bevelThickness: round, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -wide / 2 + round).rotateY(-Math.PI / 2); // the shape's x is now z, and its depth is x
  const p = g.attributes.position, low = Math.min(...points.map((q) => q[1]));
  if (lean) { for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - (p.getY(i) - low) * lean)); g.computeVertexNormals(); }
  return g;
}
const arch = (z: number, r: number, from = 200, to = -20) => Array.from({ length: 17 }, (_, i) => { const a = THREE.MathUtils.degToRad(from + ((to - from) * i) / 16); return [z + Math.cos(a) * r, -0.35 + Math.sin(a) * r]; });

export function createCar(scene: THREE.Scene, at: (p: any, size: number) => any) {
  const dirt = uniform(0), stop = uniform(0), g = positionGeometry as any;
  /** Mud on a part: from below, more behind the wheels, in splashes with hard edges, and dry at their rim. */
  const muddy = (m: THREE.MeshPhysicalNodeMaterial, reach = 1) => {
    if (off.has('dirt')) return m;
    const flat = vec2(g.z, g.y.add(g.x.mul(0.37))), specks = at(flat, 0.62).r.mul(0.55).add(at(flat.add(3.3), 1.9).a.mul(0.6)), streak = at(vec2(g.z.mul(0.4), g.y.mul(2.2)), 1.1).r;
    const behind = g.z.sub(1.95).div(0.55).pow(2).negate().exp().add(g.z.add(0.55).div(0.5).pow(2).negate().exp()).mul(0.32);
    const tail = g.z.smoothstep(1.85, 2).mul(dirt.mul(0.75).add(0.12)); // the wheels throw it up behind the car, where the air sucks it onto the door
    const low = g.y.add(0.35).mul(-1.15).add(0.55).add(behind).add(tail).mul(reach), much = low.add(specks.mul(0.62)).add(streak.mul(0.16)).add(dirt.mul(1.05)).sub(1.02).toVar();
    const mud = much.smoothstep(0, 0.09), film = much.smoothstep(-0.55, 0.15).mul(0.4), dry = much.smoothstep(0.05, 0.4).oneMinus();
    const clay = mix(color(0x35281b), color(0x7a6347), dry.mul(0.75).add(specks.mul(0.2)));
    m.colorNode = mix(mix((m.colorNode ?? color(m.color)) as any, color(0x7a6347), film.mul(0.55)), clay, mud) as any;
    m.roughnessNode = mix(mix(float(m.roughness), float(0.75), film), mix(float(0.55), float(0.95), dry), mud) as any;
    m.metalnessNode = float(m.metalness).mul(mud.oneMinus()) as any;
    if (m.clearcoat) m.clearcoatNode = mud.max(film).oneMinus().mul(m.clearcoat) as any;
    return m;
  };
  const make = (hex: number, roughness: number, metalness = 0, more: Partial<THREE.MeshPhysicalNodeMaterial> = {}) => Object.assign(new THREE.MeshPhysicalNodeMaterial({ color: hex, roughness, metalness }), more);
  // Gaps between the panels are drawn: a dark line 6 mm wide where a door or the bonnet ends.
  const paint = make(0xa83c14, 0.42, 0, { clearcoat: 1, clearcoatRoughness: 0.08 });
  {
    const gap = (v: any, where: number) => v.sub(where).abs().smoothstep(0.0025, 0.0055), door = g.z.step(-0.722).mul(g.z.step(1.062).oneMinus());
    const upright = gap(g.z, -0.72).min(gap(g.z, 0.32)).min(gap(g.z, 1.06)).max(g.y.step(-0.2).oneMinus()), sill = gap(g.y, -0.2).max(door.oneMinus());
    paint.colorNode = color(0xa83c14).mul(upright.min(sill).max(g.x.abs().step(0.77).oneMinus()).min(gap(g.x.abs(), 0.69).min(gap(g.y, -0.03)).max(g.z.step(1.8).oneMinus()).max(g.y.step(-0.035).oneMinus()).max(g.x.abs().step(0.7))).mul(0.92).add(0.08)) as any; // and the door at the back
  }
  muddy(paint);
  const roofPaint = muddy(make(0xd9d3c4, 0.45, 0, { clearcoat: 0.8, clearcoatRoughness: 0.15 })), black = muddy(make(0x17181a, 0.78)), steel = muddy(make(0x24262a, 0.5, 0.75)), under = muddy(make(0x121110, 0.9), 1.6);
  const glass = make(0x0a0f11, 0.04, 0, { clearcoat: 1, clearcoatRoughness: 0.02 }); muddy(glass, 0.55);
  // One looks through the windows, without anything standing in there: the line of sight goes on through a box that is only a formula, past two rows of seats and a wheel, and out of
  // the window on the other side, where it is light. The number is that of daylight behind tinted glass.
  glass.emissiveNode = Fn(() => {
    const way = g.sub((modelWorldMatrixInverse as any).mul(vec4(cameraPosition, 1)).xyz).normalize().toVar(), safe = (v: any) => select(v.abs().lessThan(1e-3), float(1e-3), v) as any;
    const out = (v: any, from: any, low: number, high: number) => select(v.greaterThan(0), float(high), float(low)).sub(from).div(safe(v)) as any;
    const tx = out(way.x, g.x, -0.76, 0.76).toVar(), ty = out(way.y, g.y, 0.2, 1.0), tz = out(way.z, g.z, -0.6, 1.8).toVar(), t = tx.min(ty).min(tz).max(0).toVar(), q = g.add(way.mul(t)).toVar();
    const post = q.z.sub(0.32).abs().min(q.z.sub(1.07).abs()).smoothstep(0.04, 0.05), seen = select(ty.lessThan(tx.min(tz)), float(0), select(tx.lessThan(tz), post, float(1))).mul(q.y.smoothstep(0.46, 0.49)).mul(q.y.smoothstep(0.93, 0.96).oneMinus());
    const light = mix(vec3(0.10, 0.12, 0.08), vec3(0.42, 0.52, 0.62), way.y.smoothstep(-0.06, 0.1)).mul(seen).add(vec3(0.012, 0.011, 0.01)).toVar() as any;
    // Seats: a back and a head rest, twice in front and as a bench behind. The steering wheel is a ring.
    const flat = (z: number, shape: (w: any) => any, shade: number) => { const far = float(z).sub(g.z).div(safe(way.z)).toVar(), w = g.add(way.mul(far)).toVar(); light.assign(select(far.greaterThan(0).and(far.lessThan(t)).and(shape(w)), vec3(0.034, 0.031, 0.028).mul(shade), light)); };
    const round = (x: any, y: any, a: number, b: number, r: number) => { const d = vec2(x.abs().sub(a - r).max(0), y.abs().sub(b - r).max(0)); return d.length().lessThan(r); };
    const seat = (w: any) => round(w.x.abs().sub(0.36), w.y.sub(0.5), 0.25, 0.2, 0.07).or(round(w.x.abs().sub(0.36), w.y.sub(0.79), 0.13, 0.075, 0.05)), ring = (w: any) => vec2(w.x.add(0.36), w.y.sub(0.56)).length().sub(0.175).abs().lessThan(0.014);
    flat(-0.22, ring, 0.5); flat(0.3, seat, 1); flat(1.12, (w) => seat(w).or(w.y.lessThan(0.56)), 0.8);
    return light.mul(0.5);
  })() as any;
  const chrome = make(0xb9bcc0, 0.22, 1), rubber = make(0x1a1a1a, 0.92), can = muddy(make(0x5c6438, 0.6));
  const lamp = make(0x111111, 0.1, 0, { clearcoat: 1 }), red = make(0x5a0906, 0.18, 0, { clearcoat: 1 }), amber = make(0x8a3c04, 0.2, 0, { clearcoat: 1 });
  lamp.emissiveNode = vec3(1, 0.93, 0.8).mul(g.x.mul(170).sin().mul(0.35).add(0.65)).mul(2.6) as any; 
  // Red glass is ribbed, and the bulb behind it makes one place brighter than the rest.
  red.emissiveNode = vec3(1, 0.05, 0.02).mul(stop.mul(5).add(0.35)).mul(g.x.mul(260).sin().mul(0.3).add(0.7)).mul(vec2(g.x.abs().sub(0.8), g.y.sub(0.24)).length().mul(-14).exp().mul(1.6).add(0.35)) as any;

  const body = new THREE.Group(), parts = new Parts();
  // Lower body, with the wheel arches cut out of it.
  parts.add(paint, slab([[-1.99, -0.12], [-2.03, 0.1], [-2.0, 0.27], [-1.9, 0.335], [-0.78, 0.4], [1.9, 0.41], [1.99, 0.36], [2.02, -0.05], [1.98, -0.16], ...arch(1.36, 0.56, 15, 165), ...arch(-1.36, 0.56, 15, 165)], 1.78, 0.045));
  parts.add(under, slab([[-1.85, -0.2], [-1.85, 0.25], [1.85, 0.25], [1.85, -0.2]], 0.98, 0.02)).add(under, box(0.74, 0.16, 3.4), [0, -0.28, 0]);
  // Bonnet with a raised middle and two vents.
  parts.add(paint, box(0.86, 0.06, 1.02, 0.025), [0, 0.365, -1.36], [0.055, 0, 0]).add(black, box(0.2, 0.02, 0.34, 0.008), [0.27, 0.402, -1.2], [0.055, 0, 0], true);
  // Cabin: a dark glass body, and a frame around it with holes for the windows.
  const frame = [[-0.74, 0.38], [-0.26, 1.02], [1.62, 1.04], [1.9, 0.38]], inner = [[-0.7, 0.36], [-0.24, 0.99], [1.59, 1.01], [1.86, 0.36]];
  const windows = [[[-0.55, 0.47], [-0.17, 0.95], [0.27, 0.95], [0.27, 0.47]], [[0.36, 0.47], [0.36, 0.95], [1.02, 0.95], [1.02, 0.47]], [[1.12, 0.52], [1.12, 0.95], [1.5, 0.95], [1.68, 0.52]]];
  parts.add(paint, slab(frame, 1.66, 0.03, 0.17, windows)).add(glass, slab(inner, 1.6, 0.01, 0.17));
  const screenLean = Math.atan2(0.48, 0.64);
  parts.add(glass, box(1.36, 0.66, 0.02, 0.008), [0, 0.7, -0.525], [screenLean, 0, 0]).add(glass, box(1.2, 0.46, 0.02, 0.008), [0, 0.74, 1.775], [-Math.atan2(0.28, 0.66), 0, 0]);
  for (const x of [-0.32, 0.3]) parts.add(black, box(0.52, 0.018, 0.02, 0.005), [x, 0.425, -0.735], [0.7, 0, 0.1]);
  parts.add(roofPaint, slab([[-0.33, 1.0], [-0.27, 1.075], [1.62, 1.09], [1.72, 1.02]], 1.5, 0.035));
  // Rack: rails, bars, a case, two cans, and lamps in front.
  parts.add(black, box(0.045, 0.045, 1.86), [0.66, 1.19, 0.72], [0, 0, 0], true);
  for (let i = 0; i < 6; i++) parts.add(black, box(1.36, 0.028, 0.05), [0, 1.175, -0.15 + i * 0.35]);
  for (const z of [-0.12, 0.7, 1.5]) parts.add(black, box(0.05, 0.12, 0.09), [0.66, 1.12, z], [0, 0, 0], true);
  parts.add(steel, box(0.62, 0.24, 0.92, 0.03), [-0.26, 1.32, 0.95]).add(black, box(0.64, 0.02, 0.94, 0.008), [-0.26, 1.36, 0.95]);
  for (const z of [0.72, 1.12]) parts.add(can, box(0.17, 0.44, 0.34, 0.04), [0.36, 1.29, z], [0, 0, 1.57]).add(black, box(0.05, 0.05, 0.05), [0.36 - 0.2, 1.36, z]);
  parts.add(black, box(1.12, 0.1, 0.09, 0.02), [0, 1.21, -0.27]);
  for (let i = 0; i < 6; i++) parts.add(lamp, box(0.14, 0.06, 0.02, 0.01), [-0.45 + i * 0.18, 1.21, -0.315]);
  // Face: one dark band across the whole front, two square lamps in it, a steel bumper with a winch.
  parts.add(black, box(1.62, 0.25, 0.06, 0.02), [0, 0.13, -2.02]).add(steel, box(0.8, 0.026, 0.05, 0.008), [0, 0.18, -2.05]).add(steel, box(0.8, 0.026, 0.05, 0.008), [0, 0.08, -2.05]);
  parts.add(chrome, box(0.27, 0.19, 0.05, 0.03), [0.62, 0.13, -2.045], [0, 0, 0], true).add(lamp, box(0.1, 0.11, 0.03, 0.015), [0.56, 0.13, -2.065], [0, 0, 0], true).add(lamp, box(0.1, 0.11, 0.03, 0.015), [0.68, 0.13, -2.065], [0, 0, 0], true);
  parts.add(amber, box(0.08, 0.07, 0.05, 0.015), [0.8, 0.13, -2.03], [0, 0.4, 0], true);
  parts.add(steel, slab([[-2.24, -0.12], [-2.26, -0.03], [-2.1, 0.0], [-1.94, 0.0], [-1.94, -0.2], [-2.1, -0.24]], 1.72, 0.02)).add(under, box(0.95, 0.02, 0.5), [0, -0.31, -1.95], [-0.42, 0, 0]);
  parts.add(black, rod(0.055, 0.36, 14), [0, 0.035, -2.13], [0, 0, Math.PI / 2]).add(steel, box(0.09, 0.14, 0.14), [0.2, 0.035, -2.13], [0, 0, 0], true).add(red, new THREE.TorusGeometry(0.045, 0.014, 8, 16), [0.55, -0.1, -2.27], [0, 0, 0], true);
  parts.add(steel, rod(0.026, 0.9), [0, 0.2, -2.17], [0, 0, Math.PI / 2]).add(steel, rod(0.026, 0.24), [0.45, 0.09, -2.17], [0, 0, 0], true);
  // The back is what the player looks at all the time: a rubber frame round the pane, a wiper, a handle, hinges for the wheel, a plate, and lamps with a rim and three chambers.
  const backLean = -Math.atan2(0.28, 0.66), onDoor = (y: number): number => 1.775 - (y - 0.74) * 0.424;
  for (const y of [0.505, 0.975]) parts.add(rubber, box(1.26, 0.03, 0.03, 0.01), [0, y, onDoor(y) + 0.008], [backLean, 0, 0]);
  parts.add(rubber, box(0.03, 0.5, 0.03, 0.01), [0.615, 0.74, onDoor(0.74) + 0.008], [backLean, 0, 0], true);
  parts.add(black, box(0.42, 0.014, 0.016, 0.005), [-0.2, 0.575, onDoor(0.575) + 0.026], [backLean, 0, 0.16]).add(black, box(0.05, 0.05, 0.04, 0.012), [0.02, 0.53, onDoor(0.53) + 0.03]);
  parts.add(black, box(0.16, 0.05, 0.03, 0.012), [-0.52, 0.3, 2.015]).add(steel, box(0.09, 0.05, 0.05, 0.01), [0.62, 0.3, 2.01]).add(steel, box(0.09, 0.05, 0.05, 0.01), [0.62, 0.08, 2.02]);
  parts.add(roofPaint, box(0.36, 0.11, 0.012, 0.004), [-0.5, 0.1, 2.035]).add(black, box(0.4, 0.15, 0.012, 0.004), [-0.5, 0.1, 2.028]);
  for (const y of [0.07, 0.155, 0.245, 0.335]) parts.add(black, box(0.125, 0.012, 0.075, 0.004), [0.8, y, 2.0], [0, 0, 0], true);
  parts.add(black, box(0.014, 0.28, 0.075, 0.004), [0.742, 0.2, 2.0], [0, 0, 0], true).add(black, box(0.014, 0.28, 0.075, 0.004), [0.858, 0.2, 2.0], [0, 0, 0], true);
  // Back: bumper, lamps, spare wheel, ladder. Sides: flares, sills, mirrors, handles, a snorkel, mud flaps.
  parts.add(steel, slab([[1.95, 0.0], [2.16, 0.0], [2.18, -0.16], [1.95, -0.2]], 1.72, 0.02)).add(red, box(0.1, 0.27, 0.05, 0.015), [0.8, 0.2, 2.0], [0, 0, 0], true).add(amber, box(0.1, 0.08, 0.05, 0.015), [0.8, 0.02, 2.0], [0, 0, 0], true);
  for (const z of [-1.36, 1.36]) {
    const out = arch(z, 0.63, 6, 174), into = arch(z, 0.55, 174, 6), flare = slab([...out, ...into], 0.15, 0.018);
    parts.add(under, slab([...arch(z, 0.562, 12, 168), ...arch(z, 0.545, 168, 12)], 1.74, 0));
    parts.add(black, flare, [0.9, 0, 0], [0, 0, 0], true).add(rubber, box(0.27, 0.26, 0.014, 0.005), [0.83, -0.35, z + 0.6], [0.16, 0, 0], true);
    parts.add(under, rod(0.05, 1.3), [0, -0.33, z], [0, 0, Math.PI / 2]).add(under, new THREE.SphereGeometry(0.15, 14, 10), [0.12, -0.35, z]);
  }
  parts.add(black, rod(0.048, 1.62, 12), [0.88, -0.24, 0], [Math.PI / 2, 0, 0], true);
  for (const z of [-0.6, 0, 0.6]) parts.add(black, box(0.22, 0.04, 0.05), [0.78, -0.23, z], [0, 0, 0], true);
  parts.add(black, box(0.2, 0.17, 0.09, 0.03), [1.01, 0.52, -0.5], [0, -0.15, 0], true).add(black, box(0.13, 0.035, 0.05), [0.87, 0.46, -0.5], [0, 0, 0], true).add(chrome, box(0.16, 0.13, 0.006, 0.003), [1.01, 0.52, -0.452], [0, -0.15, 0], true);
  for (const z of [0.2, 0.93]) parts.add(black, box(0.025, 0.03, 0.16, 0.01), [0.9, 0.3, z], [0, 0, 0], true);
  parts.add(black, box(0.07, 0.07, 0.6), [0.9, 0.36, -0.95], [0.05, 0, 0]).add(black, rod(0.038, 0.86, 12), [0.86, 0.78, -0.47], [0.62, 0, 0.12]).add(black, box(0.11, 0.17, 0.12, 0.03), [0.79, 1.17, -0.24]);
  parts.add(black, rod(0.006, 1.1, 6), [-0.7, 0.85, -0.95], [0.12, 0, 0]);
  parts.into(body);

  // A wheel stands across the car, so it is built round the Y axis and laid on its side.
  const R = T.wheelRadius, tyre = make(0x1c1b1a, 0.93), rim = make(0x5a5d62, 0.42, 0.85);
  {
    const across = g.yz.length(), grime = at(g.yz.add(g.x), 0.45).r, full = across.smoothstep(0.24, R - 0.02).mul(0.5).add(dirt.mul(0.75)).add(grime.mul(0.5)).smoothstep(0.62, 0.85);
    if (!off.has('dirt')) {
      const clay = mix(color(0x2c2118), color(0x5d4935), grime);
      tyre.colorNode = mix(color(0x1c1b1a), clay, full) as any; tyre.roughnessNode = mix(float(0.93), float(0.6), full) as any;
      rim.colorNode = mix(color(0x5a5d62), clay, full.max(grime.add(dirt).smoothstep(0.75, 1.1))) as any; rim.metalnessNode = float(0.9).mul(full.oneMinus()) as any; rim.roughnessNode = mix(float(0.38), float(0.8), full) as any;
    }
  }
  const wheel = new Parts(), lay: At = [0, 0, Math.PI / 2], round = (list: number[][], n = 48) => new THREE.LatheGeometry(list.map(([r, y]) => new THREE.Vector2(r, y)), n);
  wheel.add(tyre, round([[0.235, -0.11], [0.25, -0.13], [0.3, -0.142], [0.355, -0.138], [0.39, -0.118], [R - 0.018, -0.085], [R - 0.018, 0.085], [0.39, 0.118], [0.355, 0.138], [0.3, 0.142], [0.25, 0.13], [0.235, 0.11]]), [0, 0, 0], lay);
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2, put = (x: number, r: number, geometry: THREE.BufferGeometry, twist: number, lift: number) => {
      const b = a + lift, h = new THREE.Object3D(); h.rotation.set(b, 0, 0); h.updateMatrix();
      wheel.add(tyre, geometry.clone().rotateY(twist).translate(x, r, 0).applyMatrix4(h.matrix));
    };
    for (const side of [-1, 1]) {
      put(side * 0.108, R - 0.018, box(0.07, 0.04, 0.066, 0.006), side * 0.25, side * 0.075);
      put(side * 0.043, R - 0.014, box(0.066, 0.034, 0.05, 0.005), side * 0.5, side * 0.075 + 0.1);
      put(side * 0.134, R - 0.062, box(0.016, 0.06, 0.05, 0.005), 0, side * 0.075);
    }
  }
  const plate = new THREE.Shape(); plate.absarc(0, 0, 0.2, 0, Math.PI * 2);
  for (let i = 0; i < 8; i++) { const h = new THREE.Path(), a = (i / 8) * Math.PI * 2; h.absarc(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.03, 0, Math.PI * 2, true); plate.holes.push(h); }
  wheel.add(rim, round([[0.2, -0.07], [0.225, -0.1], [0.24, -0.125], [0.248, -0.128], [0.248, -0.115], [0.21, -0.04], [0.21, 0.09], [0.248, 0.12]]), [0, 0, 0], lay);
  for (const side of [-1, 1]) wheel.add(rim, new THREE.ExtrudeGeometry(plate, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 20 }), [side * 0.06, 0, 0], [0, side * Math.PI / 2, 0]).add(chrome, rod(0.045, 0.05, 16), [side * 0.085, 0, 0], lay);
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) wheel.add(chrome, rod(0.011, 0.03, 6), [side * 0.085, Math.cos(i * 1.047) * 0.072, Math.sin(i * 1.047) * 0.072], lay);
  wheel.add(steel, rod(0.17, 0.02, 24), [0, 0, 0], lay);
  const spare = new THREE.Group(); wheel.into(spare); spare.rotation.y = Math.PI / 2; spare.position.set(0.12, 0.33, 2.14); body.add(spare);

  // Between body and wheel: an arm that swings, a spring and a damper that get longer and shorter.
  const turns = new THREE.CatmullRomCurve3(Array.from({ length: 73 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.52) * 0.062, i / 72, Math.sin(i * 0.52) * 0.062)));
  const spring = new THREE.TubeGeometry(turns, 110, 0.011, 6), springPaint = muddy(make(0xc9a227, 0.5), 0), arm = box(1, 0.05, 0.12, 0.015).translate(0.5, 0, 0);
  const wheels = HUBS.map(([x]) => {
    const steer = new THREE.Group(), turn = new THREE.Group(), side = Math.sign(x);
    wheel.into(turn); steer.add(turn); body.add(steer);
    const mesh = (geometry: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geometry, m); o.castShadow = true; body.add(o); return o; };
    return { steer, turn, side, arm: mesh(arm, under), spring: mesh(spring, springPaint), damper: mesh(rod(0.028, 1, 10).translate(0, 0.5, 0), steel) };
  });
  scene.add(body);

  const from = new THREE.Vector3(), to = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const between = (o: THREE.Object3D, axis: THREE.Vector3, long: 'x' | 'y') => { o.position.copy(from); to.sub(from); o.scale[long] = to.length(); o.quaternion.setFromUnitVectors(axis, to.normalize()); };
  const materials = new Set<THREE.MeshStandardNodeMaterial>(); body.traverse((o: any) => { if (o.material) materials.add(o.material); });
  return {
    body, materials: [...materials],
    /** `late` is the time since the last step of the rules: the car is drawn where it is by now, or it stutters on a fast screen. */
    drive({ car }: State, late: number): void {
      body.position.set(...car.at).addScaledVector(from.set(...car.speed), late); body.quaternion.set(...car.turn);
      dirt.value = 0.1 + car.dirt * 0.9; stop.value = car.gas < -0.05 ? 1 : 0;
      wheels.forEach((w, i) => {
        const [x, y, z] = HUBS[i], s = car.wheels[i], hub = y - s.long;
        w.steer.position.set(x + w.side * 0.02, hub, z); w.steer.rotation.y = i < 2 ? -car.steer : 0; w.turn.rotation.x = -(s.angle + s.spin * late);
        from.set(w.side * 0.3, -0.3, z); to.set(x - w.side * 0.1, hub - 0.06, z); between(w.arm, X, 'x');
        for (const part of [w.spring, w.damper]) { from.set(x - w.side * 0.2, hub - 0.04, z + 0.05); to.set(x - w.side * 0.26, 0.12, z + 0.02); between(part, Y, 'y'); }
      });
    },
  };
}
