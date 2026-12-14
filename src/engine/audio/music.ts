import type { Object3D } from 'three';
import type { AudioEngine, PositionalSound } from './engine';
import { cymbal, pluck } from './synth';

/**
 * Placeholder music for the Levi'im on the Duchan: kinnorot (lyres) and a
 * nevel (harp) playing a calm modal tune. At the end of each section the
 * tziltzal (cymbal) sounds and the two silver chatzotzrot blow
 * tekiah–teruah–tekiah (Mishnah Tamid 7:3, Arachin 2:3–5).
 *
 * The melody is generated, not a historical reconstruction; nobody knows how
 * the Shir shel Yom sounded. Swap in a recording with AudioEngine.loadSample.
 */

// D dorian-ish mode, as frequencies (D3 .. D5)
const SCALE = [146.83, 164.81, 174.61, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33];

export class LeviimMusic {
  private source: PositionalSound | null = null;
  private notes = new Map<number, AudioBuffer>();
  private cymbalBuf: AudioBuffer | null = null;
  private timer = 0;
  private nextTime = 0;
  private beat = 0;
  private degree = 7;
  private playing = false;
  /** Seconds per beat. */
  tempo = 0.62;
  /** Beats per section before the trumpets. */
  sectionBeats = 48;

  constructor(private audio: AudioEngine, private where: Object3D) {}

  get isPlaying(): boolean {
    return this.playing;
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.audio.whenReady(() => {
      if (!this.playing) return;
      const c = this.audio.ctx;
      if (!this.notes.size) {
        SCALE.forEach((f, i) => this.notes.set(i, pluck(c, f, 3.2, 0.55, i)));
        this.cymbalBuf = cymbal(c);
      }
      this.source = this.audio.createSource(this.where, 8);
      this.source.gain.gain.value = 0.9;
      this.nextTime = c.currentTime + 0.2;
      this.beat = 0;
      this.timer = window.setInterval(() => this.schedule(), 60);
    });
  }

  stop(): void {
    this.playing = false;
    clearInterval(this.timer);
    const s = this.source;
    if (s) {
      s.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.4);
      window.setTimeout(() => s.stop(), 2500);
    }
    this.source = null;
  }

  toggle(): void {
    if (this.playing) this.stop();
    else this.start();
  }

  private schedule(): void {
    const c = this.audio.ctx;
    while (this.nextTime < c.currentTime + 0.3) {
      const pos = this.beat % (this.sectionBeats + 12);
      if (pos < this.sectionBeats) this.playBeat(pos, this.nextTime);
      else if (pos === this.sectionBeats) this.pause(this.nextTime);
      this.nextTime += this.tempo;
      this.beat++;
    }
  }

  private playBeat(pos: number, t: number): void {
    // Melody: a gentle random walk on the mode, resting on the tonic at phrase ends.
    const phraseEnd = pos % 8 === 7;
    if (phraseEnd) this.degree = Math.random() < 0.5 ? 7 : 4;
    else {
      const stepOpts = [-2, -1, -1, 0, 1, 1, 2];
      this.degree = Math.max(5, Math.min(13, this.degree + stepOpts[Math.floor(Math.random() * stepOpts.length)]));
    }
    if (pos % 8 !== 3 || Math.random() < 0.5) this.note(this.degree, t, 0.5);
    // ornament: a quick grace note now and then
    if (Math.random() < 0.18 && !phraseEnd) this.note(Math.min(14, this.degree + 1), t + this.tempo * 0.5, 0.28);
    // nevel (harp): low drone of tonic and fifth on strong beats
    if (pos % 4 === 0) {
      this.note(0, t, 0.42);
      this.note(4, t + 0.02, 0.3);
    }
    if (pos % 8 === 6) this.note(2, t, 0.25);
  }

  private note(degree: number, t: number, vol: number): void {
    const b = this.notes.get(degree);
    if (!b || !this.source) return;
    const c = this.audio.ctx;
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.004;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.source.gain);
    src.start(t);
  }

  /** End of a section: cymbal, then tekiah–teruah–tekiah on two trumpets. */
  private pause(t: number): void {
    if (!this.source) return;
    const c = this.audio.ctx;
    if (this.cymbalBuf) {
      const src = c.createBufferSource();
      src.buffer = this.cymbalBuf;
      const g = c.createGain();
      g.gain.value = 0.35;
      src.connect(g).connect(this.source.gain);
      src.start(t);
    }
    trumpetCall(c, this.source.gain, t + 1.2);
  }

}

/** One trumpet blast; returns the end time. Two silver trumpets, slightly out of tune with each other. */
export function blast(c: BaseAudioContext, out: AudioNode, t: number, dur: number): number {
  for (const detune of [-6, 7]) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(2600, t + Math.min(0.08, dur * 0.4));
    lp.frequency.setTargetAtTime(1700, t + 0.1, 0.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + Math.min(0.05, dur * 0.3));
    g.gain.setValueAtTime(0.16, t + dur - Math.min(0.08, dur * 0.3));
    g.gain.linearRampToValueAtTime(0, t + dur);
    lp.connect(g).connect(out);
    for (const mult of [1, 2.003]) {
      const o = c.createOscillator();
      o.type = mult === 1 ? 'sawtooth' : 'square';
      o.frequency.value = 293.66 * mult;
      o.detune.value = detune;
      // a little lip vibrato on long notes
      if (dur > 1) {
        const lfo = c.createOscillator();
        const lg = c.createGain();
        lfo.frequency.value = 5.2;
        lg.gain.value = 6;
        lfo.connect(lg).connect(o.detune);
        lfo.start(t + 0.4);
        lfo.stop(t + dur);
      }
      const og = c.createGain();
      og.gain.value = mult === 1 ? 1 : 0.25;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
  return t + dur;
}

/** Tekiah – teruah – tekiah on two silver trumpets, starting at time `t`. Returns the end time. */
export function trumpetCall(c: BaseAudioContext, out: AudioNode, t: number): number {
  let at = blast(c, out, t, 2.2); // tekiah
  at += 0.35;
  for (let i = 0; i < 9; i++) at = blast(c, out, at, 0.14) + 0.07; // teruah
  at += 0.3;
  return blast(c, out, at, 2.2); // tekiah
}
