import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

/**
 * Procedural PBR textures generated at load time (no downloads).
 * Each returns colour, roughness and normal maps built from one height field.
 */
export interface PbrSet {
  map: Texture;
  roughnessMap: Texture;
  normalMap: Texture;
}

/** Each picture is made once: whoever asks again gets the same one (clonePbr it to change its settings). */
function once(make: (size?: number) => PbrSet): (size?: number) => PbrSet {
  const made = new Map<number | undefined, PbrSet>();
  return (size) => {
    let t = made.get(size);
    if (!t) made.set(size, (t = make(size)));
    return t;
  };
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise, tiling with period `p`. */
function makeNoise(size: number, p: number, seed: number): Float32Array {
  const r = rng(seed);
  const grid = Float64Array.from({ length: p * p }, () => r());
  const out = new Float32Array(size * size);
  // where each pixel falls between the grid's points: the same for every row and column
  const cell = new Uint32Array(size);
  const next = new Uint32Array(size);
  const smooth = new Float64Array(size);
  for (let x = 0; x < size; x++) {
    const fx = (x / size) * p;
    const x0 = Math.floor(fx);
    const tx = fx - x0;
    cell[x] = x0 % p;
    next[x] = (x0 + 1) % p;
    smooth[x] = tx * tx * (3 - 2 * tx);
  }
  for (let y = 0; y < size; y++) {
    const r0 = cell[y] * p;
    const r1 = next[y] * p;
    const sy = smooth[y];
    for (let x = 0; x < size; x++) {
      const i = cell[x];
      const j = next[x];
      const sx = smooth[x];
      const a = grid[r0 + i] + (grid[r0 + j] - grid[r0 + i]) * sx;
      const b = grid[r1 + i] + (grid[r1 + j] - grid[r1 + i]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

function fbm(size: number, seed: number, octaves = 5, base = 4): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = makeNoise(size, base << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean): Texture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function canvasOf(size: number, fill: (img: ImageData) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  fill(img);
  ctx.putImageData(img, 0, 0);
  return c;
}

function normalFromHeight(h: Float32Array, size: number, strength: number): HTMLCanvasElement {
  return canvasOf(size, (img) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const l = h[y * size + ((x - 1 + size) % size)];
        const r = h[y * size + ((x + 1) % size)];
        const u = h[((y - 1 + size) % size) * size + x];
        const d = h[((y + 1) % size) * size + x];
        let nx = (l - r) * strength;
        let ny = (d - u) * strength;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz);
        nx /= len;
        ny /= len;
        nz /= len;
        const i = (y * size + x) * 4;
        img.data[i] = (nx * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
        img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    }
  });
}

interface SlabOptions {
  size: number;
  rows: number;
  /** slabs per row, randomly varied */
  minLen: number;
  maxLen: number;
  base: [number, number, number];
  variation: number;
  /** width of the drafted margin around each stone (Herodian ashlar), 0 for flat paving */
  margin: number;
  grout: number;
  seed: number;
}

/** Stone blocks laid in courses: Herodian-style ashlar walls or courtyard paving. */
function stoneCourses(o: SlabOptions): PbrSet {
  const { size } = o;
  const r = rng(o.seed);
  const grain = fbm(size, o.seed + 7, 6, 8);
  const blotch = fbm(size, o.seed + 13, 4, 3);
  const height = new Float32Array(size * size);
  const tint = new Float32Array(size * size);
  const rowH = size / o.rows;
  for (let row = 0; row < o.rows; row++) {
    let x = Math.floor(r() * size);
    const startX = x;
    const y0 = Math.round(row * rowH);
    const y1 = Math.round((row + 1) * rowH);
    while (x < startX + size) {
      const len = Math.round((o.minLen + r() * (o.maxLen - o.minLen)) * rowH);
      const x1 = Math.min(x + len, startX + size);
      const t = (r() - 0.5) * o.variation;
      const face = 0.85 + r() * 0.1;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x; xx < x1; xx++) {
          const px = xx % size;
          const i = yy * size + px;
          const dEdge = Math.min(xx - x, x1 - 1 - xx, yy - y0, y1 - 1 - yy);
          let hgt: number;
          if (dEdge < o.grout) hgt = 0.2;
          else if (o.margin > 0 && dEdge < o.grout + o.margin) hgt = 0.75; // drafted margin
          else hgt = face + grain[i] * (o.margin > 0 ? 0.25 : 0.06);
          height[i] = hgt;
          tint[i] = t;
        }
      }
      x = x1;
    }
  }
  const map = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const g = height[i] < 0.3 ? 0.65 : 1;
      const v = (0.88 + grain[i] * 0.18 + (blotch[i] - 0.5) * 0.18 + tint[i]) * g;
      img.data[i * 4] = Math.min(255, o.base[0] * v);
      img.data[i * 4 + 1] = Math.min(255, o.base[1] * v);
      img.data[i * 4 + 2] = Math.min(255, o.base[2] * v);
      img.data[i * 4 + 3] = 255;
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const v = (height[i] < 0.3 ? 0.98 : 0.78 + grain[i] * 0.2) * 255;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
  });
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 6), false),
  };
}

