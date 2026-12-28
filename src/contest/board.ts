import type { Label } from '../engine/interact';
import { lang, onLangChange } from '../ui/i18n';
import { COURSE } from './course';
import { player, playerId } from './players';
import type { StepResult } from './score';

/**
 * The board everyone shares: a Google Sheet with a small script beside it (scripts/board/Code.gs, docs/board.md).
 * Nothing is sent by itself: only a name and the points, and only when the player presses to send them.
 */

/** The address of the script (".../exec"). Empty: there is no shared board, and nothing of it is seen. */
const LIVE = 'https://script.google.com/macros/s/AKfycbyxjZkw9br0d0GeQvL6abSeX3oBC3JT8hIc7qQ0CncX29_2G8D-ioczR_G-FTL4A5VD/exec';
/** (VITE_BOARD_URL: another one, for testing) */
const BOARD_URL: string = import.meta.env.VITE_BOARD_URL || LIVE;

export const hasBoard = (): boolean => !!BOARD_URL;

interface Row {
  name: string;
  total: number;
  seconds: number;
  me?: boolean;
}
interface Answer {
  ok: boolean;
  top: Row[];
  /** Of the one who sent: his place, among how many, and his best. */
  place?: number;
  of?: number;
  best?: number;
}

const L = (he: string, en: string): Label => ({ he, en });
const U = {
  title: L('לוח התוצאות', 'The results board'),
  send: L('לשלוח ללוח התוצאות', 'Send to the results board'),
  seen: L('כל מי שנכנס לאתר יראה אותו, אז עדיף כינוי או שם פרטי', 'Everyone who visits the site will see it, so a nickname or first name is best'),
  as: L('השם שיופיע', 'The name shown'),
  sent: L('התוצאה נשלחה', 'The result was sent'),
  sending: L('שולחים…', 'Sending…'),
  loading: L('טוענים…', 'Loading…'),
  failed: L('לא הצלחנו להגיע ללוח התוצאות.', 'The results board could not be reached.'),
  retry: L('לנסות שוב', 'Try again'),
  place: L('מקום', 'Place'),
  of: L('מתוך', 'of'),
  best: L('התוצאה הטובה ביותר שלכם בלוח', 'Your best on the board'),
  empty: L('עוד אין תוצאות. אפשר להיות הראשונים!', 'No results yet. Be the first!'),
  close: L('סגירה', 'Close'),
} as const;
const t = (l: Label) => l[lang()];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function call(body?: object): Promise<Answer> {
  const url = body ? BOARD_URL : `${BOARD_URL}?course=${encodeURIComponent(COURSE.join())}`;
  // (as plain text: the script can't answer the question a browser asks before it sends JSON)
  const r = await fetch(url, { signal: AbortSignal.timeout(25000), credentials: 'omit', ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
  const a = (await r.json()) as Answer;
  if (!a.ok || !Array.isArray(a.top)) throw new Error('board');
  return a;
}

// (names are other people's words: always put in as text)
const el = (tag: string, cls = '', text = ''): HTMLElement => {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  x.textContent = text;
  return x;
};
const button = (text: string, cls: string, use: () => void) => {
  const b = el('button', cls, text) as HTMLButtonElement;
  b.type = 'button';
  b.addEventListener('click', use);
  return b;
};

function list(top: Row[]): HTMLElement {
  if (!top.length) return el('p', 'es-sub', t(U.empty));
  const ol = el('ol', 'es-steps');
  top.forEach((r, i) => {
    const li = el('li', r.me ? 'me' : '');
    const name = el('span', '', String(r.name));
    name.dir = 'auto';
    const time = el('small', '', clock(Number(r.seconds) || 0));
    time.dir = 'ltr';
    li.append(el('i', '', ['🥇', '🥈', '🥉'][i] ?? String(i + 1)), name, time, el('b', '', String(Number(r.total) || 0)));
    ol.append(li);
  });
  return ol;
}

/**
 * On the end screen: to send this run (`foot`, among the buttons), and once it is sent the board with one's own
 * place in it (`render`). `null` when it isn't a whole run.
 */
export function boardSection(results: StepResult[]): { render: () => HTMLElement; foot: () => HTMLElement } | null {
  if (!hasBoard() || results.length !== COURSE.length || !player()) return null;
  // (what was done and who did it, as they are now: the same run sent again is known by its id)
  const sent = { name: player()!.name, player: playerId(), run: crypto.getRandomValues(new Uint32Array(3)).join('-'), course: COURSE.join(), results: results.map((r) => ({ ...structuredClone(r), runs: 0 })) }; // (`runs`: the script in the sheet still asks for it)
  let state: 'ask' | 'sending' | 'failed' | Answer = 'ask';
  let box = el('div');
  let foot = el('div');
  const send = async () => {
    state = 'sending';
    paint();
    state = await call(sent).catch(() => 'failed' as const);
    paint();
    if (typeof state === 'object') box.scrollIntoView({ block: 'start' });
  };
  const paint = () => {
    if (typeof state === 'object') {
      box.replaceChildren(el('h3', '', `🏆 ${t(U.title)}`), list(state.top));
      foot.replaceChildren(...(state.place ? [el('p', 'es-done', `🏆 ${t(U.place)} ${state.place} ${t(U.of)} ${state.of}`), el('p', 'es-sub', `${t(U.best)}: ${state.best}`)] : [el('p', 'es-done', t(U.sent))]));
      return;
    }
    box.replaceChildren();
    const note = el('p', 'es-sub', `${t(U.as)}: `);
    const name = el('b', '', sent.name);
    name.dir = 'auto';
    note.append(name, `. ${t(U.seen)}`);
    const go = button(state === 'sending' ? t(U.sending) : `🏆 ${t(state === 'failed' ? U.retry : U.send)}`, 'go cb-send', () => void send());
    go.disabled = state === 'sending';
    foot.replaceChildren(state === 'failed' ? el('p', 'es-sub', t(U.failed)) : note, go);
  };
  return {
    render: () => {
      box = el('div', 'contest-board');
      paint();
      return box;
    },
    foot: () => {
      foot = el('div', 'cb-foot');
      foot.setAttribute('aria-live', 'polite');
      paint();
      return foot;
    },
  };
}

/** From the start screen: the board alone. */
export function addBoard(): { open: () => void } {
  const panel = el('div', 'end-screen contest-end contest-entry contest-board');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.hidden = true;
  for (const ev of ['click', 'mousedown', 'touchend'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  const close = () => {
    panel.hidden = true;
  };
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });
  document.body.append(panel);
  let state: 'loading' | 'failed' | Answer = 'loading';
  const paint = () => {
    panel.setAttribute('aria-label', t(U.title));
    const x = button('✕', 'ce-close', close);
    x.setAttribute('aria-label', t(U.close));
    panel.replaceChildren(el('div', 'es-ribbon', t(L('כהנים זריזים', 'Kohanim Zerizim'))), x, el('h2', '', t(U.title)));
    if (state === 'loading') panel.append(el('p', 'es-sub', t(U.loading)));
    else if (state === 'failed') panel.append(el('p', 'es-sub', t(U.failed)), button(t(U.retry), 'cb-send', () => void load()));
    else {
      const scroll = el('div', 'ce-scroll');
      scroll.tabIndex = 0;
      scroll.append(list(state.top));
      panel.append(scroll);
    }
    if (!panel.hidden) x.focus({ preventScroll: true });
  };
  const load = async () => {
    state = 'loading';
    paint();
    state = await call().catch(() => 'failed' as const);
    paint();
  };
  onLangChange(() => {
    if (!panel.hidden) paint();
  });
  return {
    open: () => {
      panel.hidden = false;
      void load();
    },
  };
}
