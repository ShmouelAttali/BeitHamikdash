import type { Note } from './types';

export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Formants (Hz) of sung vowels for men; boys' are about a fifth higher. */
const FORMANTS: Record<string, [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2200, 3010],
  o: [520, 860, 2410],
  u: [320, 870, 2240],
};
const F_GAIN = [1, 0.55, 0.3];
const F_Q = [7, 11, 14];

/**
 * A group of singers on one tune: a few slightly detuned sawtooth "vocal
 * cords" through a bank of three formant filters that shape the vowel of
 * each syllable (taken from the niqqud of the psalm). The words themselves
 * are not pronounced; you hear the vowels, the way a big choir sounds from
 * across a courtyard.
 */
export class Choir {
  private oscs: OscillatorNode[] = [];
  private lfo: OscillatorNode;
  private filters: BiquadFilterNode[] = [];
  private env: GainNode;
  private jitter: number[];
  private lastEnd = -1;

  constructor(
    c: BaseAudioContext,
    out: AudioNode,
    private o: { voices: number; formantScale: number; level: number; seed: number },
  ) {
    const mix = c.createGain();
    mix.gain.value = 1 / Math.sqrt(o.voices);
    this.env = c.createGain();
    this.env.gain.value = 0;
    const sum = c.createGain();
    sum.gain.value = 3.2 * o.level;
    FORMANTS.a.forEach((f, k) => {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * o.formantScale;
      bp.Q.value = F_Q[k];
      const g = c.createGain();
      g.gain.value = F_GAIN[k];
      mix.connect(bp).connect(g).connect(sum);
      this.filters.push(bp);
    });
    // a little of the plain tone, for body
    const body = c.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 900 * o.formantScale;
    const bg = c.createGain();
    bg.gain.value = 0.12;
    mix.connect(body).connect(bg).connect(sum);
    sum.connect(this.env).connect(out);

    // shared vibrato, each voice with its own depth
    this.lfo = c.createOscillator();
    this.lfo.frequency.value = 5.1 + (o.seed % 5) * 0.08;
    let s = o.seed;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.jitter = [];
    for (let i = 0; i < o.voices; i++) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.detune.value = (rand() - 0.5) * 22;
      const depth = c.createGain();
      depth.gain.value = 10 + rand() * 10;
      this.lfo.connect(depth).connect(osc.detune);
      osc.connect(mix);
      this.oscs.push(osc);
      this.jitter.push((rand() - 0.5) * 0.004);
    }
  }

  start(t: number): void {
    this.lfo.start(t);
    for (const o of this.oscs) o.start(t);
  }

  stop(t: number): void {
    this.env.gain.cancelScheduledValues(t);
    this.env.gain.setTargetAtTime(0, t, 0.15);
    this.lfo.stop(t + 1);
    for (const o of this.oscs) o.stop(t + 1);
  }

  /** Sing one syllable at time `t` (seconds, audio clock). `next` is the next syllable's start, if any. */
  sing(n: Note, t: number, nextT: number | null): void {
    const f = hz(n.midi);
    const fresh = t - this.lastEnd > 0.06;
    this.oscs.forEach((o, i) => {
      const v = f * (1 + this.jitter[i]);
      // a new phrase starts on its note; within a phrase the voice glides
      if (fresh) o.frequency.setValueAtTime(v, t - 0.03);
      else o.frequency.setTargetAtTime(v, t - 0.01, 0.025);
    });
    const fm = FORMANTS[n.vowel ?? 'a'] ?? FORMANTS.a;
    this.filters.forEach((bp, k) => bp.frequency.setTargetAtTime(fm[k] * this.o.formantScale, t - 0.02, 0.03));
    const g = this.env.gain;
    const v = n.vol;
    if (fresh) {
      g.setTargetAtTime(v, t, 0.04); // a new phrase
    } else {
      // between syllables, a short dip where the consonant would be
      g.setTargetAtTime(v * 0.45, t - 0.045, 0.012);
      g.setTargetAtTime(v, t, 0.025);
    }
    const end = t + n.dur;
    this.lastEnd = end;
    if (nextT === null || nextT - end > 0.06) g.setTargetAtTime(0, end - 0.04, 0.09);
  }
}

/** A chalil (pipe): a breathy, slightly wavering reed-like tone. */
export function chalilNote(c: BaseAudioContext, out: AudioNode, n: Note, t: number, noise: AudioBuffer): void {
  const f = hz(n.midi);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.28 * n.vol, t + 0.05);
  g.gain.setTargetAtTime(0.24 * n.vol, t + 0.08, 0.2);
  g.gain.setTargetAtTime(0, t + n.dur - 0.03, 0.03);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = f * 5;
  lp.connect(g).connect(out);
  const lfo = c.createOscillator();
  lfo.frequency.value = 5.6;
  const ld = c.createGain();
  ld.gain.value = 9;
  lfo.connect(ld);
  for (const [mult, type, vol] of [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f * mult;
    ld.connect(o.detune);
    const og = c.createGain();
    og.gain.value = vol;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(t + n.dur + 0.4);
  }
  // breath
  const b = c.createBufferSource();
  b.buffer = noise;
  b.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2;
  bp.Q.value = 3;
  const bg = c.createGain();
  bg.gain.value = 0.25;
  b.connect(bp).connect(bg).connect(g);
  b.start(t);
  b.stop(t + n.dur + 0.4);
  lfo.start(t + 0.15);
  lfo.stop(t + n.dur + 0.4);
}
