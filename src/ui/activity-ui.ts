import type { Guide } from '../engine/activities';
import type { TreasureHunt } from '../engine/hunt';
import type { Label } from '../engine/interact';
import type { Tools } from '../engine/tools';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from './i18n';

const U = {
  holding: { he: 'ביד:', en: 'Holding:' },
  putBack: { he: 'להחזיר', en: 'Put back' },
  found: { he: 'מצאתם', en: 'You found' },
  allFound: { he: '🏆 מצאתם את כל האוצרות! כל הכבוד!', en: '🏆 You found every treasure! Well done!' },
} as const;

const t = (l: Label) => l[lang()];
/** On phones there is no E key: point at the on-screen action button instead. */
const keys = (s: string) =>
  isTouchDevice() ? s.replace('לחצו E', 'לחצו על הכפתור').replace(/press E/i, 'tap the button') : s;

/** The bar at the top that says what to do next, and the big "well done" banner. */
export function addGuideUi(guide: Guide, onCelebrate?: (wholeTask: boolean) => void): (text: string, kind?: 'done' | 'note') => void {
  const panel = document.createElement('div');
  panel.className = 'guide';
  panel.hidden = true;
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.hidden = true;
  document.body.append(panel, banner);
  const render = () => {
    const c = guide.current;
    panel.hidden = !c;
    if (c) panel.innerHTML = `<b>${t(c.activity)}</b><span>${keys(t(c.step))}</span>`;
  };
  let timer = 0;
  const show = (text: string, kind: 'done' | 'note' = 'done', whole = false) => {
    banner.textContent = text;
    banner.className = `banner ${kind}`;
    banner.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(() => (banner.hidden = true), kind === 'note' ? 8000 : 5000);
    if (kind === 'done') onCelebrate?.(whole);
  };
  guide.onStep = render;
  guide.onDone = (m) => show(t(m), 'done', true);
  guide.onNote = (m) => show(t(m), 'note');
  onLangChange(render);
  return show;
}

/** "Holding: the machta  ✖ Put back" at the bottom of the screen. */
export function addHeldBadge(tools: Tools): void {
  const el = document.createElement('div');
  el.className = 'held';
  el.hidden = true;
  document.body.appendChild(el);
  const render = () => {
    const h = tools.held;
    el.hidden = !h;
    if (!h) return;
    el.innerHTML = `<span>🖐 <i>${t(U.holding)}</i> <b>${t(h.name)}</b></span><button aria-label="${t(U.putBack)}">✖<i> ${t(U.putBack)}${isTouchDevice() ? "" : " (Q)"}</i></button>`;
    const b = el.querySelector('button')!;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      tools.putBack();
    });
    b.addEventListener('touchend', (e) => e.stopPropagation());
  };
  tools.subscribe(render);
  onLangChange(render);
}

/** The "you found it!" banner for the treasure hunt. */
export function addHuntBanner(hunt: TreasureHunt, show: (text: string, kind?: 'done' | 'note') => void): void {
  hunt.onFound = (x, n, total) => {
    show(n === total ? t(U.allFound) : `🔍 ${t(U.found)}: ${t(x.name)}! (${n}/${total})`, 'done');
  };
}
