// The dungeon: the same rules as the 2D starter, seen as a walk through a hall lit by torches, between two files of an army of bones.
import * as THREE from 'three/webgpu';
import { attribute, color, float, mix, mrt, positionGeometry, positionLocal, select, texture, vec2, vec3, vec4 } from 'three/tsl';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake, crowdBefore, crowdSpeed, crowdTime, march, squad, type Soul } from './army.ts';
import { createEffects } from './effects.ts';
import { createFireball } from './fireball.ts';
import { buildHall } from './hall.ts';
import { createHarness, hidden, testMode } from './harness.ts';
import { auditHud, showHud } from './hud.ts';
import { createInput } from './input.ts';
import { createLook, LOOK, off } from './look.ts';
import { createMoon } from './moon.ts';
import { BAY, dice, HALF, PILLAR } from './plan.ts';
import { use } from './settings.ts';
import { between, Sim, type Body, type State } from './sim.ts';
import { RISE, skeletonClips, skeletonMesh, skeletonShape, WALK, WEAR } from './skeleton.ts';
import { still } from './picture.ts';
import { playEvent, playMusic } from './sound.ts';
import { createTorches, lamps } from './torches.ts';
import { TUNING as T } from './tuning.ts';
import { createWizard } from './wizard.ts';

const sim = new Sim(Date.now()), here = new THREE.Vector3();
const harness = createHarness(sim, createInput(), () => {
  const { x, y } = here.clone().project(camera);
  return [...auditHud(), ...hidden(((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight)];
}, between);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90);
const hall = buildHall(scene), torches = createTorches(scene, hall.rough), fireball = createFireball(scene, hall.rough), wizard = createWizard(hall.rough), moon = createMoon(scene, hall.rough);
scene.add(wizard.group);
const look = await createLook(scene, camera, hall.rough, lamps);
// WebGL tells the page about a lost graphics card by itself, WebGPU does not. index.html shows the message.
const lost = look.renderer.onDeviceLost;
look.renderer.onDeviceLost = (info) => { lost.call(look.renderer, info); dispatchEvent(new Event('webglcontextlost')); };
document.querySelector('#game')!.append(look.renderer.domElement);

// The rules use pixels. Across the hall 960 of them are the nave, along it 64 of them are one metre. So the coins stand still while he walks to them.
const ALONG = 64;
const lane = (x: number) => (x / T.width - 0.5) * 2 * (HALF - 0.45);
const travelled = (t: number) => (0.8 * (T.rockSpeed * t + (T.rockSpeedPerSecond * t * t) / 2)) / ALONG;

// ---------------------------------------------------------------- the army

/** Second in which the first one is on its feet, and where: in the free nave, on the other side than the staff and in the light of a torch. The player walks 2.75 m in a second, so it stands 5 m in front of him.
 *  The others are on their feet from a second later on, the sooner the nearer they are to it. */
const FIRST = 3.4, HERALD = { x: -1.35, z: -15 }, SQUADS = 14, LONG = 5.2, FILES = 3, DEEP = 5;
const army = (() => {
  const near = skeletonShape(), far = skeletonShape(true), bones = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const part = attribute<'float'>('part', 'float') as any, grain = texture(hall.rough, positionGeometry.xy.add(positionGeometry.z.mul(0.7)).mul(1.9)) as any, fine = texture(hall.rough, positionGeometry.zy.mul(vec2(7, 3))) as any;
  const is = (n: number) => part.sub(n).abs().lessThan(0.5), own = (attribute<'vec4'>('soul', 'vec4') as any).x;
  const dirt = grain.r.mul(0.9).add(fine.r.mul(0.5)).sub(own.mul(0.35)).smoothstep(0.35, 0.85).toVar();
  const bone = mix(color(0x66573f), color(0xddd2b6), dirt), rust = mix(color(0x43301f), color(0x6c6a68), fine.r.smoothstep(0.42, 0.62)), wood = mix(color(0x2c241a), color(0x6e5a40), fine.r), rag = mix(color(0x2a2220), color(0x5e4038), grain.r.add(own.mul(0.5)).sub(0.2));
  const metal = is(WEAR.helmet).or(is(WEAR.sword)).or(is(WEAR.shoulder)) as any, boss = positionGeometry.sub(vec3(0.25, 0.98, 0)).yz.length().lessThan(0.06).or(positionGeometry.sub(vec3(0.25, 0.98, 0)).yz.length().greaterThan(0.25)) as any;
  const planks = positionGeometry.z.mul(14).fract().sub(0.5).abs().smoothstep(0.42, 0.5).oneMinus() as any;
  bones.colorNode = select(metal, rust, select(is(WEAR.shield), select(boss, rust, wood.mul(planks.mul(0.7).add(0.3))), select(is(WEAR.spear), wood, select(is(WEAR.cloth), rag, bone))));
  bones.metalnessNode = select(metal, fine.r.smoothstep(0.42, 0.62).mul(0.8), float(0)) as any;
  bones.roughnessNode = select(metal, float(0.42), mix(float(0.9), float(0.55), dirt)) as any;
  bones.emissiveNode = select(is(WEAR.eyes), vec3(0.25, 1.3, 1.9), vec3(0)) as any;

  const model = skeletonMesh(near, bones), clips = skeletonClips();
  const wears = (n: number) => {
    const bit = (w: number, share: number) => (dice(n, w, 5) < share ? 1 << w : 0), armed = dice(n, 1, 6);
    return (1 << WEAR.eyes) | bit(WEAR.helmet, 0.55) | bit(WEAR.cloth, 0.6) | bit(WEAR.shoulder, 0.35) | (armed < 0.5 ? 1 << WEAR.spear : armed < 0.92 ? 1 << WEAR.sword : 0) | (dice(n, 2, 6) < 0.45 ? 1 << WEAR.shield : 0);
  };
  const souls = (group: number, side: number): Soul[] => Array.from({ length: FILES * DEEP }, (_, i) => {
    const n = group * 100 + i, x = side * (PILLAR + 1.15 + (i % FILES) * 1.0 + (dice(n, 1) - 0.5) * 0.35), z = -(Math.floor(i / FILES) + 0.5 + (dice(n, 2) - 0.5) * 0.4) * (LONG / DEEP);
    return { x, z, turn: (dice(n, 3) - 0.5) * 0.25, phase: dice(n, 4), up: 0, size: 0.94 + dice(n, 5) * 0.12, wears: wears(n) };
  });
  return { near, far, bones, model, clips, souls };
})();
/** When each body of squad i is on its feet: the further from the first one, the later. */
const upOf = (i: number, group: Soul[]) => group.map((soul) => FIRST + 1.2 + Math.hypot(soul.x - HERALD.x, soul.z - Math.floor(i / 2) * LONG - HERALD.z) * 0.06 + dice(i, soul.phase * 1e6) * 0.7);
const baked = !off.has('baked'), crowd = new THREE.Group();
/** Metres of the whole file. Behind the player a squad goes back to the far end, where it is dark. */
const FILE = SQUADS * LONG, squads: { at: number; near: THREE.Object3D; far: THREE.Object3D }[] = [], mixers: THREE.AnimationMixer[] = [];
if (!off.has('army')) {
  scene.add(crowd);
  if (baked) march(army.bones, bake(army.model, army.model, army.clips), 'walk', 'rise');
  crowdSpeed.value = WALK;
  /** One body as three draws it: its own bones, its own mixer. Only to compare. */
  const plain = (group: Soul[], shape: THREE.BufferGeometry) => {
    const all = new THREE.Group();
    for (const soul of group) {
      const own = shape.clone(), index: number[] = [], ix = shape.index!, part = shape.attributes.part;
      for (let i = 0; i < ix.count; i += 3) { const p = part.getX(ix.getX(i)); if (!p || (soul.wears >> p) & 1) index.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
      own.setIndex(index); own.setAttribute('soul', new THREE.BufferAttribute(new Float32Array(own.attributes.position.count * 4).fill(soul.phase), 4));
      const body = skeletonMesh(own, army.bones), mixer = new THREE.AnimationMixer(body);
      body.position.set(soul.x, 0, soul.z); body.rotation.y = soul.turn; body.scale.setScalar(soul.size); body.castShadow = body.receiveShadow = true;
      mixer.clipAction(army.clips[0]).play(); mixer.setTime(soul.phase * army.clips[0].duration); mixers.push(mixer); all.add(body);
    }
    return all;
  };
  for (let i = 0; i < SQUADS * 2; i++) {
    const side = i % 2 ? 1 : -1, at = Math.floor(i / 2) * LONG, group = army.souls(i, side);
    upOf(i, group).forEach((up, k) => { group[k].up = up; });
    const near = baked ? squad(army.near, army.bones, group) : plain(group, army.near), far = baked ? squad(army.far, army.bones, group) : near;
    crowd.add(near); if (far !== near) crowd.add(far);
    squads.push({ at, near, far });
  }
}
/** The first one. It climbs out of the nave in front of the player, before all others, and then walks past him. */
const herald = squad(army.near, army.bones, [{ x: HERALD.x, z: 0, turn: 0, phase: 0.2, up: FIRST, size: 1.03, wears: (1 << WEAR.eyes) | (1 << WEAR.sword) | (1 << WEAR.cloth) }]);
if (baked && !off.has('army')) scene.add(herald);
/** Where they break through: slabs that heave up, and earth. It stays when the army has gone. */
const graves = (() => {
  const EACH = 5, spots = [[HERALD.x, HERALD.z, FIRST]], shards: number[] = [], earth: number[] = [];
  for (let i = 0; i < SQUADS * 2; i++) {
    const group = army.souls(i, i % 2 ? 1 : -1), up = upOf(i, group);
    group.forEach((soul, k) => spots.push([soul.x, soul.z - Math.floor(i / 2) * LONG + WALK * up[k], up[k]]));
  }
  spots.forEach(([x, z, up], n) => { earth.push(x, z, up, dice(n, 1) + (n ? 0 : 1)); for (let e = 0; e < (n ? EACH : EACH * 5); e++) shards.push(x, z, up, e + dice(n, e, 8)); });
  const spot = attribute<'vec4'>('spot', 'vec4') as any, since = crowdTime.sub(spot.z).add(RISE).toVar() as any;
  const make = (g: THREE.BufferGeometry, list: number[], material: THREE.NodeMaterial) => {
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(list), 4));
    return Object.assign(new THREE.Mesh(g, material), { count: list.length / 4, frustumCulled: false, receiveShadow: true });
  };
  const slab = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, flatShading: true }), soil = new THREE.MeshStandardNodeMaterial({ roughness: 1, transparent: true, depthWrite: false });
  {
    const n = spot.w.floor(), own = spot.w.fract(), a = n.mul(6.283 / EACH).add(own), first = n.greaterThan(EACH - 0.5), size = own.mul(31).fract().mul(0.13).add(0.035).mul(select(first, 1.25, 1)), t = since.sub(own.mul(0.5).add(0.5)).toVar(), lie = t.smoothstep(0, 0.55);
    const c = a.cos(), s = a.sin(), tip = lie.mul(own.mul(17).fract().pow(2).mul(0.75).add(0.06)), q = positionGeometry.mul(vec3(size, 0.028, size.mul(0.75))) as any, y = q.y.mul(tip.cos()).add(q.x.mul(tip.sin()).negate()), x = q.x.mul(tip.cos()).add(q.y.mul(tip.sin()));
    // Each one jumps once and comes to lie at a slant around the hole.
    const jump = t.clamp(0, 0.55).mul(float(0.55).sub(t.clamp(0, 0.55))).mul(own.mul(3).add(1.2)), out = lie.mul(0.16).add(own.mul(7).fract().mul(0.14)).add(0.2).add(select(first, own.mul(43).fract().mul(0.42), 0)); // the first one has the largest hole
    slab.positionNode = still(vec3(spot.x.add(c.mul(x.add(out))).sub(s.mul(q.z)), y.add(jump).add(lie.mul(size).mul(tip).mul(0.45)).sub(lie.oneMinus().mul(0.09)), spot.y.add(s.mul(x.add(out))).add(c.mul(q.z))));
    slab.colorNode = mix(color(0x2c2b2a), color(0x807c75), (texture(hall.rough, positionGeometry.xz.mul(0.09).add(own)) as any).r.mul(0.8).add(own.mul(13).fract().mul(0.4))) as any;
    const d = positionGeometry.xz.length(), rag = (texture(hall.rough, positionGeometry.xz.mul(0.35).add(spot.w)) as any).r;
    soil.positionNode = still(positionGeometry.mul(select(spot.w.greaterThan(1), 0.95, 0.62)).add(vec3(spot.x, 0.007, spot.y)));
    soil.colorNode = (vec4 as any)(mix(color(0x0b0907), color(0x2b231a), rag.mul(d)), d.add(rag.sub(0.5).mul(0.9)).smoothstep(0.55, 0.85).oneMinus().mul(since.smoothstep(0.4, 1.2)));
  }
  // One broken piece of paving: five corners, none like the next, wider at the top than below.
  const piece = new THREE.CylinderGeometry(1, 0.86, 2, 5), corner = piece.attributes.position;
  for (let i = 0; i < corner.count; i++) { const k = Math.round((Math.atan2(corner.getZ(i), corner.getX(i)) * 5) / 6.283 + 5) % 5, r = 0.62 + 0.55 * dice(k, 77); corner.setX(i, corner.getX(i) * r); corner.setZ(i, corner.getZ(i) * r); }
  return [make(piece, shards, slab), make(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), earth, soil)];
})();
if (!off.has('army')) scene.add(...graves);
/** How far away a squad gets the light shape. Its shadow is then thrown by that one too. */
const NEAR = 11;
let before = 0;
function walkArmy(t: number, s: number): void {
  if (t < before) before = t; // a new round
  crowdBefore.value = before; crowdTime.value = t;
  if (!baked) for (const mixer of mixers) mixer.update(Math.max(0, t - before));
  before = t;
  const way = WALK * t;
  for (const q of squads) {
    // Metres in front of the player, always between -9 and the end of the file.
    const ahead = ((((q.at - way - s + 9) % FILE) + FILE) % FILE) - 9, z = -(s + ahead), close = Math.abs(ahead + LONG / 2 - 2) < NEAR;
    q.near.position.z = q.far.position.z = z;
    if (q.near !== q.far) { q.near.visible = close; q.far.visible = !close; }
  }
  herald.position.z = HERALD.z - WALK * FIRST + way;
  herald.visible = herald.position.z < -s + 12;
}

