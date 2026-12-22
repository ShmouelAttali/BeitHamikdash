import type { Label } from '../engine/interact';
import { icon } from './icons';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from './i18n';

/**
 * Keyboard shortcuts: one key per toolbar button (shown as a small key cap on
 * the button), plus a list of every key that K or ? opens.
 */

interface Row {
  keys: string | Label;
  label: Label;
}

const BUTTONS: { selector: string; code: string; key: string; label: Label; leavesPointer?: boolean }[] = [
  { selector: '.map-btn', code: 'KeyM', key: 'M', label: { he: 'מפה', en: 'Map' } },
  { selector: '.home-btn', code: 'KeyR', key: 'R', label: { he: 'חזרה להתחלה', en: 'Back to start' } },
  { selector: '.sound-btn', code: 'KeyV', key: 'V', label: { he: 'צליל פועל / כבוי', en: 'Sound on / off' } },
  { selector: '.lang-btn', code: 'KeyL', key: 'L', label: { he: 'English / עברית', en: 'עברית / English' } },
  { selector: '.quality-pick', code: 'KeyG', key: 'G', label: { he: 'איכות גרפיקה', en: 'Graphics quality' } },
  { selector: '.keys-btn', code: 'KeyK', key: 'K', label: { he: 'כל המקשים (גם ?)', en: 'All the keys (also ?)' }, leavesPointer: true },
];

const OTHER: Row[] = [
  { keys: 'W A S D / ← ↑ → ↓', label: { he: 'הליכה', en: 'Walk' } },
  { keys: 'Shift', label: { he: 'ריצה', en: 'Run' } },
  {
    keys: { he: 'הזזת העכבר', en: 'Move the mouse' },
    label: {
      he: 'להסתכל סביב. אם העכבר לא מסובב את המבט, לחצו פעם אחת על המסך',
      en: "Look around. If moving the mouse doesn't turn the view, click once on the scene",
    },
  },
  { keys: { he: 'E / קליק שמאלי', en: 'E / Left click' }, label: { he: 'לקחת, להשתמש, לפתוח, לקרוא על כלי', en: 'Take, use, open, read about an item' } },
  { keys: 'Q', label: { he: 'להחזיר כלי שביד', en: 'Put back the tool in your hand' } },
  { keys: { he: 'רווח / E', en: 'Space / E' }, label: { he: 'לתקוע בחצוצרה (במשחק החצוצרות)', en: 'Blow the trumpet (in the trumpet game)' } },
  { keys: { he: 'Enter / רווח', en: 'Enter / Space' }, label: { he: 'מי שמדבר איתכם: להמשיך למשפט הבא', en: 'Someone talking to you: go on to the next line' } },
  { keys: '1 / 2 / 3', label: { he: 'לבחור תשובה כששואלים אתכם', en: 'Pick an answer when you are asked' } },
  { keys: 'H', label: { he: 'תרחיש: לשאול את מי שמלווה אתכם (אלעזר הכהן)', en: 'Scenario: ask the one who walks with you (Elazar the Kohen)' } },
  { keys: 'N', label: { he: 'תרחיש: השלב הבא', en: 'Scenario: next step' } },
  { keys: 'X', label: { he: 'לסיים את שירת הלויים', en: "End the Levi'im's song" } },
  { keys: 'T', label: { he: 'תרחיש: קחו אותי לשם', en: 'Scenario: take me there' } },
  { keys: { he: 'קליק ימני / Alt', en: 'Right click / Alt' }, label: { he: 'מעבר בין הסתכלות סביב לבין סמן עכבר ללחיצה על כפתורים. קליק ימני גם סוגר הסבר פתוח', en: 'Switch between looking around and a mouse cursor for clicking buttons. A right click also closes an open explanation' } },
  { keys: 'Caps Lock', label: { he: 'ריצה תמידית (כבו כדי ללכת)', en: 'Always run (turn off to walk)' } },
  { keys: 'Esc', label: { he: 'סגירת הסבר, מפה או רשימה פתוחים. אם אין כזה: תפריט ההפסקה (ושוב Esc כדי להמשיך)', en: 'Close an open explanation, map or list. If none is open: the pause menu (Esc again to go on)' } },
];

const T = {
  title: { he: 'מקשי קיצור', en: 'Keyboard shortcuts' },
  all: { he: 'כל המקשים', en: 'All keys' },
  close: { he: 'סגירה', en: 'Close' },
} as const;

export function addShortcuts(): void {
  if (isTouchDevice()) return; // no keyboard on phones
  const t = (l: Label) => l[lang()];

  // the ⌨ button that opens the list
  const btn = document.createElement('button');
  btn.className = 'keys-btn';
  const panel = document.createElement('div');
  panel.className = 'keys-panel';
  panel.hidden = true;
  document.body.appendChild(panel);
  const render = () => {
    btn.title = t(T.title);
    btn.innerHTML = `${icon('keys')}<span class="txt">${t(T.all)}</span>`;
    const rows = [...BUTTONS.map((b) => ({ keys: b.key, label: b.label })), ...OTHER];
    panel.innerHTML = `<h2>${t(T.title)}</h2><table>${rows
      .map((r) => `<tr><td>${(typeof r.keys === 'string' ? r.keys : t(r.keys)).split(' / ').map((k) => `<kbd>${k}</kbd>`).join(' / ')}</td><td>${t(r.label)}</td></tr>`)
      .join('')}</table><div class="row"><button class="go">${t(T.close)}</button></div>`;
    panel.querySelector('button')!.addEventListener('click', () => (panel.hidden = true));
  };
  const toggle = (show = panel.hidden) => {
    if (show && document.pointerLockElement) document.exitPointerLock();
    panel.hidden = !show;
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
  });
  panel.addEventListener('click', (e) => e.stopPropagation());
  onLangChange(render);
  render();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.append(btn);
    else requestAnimationFrame(attach);
  };
  attach();

  // key caps on the buttons (CSS draws data-key)
  const label = () => {
    for (const b of BUTTONS) document.querySelector(b.selector)?.setAttribute('data-key', b.key);
  };
  label();
  setTimeout(label, 500);
  setTimeout(label, 3000); // buttons added after the world loads

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === '?' || e.code === 'KeyK') return toggle();
    for (const b of BUTTONS) {
      if (e.code !== b.code || b.code === 'KeyM' || b.code === 'KeyR' || b.code === 'KeyK') continue; // M and R have their own handlers
      const el = document.querySelector<HTMLElement>(b.selector);
      if (!el) return;
      if (b.leavesPointer && document.pointerLockElement) document.exitPointerLock();
      if (el instanceof HTMLLabelElement) {
        const sel = el.querySelector('select');
        if (sel) {
          sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
          sel.dispatchEvent(new Event('change'));
        }
      } else el.click();
      return;
    }
  });
}
