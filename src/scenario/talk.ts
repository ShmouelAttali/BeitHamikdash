import type { Label } from '../engine/interact';
import { lang } from '../ui/i18n';
import { isFrozen } from '../ui/pause-menu';

/** Someone whose mouth moves as he speaks (a `Person`): `level` is how loud he is now, 0..1, null when he has finished. */
export interface Speaker {
  speak(level: () => number | null): void;
}

/**
 * Talking with the people in the Mikdash: a speech bubble at the bottom of the screen with
 * who is speaking and what they say, read aloud. A line goes on by itself after a while, or the moment
 * the player wants to go on: at a click anywhere, E, Enter or Space (`skip`). A question shows its answers as buttons (or keys 1, 2, 3);
 * while it waits the mouse is let go so they can be clicked (src/ui/free-cursor.ts), and Esc
 * picks the last answer ("not now").
 */

export interface Line {
  /** Who speaks (shown above the words). */
  who: Label;
  text: Label;
  /** An emoji for the speaker. */
  icon?: string;
  /** As it is read aloud, if not as written (the Name is written ה׳ and read "השם"). */
  say?: Label;
  /** The one (or ones) before you who says it: his mouth moves with the words. */
  by?: Speaker | Speaker[] | null;
  /** The same words as on the step card: on a phone they are only heard (src/ui/phone.css). */
  echo?: boolean;
  /** Go on the moment it has been said, with no time left to read it over (someone answers at once). */
  prompt?: boolean;
  /** Its own sound, begun with the line in place of the voice; tells how loud it is (null: it is over). */
  sound?: () => (() => number | null) | null;
  /** Something that happens in the middle of the line, when its recording is so many seconds in (by the language). */
  during?: { at: Label; run: () => void };
}

export interface Answer<T extends string = string> {
  id: T;
  label: Label;
}

export class Talk {
  private el = document.createElement('div');
  private done: ((id: string | null) => void) | null = null;
  private timer = 0;
  /** Counts the times it was closed, so the lines still to come are not said. */
  private closed = 0;
  /** Counts the lines shown. */
  private shown = 0;
  /** Read a line aloud (the device's voice); returns nothing. */
  speak: (text: string) => void = () => {};
  stopSpeaking: () => void = () => {};
  /** How many seconds in a line being read is (null: it isn't read). */
  voiceTime: (text: string) => number | null = () => null;
  /** How loud a line being read is, moment by moment (null: it isn't read). */
  voiceLevel: (text: string) => (() => number | null) | null = () => null;

  constructor() {
    this.el.className = 'talk';
    this.el.hidden = true;
    for (const ev of ['click', 'touchend', 'mousedown'] as const) this.el.addEventListener(ev, (e) => e.stopPropagation());
    this.el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    document.body.append(this.el);
    addEventListener('keydown', (e) => {
      if (this.el.hidden || !this.done) return;
      const buttons = [...this.el.querySelectorAll<HTMLButtonElement>('button[data-id]')];
      const n = Number(e.key);
      if (buttons.length && n >= 1 && n <= buttons.length) {
        e.preventDefault();
        buttons[n - 1].click();
      } else if (!buttons.length && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) {
        e.preventDefault();
        if (!e.repeat) this.skip();
      }
    });
  }

