// A fireball: a light with a shadow that really flies, fire made of particles behind it, a burst and sparks where it ends.
// Every particle knows its whole way from its number and the clock, so nothing is counted or stored from picture to picture, and a test sees the same fire each time.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, float, Fn, mix, mrt, positionGeometry, select, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { off } from './look.ts';
import { makeRng } from './rng.ts';
import { dress, FIRE, type Extra } from './torches.ts';

const SPEED = 11, PUFFS = 900, SPARKS = 320, OVER = 2.4;

export function createFireball(scene: THREE.Scene, rough: THREE.Texture) {
  const light = new THREE.PointLight(0xffa050, 0, 17, 2), lamp: Extra = { at: light.position, color: new THREE.Color(FIRE), strength: 0 };
  if (!off.has('shadow')) dress(light);
  // While nothing flies, the six pictures of its shadow are not drawn.
  light.shadow.autoUpdate = false;
  scene.add(light);

  const from = new THREE.Vector3(), to = new THREE.Vector3(), age = uniform(1e3), flight = uniform(1), a = uniform(from) as any, b = uniform(to) as any;
  const seed = attribute<'vec4'>('seed', 'vec4') as any, more = attribute<'vec4'>('more', 'vec4') as any;
  const quads = (count: number, random: () => number) => {
    const g = new THREE.PlaneGeometry(1, 1);
    for (const name of ['seed', 'more']) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
    return g;
  };
  /** A direction for each particle, evenly to all sides. */
  const anyway = (u: any, v: any) => { const y = u.mul(2).sub(1), r = y.mul(y).oneMinus().max(0).sqrt(), t = v.mul(6.2832); return vec3(t.cos().mul(r), y, t.sin().mul(r)); };
  const make = () => {
    // Premultiplied: fire adds light, and smoke, which has a high alpha, takes some away. One draw does both.
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    m.mrtNode = mrt({ velocity: vec4(0) });
    return m;
  };

  const fire = make(), puffs = Object.assign(new THREE.Mesh(quads(PUFFS, makeRng(5)), fire), { count: PUFFS, frustumCulled: false });
  {
    // Three kinds by their number: the ball itself, the trail behind it, the burst at the end.
    const ball = seed.w.lessThan(0.1), burst = seed.w.greaterThan(0.72), out = anyway(seed.y, seed.z);
    const born = select(ball, float(0), select(burst, flight.add(seed.x.mul(0.05)), seed.x.mul(flight))), life = select(ball, flight, select(burst, more.x.mul(0.5).add(0.25), more.x.mul(0.45).add(0.16)));
    const own = age.sub(born), used = own.div(life).toVar(), alive = used.greaterThan(0).and(used.lessThan(1));
    const place = select(ball, mix(a, b, age.div(flight)).add(out.mul(0.1)), select(burst,
      b.add(out.mul(more.y.mul(1.5).add(0.3)).mul(own.mul(-7).exp().oneMinus())).add(vec3(0, own.mul(own).mul(1.1), 0)),
      mix(a, b, born.div(flight)).add(out.mul(own.mul(0.7).add(0.05))).add(vec3(0, own.mul(own).mul(1.4), 0))));
    const size = select(ball, more.x.mul(0.22).add(0.34), select(burst, used.mul(0.65).add(0.3), used.oneMinus().mul(0.3).add(0.1))).mul(select(alive, float(1), float(0)));
    const face = cameraPosition.sub(place).normalize().toVar(), right = vec3(face.z, 0, face.x.negate()).normalize().toVar(), up = face.cross(right), turn = more.z.mul(6.28).add(own.mul(more.w.sub(0.5)).mul(5)), c = turn.cos(), s = turn.sin(), q = positionGeometry;
    fire.positionNode = place.add(right.mul(q.x.mul(c).sub(q.y.mul(s)).mul(size))).add(up.mul(q.x.mul(s).add(q.y.mul(c)).mul(size)));
    const eaten = texture(rough, uv().mul(0.17).add(more.xy).add(vec2(0, own.mul(0.12)))).r as any, d = uv().sub(0.5).length().mul(2), age1 = (used as any).toVarying();
    const shape = d.oneMinus().add(eaten.sub(0.5).mul(1.6)).sub(age1.mul(0.35)).smoothstep(0.05, 0.75).mul(d.smoothstep(0.7, 1).oneMinus()), heat = age1.oneMinus().mul(shape).toVar();
    const flames = (mix as any)(mix(vec3(0.5, 0.03, 0.004) as any, vec3(1, 0.24, 0.03), heat.smoothstep(0, 0.4)), vec3(1, 0.72, 0.34), heat.smoothstep(0.35, 0.95)).mul(heat.mul(heat).mul(5).add(heat.mul(0.6)));
    const smoke = shape.mul(age1.smoothstep(0.25, 0.7)).mul(age1.smoothstep(0.75, 1).oneMinus()).mul(0.22);
    fire.colorNode = vec4(flames.mul(shape).mul(select(ball, float(0.022), select(burst, float(0.12), float(0.14))).toVarying()).add(vec3(0.03, 0.022, 0.018).mul(smoke)), smoke);
  }
  const hot = make(), sparks = Object.assign(new THREE.Mesh(quads(SPARKS, makeRng(9)), hot), { count: SPARKS, frustumCulled: false });
  {
    const G = 9.8, t = age.sub(flight).toVar(), life = more.x.mul(more.x).mul(1.5).add(0.35), used = t.div(life), alive = used.greaterThan(0).and(used.lessThan(1));
    // They fly back from the wall and to the sides, fall, and jump once from the floor.
    const back = a.sub(b).normalize(), v = anyway(seed.x, seed.y).add(back.mul(0.75)).normalize().mul(seed.z.mul(seed.z).mul(8).add(1.6)).add(vec3(0, 1.4, 0)).toVar(), high = (b.y.sub(0.02) as any).max(0.05);
    const lands = v.y.add(v.y.mul(v.y).add(high.mul(2 * G)).sqrt()).div(G).toVar(), first = t.lessThan(lands), t2 = t.sub(lands), hop = lands.mul(G).sub(v.y).mul(0.34), drag = float(0.4);
    const y = select(first, high.add(v.y.mul(t)).sub(t.mul(t).mul(G / 2)), hop.mul(t2).sub(t2.mul(t2).mul(G / 2)).max(0)), run = select(first, t, lands.add(t2.mul(drag)));
    const place = vec3(b.x.add(v.x.mul(run)), y.add(0.02), b.z.add(v.z.mul(run))).toVar();
    const now = select(first, vec3(v.x, v.y.sub(t.mul(G)), v.z), vec3(v.x.mul(drag), hop.sub(t2.mul(G)), v.z.mul(drag))), face = cameraPosition.sub(place).normalize();
    // A spark is a streak along its way, as long as it flies in one fiftieth of a second.
    const width = face.cross(now).normalize().mul(positionGeometry.x.mul(0.011)), streak = now.mul(positionGeometry.y.mul(0.02)).add(now.normalize().mul(positionGeometry.y.mul(0.012)));
    hot.positionNode = place.add(width.add(streak).mul(select(alive, float(1), float(0))));
    const cool = (used as any).oneMinus().toVarying();
    hot.colorNode = vec4((mix(vec3(1, 0.16, 0.02), vec3(1, 0.66, 0.28), cool) as any).mul(cool.mul(9)), 0);
  }
  if (!off.has('fireball')) scene.add(puffs, sparks);

  let start = -1e3;
  return {
    lamp, light,
    /** One flies at a time. A new one takes the place of what is left of the old. */
    throw(at: THREE.Vector3, goal: THREE.Vector3, t: number): void { from.copy(at); to.copy(goal); flight.value = at.distanceTo(goal) / SPEED; start = t; },
    get busy() { return age.value < flight.value; },
    update(t: number): void {
      const now = t - start, gone = now < 0 || now > flight.value + OVER || off.has('fireball');
      age.value = gone ? 1e3 : now;
      puffs.visible = sparks.visible = !gone;
      const hit = now - flight.value;
      light.position.lerpVectors(from, to, Math.min(1, now / flight.value));
      // The light stays a hand's width in front of the wall, or it lights nothing but one stone.
      light.position.addScaledVector(new THREE.Vector3().subVectors(from, to).normalize(), 0.35);
      light.intensity = gone ? 0 : hit < 0 ? 60 * Math.min(1, now * 8) * (1 + 0.12 * Math.sin(t * 43) + 0.08 * Math.sin(t * 71)) : 190 * Math.exp(-hit * 6.5) + 14 * Math.exp(-hit * 1.6) * Math.max(0, 1 - hit / OVER);
      light.shadow.needsUpdate = !gone;
      lamp.strength = light.intensity;
    },
  };
}
