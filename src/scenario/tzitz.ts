import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, MeshStandardMaterial, Ray, SRGBColorSpace, Vector3 } from 'three';

/**
 * The tzitz: a plate of gold two fingers wide, from ear to ear, with "Kodesh LaShem" on one line, its letters
 * standing out (Shabbat 63b; Rambam Klei HaMikdash 9:1; the Name as ה׳, as everywhere in the simulator). It lies
 * close on his forehead and temples, over the lower edge of the mitznefet, so it is shaped on his own head here.
 *
 * Sizes and places are as in scripts/bigdei_kehuna.py (from his feet: forward, up, to his right; he is 3 amot
 * there), so that the cord of tekhelet made there still comes out of its two ends.
 */
const FINGERS = (2 / 24) * 0.84;
const LOW = 2.8;
const DROOP = 0.024;
const MIDDLE = -0.03;
const END = (86 * Math.PI) / 180;
const N = 96;
/** The plate seen from its end: how far up it, and how far out from his forehead: flat, with a fine raised rim. */
const PROFILE: [number, number][] = [
  [0, -0.004], [0, 0.002], [0.03, 0.0042], [0.08, 0.0042], [0.115, 0.0024], [0.5, 0.0024], [0.885, 0.0024], [0.92, 0.0042], [0.97, 0.0042], [1, 0.002], [1, -0.004],
];

