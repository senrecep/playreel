// Three people at the track who wave when the car comes: person.ts with other clothes and another way to wave each. ?off=people takes them away.
// A ready-made person with clips is better close up: characters.md in playreel:assets, with its licence in the ledger.
import * as THREE from 'three/webgpu';
import { createPerson, personPaint, type V, type Wear } from './person.ts';
import { HALF, HUT, roadX } from './road.ts';
import { off } from './look.ts';
import { ground } from './track.ts';

/** Where they stand: metres along the track. When the car has left one place, the same three wait at the next. */
const PLACES = [HUT.s - 6, 352, 700, 1010, 1330];

/** Clothes, height, place, and how each one waves. */
const WHO: { wear: Wear; tall: number; d: number; s: number; way: 'one' | 'both' | 'high'; speed: number }[] = [
  { wear: { top: 'jacket', head: 'beanie', colors: { top: 0xb0842c, trousers: 0x343b44, skin: 0xb07a58, shoe: 0x4a3524, gear: 0x6e2c25, trim: 0x2a2118 } }, tall: 1.02, d: -HALF - 1.7, s: 0, way: 'one', speed: 9.2 },
  { wear: { top: 'coat', head: 'hair', colors: { top: 0x35595c, trousers: 0x4a4238, skin: 0xa8714e, shoe: 0x33291f, hair: 0x33200f, trim: 0x1c2a2c } }, tall: 0.94, d: -HALF - 2.5, s: 1.35, way: 'both', speed: 7.6 },
  { wear: { top: 'jacket', head: 'beanie', pack: true, colors: { top: 0x74302a, trousers: 0x5d5342, skin: 0xc79272, shoe: 0x2d2622, gear: 0x2a3542, pack: 0x3d4a52 } }, tall: 1.05, d: -HALF - 1.9, s: 2.9, way: 'high', speed: 8.4 },
];
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function createPeople(scene: THREE.Scene, at: (p: any, size: number) => any) {
  if (off.has('people')) return () => {};
  const paint = personPaint(at);
  const people = WHO.map((who) => {
    const body = createPerson({ cell: 0.018, ...who.wear }, paint);
    body.mesh.scale.setScalar(who.tall); scene.add(body.mesh);
    return { who, body, eager: 0, look: 0 };
  });
  let last = 0;
  return (clock: number, car: THREE.Vector3, still: boolean): void => {
    const dt = Math.min(0.1, Math.max(0, clock - last)), s = -car.z; last = clock;
    const place = PLACES.find((p) => p > s - 26) ?? PLACES[PLACES.length - 1];
    people.forEach((p, i) => {
      const { who, body: { mesh, pose } } = p, z = -(place + who.s), x = roadX(-z) + who.d, t = clock * who.speed + i * 2.1, slow = clock * 0.9 + i * 1.7;
      mesh.position.set(x, ground(x, z) - 0.015, z);
      const face = Math.atan2(car.x - x, car.z - z), stand = Math.PI / 2 - 0.25 * (i - 1); // they look across the track, and turn to the car
      const turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(face - stand), Math.cos(face - stand)), -1.35, 1.35), gap = Math.hypot(car.x - x, car.z - z);
      if (!(mesh.visible = gap < 140)) return; // further away they are a few pixels, and still a third of a million triangles with their shadows
      const ease = still ? 1 : 1 - Math.exp(-dt * 3.2);
      p.eager += ((gap < 48 ? 1 : 0) - p.eager) * ease; p.look += (turn - p.look) * ease;
      const e = p.eager, beat = Math.sin(t), after = Math.sin(t - 0.6), late = Math.sin(t - 1.1); // elbow, hand, fingers: each comes after the one before
      mesh.rotation.y = stand + p.look * 0.4;
      // The weight goes from one leg to the other. The feet stay, the free knee gives, and the shoulders lean against the hips.
      const shift = Math.sin(slow * 0.6) * 0.03 + (i - 1) * 0.02, hop = who.way === 'both' ? Math.max(0, Math.sin(t * 0.5)) ** 2 : 0, low = 0.945 - Math.abs(shift) * 0.25 - 0.02 * e + 0.035 * hop * e;
      const wave = (side: number, high: number, out: number, wide: number): V => [side * (out + wide * after), high + 0.02 * beat - 0.05 * Math.abs(after), 0.12];
      const rest = (side: number): V => [side * (0.265 + 0.01 * Math.sin(slow)) + shift, 0.885, 0.03 + 0.012 * Math.sin(slow + side)];
      const hand = (side: number, up: number) => {
        const top = who.way === 'high' ? wave(side, 2.02, 0.2, 0.17) : who.way === 'both' ? wave(side, 1.93, 0.36, 0.12 * side) : wave(side, 1.68, 0.44, 0.1);
        // On its way up the hand goes past the side, not through the body.
        const at_ = mix(rest(side), top, up); at_[0] += side * 0.22 * Math.sin(up * Math.PI);
        return { at: at_, bend: mix([side * 0.35, -0.2, -1], [side, -0.9, -0.15], up), fingers: mix([side * 0.12, -1, 0.12], [side * (0.12 + 0.42 * late), 1, 0.05], up), palm: mix([-side, 0, 0.1], [0, 0.05, 1], up), grip: 0.25 * (1 - up) } as const;
      };
      const both = who.way === 'both' ? e : 0;
      pose({
        hips: [shift, low, 0], lean: [0.02, p.look * 0.12, -shift * 1.4], back: [0.02 - 0.05 * e, p.look * 0.2, shift * 2 + beat * 0.035 * e], look: [p.look * 0.55, -0.02 - 0.06 * e + 0.02 * Math.sin(slow)],
        feet: { L: { at: [0.13, 0.085 + 0.03 * hop * e, 0.02 * (i - 1)], turn: 0.2 }, R: { at: [-0.12, 0.085 + 0.03 * hop * e, -0.03 * (i - 1)], turn: -0.12 } },
        hands: { L: hand(1, who.way === 'one' ? e : both), R: hand(-1, who.way === 'high' ? e : both) },
      });
    });
  };
}
