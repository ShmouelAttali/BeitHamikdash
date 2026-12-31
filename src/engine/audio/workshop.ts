/**
 * The sounds of Beit Avtinas: stones set on a hanging pan, sacks, bowls, and spices that are poured.
 * Each is made of what really sounds there: a struck thing rings in its own few tones and soon dies
 * away (`struck`), and what is poured is very many small knocks (`shower`), not one hiss. What goes on
 * for a while is a loop, played just as long as the thing itself is seen to last.
 */
import { Object3D, Vector3 } from 'three';
import { biquad, normalize, rng } from './synth';
import type { AudioEngine } from './engine';

type Rand = () => number;
/** A tone of a struck thing: Hz, how loud, and how many seconds till it is gone. */
type Tone = [f: number, a: number, t: number];

export const HITS = ['stone-pan', 'stone-up', 'stone-stone', 'bowl-down', 'bowl-up', 'jug-down', 'lid', 'sack-up', 'sack-down', 'pestle', 'mortar-up', 'mortar-down', 'scoop', 'patter', 'parchment'] as const;
export type Hit = (typeof HITS)[number];
export const LOOPS = ['lumps', 'cloves', 'sticks', 'leaves', 'powder', 'wine', 'stir', 'rub'] as const;
export type Loop = (typeof LOOPS)[number];

function struck(d: Float32Array, sr: number, r: Rand, at: number, tones: Tone[], amp = 1, soft = 0.0008): void {
  const s0 = Math.floor(at * sr);
  for (const [f, a, t] of tones) {
    const w = (2 * Math.PI * f * (1 + (r() - 0.5) * 0.02)) / sr;
    const fall = 6.9 / (t * sr);
    const n = Math.min(d.length - s0, Math.floor(t * 1.2 * sr));
    const up = Math.max(1, soft * sr);
    const p = r() * 0.6;
    for (let i = 0; i < n; i++) d[s0 + i] += Math.sin(w * i + p) * a * amp * Math.min(1, i / up) * Math.exp(-fall * i);
  }
}

/** Noise between two pitches, under an envelope. */
function hush(d: Float32Array, sr: number, r: Rand, at: number, len: number, low: number, high: number, amp: number, env: (t: number) => number): void {
  const n = Math.floor(len * sr);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = r() * 2 - 1;
  biquad(g, sr, 'hp', low);
  biquad(g, sr, 'lp', high);
  biquad(g, sr, 'lp', high);
  let m = 0;
  for (const x of g) m += x * x;
  const k = amp / Math.sqrt(m / n || 1);
  const s0 = Math.floor(at * sr);
  for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i] += g[i] * k * env(i / n);
}
const swell = (up: number, p = 2) => (t: number) => (t < up ? Math.sin((t / up) * Math.PI * 0.5) : ((1 - t) / (1 - up)) ** p);
const knock = (k = 5) => (t: number) => Math.min(1, t * 60) * Math.exp(-k * t);
/** A weight that comes down: felt more than heard. */
const thud = (d: Float32Array, sr: number, r: Rand, at: number, f: number, len: number, amp: number) => {
  struck(d, sr, r, at, [[f, amp, len], [f * 1.62, amp * 0.45, len * 0.6]], 1, 0.004);
  hush(d, sr, r, at, len * 0.7, 40, f * 3.2, amp * 0.3, knock());
};

/**
 * Many small pieces that fall on each other. Most are hardly heard, a few are: so it is one flowing rustle.
 * It goes round from its end to its start.
 */
