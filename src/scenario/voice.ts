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

  constructor() {
    const synth = this.synth;
    if (!synth) return;
    const load = () => {
      this.voices = synth.getVoices();
      this.changed();
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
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

  /** Can this device read in that language? */
  canSpeak(l: Lang): boolean {
    return !!this.synth && !!this.voiceFor(l);
  }

  /** Read `text` aloud (stopping whatever was being read). */
  speak(text: string, l: Lang): void {
    const synth = this.synth;
    if (!synth || !this.on || !text) return;
    const v = this.voiceFor(l);
    if (!v) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = l === 'he' ? 0.9 : 0.95;
    u.onstart = () => this.onSpeaking?.(true);
    u.onend = u.onerror = () => this.onSpeaking?.(false);
    synth.speak(u);
  }

  stop(): void {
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
