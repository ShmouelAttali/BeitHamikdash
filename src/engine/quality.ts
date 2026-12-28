import type { WebGLRenderer } from 'three';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export const TIERS: QualityTier[] = ['low', 'medium', 'high', 'ultra'];

export interface QualitySettings {
  maxPixelRatio: number;
  shadowMapSize: number;
  shadows: boolean;
  anisotropy: number;
  viewDistance: number; // in amot
  /** Shade in corners, glow and colour grade (post.ts): depth samples per pixel for the shade, 0 = none of it. */
  post: number;
}

const SETTINGS: Record<QualityTier, QualitySettings> = {
  low: { maxPixelRatio: 0.75, shadowMapSize: 1024, shadows: true, anisotropy: 2, viewDistance: 1500, post: 0 },
  medium: { maxPixelRatio: 1, shadowMapSize: 2048, shadows: true, anisotropy: 4, viewDistance: 2500, post: 0 },
  high: { maxPixelRatio: 1.5, shadowMapSize: 4096, shadows: true, anisotropy: 8, viewDistance: 4000, post: 10 },
  ultra: { maxPixelRatio: 2, shadowMapSize: 8192, shadows: true, anisotropy: 16, viewDistance: 6000, post: 16 },
};

export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
}

/** Pick a starting tier from the device; the adaptive monitor refines it while running. */
export function detectTier(renderer: WebGLRenderer): QualityTier {
  const saved = localStorage.getItem('quality') as QualityTier | null;
  if (saved && TIERS.includes(saved)) return saved;
  const maxTex = renderer.capabilities.maxTextureSize;
  if (isTouchDevice()) return maxTex >= 8192 ? 'medium' : 'low';
  return maxTex >= 16384 ? 'ultra' : 'high';
}

export function settingsFor(tier: QualityTier): QualitySettings {
  return SETTINGS[tier];
}

/** The lowest share of the full resolution to go down to. */
export const LOWEST = 0.5;
/** A frame that takes longer than this (s) is too slow. */
export const TOO_SLOW = 1 / 40;

/**
 * Watches frame times. If the device can't keep up, lowers the render
 * resolution first (invisible to most kids) before dropping a whole tier.
 */
export class AdaptiveResolution {
  private samples: number[] = [];
  private scale = 1;
  private cooldown = 0;
  /** The highest scale to try: lowered once a step up turned out too slow, so it doesn't go up and down forever. */
  private ceiling = 1;
  private raised = false;
  /** It never goes below this: the opening asks for a sharp picture. */
  floor = LOWEST;
  tooSlow = TOO_SLOW;

  constructor(private onScale: (scale: number) => void) {}

  update(dt: number): void {
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return;
    }
    this.samples.push(dt);
    if (this.samples.length < 90) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples = [];
    let next = this.scale;
    if (avg > this.tooSlow && this.scale > this.floor) {
      // too slow right after a step up: go back to where it ran well, and stay there
      if (this.raised) this.ceiling = Math.max(this.floor, this.scale - 0.1);
      next = this.raised ? this.ceiling : Math.max(this.floor, this.scale - 0.15);
      this.raised = false;
    } else if (avg < 1 / 58 && this.scale < this.ceiling) {
      next = Math.min(this.ceiling, this.scale + 0.1);
      this.raised = true;
    } else this.raised = false; // this scale holds up
    if (next !== this.scale) {
      this.scale = next;
      this.cooldown = 2;
      this.onScale(next);
    }
  }

  reset(): void {
    this.scale = 1;
    this.ceiling = 1;
    this.raised = false;
    this.cooldown = 0;
    this.samples = [];
  }
}
