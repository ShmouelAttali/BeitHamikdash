/**
 * Wears the hills round Jerusalem down as rain does, so that they have wadis and spurs instead of
 * smooth slopes, and writes how much each place rose or fell to public/terrain/erosion.bin (read by
 * src/world/terrain.ts). Run it again after any change to baseHeight, the city or the bridges:
 *
 *   node scripts/erode.mjs
 *
 * Every step: water runs from each cell to its lowest neighbour, a cell is cut by how much water
 * passes it and how steep it is (the "stream power" law), and the soil creeps down between the
 * streams. Har HaBayit, the city and the ways to the gates stay exactly as they were.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { baseHeight, ripples, EROSION } = await server.ssrLoadModule('/src/world/terrain.ts');
const { outsideCity } = await server.ssrLoadModule('/src/world/jerusalem.ts');
const { onBridge } = await server.ssrLoadModule('/src/world/approaches.ts');
await server.close();

const STEPS = 40;
const CUT = 0.06; // how strongly the streams cut
const CREEP = 0.05; // how far the soil evens out in a step (up to 0.25)
const ROUGH = 14; // the unevenness the first streams find their way by (amot)
const { n: N, half: R, max: MAX } = EROSION;
const D = (2 * R) / (N - 1);
const at = (i) => -R + i * D;

// value noise, the same every time
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};
const rough = (x, z) => { let s = 0; for (let o = 0, f = 1 / 420, g = 1; o < 4; o++, f *= 2.1, g *= 0.5) s += g * (noise(x * f + o * 17, z * f - o * 9) - 0.5); return s; };

// how far each cell is from what must not change
const far = new Float32Array(N * N).fill(1e9);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = at(i), z = at(j);
  if (Math.max(Math.abs(x), Math.abs(z)) < 390 || !outsideCity(x, z) || onBridge(x, z, 40)) far[j * N + i] = 0;
}
for (const s of [1, -1]) for (let k = 0; k < N * N; k++) {
  const c = s > 0 ? k : N * N - 1 - k, i = c % N, j = (c - i) / N;
  for (const [di, dj, w] of [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2]]) {
    const a = i + di * s, b = j + dj * s;
    if (a >= 0 && b >= 0 && a < N && b < N) far[c] = Math.min(far[c], far[b * N + a] + w * D);
  }
}
const free = far.map((d) => { const t = Math.min(1, d / 220); return t * t * (3 - 2 * t); });

const base = new Float64Array(N * N);
const h = new Float64Array(N * N);
for (let c = 0; c < N * N; c++) {
  const x = at(c % N), z = at(Math.floor(c / N));
  base[c] = baseHeight(x, z);
  h[c] = base[c] + (ROUGH * rough(x, z) * 2 - ripples(x, z)) * free[c];
}
const NB = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a, b, Math.hypot(a, b) * D]);

/** Every cell in the order the water reaches it from the edge of the map, the cell it runs to, and its level with the hollows full. */
function drain() {
  const heap = [], key = new Float64Array(N * N), to = new Int32Array(N * N).fill(-1), len = new Float64Array(N * N), seen = new Uint8Array(N * N), order = [];
  const push = (c) => { let k = heap.push(c) - 1; while (k) { const p = (k - 1) >> 1; if (key[heap[p]] <= key[c]) break; heap[k] = heap[p]; k = p; } heap[k] = c; };
  const pop = () => { const top = heap[0], c = heap.pop(); if (heap.length) { let k = 0; for (;;) { let q = 2 * k + 1; if (q >= heap.length) break; if (q + 1 < heap.length && key[heap[q + 1]] < key[heap[q]]) q++; if (key[heap[q]] >= key[c]) break; heap[k] = heap[q]; k = q; } heap[k] = c; } return top; };
  for (let c = 0; c < N * N; c++) { const i = c % N, j = (c - i) / N; if (!i || !j || i === N - 1 || j === N - 1) { seen[c] = 1; key[c] = h[c]; push(c); } }
  while (heap.length) {
    const c = pop(), i = c % N, j = (c - i) / N;
    order.push(c);
    // the steepest way down among those already reached
    let best = -Infinity;
    if (i && j && i < N - 1 && j < N - 1) for (const [a, b, l] of NB) { const m = c + a + b * N; if (seen[m] === 2 && (key[c] - key[m]) / l > best) { best = (key[c] - key[m]) / l; to[c] = m; len[c] = l; } }
    seen[c] = 2;
    for (const [a, b] of NB) { const x = i + a, y = j + b, m = y * N + x; if (x < 0 || y < 0 || x >= N || y >= N || seen[m]) continue; seen[m] = 1; key[m] = Math.max(h[m], key[c] + 1e-4); push(m); }
  }
  return { order, to, len };
}

for (let s = 0; s < STEPS; s++) {
  const { order, to, len } = drain();
  const area = new Float64Array(N * N).fill(1);
  for (let k = order.length - 1; k >= 0; k--) if (to[order[k]] >= 0) area[to[order[k]]] += area[order[k]];
  for (const c of order) {
    const t = to[c];
    if (t < 0 || !free[c] || h[c] <= h[t]) continue;
    const f = ((CUT * Math.min(area[c], 1500) ** 0.45 * D) / len[c]) * free[c];
    h[c] = (h[c] + f * h[t]) / (1 + f);
  }
  const was = h.slice();
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = j * N + i; h[c] += CREEP * free[c] * (was[c - 1] + was[c + 1] + was[c - N] + was[c + N] - 4 * was[c]); }
}

const out = new Int8Array(N * N);
let lo = 0, hi = 0, clipped = 0;
for (let c = 0; c < N * N; c++) {
  const d = (h[c] - base[c]) * free[c];
  lo = Math.min(lo, d); hi = Math.max(hi, d);
  if (Math.abs(d) > MAX) clipped++;
  // (finer steps for small changes, which are most of them)
  out[c] = Math.round(Math.sign(d) * Math.sqrt(Math.min(1, Math.abs(d) / MAX)) * 127);
}
mkdirSync('public/terrain', { recursive: true });
writeFileSync('public/terrain/erosion.bin', out);
console.log(`lowest ${lo.toFixed(1)}, highest ${hi.toFixed(1)}, over the limit ${clipped}, unchanged ${out.filter((v) => !v).length} of ${N * N}`);
process.exit(0);