/** Courtyard paving (light Jerusalem limestone). */
export function pavingTexture(size = 1024): PbrSet {
  return stoneCourses({
    size, rows: 8, minLen: 1.2, maxLen: 2.4, base: [234, 214, 180], variation: 0.12, margin: 0, grout: 2, seed: 11,
  });
}

/** Large Herodian ashlar blocks with drafted margins, as on the retaining walls. */
export function ashlarTexture(size = 1024): PbrSet {
  return stoneCourses({
    size, rows: 6, minLen: 2, maxLen: 4.5, base: [222, 204, 172], variation: 0.1, margin: 10, grout: 2, seed: 29,
  });
}

/** Rocky hillside: dusty soil and stone. */
export function terrainTexture(size = 1024): PbrSet {
  const n = fbm(size, 51, 7, 4);
  const rocks = fbm(size, 77, 5, 16);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = n[i] * 0.6 + Math.max(0, rocks[i] - 0.55) * 2;
  const map = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const rock = Math.max(0, rocks[i] - 0.55) * 4;
      const v = 0.8 + n[i] * 0.35;
      const r0 = 178 * v * (1 - rock) + 205 * rock;
      const g0 = 152 * v * (1 - rock) + 194 * rock;
      const b0 = 112 * v * (1 - rock) + 170 * rock;
      img.data[i * 4] = r0;
      img.data[i * 4 + 1] = g0;
      img.data[i * 4 + 2] = b0;
      img.data[i * 4 + 3] = 255;
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 240;
      img.data[i * 4 + 3] = 255;
    }
  });
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 4), false),
  };
}

/** White marble with soft grey-blue veins (Bava Batra 4a describes the Temple's marble as wave-like). */
export const marbleTexture = once((size = 1024): PbrSet => {
  const n = fbm(size, 303, 6, 3);
  const fine = fbm(size, 411, 4, 16);
  const vein = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const v = Math.sin(((x + y * 0.6) / size) * Math.PI * 6 + n[i] * 10);
      vein[i] = Math.pow(1 - Math.abs(v), 10);
    }
  }
  const map = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const base = 0.94 + fine[i] * 0.06;
      const vv = vein[i] * 0.35;
      img.data[i * 4] = 250 * base * (1 - vv) + 150 * vv;
      img.data[i * 4 + 1] = 247 * base * (1 - vv) + 160 * vv;
      img.data[i * 4 + 2] = 240 * base * (1 - vv) + 172 * vv;
      img.data[i * 4 + 3] = 255;
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = (0.28 + fine[i] * 0.12) * 255;
      img.data[i * 4 + 3] = 255;
    }
  });
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = fine[i] * 0.2;
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 2), false),
  };
});

/** Same images, with settings of their own (the repeat stays as it was). */
export function clonePbr(set: PbrSet): PbrSet {
  const c = (t: Texture) => {
    const n = t.clone();
    n.needsUpdate = true;
    return n;
  };
  return { map: c(set.map), roughnessMap: c(set.roughnessMap), normalMap: c(set.normalMap) };
}

/**
 * Whole field stones, uncut and undressed, laid in lime and whitewashed (Middot 3:4: the
 * stones of the Mizbeach were whole, untouched by iron, and plastered twice a year).
 * The whitewash lies thick and smooth over them: the rounded, irregular stones are only hinted at, as
 * very low, wide swellings, with no joint that could look like a crack or a notch.
 */