function shower(d: Float32Array, sr: number, r: Rand, o: { rate: number; f: [number, number]; t: [number, number]; dull: number; soft?: number }): void {
  const n = Math.floor((d.length / sr) * o.rate);
  const len = d.length;
  for (let j = 0; j < n; j++) {
    const at = Math.floor(r() * len);
    const f = o.f[0] * (o.f[1] / o.f[0]) ** r();
    const t = o.t[0] + (o.t[1] - o.t[0]) * r();
    const a = 0.12 + 0.88 * r() ** 3.5;
    const w = (2 * Math.PI * f) / sr;
    const m = Math.floor(t * sr);
    const up = Math.max(1, (o.soft ?? 0.0004) * sr);
    let x = 0;
    for (let i = 0; i < m; i++) {
      // half a tone and half noise: a dry piece, not a bell
      x += (r() * 2 - 1 - x) * o.dull;
      d[(at + i) % len] += (0.5 * Math.sin(w * i) + 0.9 * x) * a * Math.min(1, i / up) * Math.exp((-5.5 * i) / m);
    }
  }
}
/** An even noise that goes round, between two pitches; `amp` is its loudness. It wanders a little. */
function bed(d: Float32Array, sr: number, r: Rand, low: number, high: number, amp: number, wander = 0.25, beat = 3): void {
  const tail = Math.floor(0.3 * sr);
  const g = new Float32Array(d.length + tail);
  hush(g, sr, r, 0, g.length / sr, low, high, amp, () => 1);
  const [p, q] = [r() * 6, r() * 6];
  const T = d.length / sr;
  for (let i = 0; i < d.length; i++) {
    const k = i < tail ? i / tail : 1;
    const x = i < tail ? g[i] * Math.sqrt(k) + g[d.length + i] * Math.sqrt(1 - k) : g[i];
    const a = (2 * Math.PI * i) / sr / T;
    d[i] += x * (1 + wander * (0.6 * Math.sin(a * Math.round(beat * T) + p) + 0.4 * Math.sin(a * Math.round(beat * 2.3 * T) + q)));
  }
}

const seconds = (k: Hit): number => ({ 'stone-pan': 0.9, lid: 1.1, pestle: 0.7, 'mortar-down': 0.9, 'sack-up': 0.75, 'sack-down': 0.8, scoop: 0.7, patter: 1, parchment: 0.7 } as Partial<Record<Hit, number>>)[k] ?? 0.5;

