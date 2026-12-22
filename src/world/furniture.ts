import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, DataTexture, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh,
  RepeatWrapping, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material, type MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox } from './geometry';

/**
 * Shapes for the vessels and tables: moulded tops, turned legs, rings, crowns, and round columns.
 * Every function returns plain geometry (position, normal, uv, index); `joined` makes one mesh of
 * many, so a vessel stays a draw call or two.
 *
 * ASSUMPTION: the look of the mouldings, legs and ornaments (after furniture and stonework found
 * in Jerusalem from that time). The measures and the named parts come from the sources given
 * where each vessel is built (vessels.ts).
 */

type Pt = [number, number];

/** One mesh of many shapes. */
export function joined(parts: BufferGeometry[], mat: Material): Mesh {
  const g = mergeGeometries(parts.map((p) => {
    p.clearGroups();
    return p;
  }))!;
  for (const p of parts) p.dispose();
  const m = new Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export const at = (g: BufferGeometry, x: number, y: number, z: number): BufferGeometry => g.translate(x, y, z);

/**
 * A profile carried round a rectangle with half sizes hx, hz, with mitred corners. The profile's
 * points are [out from the rectangle, height], going up the outside. `cap` closes top and bottom.
 */
export function sweepRect(hx: number, hz: number, profile: Pt[], cap = true, tile = 2): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const quad = (p: number[][], n: number[], uvs: number[][]) => {
    const f = pos.length / 3;
    p.forEach((q, i) => {
      pos.push(...q);
      nor.push(...n);
      uv.push(uvs[i][0] / tile, uvs[i][1] / tile);
    });
    const [a, b, c] = p;
    const u = b.map((v, k) => v - a[k]);
    const w = c.map((v, k) => v - a[k]);
    const d = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    if (d >= 0) idx.push(f, f + 1, f + 2, f, f + 2, f + 3);
    else idx.push(f, f + 2, f + 1, f, f + 3, f + 2);
  };
  let run = 0;
  for (let i = 0; i + 1 < profile.length; i++) {
    const [o0, y0] = profile[i];
    const [o1, y1] = profile[i + 1];
    const len = Math.hypot(o1 - o0, y1 - y0);
    if (len < 1e-6) continue;
    const no = (y1 - y0) / len;
    const ny = -(o1 - o0) / len;
    for (const s of [-1, 1]) {
      const [xa, za, xb, zb] = [hx + o0, hz + o0, hx + o1, hz + o1];
      quad([[s * xa, y0, -za], [s * xa, y0, za], [s * xb, y1, zb], [s * xb, y1, -zb]], [s * no, ny, 0], [[-za, run], [za, run], [zb, run + len], [-zb, run + len]]);
      quad([[-xa, y0, s * za], [xa, y0, s * za], [xb, y1, s * zb], [-xb, y1, s * zb]], [0, ny, s * no], [[-xa, run], [xa, run], [xb, run + len], [-xb, run + len]]);
    }
    run += len;
  }
  if (cap) {
    for (const [[o, y], n] of [[profile[0], -1], [profile[profile.length - 1], 1]] as const) {
      const [x, z] = [hx + o, hz + o];
      quad([[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], [0, n, 0], [[-x, -z], [x, -z], [x, z], [-x, z]]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/** A turned shape: [radius, height] points, bottom to top. */
export const turned = (pts: Pt[], segments = 18): BufferGeometry => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), segments);

/** A box by its corners. */
export const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 2): BufferGeometry =>
  worldBox(x1 - x0, y1 - y0, z1 - z0, tile).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** A turned table leg of height h and radius about r, with a square block at its top. */
export function leg(h: number, r: number): BufferGeometry[] {
  const k = Math.min(1, h / 1.2);
  const foot = 0.16 * k;
  const top = h - 0.26 * k;
  const mid = foot + (top - foot) * 0.55;
  return [
    turned([[0, 0], [r * 0.8, 0], [r * 1.25, foot * 0.35], [r * 1.2, foot * 0.7], [r * 0.6, foot], [r * 0.95, foot + 0.02], [r * 0.95, foot + 0.05],
      [r * 0.55, foot + 0.09], [r * 0.7, mid - 0.09], [r * 1.05, mid - 0.05], [r * 1.25, mid], [r * 1.05, mid + 0.05], [r * 0.75, mid + 0.09],
      [r * 0.95, top - 0.07], [r * 1.2, top - 0.05], [r * 1.2, top - 0.02], [r * 0.9, top]], 16),
    block(-r * 1.15, r * 1.15, top, h, -r * 1.15, r * 1.15),
  ];
}

/** A table: moulded top, a rail under it and four turned legs. Stands on y = 0, centred. */
export function table(w: number, d: number, h: number, r = 0.075): BufferGeometry[] {
  const out: BufferGeometry[] = [
    sweepRect(w / 2 - 0.06, d / 2 - 0.06, [[-0.04, h - 0.15], [0, h - 0.13], [0.01, h - 0.09], [0.05, h - 0.07], [0.06, h - 0.05], [0.06, h - 0.015], [0.045, h]]),
    sweepRect(w / 2 - 0.13, d / 2 - 0.13, [[0, h - 0.28], [0, h - 0.13], [-0.05, h - 0.13], [-0.05, h - 0.28], [0, h - 0.28]], false),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const g of leg(h - 0.13, r)) out.push(at(g, sx * (w / 2 - 0.15), 0, sz * (d / 2 - 0.15)));
  return out;
}

/** A row of beads along the four sides of a rectangle, at height y. */
export function beads(hx: number, hz: number, y: number, r: number, gap: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const bead = new SphereGeometry(r, 8, 6);
  for (const [h, along] of [[hx, true], [hz, false]] as const) {
    const n = Math.round((2 * h) / gap);
    for (let i = 0; i < n; i++) {
      const a = -h + (2 * h * i) / n;
      for (const s of [-1, 1]) out.push(at(bead.clone(), along ? s * a : s * hx, y, along ? s * hz : -s * a));
    }
  }
  return out;
}

/** A raised rosette of six petals on an upright face, looking toward +z. */
export function rosette(r: number, relief = 0.12): BufferGeometry[] {
  const out: BufferGeometry[] = [new SphereGeometry(r * 0.2, 12, 8).scale(1, 1, relief * 4)];
  for (let i = 0; i < 6; i++) {
    const petal = new SphereGeometry(1, 12, 8).scale(r * 0.2, r * 0.42, r * relief);
    petal.translate(0, r * 0.52, 0).rotateZ((i / 6) * Math.PI * 2);
    out.push(petal);
  }
  out.push(new TorusGeometry(r * 1.05, r * 0.05, 6, 36));
  return out;
}

/** Turn a shape that looks toward +z to look toward the k-th side: +z, +x, -z, -x. */
export const side = (g: BufferGeometry, k: number): BufferGeometry => g.rotateY((k * Math.PI) / 2);

/** An iron hook: out from the face (+z), down and up again. */
export function hook(size = 0.3): BufferGeometry {
  const c = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, 0, size * 0.55), new Vector3(0, -size * 0.35, size * 0.7), new Vector3(0, -size * 0.8, size * 0.75), new Vector3(0, -size * 0.85, size * 1.1), new Vector3(0, -size * 0.45, size * 1.25)]);
  return new TubeGeometry(c, 14, size * 0.085, 6);
}

