/**
 * Sounds made from code, so nothing has to be downloaded. They are
 * placeholders with the right character; real recordings can replace any of
 * them later through AudioEngine.loadSample().
 */

type Rand = () => number;

export function rng(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RBJ biquad filter running over a sample array in place. */
function biquad(data: Float32Array, sr: number, type: 'lp' | 'hp' | 'bp', freq: number, q = 0.707): void {
  const w = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === 'lp') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  else if (type === 'hp') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else [b0, b1, b2] = [alpha, 0, -alpha];
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
}

function normalize(data: Float32Array, peak = 0.9): void {
  let m = 0;
  for (let i = 0; i < data.length; i++) m = Math.max(m, Math.abs(data[i]));
  if (m > 0) for (let i = 0; i < data.length; i++) data[i] *= peak / m;
}

/** Cross-fade the end of a buffer into its start so it loops without a click. */
function makeLoopable(data: Float32Array, sr: number, fade = 0.25): void {
  const n = Math.floor(sr * fade);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const j = data.length - n + i;
    data[i] = data[i] * t + data[j] * (1 - t);
  }
}

export function noise(ctx: BaseAudioContext, seconds: number, color: 'white' | 'pink' | 'brown', seed = 1, channels = 2): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(channels, len, sr);
  for (let c = 0; c < channels; c++) {
    const r = rng(seed + c * 977);
    const d = buf.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1;
      if (color === 'white') d[i] = w;
      else if (color === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    makeLoopable(d, sr);
    normalize(d, 0.8);
  }
  return buf;
}

/** A wood fire: low roar, hiss, and random crackles and pops. Loops. */
export function fireLoop(ctx: BaseAudioContext, seconds = 9, seed = 7): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const r = rng(seed + c * 31);
    const d = buf.getChannelData(c);
    // roar
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
      d[i] = last * 2.2;
    }
    biquad(d, sr, 'lp', 220);
    // slow surging
    for (let i = 0; i < len; i++) d[i] *= 0.7 + 0.3 * Math.sin((i / sr) * 1.3 + c) * Math.sin((i / sr) * 0.37);
    // hiss
    const hiss = new Float32Array(len);
    for (let i = 0; i < len; i++) hiss[i] = (r() * 2 - 1) * 0.035;
    biquad(hiss, sr, 'hp', 3000);
    // crackles
    const cr = new Float32Array(len);
    const count = Math.floor(seconds * 22);
    for (let k = 0; k < count; k++) {
      const at = Math.floor(r() * (len - sr * 0.05));
      const big = r() < 0.12;
      const amp = (big ? 0.9 : 0.25) * (0.4 + r() * 0.6);
      const dur = Math.floor(sr * (big ? 0.03 : 0.006) * (0.5 + r()));
      for (let i = 0; i < dur; i++) {
        cr[at + i] += (r() * 2 - 1) * amp * Math.exp(-i / (dur * 0.25));
      }
      if (big) {
        // a few tiny follow-up snaps
        for (let s = 0; s < 3; s++) {
          const at2 = at + Math.floor(sr * (0.01 + r() * 0.08));
          for (let i = 0; i < 60 && at2 + i < len; i++) cr[at2 + i] += (r() * 2 - 1) * amp * 0.4 * Math.exp(-i / 12);
        }
      }
    }
    biquad(cr, sr, 'hp', 900);
    for (let i = 0; i < len; i++) d[i] += hiss[i] + cr[i];
    makeLoopable(d, sr);
    normalize(d, 0.85);
  }
  return buf;
}

export type StepSurface = 'stone' | 'marble' | 'wood' | 'dirt' | 'metal';

/**
 * Barefoot footsteps. Everyone went barefoot on Har HaBayit (Mishnah
 * Berachot 9:5), so these are soft slaps of skin on stone, not shoes.
 */
