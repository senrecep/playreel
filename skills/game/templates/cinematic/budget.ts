// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 78 draws, 2.6 million triangles, most of them grass.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 7, draws: 100, triangles: 3_100_000, megabytes: 2 };
