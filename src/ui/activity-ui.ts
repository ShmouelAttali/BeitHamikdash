import type { Guide } from '../engine/activities';
import type { TreasureHunt } from '../engine/hunt';
import type { Label } from '../engine/interact';
import type { Tools } from '../engine/tools';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from './i18n';

const U = {
  holding: { he: 'ביד:', en: 'Holding:' },
  putBack: { he: 'להחזיר', en: 'Put back' },
  hunt: { he: 'חיפוש אוצרות', en: 'Treasure hunt' },
  huntHelp: {
    he: 'מצאו את כל הכלים בבית המקדש! התקרבו לכל אחד והביטו בו כדי לקבל חותמת.',
    en: 'Find all the vessels in the Temple! Walk up to each one and look at it to collect its stamp.',
  },
  huntStart: { he: 'מתחילים!', en: "Let's go!" },
  huntReset: { he: 'להתחיל מחדש', en: 'Start over' },
  close: { he: 'סגירה', en: 'Close' },
  found: { he: 'מצאתם', en: 'You found' },
  allFound: { he: '🏆 מצאתם את כל האוצרות! כל הכבוד!', en: '🏆 You found every treasure! Well done!' },
} as const;

const t = (l: Label) => l[lang()];
/** On phones there is no E key: point at the on-screen action button instead. */
const keys = (s: string) =>
  isTouchDevice() ? s.replace('לחצו E', 'לחצו על הכפתור').replace(/press E/i, 'tap the button') : s;

/** The bar at the top that says what to do next, and the big "well done" banner. */
export function addGuideUi(guide: Guide, onCelebrate?: () => void): (text: string, kind?: 'done' | 'note') => void {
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
  const show = (text: string, kind: 'done' | 'note' = 'done') => {
    banner.textContent = text;
    banner.className = `banner ${kind}`;
    banner.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(() => (banner.hidden = true), kind === 'note' ? 8000 : 5000);
    if (kind === 'done') onCelebrate?.();
  };
  guide.onStep = render;
  guide.onDone = (m) => show(t(m), 'done');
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

/** Toolbar button with the hunt's score, and a panel listing what's been found. */
export function addHuntUi(hunt: TreasureHunt, show: (text: string, kind?: 'done' | 'note') => void, onOpen?: () => void): void {
  const btn = document.createElement('button');
  btn.className = 'hunt-btn';
  const panel = document.createElement('div');
  panel.className = 'hunt-panel';
  panel.hidden = true;
  document.body.appendChild(panel);
  const render = () => {
    btn.innerHTML = `<span class="ico">🔍</span><span class="txt">${t(U.hunt)} </span>${hunt.active ? `${hunt.count}/${hunt.total}` : ''}`;
    const items = hunt.targets
      .map((x) => `<li class="${hunt.found.has(x.id) ? 'got' : ''}">${hunt.found.has(x.id) ? '✅' : '⬜'} ${t(x.name)}</li>`)
      .join('');
    panel.innerHTML = `
      <h2>🔍 ${t(U.hunt)} <small>${hunt.count}/${hunt.total}</small></h2>
      <p>${t(U.huntHelp)}</p>
      <ul>${items}</ul>
      <div class="row">
        ${hunt.active ? `<button data-a="reset">${t(U.huntReset)}</button>` : `<button data-a="start" class="go">${t(U.huntStart)}</button>`}
        <button data-a="close">${t(U.close)}</button>
      </div>`;
    panel.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const a = (b as HTMLElement).dataset.a;
        if (a === 'start') {
          hunt.start();
          panel.hidden = true;
        } else if (a === 'reset') hunt.reset();
        else panel.hidden = true;
      }),
    );
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      if (document.pointerLockElement) document.exitPointerLock();
      onOpen?.();
    }
  });
  panel.addEventListener('click', (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation());
  hunt.onChange = render;
  hunt.onFound = (x, n, total) => {
    show(n === total ? t(U.allFound) : `🔍 ${t(U.found)}: ${t(x.name)}! (${n}/${total})`, 'done');
  };
  onLangChange(render);
  render();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.prepend(btn);
    else requestAnimationFrame(attach);
  };
  attach();
}
