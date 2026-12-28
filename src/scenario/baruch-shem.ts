import type { Experience } from '../engine/experience';

/**
 * "Baruch Shem kevod malchuto le'olam va'ed" as all the people in the Azara cry it out together, many voices all
 * round you (public/sounds/baruch-shem.m4a, made by scripts/build_baruch_shem.py). In Hebrew in the English game too.
 */
const FILE = 'baruch-shem';
/** The words are over this long before the file ends (s). */
const TAIL = 0.45;

/** Load it; then `cry()` begins it, and tells while it is heard (null: over). It is null if it can't be heard. */
export function baruchShemCry(life: Experience): { cry: () => (() => number | null) | null; stop: () => void } {
  const audio = life.audio;
  if (!audio.buffer(FILE)) audio.loadSample(FILE, `${import.meta.env.BASE_URL}sounds/${FILE}.m4a`).catch(() => {});
  let now: AudioBufferSourceNode | null = null;
  const stop = () => {
    now?.stop();
    now = null;
  };
  return {
    cry() {
      const buffer = audio.isUnlocked && audio.buffer(FILE);
      if (!buffer) return null;
      stop();
      life.stopReading?.();
      const s = audio.ctx.createBufferSource();
      s.buffer = buffer;
      const g = audio.ctx.createGain();
      g.gain.value = 1.15;
      // straight to the master: under the open sky, with no echo
      s.connect(g).connect(audio.master);
      s.start();
      now = s;
      const begun = audio.ctx.currentTime;
      return () => (audio.ctx.currentTime - begun > buffer.duration - TAIL ? null : 1);
    },
    stop,
  };
}
