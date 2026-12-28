// Billboard impostors: a thing far away becomes a flat card with its picture. The renderer takes the pictures itself, from all sides, when the game starts.
// For three.js with WebGPURenderer. It fits what stands upright and is seen from about its own height: towers, trees, people in a crowd.
import * as THREE from 'three/webgpu';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { atan, cameraPosition, dFdx, dFdy, floor, fract, instancedBufferAttribute, interleavedGradientNoise, positionGeometry, screenCoordinate, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { still } from './picture.ts';

export interface Impostor { picture: THREE.Texture; views: number; wide: number; low: number; tall: number }

/** Photographs `thing` from `views` sides, `lines` pixels high, where it stands and as it stands there. It stays in its scene. `room` is the scene of the game: only its lights and its environment are used.
 *  That light is in the picture for good, so cards of one picture all need the same `turn` if it comes from one side. */
export function bakeImpostor(renderer: THREE.WebGPURenderer, thing: THREE.Object3D, room: THREE.Scene, views = 16, lines = 256): Impostor {
  const copy = clone(thing), studio = new THREE.Scene(), spot = new THREE.Vector3();
  thing.updateWorldMatrix(true, false); thing.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale); spot.copy(copy.position);
  studio.add(copy);
  Object.assign(studio, { environment: room.environment, environmentNode: (room as any).environmentNode, environmentIntensity: room.environmentIntensity }); studio.environmentRotation.copy(room.environmentRotation);
  room.updateMatrixWorld();
  room.traverseVisible((o) => {
    if (!(o as THREE.Light).isLight) return;
    const light = (o as THREE.SpotLight).clone(false), target = (o as THREE.SpotLight).target;
    o.matrixWorld.decompose(light.position, light.quaternion, light.scale);
    light.castShadow = false; studio.add(light);
    if (target) { target.getWorldPosition(light.target.position); studio.add(light.target); }
  });
  const box = new THREE.Box3().setFromObject(copy).translate(spot.clone().negate()), low = box.min.y, tall = box.max.y - low;
  const half = Math.max(...[box.min.x, box.max.x].flatMap((x) => [box.min.z, box.max.z].map((z) => Math.hypot(x, z))));
  // All views stand side by side, and no card takes a picture of any width. A thing that is too wide for it gets fewer lines.
  const { device, gl } = renderer.backend as any, most = device?.limits.maxTextureDimension2D ?? gl.getParameter(gl.MAX_TEXTURE_SIZE), across = Math.min(Math.ceil((lines * half * 2) / tall), Math.floor(most / views)), high = Math.min(lines, Math.max(1, Math.round((across * tall) / (half * 2))));
  const target = new THREE.RenderTarget(across * views, high, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  const eye = new THREE.OrthographicCamera(-half, half, tall / 2, -tall / 2, 0.1, half * 4), middle = spot.clone().setY(spot.y + low + tall / 2), old = { target: renderer.getRenderTarget(), tone: renderer.toneMapping, clear: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color() as any) as THREE.Color };
  renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  target.texture.mipmapsAutoUpdate = false;
  renderer.setRenderTarget(target); renderer.clear();
  target.scissorTest = true;
  for (let i = 0; i < views; i++) {
    const turn = (i / views) * Math.PI * 2;
    eye.position.set(Math.sin(turn) * half * 2, 0, Math.cos(turn) * half * 2).add(middle);
    eye.lookAt(middle);
    target.viewport.set(i * across, 0, across, high); target.scissor.copy(target.viewport);
    renderer.render(studio, eye);
  }
  // The small copies for the distance are made once, by a last picture of nothing. In WebGL 2 three makes them before the newest view has arrived, so without this one view was missing in them.
  target.texture.mipmapsAutoUpdate = true;
  studio.clear(); renderer.render(studio, eye);
  renderer.setRenderTarget(old.target); renderer.toneMapping = old.tone; renderer.autoClear = old.clear; renderer.setClearColor(old.color, old.alpha);
  return { picture: target.texture, views, wide: half * 2, low, tall };
}

/** All cards of one kind are one draw. `turn` is how far the real thing would be turned from how it stood in front of the camera, and `size` how much larger it would be. */
export function createCards({ picture, views, wide, low, tall }: Impostor, places: { x: number; y: number; z: number; turn: number; size: number }[]): THREE.InstancedMesh {
  const at = new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((p) => [p.x, p.y, p.z, p.turn])), 4), sizes = new THREE.InstancedBufferAttribute(new Float32Array(places.map((p) => p.size)), 1);
  const place = instancedBufferAttribute(at) as any, size = instancedBufferAttribute(sizes) as any, corner = positionGeometry;
  const way = cameraPosition.xz.sub(place.xz).normalize(); // the card turns to the eye round its upright axis only
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = still(place.xyz.add(vec3(way.y as any, 0, way.x.negate() as any).mul(corner.x.mul(size).mul(wide) as any)).add(vec3(0, corner.y.add(0.5).mul(tall).add(low).mul(size) as any, 0)));
  // Which picture: the side from which the eye sees the thing. Between two of them the pixels change over one by one.
  const side = varying((atan(way.x, way.y) as any).sub(place.w).div(Math.PI * 2).add(2).mul(views), 'v_side') as any;
  const between = (fract(side) as any).smoothstep(0.3, 0.7), chosen = (floor(side) as any).add((interleavedGradientNoise(screenCoordinate.xy) as any).lessThan(between).select(1, 0)).mod(views);
  // `chosen` jumps from pixel to pixel. The card would take that for a picture far away, read its smallest copy, and the thing would be full of holes. So it is told the true steps.
  const spot = vec2(uv().x.mul(0.992).add(0.004).div(views), uv().y.oneMinus()) as any;
  const seen = (texture(picture, spot.add(vec2(chosen.div(views), 0))) as any).grad(dFdx(spot), dFdy(spot));
  material.colorNode = vec4(seen.rgb.div(seen.a.max(0.01)), 1) as any;
  material.maskNode = seen.a.greaterThan(0.5) as any;
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, places.length), none = new THREE.Matrix4();
  for (let i = 0; i < places.length; i++) cards.setMatrixAt(i, none);
  cards.frustumCulled = false; // three knows nothing of what positionNode moves. One draw is not worth a test
  return cards;
}