export function hitSamples(k: Hit, sr: number, seed: number): Float32Array {
  const r = rng(seed * 977 + HITS.indexOf(k) * 31 + 5);
  const d = new Float32Array(Math.floor(seconds(k) * sr));
  const u = (a: number, b: number) => a + (b - a) * r();
  switch (k) {
    case 'stone-pan': {
      // the pan hangs and the stone lies on it: a low, choked tone; it settles, and the chains stir
      const pan: Tone[] = [[196, 0.5, 0.42], [337, 0.42, 0.36], [552, 0.26, 0.26], [861, 0.15, 0.17], [1290, 0.07, 0.1]];
      thud(d, sr, r, 0.004, 92, 0.16, 0.8);
      struck(d, sr, r, 0.004, pan, 0.75, 0.0022);
      hush(d, sr, r, 0.004, 0.03, 500, 2600, 0.12, knock());
      struck(d, sr, r, u(0.07, 0.1), pan, 0.24, 0.002);
      for (let i = 0; i < 5; i++) struck(d, sr, r, 0.05 + r() * 0.4, [[u(2300, 3900), 0.012, 0.05]], 1);
      break;
    }
    case 'stone-up':
      hush(d, sr, r, 0, 0.16, 500, 2200, 0.1, swell(0.5));
      struck(d, sr, r, 0.12, [[230, 0.3, 0.3], [430, 0.2, 0.24], [760, 0.09, 0.14]], 0.6, 0.004);
      break;
    case 'stone-stone':
      thud(d, sr, r, 0.03, 128, 0.09, 0.75);
      struck(d, sr, r, 0.03, [[610, 0.32, 0.035], [1130, 0.2, 0.026], [1980, 0.09, 0.016]], 1, 0.0007);
      hush(d, sr, r, 0, 0.045, 700, 3200, 0.05, swell(0.6));
      thud(d, sr, r, 0.03 + u(0.05, 0.075), 150, 0.05, 0.22);
      break;
    case 'bowl-down':
      // full, and between two hands: it hardly rings
      thud(d, sr, r, 0.01, 150, 0.07, 0.32);
      struck(d, sr, r, 0.01, [[418, 0.3, 0.22], [905, 0.2, 0.15], [1530, 0.1, 0.09], [2380, 0.04, 0.05]], 1.1, 0.0015);
      struck(d, sr, r, u(0.05, 0.07), [[418, 0.12, 0.16], [905, 0.08, 0.1]], 0.8, 0.0015);
      break;
    case 'bowl-up':
      hush(d, sr, r, 0, 0.12, 300, 1500, 0.08, swell(0.4));
      struck(d, sr, r, 0.07, [[430, 0.16, 0.2], [930, 0.08, 0.12]], 0.7, 0.004);
      break;
    case 'jug-down':
      thud(d, sr, r, 0.01, 135, 0.08, 0.36);
      struck(d, sr, r, 0.01, [[305, 0.32, 0.2], [742, 0.2, 0.13], [1310, 0.09, 0.07]], 1.05, 0.0018);
      break;
    case 'lid': {
      const t: Tone[] = [[362, 0.4, 0.7], [811, 0.28, 0.5], [1395, 0.14, 0.3], [2140, 0.06, 0.16]];
      struck(d, sr, r, 0.01, t, 0.7, 0.0014);
      thud(d, sr, r, 0.01, 130, 0.08, 0.35);
      struck(d, sr, r, 0.085, t, 0.26, 0.0014);
      struck(d, sr, r, 0.135, t, 0.11, 0.0014);
      break;
    }
    case 'sack-up': {
      // coarse cloth that is gripped, and the spices shift in it
      for (let i = 0; i < 9; i++) hush(d, sr, r, u(0, 0.45), u(0.06, 0.16), 350, u(1300, 2600), u(0.05, 0.16), swell(0.4));
      const g = new Float32Array(Math.floor(0.4 * sr));
      shower(g, sr, r, { rate: 260, f: [500, 1500], t: [0.006, 0.014], dull: 0.3 });
      for (let i = 0; i < g.length; i++) d[i + Math.floor(0.16 * sr)] += g[i] * 0.1 * Math.sin((Math.PI * i) / g.length);
      break;
    }
    case 'sack-down': {
      thud(d, sr, r, 0.01, 96, 0.17, 0.6);
      hush(d, sr, r, 0.005, 0.26, 150, 900, 0.34, knock(6));
      const g = new Float32Array(Math.floor(0.45 * sr));
      shower(g, sr, r, { rate: 300, f: [500, 1500], t: [0.006, 0.014], dull: 0.3 });
      for (let i = 0; i < g.length; i++) d[i + Math.floor(0.04 * sr)] += g[i] * 0.12 * (1 - i / g.length) ** 2;
      break;
    }
    case 'pestle': {
      // it comes down on the spices: the crush is heard first, and the bronze round it answers
      thud(d, sr, r, 0.004, 104, 0.13, 0.95);
      const g = new Float32Array(Math.floor(0.13 * sr));
      shower(g, sr, r, { rate: 520, f: [700, 2300], t: [0.005, 0.012], dull: 0.4 });
      for (let i = 0; i < g.length; i++) d[i + 150] += g[i] * 0.3 * (1 - i / g.length) ** 1.5;
      struck(d, sr, r, 0.006, [[287, 0.3, 0.5], [523, 0.24, 0.42], [908, 0.12, 0.26], [1480, 0.05, 0.14]], 0.6, 0.002);
      break;
    }
    case 'mortar-up':
      hush(d, sr, r, 0, 0.22, 120, 900, 0.16, swell(0.4));
      struck(d, sr, r, 0.12, [[205, 0.25, 0.35], [410, 0.12, 0.25]], 0.7, 0.005);
      break;
    case 'mortar-down':
      thud(d, sr, r, 0.01, 84, 0.2, 0.7);
      struck(d, sr, r, 0.01, [[205, 0.4, 0.6], [398, 0.3, 0.45], [702, 0.14, 0.25]], 1, 0.002);
      thud(d, sr, r, 0.1, 75, 0.12, 0.3);
      break;
    case 'scoop': {
      hush(d, sr, r, 0, 0.6, 250, 1700, 0.2, swell(0.45, 1.6));
      struck(d, sr, r, 0.05, [[418, 0.06, 0.2], [905, 0.03, 0.1]], 1, 0.004);
      break;
    }
    case 'patter': {
      // the first pieces that fall on the bare bronze, till it is covered
      for (let i = 0; i < 46; i++) {
        const t = 0.8 * r() ** 1.5;
        const a = 0.2 * (1 - t / 0.8) ** 1.4 * (0.25 + 0.75 * r());
        struck(d, sr, r, t, [[u(500, 580), a, 0.1], [u(820, 960), a * 0.8, 0.07], [u(1300, 2000), a * 0.6, 0.03]], 1, 0.0008);
      }
      break;
    }
    case 'parchment':
      for (let i = 0; i < 7; i++) hush(d, sr, r, u(0, 0.42), u(0.05, 0.15), 700, u(2200, 4200), u(0.04, 0.13), swell(0.35));
      break;
  }
  const f = Math.floor(sr * 0.04);
  for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  normalize(d, 0.75);
  return d;
}

