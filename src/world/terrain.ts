/**
 * The ground of Jerusalem around Har HaBayit (no three.js here, so it can be tested on its own).
 *
 * 1 unit = 1 amah (about half a metre); +X east, +Z south; y = 0 is the paving of Har HaBayit.
 * ASSUMPTION, all of it: the shape follows the known geography (the Kidron to the east, Har
 * HaZeitim beyond it, the Tyropoeon between Har HaBayit and the Upper City, the Hinnom round
 * the west and south, the City of David ridge running south to the Shiloach) at its real
 * distances, with the heights softened so the slopes read well from the air.
 */

/** Har HaBayit is 500 × 500 amot (Middot 2:1). */
const HALF = 250;

type P = [number, number];

/** The lines the valleys run along (amot). */
export const VALLEYS: { name: string; path: P[]; width: number; depth: number }[] = [
  // Nachal Kidron, east of Har HaBayit, deepening as it runs south past the City of David
  { name: 'kidron', path: [[560, -3500], [470, -900], [430, -250], [400, 300], [330, 1100], [230, 1750], [150, 2600]], width: 170, depth: 95 },
  // the Tyropoeon ("cheesemakers'") valley, between Har HaBayit and the Upper City, down to the Shiloach
  { name: 'tyropoeon', path: [[-420, -1300], [-380, -500], [-330, 0], [-270, 600], [-170, 1250], [-60, 1600], [150, 1800]], width: 120, depth: 45 },
  // Gei Ben Hinnom, round the west and south of the Upper City, meeting the Kidron below the Shiloach
  { name: 'hinnom', path: [[-1900, -900], [-1850, -200], [-1800, 700], [-1550, 1400], [-1000, 1850], [-300, 2000], [200, 1950], [450, 2300]], width: 200, depth: 85 },
];

function segDist(px: number, pz: number, a: P, b: P): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

/** Distance from a point to a polyline. */
export function pathDist(x: number, z: number, path: P[]): number {
  let d = Infinity;
  for (let i = 0; i < path.length - 1; i++) d = Math.min(d, segDist(x, z, path[i], path[i + 1]));
  return d;
}

const bump = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * What the rain wore away from the hills, or left standing (scripts/erode.mjs made the file): n × n
 * places over the whole landscape, each a signed byte whose square is the change, up to `max` amot.
 * Nothing changes on and round Har HaBayit, in the city and along the ways to the gates.
 */
export const EROSION = { n: 401, half: 4000, max: 90 };
let worn: Float32Array | undefined;

/** Takes in the file's bytes; without them the hills are only smoother. */
export function setErosion(bytes: Int8Array): void {
  if (bytes.length !== EROSION.n ** 2) return;
  worn = Float32Array.from(bytes, (b) => Math.sign(b) * (b / 127) ** 2 * EROSION.max);
}

export function erosion(x: number, z: number): number {
  if (!worn) return 0;
  const { n, half } = EROSION;
  const u = Math.max(0, Math.min(n - 1.001, ((x + half) / (2 * half)) * (n - 1)));
  const v = Math.max(0, Math.min(n - 1.001, ((z + half) / (2 * half)) * (n - 1)));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const c = j * n + i;
  const a = u - i;
  const b = v - j;
  return (worn[c] * (1 - a) + worn[c + 1] * a) * (1 - b) + (worn[c + n] * (1 - a) + worn[c + n + 1] * a) * b;
}

/** Is this a stream's bed (toward 1) or the back of a spur (toward -1)? */
export function hollow(x: number, z: number): number {
  const around = (erosion(x + 50, z) + erosion(x - 50, z) + erosion(x, z + 50) + erosion(x, z - 50)) / 4;
  return Math.max(-1, Math.min(1, (around - erosion(x, z)) / 5));
}

/** The ground's height at (x, z), without Har HaBayit's own platform. */
export function terrainHeight(x: number, z: number): number {
  return baseHeight(x, z) + erosion(x, z);
}

/** Small even bumps. They read as waves on open hills, so erode.mjs takes them away there. */
export const ripples = (x: number, z: number): number => 3 * Math.sin(x * 0.031 + z * 0.017) + 2 * Math.cos(x * 0.013 - z * 0.029);

/** The shape of the land before the rain. */
export function baseHeight(x: number, z: number): number {
  // the land falls gently from north to south
  let h = -30 - z * 0.012;
  // the Upper City, the high western hill (higher than Har HaBayit)
  h += 75 * bump(x, z, -1050, 350, 700, 900);
  // Bezetha and the hills to the north
  h += 30 * bump(x, z, -300, -1300, 900, 600);
  // the City of David: the narrow ridge south of Har HaBayit, falling toward the Shiloach
  h -= 30 * smooth(300, 1600, z) * bump(x, z, 0, 1000, 400, 1e9);
  // Har HaZeitim, the long ridge east of the Kidron, its summit opposite Har HaBayit
  h += 150 * bump(x, z, 1900, -200, 550, 1700) + 25 * Math.sin(z * 0.0021 + 0.5) * bump(x, z, 1900, 0, 700, 1e9);
  // far hills all round
  const r = Math.hypot(x, z);
  h += smooth(2600, 4000, r) * (40 + 25 * Math.sin(x * 0.0019) * Math.cos(z * 0.0023));
  // the valleys, cut in (where two meet, the deeper one)
  let cut = 0;
  for (const v of VALLEYS) cut = Math.max(cut, v.depth * Math.exp(-((pathDist(x, z, v.path) / v.width) ** 2)));
  h -= cut;
  // small bumps so slopes aren't too smooth
  h += ripples(x, z);
  // round Har HaBayit the ground lies well below its paving, so the retaining walls stand tall
  const out = Math.max(Math.abs(x), Math.abs(z)) - HALF;
  const k = smooth(70, 200, out);
  h = Math.min(h, -48 + Math.max(0, out) * 0.12) * (1 - k) + h * k;
  // but on the north the hill runs on toward Bezetha, and before the Tadi gate the ground is almost
  // as high as the gate (ASSUMPTION). A deep cut parts it from the Antonia (Wars 5:4:2), and to the
  // east it falls away to the Kidron.
  const north = -z - HALF;
  if (north > -30) {
    const w = smooth(-70, -35, x) * (1 - smooth(90, 240, x)) * (1 - smooth(60, 220, north)) * smooth(-30, -5, north);
    h += (Math.max(h, -4 - Math.max(0, north) * 0.05) - h) * w;
  }
  return h;
}
