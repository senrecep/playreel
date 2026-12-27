// The cinematic look: low sun, haze, shadows that follow the camera, and the lens.
// WebGPU where the browser has it, WebGL 2 otherwise: the same code runs on both.
import * as THREE from 'three/webgpu';
import {
  cameraPosition, convertToTexture, densityFogFactor, float, Fn, fog, int, Loop, mix, mrt, output, pass, pmremTexture, positionWorld, screenUV,
  uniform, uv, vec2, vec3, vec4, velocity,
} from 'three/tsl';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { film } from 'three/addons/tsl/display/FilmNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import type { Settings } from './settings.ts';

export const LOOK = {
  sunElevation: 8, sunAzimuth: 204, // degrees; azimuth 180 = straight ahead along -Z
  sunColor: 0xff9a4a, sunIntensity: 9,
  skyBrightness: 0.36, skyLight: 1.5, hazeDensity: 0.0011, hazeBrightest: 1.6,
  exposure: 0.5, shadowDistance: 140, brightest: 6,
  blur: 0.7, bloom: 0.05, grain: 0.12, vignette: 0.35,
};

/** A number of LOOK that the shaders read again for every picture, so it can change while the game runs. */
const live = (key: keyof typeof LOOK) => uniform(LOOK[key]).onRenderUpdate(() => LOOK[key]);

/** The shutter is open for `open` of each frame, 0..1. Velocity counts up the screen and from -1 to 1, the picture counts down and
 *  from 0 to 1, hence (0.5, -0.5). MotionBlur.js of three 0.187.0 does not turn it, and its 16 samples make the picture about 6 % brighter. */
const shutter = (sharp: any, motion: any, open: any) => Fn(() => {
  const at = uv(), move = motion.sample(at).xy.mul(vec2(0.5, -0.5)).mul(open).toVar(), sum: any = vec3(0).toVar();
  Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, ({ i }) => { sum.addAssign(sharp.sample(at.add(move.mul(float(i).div(8).sub(0.5)))).rgb); });
  return vec4(sum.div(9), 1);
})();

/** `?off=blur,bloom` turns effects off, so one screenshot can be compared with another. */
export const off = new Set((new URLSearchParams(location.search).get('off') ?? '').split(','));

/** Colour grading, for a scene that needs it: a function from picture to picture, set before createLook runs. It works on light, before the tone curve. */
export const lens: { grade?: (image: any) => any } = {};

export async function createLook(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: off.has('webgpu') });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const sky = new SkyMesh();
  sky.scale.setScalar(10000);
  sky.turbidity.value = 4; sky.rayleigh.value = 2.2;
  sky.mieCoefficient.value = 0.004; sky.mieDirectionalG.value = 0.8;
  const skyMaterial = sky.material as THREE.NodeMaterial;
  const air = (skyMaterial.colorNode as any).rgb;
  // Between blue and gold this sky turns green. In photographs green is never the strongest colour of a clear sky.
  skyMaterial.colorNode = vec4(vec3(air.r, air.g.min(air.r.max(air.b)), air.b).mul(live('skyBrightness')), 1);
  const skyScene = new THREE.Scene();

  SunLight.registerNode(SunLightNode);
  const sun = new SunLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  scene.add(sun);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const sunDirection = new THREE.Vector3();
  let environment: THREE.CubeRenderTarget | null = null, lit = '';
  /** Lets the lights follow LOOK. A new sun or sky needs a new light from the sky, and that takes a moment. */
  const relight = () => {
    renderer.toneMappingExposure = LOOK.exposure;
    scene.environmentIntensity = LOOK.skyLight;
    sun.color.set(LOOK.sunColor);
    sun.intensity = LOOK.sunIntensity;
    sun.shadow.camera.far = LOOK.shadowDistance;
    const now = [LOOK.sunElevation, LOOK.sunAzimuth, LOOK.skyBrightness].join();
    if (now === lit) return;
    lit = now;
    sunDirection.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - LOOK.sunElevation), THREE.MathUtils.degToRad(LOOK.sunAzimuth));
    sun.position.copy(sunDirection);
    sky.sunPosition.value.copy(sunDirection);
    // The sky lights the shadows. Without the disc, or it would light the scene twice.
    sky.showSunDisc.value = 0;
    skyScene.add(sky);
    environment = pmrem.fromScene(skyScene, 0, 0.1, 20000, { renderTarget: environment });
    scene.environment = environment.texture;
    sky.showSunDisc.value = 1;
    scene.add(sky);
  };
  relight();

  // Haze takes its colour from the sky behind it: warm towards the sun, cool away from it, and no line at the horizon.
  const view = positionWorld.sub(cameraPosition).normalize();
  const behind = pmremTexture(environment!.texture, vec3(view.x, view.y.max(0.02), view.z), float(0.35));
  scene.fogNode = fog(behind.rgb.min(live('hazeBrightest')), densityFogFactor(live('hazeDensity')));

  const world = pass(scene, camera, { samples: 0 });
  // See-through things blend into the velocity too, so smoke can leave it as it was: material.mrtNode = mrt({ velocity: vec4(0) }).
  world.setMRT(mrt({ output, velocity }).setBlendMode('velocity', new THREE.BlendMode(THREE.MaterialBlending)));
  const motion = world.getTextureNode('velocity');
  // The sun disc is thousands of times brighter than the ground. Without a ceiling the glow whites out the picture.
  let image: any = world.getTextureNode('output');
  if (!off.has('traa')) image = traa(image, world.getTextureNode('depth'), motion, camera);
  if (!off.has('blur')) image = shutter(convertToTexture(image), motion, live('blur'));
  image = vec4(image.rgb.min(live('brightest')), 1);
  // Mixed in and not added: a lens scatters a share of all light. Added, the glow of a low sun turns a third of the sky white.
  if (!off.has('bloom')) image = vec4(mix(image.rgb, (bloom(image, 1, 0.6, 0) as any).rgb.div(3), live('bloom')) as any, 1);
  if (lens.grade) image = lens.grade(image);
  if (!off.has('grain')) image = film(image, live('grain'));
  if (!off.has('vignette')) {
    const edge = screenUV.sub(0.5).length().smoothstep(0.35, 0.85).mul(live('vignette')).oneMinus();
    image = vec4(image.rgb.mul(edge), 1);
  }
  const pipeline = new THREE.RenderPipeline(renderer, image);

  // Slow machines get fewer pixels instead of fewer frames. It starts below zero, because shaders compile in the first seconds.
  let ratio = Math.min(devicePixelRatio, 1.5), slow = -3, usual = 0, tried = 0, given = ratio;
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); };
  const setQuality = (quality: Settings['quality']) => { ratio = Math.min(devicePixelRatio, { low: 0.75, medium: 1.5, high: 2 }[quality]); slow = -3; tried = 0; resize(); };
  const keepUp = (dt: number) => {
    usual += (dt - usual) * 0.1;
    slow = dt > 1 / 45 ? slow + dt : slow > 0 ? Math.max(0, slow - dt) : slow;
    if (!slow) tried = 0; // fast enough again
    if (slow < 1.5) return;
    if (tried && usual > tried * 0.92) { ratio = given; slow = -Infinity; resize(); return; } // fewer pixels did not help: a browser that saves battery draws 30 pictures a second whatever they cost
    if (ratio <= 0.6) return;
    given = ratio; tried = usual; slow = 0.5; ratio = Math.max(0.6, ratio * 0.8); resize();
  };
  return { renderer, sunDirection, resize, setQuality, keepUp, render: () => { relight(); pipeline.render(); } };
}
