/**
 * On a computer the mouse is captured for looking around. Whenever a window
 * opens (an info card, the map, the treasure-hunt list, the keys list, the Tamid
 * picker) the mouse is let go so its buttons can be clicked, without showing
 * the pause menu. When the last window closes the mouse is captured again.
 * Esc closes the open window.
 */

import { lang, onLangChange } from './i18n';

const PANELS = ['.info-card', '.map-modal', '.hunt-panel', '.keys-panel', '.tamid-picker'];

function visible(el: Element | null): el is HTMLElement {
  return !!el && !(el as HTMLElement).hidden && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
}

export function openPanel(): HTMLElement | null {
  for (const sel of PANELS) {
    const el = [...document.querySelectorAll(sel)].find(visible);
    if (el) return el as HTMLElement;
  }
  return null;
}

function closePanel(el: HTMLElement): void {
  const btn = el.querySelector<HTMLElement>('.close');
  if (btn) btn.click();
  else if (el.classList.contains('map-modal')) el.classList.add('hidden');
  else el.hidden = true;
}

export interface FreeCursorHooks {
  canvas: HTMLElement;
  /** The game is running (not on the title / pause menu). */
  playing: () => boolean;
  lock: () => void;
  /** Show the pause menu (used when the mouse can't be captured again). */
  showMenu: () => void;
}

export function setupFreeCursor(h: FreeCursorHooks): { isFree: () => boolean } {
  let free = false;
  const check = () => {
    if (!h.playing()) return;
    const panel = openPanel();
    if (panel && document.pointerLockElement === h.canvas) {
      free = true;
      document.exitPointerLock();
    } else if (!panel && free) {
      free = false;
      if (document.pointerLockElement !== h.canvas) h.lock();
    }
  };
  new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  // If the browser refuses to capture the mouse again, the "click to look around"
  // hint shows instead (any click on the scene captures it).
  // no browser right-click menu over the game
  addEventListener('contextmenu', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
  });
  // a click on the scene always brings mouse-look back
  h.canvas.addEventListener('mousedown', () => {
    if (h.playing() && !openPanel() && document.pointerLockElement !== h.canvas) h.lock();
  });
  // "click to look around" while the mouse is free and nothing is open
  const hint = document.createElement('div');
  hint.className = 'look-hint';
  hint.hidden = true;
  document.body.appendChild(hint);
  const renderHint = () => {
    // only touch the DOM on a real change: this runs from a MutationObserver
    const text = lang() === 'he' ? '🖱 לחצו על המסך כדי להסתכל סביב עם העכבר' : '🖱 Click the scene to look around with the mouse';
    if (hint.textContent !== text) hint.textContent = text;
    const hide = !(h.playing() && !openPanel() && document.pointerLockElement !== h.canvas);
    if (hint.hidden !== hide) hint.hidden = hide;
  };
  document.addEventListener('pointerlockchange', renderHint);
  new MutationObserver(renderHint).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  onLangChange(renderHint);
  addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !free) return;
    const p = openPanel();
    if (p) closePanel(p);
  });
  return { isFree: () => free || !!openPanel() };
}
