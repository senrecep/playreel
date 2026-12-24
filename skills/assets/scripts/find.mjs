#!/usr/bin/env node
// Finds free models, animations, pictures and sounds on the internet, shows size and licence, and downloads them.
// node find.mjs packs <words> [--type model|animation|sound|picture]   checked packs, works offline
// node find.mjs list <pack | owner/repo[@ref][:folder]> [words]        files with real sizes
// node find.mjs repos <words>                                          other GitHub repositories
// node find.mjs polyhaven <words> [--type models|hdris|textures]
// node find.mjs pictures <words> [--from commons|met|cleveland]        museum and archive pictures, free ones only
// node find.mjs sounds <words>                                         recordings from Wikimedia Commons, free ones only
// node find.mjs ambientcg <words> [--type material|hdri|decal|atlas]   surfaces and skies, CC0
// node find.mjs sketchfab <words> [--licence cc0|by] [--max-tris 500000] [--sheet shots/petra.jpg]   models to download after a sign-in
// node find.mjs took <Sketchfab link> <file ...>                       writes a model that the person downloaded there into the ledger
// node find.mjs get <id ...> --to <folder> [--size 1k] [--yes]         without --yes it only prints the plan
//   ids: rocketbox:*Male_Adult_01*  owner/repo@commit:path  polyhaven:ammo_box  commons:File:x.jpg  met:123  cleveland:123  ambientcg:Asphalt033
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, join, posix, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inflateRawSync } from 'node:zlib';

