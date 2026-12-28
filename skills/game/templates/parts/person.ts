// A person made by code: clothes with folds, a face, hands with fingers, and 19 bones that are posed by saying where feet and hands are. Needs sculpt.ts beside it.
// Good from 2 m away and further. For a face that fills the screen take a real model with playreel:assets, characters.md, and record its licence.
//   const who = createPerson({ top: 'jacket', head: 'beanie', colors: { top: 0xb8892b } }, paint);   scene.add(who.mesh)
//   who.pose({ hips: [0, 0.94, 0], look: [0.3, 0], hands: { L: { at: [0.35, 1.9, 0.1], fingers: [0, 1, 0], palm: [0, 0, 1] } } });
// The figure looks along +Z, its left is +X, and it stands on y = 0. It is 1.78 m tall.
import * as THREE from 'three/webgpu';
import { attribute, float, normalView, normalWorld, positionGeometry, positionViewDirection, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blend, block, egg, limb, melt, mirrored, sculpt, type Distance, type V } from './sculpt.ts';

export type { V };
/** What can be coloured. `gear` is hat, hood or helmet. */
const DYES = { top: 0x7d2f2a, trim: 0x1c1d20, trousers: 0x2d3540, shoe: 0x3a2f27, sole: 0xb9b2a4, skin: 0xb98363, lip: 0x9a5a4a, hair: 0x2a1d14, gear: 0x24303c, pack: 0x4a5238, dark: 0x0c0b0b, white: 0xd6d0c8, glove: 0x23211f };
type Dye = keyof typeof DYES;
export interface Wear {
  /** A jacket ends at the hips, a coat above the knees. */
  top?: 'jacket' | 'coat'; head?: 'beanie' | 'helmet' | 'hood' | 'hair' | 'bare'; pack?: boolean; gloves?: boolean; colors?: Partial<Record<Dye, number>>;
  /** Metres of one step of the grid: 64,000 to 77,000 triangles at 0.014, which is the default, and 49,000 to 60,000 at 0.02 for people further away. */
  cell?: number;
}

// ---------------------------------------------------------------- bones

/** Arms hang away from the body at rest, or sleeve and jacket would melt into one. */
const A = new THREE.Vector3(0.6, -0.8, 0), P = new THREE.Vector3(-0.8, -0.6, 0), SHOULDER: V = [0.172, 1.405, -0.012];
const alongArm = (k: number, z = 0): V => [SHOULDER[0] + A.x * k, SHOULDER[1] + A.y * k, SHOULDER[2] + z];
const ELBOW = alongArm(0.285, -0.004), WRIST = alongArm(0.54, 0.008), KNUCKLES = alongArm(0.628, 0.008);
const side = (v: V, k: number): V => [v[0] * k, v[1], v[2]];
const JOINTS: Record<string, [parent: string, at: V]> = {
  hips: ['', [0, 0.96, 0]], spine: ['hips', [0, 1.09, 0]], chest: ['spine', [0, 1.25, -0.005]], neck: ['chest', [0, 1.475, -0.02]], head: ['neck', [0, 1.57, -0.005]],
};
for (const [s, k] of [['L', 1], ['R', -1]] as const) Object.assign(JOINTS, {
  [`arm${s}`]: ['chest', side(SHOULDER, k)], [`fore${s}`]: [`arm${s}`, side(ELBOW, k)], [`hand${s}`]: [`fore${s}`, side(WRIST, k)], [`fingers${s}`]: [`hand${s}`, side(KNUCKLES, k)],
  [`leg${s}`]: ['hips', side([0.09, 0.925, 0], k)], [`shin${s}`]: [`leg${s}`, side([0.1, 0.5, 0.012], k)], [`foot${s}`]: [`shin${s}`, side([0.108, 0.085, -0.02], k)],
});
const NAMES = Object.keys(JOINTS);
/** The line that each bone holds, for the share it has in a point of the skin. */
const ENDS: Record<string, V> = { hips: [0, 1.05, 0], spine: [0, 1.2, 0], chest: [0, 1.42, -0.01], neck: [0, 1.55, -0.01], head: [0, 1.75, 0] };
for (const [s, k] of [['L', 1], ['R', -1]] as const) Object.assign(ENDS, { [`arm${s}`]: side(ELBOW, k), [`fore${s}`]: side(WRIST, k), [`hand${s}`]: side(KNUCKLES, k), [`fingers${s}`]: side(alongArm(0.7, 0.01), k), [`leg${s}`]: side([0.1, 0.5, 0.012], k), [`shin${s}`]: side([0.108, 0.085, -0.02], k), [`foot${s}`]: side([0.115, 0.04, 0.13], k) });

// ---------------------------------------------------------------- shapes

