import type { Label } from '../engine/interact';
import { isTouchDevice } from '../engine/quality';
import { icon, keycap } from '../ui/icons';
import { lang, onLangChange } from '../ui/i18n';
import type { Contest } from './contest';
import { boardSection } from './board';
import { COURSE } from './course';
import { bestOf, note, player, table } from './players';
import { maxPoints, stepPoints, totalPoints, type Points } from './score';
import './contest.css';

/** What is seen of the contest: the clock and points while it runs, and the end screen. */

const L = (he: string, en: string): Label => ({ he, en });
const U = {
  name: L('כהנים זריזים', 'Kohanim Zerizim'),
  what: L('מה עושים עכשיו?', 'What do you do now?'),
  step: L('שלב', 'Step'),
  of: L('מתוך', 'of'),
  points: L('נקודות', 'points'),
  hint: L('רמז', 'Hint'),
  hintCost: L('רמז מוריד חצי מהנקודות', 'A hint costs half the points'),
  accuracy: L('דיוק', 'Accuracy'),
  speed: L('זריזות', 'Speed'),
  runs: L('ריצה על הכבש', 'Running on the kevesh'),
  time: L('זמן', 'Time'),
  best: L('השיא שלכם', 'Your best'),
  table: L('השיאים במכשיר הזה', 'The best on this device'),
  record: L('🏅 שיא חדש!', '🏅 A new best!'),
  learned: L('מה למדנו מהטעויות', 'What the mistakes teach'),
  clean: L('בלי אף טעות!', 'Not a single mistake!'),
  again: L('עוד פעם', 'Again'),
  menu: L('למסך הראשי', 'To the main screen'),
} as const;
const t = (l: Label) => l[lang()];

