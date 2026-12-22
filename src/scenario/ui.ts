import { Vector3, type Camera } from 'three';
import { icon, keycap } from '../ui/icons';
import type { Label } from '../engine/interact';
import { isTouchDevice } from '../engine/quality';
import { lang, onLangChange } from '../ui/i18n';
import type { ScenarioRunner, ScenarioState } from './runner';
import type { Quote } from './quotes';
import type { Voice } from './voice';
import './scenario.css';

const U = {
  close: { he: 'סגירה', en: 'Close' },
  step: { he: 'שלב', en: 'Step' },
  of: { he: 'מתוך', en: 'of' },
  there: { he: 'קחו אותי לשם', en: 'Take me there' },
  skip: { he: 'דלגו', en: 'Skip' },
  next: { he: 'הבא', en: 'Next' },
  more: { he: 'מה קורה כאן?', en: 'What happens here?' },
  amot: { he: 'אמות', en: 'amot' },
  here: { he: 'הגעתם!', en: "You're here!" },
  done: { he: '🎉 עבודת התמיד של הבוקר הושלמה! כל הכבוד!', en: '🎉 The morning Tamid is done! Well done!' },
  menu: { he: 'בחרו תרחיש', en: 'Choose a scenario' },
  say: { he: 'הקראה', en: 'Read aloud' },
  voiceOn: { he: 'הקראה בקול: פועלת', en: 'Reading aloud: on' },
  ask: { he: 'שאלו את', en: 'Ask' },
  voiceOff: { he: 'הקראה בקול: כבויה', en: 'Reading aloud: off' },
  watching: { he: '👀 צופים', en: '👀 Watching' },
} as const;

const t = (l: Label) => l[lang()];
/** "Press E" as this device says it: a key cap, or "tap the button". */
export const keys = (s: string) =>
  isTouchDevice()
    ? s.replace(/לחצו E/g, 'לחצו על הכפתור').replace(/press E/gi, 'tap the button')
    : s.replace(/(לחצו|[Pp]ress) ([A-Z])\b/g, (_, w: string, k: string) => `${w} ${keycap(k)}`);
const key = (k: string) => (isTouchDevice() ? '' : keycap(k));

export interface ScenarioUi {
  /** Every frame: the arrow that points to where to go. */
  update: (camera: Camera) => void;
}

/**
 * The step card (what to do now, an arrow to where, Take me there, Skip).
 * Each step shows a short line from its source, read aloud (🔊 again, 🔈/🔇 on or off).
 * Scenarios are picked on the start screen (menu.ts); ✖ goes back there.
 */
