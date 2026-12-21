import type { Label } from '../engine/interact';
import { icon } from '../ui/icons';
import { lang, onLangChange } from '../ui/i18n';
import './end-screen.css';

/**
 * The screen at the end of a scenario: its name and closing words, how long it took, which steps
 * the player did themselves and which were skipped (each with its source), and three ways on:
 * play it again, choose another scenario, or stay and walk around.
 *
 * Esc doesn't close it (main.ts keeps the game out of "playing" while it shows): only its buttons do.
 */

export interface EndStep {
  title: Label;
  source: Label;
  /** Done by the player (not skipped). */
  played: boolean;
}

export interface EndInfo {
  icon: string;
  title: Label;
  done: Label;
  doneSub?: Label;
  steps: EndStep[];
  /** Time played, in seconds (the pause menu not counted). */
  seconds: number;
}

const U = {
  time: { he: 'זמן משחק', en: 'Time played' },
  did: { he: 'צעדים שעשיתם', en: 'Steps you did' },
  skipped: { he: 'דילגתם או צפיתם', en: 'Skipped or watched' },
  list: { he: 'הצעדים והמקורות', en: 'The steps and their sources' },
  again: { he: 'שחקו שוב', en: 'Play again' },
  menu: { he: 'בחרו תרחיש אחר', en: 'Choose another scenario' },
  stay: { he: 'הישארו והסתובבו', en: 'Stay and walk around' },
  bravo: { he: 'כל הכבוד!', en: 'Well done!' },
  staySub: { he: 'המשחק נשאר במקום שבו התרחיש הסתיים', en: 'The world stays as the scenario left it' },
  min: { he: 'דק׳', en: 'min' },
  sec: { he: 'שנ׳', en: 'sec' },
  of: { he: 'מתוך', en: 'of' },
} as const;
const t = (l: Label) => l[lang()];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function duration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return m ? `${m} ${t(U.min)} ${r} ${t(U.sec)}` : `${r} ${t(U.sec)}`;
}

export interface EndScreen {
  show: (info: EndInfo) => void;
  hide: () => void;
  shown: () => boolean;
}

export function addEndScreen(o: { again: () => void; menu: () => void; stay: () => void }): EndScreen {
  const panel = document.createElement('div');
  panel.className = 'end-screen';
  panel.hidden = true;
  for (const ev of ['click', 'mousedown', 'touchend'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  document.body.append(panel);

  let info: EndInfo | null = null;
  let listOpen = false;

  const render = () => {
    if (!info) return;
    const did = info.steps.filter((s) => s.played).length;
    const all = info.steps.length;
    panel.innerHTML = `
      <div class="es-ribbon">${t(U.bravo)}</div>
      <h2>${esc(t(info.title))}</h2>
      <p class="es-done">${esc(t(info.done))}</p>
      ${info.doneSub ? `<p class="es-sub">${esc(t(info.doneSub))}</p>` : ''}
      <div class="es-stats">
        <div><b>${duration(info.seconds)}</b><span>${t(U.time)}</span></div>
        <div><b>${did} ${t(U.of)} ${all}</b><span>${t(U.did)}</span></div>
        <div><b>${all - did}</b><span>${t(U.skipped)}</span></div>
      </div>
      <button class="es-list-btn" data-a="list">${listOpen ? '▾' : '▸'} ${t(U.list)}</button>
      ${
        listOpen
          ? `<ol class="es-steps">${info.steps
              .map(
                (s) =>
                  `<li class="${s.played ? 'did' : 'skip'}"><i>${s.played ? '✓' : '⏭'}</i><span>${esc(t(s.title))}<small>📜 ${esc(t(s.source))}</small></span></li>`,
              )
              .join('')}</ol>`
          : ''
      }
      <div class="es-buttons">
        <button class="go" data-a="again">${icon('again')}<span>${t(U.again)}</span></button>
        <button data-a="menu">${icon('scroll')}<span>${t(U.menu)}</span></button>
        <button data-a="stay">${icon('walk')}<span>${t(U.stay)}<small>${t(U.staySub)}</small></span></button>
      </div>`;
    panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'list') {
          listOpen = !listOpen;
          render();
          return;
        }
        hide();
        if (a === 'again') o.again();
        else if (a === 'menu') o.menu();
        else if (a === 'stay') o.stay();
      }),
    );
  };

  const hide = () => {
    panel.hidden = true;
    document.body.classList.remove('scenario-ended');
  };
  onLangChange(render);

  return {
    show: (i) => {
      info = i;
      listOpen = false;
      render();
      panel.hidden = false;
      panel.scrollTop = 0;
      document.body.classList.add('scenario-ended');
    },
    hide,
    shown: () => !panel.hidden,
  };
}