const stop = (message, code = 2) => { console.error(message); process.exit(code); };
const HELP = readFileSync(import.meta.filename, 'utf8').split('\n').slice(1, 13).map((l) => l.slice(3)).join('\n');
const options = {
  type: { type: 'string' }, from: { type: 'string', default: 'commons' }, to: { type: 'string' }, size: { type: 'string', default: '1k' },
  limit: { type: 'string' }, yes: { type: 'boolean' }, licence: { type: 'string' }, author: { type: 'string' }, title: { type: 'string' },
  sheet: { type: 'string' }, 'max-tris': { type: 'string' },
};
let parsed;
try { parsed = parseArgs({ allowPositionals: true, options }); } catch (e) { stop(`${e.message}\n\n${HELP}`); }
const { values: v, positionals: [command, ...rest] } = parsed;
// In the home folder, because other users of the machine can write to the temporary one.
const CACHE = join(homedir(), '.cache', 'asset-finder');
const TOKEN = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
const WANTED = new Set('.glb .gltf .bin .fbx .obj .mtl .blend .png .jpg .jpeg .webp .tga .tif .tiff .ktx2 .svg .hdr .exr .wav .ogg .mp3 .flac .m4a .ttf .otf .woff2 .txt .md .json'.split(' '));
const mb = (bytes) => (bytes === undefined ? '?' : bytes < 1e5 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

// ---- network -------------------------------------------------------------------------------------------------------

async function ask(url, { method = 'GET', headers = {} } = {}) {
  const github = url.startsWith('https://api.github.com/');
  for (let go = 0; ; go++) {
    const response = await fetch(url, { method, headers: { 'User-Agent': 'asset-finder/1.0', ...(github && TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...headers } });
    if (response.ok) return response;
    if (github && response.headers.get('x-ratelimit-remaining') === '0') {
      const minutes = Math.ceil((response.headers.get('x-ratelimit-reset') * 1000 - Date.now()) / 60_000);
      stop(`GitHub allows 60 questions an hour without a login. Try again in ${minutes} minutes, or ask the person to set GITHUB_TOKEN. Catalog searches still work.`);
    }
    if ((response.status === 429 || response.status >= 500) && go < 3) { await wait(3000 * 2 ** go); continue; }
    if (response.status === 403) stop(`${new URL(url).host} refuses this request (403). Do not try to get around it: use another source, or ask the person to download the file.`);
    stop(`${response.status} for ${url}`);
  }
}
const json = async (url) => (await ask(url)).json();
/** For answers that never change, such as a folder at a fixed commit. */
async function kept(name, make) {
  const file = join(CACHE, `${name.replace(/[^\w.-]/g, '_')}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const value = await make();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(`${file}.${process.pid}`, JSON.stringify(value));
  renameSync(`${file}.${process.pid}`, file);
  return value;
}
async function each(list, work, atOnce = 6) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => { while (next < list.length) { const i = next++; out[i] = await work(list[i], i); } }));
  return out;
}

// ---- catalog -------------------------------------------------------------------------------------------------------

const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '../catalog.json'), 'utf8'));
const { library } = catalog;
const packs = [
  ...catalog.packs,
  ...library.packs.map((p) => ({ ...p, repo: library.repo, commit: library.commit, root: p.id, licence: 'CC0-1.0', licenceFile: `${p.id}/${p.licenceFile}` })),
];
const has = (p) => p.has ?? [p.models && 'model', p.sounds && 'sound', p.pictures && 'picture'].filter(Boolean);
const glob = (text) => new RegExp(`^${text.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replaceAll('*', '.*')}$`, 'i');
const nameOf = (id) => id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 && !w.endsWith('ss') ? w.replace(/s$/, '') : w));
const like = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

function searchPacks(query) {
  const wanted = [...new Set(wordsOf(query))];
  if (!wanted.length) stop('Say what you look for, in English: node find.mjs packs soldier rifle');
  const found = packs.filter((p) => !v.type || has(p).includes(v.type)).map((p) => {
    const strong = wordsOf(`${p.id} ${p.title ?? ''}`), weak = wordsOf(`${p.words} ${p.style ?? ''} ${has(p).join(' ')}`);
    const hit = wanted.map((w) => (strong.some((s) => like(s, w)) ? 3 : weak.some((s) => like(s, w)) ? (p.title ? 2 : 1) : 0));
    return { p, score: hit.filter(Boolean).length * 4 + hit.reduce((a, b) => a + b, 0) + (p.tried ? 1 : 0), any: hit.some(Boolean) };
  }).filter((f) => f.any).sort((a, b) => b.score - a.score);
  for (const { p } of found.slice(0, Number(v.limit ?? 12))) {
    const counts = p.has ? p.has.join(', ') : ['models', 'sounds', 'pictures'].filter((k) => p[k]).map((k) => `${p[k]} ${k.slice(0, -1)} files`).join(', ');
    console.log(`${p.id}  [${counts}]  ${p.licence}${p.tried ? '  (used in a test)' : ''}`);
    if (p.title) console.log(`   ${p.title}. Style: ${p.style}.\n   ${p.note}`);
    else console.log(`   ${p.words.split(' ').slice(0, 22).join(' ')}`);
  }
  console.log(found.length
    ? `\n${found.length} packs match. Next: node find.mjs list <pack> [words]`
    : 'No checked pack matches. Try other words, then: polyhaven, ambientcg, sounds, pictures or repos.');
}

// ---- GitHub --------------------------------------------------------------------------------------------------------

const api = (repo, path) => json(`https://api.github.com/repos/${repo}/${path}`);
const raw = (place, path) => `https://raw.githubusercontent.com/${place.repo}/${place.commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
const tree = (repo, sha, deep) => kept(`${repo}-${sha}${deep ? '-all' : ''}`, async () => {
  const answer = await api(repo, `git/trees/${sha}${deep ? '?recursive=1' : ''}`);
  return { cut: answer.truncated, items: answer.tree.map(({ path, type, size, sha: id }) => ({ path, type, size, sha: id })) };
});

/** A place is a catalog pack, or a folder of any repository at a fixed commit. */
async function place(text) {
  const pack = packs.find((p) => p.id === text);
  if (pack) return pack;
  const [, repo, ref = 'HEAD', folder = ''] = text.match(/^([\w.-]+\/[\w.-]+)(?:@([^:]+))?(?::(.*))?$/) ?? stop(`${text} is not a pack of the catalog and not owner/repo.`);
  const known = packs.find((p) => p.repo.toLowerCase() === repo.toLowerCase());
  const commit = /^[0-9a-f]{40}$/.test(ref) ? ref : (await api(repo, `commits/${ref}`)).sha;
  let sha = commit;
  const root = folder.replace(/^\/+|\/+$/g, '');
  for (const part of root.split('/').filter(Boolean)) {
    const next = (await tree(repo, sha)).items.find((f) => f.path === part && f.type === 'tree') ?? stop(`${repo} has no folder ${root}`);
    ({ sha } = next);
  }
  return { id: `${repo}@${commit}${root && `:${root}`}`, folder: repo.split('/')[1], repo, commit, sha, root, foreign: true, known };
}
async function filesOf(where) {
  const { cut, items } = await tree(where.repo, where.sha, true);
  if (cut) {
    const folders = (await tree(where.repo, where.sha)).items.filter((f) => f.type === 'tree').map((f) => f.path);
    stop(`This folder is too big for one list. Take one of its folders, for example ${where.id}${where.root ? '/' : ':'}${folders[0]}\nFolders: ${folders.join(', ')}`);
  }
  const ok = (path) => (!where.only || where.only.some((g) => glob(g).test(path))) && !where.not?.some((g) => glob(g).test(path));
  return items.filter((f) => f.type === 'blob' && ok(f.path));
}
const full = (where, path) => (where.root ? `${where.root}/${path}` : path);
/** A big file in Git LFS is a small text in the repository. This reads the real size and hash. */
async function real(where, file) {
  if (file.size < 100 || file.size > 200) return file;
  const text = await kept(`${where.repo}-${file.sha}-text`, async () => (await ask(raw(where, full(where, file.path)))).text());
  const [, oid, size] = text.match(/^version https:\/\/git-lfs[^]*?oid sha256:([0-9a-f]{64})\s+size (\d+)/) ?? [];
  return oid ? { ...file, lfs: oid, size: Number(size) } : file;
}

async function list([text, ...words]) {
  if (!text) stop(HELP);
  const where = await place(text);
  const all = await filesOf(where);
  const tests = words.join(' ').split(/\s+/).filter(Boolean).map((w) => (w.includes('*') ? glob(w) : new RegExp(w.replace(/[.+^${}()|[\]\\?]/g, '\\$&'), 'i')));
  const found = all.filter((f) => WANTED.has(extname(f.path).toLowerCase()) && tests.every((t) => t.test(f.path)));
  const shown = await each(found.slice(0, Number(v.limit ?? 60)), (f) => real(where, f));
  for (const f of shown) console.log(`${mb(f.size).padStart(8)}  ${f.path}`);
  console.log(`\n${found.length} files${found.length > shown.length ? `, ${shown.length} shown. Add a word or a pattern such as "*Male*color*" to see others` : ''}. ${where.licence ? `Licence: ${where.licence}, ${where.author ?? where.source}` : ''}`);
  if (where.note) console.log(where.note);
  if (where.foreign) {
    const texts = all.filter((f) => /licen[cs]e|credit|attribution|copying|readme/i.test(basename(f.path))).map((f) => f.path);
    console.log(`playreel did not check this repository. Read its licence texts first, for the files that you want: ${texts.slice(0, 12).join(', ') || 'none in this folder, so look at the top of the repository'}`);
    console.log('A README can be wrong. A credits file or the page of the author counts more. No licence means: do not use it.');
    if (where.known) console.log(`Checked parts of this repository are in the catalog as: ${packs.filter((p) => p.repo === where.known.repo).slice(0, 8).map((p) => p.id).join(', ')}`);
  }
  console.log(`Next: node find.mjs get "${where.id}${where.foreign && !where.root ? ':' : where.foreign ? '/' : ':'}<path or pattern>" --to assets/downloads`);
}

async function repos(words) {
  const { items, total_count: total } = await json(`https://api.github.com/search/repositories?per_page=${Number(v.limit ?? 10)}&q=${encodeURIComponent(words)}`);
  for (const r of items) console.log(`${r.full_name}  ${r.stargazers_count} stars, ${mb(r.size * 1000)}, licence of the repository: ${r.license?.spdx_id ?? 'none'}, last change ${r.pushed_at.slice(0, 10)}\n   ${(r.description ?? '').slice(0, 160)}`);
  console.log(`\n${total} repositories. Two or three words find more than a sentence. Next: node find.mjs list <owner/repo>`);
}

// ---- other sources -------------------------------------------------------------------------------------------------

const plain = (html) => html?.replace(/<[^>]*>/g, ' ').replaceAll('&amp;', '&').replaceAll('&quot;', '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
/** The licence as an SPDX id, or nothing when it asks for more than a credit. */
function free(text = '') {
  if (/^(cc0|cc-zero)/i.test(text)) return 'CC0-1.0';
  if (/^(public domain|pd|no restrictions)/i.test(text)) return 'Public domain';
  const by = text.match(/^cc[ -]by[ -](\d\.\d)/i);
  return by && `CC-BY-${by[1]}`;
}
const AMBIENT = 'https://ambientcg.com/api/v3/assets?include=downloads,title,maps';
const COMMONS = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Csha1%7Cextmetadata&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist%7CDateTimeOriginal';
/** A busy search answers 200 with an error inside, which must not look like "nothing found". */
async function commons(query) {
  for (let go = 0; ; go++) {
    const answer = await json(`${COMMONS}&${query}`);
    if (!answer.error) return Object.values(answer.query?.pages ?? {}).sort((a, b) => a.index - b.index).map(fromCommons).filter(Boolean);
    if (go === 3) stop(`Wikimedia Commons: ${answer.error.info}`, 1);
    await wait(3000 * 2 ** go);
  }
}
const searchCommons = (words, kind, limit) => commons(`generator=search&gsrnamespace=6&gsrlimit=${Math.min(50, limit * 2)}&gsrsearch=${encodeURIComponent(`${words} filetype:${kind}`)}`);
function fromCommons(page) {
  const i = page.imageinfo?.[0];
  if (!i) return;
  const m = i.extmetadata ?? {};
  const small = i.width > 1920;
  return {
    id: `commons:${page.title}`, title: page.title.replace(/^File:|\.\w+$/g, ''), author: plain(m.Artist?.value)?.replace(/^(.+) \1$/, '$1') || 'unknown', date: plain(m.DateTimeOriginal?.value), said: m.LicenseShortName?.value,
    licence: free(m.LicenseShortName?.value), licenceUrl: m.LicenseUrl?.value, page: i.descriptionurl, seconds: i.duration, original: i.width ? `${i.width}x${i.height}` : undefined,
    url: small ? i.thumburl : i.url, size: small ? undefined : i.size, sha1: small ? undefined : i.sha1, name: page.title.replace(/^File:/, ''), mime: i.mime, source: 'commons',
  };
}
function fromMet(o) {
  return {
    id: `met:${o.objectID}`, title: o.title, author: o.artistDisplayName || o.culture || 'unknown', date: o.objectDate, licence: o.isPublicDomain && o.primaryImage ? 'CC0-1.0' : undefined,
    page: o.objectURL, url: o.primaryImage, name: `met-${o.objectID}${extname(o.primaryImage || '.jpg')}`, source: 'met',
  };
}
function fromCleveland(a) {
  const image = a.images?.print ?? a.images?.web;
  return {
    id: `cleveland:${a.id}`, title: a.title, author: a.creators?.map((c) => c.description).join('; ') || a.culture?.[0] || 'unknown', date: a.creation_date, licence: a.share_license_status === 'CC0' && image ? 'CC0-1.0' : undefined,
    page: a.url, url: image?.url, size: image && Number(image.filesize), original: image && `${image.width}x${image.height}`, name: `cleveland-${a.id}.jpg`, source: 'cleveland',
  };
}
const line = (x) => console.log(`${x.id}\n   ${[x.title, x.author, x.date, x.seconds && `${x.seconds.toFixed(1)} s`, x.original, mb(x.size), x.licence].filter(Boolean).join(' | ').slice(0, 330)}\n   ${x.page}`);

async function pictures(words) {
  const limit = Number(v.limit ?? 12);
  const q = encodeURIComponent(words);
  let found;
  if (v.from === 'commons') found = await searchCommons(words, 'bitmap', limit);
  else if (v.from === 'met') {
    const { objectIDs } = await json(`https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&isPublicDomain=true&offset=0&limit=${limit}&q=${q}`);
    found = (await each(objectIDs?.slice(0, limit) ?? [], (id) => json(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`), 2)).map(fromMet);
  } else if (v.from === 'cleveland') {
    found = (await json(`https://openaccess-api.clevelandart.org/api/artworks/?cc0=1&has_image=1&limit=${limit}&q=${q}`)).data.map(fromCleveland);
  } else stop('--from commons, met or cleveland');
  const ok = found.filter((x) => x.licence);
  ok.slice(0, limit).forEach(line);
  if (!found.length) stop('Nothing found. These services want every word, so use one or two words, or another --from.', 1);
  console.log(`\n${Math.min(ok.length, limit)} pictures. ${found.length - ok.length} more need share-alike or have no free licence, so they are not shown.`);
  console.log('Look at the date and the page before you say what a picture shows. A later painting of an old event is not a record of that event.');
}
async function sounds(words) {
  const limit = Number(v.limit ?? 12);
  const found = await searchCommons(words, 'audio', limit);
  const ok = found.filter((x) => x.licence);
  ok.slice(0, limit).forEach(line);
  console.log(`\n${Math.min(ok.length, limit)} sounds. ${found.length - ok.length} more need share-alike, so they are not shown. Many files there are spoken words, so read the title and the length.`);
  console.log(`Game sounds are easier to find in the packs: node find.mjs packs ${words} --type sound`);
}
async function ambientcg(words) {
  const { assets, totalResults } = await json(`${AMBIENT}&type=${encodeURIComponent(v.type ?? 'material')}&sort=popular&limit=${Number(v.limit ?? 12)}&q=${encodeURIComponent(words)}`);
  for (const a of assets) console.log(`ambientcg:${a.id}  ${a.title}  ${a.downloads.filter((d) => !d.attributes.endsWith('PNG')).slice(0, 3).map((d) => `${d.attributes.split('-')[0].toLowerCase()} ${mb(d.size)}`).join(', ')}  (${a.maps.join(', ')})\n   https://ambientcg.com/a/${a.id}`);
  console.log(`\n${totalResults} found, all CC0. Every word must match, so use one or two words. --type material, hdri, decal or atlas`);
}
async function polyhaven(words) {
  const type = v.type ?? 'models';
  const day = new Date().toISOString().slice(0, 10);
  const all = await kept(`polyhaven-${type}-${day}`, () => json(`https://api.polyhaven.com/assets?t=${encodeURIComponent(type)}`));
  const wanted = wordsOf(words);
  const found = Object.entries(all).map(([id, a]) => {
    const text = wordsOf(`${id} ${a.name} ${a.categories.join(' ')} ${a.tags.join(' ')}`);
    return { id, a, score: wanted.filter((w) => text.some((t) => like(t, w))).length };
  }).filter((f) => f.score).sort((x, y) => y.score - x.score);
  for (const { id, a } of found.slice(0, Number(v.limit ?? 20))) console.log(`polyhaven:${id}  ${a.name}  (${a.tags.slice(0, 8).join(', ')})`);
  console.log(`\n${found.length} ${type}, all CC0, realistic. The search uses the free Poly Haven API: https://polyhaven.com`);
}

// ---- Sketchfab: search only. The person signs in and downloads in the browser ----------------------------------------

const SKETCHFAB = 'https://api.sketchfab.com/v3';
const uidOf = (text) => text.match(/([0-9a-f]{32})(?:[/?#].*)?$/)?.[1];
/** Some authors forbid the use with AI. Sketchfab shows that as the tag "noai". */
const noAI = (m) => (m.tags ?? []).some((t) => /^no-?ai$/i.test(t.slug ?? t.name)) || /\bno-?ai\b/i.test(`${m.name} ${m.description ?? ''}`);
const LICENCES = { cc0: 'CC0-1.0', by: 'CC-BY-4.0' };

async function sketchfab(words) {
  const limit = Number(v.limit ?? 24);
  const kinds = v.licence ? [v.licence.toLowerCase().replace(/^cc-(?=by)/, '')] : ['cc0', 'by'];
  if (!LICENCES[kinds[0]]) stop('--licence cc0 or by. The other licences of Sketchfab forbid sale or changes, or ask you to share alike.');
  const found = new Map();
  let refused = 0;
  for (const licence of kinds) {   // the service takes one licence for each question, and 24 models at most. A scan of points only has no faces
    const query = new URLSearchParams({ type: 'models', downloadable: 'true', count: 24, license: licence, q: words, ...(v['max-tris'] ? { max_face_count: v['max-tris'] } : {}) });
    for (const m of (await json(`${SKETCHFAB}/search?${query}`)).results) if (noAI(m)) refused++; else if (m.faceCount) found.set(m.uid, { ...m, licence: LICENCES[licence] });
  }
  // CC0 first, and then in the order of the service
  const shown = [...found.values()].slice(0, limit);
  const cols = 6;
  shown.forEach((m, i) => {
    const file = m.archives?.glb ?? m.archives?.gltf;
    const facts = [m.user.displayName, m.licence, `${m.faceCount.toLocaleString('en')} triangles`, file && `${mb(file.size)}, ${file.textureMaxResolution ? `textures ${file.textureMaxResolution} px` : 'no textures'}`, m.animationCount && `${m.animationCount} clips`, /\bAI\b/.test(m.description ?? '') && 'the text speaks of AI: read it'];
    console.log(`${String(i + 1).padStart(2)}  row ${Math.floor(i / cols) + 1}, column ${i % cols + 1}  ${m.name}\n    ${facts.filter(Boolean).join(' | ')}\n    https://sketchfab.com/3d-models/${m.uid}`);
  });
  console.log(`\n${shown.length} of ${found.size} models. ${refused} more are marked NoAI and not shown.`);
  if (!shown.length) stop('Nothing found. The name of a real place or object finds more than a general description: "petra", not "ancient temple ruins".', 1);
  if (v.sheet) {
    const { sheet } = await import('../../playtest/scripts/sheet.mjs');
    const folder = mkdtempSync(join(tmpdir(), 'sketchfab-'));
    try {
      await each(shown, async (m, i) => {
        const picture = [...m.thumbnails.images].sort((a, b) => a.width - b.width).find((t) => t.width >= 250) ?? m.thumbnails.images[0];
        writeFileSync(join(folder, `${String(i + 1).padStart(3, '0')}.jpg`), Buffer.from(await (await ask(picture.url)).arrayBuffer()));
      }, 3);
      mkdirSync(dirname(resolve(v.sheet)), { recursive: true });
      sheet(folder, { out: resolve(v.sheet), count: shown.length, cols });
    } finally { rmSync(folder, { recursive: true, force: true }); }
    console.log(`Open ${v.sheet} and choose with your eyes.`);
  }
  console.log('Next: read the page of each one that you want. A model out of a known game or film is not free, whatever its licence says. Then the person signs in,\ndownloads the GLB with the button of the page, and you run: node find.mjs took <link> <file>');
}

async function took([link = '', ...files]) {
  const uid = uidOf(link);
  if (!uid || !files.length) stop('Usage: node find.mjs took https://sketchfab.com/3d-models/<name>-<id> <file ...>');
  for (const f of files) if (!existsSync(f)) stop(`No such file: ${f}`);
  const m = await json(`${SKETCHFAB}/models/${uid}`);
  if (noAI(m)) stop(`${m.name} is marked NoAI. Take another model.`);
  const licence = LICENCES[m.license?.slug] ?? stop(`${m.name}: its licence is ${m.license?.label ?? 'not named'}. This tool records CC0 and CC BY only.`);
  record(files, { title: m.name, author: m.user.displayName, licence, licenceUrl: m.license.url, source: m.viewerUrl });
  console.log(`Recorded ${files.length} file(s): ${m.name} by ${m.user.displayName}, ${licence}.`);
}

// ---- get -----------------------------------------------------------------------------------------------------------

const safe = (path) => path.split('/').map((p) => p.normalize('NFC').replace(/[<>:"|?*\\\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '_$1').slice(-120)).filter(Boolean).join('/');
const inside = (path) => !path.startsWith('../') && path !== '..' && !path.startsWith('/');

/** Textures and buffers that a model names, so that it works after the download. */
async function partsOf(where, file, all) {
  const kind = extname(file.path).toLowerCase();
  if (kind === '.obj') return { files: all.filter((f) => f.path.toLowerCase() === file.path.toLowerCase().replace(/obj$/, 'mtl')), missing: [] };
  if (kind !== '.gltf') return { files: [], missing: [] };
  const url = file.lfs ? raw(where, full(where, file.path)).replace('https://raw.githubusercontent.com', 'https://media.githubusercontent.com/media') : raw(where, full(where, file.path));
  const doc = JSON.parse(await (await ask(url)).text());
  const files = [], missing = [];
  for (const { uri } of [...(doc.buffers ?? []), ...(doc.images ?? [])]) {
    if (!uri || uri.startsWith('data:')) continue;
    const path = posix.normalize(posix.join(posix.dirname(file.path), decodeURIComponent(uri)));
    const there = all.find((f) => f.path === path);
    const other = there ?? all.filter((f) => basename(f.path) === basename(path)).sort((a, b) => a.path.length - b.path.length)[0];
    // a texture that the pack keeps in another folder goes where the model looks for it
    if (other && inside(path)) files.push(there ? other : { ...other, saveAs: path }); else missing.push(`${basename(path)} (named by ${basename(file.path)})`);
  }
  return { files, missing };
}

async function planGitHub(text) {
  const cut = packs.some((p) => text.startsWith(`${p.id}:`)) || !text.includes('/') ? text.indexOf(':') : text.indexOf(':', text.indexOf('/'));
  if (cut < 0) stop(`${text}: add the files after a colon, for example ${text}:*tree*`);
  const where = await place(text.slice(0, cut));
  const pattern = text.slice(cut + 1);
  if (where.foreign && !(v.licence && v.author)) stop(`${where.repo} is not in the catalog. Read the licence of these files, then add --licence <SPDX id> --author <name>.`);
  const all = await filesOf(where);
  const test = glob(pattern);
  const direct = all.filter((f) => WANTED.has(extname(f.path).toLowerCase()) && (test.test(f.path) || test.test(basename(f.path))));
  if (!direct.length) stop(`Nothing in ${where.id} matches ${pattern}. See: node find.mjs list ${where.id}`);
  if (direct.length > 600) stop(`${direct.length} files match ${pattern}. Take fewer.`);
  const models = await each(direct, (f) => real(where, f));
  const extra = await each(models, (f) => partsOf(where, f, all));
  const wanted = new Map();
  for (const f of [...models, ...await each(extra.flatMap((e) => e.files), (f) => real(where, f))]) wanted.set(f.saveAs ?? f.path, f);
  const folder = where.folder ?? where.id;
  const facts = {
    title: v.title ?? nameOf(folder), author: v.author ?? where.author, licence: v.licence ?? where.licence, source: where.source ?? `https://github.com/${where.repo}/tree/${where.commit}/${encodeURI(where.root)}`, via: `https://github.com/${where.repo}/tree/${where.commit}`,
  };
  const items = [...wanted].map(([path, f]) => ({
    save: `${folder}/${safe(path)}`, size: f.size, facts, check: f.lfs ? { sha256: f.lfs } : { blob: f.sha },
    url: raw(where, full(where, f.path)).replace(...(f.lfs ? ['https://raw.githubusercontent.com', 'https://media.githubusercontent.com/media'] : ['', ''])),
  }));
  if (where.licenceFile) items.push({ save: `${folder}/${safe(basename(where.licenceFile))}`, facts, url: raw(where, where.licenceFile), text: true });
  return { items, missing: extra.flatMap((e) => e.missing) };
}

async function planPolyhaven(id) {
  const f = await json(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`);
  const info = await json(`https://api.polyhaven.com/info/${encodeURIComponent(id)}`);
  const pick = (kind) => kind?.[v.size] ?? stop(`${id} has no size ${v.size}. Sizes: ${Object.keys(kind ?? {}).join(', ')}`);
  const files = [];
  if (f.gltf) {
    const { gltf } = pick(f.gltf);
    files.push([basename(new URL(gltf.url).pathname), gltf], ...Object.entries(gltf.include ?? {}));
  } else if (f.hdri) files.push([`${id}_${v.size}.hdr`, pick(f.hdri).hdr]);
  else for (const map of ['Diffuse', 'nor_gl', 'arm']) if (f[map]) files.push([`${id}_${map}_${v.size}.jpg`, pick(f[map]).jpg]);
  const facts = { title: info.name, author: Object.keys(info.authors ?? {}).join(', ') || 'Poly Haven', licence: 'CC0-1.0', source: `https://polyhaven.com/a/${id}` };
  return { items: files.map(([path, x]) => ({ save: `polyhaven/${safe(id)}/${safe(path)}`, url: x.url, size: x.size, facts, check: { md5: x.md5 } })), missing: [] };
}

async function planAmbient(id) {
  const a = (await json(`${AMBIENT}&id=${encodeURIComponent(id)}`)).assets.find((x) => x.id.toLowerCase() === id.toLowerCase()) ?? stop(`ambientCG has no ${id}`);
  const d = a.downloads.find((x) => x.extension === 'zip' && x.attributes.replace(/-JPG$/, '').toLowerCase() === v.size.toLowerCase()) ?? stop(`${id} has no size ${v.size}. Sizes: ${a.downloads.map((x) => x.attributes).join(', ')}`);
  const name = safe(new URL(d.url).searchParams.get('file'));
  return { items: [{ save: `ambientcg/${name.replace(/\.zip$/, '')}/${name}`, url: d.url, size: d.size, facts: { title: a.title, author: 'ambientCG', licence: 'CC0-1.0', source: `https://ambientcg.com/a/${a.id}` }, zip: true, slow: true }], missing: [] };
}
/** The files of a zip archive, by name. Node reads the compression but not the container. */
function* unzip(data) {
  const end = data.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  if (end < 0) throw new Error('not a zip archive');
  let at = data.readUInt32LE(end + 16);
  for (let n = data.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size, name, extra, note, start] = [data.readUInt16LE(at + 10), data.readUInt32LE(at + 20), data.readUInt16LE(at + 28), data.readUInt16LE(at + 30), data.readUInt16LE(at + 32), data.readUInt32LE(at + 42)];
    const from = start + 30 + data.readUInt16LE(start + 26) + data.readUInt16LE(start + 28);
    yield { name: data.toString('utf8', at + 46, at + 46 + name), read: () => (method === 8 ? inflateRawSync : Buffer.from)(data.subarray(from, from + size)) };
    at += 46 + name + extra + note;
  }
}

async function planOne(id) {
  const cut = id.indexOf(':');
  const [kind, name] = [id.slice(0, cut), id.slice(cut + 1)];
  if (kind === 'polyhaven') return planPolyhaven(name);
  if (kind === 'ambientcg') return planAmbient(name);
  let x;
  if (kind === 'commons') [x] = await commons(`titles=${encodeURIComponent(name)}`);
  else if (kind === 'met') x = fromMet(await json(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${encodeURIComponent(name)}`));
  else if (kind === 'cleveland') x = fromCleveland((await json(`https://openaccess-api.clevelandart.org/api/artworks/${encodeURIComponent(name)}`)).data);
  else return planGitHub(id);
  if (!x?.licence) stop(`${id}: ${x?.said ? `its licence is ${x.said}` : 'not found, or no free licence'}. This tool takes public domain, CC0 and CC BY only.`);
  x.size ??= Number((await ask(x.url, { method: 'HEAD' })).headers.get('content-length')) || undefined;
  return { items: [{ save: `${x.source}/${safe(x.name)}`, url: x.url, size: x.size, facts: { title: x.title, author: x.author, licence: x.licence, licenceUrl: x.licenceUrl, source: x.page }, check: { sha1: x.sha1 }, slow: true }], missing: [] };
}

function record(files, f) {
  const facts = Object.entries({ licence: f.licence, 'licence-url': f.licenceUrl, source: f.source, author: f.author, title: f.title, via: f.via }).flatMap(([k, x]) => (x ? [`--${k}=${x}`] : []));
  for (let n = 0; n < files.length; n += 60) {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, 'ledger.mjs'), 'add', ...files.slice(n, n + 60), ...facts], { encoding: 'utf8' });
    if (r.status !== 0) stop(`The files are there, but not recorded: ${r.stderr}`);
  }
}

async function get(ids) {
  if (!ids.length || !v.to) stop('Usage: node find.mjs get <id ...> --to <folder> [--yes]');
  const plans = [];
  for (const id of ids) plans.push(await planOne(id));   // one after the other: small services block a crowd of requests
  const items = [...new Map(plans.flatMap((p) => p.items).map((i) => [i.save, i])).values()];
  const groups = new Map();
  for (const i of items) {
    const name = JSON.stringify(i.facts);
    groups.set(name, [...(groups.get(name) ?? []), i]);
  }
  for (const [name, list] of groups) {
    const f = JSON.parse(name);
    console.log(`${f.title}  |  ${f.author ?? 'author not named'}  |  ${f.licence}  |  ${list.length} files, ${mb(list.reduce((s, i) => s + (i.size ?? 0), 0))}\n   ${f.source}`);
    for (const i of list.slice(0, 12)) console.log(`   ${mb(i.size).padStart(8)}  ${i.save}`);
    if (list.length > 12) console.log(`   and ${list.length - 12} more`);
  }
  for (const m of new Set(plans.flatMap((p) => p.missing))) console.log(`Not in the pack: ${m}`);
  console.log(`Total: ${items.length} files, ${mb(items.reduce((s, i) => s + (i.size ?? 0), 0))}, to ${v.to}`);
  if (!v.yes) {
    console.log('\nNothing is downloaded yet. Show the person the names, the source, the size and the licence. After a yes, run the same command with --yes.');
    process.exit(3);
  }

  const fetchOne = async (i) => {
    const file = resolve(v.to, i.save);
    i.files = [file];
    if (i.zip) {
      const folder = dirname(file);
      if (!existsSync(folder)) {
        const data = Buffer.from(await (await ask(i.url)).arrayBuffer());
        // the archive also holds scenes for other programs, and a second normal map with green turned over that looks wrong here
        const parts = [...unzip(data)].filter((f) => WANTED.has(extname(f.name).toLowerCase()) && !/NormalDX|\.blend$/.test(f.name));
        if (!parts.length) stop(`${i.save}: no pictures inside.`);
        const ready = parts.map((f) => [join(folder, safe(basename(f.name))), f.read()]);
        mkdirSync(folder, { recursive: true });
        for (const [to, bytes] of ready) writeFileSync(to, bytes);
      }
      i.files = readdirSync(folder).map((f) => join(folder, f));
      return;
    }
    const good = (data) => {
      const hash = (kind, ...chunks) => chunks.reduce((h, c) => h.update(c), createHash(kind)).digest('hex');
      const c = i.check ?? {};
      if (c.sha256) return hash('sha256', data) === c.sha256;
      if (c.blob) return hash('sha1', `blob ${data.length}\0`, data) === c.blob;
      if (c.md5) return hash('md5', data) === c.md5;
      if (c.sha1) return hash('sha1', data) === c.sha1;
      return !/^\s*<(!doctype|html)/i.test(data.subarray(0, 200).toString('utf8'));
    };
    if (existsSync(file) && good(readFileSync(file))) return;
    const data = Buffer.from(await (await ask(i.url)).arrayBuffer());
    if (!data.length || !good(data)) stop(`${i.save}: the file is not what the source describes. Nothing was written for it.`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
    if (i.slow) await wait(1000);
  };
  await each(items.filter((i) => !i.slow), fetchOne);
  await each(items.filter((i) => i.slow), fetchOne, 1);

  for (const [name, list] of groups) record(list.filter((i) => !i.text).flatMap((i) => i.files), JSON.parse(name));
  console.log(`Downloaded ${mb(items.flatMap((i) => i.files).reduce((s, f) => s + statSync(f).size, 0))} and recorded in assets.ledger.json. Look at every model and picture before you build on it.`);
}

const words = rest.join(' ');
if (command === 'packs') searchPacks(words);
else if (command === 'list') await list(rest);
else if (command === 'get') await get(rest);
else if (command === 'took') await took(rest);
else if (['repos', 'pictures', 'sounds', 'polyhaven', 'ambientcg', 'sketchfab'].includes(command)) {
  if (!words) stop(`Say what you look for, in English: node find.mjs ${command} chess board`);
  await { repos, pictures, sounds, polyhaven, ambientcg, sketchfab }[command](words);
} else stop(HELP);
