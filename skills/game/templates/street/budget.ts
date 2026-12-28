// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 243 draws, 3.1 million triangles.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 13, draws: 300, triangles: 3_800_000, megabytes: 2 };
