import { lang, onLangChange, setLang, t, type StringKey } from './i18n';
import { isTouchDevice, TIERS, type QualityTier } from '../engine/quality';

export interface HudCallbacks {
  onStart: () => void;
  onQuality: (tier: QualityTier) => void;
}

const TIER_KEYS: Record<QualityTier, StringKey> = {
  low: 'qualityLow', medium: 'qualityMedium', high: 'qualityHigh', ultra: 'qualityUltra',
};

export class Hud {
  private overlay: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private joyKnob: HTMLDivElement;
  private fpsEl: HTMLDivElement | null = null;
  private touch = isTouchDevice();

  constructor(private cb: HudCallbacks, private tier: QualityTier) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay';
    this.overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.overlay.dataset.ready) this.cb.onStart();
    });
    document.body.appendChild(this.overlay);

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';
    document.body.appendChild(toolbar);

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
      langBtn.textContent = t('langToggle');
      qText.textContent = t('quality');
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
    this.overlay.innerHTML = `
      <h1>${t('title')}</h1>
      <div class="sub">${t('subtitle')}</div>
      ${ready ? `<div class="go">${t(this.touch ? 'startTouch' : 'start')}</div>` : '<div class="loading">…</div>'}
      <div class="help">${t(this.touch ? 'helpTouch' : 'helpDesktop')}</div>`;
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
