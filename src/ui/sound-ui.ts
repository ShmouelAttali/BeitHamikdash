import type { AudioEngine } from '../engine/audio/engine';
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
    btn.textContent = `${audio.isMuted ? '🔇' : '🔊'} ${tr(audio.isMuted ? 'soundOff' : 'soundOn')}`;
    btn.setAttribute('aria-pressed', String(!audio.isMuted));
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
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
    el.innerHTML = touch ? `👆 ${l[lang()]}` : `<kbd>${tr('press')}</kbd> ${l[lang()]}`;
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
