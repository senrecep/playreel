// Every number a designer would change. Run, jump and gravity stand in JUMP in levels.ts, because the proof of the level reads them there.
export const TUNING = {
  width: 960, height: 540,
  half: 15, tall: 38, // The body, in pixels: half its width and its height. Narrower than a tile of 48, or he falls into no gap.
  late: 0.1, early: 0.12, // So long after the edge a jump still counts, and so long before the ground a press does.
  cut: 0.45, // A key that is let go leaves this much of the speed upwards: a short press is a small hop.
  spikes: 26, // So high they are drawn, and so high they hurt.
  lives: 3,
};
