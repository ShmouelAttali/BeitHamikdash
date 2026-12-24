import type { Object3D } from 'three';
import type { AudioEngine } from './audio/engine';
import { blast } from './audio/music';
import type { Label } from './interact';
import { isTouchDevice } from './quality';
import { lang } from '../ui/i18n';
import { haptics } from './haptics';

/**
 * The trumpet mini-game: blow tekiah (one long blast), teruah (nine short
 * blasts) and tekiah again (Rosh Hashanah 4:9; Tamid 7:3). Hold Space or E (or
 * the big button on a phone, or the trigger in VR) to blow; the sound lasts as long as you hold.
 */

const TEKIAH_MS = 1500; // a long blast: at least this long
const SHORT_MS = 450; // a teruah blast: shorter than this
const TERUAH_COUNT = 9;

const L = {
  title: { he: 'תקיעה בחצוצרה', en: 'Blow the trumpet' },
  tekiah: { he: 'תקיעה', en: 'Tekiah' },
  teruah: { he: 'תרועה', en: 'Teruah' },
  holdKey: { he: 'החזיקו את מקש הרווח (או E) לאורך כל הפס', en: 'Hold SPACE (or E) until the bar is full' },
  holdTouch: { he: 'החזיקו את הכפתור לאורך כל הפס', en: 'Hold the button until the bar is full' },
  tapKey: { he: 'לחצו על הרווח 9 פעמים, קצר ומהר!', en: 'Tap SPACE 9 times, short and quick!' },
  tapTouch: { he: 'געו בכפתור 9 פעמים, קצר ומהר!', en: 'Tap the button 9 times, short and quick!' },
  holdXr: { he: 'החזיקו את ההדק: קול אחד ארוך', en: 'Hold the trigger: one long sound' },
  tapXr: { he: 'לחצו על ההדק 9 פעמים, קצר ומהר!', en: 'Tap the trigger 9 times, short and quick!' },
  tooShort: { he: 'עוד קצת! תקיעה היא קול ארוך', en: 'A bit longer! A tekiah is one long sound' },
  tooLong: { he: 'קצר יותר! תרועה היא קולות קצרים', en: 'Shorter! A teruah is short blasts' },
  great: { he: 'יפה מאוד!', en: 'Great!' },
  blow: { he: 'לתקוע', en: 'Blow' },
  cancel: { he: 'יציאה', en: 'Stop' },
} as const;

type Step = 0 | 1 | 2 | 3; // 3 = finished

export class TrumpetGame {
  /** The game being played now, if any (the VR trigger blows it: xr.ts). */
  static current: TrumpetGame | null = null;
  private el = document.createElement('div');
  private touch = isTouchDevice();
  private step: Step = 0;
  private count = 0;
  private pressedAt = 0;
  private msg: Label | null = null;
  private sound: GainNode | null = null;
  private raf = 0;
  private skipKeyUp = false;
  private eDown = false;
  active = false;
  /** Called when all three are done. */
  onDone?: () => void;

  constructor(private audio: AudioEngine, private trumpet: Object3D) {
    this.el.className = 'trumpet-game';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    addEventListener('keydown', this.keyDown, true);
    addEventListener('keyup', this.keyUp, true);
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    TrumpetGame.current = this;
    this.step = 0;
    this.count = 0;
    this.msg = null;
    this.pressedAt = 0;
    this.skipKeyUp = this.eDown; // the E press that opened the game is not a blast
    this.el.hidden = false;
    this.render();
  }

