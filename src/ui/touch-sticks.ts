import type { PlayerController, StickState } from '../engine/controls';
import { lang, onLangChange } from './i18n';

const T = {
  move: { he: 'הליכה', en: 'Walk' },
  look: { he: 'מבט', en: 'Look' },
} as const;

/**
 * Two on-screen sticks for phones and tablets: the left one walks, the right
 * one turns to look. (Swiping elsewhere on the right side also looks.) They are faint until
 * touched, and each one's name goes away once it has been used.
 */
export function addTouchSticks(player: PlayerController): { show(on: boolean): void } {
  const make = (kind: 'move' | 'look') => {
    const base = document.createElement('div');
    base.className = `stick stick-${kind}`;
    const knob = document.createElement('div');
    knob.className = 'stick-knob';
    const label = document.createElement('div');
    label.className = 'stick-label';
    base.append(knob, label);
    document.body.appendChild(base);
    return { base, knob, label };
  };
  const move = make('move');
  const look = make('look');
  const renderLabels = () => {
    move.label.textContent = `👣 ${T.move[lang()]}`;
    look.label.textContent = `👁 ${T.look[lang()]}`;
  };
  onLangChange(renderLabels);
  renderLabels();

  const place = (el: ReturnType<typeof make>, s: StickState) => {
    el.base.style.left = `${s.ox}px`;
    el.base.style.top = `${s.oy}px`;
    const len = Math.hypot(s.dx, s.dy);
    const k = len > 60 ? 60 / len : 1;
    el.knob.style.transform = `translate(calc(-50% + ${s.dx * k}px), calc(-50% + ${s.dy * k}px))`;
    el.base.classList.toggle('active', s.active);
  };
  const reset = () => {
    const c = player.stickCenters();
    place(move, { active: false, ox: c.move[0], oy: c.move[1], dx: 0, dy: 0 });
    place(look, { active: false, ox: c.look[0], oy: c.look[1], dx: 0, dy: 0 });
  };
  const used = (el: ReturnType<typeof make>, on: boolean) => {
    if (on) el.base.classList.add('known');
  };
  player.onSticks = (s) => {
    used(move, s.move.active);
    used(look, s.look.active);
    place(move, s.move);
    place(look, s.look);
  };
  addEventListener('resize', reset);
  reset();
  const show = (on: boolean) => {
    move.base.style.display = look.base.style.display = on ? 'block' : 'none';
    if (on) reset();
  };
  show(false);
  return { show };
}
