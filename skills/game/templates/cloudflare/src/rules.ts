// What the game and the server must agree on. Both import this file. No engine, no page, no Cloudflare.

export const RULES = {
  /** Raise it when messages or rules change. A page with another number is told to load the new version. */
  protocol: 1,
  players: 8,
  /** Units a second. */
  speed: 4,
  /** Distance a player may catch up after a slow moment: one second of walking. */
  reach: 4,
  world: { width: 100, height: 100 },
  start: { x: 50, y: 50 },
};

export interface Point { x: number; y: number }

/** How far this player may go now. It fills with time by the clock of the server and never above `reach`. */
export const reachNow = (left: number, ms: number) => Math.min(RULES.reach, left + (ms / 1000) * RULES.speed);

/** Add your walls here. The numbers come from outside: they can be text, NaN or missing. */
export function canMove(from: Point, to: Point, reach: number): boolean {
  return Number.isFinite(to.x) && Number.isFinite(to.y)
    && to.x >= 0 && to.y >= 0 && to.x <= RULES.world.width && to.y <= RULES.world.height
    && Math.hypot(to.x - from.x, to.y - from.y) <= reach + 1e-6;
}

export interface Save { level: number; coins: number }

/** Returns only the known fields, or null. Players can write what they like into a save, so never rank them by it. */
export function readSave(data: any): Save | null {
  const whole = (n: unknown, low: number, high: number) => Number.isInteger(n) && (n as number) >= low && (n as number) <= high;
  if (!whole(data?.level, 1, 99) || !whole(data?.coins, 0, 1e6)) return null;
  return { level: data.level, coins: data.coins };
}