/** Cloth: narrow ridges between flat places, that end somewhere. A sine alone looks like muscles, and rings all the way round look like a quilt. `at` runs across the folds, `along` goes with them. */
const fold = (at: number, deep: number, along = 0) => { const v = Math.sin(at) ** 2, w = 0.5 + 0.5 * Math.sin(along); return -deep * v * v * v * w * w; };
const near = (v: number, at: number, wide: number) => Math.exp(-(((v - at) / wide) ** 2));
const cut = (a: number, b: number, k: number) => -blend(-a, b, k);
/** Flatter from front to back than from side to side. */
const flat = (k: number, f: Distance): Distance => (x, y, z) => f(x, y, z * k);

interface Part { name: string; f: Distance; low: V; high: V; cell: number; bones: string[]; dye: Dye | ((x: number, y: number, z: number) => Dye); /** How far an arm may pull at a point: 1 on the sleeve, 0 on the belly beside it. */ sleeve?: Distance }
function parts({ top = 'jacket', head = 'beanie', pack = false, gloves = false, cell = 0.014 }: Wear): Part[] {
  const list: Part[] = [], long = top === 'coat', add = (name: string, f: Distance, low: V, high: V, size: number, bones: string[], dye: Part['dye'], sleeve?: Distance) => { list.push({ name: `${name} ${cell}`, f, low, high, cell: size, bones, dye, sleeve }); };
  const both = (...names: string[]) => names.flatMap((n) => [`${n}L`, `${n}R`]);

  // Jacket or coat. Its hem is wider than the hips, so the legs come out from under it.
  const trunk = flat(1.32, melt(0.09, limb([0, 0.92, 0], [0, 1.1, 0], 0.168, 0.15), limb([0, 1.2, 0.004], [0, 1.33, 0.002], 0.155, 0.166), mirrored(limb([0.03, 1.445, -0.016], [0.158, 1.41, -0.014], 0.07, 0.06)), ...(long ? [limb([0, 0.92, 0], [0, 0.56, 0], 0.166, 0.2)] : [])));
  const sleeve = mirrored(melt(0.03, limb(SHOULDER, ELBOW, 0.065, 0.056), limb(ELBOW, alongArm(0.535, 0.006), 0.058, 0.043)));
  const collar = limb([0, 1.43, -0.018], [0, 1.545, -0.004], 0.092, 0.079), hood = melt(0.04, mirrored(limb([0.012, 1.445, -0.118], [0.082, 1.5, -0.066], 0.052, 0.036)), egg([0, 1.42, -0.125], [0.085, 0.075, 0.035]));
  const hem = long ? 0.55 : 0.835;
  const cloth: Distance = (x, y, z) => {
    const a = Math.abs(x), arm = (a - SHOULDER[0]) * A.x + (y - SHOULDER[1]) * A.y, off = (a - SHOULDER[0]) * -A.y + (y - SHOULDER[1]) * A.x; // metres down the sleeve, and to the side of it
    let t = trunk(x, y, z);
    t += fold(y * 19 + x * (y > 1.2 ? 15 : -9) + z * 6 + 0.7, 0.018, x * 17 + y * 11 + z * 9) * (0.3 + near(y, 0.98, 0.1) + 0.9 * near(y, 1.33, 0.07) * near(a, 0.13, 0.06)); // it bunches over the belt and at the armpit
    if (long) t += 0.017 * Math.sin(Math.atan2(z * 1.3, x) * 7 + 1.3 * Math.sin(y * 5)) * Math.min(1, Math.max(0, (0.98 - y) / 0.35)); // a skirt hangs in long folds
    else t -= 0.007 * near(y, 0.856, 0.018); // the hem is a band
    let s = sleeve(x, y, z) + fold(arm * 25 + 1.5 * Math.sin(Math.atan2(z, off) + 0.6), 0.019, Math.atan2(z, off) * 2 + arm * 21 + (x > 0 ? 1 : 0)) * (0.25 + near(arm, 0.27, 0.08) + 0.8 * near(arm, 0.46, 0.05) + 0.4 * near(arm, 0.08, 0.05));
    s -= 0.005 * near(arm, 0.525, 0.012);
    let d = blend(t, Math.max(s, arm - 0.541), 0.004 + 0.041 * near(arm, 0, 0.17)); // the cuff hangs beside the hip and must not grow into it
    d = blend(d, collar(x, y, z), 0.025);
    if (head !== 'hood') d = blend(d, hood(x, y, z) + fold(y * 30 + x * 14, 0.006, x * 24), 0.018);
    d = cut(d, limbIn(x, y, z), 0.008);
    return Math.max(cut(d, 1.548 - y - z * 0.3, 0.008), hem + 0.006 * Math.sin(x * 21) - y);
  };
  const limbIn = limb([0, 1.515, -0.004], [0, 1.62, 0.004], 0.056, 0.06); // room for the neck
  add(`${top} ${head === 'hood'}`, cloth, [-0.6, hem - 0.03, -0.28], [0.6, 1.58, 0.26], cell, ['hips', 'spine', 'chest', 'neck', ...both('arm', 'fore'), ...(long ? both('leg') : [])],
    (x, y, z) => (z > 0.05 && Math.abs(x) < 0.007 && y < 1.5 ? 'trim' : !long && y < hem + 0.036 ? 'trim' : Math.abs(x) > 0.4 && (Math.abs(x) - SHOULDER[0]) * A.x + (y - SHOULDER[1]) * A.y > 0.512 ? 'trim' : 'top'), (x, y, z) => Math.exp(-((Math.max(0, sleeve(x, y, z)) / 0.03) ** 2)));

  // Trousers: straight, with folds behind the knee and a stack of them on the shoe.
  const seat = flat(1.25, melt(0.06, limb([0, 0.98, 0], [0, 0.91, 0], 0.148, 0.14), mirrored(egg([0.07, 0.9, -0.045], [0.08, 0.085, 0.07])))), leg = mirrored(melt(0.03, limb([0.088, 0.88, -0.004], [0.1, 0.5, 0.012], 0.092, 0.068), limb([0.1, 0.5, 0.01], [0.108, 0.1, -0.02], 0.068, 0.06)));
  add('trousers', (x, y, z) => {
    const a = Math.abs(x), turn = Math.atan2(z, a - 0.1), f = fold(y * 21 + 1.5 * Math.sin(turn + 0.8), 0.019, turn * 2 + y * 19 + (x > 0 ? 1.3 : 0)) * (0.2 + near(y, 0.49, 0.08) + near(y, 0.17, 0.06) + 0.7 * near(y, 0.83, 0.05));
    return Math.max(blend(seat(x, y, z), leg(x, y, z) + f, 0.03), 0.082 - y - Math.min(0.03, Math.max(0, z)) * 0.7, y - 1.02);
  }, [-0.24, 0.05, -0.22], [0.24, 1.04, 0.2], cell, ['hips', ...both('leg', 'shin')], 'trousers');

  // Shoes: a sole that sticks out a little, a toe cap, a tongue with laces.
  const upper = melt(0.03, limb([0.11, 0.062, -0.05], [0.117, 0.05, 0.135], 0.043, 0.038), limb([0.109, 0.13, -0.025], [0.111, 0.08, 0.03], 0.045, 0.045)), sole = melt(0.03, limb([0.11, 0.012, -0.06], [0.113, 0.012, 0.02], 0.045, 0.046), limb([0.113, 0.012, 0.02], [0.119, 0.012, 0.14], 0.046, 0.046));
  add('shoes', mirrored((x, y, z) => {
    const laces = z > 0.02 && z < 0.1 && Math.abs(x - 0.114) < 0.022 && Math.abs(((z * 55) % 1) - 0.5) < 0.22 ? -0.0035 : 0;
    return Math.max(blend(upper(x, y, z) + laces, cut(sole(x, y, z), 0.027 - y, 0.004), 0.005), 0.001 - y);
  }), [-0.18, -0.008, -0.13], [0.18, 0.19, 0.2], Math.min(0.0075, cell * 0.6), both('foot', 'shin'), (_x, y) => (y < 0.0275 ? 'sole' : 'shoe'));

  // Hands: palm, four fingers a little bent, a thumb to the front.
  const at = (a: number, t: number, p: number): V => [SHOULDER[0] + A.x * (0.54 + a) + P.x * p, SHOULDER[1] + A.y * (0.54 + a) + P.y * p, SHOULDER[2] + 0.008 + t];
  const big = gloves ? 1.2 : 1, rows = [[0.03, 0.92], [0.01, 1], [-0.01, 0.95], [-0.029, 0.76]];
  const palm = melt(0.016, limb(at(-0.05, 0, 0), at(0.012, 0, 0), 0.025, 0.024), ...rows.map(([t]) => limb(at(0.012, t * 0.6, 0), at(0.086, t, 0), 0.0145 * big, 0.0115 * big))), thumb = melt(0.01, limb(at(0.016, 0.02, 0.006), at(0.052, 0.047, 0.016), 0.014 * big, 0.0115 * big), limb(at(0.052, 0.047, 0.016), at(0.086, 0.053, 0.022), 0.0112 * big, 0.0085 * big));
  const fingers = rows.map(([t, l]) => melt(0.006, limb(at(0.086, t, 0), at(0.086 + 0.042 * l, t * 1.06, 0.006), 0.0102 * big, 0.0092 * big), limb(at(0.086 + 0.042 * l, t * 1.06, 0.006), at(0.086 + 0.078 * l, t * 1.02, 0.02), 0.0092 * big, 0.0074 * big)));
  const hand: Distance = (x, y, z) => { let d = blend(palm(x, y, z), thumb(x, y, z), 0.014); for (const f of fingers) d = blend(d, f(x, y, z), 0.005); return d; };
  const [hx, hy] = at(0.07, 0, 0);
  add(`right ${gloves}`, mirrored(hand), [-hx - 0.12, hy - 0.13, -0.075], [-hx + 0.1, hy + 0.13, 0.085], Math.min(0.0068, cell * 0.5), both('hand', 'fingers', 'fore'), gloves ? 'glove' : 'skin');
  add(`left ${gloves}`, mirrored(hand), [hx - 0.1, hy - 0.13, -0.075], [hx + 0.12, hy + 0.13, 0.085], Math.min(0.0068, cell * 0.5), both('hand', 'fingers', 'fore'), gloves ? 'glove' : 'skin');

  // Head. Eyes lie halfway up, deep under the brow: from 5 m a face is the shade in these two hollows, under nose and lip, and little more.
  const bone = melt(0.035, egg([0, 1.7, -0.012], [0.074, 0.086, 0.096]), egg([0, 1.637, 0.02], [0.06, 0.084, 0.068]), mirrored(egg([0.037, 1.592, 0.018], [0.024, 0.03, 0.038]))), neck = limb([0, 1.45, -0.022], [0, 1.6, -0.016], 0.055, 0.05);
  const bumps = melt(0.018, egg([0, 1.568, 0.06], [0.023, 0.017, 0.019]), mirrored(egg([0.041, 1.638, 0.05], [0.021, 0.02, 0.021])), limb([-0.03, 1.687, 0.0745], [0.03, 1.687, 0.0745], 0.0115, 0.0115)), nose = melt(0.008, limb([0, 1.678, 0.083], [0, 1.64, 0.1], 0.0075, 0.0105), mirrored(egg([0.0105, 1.635, 0.094], [0.0085, 0.0075, 0.0105])));
  const socket = mirrored(egg([0.031, 1.666, 0.1], [0.0185, 0.0095, 0.022])), ear = mirrored(egg([0.074, 1.652, -0.008], [0.009, 0.029, 0.017]));
  const face: Distance = (x, y, z) => { let d = blend(blend(bone(x, y, z), bumps(x, y, z), 0.022), neck(x, y, z), 0.03); d = blend(cut(d, socket(x, y, z), 0.009), nose(x, y, z), 0.01); return blend(d, ear(x, y, z), 0.008); };
  const small = Math.min(0.0075, cell * 0.55), fine = Math.min(0.0036, cell * 0.28), only = ['head'];
  add('face', face, [-0.1, 1.44, -0.13], [0.1, 1.8, 0.13], small, ['neck', 'head', 'chest'], 'skin');
  const lips = melt(0.003, limb([-0.017, 1.6025, 0.0765], [0.017, 1.6025, 0.0765], 0.0058, 0.0058), limb([-0.013, 1.5945, 0.0765], [0.013, 1.5945, 0.0765], 0.0066, 0.0066)), mouth = limb([-0.024, 1.5985, 0.0845], [0.024, 1.5985, 0.0845], 0.0014, 0.0014);
  add('lips', (x, y, z) => cut(lips(x, y, z + Math.abs(x) * 0.18), mouth(x, y, z), 0.002), [-0.03, 1.582, 0.058], [0.03, 1.614, 0.09], fine, only, 'lip');
  add('brows', mirrored(melt(0.002, limb([0.013, 1.6865, 0.0835], [0.032, 1.6905, 0.0805], 0.0036, 0.0034), limb([0.032, 1.6905, 0.0805], [0.046, 1.686, 0.071], 0.0034, 0.002))), [-0.055, 1.678, 0.055], [0.055, 1.7, 0.095], fine, only, 'hair');
  // An eye is a ball behind two lids. Without them it stares.
  for (const k of [-1, 1]) {
    const ball = egg([0.0305 * k, 1.6655, 0.0735], [0.0118, 0.0118, 0.0118]), lid = egg([0.0305 * k, 1.6655, 0.0735], [0.0137, 0.0137, 0.0137]), slit = egg([0.0305 * k, 1.6645, 0.095], [0.0125, 0.0046, 0.03]), low: V = [0.0305 * k - 0.018, 1.648, 0.058], high: V = [0.0305 * k + 0.018, 1.684, 0.093];
    add(`eye${k}`, ball, low, high, fine, only, (x, y) => (Math.hypot(x - 0.0305 * k, y - 1.665) < 0.0056 ? 'dark' : 'white'));
    add(`lid${k}`, (x, y, z) => cut(lid(x, y, z), slit(x, y, z), 0.0015), low, high, fine, only, 'skin');
  }
  const skull = egg([0, 1.7, -0.012], [0.074, 0.086, 0.096]), back = melt(0.03, skull, neck);
  if (head === 'beanie') add(head, (x, y, z) => { // knitted, with a rolled edge that sits lower at the back
    const low = 1.704 + z * 0.16, cap = blend(skull(x, y, z), egg([0, 1.765, -0.03], [0.06, 0.055, 0.065])(x, y, z), 0.04) - 0.011 - 0.0014 * Math.sin(Math.atan2(x, z) * 34), roll = Math.max(skull(x, y, z) - 0.0195 + 40 * (y - low - 0.021) ** 2, Math.abs(y - low - 0.021) - 0.022);
    return blend(Math.max(cap + fold(y * 45 + x * 14, 0.005, x * 30) * near(y, 1.77, 0.02), low - y), roll, 0.006);
  }, [-0.12, 1.66, -0.15], [0.12, 1.86, 0.12], small, only, 'gear');
  if (head === 'helmet') { // a skate helmet: a round shell with vents, a soft edge and straps
    const shell = egg([0, 1.712, -0.012], [0.102, 0.103, 0.12]), vent = (x: number, y: number, z: number) => Math.min(...[-0.06, 0.005, 0.07].map((s) => limb([-0.034, 1.835, s], [0.034, 1.835, s], 0.011, 0.011)(x, y, z)), ...[-0.05, 0.05].map((s) => limb([s, 1.79, -0.14], [s, 1.755, -0.125], 0.012, 0.012)(x, y, z)));
    add(head, (x, y, z) => cut(Math.max(cut(shell(x, y, z), skull(x, y, z) - 0.006, 0.006), 1.699 + z * 0.12 - 0.034 * near(z, -0.03, 0.045) - y), vent(x, y, z), 0.006), [-0.13, 1.63, -0.16], [0.13, 1.84, 0.13], small, only, (_x, y, z) => (y < 1.708 + z * 0.12 - 0.034 * near(z, -0.03, 0.045) ? 'trim' : 'gear'));
    add('strap', mirrored(melt(0.004, limb([0.081, 1.67, 0.03], [0.068, 1.6, 0.025], 0.004, 0.004), limb([0.083, 1.67, -0.05], [0.068, 1.6, 0.025], 0.004, 0.004), limb([0.068, 1.6, 0.025], [0.005, 1.543, 0.045], 0.004, 0.004))), [-0.1, 1.53, -0.07], [0.1, 1.69, 0.07], 0.005, only, 'dark');
  }
  if (head === 'hood') add(head, (x, y, z) => { // pulled up against the rain. The face lies back in its shade
    const o = melt(0.05, egg([0, 1.69, -0.022], [0.112, 0.124, 0.13]), limb([0, 1.47, -0.035], [0, 1.6, -0.03], 0.103, 0.095), egg([0, 1.74, -0.09], [0.07, 0.07, 0.075]))(x, y, z) + fold(y * 16 + z * 20 + 0.6, 0.009, y * 19 + x * 9) * near(z, -0.02, 0.09);
    return Math.max(cut(cut(o, back(x, y, z) - 0.018, 0.008), egg([0, 1.655, 0.12], [0.078, 0.103, 0.1])(x, y, z), 0.012), 1.455 - y);
  }, [-0.14, 1.44, -0.19], [0.14, 1.85, 0.14], small * 1.3, ['head', 'neck', 'chest'], 'top');
  if (head === 'hair') add(head, (x, y, z) => { // to the chin, parted on one side, in strands
    const strand = -0.0035 * Math.abs(Math.sin(Math.atan2(x, z + 0.03) * 12 + y * 9 + 2 * Math.sin(y * 17)));
    const o = melt(0.03, egg([0, 1.705, -0.016], [0.089, 0.102, 0.114]), mirrored(limb([0.07, 1.69, -0.03], [0.068, 1.585, -0.02], 0.028, 0.02)), limb([0, 1.68, -0.085], [0, 1.57, -0.075], 0.058, 0.05))(x, y, z) + strand;
    return cut(cut(o, back(x, y, z) - 0.003, 0.003), egg([0.004, 1.63, 0.1], [0.062, 0.093 - 0.25 * Math.abs(x - 0.02), 0.09])(x, y, z), 0.012);
  }, [-0.12, 1.53, -0.15], [0.12, 1.82, 0.11], small, only, 'hair');
  if (pack) {
    const sack = melt(0.03, block([0, 1.2, -0.2], [0.135, 0.17, 0.065], 0.05), block([0, 1.13, -0.265], [0.1, 0.085, 0.03], 0.028), block([0, 1.36, -0.195], [0.125, 0.035, 0.072], 0.03));
    add('pack', (x, y, z) => cut(sack(x, y, z) + fold(y * 17 + x * 12, 0.008, x * 19 + y * 8) * (0.4 + near(y, 1.05, 0.05)), Math.abs(y - 1.315) - 0.0022, 0.006), [-0.18, 1.0, -0.33], [0.18, 1.43, -0.1], cell, ['chest', 'spine'], (x, y, z) => (z < -0.13 && Math.abs(Math.abs(x) - 0.07) < 0.011 && y > 1.2 ? 'trim' : 'pack'));
    const arc: V[] = [[0.085, 1.36, -0.16], [0.098, 1.475, -0.08], [0.106, 1.492, -0.01], [0.112, 1.415, 0.1], [0.118, 1.28, 0.137], [0.142, 1.13, 0.1], [0.15, 1.07, -0.06], [0.11, 1.06, -0.15]];
    add('straps', mirrored((x, y, z) => { let d = 9; for (let i = 1; i < arc.length; i++) { const w = i < 5 ? 0.017 : 0.01; d = Math.min(d, limb(arc[i - 1], arc[i], w, w)(x, y, z)); } return d; }), [-0.18, 1.02, -0.2], [0.18, 1.52, 0.16], Math.min(0.01, cell * 0.8), ['chest', 'spine'], 'trim');
  }
  return list;
}

