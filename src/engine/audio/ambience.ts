import type { AudioEngine } from './engine';
import { noise } from './synth';

/**
 * The background sound of Har HaBayit: wind over the mountain, birds and
 * doves, and the murmur of a crowd. Crowd level can be raised for festivals.
 */
export class Ambience {
  private crowdGain: GainNode;
  private windGain: GainNode;
  private birdsGain: GainNode;
  private timers: number[] = [];
  private running = false;
  private crowd = 0.25;

  constructor(private audio: AudioEngine) {
    const c = audio.ctx;
    this.windGain = c.createGain();
    this.crowdGain = c.createGain();
    this.birdsGain = c.createGain();
    this.windGain.gain.value = 0;
    this.crowdGain.gain.value = 0;
    this.birdsGain.gain.value = 0.5;
    for (const g of [this.windGain, this.crowdGain, this.birdsGain]) g.connect(audio.ambient);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.audio.whenReady(() => {
      this.startWind();
      this.startCrowd();
      this.scheduleBirds();
      this.scheduleDoves();
    });
  }

  /** 0 = empty, 1 = packed for the Regalim. */
  setCrowd(level: number): void {
    this.crowd = level;
    this.crowdGain.gain.setTargetAtTime(level * 0.5, this.audio.ctx.currentTime, 1);
  }

  setBirds(level: number): void {
    this.birdsGain.gain.setTargetAtTime(level * 0.5, this.audio.ctx.currentTime, 1);
  }

  private startWind(): void {
    const c = this.audio.ctx;
    const src = c.createBufferSource();
    src.buffer = noise(c, 12, 'pink', 21);
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    lp.Q.value = 0.6;
    src.connect(lp).connect(this.windGain);
    src.start();
    this.windGain.gain.setTargetAtTime(0.16, c.currentTime, 2);
    // Gusts: wander the filter and the level.
    const gust = () => {
      const t = c.currentTime;
      lp.frequency.setTargetAtTime(280 + Math.random() * 700, t, 1.5 + Math.random() * 2);
      this.windGain.gain.setTargetAtTime(0.08 + Math.random() * 0.16, t, 1.5 + Math.random() * 2);
      this.timers.push(window.setTimeout(gust, 2500 + Math.random() * 3500));
    };
    gust();
  }

  /** Many people talking far away: band-passed noise shaped into syllables. */
  private startCrowd(): void {
    const c = this.audio.ctx;
    const base = noise(c, 10, 'pink', 77);
    const voices = [320, 520, 780, 1150];
    voices.forEach((f, i) => {
      const src = c.createBufferSource();
      src.buffer = base;
      src.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 2.5;
      const amp = c.createGain();
      amp.gain.value = 0;
      const pan = c.createStereoPanner();
      pan.pan.value = (i / (voices.length - 1)) * 1.4 - 0.7;
      src.connect(bp).connect(amp).connect(pan).connect(this.crowdGain);
      src.start(c.currentTime, Math.random() * 9);
      // syllable-rate wobble, scheduled a few seconds ahead at a time
      const talk = () => {
        let t = c.currentTime;
        for (let k = 0; k < 30; k++) {
          t += 0.12 + Math.random() * 0.2;
          amp.gain.setTargetAtTime(0.25 + Math.random() * 0.75, t, 0.04);
        }
        this.timers.push(window.setTimeout(talk, (t - c.currentTime) * 1000 - 300));
      };
      talk();
    });
    this.setCrowd(this.crowd);
  }

  private scheduleBirds(): void {
    const next = () => {
      this.chirpSong();
      this.timers.push(window.setTimeout(next, 1500 + Math.random() * 6000));
    };
    this.timers.push(window.setTimeout(next, 1500));
  }

  /** A small songbird: quick rising and falling whistles. */
  private chirpSong(): void {
    const c = this.audio.ctx;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 1.8 - 0.9;
    const g = c.createGain();
    g.gain.value = 0.05 + Math.random() * 0.06;
    pan.connect(g).connect(this.birdsGain);
    let t = c.currentTime + 0.05;
    const base = 2400 + Math.random() * 2200;
    const notes = 2 + Math.floor(Math.random() * 6);
    for (let i = 0; i < notes; i++) {
      const o = c.createOscillator();
      const e = c.createGain();
      const d = 0.05 + Math.random() * 0.09;
      const f0 = base * (0.85 + Math.random() * 0.3);
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * (Math.random() < 0.5 ? 1.35 : 0.75), t + d);
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(1, t + 0.008);
      e.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(e).connect(pan);
      o.start(t);
      o.stop(t + d + 0.02);
      t += d + 0.03 + Math.random() * 0.08;
    }
    window.setTimeout(() => g.disconnect(), (t - c.currentTime + 0.5) * 1000);
  }

  /** Doves (turtle-doves and young pigeons were brought as korbanot): a soft "coo-COO-coo". */
  private scheduleDoves(): void {
    const coo = () => {
      const c = this.audio.ctx;
      const pan = c.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      const g = c.createGain();
      g.gain.value = 0.07;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.connect(pan).connect(g).connect(this.birdsGain);
      let t = c.currentTime + 0.05;
      const f = 440 + Math.random() * 80;
      const pattern: [number, number, number][] = [[0.28, 0.7, 1], [0.5, 1, 0.92], [0.3, 0.6, 0.85], [0.3, 0.6, 0.85]];
      for (const [d, a, p] of pattern) {
        const o = c.createOscillator();
        o.type = 'triangle';
        const e = c.createGain();
        o.frequency.setValueAtTime(f * p * 0.95, t);
        o.frequency.linearRampToValueAtTime(f * p, t + d * 0.3);
        o.frequency.linearRampToValueAtTime(f * p * 0.9, t + d);
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(a, t + 0.06);
        e.gain.setTargetAtTime(0, t + d * 0.7, 0.05);
        o.connect(e).connect(lp);
        o.start(t);
        o.stop(t + d + 0.3);
        t += d + 0.12;
      }
      window.setTimeout(() => g.disconnect(), (t - c.currentTime + 1) * 1000);
      this.timers.push(window.setTimeout(coo, 12000 + Math.random() * 20000));
    };
    this.timers.push(window.setTimeout(coo, 6000));
  }

  stop(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.running = false;
  }
}
