# The code of the techniques

What ran for `techniques.md`, with three 0.187.0. Every name was read in that version: a name from memory is often one from another year. Only names of things were shortened. The numbers fit that scene: start there, then look.

`sun` is a `DirectionalLight` with a shadow, and `toSun` points to it. `world` is `pass(scene, camera, { samples: 0 })`, `depth` its depth texture
and `image` the picture so far. `wall`, `cloth`, `bed` and `jar` are materials.

## Twelve for the scene

```js
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js'; // all other names come from three/tsl, and THREE from three/webgpu
// Ambient occlusion: a pass of its own for the normals. It darkens the light of the sky only, not the sun.
const before = pass(scene, camera, { samples: 0 }); before.setMRT(mrt({ output: normalView })); before.transparent = false;
const shade = ao(before.getTextureNode('depth'), before.getTextureNode(), camera);
shade.resolutionScale = 0.5; shade.radius.value = 0.45; shade.useTemporalFiltering = true; // needs traa, see cinematic.md. Full size: 3.5 ms more
world.contextNode = builtinAOContext(shade.getTextureNode().sample(screenUV).r);
wall.normalNode = normalMap(texture(bricks, uv().div(2)), vec2(1.1)); // vec2(1.1, -1.1) turns the green channel over
// Cloth with the sun behind it. Where it is seen at a slant it is thicker, so folds stay dark.
const cloth = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
cloth.thicknessColorNode = dye.mul(vec3(1, 0.72, 0.5)).mul(normalView.dot(positionViewDirection).abs().pow(2));
cloth.thicknessDistortionNode = float(0.25); cloth.thicknessAmbientNode = float(0.05); cloth.thicknessPowerNode = float(1.5);
cloth.thicknessScaleNode = float(0.85); cloth.thicknessAttenuationNode = float(0.8);
// Still water: the flatter you look, the more it mirrors.
const mirror = reflector({ resolutionScale: 0.5 });
mirror.target.rotation.x = -Math.PI / 2; mirror.target.position.copy(water.position); scene.add(mirror.target);
mirror.uvNode = mirror.uvNode.add(ripple.mul(0.004));
const look = positionWorld.sub(cameraPosition).normalize(), share = float(0.02).add(float(0.98).mul(float(1).sub(look.y.negate().saturate()).pow(5)));
water.material.colorNode = mix(vec3(0.03, 0.09, 0.08), mirror.rgb, share.div(share.add(0.22))); water.material.opacityNode = share.add(0.22).min(1);
// Caustics: they multiply the sun, so shade stays shade. `web` is a texture of bright lines between cells.
bed.receivedShadowNode = Fn(([shadow]) => {
  const p = positionWorld.xz.sub(vec2(toSun.x, toSun.z).div(toSun.y).mul(positionWorld.y)).mul(3.6);
  const bent = p.add(vec2(p.y.mul(1.3).add(time).sin(), p.x.mul(1.1).sub(time).sin()).mul(0.2));
  const lines = texture(web, bent.div(8)).r.mul(texture(web, bent.div(11).add(time.mul(0.02))).r.add(0.35));
  return shadow.mul(mix(float(1), lines.mul(5).add(0.45), positionWorld.y.smoothstep(WATER, WATER - 0.05)));
});
// Rim: only for the jar and the drum. The last factor keeps flat tops from glowing.
const edge = float(1).sub(normalView.dot(positionViewDirection).saturate()).pow(5), side = normalView.dot(cameraViewMatrix.transformDirection(vec3(toSun))).smoothstep(-0.2, 0.5);
jar.emissiveNode = color(sun.color).mul(edge.mul(side).mul(normalWorld.y.abs().oneMinus()).mul(3));
// Air: dust throws light forward, so the share grows towards the sun.
const beams = godrays(depth, camera, sun);
beams.resolutionScale = 0.5; beams.raymarchSteps.value = 24; beams.density.value = 6; beams.maxDensity.value = 0.6; beams.distanceAttenuation.value = 0;
const ray = uniform(camera.matrixWorld).mul(vec4(getViewPosition(screenUV, float(0.5), uniform(camera.projectionMatrixInverse)).normalize(), 0)).xyz;
const dust = bilateralBlur(beams.getTextureNode(), 1, 4, 0.1).getTextureNode().sample(screenUV).r.mul(ray.dot(vec3(toSun)).max(0).pow(2).mul(0.8).add(0.04));
image = vec4(mix(image.rgb, HAZE.mul(1.5), dust), 1);
// Bloom: after traa, limited, and mixed in at 6 %. The lamp has emissiveIntensity 14 and a PointLight beside it.
image = vec4(mix(image.rgb.min(8), bloom(image.min(8), 1, 0.6, 0).rgb.div(3), 0.06), 1);
```

