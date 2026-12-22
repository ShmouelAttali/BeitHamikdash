import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { ashlarTexture } from './textures';
import { photo } from './photoTextures';

/**
 * The houses of Jerusalem: flat roofs with a parapet ("make a parapet for your roof", Devarim
 * 22:8), one or more blocks round a court, with doors, small windows, upper rooms and awnings,
 * standing close along lanes.
 * ASSUMPTION, all of it: the plans and sizes follow the houses dug up in the Upper City (large,
 * round a court) and the usual houses of the time in the Lower City (small and crowded).
 *
 * Doors and windows are painted by the shader from the place on the wall, so they cost no
 * geometry and don't flicker far away. The houses are merged into one mesh per 450 amot, so
 * only those in view are drawn.
 */
export interface Quarter {
  poly: [number, number][];
  /** the usual size of a plot */
  plot: number;
  /** how many plots between lanes */
  row: number;
  /** the share of plots built up, 0..1 */
  full: number;
  /** the share of houses round a court, 0..1 */
  court: number;
  /** the turn of the streets */
  yaw: number;
}

const CELL = 450;
const PARAPET = 1.3; // ten tefachim is 1.67 amot; ASSUMPTION: a little less, to look right from afar
const RIM = 0.7;

interface Chunk { pos: number[]; nor: number[]; wall: number[]; col: number[]; idx: number[] }