/** Loops are made equally loud, so that `volume` means the same for all. */
export function loopSamples(k: Loop, sr: number): Float32Array {
  const r = rng(LOOPS.indexOf(k) * 71 + 13);
  const d = new Float32Array(Math.floor(3.4 * sr));
  switch (k) {
    case 'lumps': // resins: hard lumps, of the size of a nut
      shower(d, sr, r, { rate: 190, f: [430, 1500], t: [0.01, 0.026], dull: 0.14 });
      bed(d, sr, r, 200, 1300, 0.05);
      break;
    case 'cloves':
      shower(d, sr, r, { rate: 480, f: [900, 2500], t: [0.005, 0.012], dull: 0.24 });
      bed(d, sr, r, 400, 2400, 0.05);
      break;
    case 'sticks':
      shower(d, sr, r, { rate: 130, f: [340, 1050], t: [0.016, 0.038], dull: 0.12 });
      bed(d, sr, r, 250, 1500, 0.045);
      break;
    case 'leaves':
      shower(d, sr, r, { rate: 380, f: [700, 2000], t: [0.014, 0.034], dull: 0.2, soft: 0.004 });
      bed(d, sr, r, 500, 2600, 0.08);
      break;
    case 'powder':
      bed(d, sr, r, 180, 1500, 0.2, 0.3, 4);
      bed(d, sr, r, 1500, 3600, 0.05, 0.4, 5);
      break;
    case 'wine': {
      // the sound of what is poured is the air it takes down with it: each bubble a short tone that rises a little
      const n = Math.floor((d.length / sr) * 85);
      for (let j = 0; j < n; j++) {
        const at = Math.floor(r() * d.length);
        const f = 330 * (1900 / 330) ** r() ** 1.25;
        const fall = 0.043 * f + 0.0014 * f ** 1.5;
        const a = (500 / f) ** 0.7 * (0.15 + 0.85 * r() ** 2);
        const m = Math.floor((5 / fall) * sr);
        let p = 0;
        for (let i = 0; i < m; i++) {
          const t = i / sr;
          p += (2 * Math.PI * f * (1 + 0.12 * fall * t)) / sr;
          d[(at + i) % d.length] += Math.sin(p) * a * Math.min(1, t * 900) * Math.exp(-fall * t);
        }
      }
      bed(d, sr, r, 300, 1800, 0.12, 0.3, 5);
      break;
    }
    case 'stir': // wood through a deep heap
      bed(d, sr, r, 120, 850, 0.2, 0.35, 1.2);
      bed(d, sr, r, 850, 2400, 0.045, 0.5, 2);
      break;
    case 'rub': // wet cloves under the palms
      shower(d, sr, r, { rate: 260, f: [500, 1500], t: [0.01, 0.024], dull: 0.16, soft: 0.002 });
      bed(d, sr, r, 250, 1500, 0.16, 0.4, 2);
      break;
  }
  // nothing dry and small is as bright as noise is
  const top: Record<Loop, number> = { lumps: 3200, cloves: 4600, sticks: 2600, leaves: 3600, powder: 2600, wine: 3500, stir: 1800, rub: 2600 };
  biquad(d, sr, 'lp', top[k]);
  let m = 0;
  for (const x of d) m += x * x;
  const g = 0.13 / Math.sqrt(m / d.length || 1);
  // (its few loud knocks are rounded off, not cut)
  for (let i = 0; i < d.length; i++) d[i] = 0.8 * Math.tanh((d[i] * g) / 0.8);
  return d;
}

