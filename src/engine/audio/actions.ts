/**
 * A short sound for each kind of action (taking a tool, raking ash, throwing blood...), in place
 * of one generic ding. Made from filtered noise, not tones: the user prefers mechanical and
 * handling sounds to be noisy, like the real thing. Only `complete` (a whole task done) is a
 * happy little run of plucked strings.
 */
import { biquad, normalize, pluck, rng } from './synth';

export const ACTION_SOUNDS = [
  'take', 'place', 'wood', 'ash', 'coals', 'pour', 'splash', 'blood', 'salt', 'whoosh', 'sizzle', 'flame', 'crunch', 'mortar', 'step', 'dove', 'dove2', 'complete',
] as const;
export type ActionSound = (typeof ACTION_SOUNDS)[number];

type Rand = () => number;

/** Mix a filtered noise grain into `d` at time `at` (s). */
function grain(d: Float32Array, sr: number, r: Rand, at: number, o: { len: number; freq: number; q?: number; type?: 'bp' | 'lp' | 'hp'; amp?: number; attack?: number }): void {
  const n = Math.floor(o.len * sr);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = r() * 2 - 1;
  biquad(g, sr, o.type ?? 'bp', o.freq, o.q ?? 1);
  if ((o.type ?? 'bp') === 'bp') biquad(g, sr, 'bp', o.freq, o.q ?? 1); // steeper
  const a = Math.max(1, Math.floor((o.attack ?? 0.002) * sr));
  const start = Math.floor(at * sr);
  for (let i = 0; i < n && start + i < d.length; i++) {
    const env = Math.min(1, i / a) * Math.exp((-5 * i) / n);
    d[start + i] += g[i] * env * (o.amp ?? 1);
  }
}

/** Noise shaped by an envelope function and an (optionally moving) filter. */
function shaped(d: Float32Array, sr: number, r: Rand, from: number, len: number, env: (t: number) => number, filt: (t: number) => number, q = 1, amp = 1): void {
  const n = Math.floor(len * sr);
  const start = Math.floor(from * sr);
  // a state-variable filter whose centre can move as it plays
  let low = 0, band = 0;
  for (let i = 0; i < n && start + i < d.length; i++) {
    const t = i / n;
    const f = 2 * Math.sin((Math.PI * Math.min(filt(t), sr / 6)) / sr);
    const x = r() * 2 - 1;
    low += f * band;
    const high = x - low - band / q;
    band += f * high;
    d[start + i] += band * env(t) * amp;
  }
}

function buffer(ctx: BaseAudioContext, seconds: number, fill: (d: Float32Array, sr: number, r: Rand) => void, seed: number, peak = 0.7): AudioBuffer {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.floor(sr * seconds), sr);
  const d = buf.getChannelData(0);
  fill(d, sr, rng(seed));
  // fade the last 30 ms so nothing clicks
  const f = Math.floor(sr * 0.03);
  for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  normalize(d, peak);
  return buf;
}

const bell = (p: number, a = 0.1) => (t: number) => (t < a ? t / a : Math.pow(1 - (t - a) / (1 - a), p));

