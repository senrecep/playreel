// The light of the street. A street has hundreds of lamps and no computer can add them all up for every pixel, so each pixel asks only for those that can reach it:
// the two nearest street lamps and the six nearest shops. Which ones that are follows from its place along the road, so a longer street costs nothing more.
import * as THREE from 'three/webgpu';
import {
  bool, Break, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, float, Fn, If, int, interleavedGradientNoise, ivec2, Loop, mix, output, perspectiveDepthToViewZ, positionView, positionWorld,
  projectionDepth, cameraNear, cameraFar, frameId, screenCoordinate, screenUV, select, texture, textureLoad, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { LOOK, off } from './look.ts';
import { fit, LAMP, LENGTH, SLOT, type Lamp, type Shop } from './road.ts';
import { BLADES, SIGNS } from './surfaces.ts';

/** Height of the lamp heads, and how far a lamp and a shop reach, in metres. No light may reach further than to the next cell but one, or its edge shows as a line on the road. */
const HIGH = 6.3, LAMP_REACH = 23, SHOP_REACH = 11.5;
const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]) as any;

/** What moves with the hero. `balls` are three spheres (place and radius) that stand for bike and rider when a light asks what is in its way. */
export const hero = {
  balls: [0, 1, 2].map(() => new THREE.Vector4(0, -99, 0, 0.1)), jets: new THREE.Vector3(0, -99, 0), jetColor: new THREE.Color(0, 0, 0),
  beam: new THREE.Vector3(0, -99, 0), beamTo: new THREE.Vector3(0, 0, -1), beamColor: new THREE.Color(0, 0, 0),
};
const balls = hero.balls.map((b) => uniform(b) as any), jets = uniform(hero.jets) as any, jetColor = uniform(hero.jetColor) as any;
const beam = uniform(hero.beam) as any, beamTo = uniform(hero.beamTo) as any, beamColor = uniform(hero.beamColor) as any;

let table: { lamps: THREE.DataTexture; shops: THREE.DataTexture };
/** Writes the place and the colour of every light into two small pictures. The column is its number along the road. */
export function tellLights(lamps: Lamp[], shops: Shop[]): void {
  const picture = (width: number, height: number) => new THREE.DataTexture(new Float32Array(width * height * 4), width, height, THREE.RGBAFormat, THREE.FloatType);
  // The street is a ring, and a camera near its end already sees the beginning: so the tables start a little before 0 and go on for 16 cells after LENGTH.
  const wide = lamps.length + 18, slots = LENGTH / SLOT + 20;
  table = { lamps: picture(wide, 2), shops: picture(slots, 4) };
  const put = (t: THREE.DataTexture, column: number, row: number, v: number[]) => (t.image.data as Float32Array).set(v, (row * t.image.width + column) * 4);
  for (let i = 0; i < wide; i++) {
    const n = i - 2 + lamps.length, l = lamps[n % lamps.length], lap = Math.floor(n / lamps.length) - 1;
    put(table.lamps, i, 0, [l.headX, HIGH - 0.12, l.headZ - lap * LENGTH, 1]); put(table.lamps, i, 1, [...(l.cool ? [0.66, 0.84, 1] : [1, 0.6, 0.3]), 1]);
  }
  const c = new THREE.Color(), high = new THREE.Color();
  for (const s of shops) {
    const row = s.side < 0 ? 0 : 2, warm = [1, 0.72, 0.42]; // half the colour of the sign, half the light that falls out of the shop
    c.set(SIGNS[s.sign][1]);
    if (s.blade !== undefined) c.lerp(high.set(BLADES[s.blade][1]), 0.5); // the upright sign has no light of its own, it colours that of its shop
    for (const lap of [-1, 0, 1]) {
      const column = s.slot + 4 + (lap * LENGTH) / SLOT;
      if (column < 0 || column >= slots) continue;
      put(table.shops, column, row, [s.x + Math.sin(s.turn) * 1.1, s.blade === undefined ? 2.7 : 3.3, s.z + Math.cos(s.turn) * 1.1 - lap * LENGTH, 1]);
      put(table.shops, column, row + 1, [c.r, c.g, c.b].map((v, i) => (off.has('spill') ? 0 : v * 0.7 + warm[i] * 0.3)).concat(s.turn));
    }
  }
  table.lamps.needsUpdate = table.shops.needsUpdate = true;
}
const lampAt = (i: any, row: number) => textureLoad(table.lamps, ivec2(i.clamp(0, table.lamps.image.width - 1), row)) as any;
const shopAt = (i: any, row: any) => textureLoad(table.shops, ivec2(i.clamp(0, table.shops.image.width - 1), row)) as any;
/** Less with the square of the distance, and exactly nothing at `reach`. */
const fade = (d: any, reach: number, near: number) => d.div(reach).pow(4).oneMinus().max(0).pow(2).div(d.mul(d).add(near)) as any;

