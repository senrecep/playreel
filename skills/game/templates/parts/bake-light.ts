// Light baking: draws a mesh once with many lights into a picture, and from then on the mesh needs no light at all. three.js with WebGPURenderer.
// The renderer does the baking itself: the mesh is laid out flat by its second picture coordinates, so nothing is saved or loaded.
import * as THREE from 'three/webgpu';
import { attribute, normalViewGeometry, vec4 } from 'three/tsl';

/**
 * The mesh needs `uv1`: every triangle at its own place between 0 and 1, none on another. Its matrixWorld must be up to date.
 * Put the result into `material.lightMap` with `lightMapIntensity = Math.PI`, because a white matt thing gives back light / π. Only for what never moves, under lights that never change. It holds matt light: a shine follows the eye and cannot be baked. It knows no shadows: a light shines through whatever stands in its way.
 */
export function bakeLight(renderer: THREE.WebGPURenderer, mesh: THREE.Mesh, lights: THREE.Light[], width: number, height: number): THREE.Texture {
  const target = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });
  const white = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }), place = attribute('uv1', 'vec2') as any;
  // Only the last step to the screen is another one. With a `vertexNode` three would work out the place of each pixel from the screen, and lamps would shine from a wrong place.
  (white as any).setupModelViewProjection = () => vec4(place.x.mul(2).sub(1), place.y.mul(-2).add(1), 0, 1); // the first row of a drawn picture is the top one
  white.normalNode = normalViewGeometry as any; // or the back of a triangle that lies the other way round in the picture turns its normal
  const flat = new THREE.Mesh(mesh.geometry, white), room = new THREE.Scene(), eye = new THREE.PerspectiveCamera();
  flat.matrixAutoUpdate = false; flat.matrix.copy(mesh.matrixWorld); flat.frustumCulled = false;
  room.add(flat);
  for (const light of lights) {
    const copy = light.clone() as THREE.SpotLight, target = (light as THREE.SpotLight).target;
    light.updateWorldMatrix(true, false); light.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
    copy.castShadow = false; room.add(copy);
    if (target) { target.getWorldPosition(copy.target.position); room.add(copy.target); }
  }
  const before = renderer.getRenderTarget(), tone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(target);
  renderer.render(room, eye);
  renderer.setRenderTarget(before);
  renderer.toneMapping = tone;
  white.dispose();
  target.texture.channel = 1;
  return target.texture;
}