export function actionSound(ctx: BaseAudioContext, kind: ActionSound): AudioBuffer {
  switch (kind) {
    case 'take': // cloth rustle and a light grip
      return buffer(ctx, 0.45, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.3, bell(2, 0.25), () => 2600, 0.8, 0.5);
        grain(d, sr, r, 0.12, { len: 0.08, freq: 260, type: 'lp', amp: 1.2 });
      }, 11, 0.55);
    case 'dove': // a turtle-dove: a throaty purr, "turrr turrr"
    case 'dove2':
      return buffer(ctx, 2.3, (d, sr, r) => {
        const beats = kind === 'dove' ? [[0.02, 0.62, 1], [0.78, 0.42, 0.8], [1.32, 0.75, 1]] : [[0.02, 0.45, 0.8], [0.6, 0.8, 1]];
        for (const [at, len, amp] of beats) {
          const n = Math.floor(len * sr);
          const s0 = Math.floor(at * sr);
          const f0 = 500 + r() * 25;
          const breath = new Float32Array(n);
          for (let i = 0; i < n; i++) breath[i] = r() * 2 - 1;
          biquad(breath, sr, 'bp', 620, 1.5);
          let p = 0;
          let purr = r();
          let rough = 0;
          for (let i = 0; i < n && s0 + i < d.length; i++) {
            const t = i / n;
            rough += (r() * 2 - 1 - rough) * 0.002;
            purr += (27 + 60 * rough) / sr; // its throat flutters, never quite evenly
            const open = Math.max(0, Math.sin(purr * 2 * Math.PI) + 0.25) / 1.25;
            p += (2 * Math.PI * (f0 * (1 + 0.05 * Math.sin(Math.PI * t) + 0.05 * open) )) / sr;
            const tone = Math.sin(p) + 0.3 * Math.sin(2 * p) + 0.14 * Math.sin(3 * p);
            d[s0 + i] += (tone * 0.7 + breath[i] * 1.1) * open ** 1.4 * Math.min(1, t * 7) * Math.min(1, (1 - t) * 5) * amp;
          }
        }
      }, kind === 'dove' ? 41 : 42, 0.6);
    case 'place': // set down: a soft, heavy thud
      return buffer(ctx, 0.45, (d, sr, r) => {
        grain(d, sr, r, 0.01, { len: 0.2, freq: 180, type: 'lp', amp: 2 });
        grain(d, sr, r, 0.012, { len: 0.05, freq: 1400, q: 2, amp: 0.25 });
      }, 12, 0.6);
    case 'wood': // logs laid on the fire: two hollow knocks
      return buffer(ctx, 0.7, (d, sr, r) => {
        for (const [at, f] of [[0.01, 520], [0.2, 430]] as const) {
          grain(d, sr, r, at, { len: 0.16, freq: f, q: 5, amp: 1.4 });
          grain(d, sr, r, at, { len: 0.12, freq: 150, type: 'lp', amp: 1.2 });
        }
        shaped(d, sr, r, 0.3, 0.35, bell(3, 0.05), () => 1800, 1, 0.12); // bark settling
      }, 13, 0.65);
    case 'ash': // a rake through ash, and a soft puff of it
      return buffer(ctx, 0.9, (d, sr, r) => {
        for (let i = 0; i < 70; i++) grain(d, sr, r, 0.05 + (i / 70) * 0.45 + r() * 0.01, { len: 0.012, freq: 1200 + r() * 1500, q: 1.5, amp: 0.4 + r() * 0.4 });
        shaped(d, sr, r, 0, 0.6, bell(2, 0.3), (t) => 900 - t * 500, 0.7, 0.35);
        shaped(d, sr, r, 0.45, 0.4, bell(3, 0.1), () => 400, 0.7, 0.5); // the puff
      }, 14, 0.6);
    case 'coals': // scooping glowing coals: scrape and crackle
      return buffer(ctx, 1.1, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.45, bell(2, 0.3), () => 1600, 1.4, 0.5);
        for (let i = 0; i < 26; i++) grain(d, sr, r, 0.25 + r() * 0.8, { len: 0.004 + r() * 0.006, freq: 2500 + r() * 3000, q: 1, amp: 0.4 + r() * 0.8, attack: 0.0003 });
      }, 15, 0.6);
    case 'pour': // water poured from a cup: a bubbling trickle
      return buffer(ctx, 1.3, (d, sr, r) => {
        for (let i = 0; i < 90; i++) {
          const at = 0.05 + r() * 1.05;
          grain(d, sr, r, at, { len: 0.02 + r() * 0.03, freq: 500 + r() * 1300, q: 12, amp: 0.4 + r() * 0.5, attack: 0.004 });
        }
        shaped(d, sr, r, 0, 1.2, (t) => Math.min(1, t * 8) * (1 - t), () => 3500, 0.6, 0.12);
      }, 16, 0.55);
    case 'splash': // stepping down into the water of the mikveh
      return buffer(ctx, 1.6, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.7, bell(2.5, 0.06), (t) => 2400 - t * 1800, 0.8, 1);
        for (let i = 0; i < 40; i++) grain(d, sr, r, 0.3 + r() * 1.1, { len: 0.02 + r() * 0.03, freq: 400 + r() * 900, q: 10, amp: 0.25 * r(), attack: 0.004 });
      }, 17, 0.65);
    case 'blood': // thrown from the mizrak: a quick swing and a wet patter on stone
      return buffer(ctx, 0.75, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.25, bell(2, 0.5), (t) => 500 + t * 1200, 1, 0.4);
        for (let i = 0; i < 16; i++) grain(d, sr, r, 0.22 + r() * 0.25, { len: 0.015 + r() * 0.02, freq: 700 + r() * 1300, q: 5, amp: 0.5 + r() * 0.5, attack: 0.001 });
      }, 18, 0.55);
    case 'salt': // coarse salt sprinkled on the limbs
      return buffer(ctx, 0.8, (d, sr, r) => {
        for (let i = 0; i < 160; i++) grain(d, sr, r, 0.03 + r() * 0.6, { len: 0.003 + r() * 0.003, freq: 3500 + r() * 4000, q: 2, amp: 0.3 + r() * 0.7, attack: 0.0002 });
      }, 19, 0.5);
    case 'whoosh': // waving (tenufah), a sweep of air
      return buffer(ctx, 0.9, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.85, (t) => Math.sin(Math.PI * t) ** 2, (t) => 350 + Math.sin(Math.PI * t) * 1100, 2, 1);
      }, 20, 0.5);
    case 'sizzle': // something laid on the fire, or ketoret on the coals: a hiss that fades
      return buffer(ctx, 1.6, (d, sr, r) => {
        shaped(d, sr, r, 0, 1.55, (t) => Math.min(1, t * 20) * Math.pow(1 - t, 1.6), () => 5200, 0.9, 0.5);
        shaped(d, sr, r, 0, 0.3, bell(2, 0.05), () => 220, 0.7, 1); // the soft drop onto the wood
        for (let i = 0; i < 18; i++) grain(d, sr, r, 0.1 + r() * 1.2, { len: 0.004, freq: 3000 + r() * 3000, q: 1, amp: 0.5 + r() * 0.5, attack: 0.0003 });
      }, 21, 0.55);
    case 'flame': // a wick catching: a soft "fwoomp"
      return buffer(ctx, 0.7, (d, sr, r) => {
        shaped(d, sr, r, 0, 0.6, bell(2, 0.25), (t) => 150 + t * 700, 0.8, 1);
      }, 22, 0.55);
    case 'crunch': // eating a little piece of bread
      return buffer(ctx, 0.6, (d, sr, r) => {
        for (const at of [0, 0.28]) for (let i = 0; i < 14; i++) grain(d, sr, r, at + r() * 0.12, { len: 0.008 + r() * 0.01, freq: 1200 + r() * 2500, q: 1.5, amp: 0.4 + r() * 0.6, attack: 0.0005 });
      }, 23, 0.5);
    case 'mortar': // a heavy pestle on spices in a mortar of metal: a thud, the crush, and a short dull ring of the rim
      return buffer(ctx, 0.6, (d, sr, r) => {
        grain(d, sr, r, 0.004, { len: 0.14, freq: 170, type: 'lp', amp: 2.2 });
        for (let i = 0; i < 22; i++) grain(d, sr, r, 0.01 + r() * 0.09, { len: 0.006 + r() * 0.01, freq: 1300 + r() * 2200, q: 1.4, amp: 0.3 + r() * 0.4, attack: 0.0004 });
        for (const [f, a] of [[640, 0.5], [1530, 0.22]] as const) grain(d, sr, r, 0.006, { len: 0.42, freq: f, q: 26, amp: a * 3 });
      }, 25, 0.6);
    case 'step': // a step of the avodah done: a light wooden "tok-tok"
      return buffer(ctx, 0.4, (d, sr, r) => {
        grain(d, sr, r, 0.005, { len: 0.06, freq: 950, q: 7, amp: 1 });
        grain(d, sr, r, 0.11, { len: 0.06, freq: 1250, q: 7, amp: 0.8 });
      }, 24, 0.45);
    case 'complete': {
      // a whole task done: a happy rising run on the kinor, then the chord together
      const sr = ctx.sampleRate;
      const notes = [392, 494, 587, 784]; // G major
      const buf = ctx.createBuffer(1, Math.floor(sr * 2.6), sr);
      const d = buf.getChannelData(0);
      const add = (f: number, at: number, v: number) => {
        const p = pluck(ctx, f, 2, 0.75, 5).getChannelData(0);
        const s = Math.floor(at * sr);
        for (let i = 0; i < p.length && s + i < d.length; i++) d[s + i] += p[i] * v;
      };
      notes.forEach((f, i) => add(f, i * 0.11, 0.7));
      for (const f of [392, 494, 587, 784, 988]) add(f, 0.5, 0.45);
      const f = Math.floor(sr * 0.3);
      for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
      normalize(d, 0.6);
      return buf;
    }
  }
}
