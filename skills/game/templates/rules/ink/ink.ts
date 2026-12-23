// Compiles src/story.ink, plays it 500 times with random choices, and writes src/story.json for the game. Run: node tests/ink.ts
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Compiler, CompilerOptions } from 'inkjs/full';
import { Story } from 'inkjs';
import { makeRng } from '../src/rng.ts';

const source = readFileSync('src/story.ink', 'utf8'), messages: string[] = [], seen = new Set<string>();
// The first argument, a file name, needs a file handler. `true` counts every visit; the check below needs that.
const options = new CompilerOptions(null, [], true, (text) => messages.push(text));
let json = '';
try { json = new Compiler(source, options).Compile().ToJson() as string; } catch (e) { messages.push(String(e)); }
assert.deepEqual(messages, []);                                  // warnings count too, such as a loose end
const knots = [...source.matchAll(/^={2,}\s*(\w+)/gm)].map((m) => m[1]);
for (let seed = 1; seed <= 500; seed++) {
  const story = new Story(json), random = makeRng(seed);
  for (let step = 0; story.canContinue || story.currentChoices.length; step++) {
    assert(step < 1000, `seed ${seed}: the story does not end`);
    if (story.canContinue) story.Continue();                     // throws at a runtime error
    else story.ChooseChoiceIndex(Math.floor(random() * story.currentChoices.length));
  }
  for (const k of knots) if (story.state.VisitCountAtPathString(k)) seen.add(k);
}
assert.deepEqual(knots.filter((k) => !seen.has(k)), [], 'knots that nobody reached');
writeFileSync('src/story.json', json);
