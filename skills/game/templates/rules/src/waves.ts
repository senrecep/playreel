// Waves, towers and money: how hard each wave is, worked out before anybody plays it.

/** `armour` takes away a share of the damage, 0 to 1. Speed is in tiles per second, `spacing` in seconds between two enemies. */
export interface Group { count: number; hp: number; armour?: number; speed: number; spacing: number; bounty: number }
export interface Economy {
  gold: number;
  /** The tower the forecast buys with all its money: price, damage per second, and the tiles of path it can reach. */
  tower: { cost: number; dps: number; reach: number };
  /** Share of the damage that arrives. The rest is lost to overkill and turning. A guess until a bot has measured it. */
  efficiency: number;
  clearBonus: (wave: number) => number;
}
export interface Forecast { wave: number; towers: number; needed: number; owned: number; pressure: number }

/** `pressure` is the damage per second a wave needs, divided by what the player can own by then. Above 1 is a wall. */
export function forecast(waves: Group[][], e: Economy): Forecast[] {
  let gold = e.gold, towers = 0;
  return waves.map((groups, i) => {
    const bought = Math.floor(gold / e.tower.cost);
    towers += bought;
    gold -= bought * e.tower.cost;
    const crossing = (g: Group) => e.tower.reach / g.speed;
    const real = (g: Group) => g.hp / (1 - (g.armour ?? 0));
    const window = groups.reduce((t, g) => t + g.count * g.spacing, 0) - groups.at(-1)!.spacing + Math.max(...groups.map(crossing));
    const all = groups.reduce((t, g) => t + g.count * real(g), 0) / window;
    const toughest = Math.max(...groups.map((g) => real(g) / crossing(g)));
    const needed = Math.max(all, toughest), owned = towers * e.tower.dps * e.efficiency;
    const pressure = needed / owned;
    gold += Math.min(1, 1 / pressure) * groups.reduce((t, g) => t + g.count * g.bounty, 0);
    if (pressure <= 1) gold += e.clearBonus(i + 1);
    return { wave: i + 1, towers, needed, owned, pressure };
  });
}

/** Waves that need another look. */
export function problems(plan: Forecast[]): string[] {
  const easy = plan.findIndex((p, i) => i >= 3 && [p, plan[i + 1], plan[i + 2]].every((q) => q && q.pressure < 0.6));
  return [
    ...plan.filter((p) => p.pressure > 1).slice(0, 1).map((p) => `wave ${p.wave} is a wall: pressure ${p.pressure.toFixed(2)}`),
    ...(easy >= 0 ? [`from wave ${plan[easy].wave} on it is too easy: the money grew faster than the enemies`] : []),
  ];
}

export interface Point { x: number; y: number }
/** The place after `walked` along a path. Keep only `walked` in an enemy: corners cost no time, and the highest number is the first in line. */
export function along(path: Point[], walked: number): Point {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked <= length) return { x: a.x + ((b.x - a.x) * walked) / length, y: a.y + ((b.y - a.y) * walked) / length };
    walked -= length;
  }
  return path.at(-1)!;
}
