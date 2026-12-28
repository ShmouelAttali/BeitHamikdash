import { Group, PointLight, type Object3D } from 'three';
import { emberParticles, fireParticles, smokeParticles, type GpuParticles } from './particles';

/** What stands still and stops a hearth's light (walls, not people) is on this layer too. */
const WALLS_LAYER = 5;

/** Let the still parts of a building stop the light of the fires burning inside it (`indoor`). */
export function blockHearthLight(building: Object3D): void {
  if (building.userData.fx?.type === 'door') return; // it moves
  if (building.castShadow) building.layers.enable(WALLS_LAYER);
  for (const o of building.children) blockHearthLight(o);
}

export interface FireOptions {
  /** Size of the burning area (the ma'arachah of wood), amot. */
  width?: number;
  depth?: number;
  /** Height of the flames, amot. */
  height?: number;
  /** Add a smoke column; a number sets its height in amot. */
  smoke?: boolean | number;
  /** Light brightness in candela (0 = no light). */
  light?: number;
  /** Burns in a room: its light stops at the walls (see blockHearthLight). */
  indoor?: boolean;
}

/**
 * A wood fire: flame particles, rising embers, an optional smoke column and a
 * flickering light. Place the group at the middle of the wood pile's top.
 */
export class FireEffect extends Group {
  readonly flames: GpuParticles;
  readonly embers: GpuParticles;
  readonly smoke?: GpuParticles;
  readonly light?: PointLight;
  private time = Math.random() * 100;
  private baseLight: number;
  readonly width: number;
  readonly depth: number;

  constructor(o: FireOptions = {}) {
    super();
    this.name = 'fire';
    this.userData.collision = 'none';
    const w = (this.width = o.width ?? 4);
    const d = (this.depth = o.depth ?? 3);
    const h = o.height ?? Math.min(5, 1.6 + Math.sqrt(w * d) * 0.45);
    this.flames = fireParticles(w, d, h);
    this.embers = emberParticles(w, d, h);
    this.add(this.flames, this.embers);
    if (o.smoke) {
      this.smoke = smokeParticles(w * 0.6, d * 0.6, typeof o.smoke === 'number' ? o.smoke : 60);
      this.smoke.position.y = h * 0.6;
      this.add(this.smoke);
    }
    this.baseLight = o.light ?? 25 * Math.sqrt(w * d);
    if (this.baseLight > 0) {
      this.light = new PointLight(0xff8a3a, this.baseLight, Math.max(30, Math.sqrt(w * d) * 12), 2);
      this.light.position.y = h * 0.5;
      if (o.indoor) {
        // Drawn once and kept: walls and hearth stay where they are, so it costs nothing per frame.
        const { shadow } = this.light;
        this.light.castShadow = true;
        shadow.autoUpdate = false;
        shadow.needsUpdate = true;
        shadow.mapSize.set(512, 512);
        shadow.camera.layers.set(WALLS_LAYER);
      }
      this.add(this.light);
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.flames.update(dt);
    this.embers.update(dt);
    this.smoke?.update(dt);
    if (this.light) {
      const t = this.time;
      const f = 1 + 0.12 * Math.sin(t * 9.3) + 0.08 * Math.sin(t * 17.1 + 1) + 0.06 * Math.sin(t * 3.7 + 2);
      this.light.intensity = this.baseLight * f;
      this.light.position.x = Math.sin(t * 5.1) * 0.15;
      this.light.position.z = Math.cos(t * 4.3) * 0.15;
    }
  }
}

/** A smoke column on its own (e.g. from the Mizbeach HaKetoret, or a cooking fire). */
export class SmokeColumn extends Group {
  readonly particles: GpuParticles;
  /** `thin` makes a delicate wisp, like incense (ketoret), instead of a wood-smoke pillar. */
  constructor(width = 2, depth = 2, height = 60, thin = false) {
    super();
    this.userData.collision = 'none';
    this.particles = smokeParticles(width, depth, height, thin);
    this.add(this.particles);
  }
  update(dt: number): void {
    this.particles.update(dt);
  }
}
