import {
  CanvasTexture,
  CylinderGeometry,
  Fog,
  Group,
  Light,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  type Object3D,
  type Ray,
  type XRTargetRaySpace,
} from 'three';
import type { Stage } from './stage';
import type { PlayerController } from './controls';
import type { Experience } from './experience';
import type { QualityTier } from './quality';
import { cinema } from './cinema';
import { handModel } from '../scenario/hands';
import { lang } from '../ui/i18n';
import { haptics } from './haptics';
import { TrumpetGame } from './trumpet-game';

/** One amah in metres: the world is built in amot, the headset measures in metres. */
const AMAH = 0.48;
const SNAP_TURN = Math.PI / 6; // 30°
const DEAD = 0.15;

const params = new URLSearchParams(location.search);

/** The page is open in a headset's own browser (Quest, Pico), where VR is the way to play. */
export const headsetBrowser = /OculusBrowser|Quest|Pico/i.test(navigator.userAgent);

interface Hand {
  ray: XRTargetRaySpace;
  source: XRInputSource | null;
  model: Group | null;
  /** Buttons held last frame (for presses). */
  was: boolean[];
}

/**
 * Playing in a VR headset (WebXR; made for the Meta Quest 3).
 *
 * The headset is a camera inside a "rig" that stands where the player is. The rig is scaled
 * so one metre of the player's real movement is one metre in the Mikdash (1 / 0.48 amot), and
 * its height puts the eyes at the same fixed eye level as on the screen, whether the player
 * sits or stands. The player's body (PlayerController) still does the walking, through the
 * same walls, steps and ledges: the left stick walks, real steps in the room walk too, and the
 * rig follows. The right stick turns in 30° steps.
 *
 * The game's own camera (stage.camera) keeps meaning "the player's eyes, in the world": each
 * frame it is set to the headset's pose, so sound, aiming, people looking at you etc. all work
 * as before. The picture itself is drawn from the rig's camera.
 *
 * The right controller points (a beam) at doors, vessels and steps of the avodah; the trigger
 * (or A) does what the label says (with a trumpet in hand the trigger blows it), B puts a held tool back. A held tool sits in the right hand.
 */
