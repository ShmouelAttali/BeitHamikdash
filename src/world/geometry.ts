import { BoxGeometry, BufferAttribute, type BufferGeometry } from 'three';

/**
 * A box whose texture coordinates are in world units / `tile`, so a stone
 * texture keeps the same real-world size on every wall regardless of length.
 */
export function worldBox(w: number, h: number, d: number, tile: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  const pos = g.getAttribute('position') as BufferAttribute;
  const nor = g.getAttribute('normal') as BufferAttribute;
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true;
  return g;
}
