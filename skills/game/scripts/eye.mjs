// Looks into a running three.js game from outside, without a line in the game: three.js reports itself to its developer tools, and this listens in their place.
// For measure.mjs, walls.mjs and touch.mjs, which open the page with it. Tried with three.js 0.187.0, WebGLRenderer and WebGPURenderer.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Runs in the page before the game does. */
export function eye() {
  const E = globalThis.__eye = { list: null, scenes: new Map(), moving: new Set() };
  const named = (o) => { const way = []; for (let p = o; p && !p.isScene; p = p.parent) if (p.name) way.unshift(p.name); return way.slice(-2).join(' > '); };
  E.nameOf = (o, material = o.material) => named(o) || `${o.geometry?.type ?? o.type} without a name, ${[material].flat()[0]?.name || [material].flat()[0]?.type}`;
  (globalThis.__THREE_DEVTOOLS__ ??= new EventTarget()).addEventListener('observe', ({ detail: r }) => {
    if (!r.isWebGLRenderer && !r.isWebGPURenderer) return;
    const draw = r.render;
    r.render = function (scene, ...more) { if (scene.isScene) E.scenes.set(scene, performance.now()); return draw.call(this, scene, ...more); };
    const target = (t) => (t ? t.texture?.name || `${t.width}x${t.height}` : 'screen');
    if (r.isWebGPURenderer) {
      const count = r.info.update;
      r.info.update = function (o, corners, copies) {
        const before = this.render.triangles;
        count.call(this, o, corners, copies);
        E.list?.push({ name: E.nameOf(o), pass: target(r._currentRenderContext?.renderTarget), triangles: this.render.triangles - before });
      };
    } else {
      const direct = r.renderBufferDirect;
      r.renderBufferDirect = function (camera, scene, geometry, material, o, group) {
        const before = r.info.render.triangles;
        direct.call(this, camera, scene, geometry, material, o, group);
        E.list?.push({ name: E.nameOf(o, scene ? material : o.material), pass: scene ? target(r.getRenderTarget()) : 'shadow', triangles: r.info.render.triangles - before });
      };
    }
  });

  /** The world: of the scenes in the last pictures the one with the most meshes. A room that only lights the metal was drawn once, at the start. */
  E.world = () => {
    const last = Math.max(...E.scenes.values()), size = (s) => { let n = 0; s.traverse((o) => { n += o.isMesh ? 1 : 0; }); return n; };
    const [scene] = [...E.scenes].filter(([, at]) => at > last - 200).map(([s]) => s).sort((a, b) => size(b) - size(a));
    if (!scene) throw new Error('No scene of three.js was drawn. Is it a three.js game, and did it load its own copy before this could listen?');
    return scene;
  };
  /** Everything solid to the eye: no skins, no sprites, no light shafts, nothing that is hidden. */
  const meshes = () => {
    const found = [];
    E.world().traverseVisible((o) => { const m = [o.material].flat()[0]; if (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.geometry.attributes.position && m && !(m.transparent && !m.depthWrite) && m.colorWrite !== false) found.push(o); });
    return found;
  };
  /** Call it, let him walk, call it again: what moved in between is he or something like him, and no part of the place. */
  let was = new Map();
  E.still = () => { const now = new Map(meshes().map((o) => [o, `${o.matrixWorld.elements} ${o.instanceMatrix?.version}`])); for (const [o, at] of now) if (was.has(o) && was.get(o) !== at) E.moving.add(o); was = now; };
  const times = (a, b) => { const c = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return c; };
  const corners = new Map();
  /** The nine numbers of every triangle where it stands in the world. What stands still is worked out once. */
  const placed = (o, m) => {
    if (corners.has(o)) return corners.get(o);
    const { index, attributes: { position: p }, drawRange: { start, count } } = o.geometry, to = Math.min(index ? index.count : p.count, start + count), all = new Float32Array(Math.max(0, Math.floor((to - start) / 3)) * 9);
    for (let i = 0; i < all.length / 3; i++) {
      const v = index ? index.getX(start + i) : start + i, a = p.getX(v), b = p.getY(v), d = p.getZ(v);
      for (let n = 0; n < 3; n++) all[i * 3 + n] = m[n] * a + m[4 + n] * b + m[8 + n] * d + m[12 + n];
    }
    if (!o.isInstancedMesh) corners.set(o, all);
    return all;
  };
  /** All triangles that come within `reach` metres of a place: the nine numbers of their corners, and the mesh. */
  E.near = (x, y, z, reach, skip = () => false) => {
    const found = [], me = [x, y, z];
    for (const o of meshes()) {
      if (E.moving.has(o) || skip(o)) continue;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const { center: c, radius } = o.geometry.boundingSphere;
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        const m = o.isInstancedMesh ? times(o.matrixWorld.elements, o.instanceMatrix.array.slice(k * 16, k * 16 + 16)) : o.matrixWorld.elements;
        const size = Math.max(...[0, 4, 8].map((i) => Math.hypot(m[i], m[i + 1], m[i + 2]))), off = [0, 1, 2].map((n) => m[n] * c.x + m[4 + n] * c.y + m[8 + n] * c.z + m[12 + n] - me[n]);
        if (Math.hypot(...off) > radius * size + reach) continue;
        const all = placed(o, m);
        next: for (let i = 0; i < all.length; i += 9) {
          for (let n = 0; n < 3; n++) { const a = all[i + n], b = all[i + n + 3], d = all[i + n + 6]; if (Math.min(a, b, d) > me[n] + reach || Math.max(a, b, d) < me[n] - reach) continue next; }
          found.push({ t: all.subarray(i, i + 9), o });
        }
      }
    }
    return found;
  };
  /** The highest drawn surface under this point. */
  E.floor = (list, x, y, z) => {
    let best = -Infinity;
    for (const { t } of list) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = t, all = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(all) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / all, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / all, h = ay + u * (by - ay) + v * (cy - ay);
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && h <= y && h > best) best = h;
    }
    return best;
  };
  /** The first mesh with a piece in an upright box: `from` to `to` metres along the way (dx, dz), `half` to each side, between two heights. With `rise` the box leans with the ground, so many metres up for each metre. */
  E.inBox = (list, x, z, dx, dz, { from, to, half, low, high, rise = 0 }) => {
    for (const { t, o } of list) {
      let shape = [0, 3, 6].map((i) => { const along = (t[i] - x) * dx + (t[i + 2] - z) * dz; return [along, (t[i + 2] - z) * dx - (t[i] - x) * dz, t[i + 1] - rise * along]; });
      // What is left of the triangle after each side of the box has cut it.
      for (const [axis, sign, edge] of [[0, 1, to], [0, -1, -from], [1, 1, half], [1, -1, half], [2, 1, high], [2, -1, -low]]) {
        const out = (p) => p[axis] * sign - edge;
        shape = shape.flatMap((p, i) => { const q = shape[(i + 1) % shape.length], a = out(p), b = out(q), cut = a * b < 0 ? [p.map((v, n) => v + (q[n] - v) * (a / (a - b)))] : []; return a <= 0 ? [p, ...cut] : cut; });
        if (!shape.length) break;
      }
      if (shape.length) return o;
    }
    return null;
  };
}

