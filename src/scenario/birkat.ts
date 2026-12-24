import { Object3D } from 'three';
import type { PositionalSound } from '../engine/audio/engine';
import type { Experience } from '../engine/experience';
import type { Person } from '../world/people';
import { envelope } from './voice';

/**
 * The voices of Birkat Kohanim: fifteen Kohanim saying it together, almost at the same moment
 * (public/sounds/birkat-*.m4a, made by scripts/build_birkat.py). Five men in each file, and each
 * file is heard from another part of the row. Said in Hebrew in the English game too.
 */
const FILES = ['birkat-0', 'birkat-1', 'birkat-2'];
/** When each pasuk begins, and how long it all is, in seconds (printed by the script). */
export const PESUKIM = [0.3, 3.85, 7.48];
export const BIRKAT_LENGTH = 11.87;
const RATE = 60; // of the mouths, a second

export type BirkatVoices = {
  /**
   * They say it: `row[i]` are the men heard in file i, and the sound comes from the middle one.
   * Nothing is heard if the recordings did not load.
   */
  say(row: Person[][]): void;
  stop(): void;
};

/** Load the voices (when the step begins, so they are ready when you raise your hands). */
export function birkatVoices(life: Experience): BirkatVoices {
  const audio = life.audio;
  for (const f of FILES) {
    if (!audio.buffer(f)) audio.loadSample(f, `${import.meta.env.BASE_URL}sounds/${f}.m4a`).catch(() => {});
  }
  let playing: (PositionalSound | null)[] = [];
  let over = false;
  return {
    say(row) {
      if (!audio.isUnlocked || !FILES.every((f) => audio.buffer(f))) return;
      life.stopReading?.();
      const begun = audio.ctx.currentTime;
      playing = FILES.map((f, i) => {
        const men = row[i];
        const from = new Object3D(); // at the height of their heads
        men[men.length >> 1].root.getWorldPosition(from.position).y += 3;
        // straight to the master: under the open sky, with no echo
        return audio.playAt(from, f, { volume: 1.1, refDistance: 30, bus: audio.master }); // heard well from Ezrat Yisrael too
      });
      FILES.forEach((f, i) => {
        const b = audio.buffer(f)!;
        const loud = envelope(b.getChannelData(0), b.sampleRate, RATE);
        // each mouth a moment after another's, as the voices are
        row[i].forEach((k, j) => k.speak(() => {
          const t = audio.ctx.currentTime - begun - ((j * 0.37) % 1) * 0.06;
          return over || t > BIRKAT_LENGTH ? null : (loud[Math.max(0, Math.floor(t * RATE))] ?? 0);
        }));
      });
    },
    stop() {
      over = true;
      playing.forEach((p) => p?.stop());
    },
  };
}
