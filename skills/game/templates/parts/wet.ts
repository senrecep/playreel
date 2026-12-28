// Rain on the ground and on the lens: rings where drops land, and drops that bend the picture. Shader parts for three.js with WebGPURenderer, no textures.
// Both take the seconds of the game and no clock of their own, so they stand still when the game does and test pictures repeat.
import { float, Fn, hash, mix, sin, uniform, vec2, vec3 } from 'three/tsl';

/** Rain rings, as a slope to add to the normal of water. Each square of a grid gets one drop at a time, somewhere else each time. Its ring grows and gets weaker. Three grids of different
 *  sizes, and no grid can be seen. `p`: metres on the ground, `far`: metres to the eye, `seconds`: a uniform. `close`: after so many metres along y the ground begins again, 0 for never. */
export const rainRings = (p: any, far: any, seconds: any, close = 0): any => Fn(() => {
  const sum = vec2(0).toVar();
  for (const [about, seed, life, k] of [[0.34, 1, 0.62, 1], [0.23, 40, 0.45, 0.8], [0.47, 90, 0.85, 1]]) {
    const rows = Math.round(close / about), size = close ? close / rows : about, q = p.div(size).add(seed), box = q.floor(), row = close ? box.y.mod(rows) : box.y;
    const id = box.x.add(row.mul(311)).add(500000).toVar(), age = seconds.div(life).add(hash(id)).toVar(), turn = id.add(age.floor().mul(1709)).toVar();
    const from = q.fract().sub(vec2(hash(turn.add(1)), hash(turn.add(2))).mul(0.4).add(0.3)).mul(size).toVar(), r = from.length().max(1e-4).toVar(), young = age.fract();
    const gap = r.sub(young.mul(size * 0.33)).toVar(), wave = sin(gap.mul(190)).mul(gap.mul(gap).mul(-3000).exp());
    sum.addAssign(from.div(r).mul(wave).mul(young.oneMinus().pow(1.5)).mul(k * 1.3));
  }
  return sum.mul(far.smoothstep(9, 26).oneMinus());
})();

/** Water on the lens: how far each drop bends the picture (xy), and how much of the pixel is drop (z). Small ones sit still and dry up, large ones run down and leave a line of beads. */
const drops = (at: any, t: any, much: any) => Fn(() => {
  const wide = vec2(uniform(1).onRenderUpdate(() => innerWidth / innerHeight) as any, 1), p = at.mul(wide).toVar(), bend = vec2(0).toVar(), cover = float(0).toVar();
  const add = (d: any, r: any, much: any) => { const k = d.length().div(r).toVar(), inside = k.smoothstep(0.75, 1).oneMinus().mul(much).toVar(); bend.assign(mix(bend, d.mul(k.mul(k).mul(1.5).add(0.6)), inside)); cover.assign(cover.max(inside)); };
  const rim = at.sub(0.5).length().smoothstep(0.12, 0.62).toVar(); // most of them away from the middle, where the player looks
  for (const [size, seed] of [[9, 3], [23, 11]]) {
    const q = p.mul(size).add(seed), cell = q.floor().toVar(), id = cell.x.add(cell.y.mul(97)).add(seed * 1000 + 500), age = t.div(hash(id).mul(9).add(7)).add(hash(id.add(1))).toVar(), turn = id.add(age.floor().mul(31));
    const at_ = vec2(hash(turn.add(2)), hash(turn.add(3))).mul(0.5).add(0.25), r = hash(turn.add(4)).mul(0.16).add(0.07).mul(age.fract().mul(0.4).oneMinus());
    add(q.fract().sub(at_).mul(vec2(1, 0.88)), r, much.mul(rim).mul(0.55).step(hash(turn.add(5))).mul(age.fract().smoothstep(0.8, 1).oneMinus()));
  }
  // Runners: each column has one drop. It waits, then slides, and the beads behind it get smaller.
  const x = p.x.mul(7), column = x.floor().toVar(), time_ = t.mul(hash(column.add(70)).mul(0.05).add(0.06)).add(hash(column.add(80))).toVar(), go = column.add(time_.floor().mul(53)).add(900);
  const f = time_.fract(), y = f.mul(1.3).add(f.mul(25).sin().mul(0.018)).sub(0.12).toVar(), sway = p.y.mul(21).add(go).sin().mul(0.09), there = much.mul(0.6).step(hash(go));
  const dx = x.fract().sub(hash(go.add(1)).mul(0.4).add(0.3)).sub(sway).div(7).toVar(), above = y.sub(p.y).toVar();
  const bead = p.y.mul(46), size_ = hash(bead.floor().add(go)).mul(0.0055).mul(above.smoothstep(0.02, 0.5).oneMinus()).add(1e-4);
  add(vec2(dx, bead.fract().sub(0.5).div(46)).mul(30), size_.mul(30), there.mul(above.step(0.02)));
  add(vec2(dx, p.y.sub(y).mul(0.72)).mul(30), float(0.4), there);
  return vec3(bend, cover);
})();
/** The picture seen through a wet lens. `flat` is a texture node, `much` from 0 to 1. Give the player a switch: drops on the lens make some people sick, and they hide the road. */
export function wetLens(flat: any, at: any, seconds: any, much: any): any {
  const d = drops(at, seconds, much).toVar() as any;
  // A drop is a tiny wide lens, so it shows the picture upside down and small, and it is dark at the edge.
  const through = flat.sample(at.sub(d.xy.mul(0.42)).clamp(0.002, 0.998)).rgb.mul(d.xy.length().smoothstep(0.25, 0.95).oneMinus().mul(0.75).add(0.3));
  return mix(flat.rgb, through, d.z);
}
