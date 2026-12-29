// What stays when a round is over: money, levels, things to buy and tasks. One table of data, pure functions, and a forecast of what a player owns after how many minutes.

export interface Reward { coins?: number; xp?: number }
/** `level` and `needs` must be reached before it is for sale. */
export interface Item { id: string; cost: number; level?: number; needs?: string[] }
/** Done once, when `event` has come `count` times since the save began. */
export interface Task extends Reward { id: string; event: string; count: number }
export interface Plan {
  /** What each event of the game pays. A fine is a number below 0. */
  earn: Record<string, Reward>;
  /** Experience at which level 2, 3 and so on begin. */
  levels: number[];
  items: Item[];
  tasks: Task[];
}
/** Plain data for createSaves(). */
export interface Progress { coins: number; xp: number; counts: Record<string, number>; owned: string[]; done: string[] }
export type News = { type: 'task' | 'level'; id: string };

/** An example: a boat that brings parcels to islands. Replace it. */
export const PLAN: Plan = {
  earn: { parcel: { coins: 10, xp: 5 }, island: { coins: 5, xp: 20 }, crash: { coins: -8 } },
  levels: [60, 160, 320, 560],
  items: [
    { id: 'lamp', cost: 40 },
    { id: 'sail', cost: 90 },
    { id: 'crane', cost: 150, level: 2 },
    { id: 'motor', cost: 260, level: 3, needs: ['sail'] },
    { id: 'icebreaker', cost: 420, level: 4, needs: ['motor'] },
  ],
  tasks: [
    { id: 'firstParcel', event: 'parcel', count: 1, coins: 20 },
    { id: 'fiveIslands', event: 'island', count: 5, coins: 60, xp: 30 },
    { id: 'hundredParcels', event: 'parcel', count: 100, coins: 200 },
  ],
};

export const fresh = (): Progress => ({ coins: 0, xp: 0, counts: {}, owned: [], done: [] });
export const isProgress = (d: any): d is Progress =>
  Number.isFinite(d?.coins) && d.coins >= 0 && Number.isFinite(d.xp) && d.xp >= 0 && !!d.counts && typeof d.counts === 'object' && Object.values(d.counts).every(Number.isFinite) && Array.isArray(d.owned) && Array.isArray(d.done);

export const level = (plan: Plan, p: Progress) => 1 + plan.levels.filter((xp) => p.xp >= xp).length;

/** The game tells only what happened. Returns the new progress and what the player should hear of. */
export function happened(plan: Plan, p: Progress, event: string): { progress: Progress; news: News[] } {
  const progress = { ...p, counts: { ...p.counts, [event]: (p.counts[event] ?? 0) + 1 }, done: [...p.done] }, news: News[] = [];
  const pay = (r: Reward = {}) => {
    progress.coins = Math.max(0, progress.coins + (r.coins ?? 0));
    progress.xp = Math.max(p.xp, progress.xp + (r.xp ?? 0)); // a level is never taken back
  };
  pay(plan.earn[event]);
  for (const t of plan.tasks) {
    if (progress.done.includes(t.id) || (progress.counts[t.event] ?? 0) < t.count) continue;
    progress.done.push(t.id);
    pay(t);
    news.push({ type: 'task', id: t.id });
  }
  for (let l = level(plan, p) + 1; l <= level(plan, progress); l++) news.push({ type: 'level', id: `${l}` });
  return { progress, news };
}

/** What stands in the shop now, also what the player cannot pay yet. */
export const forSale = (plan: Plan, p: Progress) =>
  plan.items.filter((i) => !p.owned.includes(i.id) && level(plan, p) >= (i.level ?? 1) && (i.needs ?? []).every((n) => p.owned.includes(n)));

/** Returns nothing when it is not for sale or too dear. */
export function buy(plan: Plan, p: Progress, id: string): Progress | undefined {
  const item = forSale(plan, p).find((i) => i.id === id);
  if (item && item.cost <= p.coins) return { ...p, coins: p.coins - item.cost, owned: [...p.owned, id] };
}

export interface Goal { kind: 'item' | 'task' | 'level'; id: string; have: number; need: number }
/** The goal that is closest to done, for one line on the screen. Nothing when all is done. What costs nothing is no goal. */
export function nearest(plan: Plan, p: Progress): Goal | undefined {
  const l = level(plan, p), from = plan.levels[l - 2] ?? 0;
  const goals: Goal[] = [
    ...forSale(plan, p).map((i): Goal => ({ kind: 'item', id: i.id, have: Math.min(p.coins, i.cost), need: i.cost })),
    ...plan.tasks.filter((t) => !p.done.includes(t.id)).map((t): Goal => ({ kind: 'task', id: t.id, have: Math.min(p.counts[t.event] ?? 0, t.count), need: t.count })),
    ...plan.levels.slice(l - 1, l).map((xp): Goal => ({ kind: 'level', id: `${l + 1}`, have: p.xp - from, need: xp - from })),
  ];
  return goals.filter((g) => g.need > 0).sort((a, b) => b.have / b.need - a.have / a.need)[0];
}

export interface Forecast { /** The minute of each item, task and level, such as `item sail`. */ when: Record<string, number>; /** Money left at the end of each minute. */ coins: number[] }
/** `perMinute` says how often each event comes. `wish` picks what this player saves for, without it the cheapest. */
export function forecast(plan: Plan, perMinute: Record<string, number>, minutes: number,
  wish = (shop: Item[], _: Progress): Item | undefined => shop.toSorted((a, b) => a.cost - b.cost)[0]): Forecast {
  const when: Record<string, number> = {}, coins: number[] = [];
  let p = fresh();
  for (let minute = 1; minute <= minutes; minute++) {
    for (const [event, rate] of Object.entries(perMinute)) {
      for (let n = Math.floor(rate * minute) - Math.floor(rate * (minute - 1)); n > 0; n--) {
        const { progress, news } = happened(plan, p, event);
        p = progress;
        for (const { type, id } of news) when[`${type} ${id}`] = minute;
      }
    }
    for (let item = wish(forSale(plan, p), p); item; item = wish(forSale(plan, p), p)) {
      const paid = buy(plan, p, item.id);
      if (!paid) break;
      p = paid;
      when[`item ${item.id}`] = minute;
    }
    coins.push(p.coins);
  }
  return { when, coins };
}

/** Mistakes in the table, what is never reached, and each stretch of more than `most` minutes in which nothing is bought. */
export function problems(plan: Plan, { when, coins }: Forecast, most: number): string[] {
  const all = [...plan.items.map((i) => `item ${i.id}`), ...plan.tasks.map((t) => `task ${t.id}`), ...plan.levels.map((_, i) => `level ${i + 2}`)];
  const bought = [0, ...plan.items.map((i) => when[`item ${i.id}`]).filter((m) => m !== undefined).sort((a, b) => a - b), coins.length];
  return [
    ...all.filter((name, i) => all.indexOf(name) < i).map((name) => `${name} stands twice`),
    ...plan.levels.flatMap((xp, i) => (xp < plan.levels[i - 1] ? [`level ${i + 2} begins before level ${i + 1}`] : [])),
    ...all.filter((name) => when[name] === undefined).map((name) => `${name} is never reached`),
    ...bought.slice(1).flatMap((to, i) => (to - bought[i] > most ? [`nothing is bought from minute ${bought[i]} to ${to}, with ${coins[to - 1]} coins left then`] : [])),
  ];
}