const sewn = new Map<string, { g: THREE.BufferGeometry; dyes: Dye[] }>(), shapes = new Map<string, { g: THREE.BufferGeometry; dyes: Dye[] }>();
/** Triangles, bones and shade of one part. Trousers, shoes, hands and face are the same for everybody and are made once. */
function tailor(part: Part, body: Part[]) {
  const had = sewn.get(part.name); if (had) return had;
  const g = sculpt(part.f, part.low, part.high, part.cell), p = g.attributes.position, n = g.attributes.normal, bones = new Uint16Array(p.count * 4), shares = new Float32Array(p.count * 4), tone = new Float32Array(p.count), dyes: Dye[] = [];
  const v = new THREE.Vector3(), to = new THREE.Vector3(), lines = part.bones.map((name) => new THREE.Line3(new THREE.Vector3(...JOINTS[name][1]), new THREE.Vector3(...ENDS[name])));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const pull = part.sleeve?.(v.x, v.y, v.z) ?? 1, held = lines.map((l, k) => [NAMES.indexOf(part.bones[k]), (l.closestPointToPoint(v, true, to).distanceTo(v) + 0.012) ** -4 * (/^(arm|fore)/.test(part.bones[k]) ? pull : 1)]).sort((q, r) => r[1] - q[1]).slice(0, 4), sum = held.reduce((s, h) => s + h[1], 0);
    held.forEach(([bone, w], k) => { bones[i * 4 + k] = bone; shares[i * 4 + k] = w / sum; });
    // How much sky a point sees: go out from the skin and ask how far away everything is. In a fold, under the chin and between the legs it is close.
    let open = 1;
    for (const [go, much] of [[0.018, 0.45], [0.06, 0.55]]) {
      const x = v.x + n.getX(i) * go, y = v.y + n.getY(i) * go, z = v.z + n.getZ(i) * go; let d = go;
      for (const q of body) if (x > q.low[0] - go && x < q.high[0] + go && y > q.low[1] - go && y < q.high[1] + go && z > q.low[2] - go && z < q.high[2] + go) d = Math.min(d, q.f(x, y, z));
      open -= much * (1 - Math.max(0, d) / go);
    }
    tone[i] = Math.max(0.12, open);
    dyes.push(typeof part.dye === 'string' ? part.dye : part.dye(v.x, v.y, v.z));
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(shares, 4)); g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  const made = { g, dyes };
  sewn.set(part.name, made);
  return made;
}
function shape(wear: Wear) {
  const key = JSON.stringify([wear.top, wear.head, wear.pack, wear.gloves, wear.cell]), had = shapes.get(key);
  if (had) return had;
  const all = parts(wear), body = all.filter((p) => p.cell > 0.0045), made = all.map((part) => tailor(part, body)), whole = { g: mergeGeometries(made.map((m) => m.g)), dyes: made.flatMap((m) => m.dyes) };
  shapes.set(key, whole);
  return whole;
}

