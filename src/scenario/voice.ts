import type { Lang } from '../ui/i18n';

/**
 * Reading aloud with the device's own voice (the Web Speech API): a short line from the
 * Torah, the Mishnah or the Rambam at each step, in Hebrew (or English when the game is in
 * English). Windows, macOS, iOS and Android all have a Hebrew voice; where there is none the
 * line is only shown. On or off is kept in the browser. Later a step's line can be a
 * recording instead, without changing anything else.
 */

const KEY = 'voice';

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

  constructor() {
    const synth = this.synth;
    if (!synth) return;
    const load = () => {
      this.voices = synth.getVoices();
      this.changed();
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
    // Some voices only arrive a while after the page loads (Chrome on Android, Safari).
    for (const ms of [500, 1500, 4000]) window.setTimeout(load, ms);
    // iOS Safari speaks only after speaking once inside a tap or a key press: say an empty line then.
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      synth.speak(u);
      load();
      const p = this.pending;
      this.pending = null;
      if (p) this.speak(p.text, p.l);
    };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, unlock, { capture: true, passive: true });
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

  /** Does this device list a voice for that language? (Without one the line is still asked for, by language.) */
  canSpeak(l: Lang): boolean {
    return !!this.synth && !!this.voiceFor(l);
  }

  /** Read `text` aloud (stopping whatever was being read). */
  speak(text: string, l: Lang): void {
    const synth = this.synth;
    if (!synth || !this.on || !text) return;
    if (!this.unlocked) {
      this.pending = { text, l };
      return;
    }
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

  /** Is a line being read (or about to be)? */
  get speaking(): boolean {
    return !!this.current || this.queued || !!this.pending || !!this.synth?.speaking;
  }

  stop(): void {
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
