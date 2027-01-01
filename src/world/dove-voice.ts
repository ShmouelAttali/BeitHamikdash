import { Vector3, type Object3D } from 'three';
import type { AudioEngine, PositionalSound } from '../engine/audio/engine';
import { doves } from './dove';

/**
 * The turtle-doves that are really there (in the hands of those who bring a bird korban) purr now and
 * then. As with the murmur of the people (murmur.ts) the sound comes from the bird itself: heard only
 * near it, stronger the nearer you are, and with no dove near there is nothing. One at a time.
 */

/** How far one is heard (amot), and the level, full up to REF from it. */
const FAR = 12;
const REF = 2;
const VOLUME = 0.3;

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
    const name = Math.random() < 0.5 ? 'dove' : 'dove2';
    const rate = 0.96 + Math.random() * 0.08;
    const buf = this.audio.buffer(name);
    const sound = buf && this.audio.playAt(dove, name, { volume: VOLUME, refDistance: REF, bus: this.out, rate });
    if (sound) this.now = { dove, sound, left: buf.duration / rate };
  }

  private far(d: Object3D, ear: Vector3): number {
    return d.getWorldPosition(_p).distanceTo(ear);
  }
}
