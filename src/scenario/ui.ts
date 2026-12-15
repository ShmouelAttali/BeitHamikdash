import { Vector3, type Camera } from 'three';
import type { Label } from '../engine/interact';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from '../ui/i18n';
import { ROLES, type Role } from './roles';
import type { ScenarioRunner, ScenarioState } from './runner';
import './scenario.css';

const U = {
  button: { he: 'עבודת התמיד', en: 'Morning Tamid' },
  title: { he: 'עבודת התמיד של הבוקר', en: 'The morning Tamid' },
  intro: {
    he: 'בכל בוקר, עוד לפני הזריחה, מתחילה עבודת קרבן התמיד. מי אתם היום?',
    en: 'Every morning, before sunrise, the service of the Tamid begins. Who are you today?',
  },
  close: { he: 'סגירה', en: 'Close' },
  step: { he: 'שלב', en: 'Step' },
  of: { he: 'מתוך', en: 'of' },
  there: { he: '📍 קחו אותי לשם', en: '📍 Take me there' },
  skip: { he: '⏭ דלגו', en: '⏭ Skip' },
  next: { he: 'הבא ◂', en: 'Next ▸' },
  stop: { he: 'יציאה מהעבודה', en: 'Leave the service' },
  more: { he: 'מה קורה כאן?', en: 'What happens here?' },
  amot: { he: 'אמות', en: 'amot' },
  here: { he: 'הגעתם!', en: "You're here!" },
  done: { he: '🎉 עבודת התמיד של הבוקר הושלמה! כל הכבוד!', en: '🎉 The morning Tamid is done! Well done!' },
  doneSub: {
    he: 'עכשיו מקריבים את מנחת החביתין של הכהן הגדול ואת הקרבנות של היום, ובערב עושים את התמיד של בין הערביים.',
    en: 'Next come the Kohen Gadol\'s chavitin offering and the day\'s korbanot, and in the afternoon the Tamid is brought again.',
  },
  again: { he: 'עוד פעם, בתפקיד אחר', en: 'Again, as someone else' },
  watching: { he: '👀 צופים', en: '👀 Watching' },
} as const;

const t = (l: Label) => l[lang()];
const keys = (s: string) =>
  isTouchDevice() ? s.replace(/לחצו E/g, 'לחצו על הכפתור').replace(/press E/gi, 'tap the button') : s;
const key = (k: string) => (isTouchDevice() ? '' : ` <kbd>${k}</kbd>`);

export interface ScenarioUi {
  /** Open the role picker. */
  open: () => void;
  /** Every frame: the arrow that points to where to go. */
  update: (camera: Camera) => void;
}

/**
 * The toolbar button, the "who are you today?" picker, and the step card
 * (what to do now, an arrow to where, Take me there, Skip).
 */
