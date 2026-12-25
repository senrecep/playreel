#!/usr/bin/env node
// Old and new pictures as X and Y, shuffled for each view, so a judge cannot know which is which. One pair is the same picture twice.
// Views have the same file name in both folders. The judge gets only the folder -o. The key lies outside it.
// node blind.mjs <old folder> <new folder> -o shots/blind --key shots/blind-key.json
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: v, positionals: [old, fresh] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', short: 'o' }, key: { type: 'string' } } });
const fail = (text) => { console.error(text); process.exit(2); };
if (!old || !fresh || !v.out || !v.key) fail('Usage: node blind.mjs <old folder> <new folder> -o <folder for the judge> --key <file outside that folder>');
const way = relative(resolve(v.out), resolve(v.key));
if (!isAbsolute(way) && !way.startsWith('..')) fail('The key must lie outside the folder that the judge sees.');
if (existsSync(v.out) && readdirSync(v.out).length) fail(`${v.out} is not empty: pictures of another round would mix in.`);
const views = readdirSync(old).filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && existsSync(join(fresh, f)));
if (!views.length) fail('No picture has the same name in both folders.');
const pairs = [...views.map((view) => ({ view, x: 'old', y: 'new' })), { view: views[randomInt(views.length)], x: 'same', y: 'same' }];
for (let i = pairs.length - 1; i > 0; i--) { const j = randomInt(i + 1); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
mkdirSync(v.out, { recursive: true });
const key = pairs.map(({ view, x, y }, i) => {
  if (randomInt(2)) [x, y] = [y, x];
  for (const [letter, which] of [['X', x], ['Y', y]]) copyFileSync(join(which === 'new' ? fresh : old, view), join(v.out, `${i + 1}-${letter}${extname(view)}`));
  return { pair: i + 1, view, X: x, Y: y };
});
writeFileSync(v.key, JSON.stringify(key, null, 1));
console.log(`${pairs.length} pairs in ${v.out}, one of them unchanged. Do not open ${v.key} before the votes are in.`);
