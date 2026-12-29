import type { Label } from '../engine/interact';
import { lang, onLangChange } from '../ui/i18n';
import { icon } from '../ui/icons';
import { SCENARIOS, ZRIZIM, loadSaved, ready, weekdayPick, setWeekdayPick, type Scenario } from './scenarios';
import { hasBoard } from '../contest/board';
import { bestOf, player } from '../contest/players';
import weekdayArt from '../assets/scenarios/weekday.jpg';
import shabbatArt from '../assets/scenarios/shabbat.jpg';
import ykArt from '../assets/scenarios/yom-kippur.jpg';
import pesachArt from '../assets/scenarios/pesach.jpg';
import avtinasArt from '../assets/scenarios/avtinas.jpg';

/** Each card's picture, rendered from the game itself. */
const ART: Record<string, string> = { weekday: weekdayArt, shabbat: shabbatArt, 'yom-kippur': ykArt, pesach: pesachArt, avtinas: avtinasArt };
/** Sunday to Friday, for the weekday card's choice of day (its Shir shel Yom). */
const DAYS = [
  { he: 'א', en: 'Sun' }, { he: 'ב', en: 'Mon' }, { he: 'ג', en: 'Tue' }, { he: 'ד', en: 'Wed' }, { he: 'ה', en: 'Thu' }, { he: 'ו', en: 'Fri' },
];
const DAY_NAMES = [
  { he: 'יום ראשון', en: 'Sunday' }, { he: 'יום שני', en: 'Monday' }, { he: 'יום שלישי', en: 'Tuesday' },
  { he: 'יום רביעי', en: 'Wednesday' }, { he: 'יום חמישי', en: 'Thursday' }, { he: 'יום שישי', en: 'Friday' },
];

const U = {
  choose: { he: 'בחרו תרחיש', en: 'Choose a scenario' },
  start: { he: 'התחילו', en: 'Start' },
  again: { he: 'מההתחלה', en: 'From the start' },
  resume: { he: 'המשיכו מאיפה שעצרתם', en: 'Continue where you left off' },
  back: { he: 'חזרה לתרחיש', en: 'Back to the scenario' },
  day: { he: 'איזה יום?', en: 'Which day?' },
  soon: { he: 'בקרוב', en: 'Coming soon' },
  playing: { he: 'משחקים עכשיו', en: 'Playing now' },
  compete: { he: 'לתחרות', en: 'Compete' },
  board: { he: 'לוח התוצאות', en: 'Results' },
  best: { he: 'השיא שלכם', en: 'Your best' },
} as const;

const t = (l: Label) => l[lang()];

export interface ScenarioMenu {
  render: () => void;
}

/**
 * The start screen's menu: a card for each scenario. A card starts its scenario, or
 * picks up a saved one where it was left; while one runs, the menu (Esc) can go back to it.
 */
export function addScenarioMenu(
  el: HTMLElement,
  o: {
    /** Start a scenario from its beginning, or pick up the saved one. */
    play: (id: string, resume: boolean) => void;
    /** To the contest: first of all, who plays. */
    compete: () => void;
    /** The results of everyone. */
    board: () => void;
    /** The scenario running now (null if none). */
    running: () => string | null;
    /** Leave the menu and go on playing. */
    back: () => void;
    /** A step's title, for "continue from …". */
    stepTitle: (id: string) => Label | null;
  },
): ScenarioMenu {
  const card = (s: Scenario) => {
    const ok = ready(s);
    const now = o.running() === s.id;
    const saved = loadSaved();
    const mine = saved?.id === s.id ? saved : null;
    const at = mine ? o.stepTitle(mine.step) : null;
    const play = icon('play');
    let actions = `<span class="soon">${icon('lock')} ${t(U.soon)}</span>`;
    if (ok && now) actions = `<button data-a="back" class="go">${play}${t(U.back)}</button><button data-a="new" data-id="${s.id}">${t(U.again)}</button>`;
    else if (ok && mine) actions = `<button data-a="resume" data-id="${s.id}" class="go" title="${at ? t(at) : ''}">${play}${t(U.resume)}</button><button data-a="new" data-id="${s.id}">${t(U.again)}</button>`;
    else if (ok) actions = `<button data-a="new" data-id="${s.id}" class="go">${play}${t(U.start)}</button>`;
    // the weekday: which day of the week it is, for the Levi'im's song; chosen here, kept all the run
    const pick = weekdayPick();
    const days =
      s.id === 'weekday' && !now && !mine
        ? `<div class="days" role="radiogroup" aria-label="${t(U.day)}"><span>${t(U.day)}</span>${DAYS.map(
            (d, i) => `<button data-a="day" data-day="${i}" class="${i === pick ? 'on' : ''}" role="radio" aria-checked="${i === pick}" title="${t(DAY_NAMES[i])}">${t(d)}</button>`,
          ).join('')}</div>`
        : '';
    const art = ART[s.id];
    return `<div class="sc-card${ok ? '' : ' locked'}${now ? ' now' : ''}">
      ${art ? `<div class="art" style="background-image:url('${art}')"></div>` : `<div class="ic">${s.icon}</div>`}
      <h3>${t(s.title)}</h3>
      <div class="who">${t(s.who)} · ${t(s.length)}${now ? ` · <b>${t(U.playing)}</b>` : ''}</div>
      <p>${t(s.blurb)}</p>
      ${mine && at && !now ? `<div class="at">📍 ${t(at)}</div>` : ''}
      ${days}
      <div class="row">${actions}</div>
    </div>`;
  };

  const contest = () => {
    const p = player();
    const best = bestOf(p);
    return `<div class="zrizim-card"><div><h3>${ZRIZIM.icon} ${t(ZRIZIM.title)}<small>${t(ZRIZIM.length)}${best ? ` · ${t(U.best)}: ${best.total}` : ''}</small></h3>
      <p>${t(ZRIZIM.blurb)}</p></div><div class="zc-buttons">${hasBoard() ? `<button data-a="board" class="second">🏆 ${t(U.board)}</button>` : ''}<button data-a="compete">${t(U.compete)}</button></div></div>`;
  };

  const render = () => {
    el.innerHTML = `${contest()}<h2>${t(U.choose)}</h2><div class="sc-cards">${SCENARIOS.map(card).join('')}</div>`;
    el.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const { a, id } = b.dataset;
        if (a === 'day') {
          setWeekdayPick(Number(b.dataset.day));
          render();
        } else if (a === 'compete') o.compete();
        else if (a === 'board') o.board();
        else if (a === 'back') o.back();
        else if (a === 'resume' && id) o.play(id, true);
        else if (a === 'new' && id) o.play(id, false);
      }),
    );
  };
  onLangChange(render);
  render();
  return { render };
}
