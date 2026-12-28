import type { Label } from '../engine/interact';
import { lang, onLangChange } from '../ui/i18n';
import { hasBoard } from './board';
import { NAME_MAX, bestOf, choose, cleanName, note, player, players } from './players';

/** Before the contest: who plays, and (once for each name) whether he wants to learn first. */

const L = (he: string, en: string): Label => ({ he, en });
const U = {
  title: L('כהנים זריזים', 'Kohanim Zerizim'),
  who: L('מי משחק?', 'Who is playing?'),
  name: L('השם שלכם', 'Your name'),
  before: L('או בחרו שם ששיחק כאן:', 'Or pick a name that played here:'),
  go: L('ממשיכים', 'Go on'),
  here: L('השם נשמר רק במכשיר הזה', 'The name is kept only on this device'),
  hereToo: L('השם נשמר במכשיר הזה. ללוח המשותף הוא נשלח רק אם תבחרו בכך בסוף', 'The name is kept on this device. It goes to the shared board only if you choose so at the end'),
  close: L('סגירה', 'Close'),
  ask: L('רוצים קודם לשחק את התרחיש עם ההסברים?', 'Play the scenario with the explanations first?'),
  why: L('בתחרות אף אחד לא מראה מה לעשות. בתרחיש "כהן ביום רגיל" לומדים את העבודה צעד אחר צעד.', 'In the contest nobody shows you what to do. In "A Kohen on an ordinary day" you learn the avodah step by step.'),
  learn: L('כן, קודם ללמוד', 'Yes, learn first'),
  know: L('אני כבר יודע מה לעשות', 'I already know what to do'),
} as const;
const t = (l: Label) => l[lang()];

export function addContestEntry(o: { play: () => void; learn: () => void }): { open: () => void } {
  const el = document.createElement('div');
  el.className = 'end-screen contest-end contest-entry';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.hidden = true;
  for (const ev of ['click', 'mousedown', 'touchend'] as const) el.addEventListener(ev, (e) => e.stopPropagation());
  el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  // (letters typed here are not the game's keys)
  for (const ev of ['keydown', 'keyup'] as const)
    el.addEventListener(ev, (e) => {
      e.stopPropagation();
      if (ev === 'keydown' && e.key === 'Escape') close();
    });
  document.body.append(el);

  let page: 'name' | 'ask' = 'name';
  const close = () => {
    el.hidden = true;
  };
  const start = (what: () => void) => {
    close();
    what();
  };
  const picked = (name: string) => {
    if (choose(name).asked) return start(o.play);
    page = 'ask';
    render();
  };

  const button = (text: string, cls: string, use: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', use);
    return b;
  };
  const render = () => {
    el.innerHTML = `<div class="es-ribbon">${t(U.title)}</div><button type="button" class="ce-close" aria-label="${t(U.close)}">✕</button>`;
    el.querySelector('.ce-close')!.addEventListener('click', close);
    const h = document.createElement('h2');
    h.textContent = t(page === 'name' ? U.who : U.ask);
    el.setAttribute('aria-label', h.textContent);
    el.append(h);
    if (page === 'ask') {
      const p = document.createElement('p');
      p.className = 'es-sub';
      p.textContent = t(U.why);
      const row = document.createElement('div');
      row.className = 'es-buttons';
      const answer = (what: () => void) => () => {
        note({ asked: true });
        start(what);
      };
      const know = button(t(U.know), 'go', answer(o.play));
      row.append(button(t(U.learn), 'go', answer(o.learn)), know);
      el.append(p, row);
      return;
    }
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = NAME_MAX;
    input.autocomplete = 'off';
    input.placeholder = t(U.name);
    input.setAttribute('aria-label', t(U.name));
    input.value = player()?.name ?? '';
    const go = button(t(U.go), 'go', () => {});
    go.type = 'submit';
    const check = () => (go.disabled = !cleanName(input.value));
    input.addEventListener('input', check);
    check();
    form.append(input, go);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = cleanName(input.value);
      if (name) picked(name);
    });
    el.append(form);
    const all = players();
    if (all.length) {
      const p = document.createElement('p');
      p.className = 'es-sub';
      p.textContent = t(U.before);
      const names = document.createElement('div');
      names.className = 'ce-names';
      for (const x of all) {
        const b = bestOf(x);
        const chip = button(x.name, '', () => picked(x.name));
        if (b) {
          const s = document.createElement('small');
          s.textContent = String(b.total);
          chip.append(s);
        }
        names.append(chip);
      }
      el.append(p, names);
    }
    const small = document.createElement('p');
    small.className = 'es-sub ce-note';
    small.textContent = t(hasBoard() ? U.hereToo : U.here);
    el.append(small);
    input.focus({ preventScroll: true });
    input.select();
  };
  onLangChange(() => {
    if (!el.hidden) render();
  });
  return {
    open: () => {
      page = 'name';
      el.hidden = false;
      render();
    },
  };
}
