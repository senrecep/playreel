// Level of detail and draw call batching in one: every thing of one material in one BatchedMesh, near ones with all their triangles and far ones with few.
// Written for WebGPURenderer of three.js 0.187.0. There, equal things that follow each other in the batch become one draw with many instances.
import * as THREE from 'three/webgpu';
import { batchColor, Fn, interleavedGradientNoise, screenCoordinate } from 'three/tsl';

export interface Kind { levels: THREE.BufferGeometry[] }

/** While a thing changes its level, near and far one are both drawn, and each leaves out the pixels of the other: `update` writes the share into the alpha of the colour. */
const fade = Fn(() => {
  const share = batchColor.a, dots = interleavedGradientNoise(screenCoordinate.xy);
  return share.greaterThanEqual(0).select(dots.lessThan(share), dots.greaterThanEqual(share.negate()));
});
/** A batch takes shapes with an index only, and some of three have none, such as the icosahedron. */
const indexed = (g: THREE.BufferGeometry) => (g.index ? g : g.clone().setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)));

/**
 * `limits` are distances for a thing of 1 m: a thing of 4 m changes four times as far away. `band` is the part of that distance in which one level fades into the other. With 0 it jumps.
 * Put equal kinds one after the other, or each becomes a draw of its own.
 */
export function createLevels(material: THREE.Material, wanted: Kind[], places: { kind: number; matrix: THREE.Matrix4; tint: THREE.Color }[], limits = [9, 26], band = 0.12) {
  const kinds = wanted.map(({ levels }) => ({ levels: levels.map(indexed) }));
  const count = kinds.reduce((n, k) => n + k.levels.reduce((m, g) => m + g.attributes.position.count, 0), 0), order = kinds.reduce((n, k) => n + k.levels.reduce((m, g) => m + g.index!.count, 0), 0);
  const many = kinds.some((k) => k.levels.length > 1);
  const mesh = new THREE.BatchedMesh(places.length * (many ? 2 : 1), count, order, material);
  if (many && band > 0) { const m = material as THREE.NodeMaterial, own = m.maskNode as any; m.maskNode = (own ? own.and(fade()) : fade()) as any; }
  mesh.sortObjects = false; // sorted from near to far, equal things would not follow each other
  const shapes = kinds.map((kind) => kind.levels.map((g) => mesh.addGeometry(g))), tint = new THREE.Vector4(), centre = new THREE.Vector3();
  const spots = places.map(({ kind, matrix, tint: c }) => {
    const id = mesh.addInstance(shapes[kind][0]), size = kinds[kind].levels[0].boundingSphere ?? (kinds[kind].levels[0].computeBoundingSphere(), kinds[kind].levels[0].boundingSphere!);
    mesh.setMatrixAt(id, matrix); mesh.setColorAt(id, tint.set(c.r, c.g, c.b, 1) as any);
    centre.setFromMatrixPosition(matrix);
    return { kind, id, ghost: -1, x: centre.x, y: centre.y, z: centre.z, size: size.radius * matrix.getMaxScaleOnAxis(), level: 0, share: 1, shown: true, both: false, c };
  });
  // The second thing of each place is drawn only while it changes its level.
  if (many) spots.forEach((spot, i) => { spot.ghost = mesh.addInstance(shapes[spot.kind][1] ?? shapes[spot.kind][0]); mesh.setMatrixAt(spot.ghost, places[i].matrix); mesh.setColorAt(spot.ghost, tint.set(spot.c.r, spot.c.g, spot.c.b, 1) as any); mesh.setVisibleAt(spot.ghost, false); });

  return {
    mesh,
    /** Each frame. `sharp` is 1 for 1440 lines and a view of 55 degrees: smaller for a small screen. */
    update(eye: THREE.Vector3, sharp = 1, hidden?: (index: number) => boolean): void {
      for (let i = 0; i < spots.length; i++) {
        const p = spots[i], shown = !hidden?.(i), own = shapes[p.kind];
        if (p.shown !== shown) mesh.setVisibleAt(p.id, p.shown = shown);
        if (own.length === 1 || !(shown || p.both)) continue;
        const far = Math.sqrt((p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2) / (p.size * sharp);
        let level = 0, share = 1;
        for (let l = 0; l < own.length - 1; l++) {
          const from = limits[l] * (1 - band / 2), to = limits[l] * (1 + band / 2);
          if (far >= to) level = l + 1;
          else if (far > from && band > 0) { level = l; share = 1 - (far - from) / (to - from); }
        }
        const both = shown && share < 1;
        if (p.both !== both) mesh.setVisibleAt(p.ghost, p.both = both);
        if (level !== p.level) { mesh.setGeometryIdAt(p.id, own[level]); if (level + 1 < own.length) mesh.setGeometryIdAt(p.ghost, own[level + 1]); p.level = level; }
        if (share !== p.share) {
          // The share goes into the alpha of the colour. The other level gets it below zero and draws exactly the pixels that this one leaves out.
          mesh.setColorAt(p.id, tint.set(p.c.r, p.c.g, p.c.b, share) as any);
          mesh.setColorAt(p.ghost, tint.set(p.c.r, p.c.g, p.c.b, -share) as any);
          p.share = share;
        }
      }
    },
  };
}