## Four for the lens

```js
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { film } from 'three/addons/tsl/display/FilmNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
world.setMRT(mrt({ output, velocity })); // traa needs the same
image = dof(image, world.getViewZNode(), 5.6, 3, 2); // metres to the subject, metres until it is fully soft, size of the discs
image = motionBlur(convertToTexture(image), world.getTextureNode('velocity').mul(vec2(0.5, -0.5))); // why: three.md
const pipeline = new THREE.RenderPipeline(renderer, image);
// Grading and grain work on finished colours: run the tone curve here, and tell the pipeline not to run it again.
image = renderOutput(image); pipeline.outputColorTransform = false;
image = cdl(image, vec3(1.06, 1, 0.92), vec3(0, 0.008, 0.02), vec3(1.08), float(0.9)); // slope, offset, power, saturation
pipeline.outputNode = film(image, float(0.12));
```

## Screen space reflection

`parts/mirror.ts` has it ready, with what this scene and the wet race taught. What to know before you change it:

- **Half size is the setting to start with.** `resolutionScale = 0.5` changed 0.18 % of the picture. `quality` 0.25 at full size still took 3.2 ms.
- **It needs three things from a pass:** depth, normals, and how much and how sharply each point mirrors. The pass for ambient occlusion already has the first two. A second pass of its own
  would draw the scene once more: 105 draws here.
- **Stone and water stay dull with their real metalness of 0.** In the simple mode the node multiplies the reflection by `metalnessNode`, also with `reflectNonMetals: true`. With the plain
  value only the metal things changed, 0.6 % of the picture. So the code hands over a share made from angle and roughness.
- **Take away what was there before.** Where a ray hits something, the sky that the floor showed there must go. Added on top, the reflection of a dark jar makes the floor brighter.
- **Transparent things are not in that pass.** The bed of the pool mirrored the cloth through the water, until its share was set to 0 below the surface.
- **Noise:** the simple mode had none. The other one, `stochastic: true`, is noisy by its own description and wants a denoiser. It was not run.

```js
import { ssr } from 'three/addons/tsl/display/SSRNode.js'; // all other names come from three/tsl
// How much a point mirrors: metal all of it, everything else by the angle, rough things nothing, and nothing under water.
// WATER is the height of the water. No water in the scene: leave out the last factor, or a floor below that height mirrors nothing.
const slant = float(1).sub(normalView.dot(positionViewDirection).saturate()).pow(5);
const shine = metalness.max(slant.mul(0.96).add(0.04)).mul(roughness.smoothstep(0.5, 0.1)).mul(positionWorld.y.step(WATER));
before.setMRT(mrt({ output: normalView, shine: vec2(shine, roughness) })); // the pass of the ambient occlusion, see below
const wet = before.getTextureNode('shine');
const mirrored = ssr(image, before.getTextureNode('depth'), before.getTextureNode(), { metalnessNode: wet.r, roughnessNode: wet.g });
mirrored.resolutionScale = 0.5; mirrored.maxDistance.value = 4; mirrored.thickness.value = 0.15; // metres: how far from the floor a thing may be, how thick things are
const seen = mirrored.getTextureNode(); // alpha is above 0 where a ray hit something
image = vec4(image.rgb.mul(float(1).sub(wet.r.mul(seen.a.min(1)))).add(seen.rgb), 1); // before haze, traa and bloom
```

WebGL 2 drew the same picture: 0.01 % differed.
