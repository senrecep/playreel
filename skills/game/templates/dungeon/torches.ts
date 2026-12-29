// Torches: the flames, and the few real lights that walk from torch to torch with the player.
// A light with a shadow draws the scene six more times, once for each side of a cube. So only the nearest few cast one. takeSeats() in lamps.ts says who.
// Of those the nearest one is drawn in every picture and the others in turns: a torch does not move, and what walks far away may be a sixtieth of a second late.
// `?off=` takes a technique away: shadow, flicker, flames, bounce. `turns` draws all shadows in every picture. `?cast=2&map=512` sets the number of shadows and their size.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, Fn, Loop, mix, mrt, normalWorld, positionGeometry, positionWorld, sin, texture, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { takeSeats, type Seat } from './lamps.ts';
import { type Lamps, live, LOOK, off } from './look.ts';
import { moonAlong, moonAt, moonBack } from './moon.ts';
import { BAY, dice, torchAt } from './plan.ts';

const ask = new URLSearchParams(location.search), number = (key: string, usual: number) => Number(ask.get(key) ?? usual);
/** Lights with a shadow, lights without one, and torches whose flame is drawn. */
const CAST = number('cast', 3), PLAIN = 8 - CAST, SHOWN = 14, AHEAD = 5;
export const FIRE = 0xffa562;

/** Every lamp that lights air, mist and walls from all sides: eight torches, then what `extra` hands out. xyz and strength, and a colour. */
const LAMPS = 10, place = Array.from({ length: LAMPS }, () => new THREE.Vector4()), tint = Array.from({ length: LAMPS }, () => new THREE.Vector4());
const placeNode = uniformArray(place, 'vec4') as any, tintNode = uniformArray(tint, 'vec4') as any;
export const lamps: Lamps = {
  glow: Fn(([p]: any) => {
    const sum = vec3(0).toVar();
    Loop(LAMPS, ({ i }: any) => { const l = placeNode.element(i), d = l.xyz.sub(p); sum.addAssign(tintNode.element(i).rgb.mul(l.w.div(d.dot(d).add(0.6)))); });
    return sum.add(moonAt(p));
  }) as any,
  // Dust along a ray under a lamp has an exact answer, so the halo of a torch needs no steps: the angle under which the lamp sees the ray, over its distance.
  along: Fn(([from, way, far]: any) => {
    const sum = vec3(0).toVar();
    Loop(LAMPS, ({ i }: any) => {
      const l = placeNode.element(i), to = l.xyz.sub(from), t = to.dot(way), h = to.sub(way.mul(t)).length().max(0.25);
      sum.addAssign(tintNode.element(i).rgb.mul(l.w).mul(far.sub(t).div(h).atan().add(t.div(h).atan())).div(h));
    });
    return sum.add(moonAlong(from, way, far));
  }) as any,
};

/** Brightness of torch k at second t. The light only gets stronger and weaker. It never moves: 2 cm at the flame are 5 cm at the end of a long shadow, and the whole floor swims. */
const flicker = (k: number, t: number) => (off.has('flicker') ? 1 : 1 + 0.09 * Math.sin(t * 9.7 + k * 2.1) + 0.07 * Math.sin(t * 15.3 + k * 4.7) + 0.05 * Math.sin(t * 27.1 + k * 1.3));

