import type { Object3D } from 'three';
import type { AudioEngine, PositionalSound } from './engine';
import { cymbal, noise, pluck } from './synth';
import { compose, isChalilDay, STYLES } from './shir/compose';
import { PSALMS } from './shir/psalms-data';
import { RECORDINGS, type Recording } from './shir/recordings';
import type { Cue, Note, Score } from './shir/types';
import { Choir, chalilNote, hz } from './shir/voices';

export type { Cue, Score } from './shir/types';
export type ShirEvent = Cue | { type: 'start' | 'stop' | 'loading'; t: number };

/**
 * The Shir shel Yom, sung by the Levi'im on the Duchan with the instruments
 * the Mishnah names (Arachin 2:3–6, Tamid 7:3–4): kinnorot (lyres), nevalim
 * (harps), Ben Arza's tziltzal (cymbal), the Kohanim's two silver chatzotzrot,
 * Levite boys adding sweetness from below the Duchan, and on the 12 days a
 * year it played, the chalil (pipe).
 *
 * Each weekday has its own psalm and its own tune, composed from the words of
 * the psalm (see shir/compose.ts). Nobody knows how the Levi'im really
 * sounded; this is a respectful guess. Swap in a recording with
 * AudioEngine.loadSample.
 */
export class LeviimMusic {
  private source: Pick<PositionalSound, 'gain' | 'stop'> | null = null;
  /** Hear the song at full volume wherever the player is (not only near the Duchan). */
  everywhere = false;
  private score: Score | null = null;
  private plucks = new Map<string, AudioBuffer>();
  private cymbalBuf: AudioBuffer | null = null;
  private breath: AudioBuffer | null = null;
  private choirs: { choir: Choir; notes: Note[]; i: number }[] = [];
  private queues: { notes: Note[]; i: number; play: (n: Note, t: number) => void }[] = [];
  private cymbalI = 0;
  private trumpetI = 0;
  private cueI = 0;
  private startAt = 0;
  private timer = 0;
  private playing = false;
  private listeners: ((c: ShirEvent) => void)[] = [];
  private dayOverride: number | null = null;
  /** Play the chalil: null follows the Hebrew calendar. */
  chalil: boolean | null = null;
  /** Play a day's real recording when it has one (shir/recordings.ts), instead of the composed tune. */
  useRecording = true;
  private recBuffers = new Map<string, Promise<AudioBuffer>>();
  private recSource: AudioBufferSourceNode | null = null;
  private loading = false;

