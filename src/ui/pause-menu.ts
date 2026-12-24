import type { Label } from '../engine/interact';
import { icon, keycap } from './icons';
import { lang, onLangChange } from './i18n';
import { addAbout } from './about';
import { haptics } from '../engine/haptics';
import { headsetBrowser } from '../engine/xr';

/**
 * The three screens: the start screen ('main', choosing a scenario), playing, and the pause
 * menu over the frozen game. While playing, the top toolbar is hidden: its buttons (map, back to
 * the start point, sound, quality, language, all keys) live in the pause menu, which also holds
 * "Continue" and "Exit to the main screen". Esc opens and closes it (src/ui/free-cursor.ts);
 * on phones a ⏸ button does.
 */
export type Mode = 'main' | 'play' | 'pause';

let frozen = false;
/** The game is paused: timers that run by themselves (a line someone says) wait. */
export const isFrozen = (): boolean => frozen;
export const setFrozen = (on: boolean): void => {
  frozen = on;
};

const U = {
  title: { he: 'הפסקה', en: 'Paused' },
  resume: { he: 'המשך', en: 'Continue' },
  exit: { he: 'יציאה למסך הראשי', en: 'Exit to the main screen' },
  exitSub: { he: 'התרחיש נשמר, ואפשר להמשיך ממנו', en: 'The scenario is saved; you can continue it' },
  pause: { he: 'הפסקה', en: 'Pause' },
  voiceOn: { he: 'הקראה בקול: פועלת', en: 'Reading aloud: on' },
  feelOn: { he: 'רטט במגע: פועל', en: 'Vibration: on' },
  feelOff: { he: 'רטט במגע: כבוי', en: 'Vibration: off' },
  voiceOff: { he: 'הקראה בקול: כבויה', en: 'Reading aloud: off' },
} as const;
const t = (l: Label) => l[lang()];

export interface PauseMenu {
  mode: () => Mode;
  setMode: (m: Mode) => void;
  open: () => void;
  resume: () => void;
  /** Put a button of another part of the game in the menu (above "About"). */
  addItem: (el: HTMLElement) => void;
  /** Called each time the menu opens (to bring such a button up to date). */
  onOpen: (f: () => void) => void;
}

export function addPauseMenu(o: {
  /** Freeze or unfreeze the game (time, people, sound, speech). */
  freeze: (on: boolean) => void;
  /** Go back to playing (capture the mouse again). */
  onResume: () => void;
  /** Leave for the start screen. */
  onExit: () => void;
  /** Reading aloud, if there is a voice. */
  voice?: { enabled: boolean; canSpeak: () => boolean };
}): PauseMenu {
  let mode: Mode = 'main';
  const openers: (() => void)[] = [];
  const panel = document.createElement('div');
  panel.className = 'pause-menu';
  panel.hidden = true;
  for (const ev of ['click', 'mousedown', 'touchend'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  const head = document.createElement('h2');
  const resumeBtn = document.createElement('button');
  resumeBtn.className = 'go close'; // "close": Esc and a right-click close the menu with it
  const slot = document.createElement('div');
  slot.className = 'pm-tools';
  const voiceBtn = document.createElement('button');
  voiceBtn.className = 'pm-voice';
  const feelBtn = document.createElement('button');
  feelBtn.className = 'pm-feel';
  const exitBtn = document.createElement('button');
  exitBtn.className = 'pm-exit';
  const about = addAbout();
  panel.append(head, resumeBtn, slot, voiceBtn, feelBtn, about.button, exitBtn);
  document.body.append(panel);

  // phones (and anyone with a free mouse): a small ⏸ button while playing
  const pauseBtn = document.createElement('button');
  pauseBtn.className = 'pause-btn';
  pauseBtn.innerHTML = icon('pause');
  for (const ev of ['mousedown', 'touchend'] as const) pauseBtn.addEventListener(ev, (e) => e.stopPropagation());
  pauseBtn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  pauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    open();
  });
  document.body.append(pauseBtn);

  const toolbar = () => document.querySelector<HTMLElement>('.toolbar');
  const render = () => {
    head.textContent = t(U.title);
    resumeBtn.innerHTML = `${icon('play')}<span>${t(U.resume)}</span>${keycap('Esc')}`;
    exitBtn.innerHTML = `${icon('door')}<span>${t(U.exit)}<small>${t(U.exitSub)}</small></span>`;
    pauseBtn.title = pauseBtn.ariaLabel = t(U.pause);
    const v = o.voice;
    voiceBtn.hidden = !v || !v.canSpeak();
    if (v) voiceBtn.innerHTML = `${icon('voice')}<span>${t(v.enabled ? U.voiceOn : U.voiceOff)}</span>`;
    feelBtn.hidden = !haptics.available && !headsetBrowser;
    feelBtn.innerHTML = `${icon('vibrate')}<span>${t(haptics.enabled ? U.feelOn : U.feelOff)}</span>`;
  };
  onLangChange(render);
  render();

  const setMode = (m: Mode) => {
    const was = mode;
    mode = m;
    document.body.classList.toggle('in-play', m !== 'main');
    document.body.classList.toggle('paused', m === 'pause');
    const bar = toolbar();
    // the toolbar's buttons: on the start screen at the top, in the pause menu inside it
    if (bar) {
      if (m === 'pause' && bar.parentElement !== slot) slot.append(bar);
      else if (m !== 'pause' && bar.parentElement === slot) document.body.append(bar);
    }
    panel.hidden = m !== 'pause';
    if (m !== 'pause') about.close();
    if (m === 'pause' && was !== 'pause') panel.dataset.openedAt = String(performance.now());
    if (m === 'pause') {
      render();
      openers.forEach((f) => f());
    }
    if ((m === 'pause') !== (was === 'pause')) o.freeze(m === 'pause');
  };
  const open = () => {
    if (mode === 'play') setMode('pause');
  };
  const resume = () => {
    if (mode !== 'pause') return;
    setMode('play');
    o.onResume();
  };
  resumeBtn.addEventListener('click', resume);
  exitBtn.addEventListener('click', () => {
    setMode('main');
    o.onExit();
  });
  voiceBtn.addEventListener('click', () => {
    if (!o.voice) return;
    o.voice.enabled = !o.voice.enabled;
    render();
  });
  feelBtn.addEventListener('click', () => {
    haptics.enabled = !haptics.enabled;
    render();
  });
  // the toolbar may be filled after this runs (the map button comes with the world)
  setMode('main');
  const addItem = (el: HTMLElement) => panel.insertBefore(el, about.button);
  return { mode: () => mode, setMode, open, resume, addItem, onOpen: (f) => openers.push(f) };
}