export function buildHouses(quarters: Quarter[], height: (x: number, z: number) => number, free: (x: number, z: number, margin: number) => boolean, low: boolean): Group {
  const chunks = new Map<string, Chunk>();
  let seed = 4321;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /**
   * One block: outer walls up to the parapet, the parapet's rim and inside, and the roof.
   * (cx, cz) and the sizes are in the house's own frame, turned by yaw about (ox, oz).
   */
  const blockAt = (c: Chunk, ox: number, oz: number, yaw: number, cx: number, cz: number, w: number, d: number, bottom: number, foot: number, roof: number, col: number[], id: number) => {
    const [co, si] = [Math.cos(yaw), Math.sin(yaw)];
    const X = (x: number, z: number) => ox + x * co - z * si;
    const Z = (x: number, z: number) => oz + x * si + z * co;
    const quad = (p: [number, number, number][], n: [number, number, number], uv: [number, number][], width: number, shade: number) => {
      const f = c.pos.length / 3;
      p.forEach(([x, y, z], i) => {
        c.pos.push(X(x, z), y, Z(x, z));
        c.nor.push(n[0] * co - n[2] * si, n[1], n[0] * si + n[2] * co);
        c.wall.push(uv[i][0], uv[i][1], width, id);
        c.col.push(col[0] * shade, col[1] * shade, col[2] * shade);
      });
      c.idx.push(f, f + 1, f + 2, f, f + 2, f + 3);
    };
    const top = roof + PARAPET;
    // corners going round so that each side's outside is on its right
    const ring = (ix: number): [number, number][] => [[cx - w / 2 + ix, cz + d / 2 - ix], [cx + w / 2 - ix, cz + d / 2 - ix], [cx + w / 2 - ix, cz - d / 2 + ix], [cx - w / 2 + ix, cz - d / 2 + ix]];
    const out = ring(0);
    const inn = ring(RIM);
    const N: [number, number, number][] = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = [out[i], out[(i + 1) % 4]];
      const [e, f] = [inn[i], inn[(i + 1) % 4]];
      const len = i % 2 ? d : w;
      const n = N[i];
      // (the painted width is 0 where there are no windows)
      quad([[a[0], bottom, a[1]], [b[0], bottom, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]], n, [[0, bottom - foot], [len, bottom - foot], [len, top - foot], [0, top - foot]], len, 1);
      quad([[f[0], roof, f[1]], [e[0], roof, e[1]], [e[0], top, e[1]], [f[0], top, f[1]]], [-n[0], 0, -n[2]], [[0, 0], [len, 0], [len, PARAPET], [0, PARAPET]], 0, 0.92);
      quad([[a[0], top, a[1]], [b[0], top, b[1]], [f[0], top, f[1]], [e[0], top, e[1]]], [0, 1, 0], [[0, 0], [len, 0], [len, RIM], [0, RIM]], 0, 1.05);
    }
    // the roof: rolled earth and lime, a little greyer
    quad([[inn[0][0], roof, inn[0][1]], [inn[1][0], roof, inn[1][1]], [inn[2][0], roof, inn[2][1]], [inn[3][0], roof, inn[3][1]]], [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]], 0, 0.9);
  };

  /** A sloping awning of cloth or reeds. */
  const awning = (c: Chunk, ox: number, oz: number, yaw: number, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col: number[]) => {
    const [co, si] = [Math.cos(yaw), Math.sin(yaw)];
    for (const up of [1, -1]) {
      const f = c.pos.length / 3;
      const p = [[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]];
      for (const [x, y, z] of p) {
        c.pos.push(ox + x * co - z * si, y, oz + x * si + z * co);
        c.nor.push(0, up, 0);
        c.wall.push(x, z, 0, 0);
        c.col.push(...col.map((k) => (up > 0 ? k : k * 0.5)));
      }
      c.idx.push(...(up > 0 ? [f, f + 1, f + 2, f, f + 2, f + 3] : [f, f + 2, f + 1, f, f + 3, f + 2]));
    }
  };

  const inside = (x: number, z: number, poly: [number, number][]) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };

  for (const q of quarters) {
    const xs = q.poly.map((p) => p[0]);
    const zs = q.poly.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const mz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const R = Math.hypot(Math.max(...xs) - mx, Math.max(...zs) - mz) + 60;
    const step = low ? q.plot * 1.4 : q.plot;
    const lane = 5.5;
    const [co, si] = [Math.cos(q.yaw), Math.sin(q.yaw)];
    let u = -R;
    for (let i = 0; u < R; i++) {
      u += step + (i % 2 ? lane : 0.4); // houses stand back to back, with a lane every second row
      let v = -R;
      for (let j = 0; v < R; j++) {
        const len = step * (0.75 + rnd() * 0.55);
        v += len + (j % q.row === 0 ? lane : 0.3);
        // the streets bend a little with the hill
        const uu = u + 14 * Math.sin(v * 0.006 + 1) + 7 * Math.sin(v * 0.017);
        const vv = v - len / 2;
        const x = mx + uu * co - vv * si;
        const z = mz + uu * si + vv * co;
        const [r1, r2, r3] = [rnd(), rnd(), rnd()];
        if (r1 > q.full || !inside(x, z, q.poly) || !free(x, z, step * 0.6)) continue;
        const yaw = q.yaw - Math.atan(14 * 0.006 * Math.cos(v * 0.006 + 1) + 7 * 0.017 * Math.cos(v * 0.017)) + (rnd() - 0.5) * 0.05;
        const w = step * (0.9 + rnd() * 0.1);
        const d = len * 0.98;
        const slope = Math.hypot(height(x + 6, z) - height(x - 6, z), height(x, z + 6) - height(x, z - 6)) / 12;
        if (slope > 0.62) continue;
        const [c0, s0] = [Math.cos(yaw), Math.sin(yaw)];
        let lo = Infinity;
        let hi = -Infinity;
        for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
          const y = height(x + a * w * c0 - b * d * s0, z + a * w * s0 + b * d * c0);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
        let c = chunks.get(key);
        if (!c) chunks.set(key, (c = { pos: [], nor: [], wall: [], col: [], idx: [] }));
        // limestone, some limewashed white, some mud plaster
        const v0 = rnd();
        const tone = v0 < 0.22 ? [0.93, 0.9, 0.83] : v0 < 0.4 ? [0.74, 0.62, 0.47] : [0.8 + r2 * 0.1, 0.72 + r2 * 0.09, 0.58 + r2 * 0.09];
        const id = Math.floor(rnd() * 1000) + 1;
        const foot = (lo + hi) / 2;
        const floor1 = hi + 5 + rnd() * 1.6;
        const put = (cx: number, cz: number, bw: number, bd: number, roof: number, k = 0) =>
          blockAt(c!, x, z, yaw, cx, cz, bw, bd, lo - 2, foot, roof, tone, id + k);
        if (r3 < q.court && w > 15) {
          // four wings round a court
          const t = w * 0.29;
          const s = d * 0.29;
          const two = floor1 + 4.5;
          put(-w / 2 + t / 2, 0, t, d, rnd() < 0.5 ? two : floor1);
          put(w / 2 - t / 2, 0, t, d, floor1, 1);
          put(0, -d / 2 + s / 2, w - 2 * t, s, rnd() < 0.4 ? two : floor1, 2);
          put(0, d / 2 - s / 2, w - 2 * t, s, floor1 - 1, 3);
        } else {
          const roof = floor1 + (rnd() < 0.35 ? 4.2 : 0);
          put(0, 0, w, d, roof);
          // an upper room (aliyah) on part of the roof
          if (!low && rnd() < 0.45) {
            const a = rnd() < 0.5 ? -1 : 1;
            blockAt(c, x, z, yaw, a * w * 0.2, (rnd() - 0.5) * d * 0.2, w * 0.5, d * 0.62, roof - 0.5, roof, roof + 4, tone, id + 5);
          } else if (!low && rnd() < 0.3) {
            const cloth = [[0.72, 0.6, 0.42], [0.62, 0.3, 0.22], [0.36, 0.42, 0.5], [0.82, 0.76, 0.64]][Math.floor(rnd() * 4)];
            awning(c, x, z, yaw, -w * 0.3, w * 0.2, -d * 0.3, d * 0.2, roof + 2.4, roof + 3.2, cloth);
          }
        }
      }
    }
  }

  const lime = photo('castle_wall_varriation') ?? { ...ashlarTexture(), size: 12 };
  const mat = new MeshStandardMaterial({ map: lime.map, vertexColors: true, roughness: 0.95 });
  paintWalls(mat);
  const group = new Group();
  group.name = 'jerusalem-houses';
  for (const c of chunks.values()) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(c.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(c.nor.map((v) => Math.round(v * 127))), 3, true));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(c.col.map((v) => Math.min(255, Math.round(v * 255)))), 3, true));
    g.setAttribute('aWall', new BufferAttribute(new Float32Array(c.wall), 4));
    // the map's own coordinates are taken from aWall in the shader
    g.setAttribute('uv', new BufferAttribute(new Float32Array(Array.from({ length: c.pos.length / 3 }, (_, i) => [c.wall[i * 4] / lime.size, c.wall[i * 4 + 1] / lime.size]).flat()), 2));
    g.setIndex(c.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(c.idx), 1) : new BufferAttribute(new Uint16Array(c.idx), 1));
    const m = new Mesh(g, mat);
    m.name = 'houses'; // (named, so the merging of static meshes leaves them as they are)
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  return group;
}