// ---------------------------------------------------------------- stones and gold of the rules

function pool(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, 64);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
  scene.add(mesh);
  return mesh;
}
// Corners are joined, or every small triangle would be a face of its own.
const boulder = mergeVertices(new THREE.IcosahedronGeometry(1, 26).deleteAttribute('normal').deleteAttribute('uv'), 1e-4);
{
  const p = boulder.attributes.position, v = new THREE.Vector3();
  /** Smooth random heights between the points of a grid. */
  const lumps = (x: number, y: number, z: number) => {
    const at = [x, y, z].map(Math.floor), f = [x, y, z].map((a, i) => { const t = a - at[i]; return t * t * (3 - 2 * t); });
    let sum = 0;
    for (let c = 0; c < 8; c++) sum += dice((at[0] + (c & 1)) * 131 + at[1] + ((c >> 1) & 1), at[2] + (c >> 2), 5) * [0, 1, 2].reduce((w, i) => w * ((c >> i) & 1 ? f[i] : 1 - f[i]), 1);
    return sum - 0.5;
  };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Flat faces where pieces broke off: the ball is cut by a few planes.
    let r = 1;
    for (let k = 0; k < 15; k++) { const n = new THREE.Vector3(dice(k, 1) - 0.5, dice(k, 2) - 0.5, dice(k, 3) - 0.5).normalize(), d = v.dot(n); if (d > 0) r = Math.min(r, (0.74 + dice(k, 4) * 0.16) / d); }
    v.multiplyScalar(r); v.multiplyScalar(1 + 0.09 * lumps(v.x * 3 + 9, v.y * 3 + 9, v.z * 3 + 9) + 0.07 * lumps(v.x * 8 + 30, v.y * 8 + 30, v.z * 8 + 30) - 0.09 * Math.max(0, lumps(v.x * 14 + 60, v.y * 14 + 60, v.z * 14 + 60) - 0.12)); p.setXYZ(i, v.x, v.y, v.z);
  }
  boulder.computeVertexNormals();
}
const rockface = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), gold = new THREE.MeshStandardNodeMaterial({ color: 0xffbf4a, metalness: 0.75, roughness: 0.3, emissive: 0x4a2c04 });
{ const t = texture(hall.rough, positionGeometry.xy.add(positionGeometry.z.mul(0.6)).mul(0.35)) as any; rockface.colorNode = mix(color(0x1b1a18), color(0x55524b), t.r.mul(0.7).add(t.a.mul(0.5)).sub(0.1)); }
const rocks = pool(boulder, rockface), coins = pool(new THREE.LatheGeometry([[0, 0.022], [0.05, 0.02], [0.07, 0.011], [0.15, 0.011], [0.162, 0.024], [0.19, 0.024], [0.2, 0.014], [0.2, -0.014], [0.19, -0.024], [0.162, -0.024], [0.15, -0.011], [0.07, -0.011], [0.05, -0.02], [0, -0.022]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateX(Math.PI / 2), gold);
// Where a stone touches the floor no light arrives, from whatever side the torches shine. Without this dark spot it seems to float.
const shades = pool(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), (() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.colorNode = (vec4 as any)(0, 0, 0, positionGeometry.xz.length().smoothstep(0.08, 0.52).oneMinus().mul(0.85));
  return m;
})());
shades.castShadow = shades.receiveShadow = false;
for (const { material } of [rocks, coins, shades]) (material as THREE.NodeMaterial).positionNode = still(positionLocal); // one that leaves the list moves all behind it up
const at = new THREE.Object3D();
function place(mesh: THREE.InstancedMesh, { player }: State, bodies: Body[], s: number, rolls: boolean): void {
  mesh.count = Math.min(bodies.length, 64); if (rolls) shades.count = mesh.count;
  for (let i = 0; i < mesh.count; i++) {
    const b = bodies[i], ahead = (player.y - b.y) / ALONG, since = (b.y + 40) / 90;
    // A stone breaks out of the roof, falls for a third of a second and rolls on. A coin grows out of nothing.
    at.position.set(lane(b.x), rolls ? 0.3 + 6 * Math.max(0, 1 - since * since) : 0.95 + 0.06 * Math.sin(harness.clock * 2 + b.id), -(s + ahead));
    at.rotation.set(rolls ? b.y / ALONG / 0.32 : 0, rolls ? b.id * 1.7 : harness.clock * 2.4 + b.id, 0);
    at.scale.setScalar(rolls ? 0.34 : Math.min(1, since));
    at.updateMatrix(); mesh.setMatrixAt(i, at.matrix);
    if (rolls) { const high = at.position.y - 0.3; at.rotation.set(0, 0, 0); at.scale.setScalar(Math.max(0, 1 - high / 2)); at.position.y = 0.012; at.updateMatrix(); shades.setMatrixAt(i, at.matrix); }
  }
  mesh.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true;
}