/** How much of a light passes the hero: 1 all, 0 nothing. The further the ground is from him, the softer the edge. */
const pastHero = (from: any, way: any, far: any) => balls.reduce((left, b) => {
  const to = b.xyz.sub(from), along = to.dot(way), gap = to.sub(way.mul(along)).length(), soft = along.mul(0.045).add(0.05);
  return left.mul(select(along.greaterThan(0.05).and(along.lessThan(far)), gap.sub(b.w).div(soft).mul(0.5).add(0.5).clamp(0, 1).smoothstep(0, 1), float(1)));
}, float(1) as any);

/** Contact shadow: a short walk through the depth picture towards the light. Whatever is just in front of that line stops it.
 *  SSSNode.js of three does the same for one DirectionalLight. Here every lamp has a direction of its own, so the walk happens inside the light. */
const contact = (depth: any, way: any, reach: any) => Fn(() => {
  // One pixel of road covers more depth the further away it is: 3 cm at 10 m, a metre at 50. Without that slack the whole road in the distance goes dark.
  const slack = positionView.z.mul(positionView.z).mul(0.0005).add(0.012).toVar();
  const STEPS = 14, lit = float(1).toVar(), shift = interleavedGradientNoise(screenCoordinate.add(float(frameId.mod(8)).mul(5.588)) as any).toVar();
  // On the screen the walk is a straight line, so both ends are enough and each step only goes on from there.
  const line = way.mul(reach).toVar(), here = cameraProjectionMatrix.mul(vec4(positionView, 1)).toVar(), there = cameraProjectionMatrix.mul(vec4(line, 0)).toVar();
  Loop(STEPS, ({ i }: any) => {
    const part = float(i).add(shift).add(0.3).div(STEPS).toVar(), z_ = positionView.z.add(line.z.mul(part)), clip = here.add(there.mul(part)).toVar();
    const at = clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5), z = perspectiveDepthToViewZ(projectionDepth(depth.sample(at).r, cameraNear, cameraFar), cameraNear, cameraFar);
    const behind = z.sub(z_); // metres that the line runs behind the surface seen there
    If(behind.greaterThan(slack).and(behind.lessThan(0.3)), () => { lit.assign(lit.min(float(i).div(STEPS).smoothstep(0.55, 1))); Break(); }); // what stands further off throws less, so the shadow has no cut end
  });
  return lit;
})();

/** False where the first pass has already seen something in front of this pixel. Walls are drawn in no order, and what nobody will see needs no light and no fog. */
export const seen = (builder: any): any => {
  const depth = builder.context.depthBefore?.();
  if (!depth) return bool(true);
  return perspectiveDepthToViewZ(projectionDepth(depth.sample(screenUV).r, cameraNear, cameraFar), cameraNear, cameraFar).lessThan(positionView.z.add(positionView.z.mul(positionView.z).mul(0.002).add(0.1)));
};

