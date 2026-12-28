// The stand-in hero: a wizard seen from behind, with a staff that ends in a crystal. Replace him with a GLB model of your own, see `characters.md` in playreel:assets.
// He looks along -Z, as the camera does. `?off=crystal` puts a dull stone on the staff.
import * as THREE from 'three/webgpu';
import { cameraPosition, color, float, Fn, mix, modelWorldMatrixInverse, normalGeometry, normalView, positionGeometry, positionPrevious, positionViewDirection, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { off } from './look.ts';
import { dice } from './plan.ts';
import type { Extra } from './torches.ts';

export function createWizard(rough: THREE.Texture) {
  const group = new THREE.Group(), stride = uniform(0), last = uniform(0), pace = uniform(0);
  const put = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  /** A turned shape with folds that get deeper towards the hem: narrow valleys between round pipes, no two alike, some of which end halfway up. A plain sine makes a painted bell. `open`: half the angle that stays free in front, as a cape does. */
  const cloth = (line: number[][], folds: number, deep: number, sides = 200, open = 0) => {
    const g = new THREE.LatheGeometry(new THREE.SplineCurve(line.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(40), sides, Math.PI + open, 2 * (Math.PI - open)), p = g.attributes.position, low = Math.min(...line.map((l) => l[1])), high = Math.max(...line.map((l) => l[1]));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), down = 1 - (p.getY(i) - low) / (high - low), way = a * folds * 0.5 + Math.sin(a * 3 + 0.4) * 0.9 + Math.sin(a * 5 + 2) * 0.35, starts = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(a * 4 + 1)), much = THREE.MathUtils.smoothstep(down, starts * 0.4, starts + 0.5),
        k = 1 + deep * much * (0.55 - 1.5 * (1 - Math.abs(Math.sin(way))) ** 2.2 + 0.18 * Math.sin(a * (folds * 2 + 1) + down * 2)) - 0.03 * Math.sin(Math.PI * down) * Math.sin(down * 9 + a * 2);
      p.setXYZ(i, x * k, p.getY(i) - down * 0.014 * Math.sin(way * 2 + 1), z * k * 0.86);
    }
    g.computeVertexNormals();
    return g;
  };
  const wool = (dark: number, light: number, trim = 0) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, side: THREE.DoubleSide }), weave = texture(rough, uv().mul(vec2(3, 2))) as any, worn = texture(rough, uv().mul(vec2(0.7, 0.5)).add(0.3)) as any;
    m.colorNode = mix(color(dark), color(light), weave.r.mul(0.6).add(worn.a.mul(0.7)).sub(0.25)) as any;
    // Threads, and long creases that run down the cloth. Without them it is a painted bell.
    const thread = texture(rough, uv().mul(vec2(9, 5))) as any, crease = texture(rough, uv().mul(vec2(1.6, 0.22)).add(0.11)) as any;
    m.normalNode = normalView.add(vec3(crease.g.sub(0.5).mul(1.5).add(thread.g.sub(0.5).mul(0.7)), crease.b.sub(0.5).mul(0.4).add(thread.b.sub(0.5).mul(0.7)), 0)).normalize() as any;
    if (trim) { // A woven band, and dust above the hem.
      const band = uv().y.sub(0.045).abs().smoothstep(0.014, 0.02).oneMinus(), knot = sin(uv().x.mul(260)).mul(0.5).add(0.5);
      m.colorNode = mix(mix(m.colorNode as any, color(0x6a5c49), uv().y.smoothstep(0, 0.16).oneMinus().mul(worn.r)), mix(color(trim), color(0x2a1d0c), knot.mul(0.6)), band) as any;
      // The hem swings with the steps, a little late, and more at the back.
      const p = positionGeometry, down = p.y.smoothstep(0.05, 1.0).oneMinus(), a = p.x.atan(p.z), swing = down.mul(down).mul(pace);
      const hangs = (step: any) => p.add(vec3(sin(step.sub(down.mul(0.9)).add(a)).mul(0.035).mul(swing), 0, sin(step.mul(2).sub(down).add(a.mul(2))).mul(0.03).add(0.07).mul(swing)));
      m.positionNode = Fn(() => { positionPrevious.assign(hangs(last)); return hangs(stride); })() as any; // `traa` asks where the hem was one picture ago
    }
    return m;
  };
  const robe = wool(0x1a2238, 0x5a6d98, 0x57492f), cape = wool(0x1f1a26, 0x5c4c68, 0x4d4029), leather = new THREE.MeshStandardNodeMaterial({ color: 0x3a2618, roughness: 0.6 }), skin = new THREE.MeshStandardNodeMaterial({ color: 0xb07a58, roughness: 0.6 });
  put(cloth([[0.36, 0.03], [0.335, 0.2], [0.29, 0.5], [0.235, 0.85], [0.195, 1.02], [0.2, 1.15], [0.215, 1.3], [0.17, 1.44], [0.07, 1.52]], 11, 0.16), robe);
  // The cape lies over both shoulders and upper arms, and the arms come out of its open front. So no sleeve has to be joined to a shoulder.
  put(cloth([[0.43, 0.3], [0.4, 0.55], [0.36, 0.85], [0.325, 1.08], [0.3, 1.24], [0.278, 1.34], [0.225, 1.43], [0.13, 1.5], [0.1, 1.55]], 9, 0.19, 260, 0.75).translate(0, 0, 0.012), cape);
  put(new THREE.TorusGeometry(0.088, 0.028, 10, 40).rotateX(Math.PI / 2).scale(1.05, 1.3, 1).translate(0, 1.515, 0.005), cape); // a rolled collar, narrower than the hollows between the locks of hair, or it shows through them
  put(new THREE.TorusGeometry(0.2, 0.018, 8, 40).rotateX(Math.PI / 2).scale(1.02, 1.6, 0.88).translate(0, 1.02, 0), leather);
  put(new THREE.SphereGeometry(0.1, 20, 14).scale(0.92, 1.12, 1).translate(0, 1.63, -0.01), skin);
  // Grey hair under a hat of old felt: a broad, uneven brim, a crown that has sunk into folds, and a tip that has given up.
  put(cloth([[0.165, 1.34], [0.168, 1.44], [0.158, 1.54], [0.12, 1.64], [0.08, 1.7]], 13, 0.16, 72).translate(0, 0, 0.012), new THREE.MeshStandardNodeMaterial({ color: 0x8f8a82, roughness: 0.85, side: THREE.DoubleSide }));
  {
    const line = [[0.3, 1.655], [0.295, 1.668], [0.2, 1.69], [0.13, 1.7], ...Array.from({ length: 28 }, (_, i) => [0.125 * (1 - i / 28) ** 0.85 + 0.002, 1.72 + i * 0.0172]), [0.001, 2.2]], g = new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), 56), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i), brim = THREE.MathUtils.smoothstep(Math.hypot(x, z), 0.14, 0.3), a = Math.atan2(x, z), tip = Math.max(0, y - 1.84);
      p.setXYZ(i, x + tip * tip * 1.0, y - tip * tip * 0.75 + brim * (0.034 * Math.sin(a * 2 + 0.6) + 0.022 * Math.sin(a * 3) + 0.008 * Math.sin(a * 7 + 2)) + 0.006 * Math.sin(y * 70), z + tip * 0.34 + 0.006 * Math.cos(y * 55));
      if (y > 1.72 && y < 2.17) { const fold = 1 - 0.2 * Math.max(0, Math.sin(y * 52 + a * 1.1 + Math.sin(a * 2))) ** 3; p.setX(i, p.getX(i) * fold); p.setZ(i, p.getZ(i) * fold); }
    }
    g.computeVertexNormals(); put(g, wool(0x151a2a, 0x34405e));
    put(new THREE.TorusGeometry(0.125, 0.013, 8, 40).rotateX(Math.PI / 2).scale(1, 1.5, 1).translate(0, 1.722, 0), leather);
  }
  const tube = (points: number[][], r: number[], sides = 14, rows = 14) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), rows, 1, sides), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { // the tube has radius 1, and here it gets its own at every row
      const t = (Math.floor(i / (sides + 1)) / rows) * (r.length - 1), k = Math.min(r.length - 2, Math.floor(t)), own = THREE.MathUtils.lerp(r[k], r[k + 1], t - k) - 1;
      p.setXYZ(i, p.getX(i) + n.getX(i) * own, p.getY(i) + n.getY(i) * own, p.getZ(i) + n.getZ(i) * own);
    }
    g.computeVertexNormals();
    return g;
  };
  // The left arm hangs and swings, the right one holds the staff.
  const left = new THREE.Group(), right = new THREE.Group();
  left.position.set(-0.2, 1.4, 0); right.position.set(0.2, 1.4, 0); group.add(left, right);
  put(tube([[0.03, 0, 0], [-0.03, -0.18, 0], [-0.05, -0.32, -0.1], [-0.03, -0.38, -0.26]], [0.06, 0.07, 0.075, 0.095]), robe, left);
  put(new THREE.SphereGeometry(0.042, 12, 10).scale(0.8, 0.9, 1.3).translate(-0.025, -0.385, -0.3), skin, left);
  put(tube([[0, 0, 0], [0.1, -0.17, -0.02], [0.13, -0.27, -0.16], [0.12, -0.24, -0.31]], [0.075, 0.075, 0.08, 0.11]), robe, right);
  put(new THREE.SphereGeometry(0.044, 12, 10).scale(1, 1.15, 1).translate(0.12, -0.235, -0.37), skin, right);
  const boots = [-1, 1].map((m) => put(new THREE.SphereGeometry(0.06, 14, 10).scale(0.85, 0.75, 2).translate(m * 0.11, 0.05, -0.04), leather));

  // The staff: a grown stick with knots, and three claws around the crystal.
  const staff = new THREE.Group();
  staff.position.set(0.32, 0, -0.38); group.add(staff);
  const bark = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  bark.colorNode = mix(color(0x2a1b10), color(0x6b4c30), (texture(rough, uv().mul(vec2(2.2, 0.35))) as any).r);
  const wood = [tube(Array.from({ length: 12 }, (_, i) => [0.014 * Math.sin(i * 1.7), i * 0.158, 0.014 * Math.cos(i * 2.3)]), Array.from({ length: 24 }, (_, i) => 0.017 + (i % 7 === 3 ? 0.007 : 0) + 0.003 * dice(i, 3)), 9, 60)];
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4, x = Math.cos(a), z = Math.sin(a); wood.push(tube([[0, 1.7, 0], [x * 0.05, 1.77, z * 0.05], [x * 0.078, 1.86, z * 0.078], [x * 0.05, 1.955, z * 0.05], [x * 0.026, 1.985, z * 0.026]], [0.017, 0.013, 0.01, 0.007, 0.002], 8, 14)); }
  put(mergeGeometries(wood)!, bark, staff);

  // The crystal: six sides, two points. It bends what is behind it, splits light a little, and glows from within where one looks through more of it.
  const shape = new THREE.LatheGeometry([[0, -0.115], [0.038, -0.05], [0.045, 0.035], [0, 0.125]].map(([r, y]) => new THREE.Vector2(r, y)), 6).toNonIndexed();
  shape.computeVertexNormals();
  const glass = off.has('crystal') ? new THREE.MeshStandardNodeMaterial({ color: 0x4f7f8c, roughness: 0.8 }) : new THREE.MeshPhysicalNodeMaterial({
    color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.09, ior: 1.75, dispersion: 4, attenuationColor: new THREE.Color(0x2fa8e0), attenuationDistance: 0.06, specularIntensity: 1,
  });
  if (!off.has('crystal')) {
    // `transmission` bends the picture behind, but it knows nothing of the far side of the crystal. So the ray is followed in here to the facet where it leaves, and
    // each of those shines with its own strength. These inner facets run against the outer ones when it turns, and that is what the eye takes for glass.
    const eye = (modelWorldMatrixInverse as any).mul(vec4(cameraPosition, 1)).xyz, at = positionGeometry as any, inside = at.sub(eye).normalize().refract(normalGeometry, float(1 / 1.75)).toVar();
    const out = at.add(inside.mul(float(0.075).sub(at.y.abs().mul(0.3)))).toVar(), side = out.z.atan(out.x).div(6.2832).mul(6).add(6).add(out.y.greaterThan(0.035).select(0.5, 0)).toVar(), cell = side.floor().mod(6).add(out.y.greaterThan(0.035).select(7, 0)).add(out.y.lessThan(-0.05).select(13, 0));
    const own = cell.mul(12.9898).sin().mul(43758.55).fract(), seam = side.fract().sub(0.5).abs().smoothstep(0.44, 0.5), rim = normalView.dot(positionViewDirection).saturate().oneMinus().pow(3);
    const flatWay = inside.xz.div(inside.xz.length().max(1e-3)), vein = (texture(rough, out.xy.add(out.z).mul(3)) as any).r.smoothstep(0.55, 0.8);
    // A glowing flaw that runs through the length of the stone, thick and thin. A ball in the middle would be seen once through each facet, and two white discs are a pair of eyes.
    const flaw = (texture(rough, vec2(at.y.mul(1.9), 0.37)) as any).r, heart = at.x.mul(flatWay.y).sub(at.z.mul(flatWay.x)).add(flaw.sub(0.5).mul(0.02)).abs().smoothstep(0, flaw.mul(0.016).add(0.003)).oneMinus().mul(at.y.abs().smoothstep(0.03, 0.11).oneMinus());
    glass.emissiveNode = (mix(vec3(0.02, 0.22, 0.5) as any, vec3(0.5, 0.95, 1), heart) as any).mul(own.mul(own).mul(0.9).add(heart.mul(0.45)).add(seam.mul(0.55)).add(vein.mul(0.35)).add(rim.mul(0.8)).add(0.02));
  }
  const crystal = put(shape, glass, staff);
  crystal.position.y = 1.87; crystal.castShadow = false;
  const light = new THREE.PointLight(0x86d4ff, 0, 11, 2), lamp: Extra = { at: new THREE.Vector3(), color: new THREE.Color(0x66ccff), strength: 0 };
  light.position.set(0, 0.12, -0.3); crystal.add(light); // in front of the staff: inside the crystal it would burn the claws white

  return {
    group, crystal, lamp,
    /** `walked`: metres, for the steps. `speed`: 0 when he stands. */
    update(t: number, walked: number, speed: number): void {
      const phase = walked * 4.2, much = Math.min(1, speed / 2);
      last.value = stride.value; stride.value = phase; pace.value = much;
      group.position.y += Math.abs(Math.sin(phase)) * 0.028 * much;
      left.rotation.x = Math.sin(phase) * 0.12 * much; right.rotation.x = 0.04 * Math.sin(phase + 0.5) * much;
      staff.rotation.x = -0.05 * Math.sin(phase + 0.5) * much; staff.position.y = 0.05 + Math.max(0, Math.sin(phase)) * 0.05 * much;
      boots.forEach((boot, i) => { const a = phase + i * Math.PI; boot.position.set(0, Math.max(0, Math.cos(a)) * 0.07 * much, -Math.sin(a) * 0.24 * much); });
      crystal.rotation.y = t * 0.5;
      light.intensity = 7 + 0.9 * Math.sin(t * 2.1);
      group.updateMatrixWorld(true); lamp.at.setFromMatrixPosition(crystal.matrixWorld); lamp.strength = light.intensity;
    },
  };
}