/** 1 at the edge of a body, 0 in its middle. Fibres stand up there and catch the light behind: that lifts a dark figure off a dark road. */
export const edge = (normalView as any).dot(positionViewDirection).saturate().oneMinus().pow(3) as any;
/** One material for everybody. `at` reads a grey noise picture that repeats, with its slope in green and blue: `noiseTile` of the land. `rim` is light on the outline, for a night. */
export function personPaint(at?: (p: any, size: number) => any, rim?: any): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial(), dye = attribute('dye', 'vec4') as any, tone = attribute('tone', 'float') as any, g = positionGeometry as any;
  const weave = at ? at(vec2(g.x.add(g.z), g.y.sub(g.z.mul(0.4))), 0.19) : null, cloth = dye.a.smoothstep(0.6, 0.75);
  const worn = weave ? weave.r.mul(0.5).add(weave.a.mul(0.3)).add(0.6).mul(cloth).add(cloth.oneMinus()) : float(1);
  const c = dye.rgb.mul(worn).mul(tone.mul(0.75).add(0.25));
  m.colorNode = c; m.roughnessNode = dye.a; m.aoNode = tone;
  if (rim) m.emissiveNode = edge.mul(rim).mul(tone).mul((normalWorld as any).y.mul(0.5).add(0.5));
  if (weave) m.normalNode = normalView.add(vec3(weave.g.sub(0.5), weave.b.sub(0.5), 0).mul(cloth).mul(0.5)).normalize() as any;
  return m;
}

