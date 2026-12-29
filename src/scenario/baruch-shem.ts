import type { Experience } from '../engine/experience';

/**
 * "Baruch Shem kevod malchuto le'olam va'ed" as all the people in the Azara cry it out together, many voices all
 * round you (public/sounds/baruch-shem.m4a, made by scripts/build_baruch_shem.py). In Hebrew in the English game too.
 * At a vidui they draw it out for as long as he says it (baruch-shem-vidui.m4a, the same script),
 * and he is heard above them.
 */
const FILE = 'baruch-shem';
const DRAWN = 'baruch-shem-vidui';
/** How loud they are: alone, and drawing it out while he speaks. */
const LOUD = 1.15;
const UNDER = 0.32;
/** The words are over this long before the file ends (s). */
const TAIL = 0.45;

/**
 * Load it; then `cry()` begins it, and tells while it is heard (null: over). It is null if it can't be heard.
 * `draw()`: the same, drawn out under the vidui, so that the words end after `seconds` (as near as a hardly heard
 * change of its speed can bring them).
 */
export function baruchShemCry(life: Experience): { cry: () => (() => number | null) | null; draw: (seconds: number) => (() => number | null) | null; stop: () => void } {
  const audio = life.audio;
  for (const f of [FILE, DRAWN]) if (!audio.buffer(f)) audio.loadSample(f, `${import.meta.env.BASE_URL}sounds/${f}.m4a`).catch(() => {});
  let now: AudioBufferSourceNode | null = null;
  const stop = () => {
    now?.stop();
    now = null;
  };
  const begin = (file: string, seconds?: number) => {
    const buffer = audio.isUnlocked && audio.buffer(file);
    if (!buffer) return null;
    stop();
    if (file !== DRAWN) life.stopReading?.(); // (at the vidui he reads on)
    const s = audio.ctx.createBufferSource();
    s.buffer = buffer;
    const words = buffer.duration - TAIL;
    const rate = seconds ? Math.min(1.05, Math.max(0.88, words / seconds)) : 1;
    s.playbackRate.value = rate;
    const g = audio.ctx.createGain();
    const begun = audio.ctx.currentTime;
    g.gain.value = file === DRAWN ? UNDER : LOUD;
    // straight to the master: under the open sky, with no echo
    s.connect(g).connect(audio.master);
    s.start();
    now = s;
    return () => (audio.ctx.currentTime - begun > words / rate ? null : 1);
  };
  return { cry: () => begin(FILE), draw: (seconds) => begin(DRAWN, seconds), stop };
}