function resize(): void {
  look.resize();
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 66 : 50;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
use('quality', look.setQuality);

const effects = createEffects(scene, 256, 0);
// Splinters take the light of the torches. The plain material of the shared part would shine by itself, and nothing in here does but fire.
effects.mesh.material = Object.assign(new THREE.MeshStandardNodeMaterial({ roughness: 0.6 }), { mrtNode: mrt({ velocity: vec4(0) }) }) as any;
const timer = new THREE.Timer(), goal = new THREE.Vector3(), tip = new THREE.Vector3();
/** The pillar that the fireball meets: the next one that is 11 m away or more, on the other side than the player. */
function aim(s: number, x: number): THREE.Vector3 { return goal.set(x > 0 ? -PILLAR + 0.5 : PILLAR - 0.5, 1.7, -Math.ceil((s + 11) / BAY) * BAY + 0.42); }
let follow = lane(sim.state.player.x), marched = 0, wasT = 0;
look.renderer.setAnimationLoop((now) => {
  if (harness.skip(now)) return;
  timer.update(now);
  const dt = timer.getDelta();
  harness.tick(dt * 1000);
  playMusic(harness.clock);
  const state = harness.shown, t = harness.clock, s = travelled(state.time), x = lane(state.player.x);
  showHud(state);

  // The camera arrives a little later than the hero. In test mode it is always there, so pictures repeat.
  follow += (x - follow) * (testMode ? 1 : 1 - Math.exp(-dt * 5));
  wizard.group.position.set(x, 0, -s); wizard.group.rotation.y = THREE.MathUtils.clamp((follow - x) * 0.5, -0.4, 0.4);
  wizard.update(t, s, state.phase === 'playing' ? 2 : 0);
  hall.follow(s);
  // The army has the time of the round. So whoever waits at the title still sees the first one climb out, and after a loss the others go on.
  marched = state.phase === 'ready' ? 0 : state.phase === 'playing' ? state.time : marched + Math.max(0, t - wasT);
  wasT = t;
  walkArmy(marched, s);
  place(rocks, state, state.rocks, s, true);
  place(coins, state, state.coins, s, false);

  camera.position.set(follow * 0.7 - 0.55, 1.95, -s + 3.9);
  camera.lookAt(follow * 0.55 - 0.1, 1.55, -s - 5);
  here.copy(wizard.group.position).y += 0.8;
  for (const event of sim.events.splice(0)) {
    playEvent(event);
    if (event === 'coin') { effects.burst(here, t, { color: 0xffc04a, count: 10, size: 0.07 }); if (!fireball.busy) fireball.throw(wizard.crystal.getWorldPosition(tip), aim(s, x), t); }
    if (event === 'hit') { effects.burst(here, t, { color: 0x5a544b, count: 40, size: 0.1, speed: 5, life: 0.9 }); effects.kick(0.7); }
  }
  fireball.update(t);
  moon(s, wizard.group.position); torches.update(t, s, [wizard.lamp, fireball.lamp]);
  effects.update(t);
  effects.shake(camera, t, 0.15);
  if (!testMode) look.keepUp(dt);
  look.render(t);
});
await look.warm(scene, () => look.render(harness.clock));
harness.ready({ Look: LOOK });