export class StreetLight extends THREE.Light {}
class StreetLightNode extends THREE.AnalyticLightNode<StreetLight> {
  static get type() { return 'StreetLightNode'; }
  setup(builder: any): any {
    if (builder.context.bare) return undefined;
    const { reflectedLight, depthBefore } = builder.context, isHero = !builder.object.receiveShadow;
    reflectedLight.directDiffuse.toStack(); reflectedLight.directSpecular.toStack();
    Fn(() => {
      const p = positionWorld.toVar(), s = p.z.negate().toVar();
      If(seen(builder), () => {
      const shine = (way: any, colour: any) => builder.lightsNode.setupDirectLight(builder, this, { lightDirection: cameraViewMatrix.transformDirection(way), lightColor: colour });
      const past = (way: any, far: any) => (isHero || off.has('shadow') ? float(1) : pastHero(p, way, far));
      Loop(2, ({ i }: any) => {
        const k = int(s.div(LAMP).sub(0.5).floor()).add(int(i)).add(2).toVar(), to = lampAt(k, 0).xyz.sub(p).toVar(), far = to.length().toVar(), way = to.div(far).toVar();
        const cone = way.y.smoothstep(0.12, 0.7), bright = lampAt(k, 1).rgb.mul(fade(far, LAMP_REACH, 0.4)).mul(cone).mul(live('lamps')).mul(past(way, far)).toVar();
        if (depthBefore) If(positionView.z.greaterThan(-24).and(bright.r.greaterThan(0.03)), () => { bright.mulAssign(contact(depthBefore(), cameraViewMatrix.transformDirection(way), far.mul(0.5).min(1.2))); }); // further away the slack below is larger than any post
        shine(way, bright);
      });
      Loop(6, ({ i }: any) => {
        const k = int(s.div(SLOT).floor()).add(int(i).div(2)).add(3).toVar(), row = int(i).mod(2).mul(2), paint = shopAt(k, row.add(1)).toVar();
        If(paint.r.add(paint.g).add(paint.b).greaterThan(0.01), () => {
          const to = shopAt(k, row).xyz.sub(p).toVar(), far = to.length().toVar(), way = to.div(far).toVar();
          shine(way, paint.rgb.mul(fade(far, SHOP_REACH, 0.9)).mul(live('shops')).mul(past(way, far)));
        });
      });
      const down = jets.sub(p).toVar(), gap = down.length().toVar();
      shine(down.div(gap), jetColor.mul(fade(gap, 6, 0.12)));
      if (!isHero) {
        const to = beam.sub(p).toVar(), far = to.length().toVar(), way = to.div(far).toVar(), in_ = way.negate().dot(beamTo);
        shine(way, beamColor.mul(fade(far, 40, 1)).mul(in_.smoothstep(0.88, 0.985)));
      }
      });
    }, 'void')();
    return undefined;
  }
}
StreetLight.registerNode(StreetLightNode as any);

/** Wet air. It takes light away with the distance and glows where a lamp shines into it. Four looks along the ray for each lamp, spread evenly by the angle at the lamp and not
 *  by the distance: so most of them land close to the lamp, where the light is, and a few are enough. No shadow map is needed for that. */
