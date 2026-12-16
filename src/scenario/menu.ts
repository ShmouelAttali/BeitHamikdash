import type { Label } from '../engine/interact';
import { lang, onLangChange } from '../ui/i18n';
import { SCENARIOS, loadSaved, ready, type Scenario } from './scenarios';

const U = {
  choose: { he: 'בחרו תרחיש', en: 'Choose a scenario' },
  start: { he: '▶ התחילו', en: '▶ Start' },
  again: { he: 'מההתחלה', en: 'From the start' },
  resume: { he: '▶ המשיכו מאיפה שעצרתם', en: '▶ Continue where you left off' },
  back: { he: '▶ חזרה לתרחיש', en: '▶ Back to the scenario' },
  soon: { he: 'בקרוב', en: 'Coming soon' },
  playing: { he: 'משחקים עכשיו', en: 'Playing now' },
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
    let actions = `<span class="soon">🔒 ${t(U.soon)}</span>`;
    if (ok && now) actions = `<button data-a="back" class="go">${t(U.back)}</button><button data-a="new" data-id="${s.id}">${t(U.again)}</button>`;
    else if (ok && mine) actions = `<button data-a="resume" data-id="${s.id}" class="go" title="${at ? t(at) : ''}">${t(U.resume)}</button><button data-a="new" data-id="${s.id}">${t(U.again)}</button>`;
    else if (ok) actions = `<button data-a="new" data-id="${s.id}" class="go">${t(U.start)}</button>`;
    return `<div class="sc-card${ok ? '' : ' locked'}${now ? ' now' : ''}">
      <div class="ic">${s.icon}</div>
      <h3>${t(s.title)}</h3>
      <div class="who">${t(s.who)} · ${t(s.length)}${now ? ` · <b>${t(U.playing)}</b>` : ''}</div>
      <p>${t(s.blurb)}</p>
      ${mine && at && !now ? `<div class="at">📍 ${t(at)}</div>` : ''}
      <div class="row">${actions}</div>
    </div>`;
  };

  const render = () => {
    el.innerHTML = `<h2>${t(U.choose)}</h2><div class="sc-cards">${SCENARIOS.map(card).join('')}</div>`;
    el.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const { a, id } = b.dataset;
        if (a === 'back') o.back();
        else if (a === 'resume' && id) o.play(id, true);
        else if (a === 'new' && id) o.play(id, false);
      }),
    );
  };
  onLangChange(render);
  render();
  return { render };
}
