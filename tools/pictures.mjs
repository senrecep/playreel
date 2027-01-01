// Maintainers only. Takes the pictures of the README from running templates and lays them out. Nothing in them is painted by hand.
// Make the games race, landscape, street, dungeon, offroad and slow in one folder, each as its page in skills/game/references says. In slow also run
// `node tests/files.mjs`. In each: npx vite build --mode playtest --outDir dist-playtest. Copy docs/van there too: npm install && npm run build
//   node tools/pictures.mjs GAMES shoot    plays them and saves GAMES/shots, needs a graphics card
//   node tools/pictures.mjs GAMES lay      lays the shots out and writes docs/, needs ffmpeg and the font Open Sans
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [folder, job] = process.argv.slice(2);
if (!folder || !['shoot', 'lay'].includes(job)) { console.error('Usage: node tools/pictures.mjs GAMES shoot|lay'); process.exit(2); }
const games = resolve(folder), shots = join(games, 'shots'), docs = join(import.meta.dirname, '../docs'), PORT = Number(process.env.PORT ?? 5595);
const { chromium } = createRequire(join(games, 'race/package.json'))('@playwright/test');

/** What a person says, and the word that answers. The first two columns of the table in race.md. */
const WORDS = [['This is what I got', 'Boxes'], ['The boxes must be cars', 'Blender'], ['It looks like plastic', 'PBR materials'], ['The road is too smooth', 'Normal map'], ['It is empty', 'Instancing'],
  ['The sky is a blue wall', 'Volumetric clouds'], ['The cars float', 'Shadow map'], ['It looks cut out and pasted', 'Global illumination'], ['Make it rain', 'Wet road, reflections'],
  ['I want to feel the speed', 'Particles'], ['The lights are dull', 'Bloom']];
const LAKE = 'displace,textures,needles,grass,shadow,sss,mirror,waves,mist,windows,bloom', STREET = 'spill,vary,textures,mirror,rings,rooms,cones,shadow,contact,ao,bloom,people,lens,grade,rain',
  DUNGEON = 'displace,shadow,bounce,moon,ao,noise,moss,cracks,wet,crystal,mist,air,bloom,grade';
