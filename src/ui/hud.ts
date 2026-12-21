import { lang, onLangChange, setLang, t, type StringKey } from './i18n';
import { icon } from './icons';
import { isTouchDevice, TIERS, type QualityTier } from '../engine/quality';

export interface HudCallbacks {
  onQuality: (tier: QualityTier) => void;
}

const TIER_KEYS: Record<QualityTier, StringKey> = {
  low: 'qualityLow', medium: 'qualityMedium', high: 'qualityHigh', ultra: 'qualityUltra',
};

export class Hud {
  private overlay: HTMLDivElement;
  private head: HTMLDivElement;
  private help: HTMLDivElement;
  /** The start screen's menu: the scenarios to choose from (src/scenario/menu.ts fills it). */
  readonly menu: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private joyKnob: HTMLDivElement;
  private fpsEl: HTMLDivElement | null = null;
  private touch = isTouchDevice();

  constructor(private cb: HudCallbacks, private tier: QualityTier) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay';
    // clicks on the menu don't reach the scene behind it
    for (const ev of ['click', 'touchend'] as const) this.overlay.addEventListener(ev, (e) => e.stopPropagation());
    this.overlay.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.head = document.createElement('div');
    this.head.className = 'head';
    this.menu = document.createElement('div');
    this.menu.className = 'menu';
    this.help = document.createElement('div');
    this.help.className = 'help';
    this.overlay.append(this.head, this.menu, this.help);
    document.body.appendChild(this.overlay);

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';
    document.body.appendChild(toolbar);
    addMenuToggle(toolbar);

    const langBtn = document.createElement('button');
    langBtn.className = 'lang-btn';
    langBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setLang(lang() === 'he' ? 'en' : 'he');
    });

    const qLabel = document.createElement('label');
    qLabel.className = 'quality-pick';
    const qText = document.createElement('span');
    const qSel = document.createElement('select');
    qSel.addEventListener('change', () => {
      this.tier = qSel.value as QualityTier;
      localStorage.setItem('quality', this.tier);
      this.cb.onQuality(this.tier);
    });
    qSel.addEventListener('click', (e) => e.stopPropagation());
    qLabel.append(qText, qSel);
    toolbar.append(qLabel, langBtn);

    const cross = document.createElement('div');
    cross.className = 'crosshair';
    if (!this.touch) document.body.appendChild(cross);

    this.joyBase = document.createElement('div');
    this.joyBase.className = 'joy-base';
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'joy-knob';
    document.body.append(this.joyBase, this.joyKnob);

    if (new URLSearchParams(location.search).has('fps')) {
      this.fpsEl = document.createElement('div');
      this.fpsEl.className = 'fps';
      document.body.appendChild(this.fpsEl);
    }

    const render = () => {
      langBtn.innerHTML = `${icon('lang')}<span class="txt">${t('langToggle')}</span>`;
      qText.innerHTML = `${icon('gem')}<span class="txt">${t('quality')}</span>`;
      qSel.innerHTML = '';
      for (const tier of TIERS) {
        const o = document.createElement('option');
        o.value = tier;
        o.textContent = t(TIER_KEYS[tier]);
        o.selected = tier === this.tier;
        qSel.appendChild(o);
      }
      document.title = t('title');
      this.renderOverlay();
    };
    onLangChange(render);
    render();
  }

  private renderOverlay(): void {
    const ready = !!this.overlay.dataset.ready;
    this.head.innerHTML = `<h1>${t('title')}</h1><div class="sub">${t('tagline')}</div>`;
    this.menu.hidden = !ready;
    this.help.innerHTML = `${ready ? '' : '<div class="loading">…</div>'}${t(this.touch ? 'helpTouch' : 'helpDesktop')}`;
  }

  setReady(): void {
    this.overlay.dataset.ready = '1';
    this.renderOverlay();
  }

  showOverlay(show: boolean): void {
    this.overlay.classList.toggle('hidden', !show);
  }

  joystick(active: boolean, ox: number, oy: number, dx: number, dy: number): void {
    this.joyBase.style.display = this.joyKnob.style.display = active ? 'block' : 'none';
    if (!active) return;
    const len = Math.hypot(dx, dy);
    const k = len > 60 ? 60 / len : 1;
    this.joyBase.style.left = `${ox}px`;
    this.joyBase.style.top = `${oy}px`;
    this.joyKnob.style.left = `${ox + dx * k}px`;
    this.joyKnob.style.top = `${oy + dy * k}px`;
  }

  fps(value: number, scale: number): void {
    if (this.fpsEl) this.fpsEl.textContent = `${value.toFixed(0)} fps · ${(scale * 100).toFixed(0)}%`;
  }
}

const MENU = { open: { he: 'תפריט', en: 'Menu' } } as const;

/**
 * On small screens (phones) the toolbar folds into one ☰ button: tapping it opens the
 * buttons as a list, and tapping a button or anywhere else closes it again. CSS decides
 * when the button shows (see "compact screens" in style.css).
 */
function addMenuToggle(toolbar: HTMLElement): void {
  const btn = document.createElement('button');
  btn.className = 'menu-toggle';
  btn.textContent = '☰';
  const setOpen = (open: boolean) => {
    document.body.classList.toggle('tb-open', open);
    btn.textContent = open ? '✕' : '☰';
    btn.setAttribute('aria-expanded', String(open));
  };
  const render = () => btn.setAttribute('aria-label', MENU.open[lang()]);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!document.body.classList.contains('tb-open'));
  });
  for (const ev of ['touchstart', 'touchend'] as const) btn.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  // a button in the list did its job: close the list (the quality picker stays open while choosing)
  toolbar.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) setOpen(false);
  }, true);
  toolbar.addEventListener('change', () => setOpen(false));
  // a tap anywhere else closes it
  document.addEventListener('pointerdown', (e) => {
    const el = e.target as Node;
    if (!toolbar.contains(el) && !btn.contains(el)) setOpen(false);
  }, true);
  onLangChange(render);
  render();
  setOpen(false);
  document.body.appendChild(btn);
}