// ---------------------------------------------------------------- pose

/** Where a hand or a foot is, in metres from the point between the feet. `fingers` and `palm` are directions; `bend` is where the elbow or knee points. `grip`: 0 open, 1 closed. */
export interface Reach { at: V; bend?: V; fingers?: V; palm?: V; grip?: number; /** Only for a foot: its heading and how far the heel is up, in radians. */ turn?: number; tip?: number }
export interface Pose { hips?: V; /** Forward, turn, sideways: of the hips, and of the back from hips to chest. */ lean?: V; back?: V; /** Turn and nod of the head, against the hips. */ look?: [number, number]; hands?: { L?: Reach; R?: Reach }; feet?: { L?: Reach; R?: Reach } }

const basis = (d: THREE.Vector3, axis: THREE.Vector3, q: THREE.Quaternion) => q.setFromRotationMatrix(M.makeBasis(d, axis, C.crossVectors(d, axis)));
const M = new THREE.Matrix4(), C = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);

export function createPerson(wear: Wear, paint: THREE.Material) {
  const { g: whole, dyes } = shape(wear), g = whole.clone(), dye = new Float32Array(dyes.length * 4), c = new THREE.Color();
  Object.assign(g.attributes, whole.attributes); // all people of one shape share its numbers, only the colours are their own
  const table = Object.fromEntries(Object.entries(DYES).map(([k, hex]) => { c.set(wear.colors?.[k as Dye] ?? hex); return [k, [c.r, c.g, c.b, { skin: 0.55, lip: 0.45, dark: 0.35, white: 0.2, gear: wear.head === 'helmet' ? 0.3 : 0.92, sole: 0.7, shoe: 0.6, glove: 0.62 }[k as string] ?? 0.88]]; }));
  dyes.forEach((d, i) => dye.set(table[d], i * 4));
  g.setAttribute('dye', new THREE.BufferAttribute(dye, 4));
  const bones: Record<string, THREE.Bone> = {};
  for (const name of NAMES) { const b = bones[name] = new THREE.Bone(), [parent, at] = JOINTS[name]; b.position.set(...at); if (parent) { b.position.sub(C.set(...JOINTS[parent][1])); bones[parent].add(b); } }
  const mesh = new THREE.SkinnedMesh(g, paint);
  mesh.add(bones.hips); mesh.bind(new THREE.Skeleton(NAMES.map((n) => bones[n]))); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7); // for every pose, so that nobody behind the camera is drawn and three.js need not ask each vertex

  const world: Record<string, { p: THREE.Vector3; q: THREE.Quaternion }> = Object.fromEntries(NAMES.map((n) => [n, { p: new THREE.Vector3(), q: new THREE.Quaternion() }]));
  const e = new THREE.Euler(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), axis = new THREE.Vector3(), mid = new THREE.Vector3(), goal = new THREE.Vector3();
  /** Gives a bone its turn, seen from the figure and not from its parent. */
  const set = (name: string, turn: THREE.Quaternion) => {
    const parent = JOINTS[name][0], w = world[name];
    w.q.copy(turn);
    if (!parent) { bones[name].quaternion.copy(turn); w.p.copy(bones[name].position); return; }
    bones[name].quaternion.copy(r.copy(world[parent].q).invert().multiply(turn)); w.p.copy(bones[name].position).applyQuaternion(world[parent].q).add(world[parent].p);
  };
  const turned = (parent: string, x: number, y: number, z: number) => q.copy(world[parent].q).multiply(r.setFromEuler(e.set(x, y, z, 'YXZ')));
  /** Two bones reach for a point: shoulder, elbow, wrist or hip, knee, ankle. */
  const reach = (upper: string, lower: string, end: string, to: V, bend: V, rest: THREE.Vector3, restBend: THREE.Vector3) => {
    const from = world[JOINTS[upper][0]], root = mid.copy(bones[upper].position).applyQuaternion(from.q).add(from.p), a = bones[lower].position.length(), b = bones[end].position.length();
    dir.copy(goal.set(...to)).sub(root); const far = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 0.01, a + b - 0.004); dir.normalize();
    pole.set(...bend).addScaledVector(dir, -pole.dot(dir)).normalize(); axis.crossVectors(dir, pole).normalize();
    const x = (far * far + a * a - b * b) / (2 * far), h = Math.sqrt(Math.max(0, a * a - x * x)), restAxis = new THREE.Vector3().crossVectors(rest, restBend).normalize(), back = basis(rest, restAxis, new THREE.Quaternion()).invert();
    const up = new THREE.Vector3().addScaledVector(dir, x).addScaledVector(pole, h).normalize(), down = new THREE.Vector3().addScaledVector(dir, far - x).addScaledVector(pole, -h).normalize();
    set(upper, basis(up, axis, q).multiply(back)); set(lower, basis(down, axis, q).multiply(back));
  };
  const pose = (p: Pose): void => {
    const [lx, ly, lz] = p.lean ?? [0, 0, 0], [bx, by, bz] = p.back ?? [0, 0, 0], [turn, nod] = p.look ?? [0, 0];
    bones.hips.position.set(...(p.hips ?? [0, 0.95, 0]));
    set('hips', q.setFromEuler(e.set(lx, ly, lz, 'YXZ')));
    set('spine', turned('hips', bx * 0.5, by * 0.4, bz * 0.5)); set('chest', turned('spine', bx * 0.5, by * 0.6, bz * 0.5));
    set('neck', turned('chest', nod * 0.4, (turn - by) * 0.4, -bz * 0.4)); set('head', turned('neck', nod * 0.6, (turn - by) * 0.6, -bz * 0.4));
    for (const [s, k] of [['L', 1], ['R', -1]] as const) {
      const hand: Reach = p.hands?.[s] ?? { at: [0.27 * k, 0.86, 0.03] }, foot: Reach = p.feet?.[s] ?? { at: [0.1 * k, 0.085, -0.02] }, arm = new THREE.Vector3(A.x * k, A.y, 0), face = new THREE.Vector3(P.x * k, P.y, 0);
      reach(`arm${s}`, `fore${s}`, `hand${s}`, hand.at, hand.bend ?? [0.35 * k, -0.2, -1], arm, new THREE.Vector3(0, 0, -1));
      const f = hand.fingers ? new THREE.Vector3(...hand.fingers).normalize() : new THREE.Vector3().copy(arm).applyQuaternion(world[`fore${s}`].q), n = new THREE.Vector3(...(hand.palm ?? [-k, 0, 0.2])).addScaledVector(f, -new THREE.Vector3(...(hand.palm ?? [-k, 0, 0.2])).dot(f)).normalize();
      set(`hand${s}`, basis(f, n, q).multiply(basis(arm, face, new THREE.Quaternion()).invert()));
      set(`fingers${s}`, q.copy(world[`hand${s}`].q).multiply(r.setFromAxisAngle(Z, -k * (hand.grip ?? 0.15) * 1.75)));
      reach(`leg${s}`, `shin${s}`, `foot${s}`, foot.at, foot.bend ?? [0.12 * k, 0, 1], DOWN, Z);
      set(`foot${s}`, q.setFromEuler(e.set(foot.tip ?? 0, foot.turn ?? 0.14 * k, 0, 'YXZ')));
    }
  };
  pose({});
  return { mesh, bones, pose };
}
export type Person = ReturnType<typeof createPerson>;

