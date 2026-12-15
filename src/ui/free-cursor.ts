/**
 * On a computer the mouse is captured for looking around. Whenever a window
 * opens (an info card, the map, the treasure-hunt list, the keys list, the Tamid
 * picker) the mouse is let go so its buttons can be clicked, without showing
 * the pause menu. When the last window closes the mouse is captured again.
 * Esc closes the open window.
 */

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
  document.addEventListener('pointerlockerror', () => {
    // the browser refused to capture the mouse again: fall back to the menu
    if (h.playing() && !openPanel()) h.showMenu();
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !free) return;
    const p = openPanel();
    if (p) closePanel(p);
  });
  return { isFree: () => free || !!openPanel() };
}