/** How each spice sounds as it falls. */
const FALLS: Record<string, Loop> = { tzori: 'lumps', chelbenah: 'lumps', levonah: 'lumps', mor: 'lumps', tziporen: 'cloves', ketziah: 'sticks', kosht: 'sticks', kilufah: 'sticks', kinamon: 'sticks', nerd: 'leaves', karkom: 'leaves' };
export const fallOf = (spice?: string): Loop => (spice && FALLS[spice]) || 'powder';

const TAKES = 3;

export class Workshop {
  private toMake: (() => void)[];
  private last = new Map<string, number>();
  constructor(private audio: AudioEngine) {
    const { sampleRate: sr } = audio.ctx;
    const put = (name: string, d: Float32Array) => {
      const b = audio.ctx.createBuffer(1, d.length, sr);
      b.getChannelData(0).set(d);
      audio.setBuffer(name, b);
    };
    this.toMake = [
      ...HITS.flatMap((k) => Array.from({ length: TAKES }, (_, n) => () => put(`ws-${k}-${n}`, hitSamples(k, sr, n + 1)))),
      ...LOOPS.map((k) => () => put(`ws-${k}`, loopSamples(k, sr))),
    ];
  }

  /** Made when the scenario begins, a little at a time. */
  async prepare(): Promise<void> {
    while (this.toMake.length) {
      this.toMake.shift()!();
      await new Promise((done) => setTimeout(done, 12));
    }
  }

  /** Struck once, there where it is. Never twice the same. */
  hit(k: Hit, at: Object3D | Vector3, volume = 0.4, rate = 1): void {
    let n = Math.floor(Math.random() * TAKES);
    if (n === this.last.get(k)) n = (n + 1) % TAKES;
    this.last.set(k, n);
    this.audio.playAt(place(at), `ws-${k}-${n}`, { volume: volume * (0.88 + Math.random() * 0.24), rate: rate * (0.97 + Math.random() * 0.06), refDistance: 3 });
  }

  /** It goes on till you end it; `set` how strong it is now, 0..1. */
  on(k: Loop, at: Object3D | Vector3, volume = 0.4, rate = 1): { set(x: number): void; end(): void } {
    const s = this.audio.playAt(place(at), `ws-${k}`, { loop: true, volume: 0, rate, refDistance: 3 });
    const { ctx } = this.audio;
    let over = false;
    return {
      set: (x) => void (over || s?.gain.gain.setTargetAtTime(volume * x, ctx.currentTime, 0.05)),
      end: () => {
        if (over) return;
        over = true;
        s?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
        window.setTimeout(() => s?.stop(), 500);
      },
    };
  }

  /** It is poured there: from `from` ms on, for `ms`. Returns what ends it before its time. */
  pour(k: Loop, at: Object3D | Vector3, from: number, ms: number, volume = 0.4, rate = 1): () => void {
    const l = this.on(k, at, volume, rate);
    const a = window.setTimeout(() => l.set(1), from);
    const b = window.setTimeout(() => l.set(0.45), from + ms * 0.8); // (toward the end less of it comes)
    const c = window.setTimeout(() => l.end(), from + ms);
    return () => {
      for (const t of [a, b, c]) window.clearTimeout(t);
      l.end();
    };
  }
}
function place(at: Object3D | Vector3): Object3D {
  if (!(at instanceof Vector3)) return at;
  const o = new Object3D();
  o.position.copy(at);
  return o;
}