  constructor(private audio: AudioEngine, private where: Object3D) {
    const q = new URLSearchParams(location.search);
    if (q.has('shir')) this.dayOverride = Math.max(0, Math.min(6, Number(q.get('shir')) || 0));
    if (q.has('chalil')) this.chalil = q.get('chalil') !== '0';
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** The weekday whose song plays (0 Sunday .. 6 Shabbat). */
  get day(): number {
    return this.dayOverride ?? new Date().getDay();
  }

  set day(d: number) {
    this.dayOverride = d;
    if (this.playing) {
      this.stop(true);
      this.start();
    }
  }

  get withChalil(): boolean {
    return this.chalil ?? isChalilDay();
  }

  /** The real recording for a day, if there is one. */
  recording(day = this.day): Recording | undefined {
    return RECORDINGS[day];
  }

  /** True while a recording is downloading. */
  get isLoading(): boolean {
    return this.loading;
  }

  /** Whether the song playing now is a recording. */
  get playingRecording(): boolean {
    return !!this.recSource;
  }

  get current(): Score | null {
    return this.score;
  }

  /** Seconds into the song. */
  get elapsed(): number {
    return this.playing ? Math.max(0, this.audio.ctx.currentTime - this.startAt) : 0;
  }

  psalm(day = this.day) {
    return PSALMS[day];
  }

  style(day = this.day) {
    return STYLES[day];
  }

  /** Hear about the song's progress: trumpets, verses, words, bows, end. Returns an unsubscribe function. */
  on(fn: (c: ShirEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /** Resolves at the next cue of this type, or when the music stops. */
  until(type: Cue['type']): Promise<boolean> {
    return new Promise((res) => {
      const off = this.on((c) => {
        if (c.type === type || c.type === 'stop') {
          off();
          res(c.type === type);
        }
      });
    });
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.audio.whenReady(() => {
      if (!this.playing) return;
      const rec = this.useRecording ? RECORDINGS[this.day] : undefined;
      if (rec) {
        this.startRecording(rec);
        return;
      }
      const c = this.audio.ctx;
      const score = compose(this.day, { chalil: this.withChalil });
      this.score = score;
      if (!this.cymbalBuf) {
        this.cymbalBuf = cymbal(c);
        this.breath = noise(c, 2, 'white', 9, 1);
      }
      for (const n of score.kinor) this.pluckBuf(n.midi, 'k');
      for (const n of score.nevel) this.pluckBuf(n.midi, 'n');
      const src = this.output(8);
      src.gain.gain.value = 0.5;
      this.source = src;
      const at = c.currentTime + 0.25;
      this.startAt = at;
      const sort = (a: Note[]) => [...a].sort((x, y) => x.t - y.t);
      const men = new Choir(c, src.gain, { voices: 6, formantScale: 1, level: 0.55, seed: score.psalm * 31 + 7 });
      const boys = new Choir(c, src.gain, { voices: 3, formantScale: 1.32, level: 0.28, seed: score.psalm * 17 + 3 });
      men.start(at);
      boys.start(at);
      this.choirs = [
        { choir: men, notes: score.leviim, i: 0 },
        { choir: boys, notes: score.boys, i: 0 },
      ];
      this.queues = [
        { notes: sort(score.kinor), i: 0, play: (n, t) => this.pluck(n, t, 'k') },
        { notes: sort(score.nevel), i: 0, play: (n, t) => this.pluck(n, t, 'n') },
        { notes: score.chalil, i: 0, play: (n, t) => this.breath && chalilNote(c, src.gain, n, t, this.breath) },
      ];
      this.cymbalI = this.trumpetI = this.cueI = 0;
      this.emit({ type: 'start', t: 0 });
      this.timer = window.setInterval(() => this.tick(), 50);
      this.tick();
    });
  }

  private output(refDistance: number): Pick<PositionalSound, 'gain' | 'stop'> {
    if (!this.everywhere) return this.audio.createSource(this.where, refDistance);
    const gain = this.audio.ctx.createGain();
    gain.connect(this.audio.music);
    return { gain, stop: () => gain.disconnect() };
  }

  private loadRecording(rec: Recording): Promise<AudioBuffer> {
    let p = this.recBuffers.get(rec.file);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}shir/${rec.file}`)
        .then((r) => {
          if (!r.ok) throw new Error(`${rec.file}: ${r.status}`);
          return r.arrayBuffer();
        })
        .then((b) => this.audio.ctx.decodeAudioData(b));
      p.catch(() => this.recBuffers.delete(rec.file));
      this.recBuffers.set(rec.file, p);
    }
    return p;
  }

  /** Play a day's real recording; the trumpets, bows and verses follow its timings. */
  private startRecording(rec: Recording): void {
    const day = this.day;
    this.loading = true;
    this.emit({ type: 'loading', t: 0 });
    this.loadRecording(rec).then(
      (buf) => {
        this.loading = false;
        if (!this.playing || this.day !== day) return;
        const c = this.audio.ctx;
        const score = recordingScore(day, rec, buf.duration);
        this.score = score;
        const src = this.output(10);
        src.gain.gain.value = 0.9;
        this.source = src;
        const at = c.currentTime + 0.15;
        this.startAt = at;
        const b = c.createBufferSource();
        b.buffer = buf;
        b.connect(src.gain);
        b.start(at);
        this.recSource = b;
        this.choirs = [];
        this.queues = [];
        this.cymbalI = this.trumpetI = this.cueI = 0;
        this.emit({ type: 'start', t: 0 });
        this.timer = window.setInterval(() => this.tick(), 50);
        this.tick();
      },
      (err) => {
        // no recording after all: sing the composed tune instead
        console.warn('Shir shel Yom recording failed, using the composed tune', err);
        this.loading = false;
        if (!this.playing || this.day !== day) return;
        this.playing = false;
        this.useRecording = false;
        this.start();
        this.useRecording = true;
      },
    );
  }

  stop(quiet = false): void {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    const c = this.audio.ctx;
    const s = this.source;
    if (s) {
      s.gain.gain.setTargetAtTime(0, c.currentTime, quiet ? 0.05 : 0.4);
      window.setTimeout(() => s.stop(), 2500);
    }
    for (const ch of this.choirs) ch.choir.stop(c.currentTime);
    try {
      this.recSource?.stop(c.currentTime + 2.5);
    } catch {
      /* not started yet */
    }
    this.recSource = null;
    this.loading = false;
    this.choirs = [];
    this.queues = [];
    this.source = null;
    this.emit({ type: 'stop', t: this.elapsed });
  }

  toggle(): void {
    if (this.playing) this.stop();
    else this.start();
  }

  private emit(c: ShirEvent): void {
    for (const fn of [...this.listeners]) fn(c);
  }

  private pluckBuf(midi: number, kind: 'k' | 'n'): AudioBuffer {
    const key = kind + midi;
    let b = this.plucks.get(key);
    if (!b) {
      b = kind === 'k' ? pluck(this.audio.ctx, hz(midi), 2.6, 0.62, midi) : pluck(this.audio.ctx, hz(midi), 4.2, 0.3, midi + 100);
      this.plucks.set(key, b);
    }
    return b;
  }

  private pluck(n: Note, t: number, kind: 'k' | 'n'): void {
    if (!this.source) return;
    const c = this.audio.ctx;
    const src = c.createBufferSource();
    src.buffer = this.pluckBuf(n.midi, kind);
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.003;
    const g = c.createGain();
    g.gain.value = n.vol * (kind === 'k' ? 0.8 : 0.5);
    src.connect(g).connect(this.source.gain);
    src.start(t);
  }

  private tick(): void {
    const sc = this.score;
    const src = this.source;
    if (!sc || !src || !this.playing) return;
    const c = this.audio.ctx;
    const now = c.currentTime - this.startAt;
    const ahead = now + 0.7;
    for (const ch of this.choirs) {
      while (ch.i < ch.notes.length && ch.notes[ch.i].t < ahead) {
        const n = ch.notes[ch.i];
        const next = ch.notes[ch.i + 1];
        if (n.t >= now - 0.05) ch.choir.sing(n, this.startAt + n.t, next ? this.startAt + next.t : null);
        ch.i++;
      }
    }
    for (const q of this.queues) {
      while (q.i < q.notes.length && q.notes[q.i].t < ahead) {
        const n = q.notes[q.i++];
        if (n.t >= now - 0.05) q.play(n, this.startAt + n.t);
      }
    }
    while (this.cymbalI < sc.cymbal.length && sc.cymbal[this.cymbalI] < ahead) {
      const t = sc.cymbal[this.cymbalI++];
      if (this.cymbalBuf && t >= now - 0.05) {
        const b = c.createBufferSource();
        b.buffer = this.cymbalBuf;
        const g = c.createGain();
        g.gain.value = 0.7;
        b.connect(g).connect(src.gain);
        b.start(this.startAt + t);
      }
    }
    while (this.trumpetI < sc.trumpets.length && sc.trumpets[this.trumpetI] < ahead) {
      const t = sc.trumpets[this.trumpetI++];
      if (t >= now - 0.05) trumpetCall(c, src.gain, this.startAt + t);
    }
    while (this.cueI < sc.cues.length && sc.cues[this.cueI].t <= now) {
      const cue = sc.cues[this.cueI++];
      this.emit(cue);
      if (cue.type === 'end') {
        this.stop();
        return;
      }
    }
  }
}

/**
 * The cues for a recording: each part opens with the cymbal, each verse lights
 * up when it starts, and between parts the trumpets blow and the people bow.
 * The recording has its own trumpets, so nothing extra is played over it.
 */
export function recordingScore(day: number, rec: Recording, duration: number): Score {
  const n = rec.verses.length;
  const ends = [...rec.parts, duration];
  const sections: number[][] = ends.map(() => []);
  const partOf = (t: number) => {
    const i = rec.parts.findIndex((e) => t < e);
    return i < 0 ? rec.parts.length : i;
  };
  rec.verses.forEach((t, v) => sections[partOf(t)].push(v));
  const cues: Cue[] = [{ type: 'trumpets', t: 0, section: -1 }];
  let prevEnd = 0;
  ends.forEach((end, si) => {
    const first = sections[si][0];
    if (first !== undefined) {
      const t = Math.max(prevEnd, rec.verses[first] - 1.5);
      cues.push({ type: 'cymbal', t, section: si }, { type: 'section', t, section: si });
    }
    const last = si === ends.length - 1;
    const at = last ? Math.max(0, duration - 3) : end;
    cues.push({ type: 'trumpets', t: at, section: si }, { type: 'bow', t: at + (last ? 0.5 : 2), section: si });
    prevEnd = end;
  });
  rec.verses.forEach((t, v) => cues.push({ type: 'verse', t, section: partOf(t), verse: v }));
  cues.push({ type: 'end', t: duration + 0.3 });
  cues.sort((a, b) => a.t - b.t);
  return {
    day, psalm: PSALMS[day].psalm, duration, sections,
    leviim: [], boys: [], kinor: [], nevel: [], chalil: [], cymbal: [], trumpets: [], cues,
    recording: true, synced: rec.synced && n === PSALMS[day].verses.length,
  };
}

/** One trumpet blast; returns the end time. Two silver trumpets, slightly out of tune with each other. */
export function blast(c: BaseAudioContext, out: AudioNode, t: number, dur: number): number {
  for (const detune of [-6, 7]) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(2600, t + Math.min(0.08, dur * 0.4));
    lp.frequency.setTargetAtTime(1700, t + 0.1, 0.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + Math.min(0.05, dur * 0.3));
    g.gain.setValueAtTime(0.16, t + dur - Math.min(0.08, dur * 0.3));
    g.gain.linearRampToValueAtTime(0, t + dur);
    lp.connect(g).connect(out);
    for (const mult of [1, 2.003]) {
      const o = c.createOscillator();
      o.type = mult === 1 ? 'sawtooth' : 'square';
      o.frequency.value = 293.66 * mult;
      o.detune.value = detune;
      // a little lip vibrato on long notes
      if (dur > 1) {
        const lfo = c.createOscillator();
        const lg = c.createGain();
        lfo.frequency.value = 5.2;
        lg.gain.value = 6;
        lfo.connect(lg).connect(o.detune);
        lfo.start(t + 0.4);
        lfo.stop(t + dur);
      }
      const og = c.createGain();
      og.gain.value = mult === 1 ? 1 : 0.25;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
  return t + dur;
}

/** Tekiah – teruah – tekiah on two silver trumpets, starting at time `t`. Returns the end time. */
export function trumpetCall(c: BaseAudioContext, out: AudioNode, t: number): number {
  let at = blast(c, out, t, 2.2); // tekiah
  at += 0.35;
  for (let i = 0; i < 9; i++) at = blast(c, out, at, 0.14) + 0.07; // teruah
  at += 0.3;
  return blast(c, out, at, 2.2); // tekiah
}
