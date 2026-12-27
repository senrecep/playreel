// Occlusion culling for a town: what stands behind walls is not drawn. No engine and no picture is needed, only the plan.
// Around the eye lie 1024 directions. Each keeps the steepest line that a wall blocks there. A box that stays under that line in all its directions cannot be seen.
// It holds for a world where things stand on the ground and the eye is lower than the roofs. It does not know bridges, and it takes a gap narrower than one direction (1 m at 160 m) for closed.

export interface Box { min: [number, number]; max: [number, number]; top: number }
/** Corners on the ground, in order around it, and its height. It must be closed: no arch, no gate, no glass. */
export interface Wall { corners: [number, number][]; top: number }

const COLUMNS = 1024, TURN = Math.PI * 2;

export function createOcclusion(walls: Wall[], boxes: Box[], reach = 320) {
  const steep = new Float32Array(COLUMNS), dx = new Float32Array(COLUMNS), dz = new Float32Array(COLUMNS), hidden = new Uint8Array(boxes.length);
  for (let c = 0; c < COLUMNS; c++) { dx[c] = Math.cos(((c + 0.5) / COLUMNS) * TURN); dz[c] = Math.sin(((c + 0.5) / COLUMNS) * TURN); }
  const wallFar = new Float32Array(walls.length), boxNear = new Float32Array(boxes.length), wallOrder = walls.map((_, i) => i), boxOrder = boxes.map((_, i) => i);
  const byWall = (a: number, b: number) => wallFar[a] - wallFar[b], byBox = (a: number, b: number) => boxNear[a] - boxNear[b];
  const column = (x: number, z: number) => (Math.atan2(z, x) / TURN) * COLUMNS;

  function raise(wall: Wall, x: number, y: number, z: number): void {
    const n = wall.corners.length;
    for (let i = 0; i < n; i++) {
      const a = wall.corners[i], b = wall.corners[(i + 1) % n], ax = a[0], az = a[1], bx = b[0], bz = b[1], px = ax - x, pz = az - z, ex = bx - ax, ez = bz - az, cross = px * ez - pz * ex;
      let from = column(px, pz), to = column(bx - x, bz - z);
      if (to < from) { const swap = from; from = to; to = swap; }
      if (to - from > COLUMNS / 2) { const swap = from; from = to; to = swap + COLUMNS; }
      for (let c = Math.ceil(from - 0.5); c <= to - 0.5; c++) {
        const k = (c + COLUMNS) % COLUMNS, far = cross / (dx[k] * ez - dz[k] * ex); // where this direction meets this side of the wall
        if (far > 0.01) steep[k] = Math.max(steep[k], (wall.top - y) / far);
      }
    }
  }
  function covered(box: Box, x: number, y: number, z: number, near: number): boolean {
    if (near < 0.01) return false;
    let low = Infinity, high = -Infinity;
    const middle = column((box.min[0] + box.max[0]) / 2 - x, (box.min[1] + box.max[1]) / 2 - z);
    for (let i = 0; i < 4; i++) {
      let c = column((i & 1 ? box.max : box.min)[0] - x, (i & 2 ? box.max : box.min)[1] - z);
      if (c - middle > COLUMNS / 2) c -= COLUMNS; else if (middle - c > COLUMNS / 2) c += COLUMNS;
      low = Math.min(low, c); high = Math.max(high, c);
    }
    const line = (box.top - y) / near;
    for (let c = Math.floor(low) - 1; c <= high + 1; c++) if (steep[(c + 2 * COLUMNS) % COLUMNS] < line) return false;
    return true;
  }

  return {
    /** 1 for each box that cannot be seen from here. Boxes nearer than `keep` always stay, because they may throw a shadow into the picture. */
    look(x: number, y: number, z: number, keep = 0): Uint8Array {
      steep.fill(-Infinity);
      for (let i = 0; i < walls.length; i++) {
        const { corners } = walls[i];
        let far = 0;
        for (let k = 0; k < corners.length; k++) { const a = corners[k][0] - x, b = corners[k][1] - z; far = Math.max(far, a * a + b * b); }
        wallFar[i] = Math.sqrt(far);
      }
      for (let i = 0; i < boxes.length; i++) {
        const { min, max } = boxes[i], a = Math.max(min[0] - x, 0, x - max[0]), b = Math.max(min[1] - z, 0, z - max[1]);
        boxNear[i] = Math.sqrt(a * a + b * b);
      }
      wallOrder.sort(byWall); boxOrder.sort(byBox);
      let next = 0;
      // From near to far: a box is asked only about walls that end before it begins.
      for (let k = 0; k < boxOrder.length; k++) {
        const i = boxOrder[k];
        while (next < wallOrder.length && wallFar[wallOrder[next]] <= boxNear[i] && wallFar[wallOrder[next]] < reach) raise(walls[wallOrder[next++]], x, y, z);
        hidden[i] = boxNear[i] > keep && covered(boxes[i], x, y, z, boxNear[i]) ? 1 : 0;
      }
      return hidden;
    },
  };
}
