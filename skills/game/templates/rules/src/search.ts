// Searches every state a game can reach, for puzzles, doors, stories and maps. Pure, no dependency.

export interface Node<S, M> { state: S; from: number; move?: M; next: number[] }
export interface Explored<S, M> {
  nodes: Node<S, M>[];
  /** 'found': the last node is the goal. 'all': every state was seen. 'cap': too many states, so nothing is proven. */
  end: 'found' | 'all' | 'cap';
}

/** Breadth first, so the first way it finds to a state is a shortest one. `key` must name the whole state. */
export function explore<S, M>(
  start: S, key: (s: S) => string, moves: (s: S) => Iterable<[move: M, next: S]>, goal: (s: S) => boolean = () => false, cap = 200_000,
): Explored<S, M> {
  const nodes: Node<S, M>[] = [{ state: start, from: -1, next: [] }];
  const seen = new Map([[key(start), 0]]);
  if (goal(start)) return { nodes, end: 'found' };
  for (let i = 0; i < nodes.length; i++) {
    for (const [move, state] of moves(nodes[i].state)) {
      const name = key(state);
      let to = seen.get(name);
      if (to === undefined) {
        if (nodes.length >= cap) return { nodes, end: 'cap' };
        to = nodes.push({ state, from: i, move, next: [] }) - 1;
        seen.set(name, to);
        if (goal(state)) return { nodes, end: 'found' };
      }
      nodes[i].next.push(to);
    }
  }
  return { nodes, end: 'all' };
}

/** The moves from the start to a node. */
export function pathTo<S, M>(nodes: Node<S, M>[], i: number): M[] {
  const path: M[] = [];
  for (; nodes[i].from >= 0; i = nodes[i].from) path.push(nodes[i].move!);
  return path.reverse();
}

/** Nodes from which no state with `done` can be reached any more: the player is trapped there. Needs a search that ended with 'all'. */
export function trapped<S, M>(nodes: Node<S, M>[], done: (s: S) => boolean): number[] {
  const back: number[][] = nodes.map(() => []);
  nodes.forEach((n, i) => n.next.forEach((to) => back[to].push(i)));
  const safe = new Set([...nodes.keys()].filter((i) => done(nodes[i].state)));
  for (const i of safe) for (const before of back[i]) safe.add(before);
  return [...nodes.keys()].filter((i) => !safe.has(i));
}

/** Steps from every cell of a grid to the goal, -1 where there is no way. One map serves all enemies: each goes to a smaller number. */
export function distances(width: number, open: boolean[], goal: number): number[] {
  const far = open.map(() => -1);
  far[goal] = 0;
  const queue = [goal];
  for (const i of queue) {
    for (const to of [i % width > 0 ? i - 1 : -1, i % width < width - 1 ? i + 1 : -1, i - width, i + width]) {
      if (open[to] && far[to] < 0) { far[to] = far[i] + 1; queue.push(to); }
    }
  }
  return far;
}
