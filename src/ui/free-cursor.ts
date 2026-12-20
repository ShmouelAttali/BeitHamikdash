/**
 * On a computer the mouse is captured for looking around. Whenever a window
 * opens (an info card, the map, the keys list) the mouse is let go so its buttons can be clicked, without showing
 * the pause menu. When the last window closes the mouse is captured again.
 * Esc (or a right-click) closes the open window; with no window open, Esc opens the pause menu.
 */

import { lang, onLangChange } from './i18n';

// a question someone asks (src/scenario/talk.ts) waits for a click on an answer
// The pause menu comes last: a window opened from it (the map, the keys) closes before it does.
const PANELS = ['.info-card', '.map-modal', '.keys-panel', '.about-panel', '.talk.ask', '.pause-menu'];

function visible(el: Element | null): el is HTMLElement {
  return !!el && !(el as HTMLElement).hidden && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
}

/** The open window, if any. `closable`: leave out a question, which waits for its answer. */
export function openPanel(closable = false): HTMLElement | null {
  for (const sel of PANELS) {
    if (closable && sel === '.talk.ask') continue;
    const el = [...document.querySelectorAll(sel)].find(visible);
    if (el) return el as HTMLElement;
  }
  return null;
}

function closePanel(el: HTMLElement): void {
  // a question: answer with its last answer ("not now")
  const answers = el.matches('.talk.ask') ? el.querySelectorAll<HTMLElement>('button[data-id]') : null;
  if (answers?.length) return answers[answers.length - 1].click();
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
  /** Open the pause menu. */
  pause: () => void;
}

export function setupFreeCursor(h: FreeCursorHooks): { isFree: () => boolean; ownExit: () => boolean } {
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
  // Esc: close the window that is open (an explanation, the map, the keys). Only when none is
  // open does it go to the menu. The browser keeps Esc to itself while the mouse is captured (it
  // just lets the mouse go), so that case is caught below, from the capture ending.
  addEventListener(
    'keydown',
    (e) => {
      if (e.code !== 'Escape' || !h.playing()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // Some browsers also send the Esc that let the mouse go: it was handled already (below / main.ts)
      const pm = document.querySelector<HTMLElement>('.pause-menu');
      const opened = pm && !pm.hidden ? Number(pm.dataset.openedAt ?? 0) : 0;
      if (performance.now() - Math.max(opened, escClosedAt) < 350) return;
      // a question doesn't close: it waits for its answer behind the pause menu
      const p = openPanel(true);
      if (p) closePanel(p); // closing the pause menu goes back to the game
      else h.pause(); // (opening it lets the mouse go)
    },
    true,
  );
  // Tell our own releases of the mouse (a window opening, Alt, the map key) from the browser's (Esc).
  const exit = document.exitPointerLock.bind(document);
  let ownExit = false;
  let lastOwn = false;
  document.exitPointerLock = () => {
    if (document.pointerLockElement) ownExit = true; // until the mouse is let go
    exit();
  };
  let escClosed = false;
  let escClosedAt = -1e9;
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) return;
    const own = ownExit;
    ownExit = false;
    lastOwn = own;
    if (own || !h.playing() || !document.hasFocus()) return;
    const p = openPanel(true);
    // nothing to close: Esc opens the pause menu (main.ts); and the pause menu itself stays open
    if (!p || p.matches('.pause-menu')) return;
    closePanel(p);
    // keep playing: a click on the scene captures the mouse again
    escClosed = true;
    escClosedAt = performance.now();
    setTimeout(() => (escClosed = false), 0);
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
      if (e.button !== 2 || !h.playing()) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      // a right-click closes an explanation (or the map, or the keys) and goes back to looking around
      if (document.querySelector('.pause-menu:not([hidden])')) return; // the pause menu has its own buttons
      const p = openPanel();
      if (p) {
        if (p.matches('.talk.ask')) return; // a question waits for an answer
        closePanel(p);
        if (!free) setCursor(false);
        return;
      }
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

  /** ownExit: the last time the mouse was let go, it was this code's doing (not Esc). */
  return { isFree: () => free || cursor || escClosed || !!openPanel(), ownExit: () => lastOwn };
}
