// "It looks like plastic": the techniques of references/existing-game.md, one switch for each, `?off=grass,ao`. The game itself stays in main.js, and `?plain` is what it looked like before.
// tileOf, drawBranch, cutOut, treeShape and the tufts come from templates/landscape/world.ts. They only make pictures and shapes, so they run with WebGLRenderer too.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
let seed = 7;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- pictures made by code: colour, normal and roughness from one function

const LATTICE = Float32Array.from({ length: 4096 }, random);
/** Smooth noise from 0 to 1 that repeats after n cells. */
const noise = (u, v, n, k = 0) => {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = smoothstep(x - i, 0, 1), b = smoothstep(y - j, 0, 1), at = (p, q) => LATTICE[(((p % n) + n) % n * 57 + ((q % n) + n) % n * 131 + k * 17) & 4095];
  return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
};
const rough = (u, v, n, k) => (noise(u, v, n, k) + noise(u, v, n * 2, k + 1) / 2 + noise(u, v, n * 4, k + 2) / 4) / 1.75;
/** f gives height, colour (three numbers from 0 to 1) and roughness for u, v in 0..1. The picture covers `metres`. */
function surface(metres, steep, f, N = 512) {
  const h = new Float32Array(N * N), colour = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), dull = new Uint8Array(N * N * 4), byte = (v) => clamp(v * 255, 0, 255);
  for (let k = 0; k < h.length; k++) { const [a, r, g, b, d] = f((k % N) / N, Math.floor(k / N) / N); h[k] = a; colour.set([byte(r), byte(g), byte(b), 255], k * 4); dull.set([255, byte(d), 0, 255], k * 4); }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const n = new THREE.Vector3((h[y * N + ((x + N - 1) % N)] - h[y * N + ((x + 1) % N)]) * steep, (h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]) * steep, 1).normalize();
    normal.set([byte(n.x / 2 + 0.5), byte(n.y / 2 + 0.5), byte(n.z / 2 + 0.5), 255], k * 4);
  }
  const [map, normalMap, roughnessMap] = [colour, normal, dull].map((data) => {
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.repeat.setScalar(1 / metres); t.needsUpdate = true;
    return t;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap, roughnessMap };
}
const shade = (rgb, by) => rgb.map((c) => c * by);
/** Rows of stones or tiles, every second row shifted: how deep, and which stone. */
const rows = (u, v, across, up, joint) => {
  const y = v * up, row = Math.floor(y), x = u * across + (row % 2) / 2, edge = Math.min((x % 1) * joint, (1 - (x % 1)) * joint, (y % 1) * joint * across / up * 2.2, (1 - (y % 1)) * joint * across / up * 2.2);
  return [smoothstep(edge, 0.25, 0.7), LATTICE[(row * 37 + (Math.floor(x) % across) * 101) & 4095], y % 1];
};
const SURFACES = {
  grass: () => surface(5, 2, (u, v) => { const n = rough(u, v, 40, 1), p = rough(u, v, 5, 4); return [n, ...shade([lerp(0.28, 0.42, p), lerp(0.4, 0.44, p), 0.16], 0.55 + 0.6 * n), 0.95]; }),
  road: () => surface(8, 0.9, (u, v) => { const n = noise(u, v, 250, 1), m = noise(u, v, 128, 5), p = rough(u, v, 5, 4), worn = smoothstep(Math.abs(((u * 2) % 1) - 0.5), 0.3, 0.05); return [n, ...shade([0.46, 0.445, 0.42], 0.5 + 0.38 * n * (0.4 + m) + 0.4 * p - 0.16 * worn), 0.9 - 0.25 * worn * p]; }),
  line: () => surface(3, 1, (u, v) => { const n = rough(u, v, 40, 3); return [n, ...shade([0.86, 0.85, 0.8], smoothstep(n, 0.25, 0.5) * 0.45 + 0.55), 0.7]; }, 256),
  wall: () => surface(3, 1.6, (u, v) => { const n = rough(u, v, 30, 1), p = rough(u, v, 3, 7); return [n, ...shade([0.9, 0.83, 0.7], 0.84 + 0.1 * n + 0.14 * p), 0.92]; }),
  brick: () => surface(2, 5, (u, v) => { const [deep, own] = rows(u, v, 8, 24, 8), n = rough(u, v, 40, 2); return [deep * 0.8 + n * 0.25, ...(deep > 0.5 ? shade([0.66 + own * 0.12, 0.34 + own * 0.08, 0.25], 0.7 + own * 0.3 + n * 0.2) : shade([0.66, 0.61, 0.54], 0.8 + n * 0.3)), 0.95 - 0.15 * deep]; }),
  roof: () => surface(2.4, 7, (u, v) => { const [, own, up] = rows(u, v, 9, 8, 8), wave = Math.abs(Math.sin((u * 9 + (Math.floor(v * 8) % 2) / 2) * Math.PI)) ** 0.6, n = rough(u, v, 24, 3); return [wave * 0.6 + (1 - up) * 0.7, ...shade([0.62 + own * 0.14, 0.27 + own * 0.08, 0.2], (0.55 + 0.35 * wave + 0.25 * n) * (0.55 + 0.45 * smoothstep(1 - up, 0, 0.25))), 0.8]; }),
  wood: () => surface(1.2, 3, (u, v) => { const plank = (u * 6) % 1, n = noise(u, v * 0.125, 64, Math.floor(u * 6)) * 0.6 + 0.4 * noise(u, v, 128, 3), gap = smoothstep(Math.min(plank, 1 - plank), 0.02, 0.08); return [gap + n * 0.2, ...shade([0.42, 0.27, 0.16], (0.6 + 0.6 * n) * (0.4 + 0.6 * gap)), 0.7]; }, 256),
  van: (N, ...paint) => surface(4, 0.8, (u, v) => {   // the sides lie at v = 0 and the lids two metres above, see inMetres
    const x = Math.abs(u > 0.5 ? u - 1 : u) * 4, y = (v > 0.5 ? v - 1 : v) * 4, lid = Math.abs(y) > 0.95, n = rough(u, v, 9, 2), fine = noise(u, v, 128, 5), run = noise(u, v * 0.25, 64, 9);
    const line = lid ? Math.min(x, Math.abs(Math.abs(y) - 1.2)) : Math.min(x, Math.abs(x - 0.86), Math.abs(y + 0.42)), seam = smoothstep(line, 0.005, 0.017), near = smoothstep(line, 0.09, 0.01);
    const splash = lid ? 0 : smoothstep(-y + 0.35 * (n - 0.5) + 0.12 * (run - 0.5), 0.05, 0.75), dust = clamp(0.04 + 0.26 * n * n + 0.2 * near * n + 0.25 * run * n * !lid + splash * (0.55 + 0.5 * n) + 0.08 * (fine - 0.5), 0, 0.95);
    const chip = noise(u, v, 128, 11) * (0.5 + noise(u, v, 32, 13)) + 0.42 * near + 0.12 * splash > 1.34, worn = 0.86 + 0.28 * rough(u, v, 6, 8);
    return [seam + 1.2 * noise(u, v, 7, 3) - 0.2 * chip, ...paint.map((c, k) => lerp(chip ? [0.24, 0.15, 0.1][k] : c * worn, [0.5, 0.43, 0.34][k], dust) * (0.3 + 0.7 * seam)), 0.36 + 0.6 * dust + 0.1 * fine];
  }, N),
  parcel: () => surface(1, 1, (u, v) => { const n = rough(u, v, 30, 2), tape = Math.min(u, 1 - u) < 0.07; return [tape ? 0.5 : n * 0.3, ...shade(tape ? [0.74, 0.6, 0.4] : [0.71, 0.52, 0.33], 0.85 + 0.25 * n), tape ? 0.3 : 0.9]; }, 256),
};
/** Pictures are laid in metres, from the side that each face looks to. Without this a brick is as large as its wall. */
function inMetres(mesh, onVan) {
  const g = mesh.geometry, low = onVan ? mesh.position.y - 1.45 : 0, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + low, z = p.getZ(i), a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i));
    uv.set(mesh.name === 'roof' && c < 0.5 ? [z, Math.hypot(x, y - 3.4)] : a > b && a > c ? [z, y] : b > c ? [onVan ? z : x, onVan ? x + 2 : z] : [x, y], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---- trees and grass

/** A branch in the upper half: a stem, twigs, and needles on both sides of each. Then the empty places get the mean colour, or a dark line shows round every needle. */
function branchPicture() {
  seed = 3;
  const pen = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }).getContext('2d', { willReadFrequently: true });
  pen.lineCap = 'round';
  const line = (x, y, a, long, wide, paint) => { pen.strokeStyle = paint; pen.lineWidth = wide; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long); pen.stroke(); };
  const twig = (x, y, a, long) => {
    line(x, y, a, long, 2.2, '#4d4032');
    for (let i = 0; i < long; i += 3.1) for (const side of [-1, 1]) line(x + Math.cos(a) * i, y + Math.sin(a) * i, a + side * (0.55 + random() * 0.5), (11 + random() * 6) * (1 - 0.4 * (i / long)), 1.7, `hsl(${95 + random() * 40} ${24 + random() * 14}% ${19 + random() * 12 + (i / long) * 10}%)`);
  };
  for (let t = 0.05; t < 0.95; t += 0.083) for (const side of [-1, 1]) {
    const x = 6 + (t + random() * 0.03) * 470, a = side * (1 - t * 0.35 + random() * 0.25), long = (1 - t) ** 0.7 * 96 + 16 + random() * 20;
    twig(x, 128, a, long);
    if (long > 50) twig(x + Math.cos(a) * long * 0.45, 128 + Math.sin(a) * long * 0.45, a * 0.35, long * 0.5);
  }
  twig(4, 128, 0, 486);
  const data = new Uint8Array(pen.getImageData(0, 0, 512, 256).data), mean = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) { for (let c = 0; c < 3; c++) mean[c] += data[i + c] * data[i + 3]; mean[3] += data[i + 3]; }
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) for (let c = 0; c < 3; c++) data[i + c] = mean[c] / mean[3];
  const t = new THREE.DataTexture(data, 512, 256);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}
