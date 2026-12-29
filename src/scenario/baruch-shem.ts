import type { Experience } from '../engine/experience';

/**
 * "Baruch Shem kevod malchuto le'olam va'ed" as all the people in the Azara cry it out together, many voices all
 * round you (public/sounds/baruch-shem.m4a, made by scripts/build_baruch_shem.py). In Hebrew in the English game too.
 * At a vidui they draw it out for as long as he says it (baruch-shem-vidui.m4a, scripts/build_baruch_shem_vidui.py),
 * and he is heard above them.
 */
const FILE = 'baruch-shem';
const DRAWN = 'baruch-shem-vidui';
/** How loud they are: at first, and drawing it out while he speaks. */
const LOUD = 1.15;
const UNDER = 0.45;
/** The words are over this long before the file ends (s). */
const TAIL = 0.45;

/**
 * Load it; then `cry()` begins it, and tells while it is heard (null: over). It is null if it can't be heard.
 * `draw()`: the same, drawn out under the vidui.
 */
export function baruchShemCry(life: Experience): { cry: () => (() => number | null) | null; draw: () => (() => number | null) | null; stop: () => void } {
  const audio = life.audio;
  for (const f of [FILE, DRAWN]) if (!audio.buffer(f)) audio.loadSample(f, `${import.meta.env.BASE_URL}sounds/${f}.m4a`).catch(() => {});
  let now: AudioBufferSourceNode | null = null;
  const stop = () => {
    now?.stop();
    now = null;
  };
  const begin = (file: string) => {
    const buffer = audio.isUnlocked && audio.buffer(file);
    if (!buffer) return null;
    stop();
    life.stopReading?.();
    const s = audio.ctx.createBufferSource();
    s.buffer = buffer;
    const g = audio.ctx.createGain();
    const begun = audio.ctx.currentTime;
    if (file === DRAWN) {
      g.gain.setValueAtTime(UNDER * 1.7, begun);
      g.gain.setTargetAtTime(UNDER, begun + 0.9, 0.35);
    } else g.gain.value = LOUD;
    // straight to the master: under the open sky, with no echo
    s.connect(g).connect(audio.master);
    s.start();
    now = s;
    return () => (audio.ctx.currentTime - begun > buffer.duration - TAIL ? null : 1);
  };
  return { cry: () => begin(FILE), draw: () => begin(DRAWN), stop };
}
