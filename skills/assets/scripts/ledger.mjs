#!/usr/bin/env node
// Records where every asset came from, checks that nothing is missing, and writes the credits.
// node ledger.mjs add <file ...> --licence CC0-1.0 --source <url> --author <name> [--title t] [--licence-url url] [--via url] [--changes text]
// node ledger.mjs add <file> --from <file or folder> [--from ...] [--changes text]     for a file made from recorded ones
// node ledger.mjs check [folder ...] [--commercial]
// node ledger.mjs credits [-o CREDITS.md]
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const FILE = 'assets.ledger.json';
const ASSET = new Set('.png .jpg .jpeg .webp .gif .tga .svg .hdr .exr .glb .gltf .fbx .obj .blend .wav .ogg .mp3 .m4a .flac .ttf .otf .woff .woff2 .mp4 .webm .mov'.split(' '));
const SKIP = new Set(['node_modules', 'dist', 'dist-playtest', 'build', 'out', 'shots', 'snapshots', 'test-results', 'reports', 'addons']);

const stop = (message) => { console.error(message); process.exit(2); };
const options = {
  licence: { type: 'string' }, source: { type: 'string' }, author: { type: 'string' }, title: { type: 'string' },
  'licence-url': { type: 'string' }, via: { type: 'string' }, from: { type: 'string', multiple: true }, changes: { type: 'string' }, commercial: { type: 'boolean' }, out: { type: 'string', short: 'o' },
};
let parsed;
try { parsed = parseArgs({ allowPositionals: true, options }); } catch (e) { stop(`${e.message}\nUsage: node ledger.mjs add | check | credits. The first lines of this file show the options.`); }
const { values: v, positionals: [command, ...rest] } = parsed;
const key = (path) => relative(process.cwd(), resolve(path)).replaceAll('\\', '/');
const entries = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];

/** What an entry has to credit: the things it was made from, or the entry itself. */
const parts = (entry) => entry.madeFrom ?? [entry];
const same = (a, b) => ['title', 'author', 'licence', 'source', 'via'].every((k) => a[k] === b[k]);

/** ok: use it. credit: use it and name the author. ask: a human decides. no: do not ship it. */
function verdict(licence, commercial) {
  const l = licence.toUpperCase().replace(/^CC BY (?=\d)/, 'CC-BY-');
  if (/\b(NC|ND|NONCOMMERCIAL|NON-COMMERCIAL)\b/.test(l)) return commercial ? 'no' : 'ask';
  if (/^(CC0|OWN|UNLICENSE|PUBLIC DOMAIN)/.test(l)) return 'ok';
  if (/^CC-BY-\d/.test(l) || /^(MIT|APACHE|BSD|ISC|ZLIB|OFL)/.test(l)) return 'credit';
  return 'ask';
}

const RANK = ['ok', 'credit', 'ask', 'no'];
const worst = (entry, commercial) => RANK[Math.max(...parts(entry).map((p) => RANK.indexOf(verdict(p.licence, commercial))))];

if (command === 'add') {
  const usage = 'Usage: node ledger.mjs add <file ...> --licence <SPDX id | own | ai:tool> --source <url> --author <name>, or add <file> --from <file or folder>';
  if (!rest.length || (!v.licence && !v.from)) stop(usage);
  for (const file of rest) if (!existsSync(file)) stop(`No such file: ${file}`);
  const added = new Date().toISOString().slice(0, 10);
  let facts;
  if (v.from) {
    const madeFrom = [];
    for (const from of v.from) {
      const used = entries.filter((e) => e.file === key(from) || e.file.startsWith(`${key(from)}/`));
      if (!used.length) stop(`${from} is not in ${FILE}. Record it first.`);
      for (const { title, author, licence, licenceUrl, source, via } of used.flatMap(parts)) {
        const part = { title, author, licence, licenceUrl, source, via };
        if (licence.toLowerCase() !== 'own' && !madeFrom.some((m) => same(m, part))) madeFrom.push(part);
      }
    }
    facts = madeFrom.length ? { madeFrom, changes: v.changes } : { licence: 'own', changes: v.changes };
  } else {
    if (v.licence.toLowerCase() !== 'own' && !v.source) stop('--source is required for anything you did not make in this project.');
    if (verdict(v.licence) === 'credit' && !v.author) stop(`${v.licence} needs a credit: give --author.`);
    facts = { title: v.title, author: v.author, licence: v.licence, licenceUrl: v['licence-url'], source: v.source, via: v.via, changes: v.changes };
  }
  const fresh = rest.map((file) => ({ file: key(file), ...facts, added }));
  const names = new Set(fresh.map((e) => e.file));
  const next = [...entries.filter((e) => !names.has(e.file)), ...fresh].sort((a, b) => (a.file < b.file ? -1 : 1));
  writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(JSON.stringify({ added: fresh.length === 1 ? fresh[0].file : `${fresh.length} files`, verdict: worst(fresh[0]) }));
} else if (command === 'check') {
  const found = [];
  const walk = (folder) => {
    for (const d of readdirSync(folder, { withFileTypes: true })) {
      if (d.name.startsWith('.') || SKIP.has(d.name)) continue;
      const path = join(folder, d.name);
      if (d.isDirectory()) walk(path);
      else if (ASSET.has(extname(d.name).toLowerCase())) found.push(key(path));
    }
  };
  for (const folder of rest.length ? rest : ['.']) {
    if (!existsSync(folder) || !statSync(folder).isDirectory()) stop(`No such folder: ${folder}`);
    walk(folder);
  }
  const known = new Set(entries.map((e) => e.file));
  const named = (kind) => entries.filter((e) => worst(e, v.commercial) === kind).map((e) => `${e.file} (${[...new Set(parts(e).map((p) => p.licence))].join(', ')})`);
  // a download may be deleted after something was made from it
  const used = (entry) => entries.some((e) => e.madeFrom?.some((m) => same(m, entry)));
  const report = {
    assets: found.length,
    unrecorded: found.filter((f) => !known.has(f)),
    missingFiles: entries.filter((e) => !existsSync(e.file) && !used(e)).map((e) => e.file),
    refused: named('no'),
    askAHuman: named('ask'),
  };
  const ok = !report.unrecorded.length && !report.missingFiles.length && !report.refused.length;
  console.log(JSON.stringify({ ok, ...report }, null, 2));
  process.exit(ok ? 0 : 1);
} else if (command === 'credits') {
  const things = [];
  for (const e of entries) {
    for (const p of parts(e)) {
      if (p.licence.toLowerCase() === 'own') continue;
      const thing = { title: p.title ?? e.file.split('/').pop(), author: p.author, licence: p.licence, licenceUrl: p.licenceUrl, source: p.source, via: p.via };
      const known = things.find((t) => same(t, thing));
      if (!known) things.push({ ...thing, changes: new Set([e.changes]) }); else known.changes.add(e.changes);
    }
  }
  const lines = things.map((t) => {
    const licence = t.licenceUrl ? `[${t.licence}](${t.licenceUrl})` : t.licence;
    const changes = [...t.changes].filter(Boolean).join('; ');
    return `- [${t.title}](${t.source})${t.author ? ` by ${t.author}` : ''}, ${licence}${changes ? `. Changes: ${changes}` : ''}`;
  });
  const text = `# Credits\n\n${lines.join('\n') || 'Everything in this project was made for it.'}\n`;
  if (v.out) writeFileSync(v.out, text); else process.stdout.write(text);
} else stop('Usage: node ledger.mjs add | check | credits');
