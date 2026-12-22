import { lang } from './i18n';

/**
 * The loading screen (its HTML is in index.html so it paints before any code loads).
 * Progress is shared out between named steps by weight: downloads report their own
 * fraction, and each step of building the world fills its share when it finishes.
 */
const STEPS = {
  textures: { w: 30, he: 'טוען את אבני הבניין…', en: 'Loading the stones…' },
  models: { w: 30, he: 'טוען כלים, כבשים ואנשים…', en: 'Loading vessels, lambs and people…' },
  temple: { w: 12, he: 'בונה את הר הבית והעזרות…', en: 'Building Har HaBayit and the courts…' },
  vessels: { w: 8, he: 'מציב את הכלים והלשכות…', en: 'Placing the vessels and chambers…' },
  people: { w: 8, he: 'מכניס את הכוהנים, הלוויים והעם…', en: 'Bringing in the Kohanim, Levi’im and people…' },
  ready: { w: 12, he: 'מכין את התמונה…', en: 'Preparing the view…' },
} as const;
export type LoadStep = keyof typeof STEPS;

declare global {
  interface Window {
    /** In index.html, so it works even when this code doesn't arrive: a message on the loading screen, with "try again". */
    loadProblem?: (kind: 'failed' | 'broken' | 'slow' | null, text?: string) => void;
    /** The game's code has arrived and runs. */
    loadStarted?: boolean;
  }
}

/** With no news from the downloads for this long, offer to try again (they go on meanwhile). */
const STALL_MS = 25000;
let stall = 0;
let slow = false;
/** Something arrived (or, with `last`, the downloads are over). */
function moving(last = false): void {
  clearTimeout(stall);
  if (slow) window.loadProblem?.(null);
  slow = false;
  if (last) return;
  stall = window.setTimeout(() => {
    slow = true;
    window.loadProblem?.('slow');
  }, STALL_MS);
}

const TOTAL = Object.values(STEPS).reduce((a, s) => a + s.w, 0);
const frac: Record<LoadStep, number> = { textures: 0, models: 0, temple: 0, vessels: 0, people: 0, ready: 0 };

const root = document.getElementById('loading');
const fill = root?.querySelector<HTMLElement>('.fill');
const status = root?.querySelector<HTMLElement>('.status');
const pct = root?.querySelector<HTMLElement>('.pct');
let shown = 0;

function paint(label?: LoadStep): void {
  if (!root) return;
  const p = Object.entries(frac).reduce((a, [k, f]) => a + STEPS[k as LoadStep].w * f, 0) / TOTAL;
  shown = Math.max(shown, Math.round(p * 100)); // never go backwards
  if (fill) fill.style.width = `${shown}%`;
  if (pct) pct.textContent = `${shown}%`;
  root.setAttribute('aria-valuenow', String(shown));
  if (label && status) status.textContent = STEPS[label][lang()];
}

/** Report how far a step has come (0..1) and show its name. */
export function loadProgress(step: LoadStep, f: number): void {
  if (!window.loadStarted) {
    window.loadStarted = true;
    slow = true; // index.html may have shown its own "slow" notice
  }
  if (step === 'textures' || step === 'models') moving();
  frac[step] = Math.min(1, Math.max(0, f));
  // textures and models download together: name the one still furthest behind
  if (step === 'textures' || step === 'models') step = frac.textures < 1 && frac.textures <= frac.models ? 'textures' : 'models';
  paint(step);
}

/** Show that a step has started (the bar holds until it is done). */
export function loadStep(step: LoadStep): Promise<void> {
  moving(true); // from here on it builds, and downloads nothing
  paint(step);
  return nextPaint();
}

/** Let the browser draw the bar before the next heavy, blocking step. */
export function nextPaint(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}

/**
 * Everything is ready, but the browser holds sound back until a tap: end the loading screen
 * with an "enter" button. Any tap, click or key goes in; `onTap` runs inside it (to unlock sound).
 */
export function loadGate(onTap: () => void): Promise<void> {
  for (const k of Object.keys(frac) as LoadStep[]) frac[k] = 1;
  paint();
  if (!root) return Promise.resolve();
  root.querySelector('.bar')?.remove();
  pct?.remove();
  status?.remove();
  const btn = document.createElement('button');
  btn.className = 'enter';
  btn.type = 'button';
  btn.textContent = lang() === 'he' ? '▶ כניסה למקדש' : '▶ Enter the Mikdash';
  root.appendChild(btn);
  root.classList.add('gate');
  btn.focus();
  return new Promise((resolve) => {
    const go = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      root.removeEventListener('click', go);
      removeEventListener('keydown', key, true);
      onTap();
      btn.remove();
      resolve();
    };
    const key = (e: KeyboardEvent) => {
      if (!['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) go(e);
    };
    root.addEventListener('click', go);
    addEventListener('keydown', key, true);
  });
}

/** Everything is ready: fill the bar and fade the screen away (the title screen is underneath). */
export function loadDone(): void {
  for (const k of Object.keys(frac) as LoadStep[]) frac[k] = 1;
  paint();
  if (!root) return;
  setTimeout(() => {
    root.classList.add('gone');
    setTimeout(() => root.remove(), 700);
  }, 250);
}

/** Show a message on the loading screen instead of the bar, where trying again won't help (e.g. no WebGL2). */
export function loadFailed(message: string): void {
  window.loadStarted = true;
  window.loadProblem?.(null, message);
}

/** Loading can't go on: say so, with a "try again" button. `net`: files didn't arrive (else the game itself broke). */
export function loadBroke(net: boolean): void {
  moving(true);
  window.loadProblem?.(net ? 'failed' : 'broken');
}