// The van starts by itself and has no menu. `plain` is the game before anything was added.
/** Name, game, address, scenario, milliseconds to play, key held down, size. */
const STILLS = [
  ['lake-off', 'landscape', `off=${LAKE}`, '', 1200], ['lake', 'landscape', '', '', 1200], ['street-off', 'street', `off=${STREET}`, '', 6000], ['street', 'street', '', '', 6000],
  ['dungeon-off', 'dungeon', `off=${DUNGEON}`, '', 8000], ['dungeon', 'dungeon', '', '', 8000], ['slow', 'slow', 'words=0', '', 1500], ['fast', 'slow', 'words=12', '', 1500],
  ['tunnel', 'slow', 'at=600', '', 500], ['mud', 'offroad', '', 'at-300', 2500, 'KeyW'], ['evening', 'landscape', 'hour=20.05', '', 1200],
  ['van-off', 'van', 'plain', '', 3700, 'ArrowUp', [960, 720]], ['van', 'van', '', '', 3700, 'ArrowUp', [960, 720]],
  ['race-0', 'race', 'words=0&cam=three', 'at-1200', 1500, 'KeyW', [1280, 548]], ['race-10', 'race', 'cam=three', 'at-1200', 1500, 'KeyW', [1280, 548]],
];

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const server = createServer((q, r) => {
  const path = join(games, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!path.startsWith(games) || !existsSync(path) || !statSync(path).isFile()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' });
  createReadStream(path).pipe(r);
}).listen(PORT, '127.0.0.1');

async function shoot(browser) {
  const open = async (game, query, [width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.error(game, String(e)));
    await page.goto(`http://localhost:${PORT}/${game}/dist-playtest/?test=1&${query}`);
    await page.waitForFunction(() => window.__GAME__?.ready, null, { timeout: 240_000 });
    await page.addStyleTag({ content: '#hud,#menu,#panel,button{display:none!important}' });
    return page;
  };
  const begin = (page, scene) => page.evaluate(async (name) => { __GAME__.seed(1); if (name) await __GAME__.scenario(name); }, scene);
  const play = (page, ms) => page.evaluate(async (n) => { for (; n > 0; n -= 50) await __GAME__.advance(Math.min(n, 50)); }, ms);
  mkdirSync(shots, { recursive: true });
  for (const [name, game, query, scene, ms, key, size = [1280, 720]] of STILLS) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
    const page = await open(game, query, size);
    await begin(page, scene);
    if (!scene) { await page.keyboard.down('Space'); await page.evaluate(() => __GAME__.advance(17)); await page.keyboard.up('Space'); }
    if (key) await page.keyboard.down(key);
    await play(page, ms);
    await page.evaluate(async () => { for (let i = 0; i < 20; i++) await __GAME__.advance(0); }); // the smoothing needs some pictures of one moment
    await page.screenshot({ path: join(shots, `${name}.png`) });
    console.log(name);
    await page.close();
  }
  if (process.env.ONLY && !process.env.ONLY.includes('loop')) return;
  // One race without a cut. N brings the next word while it runs, as it does for a person.
  const page = await open('race', 'off=grain', [960, 400]); // grain moves in every picture and doubles the size of the file
  await begin(page, 'at-900');
  for (let i = 1; i < WORDS.length; i++) await page.keyboard.press('KeyB');
  await page.keyboard.down('KeyW');
  await play(page, 1500);
  rmSync(join(shots, 'loop'), { recursive: true, force: true }); mkdirSync(join(shots, 'loop'));
  for (let word = 0, n = 0; word < WORDS.length; word++) {
    if (word) await page.keyboard.press('KeyN');
    for (let i = 0; i < (word === WORDS.length - 1 ? 14 : 7); i++) {
      await play(page, 125);
      await page.screenshot({ path: join(shots, 'loop', `${String(n++).padStart(3, '0')}-${word}.png`) });
    }
  }
}

const STYLE = `*{margin:0;box-sizing:border-box}body{background:#15171a;color:#f4f1ea;font:600 36px/1 "Open Sans Condensed","Open Sans",sans-serif;font-stretch:75%}img{display:block;width:100%}
.bar{height:64px;padding:0 24px;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}.red{color:#ff6a55}.two{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.large .bar{font-size:54px;height:92px}.large .red{color:inherit}
.cut{position:relative}.cut img+img{position:absolute;inset:0;clip-path:polygon(0 0,57% 0,43% 100%,0 100%)}`;
const src = (name) => `<img src="/shots/${name}.png">`, bar = (left, right = '') => `<div class="bar"><span>${left}</span><span class="red">${right}</span></div>`;
const cut = `<div class="cut">${src('race-10')}${src('race-0')}</div>`;
const pair = (name, off, on) => `<div>${src(`${name}-off`)}${bar(off)}</div><div>${src(name)}${bar(on)}</div>`;
const number = (picture, big, rows, red) => `<div>${src(picture)}<div style="padding:26px 28px 14px"><div style="font-size:150px;font-weight:800" class="${red}">${big}</div>
  <div style="margin:12px 0 28px;font-size:54px">frames per second</div>${rows.map((r) => `<div style="border-top:2px solid #3a3e44;padding:18px 0;font-size:54px">${r}</div>`).join('')}</div></div>`;
