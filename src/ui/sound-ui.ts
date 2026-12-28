import type { AudioEngine } from '../engine/audio/engine';
import { icon, keycap } from './icons';
import type { PlayerController } from '../engine/controls';
import type { Interactable, Interactions } from '../engine/interact';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from './i18n';

const S = {
  soundOn: { he: 'צליל: פועל', en: 'Sound: on' },
  soundOff: { he: 'צליל: כבוי', en: 'Sound: off' },
  press: { he: 'E', en: 'E' },
} as const;

const tr = (k: keyof typeof S) => S[k][lang()];

/** A sound on/off button in the top toolbar. */
export function addSoundButton(audio: AudioEngine): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = 'sound-btn';
  const render = () => {
    btn.innerHTML = `${icon(audio.isMuted ? 'mute' : 'sound')}<span class="txt">${tr(audio.isMuted ? 'soundOff' : 'soundOn')}</span>`;
    btn.setAttribute('aria-pressed', String(!audio.isMuted));
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!audio.isPaused) audio.unlock(); // in the menu: change the setting, stay quiet
    audio.setMuted(!audio.isMuted);
    render();
  });
  onLangChange(render);
  render();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.prepend(btn);
    else requestAnimationFrame(attach);
  };
  attach();
  return btn;
}

/**
 * The "E · Open the gate" hint at the bottom of the screen. On touch screens it
 * is a button to tap.
 */
export function addInteractPrompt(interactions: Interactions): HTMLElement {
  const touch = isTouchDevice();
  const el = document.createElement(touch ? 'button' : 'div');
  el.className = 'interact-prompt';
  el.hidden = true;
  document.body.appendChild(el);
  let current: Interactable | null = null;
  const render = () => {
    if (!current) {
      el.hidden = true;
      return;
    }
    const l = interactions.label(current);
    el.innerHTML = touch ? l[lang()] : `${keycap(tr('press'))} ${l[lang()]}`;
    el.hidden = false;
  };
  interactions.onChange = (it) => {
    current = it;
    render();
  };
  if (touch) {
    el.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      interactions.use();
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      interactions.use();
    });
  }
  onLangChange(render);
  return el;
}

const R = {
  home: { he: 'חזרה להתחלה', en: 'Back to start' },
  fall: { he: 'נפלתם? החזרנו אתכם למקום בטוח', en: 'Oops! Back to a safe spot' },
  trapped: { he: 'נתקעתם? החזרנו אתכם למקום בטוח', en: 'Stuck? Back to a safe spot' },
  button: { he: 'חזרתם לנקודת ההתחלה', en: 'Back at the start' },
} as const;

/**
 * A "back to start" button in the toolbar (and the R key), plus a short
 * message whenever the player is moved back to a safe spot.
 */
export function addRescueUi(player: PlayerController): void {
  const btn = document.createElement('button');
  btn.className = 'home-btn';
  const render = () => {
    btn.innerHTML = `${icon('home')}<span class="txt">${R.home[lang()]}</span>`;
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!player.onFoot) player.goHome();
  });
  btn.addEventListener('touchend', (e) => e.stopPropagation());
  onLangChange(render);
  render();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.prepend(btn);
    else requestAnimationFrame(attach);
  };
  attach();
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyR' && player.enabled && !player.onFoot) player.goHome();
  });

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.hidden = true;
  document.body.appendChild(toast);
  let timer = 0;
  player.onRescue = (reason) => {
    toast.textContent = R[reason][lang()];
    toast.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(() => (toast.hidden = true), 2500);
  };
}
