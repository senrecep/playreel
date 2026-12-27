// Tries the parts that are copied into other games on small things of its own, and gives back numbers. slow.spec.ts asks for them with WebGPU and with WebGL 2.
import * as THREE from 'three/webgpu';
import { texture, uv, vec3, vec4 } from 'three/tsl';
import { bakeLight } from './bake-light.ts';
import { bakeImpostor, createCards } from './impostor.ts';

type Renderer = THREE.WebGPURenderer;
async function draw(renderer: Renderer, wide: number, high: number, render: () => void): Promise<Uint8Array> {
  const target = new THREE.RenderTarget(wide, high), old = renderer.getRenderTarget(), tone = renderer.toneMapping; // a width of 64 and its multiples: other rows come back with gaps
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(target); render(); renderer.setRenderTarget(old); renderer.toneMapping = tone;
  const points = await renderer.readRenderTargetPixelsAsync(target, 0, 0, wide, high) as Uint8Array;
  target.dispose();
  return points;
}
/** How much of each view is covered, read from a small copy of the picture: that is what a card far away shows. */
export async function covered(renderer: Renderer, picture: THREE.Texture, views: number): Promise<number[]> {
  const material = new THREE.MeshBasicNodeMaterial(), quad = new THREE.QuadMesh(material), each = 16, wide = views * each;
  material.fragmentNode = vec4(vec3(texture(picture, uv()).a), 1) as any;
  const points = await draw(renderer, wide, each, () => quad.render(renderer));
  return Array.from({ length: views }, (_, v) => { let sum = 0; for (let y = 0; y < each; y++) for (let x = 0; x < each; x++) sum += points[(y * wide + v * each + x) * 4]; return +(sum / 255 / each / each).toFixed(2); });
}

/** The mean light of what the camera sees. */
export async function shine(renderer: Renderer, scene: THREE.Scene, eye: THREE.Camera): Promise<number> {
  const points = await draw(renderer, 256, 144, () => renderer.render(scene, eye));
  let sum = 0;
  for (let i = 0; i < points.length; i += 4) sum += points[i] + points[i + 1] + points[i + 2];
  return sum / (points.length * 0.75);
}

/** A post with arms that stands in a scene with a background, far from the middle of the world, and nine cards of it from nine sides. */
export async function tryCards(renderer: Renderer) {
  const scene = new THREE.Scene(), group = new THREE.Group(), thing = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1).translate(0, 1.5, 0), new THREE.MeshStandardNodeMaterial());
  thing.add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 0.1).translate(0, 3, 0), thing.material)); // arms, so most of a view is empty
  scene.background = new THREE.Color(0x88aacc);
  group.position.x = 30; group.add(thing); scene.add(group, new THREE.HemisphereLight(0xffffff, 0xffffff, 3));
  const card = bakeImpostor(renderer, thing, scene), image = card.picture.image as { width: number };
  const stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(-13.5, 13.5, 3, 0, 0.1, 100);
  stage.add(createCards(card, Array.from({ length: 9 }, (_, i) => ({ x: (i - 4) * 3, y: 0, z: -40, turn: i, size: 1 }))));
  const points = await draw(renderer, 576, 64, () => renderer.render(stage, eye));
  // The middle of each card lies inside the post from every side, so each pixel there must be bright.
  const holes = Array.from({ length: 9 }, (_, i) => { let n = 0; for (let y = 12; y < 52; y++) for (let x = -6; x < 6; x++) if (points[(y * 576 + i * 64 + 32 + x) * 4] < 40) n++; return n; });
  return { views: await covered(renderer, card.picture, card.views), holes, wide: +card.wide.toFixed(2), width: image.width, stays: thing.parent === group };
}

/** A white floor under a light of each kind: the light itself against the same light baked. The largest difference of a pixel, out of 255, and the brightest pixel. */
export async function tryBake(renderer: Renderer) {
  const found: Record<string, { off: number; bright: number }> = {}, eye = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
  eye.position.set(0, 9, 9); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
  for (const [name, light] of Object.entries({ point: new THREE.PointLight(0xffffff, 30), spot: new THREE.SpotLight(0xffffff, 60, 0, 0.5, 0.3), sun: new THREE.DirectionalLight(0xffffff, 2) })) {
    const scene = new THREE.Scene(), holder = new THREE.Group(), g = new THREE.PlaneGeometry(10, 10), floor = new THREE.Mesh(g, new THREE.MeshLambertNodeMaterial());
    g.setAttribute('uv1', g.attributes.uv.clone()); floor.rotation.x = -Math.PI / 2;
    holder.position.set(1.5, 4, 0); holder.add(light); light.position.set(0, 0, 0);
    if (!(light instanceof THREE.PointLight)) { holder.add(light.target); light.target.position.set(1, -4, 0); }
    scene.add(floor, holder); scene.updateMatrixWorld(true);
    const live = await draw(renderer, 128, 128, () => renderer.render(scene, eye));
    const still = new THREE.MeshLambertNodeMaterial(); still.lightMap = bakeLight(renderer, floor, [light], 512, 512); still.lightMapIntensity = Math.PI;
    floor.material = still; scene.remove(holder);
    const baked = await draw(renderer, 128, 128, () => renderer.render(scene, eye));
    let off = 0, bright = 0;
    for (let i = 0; i < live.length; i++) if (i % 4 < 3) { off = Math.max(off, Math.abs(live[i] - baked[i])); bright = Math.max(bright, live[i]); }
    found[name] = { off, bright };
  }
  return found;
}
