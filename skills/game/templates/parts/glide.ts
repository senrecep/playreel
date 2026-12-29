// A camera for a view from the side or from above, in 2D or 3D: damping, a dead zone and a look ahead. Pure maths in fixed steps: no engine, no page and no clock.
// Behind a figure that a hand steers take follow.ts.

/** Starting values from taste, in the lengths of your rules: here pixels on a field 540 high. Each pair is across, then up and down. */
export const GLIDE = {
  zone: [60, 100], // The dead zone: so far from the middle he may go before anything moves. Higher than a jump, or the picture jumps too and stays up there when he has landed.
  quick: [6, 4], // Damping: how quickly it follows. More is stiffer.
  ahead: 0.35, turn: 2.5, most: [160, 80], // Look-ahead: seconds of his way, how quickly it changes sides, and the most.
};

/** Plain data, for the state of the rules. The view needs only `at`, the middle of the picture. For a cut to another place make a new one. */
export interface Glide { at: [number, number]; goal: [number, number]; way: [number, number] }
export const createGlide = (x: number, y: number): Glide => ({ at: [x, y], goal: [x, y], way: [0, 0] });

/** One step. Call it after the figure has moved. */
export function glide(eye: Glide, x: number, y: number, dt: number, look = GLIDE): void {
  const { at, goal, way } = eye;
  for (const i of [0, 1]) {
    const off = [x, y][i] - goal[i], push = off - Math.max(-look.zone[i], Math.min(look.zone[i], off)), pushes = Math.abs(push) > 1e-6, most = look.most[i], rest = most + look.zone[i];
    goal[i] += push; // He pushes the edge of the zone along. Inside of it the goal stands still.
    if (pushes) way[i] += (push / dt - way[i]) * (1 - Math.exp(-look.turn * dt));
    // It aims further ahead by speed / quick, or a soft follower would stay that far behind: "Even on every screen" in feel.md.
    // When he stops it glides on by as much and stays there. Let go, the look ahead would slide back under a figure that stands still, and swing with each tap.
    const behind = way[i] / look.quick[i], lead = Math.max(-most, Math.min(most, way[i] * look.ahead)) + behind, ahead = pushes ? lead : Math.max(-rest, Math.min(rest, lead));
    at[i] += (goal[i] + ahead - at[i]) * (1 - Math.exp(-look.quick[i] * dt));
  }
}
