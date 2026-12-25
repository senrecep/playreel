#!/usr/bin/env node
// Old and new pictures as X and Y, shuffled for each view, so a judge cannot know which is which. One pair is the same picture twice.
// Views have the same file name in both folders. The judge gets only the folder -o. The key lies outside it.
// node blind.mjs <old folder> <new folder> -o shots/blind --key shots/blind-key.json
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const fail = (text) => { console.error(text); process.exit(2); };
const usage = 'Usage: node blind.mjs <old folder> <new folder> -o <folder for the judge> --key <file outside that folder>';
let parsed;
try { parsed = parseArgs({ allowPositionals: true, options: { out: { type: 'string', short: 'o' }, key: { type: 'string' } } }); } catch (e) { fail(`${e.message}\n${usage}`); }
const { values: v, positionals: [old, fresh] } = parsed;
if (!old || !fresh || !v.out || !v.key) fail(usage);
const way = relative(resolve(v.out), resolve(v.key));
if (!isAbsolute(way) && !way.startsWith('..')) fail('The key must lie outside the folder that the judge sees.');
try {
  if (existsSync(v.key)) fail(`${v.key} exists: without it the votes of that round mean nothing. Give this round another name.`);
  if (existsSync(v.out) && readdirSync(v.out).length) fail(`${v.out} is not empty: pictures of another round would mix in.`);
  const there = readdirSync(fresh), views = readdirSync(old).filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && there.includes(f));
  if (!views.length) fail('No picture has the same name in both folders.');
  const pairs = [...views.map((view) => ({ view, x: 'old', y: 'new' })), { view: views[randomInt(views.length)], x: 'same', y: 'same' }];
  for (let i = pairs.length - 1; i > 0; i--) { const j = randomInt(i + 1); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  const key = pairs.map(({ view, x, y }, i) => (randomInt(2) ? { pair: i + 1, view, X: y, Y: x } : { pair: i + 1, view, X: x, Y: y }));
  // The key comes first: pictures without a key cannot be judged.
  mkdirSync(dirname(resolve(v.key)), { recursive: true });
  writeFileSync(v.key, JSON.stringify(key, null, 1), { flag: 'wx' });
  mkdirSync(v.out, { recursive: true });
  for (const { pair, view, X, Y } of key) for (const [letter, which] of [['X', X], ['Y', Y]]) copyFileSync(join(which === 'new' ? fresh : old, view), join(v.out, `${pair}-${letter}${extname(view)}`));
  console.log(`${pairs.length} pairs in ${v.out}, one of them unchanged. Do not open ${v.key} before the votes are in.`);
} catch (e) { console.error(e.message); process.exitCode = 1; }
