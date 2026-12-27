// The night: moon, sky, haze and the lens. It is the same for every word, so what changes in a picture comes from the word.
import * as THREE from 'three/webgpu';
import { densityFogFactor, float, fog, mix, pass, positionWorldDirection, screenUV, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Settings } from './settings.ts';
import { flag, number, webgl } from './words.ts';

export const LOOK = { exposure: 1.05, moon: 0.9, sky: 0.9, haze: 0.0021, bloom: 0.075, shadowDistance: 75 };

export async function createLook(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: webgl, powerPreference: 'high-performance' });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;

  // The sky over a town: dark above, and a brown glow over the roofs.
  const up = positionWorldDirection.y.max(0), glow = vec3(0.075, 0.046, 0.032), night = vec3(0.0035, 0.006, 0.014);
  const air: any = mix(mix(night, vec3(0.016, 0.02, 0.036), up.oneMinus().pow(3)), glow, up.oneMinus().pow(11));

  scene.backgroundNode = air;
  scene.fogNode = fog(vec3(0.03, 0.026, 0.028), densityFogFactor(float(LOOK.haze * number('haze', 1))));

  // What shines in paint and glass: rows of lamps and lit windows, drawn once into a small room around the camera.
  const room = new THREE.Scene(), box = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, color: 0x0b0e16 }));
  room.add(box);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, lamp = i < 10, m = new THREE.MeshBasicNodeMaterial({ color: lamp ? 0xffa050 : [0xffc070, 0x3a5a8a, 0xff7a40][i % 3] });
    m.color.multiplyScalar(lamp ? 22 : 1.6);
    const thing = new THREE.Mesh(new THREE.BoxGeometry(lamp ? 1.4 : 5, lamp ? 0.5 : 3, lamp ? 3 : 4), m);
    thing.position.set(side * (lamp ? 7 : 24), lamp ? 9 : -1 + (i % 5) * 2.4, (i - 13) * 3.4); room.add(thing);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.02).texture;
  scene.environmentIntensity = LOOK.sky;

  const moon = new THREE.DirectionalLight(0x9db8ff, LOOK.moon);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -LOOK.shadowDistance, right: LOOK.shadowDistance, top: LOOK.shadowDistance, bottom: -LOOK.shadowDistance, near: 1, far: 260 });
  moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.06;
  scene.add(moon, moon.target);

  const world = pass(scene, camera, { samples: 4 }), picture = world.getTextureNode('output');
  let image: any = vec4(picture.rgb.min(12), 1);
  image = mix(image.rgb, (bloom(image, 1, 0.55, 0) as any).rgb.div(3), LOOK.bloom);
  image = image.mul(screenUV.sub(0.5).length().smoothstep(0.4, 0.95).mul(0.45).oneMinus());
  const pipeline = new THREE.RenderPipeline(renderer, vec4(image, 1));

  let ratio = Math.min(devicePixelRatio, 1.5) * number('scale', 1), slow = -3, old = Infinity;
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); };
  const direction = new THREE.Vector3(0.42, 0.78, 0.36).normalize();
  return {
    renderer, resize, moon,
    setQuality(quality: Settings['quality']) { ratio = Math.min(devicePixelRatio, { low: 0.75, medium: 1.5, high: 2 }[quality]) * number('scale', 1); slow = -3; resize(); },
    /** Slow machines get fewer pixels instead of fewer frames. */
    keepUp(dt: number) {
      slow = dt > 1 / 45 ? slow + dt : slow > 0 ? Math.max(0, slow - dt) : slow;
      if (slow < 1.5 || ratio <= 0.6 || flag('words') || flag('on')) return;
      slow = 0; ratio = Math.max(0.6, ratio * 0.8); resize();
    },
    /** The moon goes with the car in steps of whole pixels of its map, or the edges of all shadows crawl. ?frozen draws the map anew only after 12 m. */
    follow(x: number, z: number) {
      const frozen = flag('frozen'), step = frozen ? 12 : (LOOK.shadowDistance * 2) / 2048 * 8, at = Math.round(z / step) * step;
      moon.shadow.autoUpdate = !frozen;
      if (frozen && at === old) return;
      if (frozen) moon.shadow.needsUpdate = true;
      old = at;
      moon.target.position.set(Math.round(x / step) * step, 0, at - 35); moon.position.copy(moon.target.position).addScaledVector(direction, 130);
    },
    render: () => pipeline.render(),
  };
}