const RANKS: [number, Label][] = [
  [0.9, L('כהן זריז', 'A zariz Kohen')],
  [0.7, L('כהן ותיק', 'A seasoned Kohen')],
  [0.45, L('פרח כהונה', 'A young Kohen')],
  [0, L('עוד קצת לימוד, ומנסים שוב', 'A little more learning, and try again')],
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface ContestUi {
  update: () => void;
  showEnd: () => void;
  hideEnd: () => void;
  endShown: () => boolean;
}

export function addContestUi(contest: Contest, title: (stepId: string) => Label | null, o: { again: () => void; menu: () => void }): ContestUi {
  const hud = document.createElement('div');
  hud.className = 'contest-hud';
  hud.hidden = true;
  const panel = document.createElement('div');
  panel.className = 'end-screen contest-end';
  panel.hidden = true;
  for (const el of [hud, panel]) {
    for (const ev of ['click', 'mousedown', 'touchend'] as const) el.addEventListener(ev, (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  }
  document.body.append(hud, panel);

  let time: HTMLElement | null = null;
  const render = () => {
    hud.hidden = !contest.active;
    document.body.classList.toggle('contest-on', contest.active);
    if (!contest.active) return;
    // (the points for speed are known only when a step is done, so not of the one being done)
    const done = totalPoints(contest.results.slice(0, -1)).total;
    const here = contest.results.slice(-1).map((r) => stepPoints(r))[0];
    const total = done + (here ? Math.max(0, here.total - here.speed) : 0);
    hud.innerHTML = `
      <div class="top"><span class="time" dir="ltr"></span><span>${t(U.step)} ${contest.results.length} ${t(U.of)} ${COURSE.length}</span><b>${total} ${t(U.points)}</b>
        <button title="${t(U.hintCost)}" aria-label="${t(U.hint)}">💡 ${t(U.hint)}${isTouchDevice() ? '' : keycap('H')}</button></div>
      <div class="what${contest.shown ? ' shown' : ''}">${contest.shown ? t(contest.shown) : contest.goal ? `${t(contest.goal)}. ${t(U.what)}` : t(U.what)}</div>`;
    time = hud.querySelector('.time');
    hud.querySelector('button')!.addEventListener('click', () => contest.ask());
    update();
  };
  const update = () => {
    if (!contest.active || !time) return;
    const s = `⏱ ${clock(contest.seconds)}`;
    if (time.textContent !== s) time.textContent = s;
    time.classList.toggle('stopped', contest.waiting);
  };

  // ---------- the end ----------
  let end: { p: Points; max: number; best: number | null; record: boolean; board: ReturnType<typeof boardSection> } | null = null;
  const renderEnd = () => {
    if (!end) return;
    const { p, max, best, record } = end;
    const rank = RANKS.find(([k]) => p.total / max >= k)![1];
    const row = (a: Label, b: string) => `<div><b dir="ltr">${b}</b><span>${t(a)}</span></div>`;
    panel.innerHTML = `
      <div class="es-ribbon">${t(U.name)}</div>
      <div class="ce-scroll" tabindex="0">
      <h2>${t(rank)}</h2>
      <p class="es-sub ce-who"></p>
      <p class="es-done"><span class="big">${p.total}</span> ${t(U.of)} ${max} ${t(U.points)}</p>
      <p class="es-sub">${record ? t(U.record) : best ? `${t(U.best)}: ${best}` : ''}</p>
      <div class="es-stats">${row(U.accuracy, String(p.accuracy))}${row(U.speed, `+${p.speed}`)}${row(U.time, clock(contest.seconds))}</div>
      <ol class="es-steps">${contest.results
        .map((s) => {
          const q = stepPoints(s);
          return `<li><span>${t(title(s.id) ?? U.step)}<small>${t(U.accuracy)} ${q.accuracy} · ${t(U.speed)} ${q.speed}${q.penalty ? ` · ${t(U.runs)} <span dir="ltr">−${q.penalty}</span>` : ''} · <span dir="ltr">${clock(s.seconds)}</span></small></span><b>${q.total}</b></li>`;
        })
        .join('')}</ol>
      ${
        contest.mistakes.length
          ? `<h3>${t(U.learned)}</h3><ul class="es-steps">${contest.mistakes.map((m) => `<li><i>✋</i><span>${t(m.text)}<small>📜 ${t(m.source)}</small></span></li>`).join('')}</ul>`
          : contest.results.every((s) => s.checks.every((c) => !c.misses)) ? `<p class="es-done">${t(U.clean)}</p>` : ''
      }
      <div class="ce-table"></div>
      </div>
      <div class="es-buttons">
        <button class="go" data-a="again">${icon('again')}<span>${t(U.again)}</span></button>
        <button data-a="menu">${icon('scroll')}<span>${t(U.menu)}</span></button>
      </div>`;
    // (names are people's own words: put in as text)
    panel.querySelector('.ce-who')!.textContent = player()?.name ?? '';
    const all = table();
    if (all.length > 1) {
      const h = document.createElement('h3');
      h.textContent = t(U.table);
      const ol = document.createElement('ol');
      ol.className = 'es-steps';
      for (const [i, r] of all.slice(0, 5).entries()) {
        const li = document.createElement('li');
        li.classList.toggle('me', r.name === player()?.name);
        for (const [tag, text] of [['i', String(i + 1)], ['span', r.name], ['b', String(r.total)]]) {
          const x = document.createElement(tag);
          x.textContent = text;
          li.append(x);
        }
        ol.append(li);
      }
      panel.querySelector('.ce-table')!.append(h, ol);
    }
    panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        hideEnd();
        if (b.dataset.a === 'again') o.again();
        else o.menu();
      }),
    );
    if (end.board) panel.querySelector('.es-stats')!.after(end.board.render());
  };
  const showEnd = () => {
    const p = contest.points;
    const max = maxPoints(contest.results);
    const before = bestOf(player())?.total ?? null;
    const record = p.total > (before ?? 0);
    try {
      const date = new Date().toISOString();
      if (record) note({ best: { course: COURSE.join(), total: p.total, max, date } });
      // the whole of the last run: what was done and when (kept here only)
      localStorage.setItem('zrizim-last', JSON.stringify({ name: player()?.name, course: COURSE.join(), date, results: contest.results, log: contest.log }));
    } catch {
      /* private mode */
    }
    end = { p, max, best: before, record, board: boardSection(contest.results) };
    renderEnd();
    panel.hidden = false;
    panel.querySelector('.ce-scroll')!.scrollTop = 0;
    document.body.classList.add('scenario-ended');
  };
  const hideEnd = () => {
    panel.hidden = true;
    document.body.classList.remove('scenario-ended');
  };

  contest.onChange = render;
  onLangChange(() => {
    render();
    if (!panel.hidden) renderEnd();
  });
  return { update, showEnd, hideEnd, endShown: () => !panel.hidden };
}
