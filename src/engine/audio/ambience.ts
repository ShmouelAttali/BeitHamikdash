import type { AudioEngine } from './engine';
import { noise } from './synth';

/** How much is heard of people talking and of people praying, 0..1 each, and of the wind. */
export interface Murmur {
  talk: number;
  prayer: number;
  wind: number;
}

/** The loops of scripts/build_background_voices.py: LOOP seconds, with PAD of the other end round them. */
const LOOP = 48;
const PAD = 0.5;
const VOICES = { talk: 0.15, prayer: 0.15 } as const; // the level at 1

/**
 * The background sound of Har HaBayit: birds and doves, people talking and people saying
 * Tehillim (recorded, so many over each other that no sentence stands out), and now and
 * then a breath of wind, with quiet between.
 */
export class Ambience {
  private gains: Record<keyof typeof VOICES, GainNode>;
  /** Everybody together: goes down while a line is read aloud or the Levi'im sing. */
  private people: GainNode;
  private windGain: GainNode;
  private birdsGain: GainNode;
  private timers: number[] = [];
  private running = false;
  private now: Murmur = { talk: 0, prayer: 0, wind: 1 };

  constructor(private audio: AudioEngine) {
    const c = audio.ctx;
    this.windGain = c.createGain();
    this.birdsGain = c.createGain();
    this.people = c.createGain();
    this.gains = { talk: c.createGain(), prayer: c.createGain() };
    this.windGain.gain.value = 0;
    this.birdsGain.gain.value = 0.5;
    for (const g of Object.values(this.gains)) {
      g.gain.value = 0;
      g.connect(this.people);
    }
    for (const g of [this.windGain, this.people, this.birdsGain]) g.connect(audio.ambient);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.audio.whenReady(() => {
      this.startWind();
      void this.startVoices('talk');
      void this.startVoices('prayer');
      this.scheduleBirds();
      this.scheduleDoves();
    });
  }

  /** What is heard where the player is now (see world/murmur.ts). Changes softly. */
  setMurmur(m: Murmur): void {
    const t = this.audio.ctx.currentTime;
    for (const k of ['talk', 'prayer'] as const) {
      if (Math.abs(m[k] - this.now[k]) > 0.005) this.gains[k].gain.setTargetAtTime(m[k] * VOICES[k], t, 1);
      else m[k] = this.now[k];
    }
    this.now = { ...m };
  }

  /** The people hush (1 = as usual, 0 = silent). */
  setHush(level: number): void {
    this.people.gain.setTargetAtTime(level, this.audio.ctx.currentTime, 0.4);
  }

  setBirds(level: number): void {
    this.birdsGain.gain.setTargetAtTime(level * 0.5, this.audio.ctx.currentTime, 1);
  }

  /** Mostly still; a light gust every quarter of a minute or more. */
  private startWind(): void {
    const c = this.audio.ctx;
    const src = c.createBufferSource();
    src.buffer = noise(c, 12, 'pink', 21);
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    lp.Q.value = 0.6;
    src.connect(lp).connect(this.windGain);
    src.start();
    const gust = () => {
      const t = c.currentTime;
      const long = 2 + Math.random() * 3;
      lp.frequency.setTargetAtTime(300 + Math.random() * 350, t, 1.5);
      this.windGain.gain.setTargetAtTime((0.025 + Math.random() * 0.03) * this.now.wind, t, 1.5);
      this.windGain.gain.setTargetAtTime(0, t + long, 2);
      this.timers.push(window.setTimeout(gust, (long + 15 + Math.random() * 25) * 1000));
    };
    this.timers.push(window.setTimeout(gust, 8000));
  }

  /** One of the recorded loops. If it doesn't load, there are simply no voices. */
  private async startVoices(name: keyof typeof VOICES): Promise<void> {
    try {
      await this.audio.loadSample(name, `${import.meta.env.BASE_URL}sounds/${name}.m4a`);
    } catch {
      return;
    }
    const src = this.audio.ctx.createBufferSource();
    src.buffer = this.audio.buffer(name)!;
    src.loop = true;
    src.loopStart = PAD;
    src.loopEnd = PAD + LOOP;
    src.connect(this.gains[name]);
    src.start(0, PAD + Math.random() * LOOP);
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
