// Rain for a 3D view: slanted streaks around the camera, and splashes where they land. View only: no rule may read it.
// Everything is computed from a clock you pass in, so the same seed gives the same pictures. Works with WebGLRenderer and WebGPURenderer.
import * as THREE from 'three';
import { makeRng } from './rng.ts';
import { use } from './settings.ts';

let calm = false;
use('shake', (on) => { calm = !on; });

/** Small, middle and large drops: metres they fall in a second, width in metres, share of all drops. */
const DROPS = [[4, 0.001, 0.4], [6.5, 0.002, 0.45], [9, 0.005, 0.15]];
/** A streak is as long as the way of the drop while the shutter is open. Thinner than this share of the picture, it flickers. */
const SHUTTER = 1 / 48, THIN = 0.002;

export interface Rain {
  /** Streaks at amount 1. One splash comes with every five. */
  most?: number;
  seed?: number;
  /** Width in metres of the box that is filled. The camera stands near its back. */
  size?: number;
  color?: number; opacity?: number;
  /** Metres per second. shortcut: the same from start to end, make it a sum over time when gusts are needed. */
  wind?: { x: number; z: number };
  /** The height where rain ends at this place: the ground, or the roof above it. `Infinity` keeps a place dry. */
  stop?: (x: number, z: number) => number;
}

/** Call `update(camera, t, amount)` once per frame, after the camera is placed. */
export function createRain(scene: THREE.Scene, { most = 3000, seed = 1, size = 12, color = 0xdce4ec, opacity = 0.6, wind = { x: 2.5, z: 0 }, stop = () => 0 }: Rain = {}) {
  const random = makeRng(seed), box = new THREE.Vector3(size, size * 0.7, size);
  const material = new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
  const pool = (geometry: THREE.BufferGeometry, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const streaks = pool(new THREE.OctahedronGeometry(0.5), most);   // pointed at both ends, and no side has to face the camera
  const splashes = pool(new THREE.CylinderGeometry(0.5, 0.2, 0.3, 6, 1, true).translate(0, 0.15, 0), Math.ceil(most / 5));

  const kinds = DROPS.map(([fall, width]) => {
    const speed = new THREE.Vector3(wind.x, -fall, wind.z);
    return { speed, width, length: speed.length() * SHUTTER, turn: new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), speed.clone().normalize())) };
  });
  const drops = Array.from({ length: most }, () => {
    const pick = random();
    return { kind: kinds[pick < DROPS[0][2] ? 0 : pick < DROPS[0][2] + DROPS[1][2] ? 1 : 2], from: new THREE.Vector3(random(), random(), random()).multiply(box) };
  });
  const rings = Array.from({ length: splashes.count }, () => ({ life: 0.05 + random() * 0.05, width: 0.02 + random() * 0.02, shift: random() }));

  const at = new THREE.Matrix4(), flat = new THREE.Matrix4(), scale = new THREE.Vector3(), ahead = new THREE.Vector3(), low = new THREE.Vector3(), eye = new THREE.Vector3(), place = new THREE.Vector3();
  /** Moves a point by whole boxes into the box in front of the camera, so it stays where it is in the world while the camera moves. */
  const wrap = (v: number, from: number, long: number) => v - Math.floor((v - from) / long) * long;

  return {
    streaks, splashes,
    /** `amount` from 0 to 1: 0.2 is a drizzle, 1 a downpour. Raise it slowly. */
    update(camera: THREE.Camera, t: number, amount = 1): void {
      const share = Math.min(1, Math.max(0, amount)) * (calm ? 0.5 : 1), pixel = (2 / camera.projectionMatrix.elements[5]) * THIN;
      camera.getWorldDirection(ahead);
      low.copy(camera.getWorldPosition(eye)).addScaledVector(ahead, size * 0.4).addScaledVector(box, -0.5);
      low.y += box.y * 0.2;   // less of the box is under the ground
      streaks.count = Math.round(most * share);
      for (let i = 0; i < streaks.count; i++) {
        const { kind, from } = drops[i];
        place.copy(from).addScaledVector(kind.speed, t);
        place.set(wrap(place.x, low.x, box.x), wrap(place.y, low.y, box.y), wrap(place.z, low.z, box.z));
        const far = place.distanceTo(eye);
        const edge = Math.min(place.x - low.x, low.x + box.x - place.x, place.z - low.z, low.z + box.z - place.z);
        const seen = place.y - kind.length / 2 > stop(place.x, place.z) ? Math.min(1, edge, Math.max(0, far - 0.5)) : 0;   // grows in at the sides and just before the lens
        const width = Math.max(kind.width, far * pixel) * seen;
        at.copy(kind.turn).scale(scale.set(width, seen && kind.length, width)).setPosition(place).toArray(streaks.instanceMatrix.array, i * 16);
      }
      streaks.instanceMatrix.needsUpdate = true;
      splashes.count = Math.round(rings.length * share);
      for (let i = 0; i < splashes.count; i++) {
        const { life, width, shift } = rings[i], turns = t / life + shift, turn = Math.floor(turns), age = turns - turn;
        const next = makeRng(seed + i * 65537 + turn);
        const x = wrap(next() * box.x, low.x, box.x), z = wrap(next() * box.z, low.z, box.z), y = stop(x, z), seen = Number.isFinite(y) ? width : 0;
        at.copy(flat).scale(scale.set(seen * (0.4 + 0.6 * age), seen * 4 * age * (1 - age), seen * (0.4 + 0.6 * age))).setPosition(x, seen && y, z).toArray(splashes.instanceMatrix.array, i * 16);
      }
      splashes.instanceMatrix.needsUpdate = true;
    },
    /** Takes the rain out of the scene and frees its memory, for example at the end of a level. */
    dispose(): void {
      for (const mesh of [streaks, splashes]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose();
    },
  };
}
