import { Vector3, type PerspectiveCamera } from 'three';
import type { AudioEngine } from '../engine/audio/engine';
import type { Daylight } from '../engine/daylight';
import { lang, onLangChange } from './i18n';
import './intro.css';
import { FlightPath, type FlightKey } from './flight-path';
import { TRUMPET_LEAD } from '../engine/audio/music';
import { COPYRIGHT, MADE_BY } from './about';

/**
 * The opening: as soon as the world is built, the camera flies in from far off over
 * Har HaZeitim, comes down over the full Ezrat Nashim and in through Nikanor's open gate, and stays by
 * the two Kohanim with the trumpets and the Levi'im playing behind them, till they blow. It turns to the people in
 * Ezrat Yisrael as they bow, goes in close to the Kohen Gadol, who offers the parts at the top of the
 * kevesh (intro-avodah.ts), and rises on over the other half of the people, turning to the Heichal,
 * into a slow circle round the Mikdash behind the title.
 * It is one unhurried movement, never turning sharply. Music: public/music/overture.m4a
 * (scripts/build_overture.py); the flight follows the music's clock so it
 * is in its place when the trumpets sound.
 *
 * Any click or key skips straight to the title; on the title, a click opens the
 * scenario cards (the Hud's overlay). The circle keeps turning behind the cards
 * until a scenario starts.
 *
 * ?nointro (and the test links ?scenario= / ?at= / ?sandbox, and ?shirsync for tapping song times) skip all of this;
 * ?intro=T freezes the flight at T seconds (for screenshots).
 */

/** Times (s) in the music, set in scripts/build_overture.py. */
/** trumpets, trumpetsEnd: from the first of the trumpets' blasts to the end of the last.
 * bow: the last teki'ah of their teki'ah-teru'ah-teki'ah (Tamid 7:3: at each teki'ah, a bow). */
const T = { trumpets: 26.3, bow: 29.6, trumpetsEnd: 32.1, end: 41.5, loopIn: 40 } as const;

type Label = { he: string; en: string };

const CAPTIONS: { from: number; to: number; text: Label; src: Label }[] = [
  {
    from: 2.5, to: 8.5,
    text: { he: 'מי שלא ראה ירושלים בתפארתה — לא ראה כרך נחמד מעולם', en: 'Whoever has not seen Jerusalem in its splendor has never seen a lovely city' },
    src: { he: 'סוכה נא ע״ב', en: 'Sukkah 51b' },
  },
  {
    from: 10.5, to: 17,
    text: { he: 'וְעָשׂוּ לִי מִקְדָּשׁ וְשָׁכַנְתִּי בְּתוֹכָם', en: 'And let them make Me a Sanctuary, that I may dwell among them' },
    src: { he: 'שמות כה, ח', en: 'Exodus 25:8' },
  },
  {
    from: 34, to: 40.5, // as the Heichal comes into view
    text: { he: 'מי שלא ראה בית המקדש בבנינו — לא ראה בנין מפואר מעולם', en: 'Whoever has not seen the Beit HaMikdash standing has never seen a magnificent building' },
    src: { he: 'סוכה נא ע״ב', en: 'Sukkah 51b' },
  },
];

const U = {
  title: { he: 'בית המקדש', en: 'The Holy Temple' },
  tagline: { he: 'חיים את המקדש', en: 'Live the Mikdash' },
  start: { he: 'לחצו כדי להתחיל', en: 'Click to begin' },
  startTouch: { he: 'געו במסך כדי להתחיל', en: 'Tap to begin' },
  skip: { he: 'לחצו כדי לדלג', en: 'Click to skip' },
  skipTouch: { he: 'געו כדי לדלג', en: 'Tap to skip' },
  sound: { he: '🔊 הפעלת מוזיקה', en: '🔊 Play music' },
} as const;