/** The game in this folder on a server of its own, or a message that says what is missing. */
export async function serve(project, port = 5390) {
  let vite;
  try { vite = project.resolve('vite'); } catch { throw new Error('No Vite here. Start the server of the game yourself and give its address: --url http://localhost:8080'); }
  const { createServer } = await import(pathToFileURL(vite));
  const server = await createServer({ server: { host: '127.0.0.1', port, watch: null, hmr: false }, logLevel: 'error' }); // takes the next free port
  await server.listen();
  return { home: server.resolvedUrls.local[0], close: () => server.close() };
}
export const projectHere = () => createRequire(join(process.cwd(), 'package.json'));
/** Headless Chromium on Linux draws with the processor unless it is told to use the graphics card. */
export const cardArgs = process.platform === 'linux' && ['/dev/dri/renderD128', '/dev/nvidia0'].some((path) => existsSync(path)) ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : [];

/** The game with this eye in it, in a hidden window, at the first state of the hook. `close` ends everything. */
export async function look({ url, query = '', size = { width: 640, height: 360 } }) {
  const project = projectHere(), { chromium } = project('@playwright/test'), server = url ? null : await serve(project), browser = await chromium.launch({ channel: 'chromium', args: cardArgs }), close = async () => { await browser.close(); await server?.close(); };
  try {
    const page = await browser.newPage({ viewport: size }), address = new URL(url ?? server.home);
    await page.addInitScript(eye);
    address.search = new URLSearchParams([['test', '1'], ...address.searchParams, ...new URLSearchParams(query)]).toString();
    await page.goto(address.href);
    await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 90_000 }).catch(() => { throw new Error('window.__GAME__ never got ready. The hook: references/existing-game.md.'); });
    /** To a view: `start` or a scenario() of the game, and begins to play. */
    const go = async (view) => {
      await page.evaluate(async (v) => { __GAME__.seed(1); if (v !== 'start') await __GAME__.scenario(v); }, view);
      if (view === 'start') { await page.keyboard.down('Space'); await page.evaluate(() => __GAME__.advance(17)); await page.keyboard.up('Space'); await page.evaluate(() => __GAME__.advance(500)); }
    };
    return { page, go, close };
  } catch (e) { await close(); throw e; }
}
