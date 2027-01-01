// The picture of the race: one pass over the scene, reflections in the wet road, smoothing, the air with rain and spray, and the lens.
// It takes the place of look.ts of the cinematic template and keeps its names, so the land and the harness work with it.
import * as THREE from 'three/webgpu';
import {
  cameraPosition, convertToTexture, diffuseColor, float, luminance, metalness, mix, mrt, normalView, output, pass, positionView, positionViewDirection, positionWorld, rand,
  renderOutput, roughness, screenUV, uniform, uv, vec4, velocity,
} from 'three/tsl';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { watchCard } from './card.ts';
import { tracedMirror } from './mirror.ts';
import { createSize, shutter } from './picture.ts';
import { use } from './settings.ts';
import { built, level, off } from './words.ts';

export { off };
export const LOOK = {
  sunElevation: 33, sunAzimuth: 222, // degrees; azimuth 180 = straight ahead along -Z
  // Under a closed cloud no sun arrives as a beam. With a rest of it every puddle has a white patch that looks like snow.
  sunColor: 0xffe2bd, sunIntensity: 7.2, sunRain: 0, skyLight: 1, exposure: 0.44, exposureRain: 0.95, shadowDistance: 170, brightest: 40,
  blur: 0.5, bloom: 0.09, lamps: 260, grain: 0.035, vignette: 0.3,
  skyBrightness: 1, hazeDensity: 0, hazeBrightest: 0, // hour.ts of the land writes these. sky.ts makes the sky and the haze here
};
/** world.ts writes the evening light of its lake into LOOK when it is loaded. main.ts puts this back. */
export const DAY = { ...LOOK };
/** The setting "Shake and flashes" is off, or the system asks for less motion: no blur over the picture, no swing of the camera, less spray from the player's own car. */
export let calm = false;
use('shake', (on) => { calm = !on; });
const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]) as any;

/** `?gi=screen` finds the bounced light in the picture, `?gi=both` adds it to the light that is known beforehand. See light.ts. */
export const GI = new URLSearchParams(location.search).get('gi') ?? 'known';

/** Colour grading, as in the cinematic look. */
export const lens: { grade?: (image: any) => any } = {};

