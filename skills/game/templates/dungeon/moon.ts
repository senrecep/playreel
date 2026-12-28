// Moonlight through holes in the vault: the cold light against the torches. Warm at the walls and cold in the middle, again and again into the depth, is what tells the eye how long the hall is.
// Every shaft is a slanted line, and all are alike, so a formula says for any point how much moon arrives there: no light of three.js, no shadow map, no steps. `?off=moon` takes it away.
import * as THREE from 'three/webgpu';
import { cameraViewMatrix, exp, float, Fn, int, Loop, mix, positionGeometry, positionWorld, texture, uniform, vec2, vec3 } from 'three/tsl';
import { live, off } from './look.ts';
import { BAY, ROOF } from './plan.ts';

/** One hole in every second bay, in the crown of the vault. The light leans away from the player and to one side or the other, up to `LEAN` metres for each metre it falls. */
const EVERY = 2 * BAY, FIRST = 1.5 * BAY, WIDE = 0.68, LEAN = [0.3, -0.24];
const COLD = vec3(0.4, 0.64, 1), hero = uniform(new THREE.Vector3(0, 0, 99)) as any;
/** How far shaft k leans to the right (1) or to the left (-1). If all leaned alike they would lie behind each other and look like one. */
const hand = (k: any) => k.mul(2.4).add(0.9).sin() as any;
/** Metres to the side of the nearest shaft, and its hand in z. */
const beside = (p: any) => { const down = float(ROOF).sub(p.y), k = p.z.sub(down.mul(LEAN[1])).add(FIRST).div(-EVERY).add(0.5).toVar(), h = hand(k.floor()); return vec3(p.x.sub(down.mul(LEAN[0]).mul(h)), k.fract().sub(0.5).mul(-EVERY), h).toVar() as any; };
/** The hole itself is broken, not round, and so is its patch of light on the floor. */
const ragged = (q: any, rough: THREE.Texture) => q.length().sub((texture(rough, q.div(3.1).add(0.37)) as any).level(1).r.sub(0.5).mul(0.9)) as any;
let stone: THREE.Texture;

class MoonLight extends THREE.Light {}
class MoonLightNode extends THREE.AnalyticLightNode<MoonLight> {
  static get type() { return 'MoonLightNode'; }
  setup(builder: any): any {
    const { reflectedLight } = builder.context;
    reflectedLight.directDiffuse.toStack(); reflectedLight.directSpecular.toStack();
    Fn(() => {
      const p = positionWorld.toVar() as any, q = beside(p), lean = vec2(q.z.mul(-LEAN[0]), -LEAN[1]).toVar(), lit = ragged(q.xy, stone).smoothstep(WIDE - 0.16, WIDE + 0.1).oneMinus().mul(p.y.smoothstep(ROOF - 0.5, ROOF - 0.2).oneMinus()).toVar();
      // The one shadow somebody would miss: that of the hero on the floor. The line to the moon passes a post that stands where he stands.
      const to = hero.xz.sub(p.xz), t = to.dot(lean).div(lean.dot(lean)).toVar(), gap = to.sub(lean.mul(t)).length();
      lit.mulAssign(gap.smoothstep(0.22, 0.5).max(t.lessThan(0.02).select(float(1), float(0))).max(t.smoothstep(1.7, 2)).max(p.y.smoothstep(0.2, 0.4)));
      builder.lightsNode.setupDirectLight(builder, this, { lightDirection: (cameraViewMatrix as any).transformDirection(vec3(lean.x, 1, lean.y).normalize()), lightColor: COLD.mul(lit).mul(live('moon')) });
    }, 'void')();
    return undefined;
  }
}
MoonLight.registerNode(MoonLightNode as any);

