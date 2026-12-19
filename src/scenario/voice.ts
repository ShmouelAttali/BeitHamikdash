import type { Lang } from '../ui/i18n';

/**
 * Reading aloud: a short line from the Torah, the Mishnah or the Rambam at each step, and
 * what the people say, in Hebrew (or English when the game is in English).
 *
 * Each line is a recording made ahead of time (public/voice/<lang>/<key>.mp3, made by
 * scripts/build_voice.py; `index.json` lists them), found by a hash of its words, so a line
 * plays the same on every device. A line with no recording (one that changed since) falls
 * back to the device's own voice (the Web Speech API). On or off is kept in the browser.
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

export class Voice {
  private on = localStorage.getItem(KEY) !== 'off';
  private voices: SpeechSynthesisVoice[] = [];
  private listeners = new Set<() => void>();
  /** Called when speaking starts and ends (the music can go quieter meanwhile). */
  onSpeaking?: (speaking: boolean) => void;
  /** The line being read (kept, or some browsers drop it half way and never say it ended). */
  private current: SpeechSynthesisUtterance | null = null;
  private timer = 0;
  /** A line asked for before the first tap (Safari and Chrome only speak after one), said at that tap. */
  private pending: { text: string; l: Lang } | null = null;
  private unlocked = false;
  /** A line is about to be said (in the short wait after cancel()). */
  private queued = false;
  /** The recordings there are, by language (their keys). */
  private recorded = new Map<Lang, Set<string>>();
  /** The recording playing now. */
  private audio: HTMLAudioElement | null = null;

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
    const synth = this.synth;
    const load = () => {
      if (!synth) return;
      this.voices = synth.getVoices();
      this.changed();
    };
    load();
    synth?.addEventListener?.('voiceschanged', load);
    // Some voices only arrive a while after the page loads (Chrome on Android, Safari).
    for (const ms of [500, 1500, 4000]) window.setTimeout(load, ms);
    // Browsers play sound only after a tap or a key press (iOS Safari speaks only after speaking
    // once inside one): say an empty line then, and the line that was waiting.
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      if (synth) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        synth.speak(u);
      }
      load();
      const p = this.pending;
      this.pending = null;
      if (p) this.speak(p.text, p.l);
    };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  /** Can lines be read aloud here at all (recordings, or the device's voice)? */
  get available(): boolean {
    return this.recorded.size > 0 || !!this.synth;
  }

  private hasRecording(text: string, l: Lang): boolean {
    return !!this.recorded.get(l)?.has(voiceKey(text));
  }

  private get synth(): SpeechSynthesis | null {
    return typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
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

  /** The voice for a language: a Hebrew one (he-IL, or the old code iw) or an English one. */
  voiceFor(l: Lang): SpeechSynthesisVoice | null {
    const ok = (v: SpeechSynthesisVoice) => (l === 'he' ? /^(he|iw)\b/i.test(v.lang) : /^en\b/i.test(v.lang));
    const all = this.voices.filter(ok);
    // a local voice is quicker to start; among them, the system's default first
    return all.find((v) => v.localService && v.default) ?? all.find((v) => v.localService) ?? all[0] ?? null;
  }

  /** Are there recordings for that language, or does this device list a voice for it? */
  canSpeak(l: Lang): boolean {
    return (this.recorded.get(l)?.size ?? 0) > 0 || (!!this.synth && !!this.voiceFor(l));
  }

  /** Read `text` aloud (stopping whatever was being read): its recording, or else the device's voice. */
  speak(text: string, l: Lang): void {
    if (!this.on || !text) return;
    if (!this.unlocked) {
      this.pending = { text, l };
      return;
    }
    this.stopAudio();
    if (this.hasRecording(text, l)) {
      this.synth?.cancel();
      this.play(`${import.meta.env.BASE_URL}voice/${l}/${voiceKey(text)}.mp3`, text, l);
      return;
    }
    const synth = this.synth;
    if (!synth) return;
    const v = this.voiceFor(l);
    // no voice listed for the language: still ask for it by language, the device may have one it doesn't list
    synth.cancel();
    window.clearTimeout(this.timer);
    // Chrome drops a line spoken right after cancel(): wait a moment
    this.queued = true;
    this.timer = window.setTimeout(() => {
      this.queued = false;
      const u = new SpeechSynthesisUtterance(text);
      if (v) u.voice = v;
      u.lang = v?.lang ?? (l === 'he' ? 'he-IL' : 'en-US');
      u.rate = l === 'he' ? 0.9 : 0.95;
      u.onstart = () => this.onSpeaking?.(true);
      const done = () => {
        if (this.current === u) this.current = null;
        this.onSpeaking?.(false);
      };
      u.onend = done;
      u.onerror = (e) => {
        console.warn('voice:', e.error);
        done();
      };
      this.current = u;
      // if the device never says it ended, don't wait on it forever
      window.setTimeout(() => this.current === u && done(), 2500 + text.length * 150);
      if (synth.paused) synth.resume();
      synth.speak(u);
    }, 80);
  }

  /** Play a recording; if it can't be played, say the line with the device's voice. */
  private play(url: string, text: string, l: Lang): void {
    const a = new Audio(url);
    this.audio = a;
    const done = () => {
      if (this.audio !== a) return;
      this.audio = null;
      this.onSpeaking?.(false);
    };
    a.onplay = () => this.onSpeaking?.(true);
    a.onended = done;
    a.onerror = () => {
      if (this.audio !== a) return;
      this.audio = null;
      this.recorded.get(l)?.delete(voiceKey(text));
      this.speak(text, l);
    };
    a.play().catch(() => done());
  }

  private stopAudio(): void {
    const a = this.audio;
    this.audio = null;
    if (a) {
      a.pause();
      a.src = '';
    }
  }

  /** Is a line being read (or about to be)? */
  get speaking(): boolean {
    return !!this.audio || !!this.current || this.queued || !!this.pending || !!this.synth?.speaking;
  }

  stop(): void {
    this.stopAudio();
    window.clearTimeout(this.timer);
    this.queued = false;
    this.pending = null;
    this.current = null;
    this.synth?.cancel();
    this.onSpeaking?.(false);
  }

  subscribe(f: () => void): void {
    this.listeners.add(f);
  }

  private changed(): void {
    for (const f of this.listeners) f();
  }
}