/** `air` is a scene of its own for all that is thin: rain, spray, sparks. It is drawn after the smoothing, which would wipe out a drop that is somewhere else in each picture. */
export async function createLook(scene: THREE.Scene, air: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: off.has('webgpu') });
  await renderer.init();
  watchCard(renderer);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  SunLight.registerNode(SunLightNode);
  const sun = new SunLight(), sunDirection = new THREE.Vector3(), rain = level('ssr') as { value: number };
  sun.castShadow = built('shadow');
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  scene.add(sun);
  const dull = new THREE.Color(0xdde6f0);
  const relight = () => {
    renderer.toneMappingExposure = THREE.MathUtils.lerp(LOOK.exposure, LOOK.exposureRain, rain.value);
    scene.environmentIntensity = LOOK.skyLight;
    sun.color.set(LOOK.sunColor).lerp(dull, rain.value); sun.intensity = LOOK.sunIntensity * THREE.MathUtils.lerp(1, LOOK.sunRain, rain.value);
    sun.shadow.camera.far = LOOK.shadowDistance;
    sun.shadow.intensity = (level('shadow') as { value: number }).value;
    sunDirection.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - LOOK.sunElevation), THREE.MathUtils.degToRad(LOOK.sunAzimuth));
    sun.position.copy(sunDirection);
  };
  relight();

  const world = pass(scene, camera, { samples: 0 }), bounce = built('gi') && GI !== 'known';
  // More than water really gives back, by the pow of 4 and the 1.4 below: a wet road at noon is a poor mirror, and this one has to say "wet" at a glance.
  // How much a point mirrors: metal all of it, everything else by the angle, rough things nothing, and far things less, because there one step of the ray is a car long.
  const slant = float(1).sub(normalView.dot(positionViewDirection).saturate()).pow(4);
  const shine = metalness.max(slant.mul(0.92).add(0.08)).mul(roughness.smoothstep(0.2, 0.62).oneMinus()).mul(positionView.z.negate().smoothstep(60, 170).oneMinus()).mul(positionWorld.y.smoothstep(0.3, 0.5));
  const needs: Record<string, any> = { output, velocity };
  if ((built('ssr') && !off.has('trace')) || bounce) needs.normal = vec4(normalView, 1);
  if (built('ssr') && !off.has('trace')) needs.shine = vec4(shine, roughness, 0, 1);
  if (bounce) needs.paint = vec4(diffuseColor.rgb, 1);
  world.setMRT(mrt(needs));
  // WebGPU promises 32 bytes for all these pictures together. Two of them need only two numbers.
  world.getTexture('velocity').format = THREE.RGFormat;
  if (needs.shine) Object.assign(world.getTexture('shine'), { format: THREE.RGFormat, type: THREE.UnsignedByteType });
  const motion = world.getTextureNode('velocity'), depth = world.getTextureNode('depth');
  let image: any = world.getTextureNode('output'), traced: any;

  if (bounce) {
    const found = ssgi(image, depth, world.getTextureNode('normal'), camera) as any;
    found.sliceCount.value = 2; found.stepCount.value = 8; found.radius.value = 5; found.thickness.value = 1.2; found.giIntensity.value = 10; found.aoIntensity.value = 1; found.resolutionScale = 0.5;
    const light = found.getGINode(), dark = found.getAONode();
    image = vec4(image.rgb.mul(mix(float(1), dark.r, level('gi'))).add(world.getTextureNode('paint').rgb.mul(light.rgb).mul(level('gi'))), 1);
  }
  if (built('ssr') && !off.has('trace')) { // ?off=trace: the rain stays, only the search for the mirror goes
    ({ traced, image } = tracedMirror(image, depth, world.getTextureNode('normal'), world.getTextureNode('shine'), camera, { much: level('ssr'), gain: 1.25 }));
  }
  if (!off.has('traa')) image = traa(image, depth, motion, camera);
  if (!off.has('blur')) image = shutter(convertToTexture(image), motion, uniform(0).onRenderUpdate(() => (calm ? 0 : LOOK.blur)));
  if (built('particles')) {
    // Spray hides what is behind it: in a stands how much of the picture is left.
    const thin = pass(air, camera, { samples: 0, depthBuffer: false } as any);
    air.background = null;
    image = vec4(image.rgb.mul(float(1).sub(thin.a)).add(thin.rgb), 1);
  }
  image = vec4(image.rgb.min(live('brightest')), 1);
  // Mixed in and not added: a lens scatters a share of all light. A lamp counts for more than the screen can show of it, or a grey sky would glow as much as a red light in the spray. A lamp is what is bright and has a colour.
  if (built('bloom')) {
    const most = image.r.max(image.g).max(image.b).toVar(), lamp = most.sub(image.r.min(image.g).min(image.b)).smoothstep(1, 2.4);
    const seen = vec4(image.rgb.add(image.rgb.div(most.max(1)).mul(lamp).mul(live('lamps'))), 1);
    image = vec4(mix(image.rgb, (bloom(seen as any, 1, 0.68, 0) as any).rgb.div(3), live('bloom').mul(level('bloom'))) as any, 1);
  }
  if (lens.grade) image = lens.grade(image);
  image = renderOutput(image);
  if (!off.has('grain')) image = vec4(image.rgb.add((rand(uv().add(uniform(0).onRenderUpdate(({ frameId }: any) => (frameId % 61) / 61)) as any) as any).sub(0.5).mul(live('grain')).mul(luminance(image.rgb).sqrt().mul(0.8).add(0.2))), 1);
  if (!off.has('vignette')) image = vec4(image.rgb.mul(screenUV.sub(0.5).length().smoothstep(0.38, 0.85).mul(live('vignette')).oneMinus()), 1);
  const pipeline = new THREE.RenderPipeline(renderer, image);
  pipeline.outputColorTransform = false;

  return { renderer, sun, sunDirection, depth, eye: cameraPosition, traced, relight, ...createSize(renderer), render: () => pipeline.render() };
}
