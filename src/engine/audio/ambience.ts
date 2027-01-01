import type { AudioEngine } from './engine';

/**
 * The background sound of Har HaBayit: songbirds, and the way out for the voices of the people
 * (world/murmur.ts). No wind: any steady noise under the voices soon becomes tiring.
 */
export class Ambience {
  /** Everybody together: goes down while a line is read aloud or the Levi'im sing. */
  readonly people: GainNode;
  private birdsGain: GainNode;
  private timers: number[] = [];
  private running = false;

  constructor(private audio: AudioEngine) {
    const c = audio.ctx;
    this.birdsGain = c.createGain();
    this.people = c.createGain();
    this.birdsGain.gain.value = 0.5;
    for (const g of [this.people, this.birdsGain]) g.connect(audio.ambient);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.audio.whenReady(() => {
      this.scheduleBirds();
    });
  }

  /** The people hush (1 = as usual, 0 = silent). */
  setHush(level: number): void {
    this.people.gain.setTargetAtTime(level, this.audio.ctx.currentTime, 0.4);
  }

  setBirds(level: number): void {
    this.birdsGain.gain.setTargetAtTime(level * 0.5, this.audio.ctx.currentTime, 1);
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

  stop(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.running = false;
  }
}
