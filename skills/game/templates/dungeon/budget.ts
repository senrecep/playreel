// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 503 draws, 21.4 million triangles, most of them the army in three shadows.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 15, draws: 600, triangles: 26_000_000, megabytes: 2 };