export class XRMode {
  readonly rig = new Group();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 1000);
  private hands: Hand[] = [];
  private beam: Mesh;
  private dot: Mesh;
  private label: Sprite;
  private labelCtx: CanvasRenderingContext2D;
  private labelTex: CanvasTexture;
  private labelText = '';
  private meter: Mesh;
  private meterCtx: CanvasRenderingContext2D;
  private meterTex: CanvasTexture;
  private headLocal = new Vector3();
  private headQuat = new Quaternion();
  private turnArmed = true;
  private shotVersion = -1;
  private savedTier: QualityTier | null = null;
  private scaled: { lights: Light[]; sprites: Sprite[]; at: number } = { lights: [], sprites: [], at: -1 };
  private saved: number[] = [];
  private frames = 0;
  private v = new Vector3();
  supported = false;
  /** Called when entering (true) or leaving (false) VR. */
  onChange?: (inVR: boolean) => void;

  constructor(private stage: Stage, private player: PlayerController, private life: Experience, private tier: () => QualityTier) {
    const r = stage.renderer;
    r.xr.enabled = true;
    // 'local': the origin is where the head was when VR began, so the eyes start at the
    // game's eye level whether the player sits or stands (the user asked for one fixed height).
    r.xr.setReferenceSpaceType('local');
    this.rig.name = 'vr-rig';
    this.rig.userData.collision = 'none';
    this.rig.visible = false;
    this.rig.add(this.camera);
    stage.scene.add(this.rig);

    for (let i = 0; i < 2; i++) {
      const hand: Hand = { ray: r.xr.getController(i), source: null, model: null, was: [] };
      hand.ray.addEventListener('connected', (e) => this.connect(hand, e.data as XRInputSource));
      hand.ray.addEventListener('disconnected', () => this.disconnect(hand));
      hand.ray.addEventListener('selectstart', () => {
        if (hand !== this.pointerHand()) return;
        if (TrumpetGame.current && this.player.enabled) TrumpetGame.current.press();
        else this.use();
      });
      hand.ray.addEventListener('selectend', () => {
        if (hand === this.pointerHand()) TrumpetGame.current?.release();
      });
      this.rig.add(hand.ray);
      this.hands.push(hand);
    }

    // the pointing beam (in the controller's own space, metres)
    const beamGeo = new CylinderGeometry(0.0015, 0.0015, 1, 6, 1, true);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, -0.5);
    this.beam = new Mesh(beamGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, fog: false, toneMapped: false, depthWrite: false }));
    this.dot = new Mesh(new SphereGeometry(0.008, 10, 8), new MeshBasicMaterial({ color: 0xffd36b, fog: false, toneMapped: false }));
    for (const m of [this.beam, this.dot]) {
      m.renderOrder = 998;
      m.userData.collision = 'none';
    }

    // what the trigger does now, floating by the thing being pointed at
    const lc = document.createElement('canvas');
    lc.width = 1024;
    lc.height = 160;
    this.labelCtx = lc.getContext('2d')!;
    this.labelTex = new CanvasTexture(lc);
    this.labelTex.colorSpace = SRGBColorSpace;
    this.label = new Sprite(new SpriteMaterial({ map: this.labelTex, depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: true }));
    this.label.renderOrder = 999;
    this.label.visible = false;
    this.label.userData.collision = 'none';
    stage.scene.add(this.label);

    // a small frame-rate meter on the left wrist (to measure the Quest's speed)
    const mc = document.createElement('canvas');
    mc.width = 512;
    mc.height = 128;
    this.meterCtx = mc.getContext('2d')!;
    this.meterTex = new CanvasTexture(mc);
    this.meterTex.colorSpace = SRGBColorSpace;
    this.meter = new Mesh(new PlaneGeometry(0.12, 0.03), new MeshBasicMaterial({ map: this.meterTex, transparent: true, fog: false, toneMapped: false, depthWrite: false }));
    this.meter.position.set(0, 0.04, 0.16);
    this.meter.rotation.x = -Math.PI / 3;
    this.meter.renderOrder = 997;

    r.xr.addEventListener('sessionstart', () => this.started());
    r.xr.addEventListener('sessionend', () => this.ended());
    stage.xrCamera = this.camera;
    stage.xrRender = (before) => this.compensate(before);

    void navigator.xr
      ?.isSessionSupported('immersive-vr')
      .then((ok) => {
        this.supported = ok;
        document.body.classList.toggle('xr-ok', ok);
      })
      .catch(() => {});
  }

  get presenting(): boolean {
    return this.stage.renderer.xr.isPresenting;
  }

  /** Start VR. Must be called from a click (the browser asks for one). */
  async enter(): Promise<void> {
    if (!navigator.xr || this.presenting) return;
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    const r = this.stage.renderer;
    // full resolution with the Quest's own fixed foveation (sharper in the middle of the view)
    r.xr.setFramebufferScaleFactor(Number(params.get('xrscale')) || 1);
    r.xr.setFoveation(Number(params.get('xrfov') ?? 1));
    await r.xr.setSession(session);
  }

  exit(): void {
    void this.stage.renderer.xr.getSession()?.end();
  }

  private started(): void {
    this.rig.visible = true;
    this.rig.scale.setScalar(1 / AMAH);
    // a lighter tier: both eyes are drawn one after the other (no multiview in WebGLRenderer)
    this.savedTier = this.tier();
    const tier = (params.get('xrtier') as QualityTier) || 'medium';
    this.stage.applyQuality(tier);
    this.camera.far = this.stage.quality.viewDistance * AMAH;
    this.life.interactions.aim = (ray) => this.aim(ray);
    const right = this.pointerHand();
    this.life.tools.anchor = right?.ray ?? null;
    haptics.pads = () => [this.pointerHand(), ...this.hands.filter((h) => h !== this.pointerHand())].map((h) => this.pad(h ?? undefined));
    this.player.poseJump = true; // face the way the player faced on the screen
    this.shotVersion = cinema.version;
    this.scaled.at = -1;
    this.onChange?.(true);
  }

  private ended(): void {
    this.rig.visible = false;
    this.label.visible = false;
    this.life.interactions.aim = null;
    this.life.tools.anchor = null;
    TrumpetGame.current?.release(true);
    haptics.pads = null;
    if (this.savedTier) this.stage.applyQuality(this.savedTier);
    this.savedTier = null;
    // back on the screen, the player keeps facing where the head faced
    this.player.setPose(this.player.position.x, this.player.position.z, (this.player.yawRadians * 180) / Math.PI, this.player.position.y);
    this.player.poseJump = false;
    this.stage.resize();
    this.onChange?.(false);
  }

  private connect(hand: Hand, source: XRInputSource): void {
    hand.source = source;
    hand.was = [];
    if (hand.model) hand.model.removeFromParent();
    hand.model = null;
    // tracked hands (no controller) draw nothing for now; controllers get the Kohen's hands
    if (!source.hand && (source.handedness === 'left' || source.handedness === 'right')) {
      const side = source.handedness === 'right' ? 1 : -1;
      const m = handModel(side, side === 1 ? 'point' : 'open', 0.35);
      m.scale.setScalar(AMAH); // hands.ts is in amot, the controller's space in metres
      // Along the pointing ray, so the right index finger points where the beam goes; the palm
      // turned toward the middle, as when holding the controller.
      m.rotation.z = -side * 0.9;
      m.position.set(0, -0.025, 0.11);
      hand.ray.add(m);
      hand.model = m;
      if (side === -1) hand.ray.add(this.meter);
    }
    this.placeBeam();
  }

  private disconnect(hand: Hand): void {
    if (hand === this.pointerHand()) TrumpetGame.current?.release(true); // the trigger can no longer be let go
    hand.source = null;
    hand.model?.removeFromParent();
    hand.model = null;
    if (this.meter.parent === hand.ray) this.meter.removeFromParent();
    this.placeBeam();
  }

  /** The hand that points: the right one if there is one. */
  private pointerHand(): Hand | null {
    const on = this.hands.filter((h) => h.source && h.source.targetRayMode === 'tracked-pointer');
    return on.find((h) => h.source!.handedness === 'right') ?? on[0] ?? null;
  }

  private placeBeam(): void {
    const h = this.pointerHand();
    this.beam.removeFromParent();
    this.dot.removeFromParent();
    if (!h) return;
    h.ray.add(this.beam, this.dot);
    if (this.presenting) this.life.tools.anchor = h.ray;
  }

  private aim(ray: Ray): boolean {
    const h = this.pointerHand();
    if (!h) return false;
    h.ray.updateMatrixWorld();
    ray.origin.setFromMatrixPosition(h.ray.matrixWorld);
    ray.direction.set(0, 0, -1).transformDirection(h.ray.matrixWorld);
    return true;
  }

  private use(): void {
    this.life.goOn();
    if (this.player.enabled) this.life.interactions.use();
  }

  /** The headset's pose inside the rig (metres), from this frame if the browser gave it. */
  private readHead(): void {
    const r = this.stage.renderer;
    const frame = r.xr.getFrame();
    const space = r.xr.getReferenceSpace();
    const pose = frame && space ? frame.getViewerPose(space) : null;
    if (pose) {
      const p = pose.transform.position;
      const o = pose.transform.orientation;
      this.headLocal.set(p.x, p.y, p.z);
      this.headQuat.set(o.x, o.y, o.z, o.w);
    } else {
      this.headLocal.copy(this.camera.position);
      this.headQuat.copy(this.camera.quaternion);
    }
  }

  /** Which way the head faces in the world (radians, like PlayerController's yaw). */
  private headYaw(): number {
    const f = this.v.set(0, 0, -1).applyQuaternion(this.headQuat).applyQuaternion(this.rig.quaternion);
    return Math.atan2(-f.x, -f.z);
  }

  private localYaw(): number {
    const f = this.v.set(0, 0, -1).applyQuaternion(this.headQuat);
    return Math.atan2(-f.x, -f.z);
  }

  private pad(h: Hand | undefined): Gamepad | null {
    return h?.source?.gamepad ?? null;
  }

  private byHand(side: XRHandedness): Hand | undefined {
    return this.hands.find((h) => h.source?.handedness === side);
  }

  /** A button pressed this frame (not held from before). */
  private pressed(h: Hand | undefined, i: number): boolean {
    const b = this.pad(h)?.buttons[i]?.pressed ?? false;
    if (!h) return false;
    const was = h.was[i] ?? false;
    h.was[i] = b;
    return b && !was;
  }

  /** Every frame in VR, instead of player.update: read the controllers and walk. */
  step(dt: number): void {
    this.readHead();
    if (this.player.poseJump) {
      // the game moved the player (start of a scenario, "take me there", a rescue): face its way
      this.player.poseJump = false;
      this.rig.rotation.y = this.player.yawRadians - this.localYaw();
      this.place();
    }
    const left = this.byHand('left');
    const right = this.byHand('right');
    const lp = this.pad(left);
    const rp = this.pad(right);
    // xr-standard: the thumbstick is axes 2, 3
    const stick = (p: Gamepad | null): [number, number] => (p ? [p.axes[2] ?? p.axes[0] ?? 0, p.axes[3] ?? p.axes[1] ?? 0] : [0, 0]);
    let [lx, ly] = stick(lp);
    if (Math.hypot(lx, ly) < DEAD) lx = ly = 0;
    const [rx] = stick(rp);

    // snap turn: one step per push of the right stick
    if (this.turnArmed && Math.abs(rx) > 0.6 && this.player.enabled) {
      this.turnArmed = false;
      this.rig.rotation.y -= Math.sign(rx) * SNAP_TURN;
      this.place();
    } else if (Math.abs(rx) < 0.3) this.turnArmed = true;

    if (this.pressed(right, 4)) this.use(); // A
    if (this.pressed(right, 5)) this.life.tools.putBack(); // B

    // where the head is now in the world vs. where the player stands: real steps in the room
    const head = this.v.copy(this.headLocal).applyMatrix4(this.rig.matrixWorld);
    const roomX = head.x - this.player.position.x;
    const roomZ = head.z - this.player.position.z;
    const run = !!(lp?.buttons[1]?.pressed || lp?.buttons[3]?.pressed); // left grip or stick click
    this.player.updateXR(dt, { fwd: -ly, side: lx, run, yaw: this.headYaw(), roomX, roomZ });
    this.place();
  }

  /** During a short scene (cinema.ts): stand the viewer at the shot's camera once per shot, no flying. */
  followShot(): void {
    this.readHead();
    if (cinema.version !== this.shotVersion) {
      this.shotVersion = cinema.version;
      const cam = this.stage.camera; // cinema just placed it
      const f = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion);
      this.rig.rotation.y = Math.atan2(-f.x, -f.z) - this.localYaw();
      this.rig.updateMatrix();
      const off = this.v.copy(this.headLocal).multiplyScalar(1 / AMAH).applyQuaternion(this.rig.quaternion);
      this.rig.position.set(cam.position.x - off.x, cam.position.y - off.y, cam.position.z - off.z);
      this.rig.updateMatrixWorld(true);
    }
    this.syncEyes();
  }

  /** Put the rig so the head is over the player's feet at the eye level. */
  private place(): void {
    this.rig.updateMatrix();
    const off = this.v.copy(this.headLocal).multiplyScalar(1 / AMAH).applyQuaternion(this.rig.quaternion);
    this.rig.position.set(this.player.position.x - off.x, this.player.eyeHeight, this.player.position.z - off.z);
    this.rig.updateMatrixWorld(true);
    this.syncEyes();
  }

  /** The game's camera = the headset, in the world. */
  private syncEyes(): void {
    const cam = this.stage.camera;
    cam.position.copy(this.headLocal).applyMatrix4(this.rig.matrixWorld);
    cam.quaternion.copy(this.rig.quaternion).multiply(this.headQuat);
    cam.updateMatrixWorld();
  }

  /** After the world updated: the beam, its label and the meter. */
  update(fps: number): void {
    const h = this.pointerHand();
    const it = this.life.interactions.current;
    const d = this.life.interactions.hitDistance;
    const metres = Number.isFinite(d) ? d * AMAH : 3;
    this.beam.scale.set(1, 1, metres);
    this.dot.position.set(0, 0, -metres);
    this.dot.visible = Number.isFinite(d);
    (this.beam.material as MeshBasicMaterial).color.setHex(it ? 0xffd36b : 0xffffff);
    const game = TrumpetGame.current;
    const text = !this.player.enabled ? '' : game ? game.line : it ? this.life.interactions.label(it)[lang()] : '';
    if (text !== this.labelText) this.drawLabel(text);
    this.label.visible = !!text && !!h;
    if (this.label.visible && h) {
      // by the thing (or in front of the hand for a held tool's own action), a little toward you
      const o = this.v.setFromMatrixPosition(h.ray.matrixWorld);
      const dir = new Vector3(0, 0, -1).transformDirection(h.ray.matrixWorld);
      const dist = Number.isFinite(d) ? Math.max(1.2, d - 0.6) : 2;
      this.label.position.copy(o).addScaledVector(dir, dist);
      this.label.position.y += 0.35 + dist * 0.05;
      const w = Math.min(4, Math.max(1.1, dist * 0.32));
      this.label.scale.set(w, (w * 160) / 1024, 1);
    }
    if (++this.frames % 30 === 0) this.drawMeter(fps);
  }

  private drawLabel(text: string): void {
    this.labelText = text;
    const c = this.labelCtx;
    const W = 1024;
    const H = 160;
    c.clearRect(0, 0, W, H);
    if (!text) return void (this.labelTex.needsUpdate = true);
    c.font = '600 64px "Segoe UI", Arial, sans-serif';
    c.direction = lang() === 'he' ? 'rtl' : 'ltr';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tw = Math.min(W - 40, c.measureText(text).width + 90);
    c.fillStyle = 'rgba(20, 16, 10, 0.78)';
    c.beginPath();
    c.roundRect((W - tw) / 2, 18, tw, H - 36, 50);
    c.fill();
    c.fillStyle = '#ffe9b8';
    c.fillText(text, W / 2, H / 2 + 3, W - 80);
    this.labelTex.needsUpdate = true;
  }

  private drawMeter(fps: number): void {
    const c = this.meterCtx;
    const info = this.stage.renderer.info.render;
    c.clearRect(0, 0, 512, 128);
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.beginPath();
    c.roundRect(0, 0, 512, 128, 28);
    c.fill();
    c.fillStyle = fps >= 70 ? '#9ef59e' : fps >= 55 ? '#ffe27a' : '#ff8f7a';
    c.font = 'bold 60px monospace';
    c.textBaseline = 'middle';
    c.fillText(`${fps.toFixed(0)} fps`, 24, 64);
    c.fillStyle = '#ddd';
    c.font = '30px monospace';
    c.fillText(`${info.calls} dc`, 300, 42);
    c.fillText(`${Math.round(info.triangles / 1000)}k tri`, 300, 88);
    this.meterTex.needsUpdate = true;
  }

  /**
   * The rig's scale makes the headset's view space metres, not amot: lights' falloff, fog and
   * sprite sizes are measured there, so for the drawing they get the same scale.
   */
  private compensate(before: boolean): void {
    const fog = this.stage.scene.fog as Fog | null;
    if (before) {
      const now = performance.now();
      if (now - this.scaled.at > 1000) this.collectScaled(now);
      const s = this.saved;
      s.length = 0;
      if (fog) {
        s.push(fog.near, fog.far);
        fog.near *= AMAH;
        fog.far *= AMAH;
      }
      for (const l of this.scaled.lights) {
        const pl = l as PointLight | SpotLight;
        s.push(pl.intensity, pl.distance);
        pl.intensity *= AMAH * AMAH; // inverse-square falloff over metres instead of amot
        pl.distance *= AMAH;
      }
      for (const sp of this.scaled.sprites) sp.scale.multiplyScalar(1 / AMAH);
    } else {
      const s = this.saved;
      let i = 0;
      if (fog) {
        fog.near = s[i++];
        fog.far = s[i++];
      }
      for (const l of this.scaled.lights) {
        const pl = l as PointLight | SpotLight;
        pl.intensity = s[i++];
        pl.distance = s[i++];
      }
      for (const sp of this.scaled.sprites) sp.scale.multiplyScalar(AMAH);
    }
  }

  private collectScaled(now: number): void {
    this.scaled.at = now;
    const lights: Light[] = [];
    const sprites: Sprite[] = [];
    this.stage.scene.traverse((o: Object3D) => {
      if ((o as PointLight).isPointLight || (o as SpotLight).isSpotLight) lights.push(o as Light);
      else if ((o as Sprite).isSprite) sprites.push(o as Sprite);
    });
    this.scaled.lights = lights;
    this.scaled.sprites = sprites;
  }
}