/** Branches in rings, each two crossed cards that hang down at the end. As high and as wide as the two cones of the game. */
function treeShape(rings, each, width) {
  seed = 5;   // each plant begins its own row of random numbers, or a switch would also move what comes after it
  const pos = [], normal = [], uvs = [], index = [], v = new THREE.Vector3(), out = new THREE.Vector3(), aside = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const vertex = (p, n, a, b) => { pos.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uvs.push(a, b); return pos.length / 3 - 1; };
  for (let ring = 0; ring < rings; ring++) {
    const t = (ring + random() * 0.6) / rings, y = 1.3 + t * 6.7, reach = 2.5 * (1 - t) ** 0.85 + 0.25;
    for (let b = 0; b < each; b++) {
      const high = y + (random() - 0.5) * 0.5, a = ((b + random() * 0.7) / each) * 6.283 + ring * 2.4, long = reach * (0.75 + random() * 0.45), rise = lerp(-0.28, 0.75, t ** 1.6) + (random() - 0.5) * 0.25;
      out.set(Math.cos(a), rise, Math.sin(a)).normalize(); aside.crossVectors(out, up).normalize();
      for (const roll of [-0.65, 0.65]) {
        const across = aside.clone().applyAxisAngle(out, roll).multiplyScalar(long * width), n = new THREE.Vector3(Math.cos(a) * 0.75, 0.62, Math.sin(a) * 0.75);
        let last;
        for (const k of [0, 0.5, 1]) {
          v.copy(out).multiplyScalar(long * k); v.y += high - k * k * long * 0.16;
          const now = [vertex(v.clone().sub(across), n, k, 0), vertex(v.clone().add(across), n, k, 1)];
          if (last) index.push(last[0], last[1], now[0], now[0], last[1], now[1]);
          last = now;
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index);
  return g;
}
function tuftShape() {
  seed = 7;
  const pos = [], tip = [];
  for (let b = 0; b < 8; b++) {
    const x = (random() - 0.5) * 0.3, z = (random() - 0.5) * 0.3, h = 0.13 + random() * 0.25, w = 0.007 + random() * 0.007, lean = [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3], f = random() * 3.14, p = Math.cos(f) * w, q = Math.sin(f) * w, m = [x + lean[0] * 0.35, h * 0.6, z + lean[1] * 0.35];
    const v = [[x - p, 0, z - q, 0], [x + p, 0, z + q, 0], [m[0] - p * 0.7, m[1], m[2] - q * 0.7, 0.6], [m[0] + p * 0.7, m[1], m[2] + q * 0.7, 0.6], [x + lean[0], h, z + lean[1], 1]];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(...v[i].slice(0, 3)); tip.push(v[i][3]); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));   // all point up, so the meadow is lit as one
  return g;
}
/** One field of tufts that goes with the camera: each jumps by the width of the field when it falls out, so it stays where it stands in the world. */
function meadow(clock, count = 90000, wide = 70) {
  const g = tuftShape(), root = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) root.set([random() * wide, random() * wide, random(), random()], i * 4);
  g.setAttribute('root', new THREE.InstancedBufferAttribute(root, 4)); g.instanceCount = count;
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
  material.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 root; attribute float tip; uniform float clock; varying vec3 leaf;`)
      .replace('#include <begin_vertex>', `vec2 at = root.xy + floor((cameraPosition.xz - root.xy) / ${wide}.0 + 0.5) * ${wide}.0;
      float far = distance(at, cameraPosition.xz), turn = root.z * 6.28, grown = (0.7 + 0.8 * root.w) * smoothstep(${wide / 2}.0, ${wide / 2 - 9}.0, far) * step(4.05 + 0.25 * root.w, abs(at.x));
      vec3 bent = position; bent.xz *= clamp(far / 12.0, 1.0, 3.5); bent.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * bent.xz;
      bent.xz += vec2(1.0, 0.6) * tip * position.y * sin(dot(at, vec2(0.22, 0.31)) + clock * 1.6) * 0.25;
      vec3 transformed = bent * grown + vec3(at.x, -0.05, at.y);
      float patchy = 0.5 + 0.5 * sin(at.x * 0.21 + 2.0 * sin(at.y * 0.13)) * sin(at.y * 0.17 + 1.5);
      leaf = mix(mix(vec3(0.07, 0.15, 0.015), vec3(0.19, 0.26, 0.04), root.w), vec3(0.36, 0.3, 0.09), step(0.88, root.z) * 0.6 + 0.2 * patchy) * (0.35 + 0.95 * tip);`);
    s.fragmentShader = upright(s.fragmentShader).replace('#include <common>', '#include <common>\nvarying vec3 leaf;').replace('#include <color_fragment>', 'diffuseColor.rgb = leaf;');
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}
/** three.js turns the normal over on the back of a card. A leaf or a blade must not have that, or half of them are black. */
const upright = (shader) => shader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');

// ---- all together

export function dress({ renderer, scene, camera, sun, van, parcels, TREES, MATERIAL, off }) {
  const on = (name) => !off.has(name), clock = { value: 0 }, toSun = new THREE.Vector3(-44, 30, 20), meshes = [];
  scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  if (on('tone')) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; }

  // Sky, the light that comes from it, and haze in its colour
  if (on('sky')) {
    const sky = new Sky(), u = sky.material.uniforms;
    sky.scale.setScalar(900); u.sunPosition.value.copy(toSun).normalize(); u.turbidity.value = 2; u.rayleigh.value = 0.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    u.cloudCoverage.value = on('clouds') ? 0.46 : 0; u.cloudDensity.value = 0.5; u.cloudScale.value = 0.00022; u.showSunDisc.value = 0; u.tint = { value: new THREE.Color(1.22, 1, 0.8) };
    sky.material.fragmentShader = 'uniform vec3 tint;' + sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * tint * 0.42, 1.0 );');   // a sky as bright as this one glows, and burns out behind the houses
    const around = new THREE.Scene(), floor = new THREE.Mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a3f22 }));
    floor.position.y = -8; around.add(sky, floor);
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(around, 0, 0.1, 1000).texture; scene.environmentIntensity = 1.15;
    u.rayleigh.value = 1.8; u.tint.value.setRGB(1, 1, 1);   // a blue sky as the only light turns every shadow blue, so the one that lights is paler and warmer than the one that is seen
    scene.background = null; scene.add(sky);
    scene.traverse((o) => { if (o.isAmbientLight) o.intensity = 0; });
    sun.color.set(0xffd6a0); sun.intensity = 5.5;
  }
  if (on('haze')) scene.fog = new THREE.FogExp2(0x8fa9c4, 0.0017);
  if (on('shadow')) { sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 2.2; Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45 }); }

  // Surfaces
  for (const mesh of meshes) if (!van.getObjectById(mesh.id)) inMetres(mesh);
  if (on('textures')) {
    for (const [name, material] of Object.entries({ grass: MATERIAL.grass, road: MATERIAL.road, line: MATERIAL.line, wall: MATERIAL.wall, brick: MATERIAL.brick, roof: MATERIAL.roof, wood: MATERIAL.door, parcel: MATERIAL.parcel })) {
      const { map, normalMap, roughnessMap } = SURFACES[name]();
      Object.assign(material, { map, roughness: 1, roughnessMap: on('rough') ? roughnessMap : null, normalMap: on('normal') ? normalMap : null }); material.color.set(0xffffff);
    }
    MATERIAL.trunk.map = MATERIAL.door.map; MATERIAL.trunk.color.set(0xa09080); MATERIAL.trunk.roughness = 1;
  }
  if (on('paint')) {
    const painted = (...look) => new THREE.MeshPhysicalMaterial({ ...SURFACES.van(...look), roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.28 }), shell = painted(512, 0.42, 0.13, 0.1), stripe = painted(256, 0.7, 0.67, 0.6), glass = new THREE.MeshStandardMaterial({ color: 0x7f95a3, roughness: 0.06, metalness: 1 });
    for (const mesh of meshes) {
      const { width, height, depth } = mesh.geometry.parameters, onVan = !!van.getObjectById(mesh.id), small = Math.min(width, height, depth);
      if ((onVan || parcels.includes(mesh)) && width) { mesh.geometry = new RoundedBoxGeometry(width, height, depth, 4, Math.min(0.16, small * 0.3)); inMetres(mesh, onVan); }
      if (mesh.name === 'van') mesh.material = shell;
      if (mesh.name === 'white' && onVan && width > 1) mesh.material = stripe;
      if (mesh.name === 'glass') mesh.material = glass;
    }
    MATERIAL.tyre.roughness = 0.95; MATERIAL.tyre.color.set(0x39342d);
  }

  // Plants
  const branches = new THREE.MeshStandardMaterial({ map: branchPicture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  branches.onBeforeCompile = (s) => { s.fragmentShader = upright(s.fragmentShader); };
  const o = new THREE.Object3D(), forest = (shape, list, shadow = true) => {
    const mesh = new THREE.InstancedMesh(shape, branches, list.length), tint = new THREE.Color();
    list.forEach(([x, z, size, y = 0], i) => { o.position.set(x, y, z); o.rotation.y = i * 2.4; o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, tint.setHSL(0.16 + random() * 0.14, 0.3, 0.55 + random() * 0.3)); });
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  };
  if (on('needles')) { for (const mesh of meshes) if (mesh.name === 'leaves') mesh.visible = false; forest(treeShape(24, 7, 0.4), TREES); }
  if (on('grass')) scene.add(meadow(clock));
  if (on('hills')) {
    const g = new THREE.PlaneGeometry(1600, 1600, 160, 160).rotateX(-Math.PI / 2), p = g.attributes.position;
    const height = (x, z) => { const far = Math.max(Math.abs(x) - 75, Math.abs(z) - 210, 0); return -0.7 + (rough(x / 1600 + 0.5, z / 1600 + 0.5, 9, 2) - 0.12) * 190 * smoothstep(far, 0, 420); };
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const land = new THREE.Mesh(g, MATERIAL.grass); land.name = 'grass'; inMetres(land); land.receiveShadow = true; scene.add(land);
    const wood = [];
    seed = 11;
    while (wood.length < 2600) { const a = random() * 6.283, r = 75 + random() ** 0.7 * 420, x = Math.cos(a) * r, z = Math.sin(a) * r - 40; if (Math.abs(x) > 62 && rough(x / 900 + 0.5, z / 900 + 0.5, 12, 6) > 0.42) wood.push([x, z, 0.9 + random() * 0.8, height(x, z)]); }
    forest(treeShape(11, 5, 0.5), wood, false);   // the shadow map ends before them
  }

  // Lens
  // The scene goes into a picture of its own. The composer changes its two pictures by turns, and with an odd number of passes every second frame would read the wrong depth.
  const view = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) }), composer = new EffectComposer(renderer);
  composer.addPass(new TexturePass(view.texture));
  if (on('ao')) {
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.setGBuffer(view.depthTexture);   // left alone, the pass draws the scene again with a material that knows nothing of grass moved in the shader, and the grass gets no dark roots
    ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.5, thickness: 1.5 }); ao.blendIntensity = 0.6;
    composer.addPass(ao);
  }
  composer.addPass(new OutputPass());
  if (on('grade')) composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D tDiffuse; varying vec2 at;
    void main() { vec3 c = texture2D(tDiffuse, at).rgb; float grey = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(grey), c, 1.12); c = mix(c, c * c * (3.0 - 2.0 * c), 0.45);
      c *= mix(vec3(1.06, 1.0, 0.86), vec3(1.05, 1.0, 0.94), grey); gl_FragColor = vec4(c * (1.0 - 0.45 * pow(distance(at, vec2(0.5)), 2.5)), 1.0); }` }));
  return {
    size() { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); view.setSize(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio()); },
    render(seconds) { clock.value = seconds; if (on('sky')) sun.position.copy(toSun).add(van.position); renderer.setRenderTarget(view); renderer.render(scene, camera); renderer.setRenderTarget(null); composer.render(); },
  };
}
