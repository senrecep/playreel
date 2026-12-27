// The town as files, for the words that are about the size of the download. `node tests/files.mjs` writes them into public/slow/ with `write`, and `read` loads them.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { renderTune, renderEngine, toWav } from './tune.ts';
import type { Parts } from './shapes.ts';
import { GROUNDS, paint, paintGround, SHEET, toTextures, type Pictures } from './surfaces.ts';
import { makeTown, type Art, type Town } from './world.ts';
import { has } from './words.ts';

const HOME = 'slow/', NAMES = ['map', 'normal', 'orm'];
const get = async (name: string) => {
  const answer = await fetch(HOME + name);
  if (!answer.ok || answer.headers.get('content-type')?.includes('html')) throw new Error(`${HOME}${name} is missing. Words below 12 need the files: node tests/files.mjs`);
  return answer.arrayBuffer();
};

export async function readTown(): Promise<Town> {
  const { scene } = await new GLTFLoader().parseAsync(await get(has('quantize') ? 'town.small.glb' : 'town.glb'), '');
  const kinds: Record<string, Parts[]> = {};
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh, [kind, level, surface] = String(mesh.userData.is ?? '').split('|');
    if (!mesh.isMesh || !surface) return;
    // A quantized mesh carries the way back to metres in the matrix of its node.
    const g = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
    for (const key of ['position', 'normal', 'uv']) {
      const a = mesh.geometry.attributes[key], list = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) list[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(key, new THREE.BufferAttribute(list, a.itemSize));
    }
    ((kinds[kind] ??= [])[Number(level)] ??= {})[surface] = g.applyMatrix4(mesh.matrixWorld);
  });
  return { plan: scene.userData.plan ?? scene.children[0].userData.plan, kinds };
}
export async function readArt(): Promise<Art> {
  const load = async (name: string): Promise<Pictures> => toTextures(await Promise.all(NAMES.map(async (part) => {
    const image = new Image();
    image.src = URL.createObjectURL(new Blob([await get(`${name}.${part}.png`)]));
    await image.decode();
    return image;
  })));
  const all = async (names: string[]) => Object.fromEntries(await Promise.all(names.map(async (name) => [name, await load(name)] as const)));
  const ground = await all(GROUNDS);
  return has('trim') ? { sheet: await load('sheet'), ground } : { tiles: await all(SHEET), ground };
}
export const readSound = (name: string) => get(`${name}.wav`);

/** Everything as it would be delivered, one file after the other. */
export async function* write(): AsyncGenerator<[string, Blob]> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const { plan, kinds } = makeTown(), root = new THREE.Scene(), looks = new Map<string, THREE.Material>();
  root.userData.plan = plan;
  for (const [kind, levels] of Object.entries(kinds)) levels.forEach((parts, level) => { for (const [surface, g] of Object.entries(parts)) {
    if (!looks.has(surface)) looks.set(surface, new THREE.MeshStandardMaterial({ name: surface }));
    const mesh = new THREE.Mesh(g, looks.get(surface));
    mesh.userData.is = `${kind}|${level}|${surface}`;
    root.add(mesh);
  } });
  yield ['town.glb', new Blob([await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer])];
  const picture = (c: HTMLCanvasElement) => new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/png'));
  for (const name of [...SHEET, 'sheet', ...GROUNDS]) {
    const pictures = GROUNDS.includes(name) ? paintGround(name) : paint(name === 'sheet' ? SHEET : Array(SHEET.length).fill(name));
    for (const [i, c] of pictures.entries()) yield [`${name}.${NAMES[i]}.png`, await picture(c)];
  }
  yield ['music.wav', toWav(await renderTune())];
  yield ['engine.wav', toWav(await renderEngine(4))];
}