/** The Mikdash's centre line (z) and the point the camera circles: the Heichal. */
const AXIS_Z = -87.5;
const ORBIT = { cx: -95, cz: AXIS_Z, r: 255, y: 105, lookY: 48, speed: (Math.PI * 2) / 160, a0: 0.12 };
/** The circle begins this much nearer and lower, and widens slowly (over some `over` seconds). */
const NEAR = { r: 105, y: 25, over: 9 };

/** The flight: [time, camera position, where it looks]. +X is east, -Z north, 1 unit = 1 amah. */
const KEYS: FlightKey[] = [
  [0, [565, 187, 30], [-60, 40, AXIS_Z]], // over Har HaZeitim, the Mikdash small in the dawn
  [7, [316, 109, -46], [-60, 38, AXIS_Z]], // down toward the Shushan gate
  [12.3, [163, 60, -79], [-60, 36, AXIS_Z]], // over Har HaBayit
  [15.8, [80, 34, -87], [-60, 27, AXIS_Z]], // down over the Ezrat Nashim, toward Nikanor's gate
  [18, [38, 25, AXIS_Z], [-60, 24, -88]],
  [20.2, [7, 21.7, -87.6], [-20, 18.8, -88.6]], // in through the gate
  [21.4, [-2.5, 22.2, -87.6], [-20, 19.6, -90]], // between its open doors
  [23.4, [-7.4, 22.1, -87.8], [-14.4, 18.6, -94.6]], // turning to the right: the Levi'im playing, and before them the two Kohanim with the trumpets
  [27.3, [-9.5, 22.2, -88.2], [-13.4, 18.3, -95.4]], // hardly moving, as they lift the trumpets and blow
  [29, [-10.8, 24, -87], [-21, 19.7, -87]], // rising, and turning slowly to the left
  [30.8, [-14.5, 27.5, -86.5], [-23, 19.5, -69]], // the south half of the people, going down on their faces at the last teki'ah
  [33.6, [-26.4, 30, -73], [-37, 26.8, -63]], // in to the Kohen Gadol at the top of the kevesh, who throws the parts onto the fire
  [36.2, [-9.5, 49, -83.5], [-41, 22, -101]], // rising, and turning over the north half of the people toward the Heichal
  [38.4, [5, 67, -84.5], [-70, 40, -94]], // over the top of the wall, drawing back
];

function orbitAt(t: number, pos: Vector3, look: Vector3): void {
  const a = ORBIT.a0 + ORBIT.speed * (t - T.end);
  const near = Math.exp(-Math.max(0, t - T.end) / NEAR.over);
  const r = ORBIT.r - NEAR.r * near;
  pos.set(ORBIT.cx + Math.cos(a) * r, ORBIT.y - NEAR.y * near, ORBIT.cz - Math.sin(a) * r);
  look.set(ORBIT.cx, ORBIT.lookY, ORBIT.cz);
}

/** The keys, and on into the circle, at the circle's own pace. */
function flightPath(): FlightPath {
  const [pos, look, pos2, look2] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const step = 0.05;
  orbitAt(T.end, pos, look);
  orbitAt(T.end + step, pos2, look2);
  return new FlightPath([...KEYS, [T.end, pos.toArray(), look.toArray()]], { pos: pos2, look: look2, step });
}

type Phase = 'off' | 'fly' | 'title' | 'menu';

export class Intro {
  phase: Phase = 'off';
  /** Where the shadows should be sharp (what the camera looks at). */
  readonly focus = new Vector3(-60, 20, AXIS_Z);
  private t = 0;
  private freeze: number | null;
  private readonly path = flightPath();
  private overture: AudioBuffer | null = null;
  private loop: AudioBuffer | null = null;
  private bus: GainNode;
  private music: AudioBufferSourceNode | null = null;
  private loopSrc: AudioBufferSourceNode | null = null;
  /** ctx time at which the overture's 0 is (while it plays). */
  private zero = 0;
  private root: HTMLDivElement;
  private caption: HTMLDivElement;
  private hint: HTMLDivElement;
  private soundBtn: HTMLButtonElement;
  private titleEl: HTMLDivElement;
  private veil: HTMLDivElement;
  private shown = -1;
  private revealed = false;
  private called = false;
  /** Called once, just before the trumpets sound, with how long they do: the two Kohanim blow them. */
  onTrumpets: ((seconds: number) => void) | null = null;
  /** Called once at the trumpets' last teki'ah: the people in the Azara bow. */
  onBow: (() => void) | null = null;
  /** Called when a scenario starts and the opening is over. */
  onEnd: (() => void) | null = null;
  private readonly touch: boolean;
  private readonly _p = new Vector3();
  private readonly _l = new Vector3();

