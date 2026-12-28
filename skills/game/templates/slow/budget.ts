// What this scene may cost: a fifth more than it does. Counted by tests/budget.spec.ts: 285 draws with WebGL 2, 479 with WebGPU, 0.8 million triangles.
// Far too much for a phone: "A phone" on the page of this scene, or "Fewer pixels" in fast.md.
export const BUDGET = { device: 'a desktop with an RTX 4060, at 2560x1440', ms: 5, draws: 600, triangles: 1_000_000, megabytes: 2 };