export const fieldstoneTexture = once((size = 1024, cells = 9): PbrSet => {
  const r = rng(907);
  // jittered grid of stone centres, tiling
  const pts: [number, number][] = [];
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + r() * 0.7) / cells, (j + 0.15 + r() * 0.7) / cells]);
  }
  const tone = pts.map(() => r());
  const warp = fbm(size, 913, 3, 6);
  const warpV = fbm(size, 917, 3, 6);
  const lime = fbm(size, 929, 5, 8);
  const height = new Float32Array(size * size);
  const shade = new Float32Array(size * size);
  const joints = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = y * size + x;
      // wobble the lookup so the stones are irregular, not polygons
      const u = x / size + (warp[k] - 0.5) * 0.06;
      const v = y / size + (warpV[k] - 0.5) * 0.06;
      let d1 = 9;
      let d2 = 9;
      let best = 0;
      for (let p = 0; p < pts.length; p++) {
        let dx = Math.abs(u - pts[p][0]);
        let dy = Math.abs(v - pts[p][1]);
        dx = Math.min(dx, 1 - dx);
        dy = Math.min(dy, 1 - dy);
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = p;
        } else if (d < d2) d2 = d;
      }
      const edge = (Math.sqrt(d2) - Math.sqrt(d1)) * cells; // 0 at a joint
      // a rounded stone under the lime: rises slowly from the joint and is flat-ish on top
      const t = Math.min(1, edge / 0.9);
      const dome = t * t * (3 - 2 * t);
      height[k] = dome * 0.16 + lime[k] * 0.1;
      joints[k] = 1 - dome;
      shade[k] = tone[best];
    }
  }
  const map = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const v = 0.88 + lime[i] * 0.12 + (shade[i] - 0.5) * 0.03 - joints[i] * joints[i] * 0.02;
      img.data[i * 4] = 246 * v;
      img.data[i * 4 + 1] = 241 * v;
      img.data[i * 4 + 2] = 230 * v;
      img.data[i * 4 + 3] = 255;
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = (0.85 + lime[i] * 0.15) * 255;
      img.data[i * 4 + 3] = 255;
    }
  });
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 3), false),
  };
});

/**
 * The Heichal's walls as Herod built them (Bava Batra 4a): stones of kuchla, shisha and marmara
 * (blue-grey and white marbles), laid "one course out and one course in" so the plaster would
 * hold. The Sages said to leave it without gold, for it looked like the waves of the sea.
 * One tile is `rows` courses high; every other course is set back, and has the bluer stone.
 */
export const templeCoursesTexture = once((size = 1024, rows = 8): PbrSet => {
  const r = rng(4004);
  const grain = fbm(size, 4011, 6, 8);
  const blotch = fbm(size, 4019, 4, 3);
  const wave = fbm(size, 4027, 4, 4);
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size); // per-stone shade
  const recess = new Uint8Array(size * size);
  const joint = new Float32Array(size * size);
  const kind = new Float32Array(size * size);
  const shadow = new Float32Array(size * size); // under the course above
  const rowH = size / rows;
  const bevel = Math.max(3, Math.round(rowH * 0.06));
  for (let row = 0; row < rows; row++) {
    const out = row % 2 === 0;
    const y0 = Math.round(row * rowH);
    const y1 = Math.round((row + 1) * rowH);
    let x = Math.floor(r() * size);
    const startX = x;
    while (x < startX + size) {
      const len = Math.round((2.5 + r() * 3) * rowH);
      const x1 = Math.min(x + len, startX + size);
      const t = (r() - 0.5) * 0.16;
      const mix = r(); // which of the marbles this stone is
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x; xx < x1; xx++) {
          const i = yy * size + (xx % size);
          const dy = Math.min(yy - y0, y1 - 1 - yy);
          const dx = Math.min(xx - x, x1 - 1 - xx);
          const base = out ? 1 : 0.45;
          let h = base + grain[i] * 0.03;
          if (out && dy < bevel) h = 0.45 + (base - 0.45) * (dy / bevel) ** 0.6; // rounded arris
          // the joint between stones: a narrow cut with softened edges
          joint[i] = Math.max(0, 1 - dx / 3);
          if (dx < 5) h -= 0.3 * (1 - dx / 5);
          kind[i] = mix;
          height[i] = h;
          tone[i] = t;
          recess[i] = out ? 0 : 1;
          // canvas y grows downward, so the course above is at smaller y
          shadow[i] = out ? 0 : Math.max(0, 1 - (yy - y0) / (rowH * 0.35));
        }
      }
      x = x1;
    }
  }
  const map = canvasOf(size, (img) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        // soft wavy veins running along the courses
        const v = Math.sin((x / size) * Math.PI * 8 + (y / size) * Math.PI * 3 + wave[i] * 9);
        const vein = Math.pow(1 - Math.abs(v), 12) * 0.3;
        const k = (0.93 + grain[i] * 0.07 + (blotch[i] - 0.5) * 0.08 + tone[i]) * (1 - shadow[i] * 0.22) * (1 - joint[i] * 0.4);
        // white marble out, kuchla (blue-grey) in
        // (no two stones quite alike: some of the white ones are creamier, some of the blue paler)
        const s = kind[i];
        const c = recess[i] ? [206 + 26 * s, 214 + 18 * s, 222 + 8 * s] : [250 - 10 * s, 247 - 14 * s, 240 - 26 * s];
        img.data[i * 4] = Math.min(255, (c[0] * (1 - vein) + 140 * vein) * k);
        img.data[i * 4 + 1] = Math.min(255, (c[1] * (1 - vein) + 152 * vein) * k);
        img.data[i * 4 + 2] = Math.min(255, (c[2] * (1 - vein) + 170 * vein) * k);
        img.data[i * 4 + 3] = 255;
      }
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = (0.3 + grain[i] * 0.14 + recess[i] * 0.1) * 255;
      img.data[i * 4 + 3] = 255;
    }
  });
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 10), false),
  };
});