/** Doors and windows on the walls, by their place on the wall: aWall = (along, up from the ground, the wall's length, the house). */
function paintWalls(mat: MeshStandardMaterial): void {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWall;\nvarying vec4 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vWall;
        float houseHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        // how much of a pixel lies in a rectangle: soft edges, so nothing sparkles from afar
        float inRect(vec2 p, vec2 half_, vec2 soft) {
          vec2 d = smoothstep(half_ + soft, half_ - soft, abs(p));
          return d.x * d.y;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vWall.z > 0.5) {
          vec2 soft = fwidth(vWall.xy) * 0.7 + 0.03;
          float id = floor(vWall.w + 0.5) + floor(vWall.z * 7.0);
          float n = max(1.0, floor(vWall.z / 4.6));
          float bay = vWall.z / n;
          float k = floor(vWall.x / bay);
          float storey = floor((vWall.y - 0.4) / 4.4);
          vec2 p = vec2(vWall.x - (k + 0.5) * bay, vWall.y - 0.4 - storey * 4.4);
          float r = houseHash(vec2(id * 3.1 + k, storey + 5.0));
          float hole = 0.0;
          float frame = 0.0;
          if (storey >= 0.0) {
            if (storey < 0.5 && k == floor(houseHash(vec2(id, 1.0)) * n)) {
              // the door, with a stone lintel over it
              hole = inRect(p - vec2(0.0, 1.55), vec2(0.8, 1.75), soft);
              frame = inRect(p - vec2(0.0, 3.55), vec2(1.25, 0.24), soft);
            } else if (r < (storey < 0.5 ? 0.35 : 0.72)) {
              vec2 size = vec2(0.4 + 0.2 * fract(r * 17.0), 0.7);
              hole = inRect(p - vec2(0.0, 3.0), size, soft);
              frame = inRect(p - vec2(0.0, 3.0), size + 0.2, soft) * 0.5;
            }
          }
          diffuseColor.rgb *= 1.0 + 0.22 * frame;
          vec3 dark = storey < 0.5 && fract(r * 31.0) < 0.6 ? vec3(0.10, 0.06, 0.035) : vec3(0.035, 0.03, 0.028);
          diffuseColor.rgb = mix(diffuseColor.rgb, dark, hole);
          // dust and damp at the foot of the wall
          diffuseColor.rgb *= mix(vec3(0.72, 0.68, 0.62), vec3(1.0), smoothstep(-0.5, 2.2, vWall.y));
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'houses';
}