export function addScenarioUi(
  runner: ScenarioRunner,
  o: {
    reset: () => void;
    /** Show the start screen. */
    menu: () => void;
    quote: (stepId: string) => Quote | null;
    readAloud: (stepId: string) => void;
    voice: Voice;
    /** The one who walks with you (guide-kohen.ts): his name while he can be asked, and asking him. */
    guide: { name: () => Label | null; ask: () => void };
  },
): ScenarioUi {
  const card = document.createElement('div');
  card.className = 'tamid-card';
  card.hidden = true;
  document.body.append(card);
  for (const el of [card]) {
    el.addEventListener('click', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('touchend', (e) => e.stopPropagation());
  }
  let showAbout = !isTouchDevice();

  let lastHint = '';
  const hintText = (s: ScenarioState): string => {
    const h = s.sub?.hint;
    if (!h) return '';
    return keys(t(typeof h === 'function' ? h() : h));
  };

  const render = () => {
    const s = runner.state;
    card.hidden = !s;
    document.body.classList.toggle('tamid-on', !!s);
    if (!s) return;
    const r = s.role;
    const run = s.run;
    if (s.finished) {
      card.innerHTML = `
        <div class="head"><span>${r.icon} ${t(r.name)}</span><button data-a="stop" class="x" aria-label="${t(U.close)}">✖</button></div>
        <h3>${t(run?.done ?? U.done)}</h3>
        ${run?.doneSub ? `<p class="about">${t(run.doneSub)}</p>` : ''}
        <div class="row"><button data-a="menu" class="go">${t(U.menu)}</button></div>`;
    } else {
      lastHint = hintText(s);
      // a korban played inside the day's korbanot shows as itself
      const st = s.part ?? s.step;
      const q = o.quote(st.id);
      const v = o.voice;
      const canVoice = v.available;
      card.innerHTML = `
        <div class="head">
          <span title="${t(s.step.garments ?? r.garments)}">${r.icon} ${t(r.name)}${s.watching ? ` · ${t(U.watching)}` : ''}</span>
          <span class="n">${s.count > 1 ? `${t(U.step)} ${s.pos + 1} ${t(U.of)} ${s.count}` : ''}</span>
          ${canVoice ? `<button data-a="voice" class="x" title="${t(v.enabled ? U.voiceOn : U.voiceOff)}" aria-label="${t(v.enabled ? U.voiceOn : U.voiceOff)}">${v.enabled ? '🔈' : '🔇'}</button>` : ''}
        </div>
        ${s.count > 1 ? `<div class="bar"><i style="width:${((s.pos + (s.watching ? 0.5 : 0)) / s.count) * 100}%"></i></div>` : ''}
        ${run ? `<div class="quest">${run.icon} ${t(run.title)}</div>` : ''}
        ${s.part ? `<div class="quest">↳ ${t(s.step.title)}</div>` : ''}
        <h3>${t(st.title)}</h3>
        ${q ? `<blockquote class="src-q"><span class="q">${lang() === 'he' ? q.he : q.en}</span> <small>(${t(q.source)})</small>${canVoice && v.enabled ? ` <button data-a="say" class="say" title="${t(U.say)}" aria-label="${t(U.say)}">🔊</button>` : ''}</blockquote>` : ''}
        <div class="hint"><span class="arrow">➤</span><span class="txt">${lastHint}</span><span class="dist"></span></div>
        <button data-a="about" class="link">${showAbout ? '▾' : '▸'} ${t(U.more)}</button>
        ${showAbout ? `<p class="about">${t(st.about)}<br><small>📜 ${t(st.source)}</small></p>` : ''}
        <div class="row">
          ${runner.where() ? `<button data-a="there">${icon('pin')}<span>${t(U.there)}</span>${key('T')}</button>` : ''}
          ${s.watching ? `<button data-a="next" class="go">${icon('next')}<span>${t(U.next)}</span>${key('N')}</button>` : `<button data-a="next">${icon('skip')}<span>${t(U.skip)}</span>${key('N')}</button>`}
          <button data-a="guide" class="guide-ask" hidden></button>
        </div>
        ${r.id === 'kohen' || r.id === 'kohenGadol' ? `<div class="garments">👘 ${t(s.step.garments ?? r.garments)}</div>` : ''}`;
    }
    card.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'stop') {
          // the scenario stays saved: the start screen offers to continue it
          runner.stop();
          runner.life.tools.putBack();
          o.reset();
          o.menu();
        } else if (a === 'menu') {
          runner.stop();
          o.reset();
          o.menu();
        } else if (a === 'voice') {
          o.voice.enabled = !o.voice.enabled;
          if (o.voice.enabled) o.readAloud((s.part ?? s.step).id);
          render();
        } else if (a === 'say') o.readAloud((s.part ?? s.step).id);
        else if (a === 'next') runner.next();
        else if (a === 'there') runner.goThere();
        else if (a === 'guide') o.guide.ask();
        else if (a === 'about') {
          showAbout = !showAbout;
          render();
        }
      }),
    );
  };

  /** The "Ask Elazar" button shows only while he is with you. */
  const showGuide = () => {
    const b = card.querySelector<HTMLButtonElement>('.guide-ask');
    if (!b) return;
    const n = o.guide.name();
    if (b.hidden !== !n) b.hidden = !n;
    const label = n ? `${t(U.ask)} ${t(n)}` : '';
    if (n && b.dataset.label !== label) {
      b.dataset.label = label;
      b.innerHTML = `💬 <span>${label}</span>${key('H')}`;
    }
  };

  runner.onChange = render;
  onLangChange(render);
  o.voice.subscribe(() => {
    if (runner.state && !runner.state.finished) render();
  });

  const fwd = new Vector3();
  const eye = new Vector3();
  return {
    update: (camera) => {
      const s = runner.state;
      if (!s || s.finished || card.hidden) return;
      showGuide();
      // a hint that changes by itself (the ketoret follows the tools in hand)
      const h = hintText(s);
      if (h !== lastHint) {
        lastHint = h;
        const el = card.querySelector('.hint .txt');
        if (el) el.innerHTML = h; // our own words, with key caps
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
