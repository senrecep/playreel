// Checks the table of money, levels and tasks with three kinds of players. Run: node tests/progress.ts
import assert from 'node:assert/strict';
import { buy, forecast, forSale, fresh, happened, isProgress, nearest, PLAN, problems, type Item, type Plan, type Progress } from '../src/progress.ts';
import { makeRng } from '../src/rng.ts';
import { createSaves } from '../src/saves.ts';

const cheapest = (shop: Item[]): Item | undefined => shop.toSorted((a, b) => a.cost - b.cost)[0];
/** Buys only what leads to this item, and the rest when it has it. */
const only = (goal: string) => {
  const way = new Set([goal]);
  for (const id of way) for (const n of PLAN.items.find((i) => i.id === id)!.needs ?? []) way.add(n);
  return (shop: Item[], p: Progress) => cheapest(p.owned.includes(goal) ? shop : shop.filter((i) => way.has(i.id)));
};
const MINUTES = 40, GAP = 20; // how long the game should last, and how long a player may wait for the next thing
const players = {
  beginner: { perMinute: { parcel: 3, island: 0.5, crash: 1.5 }, wish: cheapest },
  balanced: { perMinute: { parcel: 4, island: 0.7, crash: 0.5 }, wish: cheapest },
  oneWay: { perMinute: { parcel: 5, island: 0.2, crash: 0.5 }, wish: only('icebreaker') },
};

for (const [name, { perMinute, wish }] of Object.entries(players)) {
  const plan = forecast(PLAN, perMinute, MINUTES, wish);
  console.log(name, JSON.stringify(plan.when));
  assert.deepEqual(problems(PLAN, plan, GAP), [], name);

  // The same player with luck: 100 games of 2,000 events in any order.
  const rates = Object.entries(perMinute), sum = rates.reduce((t, [, r]) => t + r, 0);
  for (let seed = 1; seed <= 100; seed++) {
    const random = makeRng(seed);
    let p = fresh();
    for (let i = 0; i < 2000; i++) {
      let at = random() * sum;
      p = happened(PLAN, p, rates.find(([, r]) => (at -= r) < 0)![0]).progress;
      const goal = nearest(PLAN, p), item = wish(forSale(PLAN, p), p), before = p;
      p = (item && buy(PLAN, p, item.id)) ?? p;
      assert(isProgress(p) && p.coins >= 0, `${name}, seed ${seed}: ${JSON.stringify(p)}`);
      assert.equal(p.coins, before.coins - (p === before ? 0 : item!.cost), 'a purchase takes the price and no more');
      assert(!goal || goal.have <= goal.need, `${name}: ${JSON.stringify(goal)}`);
    }
    assert.deepEqual([p.owned.length, new Set(p.owned).size, p.done.length, nearest(PLAN, p)], [PLAN.items.length, PLAN.items.length, PLAN.tasks.length, undefined], `${name}, seed ${seed}: something was never reached`);
  }
}

// A fine cannot take more than there is, and nobody buys on credit, twice, or before it is for sale.
assert.equal(happened(PLAN, fresh(), 'crash').progress.coins, 0);
const rich: Progress = { ...fresh(), coins: 1000 };
assert.equal(buy(PLAN, fresh(), 'lamp'), undefined);
assert.equal(buy(PLAN, buy(PLAN, rich, 'lamp')!, 'lamp'), undefined);
assert.equal(buy(PLAN, rich, 'motor'), undefined);
assert.deepEqual(happened(PLAN, fresh(), 'parcel').news, [{ type: 'task', id: 'firstParcel' }]);
assert.deepEqual(happened(PLAN, { ...fresh(), xp: 59 }, 'island').news, [{ type: 'level', id: '2' }]);

// An update brings a task whose number has long been passed, and a thing that costs nothing is no goal to save for.
assert.deepEqual(nearest(PLAN, { ...fresh(), counts: { parcel: 150 }, done: ['firstParcel'] }), { kind: 'task', id: 'hundredParcels', have: 100, need: 100 });
const raft = { id: 'raft', cost: 0 }, poor: Progress = { ...fresh(), coins: 39 };
for (const items of [[raft, ...PLAN.items], [...PLAN.items, raft]]) assert.equal(nearest({ ...PLAN, items }, poor)?.id, 'lamp');

// A damaged save is refused, or the game would join 30 and 10 coins to 3010.
for (const wrong of [{ coins: '30' }, { coins: null }, { coins: Infinity }, { coins: -1 }, { xp: '5' }, { xp: null }, { counts: { parcel: '3' } }]) {
  assert(!isProgress({ ...fresh(), ...wrong }), JSON.stringify(wrong));
}

// Each of these mistakes in a table must be found.
const broken: [RegExp, (p: Plan) => void][] = [
  [/^item motor is never reached/, (p) => { p.items[3].needs = ['sails']; }],
  [/^item sail is never reached/, (p) => { p.items[1].needs = ['icebreaker']; }],
  [/^item crane is never reached/, (p) => { p.items[2].level = 9; }],
  [/^task fiveIslands is never reached/, (p) => { p.tasks[1].event = 'isle'; }],
  [/^nothing is bought from minute \d+ to 40/, (p) => { p.items.pop(); }],
  [/^item lamp stands twice/, (p) => { p.items.push({ id: 'lamp', cost: 60 }); }],
  [/^level 3 begins before level 2/, (p) => { p.levels = [160, 60, 320, 560]; }],
];
for (const [message, change] of broken) {
  const plan = structuredClone(PLAN);
  change(plan);
  const found = problems(plan, forecast(plan, players.balanced.perMinute, MINUTES), GAP);
  assert(found.some((f) => message.test(f)), `not found: ${message} in ${JSON.stringify(found)}`);
}

// A save from before there were tasks opens, and keeps what was bought.
const files = new Map([['progress', JSON.stringify({ version: 1, data: { coins: 30, xp: 70, counts: { parcel: 12 }, owned: ['lamp', 'sail'] } })]]);
const saves = createSaves<Progress>({ key: 'progress', version: 2, upgrades: { 1: (d) => ({ ...d, done: [] }) }, valid: isProgress }, () => ({ getItem: (k) => files.get(k) ?? null, setItem: (k, v) => { files.set(k, v); } }));
const old = saves.load();
assert('data' in old && old.data.owned.join() === 'lamp,sail' && old.data.coins === 30 && old.data.done.length === 0);
assert(saves.save(buy(PLAN, { ...old.data, coins: 200 }, 'crane')!));
