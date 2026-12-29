import type { Lang } from '../ui/i18n';

/**
 * Reading aloud: a short line from the Torah, the Mishnah or the Rambam at each step, and
 * what the people say, in Hebrew (or English when the game is in English).
 *
 * Each line is a recording made ahead of time (public/voice/<lang>/<key>.mp3, made by
 * scripts/build_voice_he.py and build_voice.py; `index.json` lists them), found by a hash of its words, so a line
 * plays the same on every device. A line with no recording (one that changed since) is not
 * read at all: never the device's own voice, so every line sounds the same everywhere.
 * On or off is kept in the browser.
 */

const KEY = 'voice';

/** The words as recorded: without quotation marks, single spaces. (scripts/build_voice.py does the same.) */
export function voiceText(text: string): string {
  return text.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
}

/** The file name of a line's recording: two 32-bit FNV-1a hashes of its UTF-16 code units. */
export function voiceKey(text: string): string {
  const t = voiceText(text);
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ (c >>> 3), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** How loud a recording is, moment by moment: `RATE` values a second, 0..1 of its own loud moments. */
const RATE = 60;
async function loudness(url: string): Promise<Float32Array> {
  const bytes = await (await fetch(url)).arrayBuffer();
  const rate = 16000;
  return envelope((await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes)).getChannelData(0), rate, RATE);
}

/** How loud `wave` is (`rate` samples a second), `per` values a second, 0..1 of its own loud moments. */
export function envelope(wave: Float32Array, rate: number, per: number): Float32Array {
  const hop = rate / per;
  const out = new Float32Array(Math.ceil(wave.length / hop));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * hop);
    const to = Math.min(wave.length, Math.floor(from + hop * 1.5));
    let sum = 0;
    for (let j = from; j < to; j++) sum += wave[j] * wave[j];
    out[i] = Math.sqrt(sum / Math.max(1, to - from));
  }
  const loud = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.93)] || 1;
  // the quiet between words closes the mouth
  return out.map((v) => Math.min(1, Math.max(0, (v / loud - 0.12) / 0.88)));
}

export class Voice {
  private on = localStorage.getItem(KEY) !== 'off';
  private listeners = new Set<() => void>();
  /** Called when speaking starts and ends (the music can go quieter meanwhile). */
  onSpeaking?: (speaking: boolean) => void;
  /** A line asked for before the first tap (browsers only play sound after one), played at that tap. */
  private pending: { text: string; l: Lang } | null = null;
  private unlocked = false;
  /** The recordings there are, by language (their keys). */
  private recorded = new Map<Lang, Set<string>>();
  /** The recording playing now. */
  private audio: HTMLAudioElement | null = null;
  private paused = false;

  constructor() {
    for (const l of ['he', 'en'] as Lang[]) {
      fetch(`${import.meta.env.BASE_URL}voice/${l}/index.json`)
        .then((r) => (r.ok ? r.json() : []))
        .then((keys: string[]) => {
          this.recorded.set(l, new Set(keys));
          this.changed();
        })
        .catch(() => {});
    }
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      const p = this.pending;
      this.pending = null;
      if (p) this.speak(p.text, p.l);
    };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  /** Are there recordings at all? */
  get available(): boolean {
    return [...this.recorded.values()].some((s) => s.size > 0);
  }

  /** Who walks with you now, when some lines have a second recording in his own voice (`<key>-<name>.mp3`). */
  speaker: () => string | null = () => null;

  /** The recording of `text`: the speaker's own one if there is one, else the usual one; null = none. */
  private recording(text: string, l: Lang): string | null {
    const have = this.recorded.get(l);
    const key = voiceKey(text);
    const who = this.speaker();
    if (who && have?.has(`${key}-${who}`)) return `${key}-${who}`;
    return have?.has(key) ? key : null;
  }

  get enabled(): boolean {
    return this.on;
  }

  set enabled(v: boolean) {
    this.on = v;
    localStorage.setItem(KEY, v ? 'on' : 'off');
    if (!v) this.stop();
    this.changed();
  }

  /** Are there recordings for that language? */
  canSpeak(l: Lang): boolean {
    return (this.recorded.get(l)?.size ?? 0) > 0;
  }

  /** Play the recording of `text` (stopping whatever was playing). No recording: silence. */
  speak(text: string, l: Lang): void {
    const file = text && this.on ? this.recording(text, l) : null;
    if (!file) return;
    if (!this.unlocked) {
      this.pending = { text, l };
      return;
    }
    this.stopAudio();
    const a = new Audio(`${import.meta.env.BASE_URL}voice/${l}/${file}.mp3`);
    this.audio = a;
    const done = () => {
      if (this.audio !== a) return;
      this.audio = null;
      this.onSpeaking?.(false);
    };
    a.onplay = () => this.onSpeaking?.(true);
    a.onended = done;
    a.onerror = done;
    if (!this.paused) this.playAudio(a, done);
  }

  /**
   * How loud `text`, playing now, is (for the mouth of the one who says it), until it is over and
   * that gives null. Null at once if it isn't what is playing.
   */
  level(text: string, l: Lang): (() => number | null) | null {
    const a = this.audio;
    if (!a?.src.endsWith(`/${l}/${this.recording(text, l)}.mp3`)) return null;
    let loud: Float32Array | null = null;
    loudness(a.src).then((l) => (loud = l)).catch(() => {});
    return () => {
      if (this.audio !== a) return null;
      return a.paused || !loud ? 0 : (loud[Math.floor(a.currentTime * RATE)] ?? 0);
    };
  }

  /** How many seconds in the recording of `text`, playing now, is; null if it isn't what is playing. */
  time(text: string, l: Lang): number | null {
    const a = this.audio;
    return a?.src.endsWith(`/${l}/${this.recording(text, l)}.mp3`) ? a.currentTime : null;
  }

  /** Start (or go on with) a recording. Pausing it before it began also rejects play(): that isn't its end. */
  private playAudio(a: HTMLAudioElement, failed: () => void): void {
    a.play().catch(() => {
      if (!this.paused) failed();
    });
  }

  /** Hold the reading where it is (the pause menu, a hidden tab), or go on from there. */
  setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    const a = this.audio;
    if (!a) return;
    if (p) a.pause();
    else this.playAudio(a, () => this.audio === a && this.stop());
  }

  private stopAudio(): void {
    const a = this.audio;
    this.audio = null;
    if (a) {
      a.pause();
      a.src = '';
    }
  }

  /** Is a line being played (or waiting for the first tap)? */
  get speaking(): boolean {
    return !!this.audio || !!this.pending;
  }

  stop(): void {
    this.stopAudio();
    this.pending = null;
    this.onSpeaking?.(false);
  }

  subscribe(f: () => void): void {
    this.listeners.add(f);
  }

  private changed(): void {
    for (const f of this.listeners) f();
  }
}