export function addScenarioUi(runner: ScenarioRunner, o: { reset: () => void; onPlay: () => void }): ScenarioUi {
  const btn = document.createElement('button');
  btn.className = 'tamid-btn';
  const picker = document.createElement('div');
  picker.className = 'tamid-picker';
  picker.hidden = true;
  const card = document.createElement('div');
  card.className = 'tamid-card';
  card.hidden = true;
  document.body.append(picker, card);
  for (const el of [picker, card]) {
    el.addEventListener('click', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('touchend', (e) => e.stopPropagation());
  }
  let showAbout = false;

  const renderButton = () => {
    btn.innerHTML = `<span class="ico">🌅</span><span class="txt"> ${t(U.button)}</span>`;
  };

  const renderPicker = () => {
    picker.innerHTML = `
      <h2>🌅 ${t(U.title)}</h2>
      <p>${t(U.intro)}</p>
      <div class="roles">
        ${ROLES.map((r) => `<button data-role="${r.id}"><span class="ri">${r.icon}</span><b>${t(r.name)}</b><small>${t(r.blurb)}</small></button>`).join('')}
      </div>
      <div class="row"><button data-a="close">${t(U.close)}</button></div>`;
    picker.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const r = b.dataset.role as Role | undefined;
        picker.hidden = true;
        if (!r) return;
        o.reset();
        showAbout = !isTouchDevice();
        void runner.start(r);
        o.onPlay();
      }),
    );
  };

  let lastHint = '';
  const hintText = (s: ScenarioState): string => {
    const h = s.sub?.hint;
    if (!h) return '';
    return keys(t(typeof h === 'function' ? h() : h));
  };

  const render = () => {
    const s = runner.state;
    card.hidden = !s;
    btn.classList.toggle('on', !!s);
    document.body.classList.toggle('tamid-on', !!s);
    if (!s) return;
    const r = s.role;
    if (s.finished) {
      card.innerHTML = `
        <div class="head"><span>${r.icon} ${t(r.name)}</span><button data-a="stop" class="x" aria-label="${t(U.close)}">✖</button></div>
        <h3>${t(U.done)}</h3>
        <p class="about">${t(U.doneSub)}</p>
        <div class="row"><button data-a="again" class="go">${t(U.again)}</button><button data-a="stop">${t(U.close)}</button></div>`;
    } else {
      lastHint = hintText(s);
      card.innerHTML = `
        <div class="head">
          <span title="${t(r.garments)}">${r.icon} ${t(r.name)}${s.watching ? ` · ${t(U.watching)}` : ''}</span>
          <span class="n">${t(U.step)} ${s.index + 1} ${t(U.of)} ${s.total}</span>
          <button data-a="stop" class="x" title="${t(U.stop)}" aria-label="${t(U.stop)}">✖</button>
        </div>
        <div class="bar"><i style="width:${((s.index + (s.watching ? 0.5 : 0)) / s.total) * 100}%"></i></div>
        <h3>${t(s.step.title)}</h3>
        <div class="hint"><span class="arrow">➤</span><span class="txt">${lastHint}</span><span class="dist"></span></div>
        <button data-a="about" class="link">${showAbout ? '▾' : '▸'} ${t(U.more)}</button>
        ${showAbout ? `<p class="about">${t(s.step.about)}<br><small>📜 ${t(s.step.source)}</small></p>` : ''}
        <div class="row">
          ${runner.where() ? `<button data-a="there">${t(U.there)}${key('T')}</button>` : ''}
          ${s.watching ? `<button data-a="next" class="go">${t(U.next)}${key('N')}</button>` : `<button data-a="next">${t(U.skip)}${key('N')}</button>`}
        </div>
        ${r.id === 'kohen' || r.id === 'kohenGadol' ? `<div class="garments">👘 ${t(r.garments)}</div>` : ''}`;
    }
    card.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'stop') {
          runner.stop();
          o.reset();
        } else if (a === 'again') {
          runner.stop();
          openPicker();
        } else if (a === 'next') runner.next();
        else if (a === 'there') runner.goThere();
        else if (a === 'about') {
          showAbout = !showAbout;
          render();
        }
      }),
    );
  };

  const openPicker = () => {
    renderPicker();
    picker.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (picker.hidden) openPicker();
    else picker.hidden = true;
  });

  runner.onChange = render;
  onLangChange(() => {
    renderButton();
    if (!picker.hidden) renderPicker();
    render();
  });
  renderButton();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.prepend(btn);
    else requestAnimationFrame(attach);
  };
  attach();

  const fwd = new Vector3();
  const eye = new Vector3();
  return {
    open: openPicker,
    update: (camera) => {
      const s = runner.state;
      if (!s || s.finished || card.hidden) return;
      // a hint that changes by itself (the ketoret follows the tools in hand)
      const h = hintText(s);
      if (h !== lastHint) {
        lastHint = h;
        const el = card.querySelector('.hint .txt');
        if (el) el.textContent = h;
      }
      const arrow = card.querySelector<HTMLElement>('.hint .arrow');
      const dist = card.querySelector<HTMLElement>('.hint .dist');
      if (!arrow || !dist) return;
      const w = runner.where();
      if (!w) {
        arrow.style.visibility = 'hidden';
        dist.textContent = '';
        return;
      }
      camera.getWorldPosition(eye);
      camera.getWorldDirection(fwd);
      const dx = w.x - eye.x;
      const dz = w.z - eye.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.5) {
        arrow.style.visibility = 'hidden';
        dist.textContent = t(U.here);
        return;
      }
      // angle from where we look to where we should go; 0 = straight ahead, clockwise positive
      const a = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z);
      arrow.style.visibility = 'visible';
      arrow.style.transform = `rotate(${(a * 180) / Math.PI - 90}deg)`;
      dist.textContent = `${Math.round(d)} ${t(U.amot)}`;
    },
  };
}