export function footsteps(ctx: BaseAudioContext, surface: StepSurface, variants = 5): AudioBuffer[] {
  const sr = ctx.sampleRate;
  const out: AudioBuffer[] = [];
  const spec = {
    stone: { len: 0.11, lp: 1700, hp: 160, body: 140, ring: 0, ringF: 0, decay: 0.018, grit: 0.15 },
    marble: { len: 0.13, lp: 2600, hp: 220, body: 170, ring: 0.05, ringF: 2900, decay: 0.016, grit: 0.05 },
    wood: { len: 0.16, lp: 1200, hp: 90, body: 105, ring: 0.18, ringF: 230, decay: 0.03, grit: 0.05 },
    dirt: { len: 0.17, lp: 2400, hp: 300, body: 90, ring: 0, ringF: 0, decay: 0.04, grit: 0.7 },
    metal: { len: 0.2, lp: 4000, hp: 300, body: 160, ring: 0.25, ringF: 1800, decay: 0.014, grit: 0.05 },
  }[surface];
  for (let v = 0; v < variants; v++) {
    const r = rng(1000 + v * 17 + surface.length * 131);
    const len = Math.floor(sr * spec.len * 2.2);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    // heel then ball of the foot: two soft slaps
    const slaps = [0, Math.floor(sr * (0.035 + r() * 0.02))];
    slaps.forEach((at, si) => {
      const amp = si === 0 ? 1 : 0.55 + r() * 0.2;
      const dec = spec.decay * (0.8 + r() * 0.4) * (si ? 0.8 : 1);
      for (let i = 0; at + i < len; i++) {
        const t = i / sr;
        const env = (1 - Math.exp(-t / 0.0025)) * Math.exp(-t / dec);
        d[at + i] += (r() * 2 - 1) * env * amp;
        // the low "pat" of the foot
        d[at + i] += Math.sin(2 * Math.PI * spec.body * (1 + r() * 0.02) * t) * env * amp * 0.6;
      }
    });
    // grit (sand or dust under foot)
    if (spec.grit > 0) {
      for (let g = 0; g < 40 * spec.grit; g++) {
        const at = Math.floor(r() * len * 0.6);
        for (let i = 0; i < 25 && at + i < len; i++) d[at + i] += (r() * 2 - 1) * 0.25 * Math.exp(-i / 6);
      }
    }
    biquad(d, sr, 'lp', spec.lp * (0.9 + r() * 0.2));
    biquad(d, sr, 'hp', spec.hp);
    if (spec.ring > 0) {
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        d[i] += Math.sin(2 * Math.PI * spec.ringF * t) * spec.ring * Math.exp(-t / 0.05) * (1 - Math.exp(-t / 0.002));
      }
    }
    normalize(d, 0.9);
    out.push(buf);
  }
  return out;
}

/** Karplus–Strong plucked string, for the Levi'im's kinnor (lyre) and nevel (harp). */
export function pluck(ctx: BaseAudioContext, freq: number, seconds = 3, brightness = 0.5, seed = 3): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const r = rng(seed + Math.round(freq));
  const period = Math.max(2, Math.round(sr / freq));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = r() * 2 - 1;
  // soften the initial noise burst for a gut-string tone
  for (let pass = 0; pass < Math.round((1 - brightness) * 4); pass++) {
    for (let i = 1; i < period; i++) ring[i] = (ring[i] + ring[i - 1]) * 0.5;
  }
  const damping = 0.4985 + brightness * 0.0012;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = (idx + 1) % period;
    const v = ring[idx];
    ring[idx] = (v + ring[next]) * damping;
    d[i] = v;
    idx = next;
  }
  // body resonance of a wooden lyre
  const body = Float32Array.from(d);
  biquad(body, sr, 'bp', 260, 1.2);
  for (let i = 0; i < len; i++) d[i] = d[i] * 0.8 + body[i] * 0.6;
  for (let i = 0; i < len; i++) d[i] *= Math.min(1, (len - i) / (sr * 0.3)); // fade tail
  normalize(d, 0.8);
  return buf;
}

/** The single tziltzal (cymbal) of the Levi'im (Mishnah Arachin 2:5). */
export function cymbal(ctx: BaseAudioContext, seconds = 3.5): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const partials = [523, 811, 1187, 1593, 2207, 2971, 3533, 4410, 5317, 6120];
  for (let c = 0; c < 2; c++) {
    const r = rng(55 + c);
    const d = buf.getChannelData(c);
    const ph = partials.map(() => r() * Math.PI * 2);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let s = 0;
      for (let k = 0; k < partials.length; k++) s += Math.sin(2 * Math.PI * partials[k] * (1 + 0.002 * c) * t + ph[k]) * Math.exp(-t / (1.4 - k * 0.1));
      d[i] = s * 0.08 + (r() * 2 - 1) * Math.exp(-t / 0.5) * 0.5;
    }
    biquad(d, sr, 'hp', 400);
    for (let i = 0; i < len; i++) d[i] *= 1 - Math.exp(-(i / sr) / 0.002);
    normalize(d, 0.7);
  }
  return buf;
}

/**
 * A stone-courtyard echo, added in place: a few clear slap-backs off the walls
 * followed by a long, dark tail (Schroeder-style combs and all-passes).
 */