  constructor(
    private camera: PerspectiveCamera,
    private audio: AudioEngine,
    private daylight: Daylight,
    private o: { touch: boolean; showMenu: () => void },
  ) {
    this.touch = o.touch;
    const q = new URLSearchParams(location.search);
    this.freeze = q.has('intro') ? Number(q.get('intro')) || 0 : null;
    this.bus = audio.ctx.createGain();
    this.bus.connect(audio.master);

    this.root = document.createElement('div');
    this.root.className = 'intro';
    this.root.innerHTML = `
      <div class="bars"><div class="bar top"></div><div class="bar bottom"></div></div>
      <div class="caption"></div>
      <div class="title"><h1></h1><div class="sub"></div><div class="press"></div><div class="credit"><div class="by"></div><div class="copy"></div></div></div>
      <div class="hint"></div>
      <button class="sound" type="button"></button>
      <div class="veil"></div>`;
    this.caption = this.root.querySelector('.caption')!;
    this.hint = this.root.querySelector('.hint')!;
    this.soundBtn = this.root.querySelector('.sound')!;
    this.titleEl = this.root.querySelector('.title')!;
    this.veil = this.root.querySelector('.veil')!;
    this.soundBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.startMusic(this.t);
      this.soundBtn.classList.remove('show');
    });
    onLangChange(() => this.renderText());
    this.renderText();
  }

  /** Should the opening run at all? (not for test links, or when asked not to) */
  static wanted(): boolean {
    const q = new URLSearchParams(location.search);
    return !['nointro', 'scenario', 'at', 'sandbox', 'shirsync'].some((k) => q.has(k));
  }

  /** Download the music (during loading; the flight goes on without it if it fails). */
  async load(): Promise<void> {
    const base = import.meta.env.BASE_URL;
    const get = async (f: string) => {
      const r = await fetch(`${base}music/${f}`);
      if (!r.ok) throw new Error(f);
      return this.audio.ctx.decodeAudioData(await r.arrayBuffer());
    };
    const [a, b] = await Promise.allSettled([get('overture.m4a'), get('title-loop.m4a')]);
    this.overture = a.status === 'fulfilled' ? a.value : null;
    this.loop = b.status === 'fulfilled' ? b.value : null;
  }

  /** How far the flight is (s); it goes on counting behind the title. */
  get time(): number {
    return this.t;
  }

  get active(): boolean {
    return this.phase !== 'off';
  }

  /** The world is ready: begin the flight (or go straight to the title). */
  begin(): void {
    document.body.classList.add('intro-on');
    document.body.appendChild(this.root);
    this.phase = 'fly';
    this.t = this.freeze ?? 0;
    // dawn: the sun just up behind the camera, lighting the Mikdash's east face
    this.daylight.set(2, 100, 0);
    this.daylight.set(14, 104, T.end);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('pointerdown', this.onInput, true);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('click', this.onClick, true);
    if (reduced && this.freeze === null) {
      this.t = T.end; // no flight at all: straight to the circle
      this.toTitle(false);
      return;
    }
    this.root.classList.add('flying');
    if (this.audio.ctx.state === 'running' || this.audio.isUnlocked) {
      this.audio.unlock();
      this.startMusic(this.t);
    } else {
      // the browser holds sound back until the first click: offer it, without skipping
      setTimeout(() => this.phase === 'fly' && this.soundBtn.classList.add('show'), 600);
    }
    setTimeout(() => this.phase === 'fly' && this.hint.classList.add('show'), 1800);
    this.veil.classList.add('on');
    requestAnimationFrame(() => this.veil.classList.remove('on'));
  }

  /** iOS lets sound start only on a click (not on the press): try again here. */
  private onClick = (): void => {
    this.audio.unlock();
    if (this.phase !== 'fly' && this.phase !== 'off') this.startLoop(0.05);
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
    this.onInput(e);
  };

  private onInput = (e: Event): void => {
    // a tap meant for the loading screen (it is still fading out) is not a skip
    if (e.target instanceof Element && e.target.closest('#loading')) return;
    // the "play music" button turns the music on; it doesn't skip the flight
    if (e.target instanceof Element && e.target.closest('.intro .sound')) return;
    if (this.phase === 'fly') {
      e.stopPropagation();
      e.preventDefault();
      this.audio.unlock(); // the click that skips can also bring the sound in
      this.toTitle(true);
    } else if (this.phase === 'title') {
      if (e.target instanceof Element && e.target.closest('.toolbar')) return;
      e.stopPropagation();
      e.preventDefault();
      this.audio.unlock();
      this.toMenu();
    }
  };

  private startMusic(at: number): void {
    if (!this.overture || this.music || at >= T.loopIn) {
      if (!this.loopSrc) this.startLoop(0.5);
      return;
    }
    const c = this.audio.ctx;
    const src = c.createBufferSource();
    src.buffer = this.overture;
    src.connect(this.bus);
    this.bus.gain.cancelScheduledValues(c.currentTime);
    this.bus.gain.setValueAtTime(0, c.currentTime);
    this.bus.gain.linearRampToValueAtTime(1, c.currentTime + (at > 0.2 ? 0.6 : 0.05));
    const now = c.currentTime + 0.03;
    src.start(now, at);
    this.zero = now - at;
    this.music = src;
    // the title loop comes in under the overture's last chord
    this.startLoop(Math.max(0, T.loopIn - 4 - at) + 0.03, 4);
  }

  private startLoop(delay: number, fade = 1.5): void {
    if (!this.loop || this.loopSrc) return;
    const c = this.audio.ctx;
    const g = c.createGain();
    const at = c.currentTime + delay;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(1, at + fade);
    const src = c.createBufferSource();
    src.buffer = this.loop;
    src.loop = true;
    src.connect(g).connect(this.bus);
    src.start(at);
    this.loopSrc = src;
  }

  /** Skip (or the flight is over): the title, the camera circling. */
  private toTitle(skipped: boolean): void {
    if (this.phase !== 'fly') return;
    this.phase = 'title';
    this.root.classList.remove('flying');
    this.hint.classList.remove('show');
    this.soundBtn.classList.remove('show');
    this.caption.classList.remove('show');
    this.shown = -1;
    if (skipped) {
      // a quick dip to black, then the title over the circling view
      this.veil.classList.add('on');
      setTimeout(() => {
        this.t = Math.max(this.t, T.end);
        this.daylight.set(14, 104, 0);
        this.veil.classList.remove('on');
      }, 350);
      const c = this.audio.ctx;
      if (this.music) {
        this.bus.gain.cancelScheduledValues(c.currentTime);
        this.bus.gain.setValueAtTime(this.bus.gain.value, c.currentTime);
        this.bus.gain.linearRampToValueAtTime(0, c.currentTime + 0.35);
        this.bus.gain.linearRampToValueAtTime(1, c.currentTime + 0.7);
        this.music.stop(c.currentTime + 0.36);
        this.music = null;
        this.loopSrc?.stop();
        this.loopSrc = null;
      }
      this.startLoop(0.4, 2);
    }
    setTimeout(() => this.titleEl.classList.add('show'), skipped ? 400 : 0);
  }

  /** The title was clicked: the scenario cards. */
  private toMenu(): void {
    this.phase = 'menu';
    this.titleEl.classList.remove('show');
    this.root.classList.add('menu');
    document.body.classList.remove('intro-on');
    this.startLoop(0.05);
    this.o.showMenu();
  }

  /** A scenario starts: fade the music out and give the camera back. */
  end(): void {
    if (this.phase === 'off') return;
    this.phase = 'off';
    window.removeEventListener('pointerdown', this.onInput, true);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('click', this.onClick, true);
    document.body.classList.remove('intro-on');
    const c = this.audio.ctx;
    this.bus.gain.cancelScheduledValues(c.currentTime);
    this.bus.gain.setValueAtTime(this.bus.gain.value, c.currentTime);
    this.bus.gain.linearRampToValueAtTime(0, c.currentTime + 1.5);
    const stopAt = c.currentTime + 1.6;
    this.music?.stop(stopAt);
    this.loopSrc?.stop(stopAt);
    this.music = this.loopSrc = null;
    this.root.remove();
    this.onEnd?.();
  }

  /** Move the camera (call each frame instead of the player's controls while active). */
  update(dt: number): void {
    if (this.phase === 'off') return;
    if (this.freeze !== null && this.phase === 'fly') this.t = this.freeze;
    else this.t += Math.min(dt, this.music ? 0.5 : 0.1);
    if (this.music && this.phase === 'fly' && this.freeze === null) {
      // Follow the music, but gently: its clock moves in uneven steps, and taking the time straight
      // from it made the picture shake.
      const behind = this.audio.ctx.currentTime - this.zero - this.t;
      this.t += Math.abs(behind) > 1 ? behind : behind * Math.min(1, dt * 0.8);
    }
    const t = this.t;
    if (this.phase === 'fly' && t >= T.end) this.toTitle(false);
    this.pose(t, this._p, this._l);
    this.camera.position.copy(this._p);
    this.camera.lookAt(this._l);
    this.focus.set(this._l.x, 20, this._l.z);
    if (this.phase === 'fly') this.captions(t);
    if (this.phase === 'fly' && !this.called && t >= T.trumpets - TRUMPET_LEAD && t < T.trumpetsEnd) {
      this.called = true;
      this.onTrumpets?.(T.trumpetsEnd - Math.max(t, T.trumpets));
    }
    if (this.phase === 'fly' && !this.revealed && t >= T.bow && t < T.bow + 3) {
      this.revealed = true;
      this.onBow?.();
    }
  }

  /** The camera at time t: the flight, and from its end the circle. */
  private pose(t: number, pos: Vector3, look: Vector3): void {
    if (t >= T.end) orbitAt(t, pos, look);
    else this.path.at(t, pos, look);
  }

  private captions(t: number): void {
    const i = CAPTIONS.findIndex((c) => t >= c.from && t < c.to);
    if (i === this.shown) return;
    this.shown = i;
    if (i < 0) {
      this.caption.classList.remove('show');
      return;
    }
    const c = CAPTIONS[i];
    const l = lang();
    this.caption.classList.remove('show');
    // let the old one fade before the new words appear
    setTimeout(() => {
      if (this.shown !== i) return;
      this.caption.innerHTML = `<div class="q"></div><div class="src"></div>`;
      this.caption.querySelector('.q')!.textContent = c.text[l];
      this.caption.querySelector('.src')!.textContent = c.src[l];
      this.caption.classList.add('show');
    }, 250);
  }

  private renderText(): void {
    const l = lang();
    this.titleEl.querySelector('h1')!.textContent = U.title[l];
    this.titleEl.querySelector('.sub')!.textContent = U.tagline[l];
    this.titleEl.querySelector('.press')!.textContent = (this.touch ? U.startTouch : U.start)[l];
    this.titleEl.querySelector('.credit .by')!.textContent = MADE_BY[l];
    this.titleEl.querySelector('.credit .copy')!.textContent = COPYRIGHT[l];
    this.hint.textContent = (this.touch ? U.skipTouch : U.skip)[l];
    this.soundBtn.textContent = U.sound[l];
    this.shown = -1;
  }
}
