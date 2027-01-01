import { Color, HemisphereLight, MathUtils } from 'three';
import type { Stage } from './stage';

/** Seconds between rebuilds of the reflections while the sun moves. */
const ENV_EVERY = 0.25;
/** At night: the exposure, and the strength of the light from the sky. */
const NIGHT_EXPOSURE = 1.6;
const NIGHT_ENV = 0.3;
/**
 * While the sun is low the courtyards lie in the shade of their walls, and what lights them is the bright sky and the
 * pale stone all round. Added to the light from the sky then; it has no side, so it doesn't burn the walls to the east.
 */
const LOW_SUN_FILL = 1.5;

/**
 * Time of day: moves the sun (and with it the sky, the light, the fog and the
 * exposure) smoothly to a new place, e.g. before dawn for Seder HaShachar or
 * the late afternoon for Bein HaArbayim.
 *
 * Below the horizon the sky turns dark blue and the sun's light fades out; the
 * exposure goes up a little so the courtyards stay readable for kids, and the
 * fires and the Menorah light what is near them.
 */
export class Daylight {
  private elev: number;
  private az: number;
  private from: [number, number];
  private to: [number, number];
  private t = 1;
  private dur = 1;
  private sinceEnv = 0;
  private hemi: HemisphereLight | null;
  private readonly base: { exposure: number; sun: number; hemi: number; env: number; hemiSky: Color; hemiGround: Color; sunColor: Color; bounce: Color };

  constructor(private stage: Stage, elevation = 38, azimuth = 110) {
    this.elev = elevation;
    this.az = azimuth;
    this.from = this.to = [elevation, azimuth];
    this.hemi = (stage.scene.children.find((o) => (o as HemisphereLight).isHemisphereLight) as HemisphereLight | undefined) ?? null;
    this.base = {
      exposure: stage.exposure,
      sun: stage.sun.intensity,
      hemi: this.hemi?.intensity ?? 0,
      env: stage.scene.environmentIntensity,
      hemiSky: this.hemi?.color.clone() ?? new Color(),
      hemiGround: this.hemi?.groundColor.clone() ?? new Color(),
      sunColor: stage.sun.color.clone(),
      bounce: stage.groundBounce.clone(),
    };
  }

  /**
   * Move the sun to (elevation, azimuth) over `seconds` (0 = at once). Left out, the time
   * follows how far the sun goes: a small step takes about 4 seconds, night to morning about 10.
   */
  set(elevation: number, azimuth: number, seconds?: number): void {
    if (Math.abs(elevation - this.to[0]) < 0.01 && Math.abs(azimuth - this.to[1]) < 0.01) return;
    this.from = [this.elev, this.az];
    this.to = [elevation, azimuth];
    if (seconds === undefined) {
      const far = Math.abs(elevation - this.elev) + 0.3 * Math.abs(azimuth - this.az);
      seconds = MathUtils.clamp(4 + far * 0.12, 4, 10);
    }
    this.dur = Math.max(0.001, seconds);
    this.t = seconds <= 0 ? 1 : 0;
    if (seconds <= 0) this.apply(true);
  }

  /** The sun's height now, in degrees (below 0: before sunrise or after sunset). */
  get elevation(): number {
    return this.elev;
  }

  update(dt: number): void {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / this.dur);
    this.sinceEnv += dt;
    // The sun, the sky and the shadows move every frame. Rebuilding the reflections is the
    // costly part (about as much as drawing a whole frame), so it happens four times a second
    // (and once more at the end).
    this.apply(this.t >= 1 || this.sinceEnv > ENV_EVERY);
  }

  private apply(env: boolean): void {
    const k = this.t * this.t * (3 - 2 * this.t);
    this.elev = MathUtils.lerp(this.from[0], this.to[0], k);
    this.az = MathUtils.lerp(this.from[1], this.to[1], k);
    const s = this.stage;
    const b = this.base;
    const e = this.elev;
    // The sky shader goes black once the sun is 2.3° below the horizon, but the real sky
    // lights up long before sunrise: by Barkai the whole east is bright, up to Chevron
    // (Tamid 3:2). So the sky (and the soft light) see a twilight sun that rises earlier,
    // and the sun disc itself only shows once the real sun is up.
    const twilight = -3 + 7 * MathUtils.smoothstep(e, -11, -2);
    const skyE = Math.max(e, twilight);
    const day = MathUtils.smoothstep(skyE, -3, 14); // 0 at night, 1 by mid-morning
    const lit = MathUtils.smoothstep(e, -1, 9); // the sun's own light
    const warm = 1 - MathUtils.smoothstep(e, 2, 30); // low sun is orange
    // the exposure is still high at dawn, so the low sun is weaker or it would burn the walls white
    s.sun.intensity = b.sun * lit * MathUtils.lerp(0.5, 1, MathUtils.smoothstep(e, 3, 24));
    s.sun.color.copy(b.sunColor).lerp(new Color(0xff9a52), warm * 0.8);
    s.exposure = MathUtils.lerp(NIGHT_EXPOSURE, b.exposure, day);
    s.daytime = day;
    s.risen = MathUtils.smoothstep(e, -5, 3);
    if (this.hemi) {
      const fill = MathUtils.smoothstep(e, -3, 3) * (1 - MathUtils.smoothstep(e, 8, 32));
      this.hemi.intensity = b.hemi * day + 1.1 * (1 - day) + LOW_SUN_FILL * fill; // (at night: moonlight and torches)
      this.hemi.color.copy(new Color(0x8a9ccc)).lerp(b.hemiSky, day);
      this.hemi.groundColor.copy(new Color(0x5a4a38)).lerp(b.hemiGround, day);
    }
    s.aimSun(skyE, this.az, e > 0.5); // the sky and the shadows, every frame
    // Around sunrise and sunset the sky's glow by the sun lit every wall facing it plain white;
    // with less of it, the sun's own golden light is what shows.
    const glow = MathUtils.smoothstep(e, -6, 1) * (1 - MathUtils.smoothstep(e, 10, 26));
    s.scene.environmentIntensity = MathUtils.lerp(NIGHT_ENV, b.env, day) * (1 - 0.55 * glow);
    if (env) {
      this.sinceEnv = 0;
      s.groundBounce.copy(new Color(0x5a5a70)).lerp(b.bounce, day);
      s.updateEnvironment(); // the reflections
    }
  }
}
