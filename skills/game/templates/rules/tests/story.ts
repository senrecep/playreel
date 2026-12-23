// Checks the story and the saves. In a story game this replaces the wins and losses of tests/bot.ts. Run: node tests/story.ts
import assert from 'node:assert/strict';
import { createSaves, type SaveRules } from '../src/saves.ts';
import { STORY } from '../src/story-text.ts';
import { checkStory, type Place, type Story } from '../src/story.ts';

const result = checkStory(STORY);
console.log(JSON.stringify(result, null, 1));
assert.deepEqual(result.problems, []);

// Each of these must fail, and the message must begin with the place.
const broken: [RegExp, (s: Story) => void][] = [
  [/^paid: leads to nowhere/, (s) => { s.nodes.paid.next = 'nowhere'; }],
  [/^cellar: this line can never/, (s) => { s.nodes.cellar = { line: 'Dark.', next: 'home' }; }],
  [/^gate: luck is not in vars/, (s) => { s.nodes.gate.choices![1].add = { luck: 1 }; }],
  [/^why: every choice is hidden/, (s) => { s.nodes.why.choices!.pop(); }],
  [/^together: the ending together can never/, (s) => { s.nodes.why.choices![0].if!.value = 3; }],
  [/^alone: no ending can be reached/, (s) => { s.nodes.alone = { line: 'Again.', next: 'alone' }; }],
  [/^unknown/, (s) => { s.nodes.home = { line: 'Again.', choices: [{ text: 'Wait', to: 'home', add: { coin: 1 } }] }; }],
];
for (const [message, change] of broken) {
  const story = structuredClone(STORY);
  change(story);
  assert(checkStory(story, 5000).problems.some((p) => message.test(p)), `not found: ${message}`);
}

const files = new Map<string, string>();
let full = false;
const disk = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); files.set(k, v); } };
const one: SaveRules<Place> = { key: 's', version: 1, upgrades: {}, valid: (d): d is Place => typeof d?.node === 'string' && typeof d.vars?.trust === 'number' };
const first = createSaves(one, () => disk), at = (node: string): Place => ({ node, vars: { trust: 1 } });
assert.equal(first.load().from, 'new');
first.save(at('gate'));
first.save(at('why'));
files.set('s', files.get('s')!.slice(0, 20));
assert.deepEqual(first.load(), { from: 'backup', data: at('gate') });
full = true;
assert.equal(first.save(at('home')), false);
full = false;
files.set('s', '{"version":1,"da');
first.save(at('home'));
assert.match(files.get('s.bak')!, /gate/, 'a broken save must not replace the backup');

const two = createSaves({ ...one, version: 2, upgrades: { 1: (d) => ({ ...d, vars: { ...d.vars, coin: 0 } }) } }, () => disk);
assert.deepEqual(two.load(), { from: 'saved', data: { node: 'home', vars: { trust: 1, coin: 0 } } });
two.save(at('why'));
assert.equal(first.load().from, 'newer');
assert.equal(first.save(at('gate')), false, 'an old game must not write over the save of a newer one');
assert.equal(createSaves(one, () => { throw new Error('blocked'); }).load().from, 'blocked');