/** A step of somebody who walks, from the metres walked and not from the time: so a foot on the ground stays where it is, at any speed up to a brisk walk of 1.5 m/s. Change `hands` after it for what they carry. */
export function walk(metres: number): Pose & { hands: { L: Reach; R: Reach } } {
  const round = metres / 1.25, turn = Math.cos(round * 2 * Math.PI), aside = Math.sin((round - 0.05) * 2 * Math.PI);
  const foot = (k: number): Reach => {
    const u = (((round + (k > 0 ? 0 : 0.5)) % 1) + 1) % 1, x = k * 0.075;
    if (u < 0.6) { const q = u / 0.6, roll = Math.max(0, (q - 0.6) / 0.4) ** 2; return { at: [x, 0.085 + 0.085 * roll, 0.33 - 0.75 * q], tip: roll * 0.75 - 0.3 * Math.max(0, 1 - q / 0.15), turn: k * 0.12 }; }
    const q = (u - 0.6) / 0.4, ease = q * q * (3 - 2 * q);
    return { at: [x, 0.17 - 0.085 * q + 0.05 * Math.sin(q * Math.PI), -0.42 + 0.75 * ease], tip: 0.75 - 1.05 * ease, turn: k * 0.12 };
  };
  const hand = (k: number): Reach => ({ at: [k * 0.27, 0.9 + 0.03 * Math.abs(turn), 0.05 - k * turn * 0.2], grip: 0.35 });
  return { hips: [aside * 0.018, 0.918 - 0.014 * Math.cos(round * 4 * Math.PI), 0], lean: [0.03, -turn * 0.09, -aside * 0.03], back: [0.05, turn * 0.19, aside * 0.04], look: [0, -0.02], feet: { L: foot(1), R: foot(-1) }, hands: { L: hand(1), R: hand(-1) } };
}
