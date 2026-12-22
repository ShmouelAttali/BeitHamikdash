import { Box3, CylinderGeometry, Group, Mesh, Vector3, type Material } from 'three';
import { worldBox } from './geometry';

export interface Opening {
  /** centre along the wall's long axis */
  at: number;
  width: number;
  bottom: number;
  top: number;
}

type HeightFn = (x: number, z: number) => number;
interface Zone {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: HeightFn;
}

/** Small helper for building architecture from axis-aligned boxes, with collision and floor heights. */
export class Builder {
  /** Step between the sixteen visual growth amounts, in amot (see box). */
  static readonly GROW = 0.003;
  private static count = 0;
  readonly group = new Group();
  readonly colliders: Box3[] = [];
  private zones: Zone[] = [];

  /**
   * `localUV`: each box's texture starts at its own centre (for plates and panels made to fit
   * their wall) rather than running on through the world.
   */
  constructor(name: string, private localUV = false) {
    this.group.name = name;
  }

  private static grow(): number {
    return Builder.GROW * (1 + (Builder.count++ % 16));
  }

  /** A box given by its min/max corners. `tile` = texture size in amot. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Material, tile: number, collide = true, g = Builder.grow()): Mesh {
    // Boxes often meet at corners with faces on the same plane (a wall running past the end of
    // another), and two coplanar faces flicker against each other. Each box is drawn a hair
    // larger than its true size, by one of sixteen slightly different amounts (up to 0.048), so no two
    // neighbours' faces lie exactly on the same plane. Colliders keep the true size.
    const c: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const m = new Mesh(worldBox(x1 - x0 + 2 * g, y1 - y0 + 2 * g, z1 - z0 + 2 * g, tile, this.localUV ? undefined : c), mat);
    m.position.set(...c);
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    if (collide) this.colliders.push(new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)));
    return m;
  }

  /**
   * A wall with door/gate openings. The long axis is whichever of X or Z is longer;
   * `openings[].at` is measured in world coordinates along that axis.
   */
  wall(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Material, tile: number, openings: Opening[] = []): void {
    const alongX = x1 - x0 >= z1 - z0;
    const a0 = alongX ? x0 : z0;
    const a1 = alongX ? x1 : z1;
    // One amount for all the pieces: they carry one picture, so faces on the same plane look the
    // same, and there is no little step between them to catch the light.
    const grow = Builder.grow();
    const seg = (s0: number, s1: number, b: number, t: number) => {
      if (s1 - s0 < 1e-3 || t - b < 1e-3) return;
      if (alongX) this.box(s0, s1, b, t, z0, z1, mat, tile, true, grow);
      else this.box(x0, x1, b, t, s0, s1, mat, tile, true, grow);
    };
    const sorted = [...openings].sort((p, q) => p.at - q.at);
    let cursor = a0;
    for (const o of sorted) {
      const s = o.at - o.width / 2;
      const e = o.at + o.width / 2;
      seg(cursor, s, y0, y1);
      seg(s, e, y0, o.bottom); // sill (below the opening)
      seg(s, e, o.top, y1); // lintel
      cursor = e;
    }
    seg(cursor, a1, y0, y1);
  }

  /** Straight flight of steps. `dir` is the direction you walk to go UP. */
  steps(
    x0: number, x1: number, z0: number, z1: number,
    fromY: number, count: number, rise: number, dir: '+x' | '-x' | '+z' | '-z',
    mat: Material, tile: number,
  ): void {
    const alongX = dir === '+x' || dir === '-x';
    const len = alongX ? x1 - x0 : z1 - z0;
    const depth = len / count;
    const grow = Builder.grow(); // (one for all, as in wall)
    for (let i = 0; i < count; i++) {
      const top = fromY + (i + 1) * rise;
      // tread i, as a solid block from the base of the flight up to its top
      let s0: number;
      if (dir === '+x') s0 = x0 + i * depth;
      else if (dir === '-x') s0 = x1 - (i + 1) * depth;
      else if (dir === '+z') s0 = z0 + i * depth;
      else s0 = z1 - (i + 1) * depth;
      if (alongX) this.box(s0, s0 + depth, fromY, top, z0, z1, mat, tile, false, grow);
      else this.box(x0, x1, fromY, top, s0, s0 + depth, mat, tile, false, grow);
    }
    this.zone(x0, x1, z0, z1, (x, z) => {
      let t: number;
      if (dir === '+x') t = (x - x0) / len;
      else if (dir === '-x') t = (x1 - x) / len;
      else if (dir === '+z') t = (z - z0) / len;
      else t = (z1 - z) / len;
      const n = Math.min(count, Math.floor(t * count) + 1);
      return fromY + n * rise;
    });
  }

  /** Semicircular steps facing +X (like the 15 steps below Sha'ar Nikanor). */
  semicircleSteps(cx: number, cz: number, baseY: number, count: number, rise: number, depth: number, landing: number, mat: Material): void {
    for (let i = 0; i < count; i++) {
      const r = landing + (count - i) * depth;
      const top = baseY + (i + 1) * rise;
      const g = new CylinderGeometry(r, r, top - baseY, 48, 1, false, 0, Math.PI);
      const m = new Mesh(g, mat);
      m.position.set(cx, (top + baseY) / 2, cz);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    const R = landing + count * depth;
    this.zone(cx, cx + R, cz - R, cz + R, (x, z) => {
      const d = Math.hypot(x - cx, z - cz);
      if (d >= R) return NaN;
      if (d <= landing) return baseY + count * rise;
      return baseY + (count - Math.floor((d - landing) / depth)) * rise;
    });
  }

  /** Register a floor height over a rectangle. Later zones win. Return NaN from `h` to fall through. */
  zone(x0: number, x1: number, z0: number, z1: number, h: number | HeightFn): void {
    this.zones.push({ x0, x1, z0, z1, h: typeof h === 'number' ? () => h : h });
  }

  /** Floor height at (x, z) or NaN if no zone covers it. */
  ground = (x: number, z: number): number => {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i];
      if (x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) {
        const v = zn.h(x, z);
        if (!Number.isNaN(v)) return v;
      }
    }
    return NaN;
  };
}
