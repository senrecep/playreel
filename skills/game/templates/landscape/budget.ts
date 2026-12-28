// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 156 draws, 8.5 million triangles, most of them trees.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 11, draws: 190, triangles: 10_000_000, megabytes: 2 };
