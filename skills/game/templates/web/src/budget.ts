// What this game may cost. Agreed before the first line of code: "The budget" in brief.md of playreel:playreel. tests/budget.spec.ts fails when a picture or the page costs more.
// Take things away before you raise a number, and raise it only when the person knows for which machine that is.
export const BUDGET = {
  device: 'a phone of a few years ago', // the weakest one that must play it
  ms: 11, // one picture on it, of the 16.7 that 60 pictures a second leave. No page test can see this: scripts/measure.mjs --limit 11
  draws: 100,
  triangles: 200_000,
  megabytes: 5, // the first download, checked with PLAYREEL_BUILD=1
};
