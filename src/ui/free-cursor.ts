/**
 * On a computer the mouse is captured for looking around. Whenever a window
 * opens (an info card, the map, the keys list) the mouse is let go so its buttons can be clicked, without showing
 * the pause menu. When the last window closes the mouse is captured again.
 * Esc closes the open window.
 */

import { lang, onLangChange } from './i18n';

// a question someone asks (src/scenario/talk.ts) waits for a click on an answer
const PANELS = ['.info-card', '.map-modal', '.keys-panel', '.talk.ask'];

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
  h.canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) return; // right-click toggles (below)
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

  // Alt: free the mouse to click something that stays on screen while you play
  // (the Levi'im's song, the step card...), and Alt again to look around.
  // Many games use Alt for this; right-click does the same (below). Closing a window with its ✕ also goes back.
  let cursor = false;
  let altAlone = false;
  const setCursor = (on: boolean) => {
    cursor = on;
    if (on && document.pointerLockElement === h.canvas) document.exitPointerLock();
    if (!on && !openPanel() && document.pointerLockElement !== h.canvas) h.lock();
  };
  addEventListener('keydown', (e) => {
    altAlone = e.key === 'Alt' && !e.repeat;
    if (e.key === 'Alt') e.preventDefault();
  });
  addEventListener('keyup', (e) => {
    if (e.key !== 'Alt') return;
    e.preventDefault(); // no browser menu
    if (!altAlone || !h.playing() || openPanel()) return;
    altAlone = false;
    setCursor(!cursor && document.pointerLockElement === h.canvas);
  });
  h.canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 2 && cursor) cursor = false; // the click on the scene captures the mouse again (above)
  });
  // Right-click anywhere switches between looking around and the mouse cursor.
  document.addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 2 || !h.playing() || openPanel()) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      setCursor(document.pointerLockElement === h.canvas);
    },
    true,
  );
  document.addEventListener(
    'click',
    (e) => {
      if (!cursor) return;
      const b = (e.target as HTMLElement | null)?.closest('button');
      if (b && (b.classList.contains('x') || b.classList.contains('close') || b.textContent?.trim() === '✕' || b.textContent?.trim() === '×')) {
        setTimeout(() => setCursor(false), 0);
      }
    },
    true,
  );
  // tell people about Alt the first time a window like that shows up
  const tip = document.createElement('div');
  tip.className = 'alt-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let tipped = false;
  const STAYS = ['.shir', '.tamid-card'];
  new MutationObserver(() => {
    if (tipped || !h.playing() || document.pointerLockElement !== h.canvas) return;
    if (!STAYS.some((sel) => visible(document.querySelector(sel)))) return;
    tipped = true;
    tip.innerHTML = lang() === 'he' ? 'כדי ללחוץ על כפתורים: לחיצה ימנית בעכבר או <kbd>Alt</kbd> (ושוב כדי להסתכל סביב)' : 'To click buttons: right-click or press <kbd>Alt</kbd> (again to look around)';
    tip.hidden = false;
    setTimeout(() => (tip.hidden = true), 6000);
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });

  return { isFree: () => free || cursor || !!openPanel() };
}