  /** What is still to happen in the middle of this line. */
  private during: (() => void) | null = null;
  /** The player goes on: the line ends now, voice and all. False when nobody speaks, or an answer is awaited. */
  skip(): boolean {
    if (this.el.hidden || !this.done || this.el.classList.contains('ask')) return false;
    const { during } = this;
    this.during = null;
    this.stopSpeaking();
    during?.();
    this.finish(null);
    return true;
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** Say one line; resolves when it has been read (or clicked away). */
  say(line: Line): Promise<void> {
    return this.show(line, []).then(() => undefined);
  }

  /** Say a few lines one after the other. */
  async lines(lines: Line[]): Promise<void> {
    const n = this.closed;
    for (const l of lines) {
      await this.say(l);
      if (this.closed !== n) return;
    }
  }

  /** Ask: the line with answers to choose from; resolves with the chosen answer's id (the last one on Esc). */
  ask<T extends string>(line: Line, answers: Answer<T>[]): Promise<T> {
    return this.show(line, answers).then((id) => (id ?? answers[answers.length - 1].id) as T);
  }

  /** Close it at once (a step was skipped). */
  close(): void {
    this.closed++;
    this.finish(null);
  }

  private show(line: Line, answers: Answer[]): Promise<string | null> {
    this.finish(null);
    this.shown++;
    const t = (l: Label) => l[lang()];
    const text = t(line.text);
    this.el.classList.toggle('ask', answers.length > 0);
    this.el.classList.toggle('echo', !!line.echo);
    this.el.innerHTML = `
      <div class="who">${line.icon ?? '🗣️'} ${t(line.who)}</div>
      <div class="text">${text}</div>
      ${answers.length
        ? `<div class="answers">${answers.map((a, i) => `<button data-id="${a.id}"${i === 0 ? ' class="go"' : ''}>${t(a.label)}<kbd>${i + 1}</kbd></button>`).join('')}</div><button class="close" hidden></button>`
        : `<div class="more">▸</div>`}`;
    this.el.hidden = false;
    const said = (line.say ? t(line.say) : text).replace(/["“”]/g, '');
    const sound = line.sound?.() ?? null;
    if (!sound) this.speak(said);
    const by = Array.isArray(line.by) ? line.by : line.by ? [line.by] : [];
    const heard = sound ? sound : by.length || line.prompt ? this.voiceLevel(said) : null;
    if (by.length) {
      const level = heard ?? this.silentLevel(text.replace(/<[^>]*>/g, ''));
      for (const p of by) p.speak(level);
    }
    return new Promise((resolve) => {
      this.done = resolve;
      this.el.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) => b.addEventListener('click', () => this.finish(b.dataset.id!)));
      // Esc (free-cursor clicks .close): the last answer, "not now"
      this.el.querySelector<HTMLButtonElement>('.close')?.addEventListener('click', () => this.finish(null));
      if (!answers.length) {
        this.el.onclick = () => this.skip();
        // long enough to read it: about 14 letters a second, at least 3 seconds
        // (time in the pause menu or a hidden tab doesn't count)
        let left = line.prompt ? (text.length / 11) * 1000 + 300 : Math.max(3000, (text.length / 11) * 1000 + 1500);
        const wait = line.during ? 25 : line.prompt ? 50 : 200;
        let last = performance.now();
        let gone = 0;
        this.during = line.during?.run ?? null;
        const next = () => {
          const now = performance.now();
          if (!isFrozen()) {
            left -= now - last;
            gone += (now - last) / 1000;
          }
          last = now;
          if (this.during && line.during && (heard ? (this.voiceTime(said) ?? Infinity) : gone) >= Number(t(line.during.at))) {
            const run = this.during;
            this.during = null;
            run();
          }
          if (line.prompt && heard ? heard() === null : left <= 0) this.finish(null);
          else this.timer = window.setTimeout(next, wait);
        };
        this.timer = window.setTimeout(next, wait);
      }
    });
  }

  /** For a line that isn't read aloud: a mouth saying about as many syllables, while the line shows. */
  private silentLevel(text: string): () => number | null {
    const n = this.shown;
    const seconds = text.length / 14;
    let t = 0;
    let last = performance.now();
    return () => {
      const now = performance.now();
      if (!isFrozen()) t += (now - last) / 1000;
      last = now;
      if (this.el.hidden || n !== this.shown || t > seconds) return null;
      // syllables, some fuller than others, with a breath now and then
      return Math.max(0, Math.sin(t * 25)) * (0.55 + 0.35 * Math.sin(t * 7.3)) * (Math.sin(t * 2.1) > -0.85 ? 1 : 0);
    };
  }

  private finish(id: string | null): void {
    clearTimeout(this.timer);
    const d = this.done;
    this.done = null;
    this.during = null;
    this.el.onclick = null;
    if (!d) return;
    this.el.hidden = true;
    d(id);
  }
}
