// Billboard impostors: a thing far away becomes a flat card with its picture. The renderer takes the pictures itself, from all sides, when the game starts.
// For three.js with WebGPURenderer. It fits what stands upright and is seen from about its own height: towers, trees, people in a crowd.
import * as THREE from 'three/webgpu';
import { atan, cameraPosition, floor, fract, instancedBufferAttribute, interleavedGradientNoise, positionGeometry, screenCoordinate, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

export interface Impostor { picture: THREE.Texture; views: number; wide: number; low: number; tall: number }

/** Photographs `thing` from `views` sides, `lines` pixels high. `room` holds the lights and the surroundings of the game.
 *  That light is in the picture for good, so lights must stand to `thing` as they do in the game, and cards of one picture all need the same `turn` if it comes from one side. */
export function bakeImpostor(renderer: THREE.WebGPURenderer, thing: THREE.Object3D, room: THREE.Scene, views = 16, lines = 256): Impostor {
  thing.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(thing), low = box.min.y, tall = box.max.y - low;
  const half = Math.max(...[box.min.x, box.max.x].flatMap((x) => [box.min.z, box.max.z].map((z) => Math.hypot(x, z)))), across = Math.ceil((lines * half * 2) / tall);
  const target = new THREE.RenderTarget(across * views, lines, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  const eye = new THREE.OrthographicCamera(-half, half, tall / 2, -tall / 2, 0.1, half * 4), old = { target: renderer.getRenderTarget(), tone: renderer.toneMapping, clear: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color() as any) as THREE.Color };
  room.add(thing);
  renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x000000, 0);
  target.scissorTest = true;
  for (let i = 0; i < views; i++) {
    const turn = (i / views) * Math.PI * 2;
    eye.position.set(Math.sin(turn) * half * 2, low + tall / 2, Math.cos(turn) * half * 2);
    eye.lookAt(0, low + tall / 2, 0);
    target.viewport.set(i * across, 0, across, lines); target.scissor.copy(target.viewport);
    renderer.autoClear = i === 0;
    if (i === 0) { target.scissorTest = false; renderer.setRenderTarget(target); renderer.clear(); target.scissorTest = true; renderer.autoClear = false; }
    renderer.setRenderTarget(target);
    renderer.render(room, eye);
  }
  room.remove(thing);
  renderer.setRenderTarget(old.target); renderer.toneMapping = old.tone; renderer.autoClear = old.clear; renderer.setClearColor(old.color, old.alpha);
  return { picture: target.texture, views, wide: half * 2, low, tall };
}

/** All cards of one kind are one draw. `turn` is the rotation.y that the real thing would have. */
export function createCards({ picture, views, wide, low, tall }: Impostor, places: { x: number; y: number; z: number; turn: number; size: number }[]): THREE.InstancedMesh {
  const at = new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((p) => [p.x, p.y, p.z, p.turn])), 4), sizes = new THREE.InstancedBufferAttribute(new Float32Array(places.map((p) => p.size)), 1);
  const place = instancedBufferAttribute(at) as any, size = instancedBufferAttribute(sizes) as any, corner = positionGeometry;
  const way = cameraPosition.xz.sub(place.xz).normalize(); // the card turns to the eye round its upright axis only
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = place.xyz.add(vec3(way.y as any, 0, way.x.negate() as any).mul(corner.x.mul(size).mul(wide) as any)).add(vec3(0, corner.y.add(0.5).mul(tall).add(low).mul(size) as any, 0)) as any;
  // Which picture: the side from which the eye sees the thing. Between two of them the pixels change over one by one.
  const side = varying((atan(way.x, way.y) as any).sub(place.w).div(Math.PI * 2).add(2).mul(views), 'v_side') as any;
  const between = (fract(side) as any).smoothstep(0.3, 0.7), chosen = (floor(side) as any).add((interleavedGradientNoise(screenCoordinate.xy) as any).lessThan(between).select(1, 0)).mod(views);
  const seen = texture(picture, vec2(uv().x.mul(0.992).add(0.004).add(chosen).div(views), uv().y.oneMinus())) as any;
  material.colorNode = vec4(seen.rgb.div(seen.a.max(0.01)), 1) as any;
  material.maskNode = seen.a.greaterThan(0.5) as any;
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, places.length), still = new THREE.Matrix4();
  for (let i = 0; i < places.length; i++) cards.setMatrixAt(i, still);
  cards.frustumCulled = false; // three knows nothing of what positionNode moves. One draw is not worth a test
  return cards;
}