export interface Extra { at: THREE.Vector3; color: THREE.Color; strength: number }
export function createTorches(scene: THREE.Scene, rough: THREE.Texture) {
  const lights = Array.from({ length: CAST + PLAIN }, (_, i) => {
    const light = new THREE.PointLight(FIRE, 0, 19, 2);
    if (i < CAST && !off.has('shadow')) dress(light);
    scene.add(light);
    return light;
  });
  const cast: Seat[] = lights.slice(0, CAST).map(() => ({ id: null, share: 0 })), plain: Seat[] = lights.slice(CAST).map(() => ({ id: null, share: 0 }));

  // What comes back from the walls and the floor. It counts as light from all sides, so the shade in the corners darkens it.
  const back = new THREE.AmbientLight() as THREE.AmbientLight & { colorNode: any };
  back.colorNode = (off.has('bounce') ? vec3(0.06, 0.05, 0.045) : Fn(() => {
    const sum = vec3(0).toVar();
    Loop(LAMPS, ({ i }: any) => {
      const l = placeNode.element(i), d = l.xyz.sub(positionWorld), far = d.dot(d);
      sum.addAssign(tintNode.element(i).rgb.mul(vec3(0.92, 0.88, 0.84)).mul(l.w.div(far.add(5))).mul(normalWorld.dot(d.div(far.sqrt())).mul(0.35).add(0.65)));
    });
    return sum.mul(live('bounce')).mul(2.6).add(moonBack(positionWorld, normalWorld)).add(vec3(0.55, 0.75, 1).mul(live('dark')));
  })()) as any;
  scene.add(back);

  // Iron, flame and embers: one draw each for all torches.
  const roots = new THREE.InstancedBufferAttribute(new Float32Array(SHOWN * 4), 4), iron = new THREE.InstancedMesh(basket(), new THREE.MeshStandardNodeMaterial({ color: 0x1c1a19, roughness: 0.6, metalness: 0.5 }), SHOWN);
  iron.frustumCulled = false; iron.receiveShadow = false; scene.add(iron);
  const clock = uniform(0), root = attribute<'vec4'>('root', 'vec4') as any;
  const side = Fn(() => { const to = cameraPosition.sub(root.xyz); return vec3(to.z, 0, to.x.negate()).normalize(); })();
  const quads = (count: number, each: number): THREE.PlaneGeometry => {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0) as THREE.PlaneGeometry;
    g.setAttribute('root', each === 1 ? roots : new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    return g;
  };
  const shine = () => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); m.mrtNode = mrt({ velocity: vec4(0) }); return m; };
  const flame = shine(), flames = Object.assign(new THREE.Mesh(quads(SHOWN, 1), flame), { count: SHOWN, frustumCulled: false });
  {
    flame.positionNode = root.xyz.add(side.mul(positionGeometry.x.mul(0.62))).add(vec3(0, positionGeometry.y.mul(0.95).sub(0.12), 0));
    const y = uv().y as any, x = uv().x.sub(0.5).mul(2) as any, k = root.w;
    const slow = texture(rough, vec2(uv().x.mul(0.16).add(k.mul(0.37)), y.mul(0.13).sub(clock.mul(0.24)))) as any, fast = texture(rough, vec2(uv().x.mul(0.3).add(k.mul(0.71)), y.mul(0.2).sub(clock.mul(0.42)))) as any;
    // Tongues: the higher, the more the noise pushes them aside and eats them.
    const bent = x.add(slow.r.sub(0.5).mul(y).mul(2.4)), wide = y.smoothstep(-0.05, 0.16).mul(y.oneMinus().pow(0.8)).mul(0.62).add(0.02);
    const body = bent.abs().div(wide).oneMinus().sub(fast.r.sub(0.36).mul(y).mul(3.4)).toVar(), heat = body.smoothstep(0, 0.9), shape = body.smoothstep(0, 0.28);
    const beat = sin(clock.mul(9.7).add(k.mul(2.1))).mul(0.09).add(1);
    flame.colorNode = vec4((mix(vec3(1.0, 0.16, 0.02) as any, vec3(1.0, 0.62, 0.2), heat) as any).mul(heat.mul(9).add(1.6)).mul(beat).add(vec3(0.05, 0.12, 0.5).mul(y.smoothstep(0.05, 0.22).oneMinus()).mul(shape)), shape.mul(y.smoothstep(0.75, 1).oneMinus()));
  }
  const EACH = 9, ember = shine(), embers = Object.assign(new THREE.Mesh(quads(SHOWN * EACH, EACH), ember), { count: SHOWN * EACH, frustumCulled: false });
  {
    const own = root.w.fract(), life = clock.mul(own.mul(0.35).add(0.35)).add(own.mul(17)).fract().toVar(), way = own.mul(251).fract().sub(0.5) as any, big = life.oneMinus().mul(0.011);
    const sway = sin(life.mul(9).add(own.mul(40))).mul(0.09).mul(life);
    ember.positionNode = root.xyz.add((vec3 as any)(way.mul(life).mul(0.7).add(sway), life.mul(1.7).add(0.15), own.mul(83).fract().sub(0.5).mul(life).mul(0.7))).add(side.mul(positionGeometry.x.mul(big) as any)).add((vec3 as any)(0, positionGeometry.y.mul(big).mul(1.8), 0));
    ember.colorNode = (vec4 as any)(vec3(1, 0.36, 0.08).mul(life.oneMinus().mul(7)), 1);
  }
  if (!off.has('flames')) scene.add(flames, embers);

  let shown = NaN, picture = 0;
  const o = new THREE.Object3D(), warm = new THREE.Color(FIRE);
  const move = (first: number) => {
    const small = embers.geometry.attributes.root as THREE.InstancedBufferAttribute;
    for (let i = 0; i < SHOWN; i++) {
      const k = first + i, p = torchAt(k);
      const own = ((k % SHOWN) + SHOWN) % SHOWN; // each torch keeps its place in the lists, or it gets the past of its neighbour
      roots.setXYZW(own, p.x, p.y, p.z, ((k % 64) + 64) % 64);
      o.position.set(p.x, p.y, p.z); o.rotation.y = p.x > 0 ? Math.PI : 0; o.updateMatrix(); iron.setMatrixAt(own, o.matrix);
      for (let e = 0; e < EACH; e++) small.setXYZW(own * EACH + e, p.x, p.y, p.z, 0.02 + 0.96 * dice(k, e));
    }
    roots.needsUpdate = small.needsUpdate = iron.instanceMatrix.needsUpdate = true;
  };

  return {
    lights,
    /** `s`: metres along the hall. `extra`: the crystal and the fireball, which light air and walls too. */
    update(t: number, s: number, extra: Extra[]): void {
      clock.value = t;
      const first = Math.floor(s / BAY) - 2;
      if (first !== shown) move(shown = first);
      const near = Array.from({ length: SHOWN }, (_, i) => ({ id: first + i, far: Math.abs(-torchAt(first + i).z - s - AHEAD) }));
      takeSeats(cast, near, BAY * 0.75);
      // The others are asked from a place further ahead, because that is where the player looks.
      takeSeats(plain, near.filter((n) => !cast.some((c) => c.id === n.id)).map((n) => ({ id: n.id, far: Math.abs(-torchAt(n.id).z - s - 14) })), BAY);
      const turns = !off.has('turns') && CAST > 1, nearest = cast.reduce((best, seat, i) => (seat.share > cast[best].share ? i : best), 0);
      for (let i = 0; i < CAST; i++) { lights[i].shadow.autoUpdate = !turns; if (turns) lights[i].shadow.needsUpdate = i === nearest || (i - nearest + CAST) % CAST === 1 + (picture % (CAST - 1)); }
      picture++;
      [...cast, ...plain].forEach((seat, i) => {
        const light = lights[i], beat = seat.id === null ? 0 : flicker(seat.id, t) * (i < CAST ? 1 : seat.share);
        light.intensity = LOOK.torch * beat;
        if (seat.id !== null) { const p = torchAt(seat.id); light.position.set(p.x, p.y + 0.32, p.z); }
        // The torch keeps its light, and only the shadow fades before the seat goes to another one.
        if (light.castShadow) light.shadow.intensity = seat.share;
        place[i].set(light.position.x, light.position.y, light.position.z, light.intensity * 0.1);
        tint[i].set(warm.r, warm.g, warm.b, 0);
      });
      for (let i = 0; i < LAMPS - lights.length; i++) {
        const e = extra[i];
        if (!e) { place[lights.length + i].w = 0; continue; }
        place[lights.length + i].set(e.at.x, e.at.y, e.at.z, e.strength * 0.1); tint[lights.length + i].set(e.color.r, e.color.g, e.color.b, 0);
      }
    },
  };
}