/**
 * A round stone column, h high: a square plinth, a base of two rounds with a hollow between them,
 * a shaft that swells and narrows a little, and a capital under a square slab.
 */
export function column(r: number, h: number, segments = 18): BufferGeometry {
  const b = r * 0.7; // the base's height
  const c = h - r * 1.5; // where the capital starts
  const shaft: Pt[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    shaft.push([r * (1 - 0.16 * t ** 1.7), b * 1.55 + (c - b * 1.55) * t]);
  }
  const lathe = turned([
    [r * 1.35, b * 0.4], [r * 1.42, b * 0.55], [r * 1.35, b * 0.78], [r * 1.14, b * 0.86], [r * 1.12, b * 1.08], [r * 1.22, b * 1.16], [r * 1.24, b * 1.32], [r * 1.12, b * 1.44],
    ...shaft,
    [r * 0.98, c + r * 0.04], [r * 0.98, c + r * 0.16], [r * 0.86, c + r * 0.22], [r * 0.88, c + r * 0.5], [r * 1.0, c + r * 0.72], [r * 1.26, c + r * 0.98], [r * 1.3, c + r * 1.1],
  ], segments);
  // the stone's grain at its real size: once round, and by height
  const uv = lathe.getAttribute('uv');
  const pos = lathe.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), pos.getY(i) / 8);
  const g = mergeGeometries([
    lathe,
    sweepRect(r * 1.42, r * 1.42, [[0, 0], [0, b * 0.42]], true, 8),
    sweepRect(r * 1.34, r * 1.34, [[0, h - r * 0.42], [0.06 * r, h - r * 0.36], [0.06 * r, h - r * 0.06], [0, h]], true, 8),
  ])!;
  return g;
}

let dents: DataTexture | null = null;
/** Soft hammer marks, as a normal map. */
export function hammered(): DataTexture {
  if (dents) return dents;
  const S = 128;
  const hgt = new Float32Array(S * S);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 130; i++) {
    const cx = rnd() * S;
    const cy = rnd() * S;
    const r = 6 + rnd() * 9;
    const deep = 0.4 + rnd() * 0.6;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) hgt[((y + S) % S) * S + ((x + S) % S)] -= deep * (1 - d * d) ** 2;
      }
    }
  }
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const h = (a: number, b: number) => hgt[((b + S) % S) * S + ((a + S) % S)];
      const n = new Vector3(h(x - 1, y) - h(x + 1, y), h(x, y - 1) - h(x, y + 1), 1.6).normalize();
      data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * S + x) * 4);
    }
  }
  dents = new DataTexture(data, S, S);
  dents.wrapS = dents.wrapT = RepeatWrapping;
  dents.magFilter = LinearFilter;
  dents.minFilter = LinearMipmapLinearFilter;
  dents.generateMipmaps = true;
  dents.anisotropy = 4;
  dents.needsUpdate = true;
  return dents;
}

/**
 * Polished gold or bronze mirrors the blue sky, and blue on gold is a dull olive green. Real eyes
 * make up for that; here the reflections are made mostly colourless, so the metal keeps its own.
 */
export function warmMetal<T extends MeshStandardMaterial>(mat: T): T {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance = mix(radiance, vec3(dot(radiance, vec3(0.3, 0.55, 0.15))), 0.85);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance = mix(clearcoatRadiance, vec3(dot(clearcoatRadiance, vec3(0.3, 0.55, 0.15))), 0.85);
        #endif
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => 'warm-metal';
  mat.userData.stone = 'warm-metal'; // it has a shader of its own that ulamShade.ts and indoor() may carry along
  return mat;
}