export function wetAir(noise: THREE.Texture): any {
  return Fn((builder: any) => {
    if (builder.context.bare) return output;
    const from = cameraPosition, ray = positionWorld.sub(from).toVar(), long = ray.length().toVar(), way = ray.div(long).toVar(), thick = live('fog').toVar();
    // Nothing is below the road: the camera of the mirror stands there.
    const slant = select(way.y.lessThan(0), way.y.min(-1e-4), way.y.max(1e-4)), floor = from.y.negate().div(slant);
    const start = select(from.y.lessThan(0), floor.max(0), float(0)).toVar(), end = select(from.y.lessThan(0), long, select(way.y.lessThan(0), floor.min(long), long)).toVar();
    const left = end.sub(start).mul(thick).negate().exp(), up = way.y.abs().toVar();
    const sky = mix(vec3(0.056, 0.058, 0.07), vec3(0.01, 0.017, 0.034), up.pow(0.55)).mul(live('sky'));
    const sum = sky.mul(left.oneMinus()).toVar();
    if (!off.has('cones')) If(seen(builder), () => {
      const shift = interleavedGradientNoise(screenCoordinate.add(float(frameId.mod(16)).mul(5.588)) as any).toVar(), first = int(from.z.negate().div(LAMP).sub(0.5).floor()).add(1).toVar();
      Loop(7, ({ i }: any) => {
        const lamp = lampAt(first.add(int(i)), 0).xyz.sub(from).toVar(), mid = lamp.dot(way).toVar(), off_ = lamp.sub(way.mul(mid)).length().max(0.12).toVar();
        const a = start.sub(mid).div(off_).atan().toVar(), b = end.sub(mid).div(off_).atan().toVar(), part = float(0).toVar();
        // A cone is at most 10.7 m wide on the ground. A line of sight that stays outside it needs no looks.
        const flat = way.xz, close = lamp.xz.dot(flat).div(flat.dot(flat).max(1e-4)).clamp(start, end), aside = lamp.xz.sub(flat.mul(close)).length();
        If(b.greaterThan(a).and(aside.lessThan(9.5)), () => {
          Loop(4, ({ i: j }: any) => {
            const t = mix(a, b, float(j).add(shift).div(4)).tan().mul(off_).add(mid).toVar(), q = way.mul(t).toVar(), to = lamp.sub(q).toVar(), r = to.length().toVar();
            const spot = q.add(from), wisps = (texture(noise, spot.xz.add(vec2(spot.y.mul(0.7), spot.y.mul(-0.4))).div(fit(13)).add(clock.mul(vec2(0.012, 0.02)))) as any).level(0).a;
            part.addAssign(to.y.div(r).smoothstep(0.5, 0.93).mul(wisps.mul(1.1).add(0.25)).mul(t.add(r).mul(thick).negate().exp()).mul(t.smoothstep(0, 7)));
          });
          sum.addAssign(lampAt(first.add(int(i)), 1).rgb.mul(part.mul(b.sub(a)).div(off_).div(4)).mul(live('lamps')).mul(live('cones')).mul(0.01));
        });
      });
      // The signs colour the air in front of them. Without a cone the sum has a short formula, and no steps are needed.
      const near = int(from.z.negate().div(SLOT).floor()).add(4).toVar();
      Loop(14, ({ i }: any) => {
        const k = near.add(int(i).div(2)), row = int(i).mod(2).mul(2), at = shopAt(k, row).toVar();
        If(at.w.greaterThan(0.5), () => {
          const to = at.xyz.sub(from).toVar(), mid = to.dot(way).toVar(), gap = to.sub(way.mul(mid)).length().max(0.35).toVar();
          const seen = end.sub(mid).div(gap).atan().sub(start.sub(mid).div(gap).atan()).max(0).div(gap);
          sum.addAssign(shopAt(k, row.add(1)).rgb.mul(seen).mul(mid.max(0).mul(thick).negate().exp()).mul(live('shops')).mul(live('cones')).mul(0.0022));
        });
      });
      // The headlight: the same, inside its narrow cone.
      const to = beam.sub(from).toVar(), mid = to.dot(way).toVar(), gap = to.sub(way.mul(mid)).length().max(0.1).toVar(), a = start.sub(mid).div(gap).atan().toVar(), b = end.sub(mid).div(gap).atan().toVar(), part = float(0).toVar();
      Loop(5, ({ i: j }: any) => {
        const t = mix(a, b, float(j).add(shift).div(5)).tan().mul(gap).add(mid), away = way.mul(t).sub(to).toVar();
        part.addAssign(away.normalize().dot(beamTo).smoothstep(0.93, 0.995));
      });
      sum.addAssign(beamColor.mul(part.mul(b.sub(a).max(0)).div(gap).div(5)).mul(live('cones')).mul(0.006));
    });
    return vec4(output.rgb.mul(left).add(sum), output.a);
  })();
}
/** Seconds of the game, for all that moves by itself: rain rings, mist, flicker. It stands still when the game does, so two test pictures are the same. */
export const clock = uniform(0) as any;
/** Light in the air at a place, from all sides: for rain, spray and smoke, which have no surface. */
export const lightAt = (p: any): any => Fn(() => {
  const sum = vec3(0.02, 0.026, 0.04).mul(live('sky')).toVar(), s = p.z.negate();
  Loop(2, ({ i }: any) => {
    const k = int(s.div(LAMP).sub(0.5).floor()).add(int(i)).add(2), to = lampAt(k, 0).xyz.sub(p), far = to.length().max(0.5);
    sum.addAssign(lampAt(k, 1).rgb.mul(fade(far, LAMP_REACH, 1)).mul(to.y.div(far).smoothstep(0.35, 0.85)).mul(live('lamps')).mul(0.05));
  });
  Loop(6, ({ i }: any) => {
    const k = int(s.div(SLOT).floor()).add(int(i).div(2)).add(3), row = int(i).mod(2).mul(2);
    sum.addAssign(shopAt(k, row.add(1)).rgb.mul(fade(shopAt(k, row).xyz.sub(p).length(), SHOP_REACH, 1)).mul(live('shops')).mul(0.05));
  });
  const gap = jets.sub(p).length(), ahead = p.sub(beam).toVar(), far = ahead.length();
  sum.addAssign(jetColor.mul(fade(gap, 6, 0.3)).mul(0.05)); sum.addAssign(beamColor.mul(fade(far, 40, 2)).mul(ahead.div(far).dot(beamTo).smoothstep(0.9, 0.99)).mul(0.05));
  return sum;
})();
/** For everything see-through. It is drawn in a picture of its own without a depth buffer, so it asks the picture of the street what stands in front, and fades in the wet air. */
export const inAir = (depth: any): any => {
  const z = perspectiveDepthToViewZ(projectionDepth(depth.sample(screenUV).r, cameraNear, cameraFar), cameraNear, cameraFar);
  return positionView.z.sub(z).smoothstep(0, 0.05).mul(positionView.length().mul(live('fog')).negate().exp());
};