/** Gives a point light its cube of shadows. */
export function dress(light: THREE.PointLight, size = number('map', 1024)): void {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.camera.near = 0.15;
  light.shadow.bias = -0.0015; light.shadow.normalBias = 0.03; light.shadow.radius = 2.5;
}

/** A basket of iron bars on an arm that goes into the wall at -X. */
function basket(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], bar = (a: number[], b: number[], r: number) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6), m = new THREE.Matrix4();
    m.compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize()), new THREE.Vector3(1, 1, 1));
    parts.push(g.applyMatrix4(m));
  };
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; bar([Math.cos(a) * 0.055, -0.2, Math.sin(a) * 0.055], [Math.cos(a) * 0.125, 0.06, Math.sin(a) * 0.125], 0.008); }
  for (const [y, r] of [[-0.2, 0.06], [-0.06, 0.09], [0.05, 0.125]]) parts.push(new THREE.TorusGeometry(r, 0.011, 5, 20).rotateX(Math.PI / 2).translate(0, y, 0));
  bar([-0.5, -0.42, 0], [0, -0.2, 0], 0.017); bar([-0.5, -0.1, 0], [-0.09, -0.06, 0], 0.014);
  parts.push(new THREE.BoxGeometry(0.04, 0.5, 0.13).translate(-0.43, -0.26, 0), new THREE.SphereGeometry(0.075, 8, 5).scale(1, 0.6, 1).translate(0, -0.12, 0));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}
