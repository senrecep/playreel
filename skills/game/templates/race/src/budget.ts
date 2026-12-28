// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 278 draws, 7.6 million triangles.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 13, draws: 340, triangles: 9_200_000, megabytes: 2 };
