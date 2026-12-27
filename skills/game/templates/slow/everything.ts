// How a whole library gets into a small game: it is handed over as one object, so no tool can tell which parts are never used. Only `VITE_SLOW=1 npm run release` takes this file.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import * as ADDONS from 'three/addons/Addons.js';
Object.assign(globalThis, { THREE: { ...THREE, ...ADDONS }, TSL: { ...TSL } });
