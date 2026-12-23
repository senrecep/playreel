// A small branching story as data, the rules to play it, and a check that every line and every ending can be reached.
import { explore, pathTo, trapped } from './search.ts';

export type Vars = Record<string, number>;
export interface Test { var: string; op: '>=' | '<=' | '=='; value: number }
/** `set` gives a variable a value, `add` changes it. Both happen when the player takes the choice, never when a line is drawn. */
export interface Choice { text: string; to: string; if?: Test; set?: Vars; add?: Vars }
/** Each node has exactly one of `choices`, `next` and `end`. */
export interface Line { who?: string; line: string; choices?: Choice[]; next?: string; end?: string }
export interface Story { start: string; vars: Vars; nodes: Record<string, Line> }
export interface Place { node: string; vars: Vars }

export const begin = (story: Story): Place => ({ node: story.start, vars: { ...story.vars } });

const holds = (t: Test | undefined, vars: Vars) =>
  !t || (t.op === '>=' ? vars[t.var] >= t.value : t.op === '<=' ? vars[t.var] <= t.value : vars[t.var] === t.value);

/** What the player can do here. A plain `next` counts as one choice without a text, and an ending gives an empty list. */
export function options(story: Story, at: Place): Choice[] {
  const n = story.nodes[at.node];
  return n.next ? [{ text: '', to: n.next }] : (n.choices ?? []).filter((c) => holds(c.if, at.vars));
}

export function take(at: Place, c: Choice): Place {
  const vars = { ...at.vars, ...c.set };
  for (const [name, by] of Object.entries(c.add ?? {})) vars[name] += by;
  return { node: c.to, vars };
}

/** Problems with the name of the node, and the shortest way to each ending. */
export function checkStory(story: Story, cap = 200_000): { problems: string[]; endings: Record<string, string[]>; states: number } {
  const problems: string[] = [];
  if (!story.nodes[story.start]) problems.push(`start: ${story.start} does not exist`);
  for (const [id, n] of Object.entries(story.nodes)) {
    if ([n.choices, n.next, n.end].filter((v) => v !== undefined).length !== 1) problems.push(`${id}: needs exactly one of choices, next, end`);
    for (const to of [n.next, ...(n.choices ?? []).map((c) => c.to)]) if (to !== undefined && !story.nodes[to]) problems.push(`${id}: leads to ${to}, which does not exist`);
    for (const c of n.choices ?? []) {
      for (const name of [c.if?.var, ...Object.keys({ ...c.set, ...c.add })]) if (name !== undefined && !(name in story.vars)) problems.push(`${id}: ${name} is not in vars`);
    }
  }
  if (problems.length) return { problems, endings: {}, states: 0 };

  const key = (p: Place) => JSON.stringify([p.node, Object.keys(story.vars).map((v) => p.vars[v])]);
  const { nodes, end } = explore(begin(story), key, (p) => options(story, p).map((c): [string, Place] => [c.text, take(p, c)]), undefined, cap);
  const ending = (p: Place) => story.nodes[p.node].end, endings: Record<string, string[]> = {};
  nodes.forEach((n, i) => { const name = ending(n.state); if (name) endings[name] ??= pathTo(nodes, i).filter(Boolean); });
  if (end === 'cap') return { problems: [`unknown: more than ${cap} states. Give the counters a limit`], endings, states: nodes.length };

  const seen = new Set(nodes.map((n) => n.state.node));
  for (const [id, n] of Object.entries(story.nodes)) if (!seen.has(id)) problems.push(`${id}: ${n.end ? `the ending ${n.end}` : 'this line'} can never be reached`);
  const told = new Set<string>();
  for (const i of trapped(nodes, (p) => !!ending(p))) {
    const { node, vars } = nodes[i].state;
    if (told.has(node)) continue;
    told.add(node);
    problems.push(`${node}: ${options(story, nodes[i].state).length ? 'no ending can be reached' : 'every choice is hidden'} with ${JSON.stringify(vars)}`);
  }
  return { problems, endings, states: nodes.length };
}
