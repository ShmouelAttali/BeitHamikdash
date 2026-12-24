import { CatmullRomCurve3, MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { AudioEngine } from '../engine/audio/engine';
import type { Daylight } from '../engine/daylight';
import { lang, onLangChange } from './i18n';
import './intro.css';
import { TRUMPET_LEAD } from '../engine/audio/music';
import { COPYRIGHT, MADE_BY } from './about';

/**
 * The opening: as soon as the world is built, the camera flies in from far off over
 * Har HaZeitim, sweeps low over the Ezrat Nashim and the Nikanor gate ("whoosh"), and
 * rises up the face of the Ulam as the trumpets sound; then it settles into a slow
 * circle round the Mikdash behind the title. Music: public/music/overture.m4a
 * (scripts/build_overture.py); the flight follows the music's clock so the reveal
 * lands on the trumpets.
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
const T = { whoosh: 24.6, reveal: 26, trumpets: 26.3, bow: 29.6, trumpetsEnd: 32.1, end: 37.5, loopIn: 40 } as const;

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
    from: 27, to: 33,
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
const ORBIT = { cx: -95, cz: AXIS_Z, r: 255, y: 105, lookY: 48, speed: (Math.PI * 2) / 160, a0: 0.42 };

/** The flight: [time, camera position, where it looks]. +X is east, -Z north, 1 unit = 1 amah. */
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [980, 300, 140], [-60, 40, AXIS_Z]], // far off over Har HaZeitim, the Mikdash small in the dawn
  [7, [760, 220, 70], [-60, 40, AXIS_Z]],
  [14, [520, 130, 10], [-60, 35, AXIS_Z]],
  [19, [330, 76, -60], [-40, 40, AXIS_Z]], // down toward the Shushan gate
  [22.4, [175, 62, -84], [-40, 45, AXIS_Z]], // over Har HaBayit and the Ezrat Nashim
  [24.6, [22, 72, AXIS_Z], [-70, 52, AXIS_Z]], // whoosh: low over the Nikanor gate
  [26, [-14, 62, AXIS_Z], [-79, 86, AXIS_Z]], // over the Mizbeach as the trumpets sound
  [27.9, [-9.4, 19, -90.9], [-12.2, 16.2, -95]], // down before Nikanor's gate, to the two Kohanim blowing the trumpets on the Duchan
  [29.8, [-9.4, 18.8, -92], [-12.4, 16.2, -95.2]], // slowly nearer, until the people bow at the last teki'ah
  [31.4, [-10.4, 22.6, -99], [-9, 13, -126]], // over their heads, to the rows of people in Ezrat Yisrael
  [33.2, [-7.5, 24, -117], [-9, 13, -145]], // gliding along the rows as they lie on their faces
  [35.8, [-30, 110, -160], [-70, 40, AXIS_Z]], // up over the north wall as they rise, then into the slow circle
];

function orbitAt(t: number, pos: Vector3, look: Vector3): void {
  const a = ORBIT.a0 + ORBIT.speed * (t - T.end);
  pos.set(ORBIT.cx + Math.cos(a) * ORBIT.r, ORBIT.y, ORBIT.cz - Math.sin(a) * ORBIT.r);
  look.set(ORBIT.cx, ORBIT.lookY, ORBIT.cz);
}

type Phase = 'off' | 'fly' | 'title' | 'menu';

export class Intro {
  phase: Phase = 'off';
  /** Where the shadows should be sharp (what the camera looks at). */
  readonly focus = new Vector3(-60, 20, AXIS_Z);
  private t = 0;
  private freeze: number | null;
  private posCurve: CatmullRomCurve3;
  private lookCurve: CatmullRomCurve3;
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
  private readonly _op = new Vector3();
  private readonly _ol = new Vector3();

  constructor(
    private camera: PerspectiveCamera,
    private audio: AudioEngine,
    private daylight: Daylight,
    private o: { touch: boolean; showMenu: () => void },
  ) {
    this.touch = o.touch;
    const q = new URLSearchParams(location.search);
    this.freeze = q.has('intro') ? Number(q.get('intro')) || 0 : null;
    this.posCurve = new CatmullRomCurve3(KEYS.map((k) => new Vector3(...k[1])), false, 'centripetal');
    this.lookCurve = new CatmullRomCurve3(KEYS.map((k) => new Vector3(...k[2])), false, 'centripetal');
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
    else if (this.music && this.phase === 'fly') this.t = this.audio.ctx.currentTime - this.zero; // follow the music
    else this.t += Math.min(dt, 0.1);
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

  /** The camera at time t: the flight, blended into the circle at its end. */
  private pose(t: number, pos: Vector3, look: Vector3): void {
    const last = KEYS[KEYS.length - 1][0];
    orbitAt(t, this._op, this._ol);
    if (t >= T.end) {
      pos.copy(this._op);
      look.copy(this._ol);
      return;
    }
    const tc = Math.min(t, last);
    let i = 0;
    while (i < KEYS.length - 2 && tc > KEYS[i + 1][0]) i++;
    const [t0] = KEYS[i];
    const [t1] = KEYS[i + 1];
    let f = MathUtils.clamp((tc - t0) / (t1 - t0), 0, 1);
    if (i === 0) f = f * f * (3 - 2 * f) * 0.5 + f * 0.5; // ease out of the first hold
    const u = (i + f) / (KEYS.length - 1);
    this.posCurve.getPoint(u, pos);
    this.lookCurve.getPoint(u, look);
    // from the last key on, glide into the circle
    const k = MathUtils.smoothstep(t, last - 1.5, T.end);
    if (k > 0) {
      pos.lerp(this._op, k);
      look.lerp(this._ol, k);
    }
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
