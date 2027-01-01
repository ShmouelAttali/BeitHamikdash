import { Vector3, type Object3D } from 'three';
import type { AudioEngine, PositionalSound } from '../engine/audio/engine';
import { doves } from './dove';

/**
 * The turtle-doves that are really there (in the hands of those who bring a bird korban) purr now and
 * then. As with the murmur of the people (murmur.ts) the sound comes from the bird itself: heard only
 * near it, stronger the nearer you are, and with no dove near there is nothing. One at a time.
 * A real turtle-dove, recorded in Essex by naturenotesuk (freesound.org/s/543501, CC0), cut into phrases and cleaned;
 * fetched when the first dove is near.
 */

/** How far one is heard (amot), and the level, full up to REF from it. */
const FAR = 12;
const REF = 2;
const VOLUME = 0.35;
const PHRASES = ['dove/0', 'dove/1', 'dove/2'];

const _p = new Vector3();

/** In the scene, and nothing above it hidden. */
function seen(o: Object3D, scene: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p === scene) return true;
  }
  return false;
}

export class DoveVoices {
  private asked = false;
  private last = '';
  private wait = 1;
  private now: { dove: Object3D; sound: PositionalSound; left: number } | null = null;

  constructor(private audio: AudioEngine, private out: GainNode, private scene: Object3D) {}

  update(dt: number, ear: Vector3): void {
    const { now } = this;
    if (now) {
      now.left -= dt;
      // given away, or you went off: it is cut short softly
      if (now.left > 0 && seen(now.dove, this.scene) && this.far(now.dove, ear) < FAR * 1.3) return;
      if (now.left > 0) {
        now.sound.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.08);
        window.setTimeout(() => now.sound.stop(), 500);
      }
      this.now = null;
      this.wait = 4 + Math.random() * 7;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.5;
    let dove: Object3D | null = null;
    let least = FAR;
    for (const d of doves) {
      if (!seen(d, this.scene)) continue;
      const far = this.far(d, ear);
      if (far < least) [dove, least] = [d, far];
    }
    if (!dove) return;
    if (!this.asked) {
      this.asked = true;
      for (const n of PHRASES) void this.audio.loadSample(n, `${import.meta.env.BASE_URL}sounds/${n}.mp3`).catch(() => {});
    }
    const ready = PHRASES.filter((n) => n !== this.last && this.audio.buffer(n));
    if (!ready.length) return;
    const name = ready[Math.floor(Math.random() * ready.length)];
    const rate = 0.96 + Math.random() * 0.08;
    const buf = this.audio.buffer(name);
    const sound = buf && this.audio.playAt(dove, name, { volume: VOLUME, refDistance: REF, bus: this.out, rate });
    if (!sound) return;
    this.last = name;
    this.now = { dove, sound, left: buf.duration / rate };
  }

  private far(d: Object3D, ear: Vector3): number {
    return d.getWorldPosition(_p).distanceTo(ear);
  }
}