function echo(data: Float32Array, sr: number, wet: number): void {
  const dry = data.slice();
  const out = new Float32Array(data.length);
  // slap-backs
  for (const [delay, g] of [[0.13, 0.45], [0.24, 0.32], [0.37, 0.22], [0.52, 0.14]] as const) {
    const k = Math.floor(delay * sr);
    for (let i = k; i < data.length; i++) out[i] += dry[i - k] * g;
  }
  // tail
  const tail = new Float32Array(data.length);
  for (const [delay, fb] of [[0.0297, 0.93], [0.0371, 0.925], [0.0411, 0.92], [0.0437, 0.915]] as const) {
    const k = Math.floor(delay * sr);
    const buf = new Float32Array(data.length);
    let lp = 0;
    for (let i = 0; i < data.length; i++) {
      const back = i >= k ? buf[i - k] : 0;
      lp = lp + 0.55 * (back - lp); // stone eats the highs
      buf[i] = dry[i] + lp * fb;
      tail[i] += buf[i] * 0.25;
    }
  }
  for (const [delay, g] of [[0.005, 0.7], [0.0017, 0.7]] as const) {
    const k = Math.floor(delay * sr);
    const x = tail.slice();
    for (let i = 0; i < data.length; i++) {
      const xd = i >= k ? x[i - k] : 0;
      const yd = i >= k ? tail[i - k] : 0;
      tail[i] = -g * x[i] + xd + g * yd;
    }
  }
  biquad(tail, sr, 'lp', 1200);
  for (let i = 0; i < data.length; i++) data[i] = dry[i] + wet * (out[i] + tail[i] * 0.6);
}

/**
 * A huge gate on its hinges: low rumble and a slow creak. The opening of the
 * Great Gate was heard as far as Yericho (Mishnah Tamid 3:8).
 */
export function gateSound(ctx: BaseAudioContext, seconds = 3.5, heavy = true): AudioBuffer {
  // A big wooden door on iron hinges: no tones, only noise and struck resonances.
  //  - friction: the leaf dragging, as low filtered noise
  //  - creaks: short bursts of stick-slip clicks (the hinge pin catching and
  //    letting go) ringing the wood's own resonances
  //  - the gate: a small hinge squeak just before it shuts
  //  - the close: a dull wooden thud, then the bar knocking into place
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  // the gate swings for 4 s, then its boom echoes off the stone courtyard
  const closeAt = heavy ? Math.min(3.9, seconds - 0.7) : seconds - 0.45;
  for (let c = 0; c < 2; c++) {
    const r = rng(90 + c * 7);
    const d = buf.getChannelData(c);

    // friction
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
      d[i] = last;
    }
    biquad(d, sr, 'lp', heavy ? 150 : 380);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const moving = t < closeAt ? Math.min(1, t / 0.25) * (0.6 + 0.4 * Math.sin(t * 2.1 + c)) : 0;
      d[i] *= moving * (heavy ? 7 : 3);
    }

    // creaks
    const clicks = new Float32Array(len);
    const bursts = heavy ? 4 : 2;
    for (let k = 0; k < bursts; k++) {
      const start = 0.15 + (k / bursts) * (closeAt - 0.6) + r() * 0.25;
      const dur = 0.25 + r() * (heavy ? 0.5 : 0.3);
      let t = start;
      while (t < start + dur && t < closeAt) {
        const u = (t - start) / dur;
        const rate = (heavy ? 16 : 40) + (heavy ? 30 : 70) * Math.sin(Math.PI * u) + r() * 12; // clicks per second
        const env = Math.sin(Math.PI * u);
        const i = Math.floor(t * sr);
        if (i < len) clicks[i] += (0.5 + r() * 0.5) * env * (r() < 0.9 ? 1 : -1);
        t += (1 / rate) * (0.7 + r() * 0.6); // irregular, so it never becomes a note
      }
    }
    const woods = heavy ? [[150, 4, 1.2], [340, 6, 0.8], [780, 8, 0.35], [1600, 9, 0.1]] : [[420, 6, 1], [980, 8, 0.6], [2100, 10, 0.25]];
    for (const [f, q, g] of woods) {
      const band = clicks.slice();
      biquad(band, sr, 'bp', f * (1 + (r() - 0.5) * 0.04), q);
      for (let i = 0; i < len; i++) d[i] += band[i] * g * 3;
    }

    // the gate: a low hinge squeak as it starts to move
    if (heavy) {
      const sq = new Float32Array(len);
      const s0 = 0.1;
      const sDur = 0.45;
      let t = s0;
      while (t < s0 + sDur) {
        const u = (t - s0) / sDur;
        const rate = 300 + 120 * u + r() * 30; // stick-slip fast enough to squeak, but low
        const i = Math.floor(t * sr);
        sq[i] += Math.sin(Math.PI * u) * (0.6 + r() * 0.4);
        t += (1 / rate) * (0.9 + r() * 0.2);
      }
      biquad(sq, sr, 'bp', 520, 3);
      biquad(sq, sr, 'lp', 1400);
      for (let i = 0; i < len; i++) d[i] += sq[i] * 2.4;
    }

    // the close: wooden thud, then the latch
    const thud = Math.floor(closeAt * sr);
    const boom = new Float32Array(Math.floor(sr * (heavy ? 0.9 : 0.6)));
    let n = 0;
    for (let i = 0; i < boom.length; i++) {
      const t = i / sr;
      n = (n + 0.2 * (r() * 2 - 1)) / 1.2;
      boom[i] = heavy
        ? Math.sin(2 * Math.PI * 34 * t) * Math.exp(-t / 0.28) * 1.4 + Math.sin(2 * Math.PI * 68 * t) * Math.exp(-t / 0.12) * 0.6 + n * 7 * Math.exp(-t / 0.05)
        : (Math.sin(2 * Math.PI * 75 * t) * Math.exp(-t / 0.13) * 1.1 + n * 6 * Math.exp(-t / 0.03)) * 0.6;
    }
    biquad(boom, sr, 'lp', heavy ? 320 : 700); // wood is dull: no bright edge on the hit
    const hit = new Float32Array(len); // the close, kept apart so the gate's can echo
    for (let i = 0; i < boom.length && thud + i < len; i++) hit[thud + i] += boom[i];
    // the bar dropping into its brackets: a dull, short knock (no ringing metal)
    const bar = thud + Math.floor(sr * (heavy ? 0.16 : 0.1));
    const knock = new Float32Array(Math.floor(sr * 0.12));
    for (let i = 0; i < knock.length; i++) knock[i] = (r() * 2 - 1) * Math.exp(-i / sr / 0.012);
    biquad(knock, sr, 'bp', heavy ? 260 : 340, 1.4);
    biquad(knock, sr, 'lp', 900);
    for (let i = 0; i < knock.length && bar + i < len; i++) hit[bar + i] += knock[i] * (heavy ? 2.2 : 1.6);
    if (heavy) echo(hit, sr, 1);
    for (let i = 0; i < len; i++) d[i] += hit[i];

    // fade the edges
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      d[i] *= Math.min(1, t / 0.05) * Math.min(1, (seconds - t) / 0.15);
    }
    normalize(d, 0.85);
  }
  return buf;
}

