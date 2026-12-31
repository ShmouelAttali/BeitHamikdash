import { Vector3, type Camera, type Object3D } from 'three';
import { fireLoop, footsteps, gateSound, magrefahSound, impulse, type StepSurface } from './synth';
import { ACTION_SOUNDS, actionSound } from './actions';

export type Space = 'open' | 'courtyard' | 'hall';

const SPACES: Record<Space, { wet: number; ir: 'yard' | 'hall'; muffle: number }> = {
  open: { wet: 0.06, ir: 'yard', muffle: 18000 },
  courtyard: { wet: 0.16, ir: 'yard', muffle: 18000 },
  hall: { wet: 0.45, ir: 'hall', muffle: 900 },
};

export interface PositionalSound {
  object: Object3D;
  panner: PannerNode;
  gain: GainNode;
  stop(): void;
}

const _p = new Vector3();
const _f = new Vector3();
const _u = new Vector3();

/**
 * All sound goes through here. Three buses (ambience, effects, music) feed a
 * master volume; effects and music also feed a reverb whose size follows the
 * space the player is in (open mount, courtyard, inside the Heichal).
 *
 * Browsers only allow sound after the user clicks, so call unlock() from the
 * start button.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly ambient: GainNode;
  readonly sfx: GainNode;
  readonly music: GainNode;
  /** Low-pass on the outdoor ambience, closed when indoors. */
  readonly ambientFilter: BiquadFilterNode;
  private reverbYard: ConvolverNode;
  private reverbHall: ConvolverNode;
  private wetYard: GainNode;
  private wetHall: GainNode;
  readonly reverbSend: GainNode;
  private steps = new Map<StepSurface, AudioBuffer[]>();
  private buffers = new Map<string, AudioBuffer>();
  private positional: PositionalSound[] = [];
  private muted: boolean;
  private volume = 0.8;
  private space: Space = 'open';
  private unlocked = false;
  private readyFns: (() => void)[] = [];

  constructor() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.muted = localStorage.getItem('sound') === 'off';
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);

    this.ambientFilter = c.createBiquadFilter();
    this.ambientFilter.type = 'lowpass';
    this.ambientFilter.frequency.value = 18000;
    this.ambient = c.createGain();
    this.ambient.connect(this.ambientFilter).connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = 0.9;
    this.music.connect(this.master);

    this.reverbSend = c.createGain();
    this.reverbYard = c.createConvolver();
    this.reverbHall = c.createConvolver();
    this.wetYard = c.createGain();
    this.wetHall = c.createGain();
    this.reverbSend.connect(this.reverbYard).connect(this.wetYard).connect(this.master);
    this.reverbSend.connect(this.reverbHall).connect(this.wetHall).connect(this.master);
    this.sfx.connect(this.reverbSend);
    this.music.connect(this.reverbSend);
    this.applySpace(0);
  }

  private paused = false;

  get isMuted(): boolean {
    return this.muted;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  /** The sounds still to be built (about a second of work in all). */
  private toBuild: (() => void)[] = [
    () => (this.reverbYard.buffer = impulse(this.ctx, 1.4, 3.2, 0.03)),
    () => (this.reverbHall.buffer = impulse(this.ctx, 3.8, 2.2, 0.04)),
    ...(['stone', 'marble', 'wood', 'dirt', 'metal'] as StepSurface[]).map((s) => () => void this.steps.set(s, footsteps(this.ctx, s, 8))),
    () => this.buffers.set('fire', fireLoop(this.ctx)),
    () => this.buffers.set('gate', gateSound(this.ctx, 6.5, true)), // 4 s swing + echo
    () => this.buffers.set('door', gateSound(this.ctx, 2, false)),
    () => this.buffers.set('magrefah', magrefahSound(this.ctx)),
    // a sound for each kind of action; the old generic 'chime' now plays the soft step sound
    ...ACTION_SOUNDS.map((k) => () => void this.buffers.set(k, actionSound(this.ctx, k))),
    () => this.buffers.set('chime', this.buffers.get('step')!),
  ];

  /** Build the sounds during loading, one at a time so the page stays alive. Needs no click. */
  async prepare(): Promise<void> {
    while (this.toBuild.length) {
      this.toBuild.shift()!();
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  /** Must be called from a click/tap handler. Builds the sounds that prepare() has not built yet. */
  unlock(): void {
    this.paused = false;
    void this.ctx.resume();
    if (this.unlocked) return;
    this.unlocked = true;
    for (const build of this.toBuild.splice(0)) build();
    this.readyFns.splice(0).forEach((fn) => fn());
  }

  /** Run `fn` once sound is unlocked (immediately if it already is). */
  whenReady(fn: () => void): void {
    if (this.unlocked) fn();
    else this.readyFns.push(fn);
  }

  /** Silence everything while a menu is open (or the tab is hidden); resume after. */
  setPaused(p: boolean): void {
    this.paused = p;
    if (p) void this.ctx.suspend();
    else if (this.unlocked) void this.ctx.resume();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    localStorage.setItem('sound', m ? 'off' : 'on');
    this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  setVolume(v: number): void {
    this.volume = v;
    if (!this.muted) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** Change the acoustics: 'open' Har HaBayit, a stone 'courtyard', or a big 'hall' (Heichal, Ulam). */
  setSpace(space: Space): void {
    if (space === this.space) return;
    this.space = space;
    this.applySpace(0.4);
  }

  private applySpace(time: number): void {
    const s = SPACES[this.space];
    const now = this.ctx.currentTime;
    const tc = Math.max(0.001, time / 3);
    this.wetYard.gain.setTargetAtTime(s.ir === 'yard' ? s.wet : 0, now, tc);
    this.wetHall.gain.setTargetAtTime(s.ir === 'hall' ? s.wet : 0, now, tc);
    this.ambientFilter.frequency.setTargetAtTime(s.muffle, now, tc);
  }

  /** Register a real recording under a name, to replace a generated sound. */
  async loadSample(name: string, url: string): Promise<void> {
    const data = await (await fetch(url)).arrayBuffer();
    this.buffers.set(name, await this.ctx.decodeAudioData(data));
  }

  /** A sound made elsewhere, under a name. */
  setBuffer(name: string, b: AudioBuffer): void {
    this.buffers.set(name, b);
  }

  /** Let a recording go, to free its memory. */
  forget(name: string): void {
    this.buffers.delete(name);
  }

  buffer(name: string): AudioBuffer | undefined {
    return this.buffers.get(name);
  }

  /** Softer and quieter = 0..1; footsteps are kept in the background so they don't nag. */
  footstepVolume = 0.5;
  private lastStep = -1;
  private stepSide = 1;

  /** One footstep on the given surface. Varies each time so it never sounds like a loop. */
  footstep(surface: StepSurface, running: boolean): void {
    if (!this.unlocked || this.footstepVolume <= 0) return;
    const set = this.steps.get(surface) ?? this.steps.get('stone')!;
    let i = Math.floor(Math.random() * set.length);
    if (i === this.lastStep) i = (i + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length;
    this.lastStep = i;
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = set[i];
    src.playbackRate.value = 0.88 + Math.random() * 0.16;
    // Take the edge off: a gentle low-pass that wanders a little from step to step.
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = (running ? 1800 : 1200) * (0.8 + Math.random() * 0.4);
    const g = c.createGain();
    g.gain.value = (running ? 0.09 : 0.05) * this.footstepVolume * 2 * (0.75 + Math.random() * 0.4);
    // Left foot, right foot: a slight alternating pan.
    this.stepSide = -this.stepSide;
    const pan = c.createStereoPanner();
    pan.pan.value = this.stepSide * 0.12;
    src.connect(lp).connect(g).connect(pan).connect(this.master);
    src.start();
  }

  /** Play a named buffer once, not positioned (UI sounds). */
  play(name: string, volume = 0.5): void {
    const b = this.buffers.get(name);
    if (!b || !this.unlocked) return;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.sfx);
    src.start();
  }

  private makePanner(refDistance: number, maxDistance: number): PannerNode {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.maxDistance = maxDistance;
    p.rolloffFactor = 1.1;
    return p;
  }

  /**
   * A sound that comes from an object in the world and follows it.
   * `loop` keeps it playing (a fire); otherwise it plays once (a gate).
   */
  playAt(object: Object3D, name: string, o: { loop?: boolean; volume?: number; refDistance?: number; bus?: GainNode; rate?: number } = {}): PositionalSound | null {
    const b = this.buffers.get(name);
    if (!b || !this.unlocked) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.loop = !!o.loop;
    src.playbackRate.value = o.rate ?? 1;
    if (o.loop) src.loopStart = 0;
    const gain = this.ctx.createGain();
    gain.gain.value = o.volume ?? 1;
    const panner = this.makePanner(o.refDistance ?? 4, 400);
    src.connect(gain).connect(panner).connect(o.bus ?? this.sfx);
    src.start(this.ctx.currentTime, o.loop ? Math.random() * b.duration : 0);
    const ps: PositionalSound = {
      object, panner, gain,
      stop: () => {
        try { src.stop(); } catch { /* already stopped */ }
        this.positional = this.positional.filter((p) => p !== ps); // (may be stopped already)
      },
    };
    if (!o.loop) src.onended = () => ps.stop();
    this.positional.push(ps);
    this.placePanner(ps);
    return ps;
  }

  /** A panner fed by your own nodes (used by the Levi'im music). */
  createSource(object: Object3D, refDistance = 6, bus?: GainNode): PositionalSound {
    const gain = this.ctx.createGain();
    const panner = this.makePanner(refDistance, 500);
    gain.connect(panner).connect(bus ?? this.music);
    const ps: PositionalSound = {
      object, panner, gain,
      stop: () => {
        gain.disconnect();
        this.positional = this.positional.filter((p) => p !== ps); // (may be stopped already)
      },
    };
    this.positional.push(ps);
    this.placePanner(ps);
    return ps;
  }

  private placePanner(ps: PositionalSound): void {
    ps.object.getWorldPosition(_p);
    const p = ps.panner;
    if (p.positionX) {
      const t = this.ctx.currentTime;
      p.positionX.setTargetAtTime(_p.x, t, 0.02);
      p.positionY.setTargetAtTime(_p.y, t, 0.02);
      p.positionZ.setTargetAtTime(_p.z, t, 0.02);
    } else {
      p.setPosition(_p.x, _p.y, _p.z);
    }
  }

  /** Call every frame with the camera, so 3D sound matches where you look. */
  update(camera: Camera): void {
    if (!this.unlocked) return;
    camera.getWorldPosition(_p);
    _f.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _u.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const l = this.ctx.listener;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(_p.x, t, 0.02);
      l.positionY.setTargetAtTime(_p.y, t, 0.02);
      l.positionZ.setTargetAtTime(_p.z, t, 0.02);
      l.forwardX.setTargetAtTime(_f.x, t, 0.02);
      l.forwardY.setTargetAtTime(_f.y, t, 0.02);
      l.forwardZ.setTargetAtTime(_f.z, t, 0.02);
      l.upX.setTargetAtTime(_u.x, t, 0.02);
      l.upY.setTargetAtTime(_u.y, t, 0.02);
      l.upZ.setTargetAtTime(_u.z, t, 0.02);
    } else {
      l.setPosition(_p.x, _p.y, _p.z);
      l.setOrientation(_f.x, _f.y, _f.z, _u.x, _u.y, _u.z);
    }
    for (const ps of this.positional) this.placePanner(ps);
  }
}
