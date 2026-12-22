import type { XRMode } from '../engine/xr';
import { icon } from './icons';
import { lang, onLangChange } from './i18n';
import './vr.css';

const U = {
  enter: { he: 'כניסה ל־VR', en: 'Enter VR' },
  short: { he: 'VR', en: 'VR' },
  failed: { he: 'לא הצלחנו להיכנס ל־VR', en: "Couldn't start VR" },
} as const;

/**
 * The 🥽 buttons: a small one beside ⏸ while playing, and one in the toolbar (shown in the pause
 * menu). Both appear only where the browser can show VR (body.xr-ok, set by XRMode).
 */
export function addVrButtons(xr: XRMode, o: { beforeEnter: () => void }): void {
  const go = (e: Event) => {
    e.stopPropagation();
    // ask for VR first, inside the click (browsers allow it only there), then leave the menu
    const p = xr.enter();
    o.beforeEnter();
    p.catch((err) => {
      console.warn('VR failed', err);
      alertOnce();
    });
  };
  const float = document.createElement('button');
  float.className = 'vr-float';
  const inBar = document.createElement('button');
  inBar.className = 'vr-btn';
  for (const b of [float, inBar]) {
    for (const ev of ['mousedown', 'touchend'] as const) b.addEventListener(ev, (e) => e.stopPropagation());
    b.addEventListener('click', go);
  }
  document.body.append(float);
  const place = () => {
    const bar = document.querySelector('.toolbar');
    if (bar && inBar.parentElement !== bar) bar.prepend(inBar);
  };
  place();
  setTimeout(place, 0);
  const render = () => {
    float.innerHTML = icon('vr');
    float.title = float.ariaLabel = U.enter[lang()];
    inBar.innerHTML = `${icon('vr')}<span class="txt">${U.enter[lang()]}</span>`;
  };
  onLangChange(render);
  render();
  let note: HTMLDivElement | null = null;
  const alertOnce = () => {
    note?.remove();
    note = document.createElement('div');
    note.className = 'vr-note';
    note.textContent = U.failed[lang()];
    document.body.append(note);
    setTimeout(() => note?.remove(), 3500);
  };
}
