// Maintainers only. Pins every pack in skills/assets/catalog.json to a folder hash, and rebuilds its "library" part:
// one repository with many packs, where a pack is kept only if its own licence file says CC0.
// Uses the login of the GitHub CLI (gh). node tools/library.mjs
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const FILE = join(import.meta.dirname, '../skills/assets/catalog.json');
const catalog = JSON.parse(readFileSync(FILE, 'utf8'));
const { repo, commit } = catalog.library;
const gh = async (path) => JSON.parse((await promisify(execFile)('gh', ['api', path], { maxBuffer: 1e9 })).stdout);
const tree = async (from, sha, deep) => (await gh(`repos/${from}/git/trees/${sha}${deep ? '?recursive=1' : ''}`)).tree;
const TYPES = [/\.(glb|gltf|fbx|obj)$/i, /\.(ogg|wav|mp3)$/i, /\.(png|svg)$/i];
const DULL = new Set('png svg format models model separate default assets the and with vector large small medium left right tile sheet spritesheet rig preview'.split(' '));
const AUTHORS = { kenney: ['Kenney', 'https://kenney.nl'], quaternius: ['Quaternius', 'https://quaternius.com'], kaykit: ['Kay Lousberg', 'https://www.kaylousberg.com'] };

async function pin(pack) {
  let sha = pack.commit;
  for (const part of pack.root.split('/').filter(Boolean)) {
    const next = (await tree(pack.repo, sha)).find((f) => f.path === part);
    if (!next) throw new Error(`${pack.id}: ${part} is not in ${pack.repo}`);
    ({ sha } = next);
  }
  const files = await tree(pack.repo, sha, true);
  for (const glob of pack.only ?? []) {
    const like = new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`, 'i');
    if (!files.some((f) => like.test(f.path))) throw new Error(`${pack.id}: nothing matches ${glob}`);
  }
  pack.sha = sha;
}

async function read({ path: id, sha }) {
  const files = (await tree(repo, sha, true)).filter((f) => f.type === 'blob').map((f) => f.path);
  const licenceFile = files.filter((f) => /licen[cs]e[^/]*\.(txt|md)$/i.test(f)).sort((a, b) => a.length - b.length)[0];
  if (!licenceFile) return;
  const url = `https://raw.githubusercontent.com/${repo}/${commit}/${[id, ...licenceFile.split('/')].map(encodeURIComponent).join('/')}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const text = await response.text();
  const spdx = text.match(/SPDX-License-Identifier:\s*(\S+)/)?.[1];
  if (spdx ? spdx !== 'CC0-1.0' : !/CC0|publicdomain\/zero/i.test(text)) return;
  const kind = TYPES.map((t) => files.filter((f) => t.test(f)));
  const count = new Map();
  for (const f of kind.find((k) => k.length) ?? []) {
    const name = f.split('/').pop().replace(/\.\w+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    for (const w of new Set(name.split(/[^a-z]+/))) if (w.length > 2 && !DULL.has(w) && !id.includes(w)) count.set(w, (count.get(w) ?? 0) + 1);
  }
  const [author, home] = AUTHORS[id.split('-')[0]] ?? [text.match(/(?:created|distributed|made)[^\n]*? by:? ([^\n(]{2,40})/i)?.[1].trim()];
  return {
    id, sha, licenceFile, author, source: text.match(/^Source:\s*(https?:\S+)/m)?.[1] ?? home,
    models: kind[0].length || undefined, sounds: kind[1].length || undefined, pictures: kind[2].length || undefined,
    words: [...count].sort((a, b) => b[1] - a[1]).slice(0, 80).map(([w]) => w).join(' '),
  };
}

const all = async (list, work) => {
  const queue = [...list], done = [];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x = queue.shift(); x; x = queue.shift()) done.push(await work(x)); }));
  return done.filter(Boolean);
};
await all(catalog.packs, pin);
const mine = new Set(catalog.packs.map((p) => p.id));
const folders = (await tree(repo, commit)).filter((f) => f.type === 'tree' && !f.path.startsWith('.') && !mine.has(f.path));
const packs = (await all(folders, read)).sort((a, b) => a.id.localeCompare(b.id));
// one pack on each line, so that a change gives a readable diff
const lines = (list) => `[\n${list.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]`;
writeFileSync(FILE, `{\n  "packs": ${lines(catalog.packs)},\n  "library": {"repo": "${repo}", "commit": "${commit}", "packs": ${lines(packs)}}\n}\n`);
console.log(`${catalog.packs.length} packs pinned. ${packs.length} of ${folders.length} library folders are CC0.`);
