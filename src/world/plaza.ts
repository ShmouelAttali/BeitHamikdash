import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { AZARA, PLACEMENT } from './measurements';
import { photo } from './photoTextures';
import { weatherStone } from './stoneShader';
import { pavingTexture } from './textures';

/**
 * The paving of Har HaBayit. "The whole of the open court was paved with stones of all sorts and
 * colours" (Josephus, Wars 5:5:2), and tiles of cut coloured stone in patterns of squares,
 * triangles and stars were found in the earth that came from there.
 *
 * ASSUMPTION: the layout. Large flagstones in fields between paler bands; a broad way from each
 * gate toward the Mikdash; patterned coloured floors under the colonnade, with a dark border.
 *
 * The floor is cut along lines into rectangles, each of one kind of paving, so no two lie over
 * one another and nothing flickers.
 */

type Kind = 'field' | 'band' | 'way' | 'border' | 'pattern';
interface Rect { x0: number; x1: number; z0: number; z1: number; kind: Kind }

const C = PLACEMENT.northZ + AZARA.width / 2;
const BAND = 1.6;
const EVERY = 36;

/** Coloured stone cut into shapes: a 4 × 4 amot tile, repeating. */
function patternTexture(): CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const CREAM = [206, 192, 166];
  const RED = [156, 106, 84];
  const DARK = [112, 104, 98];
  const OCHRE = [188, 160, 118];
  const poly = (col: number[], ...p: [number, number][]) => {
    const v = 0.92 + rnd() * 0.16;
    g.fillStyle = `rgb(${col.map((k) => Math.round(k * v)).join(',')})`;
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(70,58,44,0.55)';
    g.lineWidth = 1.6;
    g.stroke();
  };
  const star = (x: number, y: number, s: number, a: number[], b: number[]) => {
    // an eight-pointed star of squares and triangles in a square of side s
    const [q, h] = [s / 4, s / 2];
    poly(CREAM, [x, y], [x + s, y], [x + s, y + s], [x, y + s]);
    poly(a, [x + q, y + q], [x + 3 * q, y + q], [x + 3 * q, y + 3 * q], [x + q, y + 3 * q]);
    poly(CREAM, [x + h, y + q], [x + 3 * q, y + h], [x + h, y + 3 * q], [x + q, y + h]);
    poly(b, [x + h, y + q * 1.5], [x + q * 2.5, y + h], [x + h, y + q * 2.5], [x + q * 1.5, y + h]);
    for (const [ax, ay, bx, by, cx, cy] of [
      [q, q, h, 0, 3 * q, q], [3 * q, q, s, h, 3 * q, 3 * q], [3 * q, 3 * q, h, s, q, 3 * q], [q, 3 * q, 0, h, q, q],
    ]) poly(b, [x + ax, y + ay], [x + bx, y + by], [x + cx, y + cy]);
    for (const [ox, oy] of [[0, 0], [3 * q, 0], [3 * q, 3 * q], [0, 3 * q]]) poly(OCHRE, [x + ox, y + oy], [x + ox + q, y + oy], [x + ox + q, y + oy + q], [x + ox, y + oy + q]);
  };
  const H = S / 2;
  star(0, 0, H, RED, DARK);
  star(H, H, H, RED, DARK);
  star(H, 0, H, DARK, RED);
  star(0, H, H, DARK, RED);
  // grain and wear
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '255,245,225' : '60,48,36'},${rnd() * 0.1})`;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** The floor. `half`: half the mount's width; `stav`: how deep the colonnade is; the gates' places along each wall. */
export function buildPaving(half: number, stav: number, gates: Record<'east' | 'west' | 'north' | 'south', { at: number }[]>): Group {
  const inner = half - stav;
  const over: Rect[] = []; // the later ones lie over the earlier
  over.push({ x0: -half, x1: half, z0: -half, z1: half, kind: 'pattern' });
  over.push({ x0: -inner, x1: inner, z0: -inner, z1: inner, kind: 'border' });
  const f = inner - 2.2;
  over.push({ x0: -f, x1: f, z0: -f, z1: f, kind: 'field' });
  const lines: number[] = [];
  for (let v = -f + EVERY; v < f - EVERY / 2; v += EVERY) lines.push(v);
  for (const v of lines) {
    over.push({ x0: v, x1: v + BAND, z0: -f, z1: f, kind: 'band' }, { x0: -f, x1: f, z0: v, z1: v + BAND, kind: 'band' });
  }
  // the ways from the gates run in to the Mikdash, or to the line of its near wall
  const w = 6;
  const way = (r: Omit<Rect, 'kind'>) => {
    const alongX = r.x1 - r.x0 > r.z1 - r.z0;
    over.push(alongX ? { ...r, z0: r.z0 - 1, z1: r.z1 + 1, kind: 'border' } : { ...r, x0: r.x0 - 1, x1: r.x1 + 1, kind: 'border' }, { ...r, kind: 'way' });
  };
  for (const g of gates.south) way({ x0: g.at - w, x1: g.at + w, z0: C, z1: half });
  for (const g of gates.north) way({ x0: g.at - w, x1: g.at + w, z0: -half, z1: C });
  for (const g of gates.east) way({ x0: 0, x1: half, z0: g.at - w, z1: g.at + w });
  for (const g of gates.west) way({ x0: -half, x1: 0, z0: g.at - w, z1: g.at + w });

  // cut along every edge
  const cuts = (k: ('x0' | 'x1' | 'z0' | 'z1')[]) => [...new Set(over.flatMap((r) => k.map((q) => r[q])))].sort((a, b) => a - b);
  const xs = cuts(['x0', 'x1']);
  const zs = cuts(['z0', 'z1']);
  const slabs = photo('rock_tile_floor') ?? { ...pavingTexture(), size: 14 };
  const smooth = photo('marble_01') ?? slabs;
  const TILE: Record<Kind, number> = { field: slabs.size, band: smooth.size, way: smooth.size * 1.3, border: smooth.size, pattern: 4 };
  const geo = new Map<Kind, { pos: number[]; uv: number[]; idx: number[] }>();
  const kindAt = (x: number, z: number): Kind => {
    for (let i = over.length - 1; i >= 0; i--) {
      const r = over[i];
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r.kind;
    }
    return 'field';
  };
  const hash = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < zs.length; j++) {
      const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
      if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4) continue;
      const kind = kindAt((x0 + x1) / 2, (z0 + z1) / 2);
      let o = geo.get(kind);
      if (!o) geo.set(kind, (o = { pos: [], uv: [], idx: [] }));
      const at = o.pos.length / 3;
      const T = TILE[kind];
      // each field's stones are laid another way round and start elsewhere, so the fields differ
      const px = Math.floor(((x0 + x1) / 2 + f) / EVERY);
      const pz = Math.floor(((z0 + z1) / 2 + f) / EVERY);
      const [turn, su, sv] = kind === 'field' ? [Math.floor(hash(px, pz) * 4), hash(pz, px + 9), hash(px + 5, pz + 3)] : [0, 0, 0];
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) {
        o.pos.push(x, 0, z);
        const [u, v] = [x / T, z / T];
        const [a, b] = [[u, v], [-v, u], [-u, -v], [v, -u]][turn];
        o.uv.push(a + su, b + sv);
      }
      o.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }

  // (the smooth slabs' photo is yellowish: a colour that leans to blue brings them to limestone)
  const stone = (tex: typeof slabs, color: [number, number, number], patches: number) => {
    const m = new MeshStandardMaterial({ map: tex.map, roughnessMap: tex.roughnessMap, normalMap: tex.normalMap });
    m.color.setRGB(...color);
    weatherStone(m, { patches });
    return m;
  };
  const pattern = new MeshStandardMaterial({ map: patternTexture(), roughness: 0.55 });
  weatherStone(pattern, { patches: 0.35 });
  const mats: Record<Kind, MeshStandardMaterial> = {
    field: stone(slabs, [1, 0.93, 0.83], 0.45),
    band: stone(smooth, [1.32, 1.36, 1.62], 0.3),
    way: stone(smooth, [1.22, 1.26, 1.48], 0.35),
    border: stone(smooth, [0.62, 0.53, 0.55], 0.3),
    pattern,
  };
  const group = new Group();
  for (const [kind, o] of geo) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(o.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(o.pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(o.uv), 2));
    g.setIndex(o.idx);
    const m = new Mesh(g, mats[kind]);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