let look: MeshStandardMaterial | null = null;
function material(long: number): MeshStandardMaterial {
  if (look) return look;
  const H = 176;
  const W = Math.round((H * long) / FINGERS);
  const canvas = (paint: (g: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = 'rtl';
    g.font = `bold ${Math.round(H * 0.72)}px "Frank Ruhl Libre", "David Libre", David, "Times New Roman", serif`;
    g.lineJoin = 'round';
    paint(g);
    const t = new CanvasTexture(cv);
    t.anisotropy = 8;
    return t;
  };
  const write = (g: CanvasRenderingContext2D, outline = 0) => {
    // the letters a little apart, so that they are read from afar
    const text = [...'קדש'].join('\u200a') + '  ' + [...'לה׳'].join('\u200a');
    if (outline) {
      g.lineWidth = outline;
      g.strokeText(text, W / 2, H * 0.53);
    } else g.fillText(text, W / 2, H * 0.53);
  };
  const rim = (g: CanvasRenderingContext2D) => {
    g.fillRect(0, 0, W, H * 0.11);
    g.fillRect(0, H * 0.89, W, H * 0.11);
  };
  const color = canvas((g) => {
    g.fillStyle = '#c9922f';
    g.fillRect(0, 0, W, H);
    // the ground round the letters lies deeper, and is darker
    g.strokeStyle = '#6b420c';
    write(g, 13);
    g.fillStyle = '#ffe09a';
    write(g);
    g.fillStyle = '#f0c25c';
    rim(g);
  });
  color.colorSpace = SRGBColorSpace;
  // green: how rough, blue: metal. The ground is matt, so the letters and the rim shine out of it
  const rough = canvas((g) => {
    g.fillStyle = 'rgb(255,128,255)';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgb(255,66,255)';
    write(g);
    rim(g);
  });
  const high = canvas((g) => {
    g.fillStyle = '#555';
    g.fillRect(0, 0, W, H);
    g.filter = 'blur(2px)';
    g.fillStyle = '#fff';
    write(g);
  });
  look = new MeshStandardMaterial({
    color: new Color(1, 1, 1), map: color, roughnessMap: rough, metalnessMap: rough, bumpMap: high, bumpScale: 2.2, roughness: 1, metalness: 1, side: DoubleSide,
  });
  look.name = 'tzitz';
  return look;
}

/**
 * The plate for a head whose triangles are `head` (nine numbers each, as he stands, seen from his feet, in amot);
 * `size`: how much bigger he is than the man of 3 amot. Null when there is no head there.
 */
export function tzitzFor(head: Float32Array, size: number): Mesh | null {
  const ray = new Ray();
  const [a, b, c, hit] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const y0 = (LOW - 0.02 - DROOP) * size;
  const y1 = (LOW + FINGERS + 0.02) * size;
  // only the triangles about there
  const near: number[] = [];
  for (let i = 0; i < head.length; i += 9) {
    const lo = Math.min(head[i + 1], head[i + 4], head[i + 7]);
    const hi = Math.max(head[i + 1], head[i + 4], head[i + 7]);
    if (hi > y0 && lo < y1) near.push(i);
  }
  if (!near.length) return null;
  /** How far his head comes out in the direction `t` (0 forward, + to his left) at the height `y`. */
  const out = (t: number, y: number): number => {
    ray.origin.set(MIDDLE * size, y, 0);
    ray.direction.set(Math.cos(t), 0, -Math.sin(t));
    let far = 0;
    for (const i of near) {
      if (ray.intersectTriangle(a.fromArray(head, i), b.fromArray(head, i + 3), c.fromArray(head, i + 6), false, hit)) far = Math.max(far, hit.distanceTo(ray.origin));
    }
    return far;
  };
  const angle = (i: number) => -END + (2 * END * i) / N;
  /** Toward the ears it goes down a little, along the edge of the mitznefet. */
  const droop = (i: number) => DROOP * (1 - Math.cos((angle(i) / END) * (Math.PI / 2))) ** 1.5;
  const line = (k: number): number[] => {
    const raw = Array.from({ length: N + 1 }, (_, i) => out(angle(i), (LOW + FINGERS * k - droop(i)) * size));
    // over the small dents, lying on what stands out: highest near by, then smoothed
    const top = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 3), i + 4)));
    return top.map((_, i) => {
      let sum = 0;
      let w = 0;
      for (let d = -9; d <= 9; d++) {
        const g = Math.exp(-(d * d) / 32);
        // (the two sides of his head alike)
        const j = Math.max(0, Math.min(N, i + d));
        sum += g * (top[j] + top[N - j]) * 0.5;
        w += g;
      }
      return sum / w;
    });
  };
  const [low, mid, high] = [line(0.05), line(0.5), line(0.95)];
  if (low.some((r) => !r) || high.some((r) => !r)) return null;
  // At the temples the mitznefet comes out over it. The plate stands upright there, its upper edge going in
  // under the linen, and doesn't open outward like the brim of a hat.
  const lean = 0.012 * size;
  low.forEach((r, i) => {
    const over = high[i] - r - lean;
    if (over <= 0) return;
    low[i] = r + over * 0.3;
    high[i] = low[i] + lean;
    mid[i] = Math.min(mid[i], (low[i] + high[i]) / 2);
  });
  const rows = PROFILE.length;
  const count = (N + 1) * rows;
  const pos = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  // straight from its lower edge to its upper one, and clear of the forehead between them
  const at = (i: number, k: number) => {
    const bulge = Math.max(0, mid[i] - (low[i] + high[i]) / 2);
    return low[i] + (high[i] - low[i]) * k + bulge;
  };
  const along = [0];
  for (let i = 1; i <= N; i++) {
    const [r, q] = [at(i, 0.5), at(i - 1, 0.5)];
    along.push(along[i - 1] + Math.hypot(r - q, ((r + q) / 2) * (angle(i) - angle(i - 1))));
  }
  for (let i = 0; i <= N; i++) {
    const t = angle(i);
    // its ends are rounded off, where the cord goes through
    const e = Math.min(along[i], along[N] - along[i]) / (FINGERS * size);
    const tall = e < 0.5 ? 0.5 + 0.5 * Math.sqrt(1 - (1 - e * 2) ** 2) : 1;
    PROFILE.forEach(([k, o], j) => {
      const n = i * rows + j;
      const kk = 0.5 + (k - 0.5) * tall;
      const r = at(i, kk) + (0.003 + o) * size;
      pos.set([MIDDLE * size + r * Math.cos(t), (LOW + FINGERS * kk - droop(i)) * size, -r * Math.sin(t)], n * 3);
      uv.set([along[i] / along[N], k], n * 2);
    });
  }
  const index: number[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < rows - 1; j++) {
      const p = i * rows + j;
      index.push(p, p + rows, p + 1, p + 1, p + rows, p + rows + 1);
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new Mesh(geo, material(along[N] / size));
}