  stop(): void {
    if (!this.active) return;
    this.release(true);
    this.active = false;
    if (TrumpetGame.current === this) TrumpetGame.current = null;
    this.el.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  private isBlowKey(e: KeyboardEvent): boolean {
    return e.code === 'Space' || e.code === 'KeyE';
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyE') this.eDown = true;
    if (!this.active || !this.isBlowKey(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // E blows here; it does not open info cards
    if (e.repeat || this.skipKeyUp) return;
    this.press();
  };

  private keyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyE') this.eDown = false;
    if (!this.active || !this.isBlowKey(e)) return;
    e.stopImmediatePropagation();
    if (this.skipKeyUp) {
      this.skipKeyUp = false;
      return;
    }
    this.release();
  };

  /** What to do now, in one line (in VR the page's own panel is not seen). */
  get line(): string {
    const t = (l: Label) => l[lang()];
    const name = this.step === 1 ? L.teruah : L.tekiah;
    if (this.pressedAt && this.step !== 1) return `${t(name)} ${Math.round(Math.min(1, (performance.now() - this.pressedAt) / TEKIAH_MS) * 10) * 10}%`;
    if (this.step === 1 && this.count) return `${t(name)} ${this.count}/${TERUAH_COUNT}`;
    if (this.msg && this.msg !== L.great) return t(this.msg);
    return t(this.step === 1 ? L.tapXr : L.holdXr);
  }

  press(): void {
    if (!this.active || this.pressedAt || this.step === 3) return;
    this.pressedAt = performance.now();
    this.msg = null;
    this.trumpet.position.y += 0.04; // lift to the lips
    haptics.hold();
    if (this.audio.isUnlocked && !this.audio.isPaused) {
      const c = this.audio.ctx;
      const g = c.createGain();
      g.gain.value = 0.9;
      g.connect(this.audio.sfx);
      blast(c, g, c.currentTime + 0.01, 8); // cut off on release
      this.sound = g;
    }
    // only the live parts change while held, so the pressed button stays in place
    const tick = () => {
      this.live();
      if (this.pressedAt) this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  release(cancel = false): void {
    if (!this.pressedAt) return;
    const held = performance.now() - this.pressedAt;
    this.pressedAt = 0;
    this.trumpet.position.y -= 0.04;
    haptics.release();
    cancelAnimationFrame(this.raf);
    const g = this.sound;
    this.sound = null;
    if (g) {
      g.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.03);
      setTimeout(() => g.disconnect(), 400);
    }
    if (cancel) return;
    if (this.step === 0 || this.step === 2) {
      if (held >= TEKIAH_MS) this.advance();
      else this.msg = L.tooShort;
    } else if (this.step === 1) {
      if (held <= SHORT_MS) {
        this.count++;
        if (this.count >= TERUAH_COUNT) this.advance();
      } else {
        this.count = 0;
        this.msg = L.tooLong;
      }
    }
    this.render();
  }

  private advance(): void {
    this.step = (this.step + 1) as Step;
    this.msg = L.great;
    if (this.step === 3) {
      // done: straight away, so the trumpet leaves your hand as the last blast ends
      this.stop();
      this.onDone?.();
    }
  }

  private live(): void {
    const bar = this.el.querySelector<HTMLElement>('.bar i');
    if (bar) bar.style.width = `${((this.pressedAt ? Math.min(1, (performance.now() - this.pressedAt) / TEKIAH_MS) : 0) * 100).toFixed(0)}%`;
    const m = this.el.querySelector<HTMLElement>('.msg');
    if (m && !this.msg) m.textContent = '';
    this.el.querySelector('.blow')?.classList.toggle('down', !!this.pressedAt);
    this.el.classList.toggle('blowing', !!this.pressedAt);
  }

  private render(): void {
    const t = (l: Label) => l[lang()];
    const names = [L.tekiah, L.teruah, L.tekiah];
    const chips = names
      .map((n, i) => `<span class="chip ${i < this.step ? 'done' : i === this.step ? 'now' : ''}">${i < this.step ? '✓ ' : ''}${t(n)}</span>`)
      .join('<span class="sep">·</span>');
    let meter = '';
    let help = '';
    if (this.step === 0 || this.step === 2) {
      const p = this.pressedAt ? Math.min(1, (performance.now() - this.pressedAt) / TEKIAH_MS) : 0;
      meter = `<div class="bar"><i style="width:${(p * 100).toFixed(0)}%"></i></div>`;
      help = t(this.touch ? L.holdTouch : L.holdKey);
    } else if (this.step === 1) {
      meter = `<div class="dots">${Array.from({ length: TERUAH_COUNT }, (_, i) => `<i class="${i < this.count ? 'on' : ''}"></i>`).join('')}</div>`;
      help = t(this.touch ? L.tapTouch : L.tapKey);
    }
    const msg = `<div class="msg">${this.msg ? t(this.msg) : ''}</div>`;
    this.el.innerHTML = `<b>🎺 ${t(L.title)}</b><div class="chips">${chips}</div>${meter}<div class="help">${help}</div>${msg}
      <div class="row">${this.touch ? `<button class="blow">🎺 ${t(L.blow)}</button>` : ''}<button class="cancel">✖ ${t(L.cancel)}</button></div>`;
    const blow = this.el.querySelector<HTMLButtonElement>('.blow');
    if (blow) {
      blow.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        blow.setPointerCapture(e.pointerId);
        this.press();
      });
      const up = (e: Event) => {
        e.stopPropagation();
        this.release();
      };
      blow.addEventListener('pointerup', up);
      blow.addEventListener('pointercancel', up);
      blow.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      blow.addEventListener('touchend', (e) => e.stopPropagation());
    }
    this.el.querySelector('.cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stop();
    });
  }
}