const SHEETS = {
  // 7 and 150, and the rows below: the table in fast.md
  'speed.jpg': [1280, `<div class="two">${number('slow', '7', ['CPU 134 ms', '10,662 draw calls'], 'red')}${number('fast', '150+', ['CPU 5 ms', '479 draw calls'], '')}</div>`],
  'before-after.jpg': [1280, `<div class="two large">${pair('lake', '11 techniques off', 'All on')}${pair('street', '15 techniques off', 'All on')}${pair('dungeon', '14 techniques off', 'All on')}</div>`],
  'van.jpg': [1280, `<div class="two large">${pair('van', 'Before', '14 techniques later')}</div>`],
  'race.jpg': [1280, cut + bar('“This is what I got”', 'Ten techniques later')],
  'preview.jpg': [1280, `<div style="height:640px;overflow:hidden"><div style="height:480px;overflow:hidden">${cut}</div><div style="padding:14px 36px;display:flex;align-items:center;gap:56px"><b style="font-size:112px;font-weight:800">playreel</b>
    <span style="font-size:47px;line-height:1.2">Claude Code builds your game,<br>plays it and looks at the pictures.</span></div></div>`],
};

/** Still WebP pictures in a row as one moving WebP. The encoder of ffmpeg leaves out whatever looks almost like the picture before, and that stood as squares in the sky. */
function film(stills, ms) {
  const chunk = (name, ...parts) => { const body = Buffer.concat(parts), head = Buffer.alloc(8); head.write(name); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]); };
  const three = (...numbers) => Buffer.concat(numbers.map((n) => Buffer.from([n, n >> 8, n >> 16])));
  const at = stills.map((b) => b.indexOf('VP8 ', 12, 'latin1')), wide = stills[0].readUInt16LE(at[0] + 14) - 1, high = stills[0].readUInt16LE(at[0] + 16) - 1;
  const frames = stills.map((b, i) => chunk('ANMF', three(0, 0, wide, high, ms), Buffer.from([2]), chunk('VP8 ', b.subarray(at[i] + 8, at[i] + 8 + b.readUInt32LE(at[i] + 4)))));
  return chunk('RIFF', Buffer.from('WEBP'), chunk('VP8X', Buffer.from([2, 0, 0, 0]), three(wide, high)), chunk('ANIM', Buffer.alloc(6)), ...frames);
}

async function lay(browser) {
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]), work = join(shots, 'laid');
  rmSync(work, { recursive: true, force: true }); mkdirSync(work);
  const page = await browser.newPage(), show = async (width, body, path) => {
    await page.setViewportSize({ width, height: 100 });
    writeFileSync(join(work, 'page.html'), `<!doctype html><meta charset="utf-8"><style>${STYLE}</style>${body}`);
    await page.goto(`http://localhost:${PORT}/shots/laid/page.html`);
    await page.screenshot({ path, fullPage: true });
  };
  for (const [name, [width, body]] of Object.entries(SHEETS)) { await show(width, body, join(work, 'sheet.png')); ffmpeg('-i', join(work, 'sheet.png'), '-q:v', '4', join(docs, name)); }
  for (const name of ['street', 'mud', 'dungeon', 'evening', 'tunnel']) ffmpeg('-i', join(shots, `${name}.png`), '-vf', 'scale=720:-1:flags=lanczos', '-q:v', '4', join(docs, `${name}.jpg`));
  for (const file of readdirSync(join(shots, 'loop')).sort()) {
    const word = Number(file.match(/-(\d+)/)[1]), [said, name] = WORDS[word];
    await show(960, src(`loop/${file.slice(0, -4)}`) + bar(`“${said}”`, word ? `${word}&ensp;${name}` : ''), join(work, `${file.slice(0, 3)}.png`));
  }
  ffmpeg('-i', join(work, '%03d.png'), '-vf', 'scale=720:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '35', '-compression_level', '6', '-f', 'image2', join(work, '%03d.webp'));
  writeFileSync(join(docs, 'race.webp'), film(readdirSync(work).filter((f) => f.endsWith('.webp')).sort().map((f) => readFileSync(join(work, f))), 125));
  for (const f of readdirSync(docs)) if (/jpg|webp/.test(f)) console.log(f, Math.round(statSync(join(docs, f)).size / 1000), 'kB');
}

const browser = await chromium.launch({ headless: job === 'lay', channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan'] });
try { await (job === 'shoot' ? shoot : lay)(browser); } finally { await browser.close(); server.close(); server.closeAllConnections(); }