/** Moonlight at a point in the air, for the mist. */
export const moonAt = (p: any): any => (off.has('moon') ? vec3(0) : COLD.mul(exp(beside(p).xy.length().div(WIDE).pow(2).negate())).mul(live('moon')).mul(0.2).add(moonBack(p).mul(0.6)));
/** What the bright patch on the floor gives back to pillars and vault. */
export const moonBack = (p: any, facing?: any): any => {
  if (off.has('moon')) return vec3(0);
  const k = p.z.sub(ROOF * LEAN[1]).add(FIRST).div(-EVERY).add(0.5).toVar(), d = vec3(hand(k.floor()).mul(ROOF * LEAN[0]).sub(p.x), float(0.2).sub(p.y), k.fract().sub(0.5).mul(EVERY)).toVar() as any, far = d.dot(d), side = facing ? facing.dot(d.div(far.sqrt())).mul(0.5).add(0.5) : 1;
  return COLD.mul(live('moon')).mul(0.55).div(far.add(2.2)).mul(d.z.abs().smoothstep(EVERY * 0.3, EVERY * 0.5).oneMinus()).mul(side) as any;
};
/** Dust in the shafts, along a ray. The nearest points of two lines and a bell curve give the sum without a step. */
export const moonAlong = (from: any, way: any, far: any): any => {
  if (off.has('moon')) return vec3(0);
  const sum = float(0).toVar(), first = from.z.negate().sub(FIRST).div(EVERY).floor();
  Loop(6, ({ i }: any) => {
    const k = first.add(float(int(i))).toVar(), fall = vec3(hand(k).mul(LEAN[0]), -1, LEAN[1]).normalize().toVar(), w = from.sub(vec3(0, ROOF, k.mul(-EVERY).sub(FIRST))).toVar(), b = way.dot(fall), d = way.dot(w), e = fall.dot(w), sharp = b.mul(b).oneMinus().max(0.02).toVar();
    const t = b.mul(e).sub(d).div(sharp).toVar(), s = e.sub(b.mul(d)).div(sharp).toVar(), off_ = w.add(way.mul(t)).sub(fall.mul(s)).length(), thick = float(WIDE * 0.8).div(sharp.sqrt()).toVar();
    // Dust hangs in clouds: thinner and thicker down the shaft.
    const dust = (texture(stone, vec2(s.mul(0.09), k.mul(0.31).add(t.mul(0.02)))) as any).level(2).a.mul(1.3).add(0.3);
    sum.addAssign(exp(off_.div(WIDE * 0.8).pow(2).negate()).mul(thick).mul(far.sub(t).div(thick).smoothstep(-1, 1)).mul(t.div(thick).smoothstep(-1, 1)).mul(s.smoothstep(-0.1, 0.25)).mul(dust).mul(t.smoothstep(12, 58).oneMinus()));
  });
  return COLD.mul(sum).mul(live('moon')).mul(live('shaft'));
};

/** Cuts the holes into the material of the vault. */
export function open(vault: THREE.MeshStandardNodeMaterial, rough: THREE.Texture): void {
  if (off.has('moon')) return;
  const edge = ragged(beside(positionWorld as any).xy, rough);
  vault.maskNode = edge.greaterThan(WIDE).or((positionWorld as any).y.lessThan(ROOF - 0.9));
}
export function createMoon(scene: THREE.Scene, rough: THREE.Texture) {
  stone = rough;
  if (off.has('moon')) return () => {};
  scene.add(new MoonLight(0xffffff, 1));
  // Above each hole the broken stones of the roof, lit from above, and the night sky.
  const wall = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), sky = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), up = positionGeometry.y as any;
  wall.colorNode = COLD.mul(up.pow(1.5).mul(0.9).add(0.12)).mul(texture(rough, vec2(positionGeometry.x.add(positionGeometry.z).mul(0.7), up.mul(0.8))).r) as any;
  sky.colorNode = mix(COLD.mul(1.6), vec3(1.2, 1.5, 1.9), 0.4) as any;
  const tube = new THREE.CylinderGeometry(1.05, 1.2, 1, 24, 1, true).translate(0, 0.5, 0), lid = new THREE.CircleGeometry(1.1, 24).rotateX(Math.PI / 2).translate(0, 1, 0), wells = Array.from({ length: 6 }, () => { const g = new THREE.Group(); g.add(new THREE.Mesh(tube, wall), new THREE.Mesh(lid, sky)); scene.add(g); return g; });
  /** `s`: metres along the hall. */
  return (s: number, at: THREE.Vector3): void => {
    hero.value.copy(at);
    const first = Math.floor((s - FIRST) / EVERY);
    for (let i = first; i < first + 6; i++) wells[((i % 6) + 6) % 6].position.set(0, ROOF - 0.12, -(FIRST + i * EVERY));
  };
}
