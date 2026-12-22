import { BoxGeometry, BufferAttribute, type BufferGeometry } from 'three';

/**
 * A box whose texture coordinates are in world units / `tile`, so a stone
 * texture keeps the same real-world size on every wall regardless of length.
 * With `at` (the box's centre in the world) the coordinates run on from box to box, so the
 * courses of a wall made of several boxes line up; without it they start at the box's centre.
 */
export function worldBox(w: number, h: number, d: number, tile: number, at: [number, number, number] = [0, 0, 0]): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  const pos = g.getAttribute('position') as BufferAttribute;
  const nor = g.getAttribute('normal') as BufferAttribute;
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + at[0];
    const y = pos.getY(i) + at[1];
    const z = pos.getZ(i) + at[2];
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true;
  return g;
}