/**
 * The magrefah thrown down on the stone floor (Tamid 5:6): an iron shovel
 * clanging and bouncing, then echoing round the courtyard. "No one in
 * Yerushalayim could hear his friend for the sound of the magrefah" (Tamid 3:8).
 */
export function magrefahSound(ctx: BaseAudioContext, seconds = 3.5): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  // inharmonic partials of a heavy iron plate, each with its own decay
  const modes = [
    [180, 0.9, 1.0],
    [415, 0.7, 0.8],
    [733, 0.55, 0.7],
    [1188, 0.45, 0.55],
    [1690, 0.35, 0.4],
    [2470, 0.25, 0.3],
    [3310, 0.18, 0.2],
  ];
  for (let c = 0; c < 2; c++) {
    const r = rng(300 + c);
    const d = buf.getChannelData(c);
    // the hit and two bounces
    for (const [at, g] of [[0.02, 1], [0.13, 0.55], [0.21, 0.3]] as const) {
      const i0 = Math.floor(at * sr);
      for (const [f, tau, a] of modes) {
        const ff = f * (1 + (r() - 0.5) * 0.02);
        const ph = r() * 6.28;
        for (let i = 0; i < sr * tau * 5 && i0 + i < len; i++) {
          const t = i / sr;
          d[i0 + i] += Math.sin(2 * Math.PI * ff * t + ph) * Math.exp(-t / tau) * a * g * 0.35;
        }
      }
      // the crack of iron on stone
      for (let i = 0; i < sr * 0.03 && i0 + i < len; i++) d[i0 + i] += (r() * 2 - 1) * Math.exp(-i / (sr * 0.006)) * g * 1.2;
    }
    echo(d, sr, 1.1);
    for (let i = 0; i < len; i++) d[i] *= Math.min(1, (seconds - i / sr) / 0.3);
    normalize(d, 0.95);
  }
  return buf;
}

/** Reverb impulse response: exponentially decaying stereo noise. */
export function impulse(ctx: BaseAudioContext, seconds: number, decay: number, early = 0.02): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const r = rng(400 + c);
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      d[i] = t < early ? 0 : (r() * 2 - 1) * Math.pow(1 - t / seconds, decay);
    }
    biquad(d, sr, 'lp', 5000);
  }
  return buf;
}

/** A soft bell-like ding for interactions. */
export function chime(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 1.2);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    d[i] =
      (Math.sin(2 * Math.PI * 880 * t) * 0.6 + Math.sin(2 * Math.PI * 1320 * t) * 0.25 + Math.sin(2 * Math.PI * 2210 * t) * 0.1) *
      Math.exp(-t / 0.35) * (1 - Math.exp(-t / 0.003));
  }
  normalize(d, 0.5);
  return buf;
}
