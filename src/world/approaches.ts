import { ExtrudeGeometry, Path, Shape, type BufferGeometry } from 'three';
import { AZARA, PLACEMENT } from './measurements';
import { terrainHeight } from './terrain';

/**
 * How one came up to the gates of Har HaBayit from outside. The Mishnah names the gates and what
 * they were for (Middot 1:3); the player doesn't walk out there, so this is only seen, from the
 * gates and from the air.
 *  - Shushan, the east: "they made a ramp from Har HaBayit to Har HaMishchah, arches upon arches, an
 *    arch over each pier" (Parah 3:6), for the Kohen who burns the Parah and all who go with it.
 *    ASSUMPTION: its width, the spans, its parapets, that it runs level, and that it always stood.
 *  - Kiponos, the west: a bridge over the valley to the Upper City. Josephus tells of a western gate
 *    with "a passage over the intermediate valley" (Antiquities 15:11:5). ASSUMPTION: that it was this gate.
 *  - Tadi, the north: a few broad steps, the ground there being high (terrain.ts). ASSUMPTION.
 *  - Chulda, the south: one broad stair for both gates, in flights with landings. ASSUMPTION: its
 *    size (a broad stair is still to be seen there).
 */
const FACE = 256; // the outer face of the walls of Har HaBayit
const C = PLACEMENT.northZ + AZARA.width / 2; // the gates of the east and west are on this line
type Box = (w: number, h: number, d: number, tile: number) => BufferGeometry;

const SPAN = 24;
const PIER = 6;
const BAY = SPAN + PIER;
const DECK = 14;

/** How far out from the wall the ground comes up to the level of the gates. */
function reach(dir: 1 | -1): number {
  for (let u = 40; u < 1400; u += 5) if (terrainHeight(dir * (FACE + u), C) > -0.5) return u + 12;
  return 1400;
}
export const BRIDGES = { east: reach(1), west: reach(-1) };

/** Is this under or beside one of the bridges, or where it comes to land? (nothing is built or planted there) */
export function onBridge(x: number, z: number, margin: number): boolean {
  if (Math.abs(z - C) > DECK / 2 + margin) return false;
  return x > 0 ? x > 250 && x < FACE + BRIDGES.east + 30 : x < -250 && x > -FACE - BRIDGES.west - 30;
}

function bridge(dir: 1 | -1, length: number, tiers: number, box: Box, tile: number, out: BufferGeometry[]): void {
  const X = (u: number) => dir * (FACE + u);
  const put = (u0: number, u1: number, y0: number, y1: number, z0: number, z1: number) => {
    const g = box(u1 - u0, y1 - y0, z1 - z0, tile);
    g.translate(X((u0 + u1) / 2), (y0 + y1) / 2, (z0 + z1) / 2);
    out.push(g);
  };
  const w = DECK / 2;
  put(0, length, -1.5, 0, C - w, C + w);
  for (const s of [-1, 1]) {
    const z = C + s * (w - 0.5);
    put(0, length, 0, 1.8, z - 0.5, z + 0.5);
    put(0, length, 1.8, 2.1, z - 0.7, z + 0.7);
    put(0, length, -1.9, -1.1, C + s * w - 0.4, C + s * w + 0.4); // a band along the deck
  }
  const lowest = (u0: number, u1: number) => {
    let y = Infinity;
    for (let u = u0; u <= u1; u += 5) for (const z of [C - w, C, C + w]) y = Math.min(y, terrainHeight(X(u), z));
    return y;
  };
  /** a row of arches with its top at `top`, each bay's piers going down to `foot` or into the ground */
  const row = (start: number, top: number, foot: number) => {
    const r = SPAN / 2;
    const spring = top - 3 - r;
    for (let u0 = start; u0 < length; u0 += BAY) {
      const ground = lowest(Math.max(0, u0), u0 + BAY);
      if (ground > top) continue;
      const bottom = Math.min(spring - 1, Math.max(foot, ground - 6));
      const c = u0 + BAY / 2;
      const s = new Shape();
      s.moveTo(u0, bottom);
      s.lineTo(u0 + PIER / 2, bottom);
      s.lineTo(u0 + PIER / 2, spring);
      const arc = new Path().absarc(c, spring, r, Math.PI, 0, true).getPoints(14);
      for (const p of arc) s.lineTo(p.x, p.y);
      s.lineTo(u0 + BAY - PIER / 2, bottom);
      s.lineTo(u0 + BAY, bottom);
      s.lineTo(u0 + BAY, top);
      s.lineTo(u0, top);
      s.closePath();
      const g = new ExtrudeGeometry(s, { depth: DECK - 1.5, bevelEnabled: false });
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
      if (dir < 0) g.rotateY(Math.PI).translate(-FACE, 0, C + (DECK - 1.5) / 2);
      else g.translate(FACE, 0, C - (DECK - 1.5) / 2);
      out.push(g);
    }
  };
  if (tiers === 1) row(0, -1.5, -Infinity);
  else {
    // "an arch over each pier": the upper arches stand half a bay on from the lower ones
    const mid = -46;
    row(0, -1.5, mid);
    row(-BAY / 2, mid, -Infinity);
    for (const s of [-1, 1]) {
      let end = 0;
      while (end < length && lowest(end, end + 5) < mid) end += 5;
      put(0, end, mid - 0.6, mid + 0.6, C + s * (w - 0.75) - 0.5, C + s * (w - 0.75) + 0.5);
    }
  }
}

export function buildApproaches(box: Box, tile: number, out: BufferGeometry[]): void {
  bridge(1, BRIDGES.east, 2, box, tile, out);
  bridge(-1, BRIDGES.west, 1, box, tile, out);

  const solid = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const g = box(x1 - x0, y1 - y0, z1 - z0, tile);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    out.push(g);
  };
  // Tadi: a landing before the gate, and broad steps down to the ground on three sides
  for (let i = 0; i < 9; i++) {
    const k = i * 0.9;
    solid(-12 - k, 12 + k, -i * 0.5 - (i === 8 ? 8 : 0.55), -i * 0.5, -FACE - 6 - k, -FACE);
  }

  // Chulda: a landing before the gates, then flights of twelve steps with a landing after each
  {
    const [x0, x1] = [-125, 65];
    const RISE = 0.5;
    const TREAD = 0.55;
    const STEPS = 12;
    const REST = 5;
    let y = 0;
    let z = FACE;
    const cheek = (za: number, zb: number, top: number) => {
      for (const x of [x0 - 1.5, x1]) solid(x, x + 1.5, -75, top + 2, za, zb);
    };
    solid(x0, x1, -75, y, z, z + 7);
    cheek(z, z + 7, y);
    z += 7;
    const ground = () => Math.min(...[x0, (x0 + x1) / 2, x1].map((x) => terrainHeight(x, z)));
    while (y > ground() && y > -60) {
      const from = z;
      const high = y;
      for (let i = 0; i < STEPS; i++) {
        y -= RISE;
        const deep = i < STEPS - 1 ? TREAD : REST;
        solid(x0, x1, y - (i < STEPS - 1 ? 1 : 30), y, z, z + deep);
        z += deep;
      }
      // the side walls go down with the steps, half a flight at a time
      const half = from + (STEPS / 2) * TREAD;
      cheek(from, half, high);
      cheek(half, z - REST, high - (STEPS / 2) * RISE);
      cheek(z - REST, z, y);
    }
  }
}
