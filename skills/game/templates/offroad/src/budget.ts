// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 465 draws, 14.5 million triangles. At a pool it took 17 to 19 ms: over the limit, see references/offroad.md.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 16.7, draws: 560, triangles: 17_500_000, megabytes: 2 };