/**
 * The kiyor, the carved border that ran around the Heichal at the top of each storey
 * (Middot 4:6; Rambam, Beit HaBechirah 4:3). One tile is 2 amot wide and holds two bands, each
 * 1 amah high: a bead moulding above and below, and rosettes in square panels between.
 * ASSUMPTION: the motif; rosettes are the commonest carving of that time in Jerusalem.
 */
export const kiyorTexture = once((size = 512): PbrSet => {
  const grain = fbm(size, 5011, 5, 8);
  const height = new Float32Array(size * size);
  const band = size / 2; // one amah
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const by = y % band; // 0..band within one band
      const v = by / band;
      let h = 0.5;
      if (v < 0.12 || v > 0.88) {
        // bead moulding: a row of small round beads
        const cy = v < 0.12 ? 0.06 : 0.94;
        const bx = ((x % (band / 8)) / (band / 8)) - 0.5;
        const d = Math.hypot(bx * 2, (v - cy) / 0.06);
        h = d < 1 ? 0.6 + 0.4 * Math.sqrt(1 - d * d) : 0.55;
      } else if (v < 0.17 || v > 0.83) h = 0.75; // fillet
      else {
        // panels half an amah wide, each with a six-petal rosette
        const pw = band / 2;
        const px = (x % pw) / pw - 0.5;
        const py = (v - 0.5) / 0.66;
        const rr = Math.hypot(px, py) * 2;
        const a = Math.atan2(py, px);
        const petal = 0.62 + 0.28 * Math.cos(a * 6);
        if (Math.abs(px) > 0.46) h = 0.75; // panel frame
        else if (rr < 0.16) h = 0.95; // centre boss
        else if (rr < petal * 0.85) h = 0.5 + 0.35 * (1 - rr / (petal * 0.85));
        else if (rr < 0.9 && rr > 0.84) h = 0.62; // ring
        else h = 0.35;
      }
      height[i] = h + grain[i] * 0.03;
    }
  }
  const map = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const k = 0.78 + height[i] * 0.24 + grain[i] * 0.04;
      img.data[i * 4] = Math.min(255, 248 * k);
      img.data[i * 4 + 1] = Math.min(255, 244 * k);
      img.data[i * 4 + 2] = Math.min(255, 236 * k);
      img.data[i * 4 + 3] = 255;
    }
  });
  const rough = canvasOf(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = (0.42 + grain[i] * 0.1) * 255;
      img.data[i * 4 + 3] = 255;
    }
  });
  return {
    map: toTexture(map, true),
    roughnessMap: toTexture(rough, false),
    normalMap: toTexture(normalFromHeight(height, size, 8), false),
  };
});

/**
 * Herodian ashlar as on the Kotel: big blocks of Jerusalem limestone, each with a smooth drafted
 * margin cut around a slightly raised, rougher boss. Courses about 2 amot high.
 */
export const herodianAshlarTexture = once((size = 1024): PbrSet => {
  return stoneCourses({
    size, rows: 6, minLen: 1.6, maxLen: 4, base: [222, 202, 166], variation: 0.22, margin: 18, grout: 3, seed: 73,
  });
});

/** Make the pictures the world always needs while the downloads run, when there is nothing else to do. */
export async function prepareTextures(): Promise<void> {
  for (const make of [herodianAshlarTexture, marbleTexture, templeCoursesTexture, kiyorTexture, fieldstoneTexture, () => marbleTexture(512)]) {
    await new Promise((r) => setTimeout(r, 0));
    make();
  }
}
