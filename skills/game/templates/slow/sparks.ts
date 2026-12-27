// Sparks under the car. The slow way makes three new objects for each one and drops them again, the other takes them from a pool. Both draw the same spark.
import * as THREE from 'three/webgpu';
import { createPool } from './pool.ts';
import { has } from './words.ts';

const RATE = 420, LIFE = 0.62, MOST = 320, HOT = new THREE.Color(9, 3.6, 0.9);
/** Four numbers out of the number of the spark, so every run throws the same ones. */
const dice = (n: number, k: number) => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export function createSparks(scene: THREE.Scene) {
  const at = new THREE.Object3D(), side = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3();
  const place = (o: { x: number; y: number; z: number; vx: number; vy: number; vz: number; born: number; life: number }, clock: number, speed: number) => {
    const age = clock - o.born, fall = o.vy - 9.8 * age, y = o.y + o.vy * age - 4.9 * age * age;
    at.position.set(o.x + o.vx * age, Math.abs(y) * (y < 0 ? 0.35 : 1) + 0.015, o.z + o.vz * age);
    way.set(o.vx, y < 0 ? -fall * 0.35 : fall, o.vz + speed); // as the camera sees it, which drives along
    at.scale.set(1, 1, Math.max(0.03, way.length() / 55)).multiplyScalar(Math.min(1, (o.life - age) / 0.2));
    at.quaternion.setFromUnitVectors(side, way.normalize());
    at.updateMatrix();
  };
  const born = (i: number, x: number, z: number, speed: number, clock: number) => {
    const t = i / RATE, hot = dice(i, 1);
    return { x: x + (i % 2 ? 0.55 : -0.55) + dice(i, 2) * 0.12, y: 0.06, z: z + speed * (clock - t), vx: (dice(i, 3) - 0.5) * 7 * hot, vy: 0.6 + dice(i, 4) * 3.6 * hot, vz: -speed * (0.35 + 0.5 * dice(i, 5)), born: t, life: LIFE * (0.35 + 0.65 * dice(i, 6)) };
  };
  let last = -1;

  if (!has('pool')) {
    let list: { mesh: THREE.Mesh; spark: ReturnType<typeof born> }[] = [];
    return (on: boolean, x: number, z: number, speed: number, clock: number) => {
      const now = Math.floor(clock * RATE);
      if (now < last) { for (const { mesh } of list) scene.remove(mesh); list = []; }
      for (let i = Math.max(last + 1, now - RATE); on && i <= now; i++) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 1), new THREE.MeshBasicNodeMaterial({ color: HOT.clone() }));
        scene.add(mesh);
        list.push({ mesh, spark: born(i, x, z, speed, clock) });
      }
      last = now;
      list = list.filter(({ mesh, spark }) => { const alive = clock - spark.born < spark.life; if (!alive) scene.remove(mesh); return alive; });
      for (const { mesh, spark } of list) { place(spark, clock, speed); mesh.position.copy(at.position); mesh.quaternion.copy(at.quaternion); mesh.scale.copy(at.scale); }
    };
  }
  const pool = createPool(MOST, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, born: 0, life: 0 })), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.014, 1), new THREE.MeshBasicNodeMaterial({ color: HOT }), MOST);
  mesh.frustumCulled = false; mesh.count = 0;
  scene.add(mesh);
  let clockNow = 0, speedNow = 0;
  const draw = (o: ReturnType<typeof born>, index: number) => {
    if (clockNow - o.born >= o.life) return pool.give(index);
    place(o, clockNow, speedNow);
    mesh.setMatrixAt(mesh.count++, at.matrix);
  };
  return (on: boolean, x: number, z: number, speed: number, clock: number) => {
    const now = Math.floor(clock * RATE);
    if (now < last) pool.clear();
    for (let i = Math.max(last + 1, now - RATE); on && i <= now; i++) Object.assign(pool.take(), born(i, x, z, speed, clock));
    last = now; clockNow = clock; speedNow = speed;
    mesh.count = 0;
    pool.each(draw);
    mesh.instanceMatrix.needsUpdate = true;
  };
}
