import type { Object3D } from 'three';
import type { AudioEngine, PositionalSound } from './engine';
import { cymbal, noise, pluck } from './synth';
import { compose, isChalilDay, STYLES, TRUMPET_CALL } from './shir/compose';
import { HALLEL, PSALMS } from './shir/psalms-data';
import { RECORDINGS, type Recording } from './shir/recordings';
import type { Cue, Note, Score } from './shir/types';
import { Choir, chalilNote, hz } from './shir/voices';

export type { Cue, Score } from './shir/types';
export type ShirEvent =
  | Cue
  | { type: 'start' | 'stop' | 'loading'; t: number }
  /** The trumpets are about to sound (TRUMPET_LEAD seconds before their cue), for `seconds`. */
  | { type: 'raise'; t: number; seconds: number }
  /** Ben Arza's cymbals are about to meet (CYMBAL_LEAD seconds before their cue). */
  | { type: 'strike'; t: number };

/** Seconds the two Kohanim need to lift the trumpets to their lips before the sound. */
export const TRUMPET_LEAD = 0.7;
/** Seconds Ben Arza needs to open his arms before the cymbals meet. */
export const CYMBAL_LEAD = 0.5;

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
/** The Hallel is sung in Monday's style: major and joyful. */
const HALLEL_STYLE = 1;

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
  /** Time of the last trumpets cue the Kohanim were called for. */
  private raisedT = -1;
  /** Time of the last cymbal cue Ben Arza was called for. */
  private struckT = -1;
  private startAt = 0;
  private timer = 0;
  private playing = false;
  private listeners: ((c: ShirEvent) => void)[] = [];
  private dayOverride: number | null = null;
  /** Play the chalil: null follows the Hebrew calendar. */
  chalil: boolean | null = null;
  /**
   * Sing the Hallel instead of the Shir shel Yom: the Levi'im read it while the Pesach is
   * slaughtered, and the chalil plays before the Mizbeach (Pesachim 5:7; Arachin 2:3).
   */
  hallel = false;
  /** Play a day's real recording when it has one (shir/recordings.ts), instead of the composed tune. */
  useRecording = true;
  private recBuffers = new Map<string, Promise<AudioBuffer>>();
  private recSource: AudioBufferSourceNode | null = null;
  private endCymbal: AudioBufferSourceNode | null = null;
  private recBuffer: AudioBuffer | null = null;
  private cymbalGain: GainNode | null = null;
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

  /** Is the chalil heard in the song that is sung now? (Not over a recording.) */
  get pipesHeard(): boolean {
    return !!this.score?.chalil.length;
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

  /** Seconds into the recording file itself (after the cymbal's lead-in), or null if no recording plays. */
  get recordingTime(): number | null {
    return this.recSource ? this.elapsed - RECORDING_LEAD_IN : null;
  }

  /** Length of the recording playing now, in seconds (0 if none). */
  get recordingDuration(): number {
    return this.recSource && this.recBuffer ? this.recBuffer.duration : 0;
  }

  /**
   * Jump to `t` seconds into the recording playing now (back or forward).
   * Cues before that point are skipped, not replayed.
   */
  seekRecording(t: number): void {
    const buf = this.recBuffer;
    const sc = this.score;
    if (!this.recSource || !buf || !sc || !this.source) return;
    const c = this.audio.ctx;
    const to = Math.max(0, Math.min(buf.duration - 0.05, t));
    try {
      this.recSource.stop();
    } catch {
      /* already stopped */
    }
    try {
      this.endCymbal?.stop();
    } catch {
      /* not started */
    }
    const at = c.currentTime + 0.05;
    const b = c.createBufferSource();
    b.buffer = buf;
    b.connect(this.source.gain);
    b.start(at, to);
    this.recSource = b;
    this.startAt = at - (to + RECORDING_LEAD_IN);
    const now = to + RECORDING_LEAD_IN;
    this.cueI = sc.cues.findIndex((x) => x.t > now);
    this.raisedT = this.struckT = now;
    if (this.cueI < 0) this.cueI = sc.cues.length;
    const close = sc.cues.find((x) => x.type === 'cymbal' && x.section === END_CYMBAL);
    if (close && this.cymbalBuf && this.cymbalGain && close.t > now) {
      const cy2 = c.createBufferSource();
      cy2.buffer = this.cymbalBuf;
      cy2.connect(this.cymbalGain);
      cy2.start(this.startAt + close.t);
      this.endCymbal = cy2;
    }
  }

  /** Silence every other sound (wind, crowd, effects), for tapping along with a song. */
  soloAudio(): void {
    this.audio.ambient.gain.value = 0;
    this.audio.sfx.gain.value = 0;
  }

  /** Make sound possible (call from a click). */
  unlockAudio(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
  }

  /** Seconds into the song. */
  get elapsed(): number {
    return this.playing ? Math.max(0, this.audio.ctx.currentTime - this.startAt) : 0;
  }

  psalm(day = this.day) {
    return this.hallel ? HALLEL : PSALMS[day];
  }

  style(day = this.day) {
    return STYLES[this.hallel ? HALLEL_STYLE : day];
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

  /** `fromVerse`: a composed tune can begin at a later verse (its number in the psalm's data). */
  start(fromVerse = 0): void {
    if (this.playing) return;
    this.playing = true;
    this.audio.whenReady(() => {
      if (!this.playing) return;
      const rec = this.useRecording && !this.hallel ? RECORDINGS[this.day] : undefined;
      if (rec) {
        this.startRecording(rec);
        return;
      }
      const c = this.audio.ctx;
      const score = this.hallel ? compose(HALLEL_STYLE, { chalil: true, psalm: HALLEL }) : compose(this.day, { chalil: this.withChalil });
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
      const skip = fromVerse ? Math.max(0, score.cues.findIndex((q) => q.type === 'verse' && q.verse === fromVerse)) : 0;
      const skipT = skip ? score.cues[skip].t : 0;
      this.startAt = at - skipT; // tick() passes over the notes before it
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
      this.cymbalI = this.trumpetI = 0;
      this.cueI = skip;
      this.raisedT = this.struckT = skip ? skipT : -1;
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

  /**
   * Get the day's recording (if it has one) ready in the background, so the song starts at once.
   * Only that day's: each is 1.5-2 MB. Another day's is downloaded when it is played.
   */
  async preload(): Promise<void> {
    const rec = this.recording();
    if (!rec || !this.useRecording) return;
    try {
      await this.loadRecording(rec);
    } catch {
      /* it will be tried again when the song is played */
    }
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
        // Ben Arza strikes the cymbal, then the Levi'im begin (Tamid 7:3)
        const pre = RECORDING_LEAD_IN;
        const score = recordingScore(day, rec, buf.duration, pre);
        this.score = score;
        if (!this.cymbalBuf) {
          this.cymbalBuf = cymbal(c);
          this.breath = noise(c, 2, 'white', 9, 1);
        }
        const src = this.output(10);
        src.gain.gain.value = 0.9;
        this.source = src;
        const at = c.currentTime + CYMBAL_LEAD + 0.05;
        this.startAt = at;
        const b = c.createBufferSource();
        b.buffer = buf;
        b.connect(src.gain);
        b.start(at + pre);
        this.recSource = b;
        this.recBuffer = buf;
        const cg = c.createGain();
        cg.gain.value = 0.8;
        cg.connect(src.gain);
        this.cymbalGain = cg;
        const cy = c.createBufferSource();
        cy.buffer = this.cymbalBuf;
        cy.connect(cg);
        cy.start(at);
        // and once more when the song ends
        const close = score.cues.find((x) => x.type === 'cymbal' && x.section === END_CYMBAL);
        if (close) {
          const cy2 = c.createBufferSource();
          cy2.buffer = this.cymbalBuf;
          cy2.connect(cg);
          cy2.start(at + close.t);
          this.endCymbal = cy2;
        }
        this.choirs = [];
        this.queues = [];
        this.cymbalI = this.trumpetI = this.cueI = 0;
        this.raisedT = this.struckT = -1;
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
    try {
      this.endCymbal?.stop();
    } catch {
      /* not started */
    }
    this.endCymbal = null;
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
    const call = sc.cues.find((q) => q.type === 'trumpets' && q.t > this.raisedT);
    if (call && call.t - TRUMPET_LEAD <= now) {
      this.raisedT = call.t;
      // until the call ends, or the song goes on
      const next = sc.cues.find((q) => q.t > call.t && (q.type === 'cymbal' || q.type === 'section'));
      this.emit({ type: 'raise', t: now, seconds: Math.min(TRUMPET_CALL, (next?.t ?? Infinity) - call.t) });
    }
    // (over a recording only the first and the last are heard: see startRecording)
    const stroke = sc.cues.find((q) => q.type === 'cymbal' && q.t > this.struckT && (!sc.recording || q.t === 0 || q.section === END_CYMBAL));
    if (stroke && stroke.t - CYMBAL_LEAD <= now) {
      this.struckT = stroke.t;
      this.emit({ type: 'strike', t: now });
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
/** Seconds of Ben Arza's cymbal before a recording starts. */
export const RECORDING_LEAD_IN = 2.5;

/** `section` of the cymbal cue that closes a recorded song. */
export const END_CYMBAL = -2;

/** Cues for a recording that starts `lead` seconds after the cymbal. */
export function recordingScore(day: number, rec: Recording, fileDuration: number, lead = 0): Score {
  const sc = recordingCues(day, rec, fileDuration);
  for (const c of sc.cues) c.t += lead;
  sc.duration += lead;
  // the opening is the cymbal, not the recording's own intro
  sc.cues = sc.cues.filter((c) => !(c.type === 'trumpets' && c.section === -1));
  const first = sc.cues.find((c) => c.type === 'cymbal');
  if (first) first.t = 0;
  const sec = sc.cues.find((c) => c.type === 'section');
  if (sec) sec.t = 0;
  // the last cymbal closes the song: it sounds when the recording ends
  const cymbals = sc.cues.filter((c) => c.type === 'cymbal');
  const lastCymbal = cymbals.length > 1 ? cymbals[cymbals.length - 1] : null;
  const end = sc.cues.find((c) => c.type === 'end');
  if (lastCymbal && end) {
    lastCymbal.t = fileDuration + lead;
    (lastCymbal as { section: number }).section = END_CYMBAL;
    end.t = lastCymbal.t + 3.5;
    sc.duration = end.t;
  }
  sc.cues.sort((a, b) => a.t - b.t);
  return sc;
}

function recordingCues(day: number, rec: Recording, duration: number): Score {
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

let trumpetSample: AudioBuffer | null = null;
/** Use a recording (a seamless loop of a held note) for every trumpet blast. */
export function setTrumpetSample(b: AudioBuffer | null | undefined): void {
  trumpetSample = b ?? null;
}

let brassCurve: Float32Array | null = null;
/** A soft-clipping curve: gives the tone a brassy edge when played loud. */
function brass(): Float32Array {
  if (!brassCurve) {
    brassCurve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      brassCurve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2);
    }
  }
  return brassCurve;
}

/**
 * One blast on a silver trumpet (a natural trumpet: no valves), from `t` for
 * `dur` seconds. Returns the end time. What makes it sound like brass:
 *  - the lips "scoop" up to the note at the start,
 *  - a puff of breath at the attack,
 *  - brightness that grows with loudness (a filter that opens on the attack)
 *    and a soft-clipped, buzzy edge,
 *  - bell resonances around 1.2 and 2.6 kHz,
 *  - a slow vibrato on long notes.
 */
export function blast(c: BaseAudioContext, out: AudioNode, t: number, dur: number, freq = 293.66): number {
  const end = t + dur;
  const att = Math.min(0.06, dur * 0.35);
  const rel = Math.min(0.08, dur * 0.3);

  if (trumpetSample && trumpetSample.sampleRate) {
    // the recording: loop the held note for as long as the blast lasts
    const src = c.createBufferSource();
    src.buffer = trumpetSample;
    src.loop = true;
    src.playbackRate.setValueAtTime(0.97, t); // a little lip scoop into the note
    src.playbackRate.exponentialRampToValueAtTime(1, t + Math.min(0.06, dur * 0.4));
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.42, t + att);
    g.gain.setValueAtTime(0.42, Math.max(t + att, end - rel));
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(g).connect(out);
    src.start(t, Math.random() * Math.max(0, trumpetSample.duration - 1));
    src.stop(end + 0.05);
    return end;
  }

  // the tone
  const bright = c.createBiquadFilter();
  bright.type = 'lowpass';
  bright.Q.value = 0.9;
  bright.frequency.setValueAtTime(500, t);
  bright.frequency.exponentialRampToValueAtTime(4200, t + att);
  bright.frequency.setTargetAtTime(3000, t + att, 0.25);
  bright.frequency.setTargetAtTime(700, end - rel, 0.03);
  const drive = c.createGain();
  drive.gain.value = 1.6;
  const shaper = c.createWaveShaper();
  shaper.curve = brass() as Float32Array<ArrayBuffer>;
  const bell1 = c.createBiquadFilter();
  bell1.type = 'peaking';
  bell1.frequency.value = 1200;
  bell1.Q.value = 1.2;
  bell1.gain.value = 6;
  const bell2 = c.createBiquadFilter();
  bell2.type = 'peaking';
  bell2.frequency.value = 2600;
  bell2.Q.value = 1.5;
  bell2.gain.value = 4;
  const amp = c.createGain();
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(0.22, t + att * 0.6);
  amp.gain.setTargetAtTime(0.16, t + att, 0.12);
  amp.gain.setValueAtTime(0.16, end - rel);
  amp.gain.linearRampToValueAtTime(0, end);
  drive.connect(shaper).connect(bright).connect(bell1).connect(bell2).connect(amp).connect(out);

  const oscs: OscillatorNode[] = [];
  for (const [type, mult, level, det] of [
    ['sawtooth', 1, 0.6, -4],
    ['sawtooth', 1, 0.6, 5],
    ['square', 2, 0.12, 0],
  ] as const) {
    const o = c.createOscillator();
    o.type = type;
    const f = freq * mult;
    o.frequency.setValueAtTime(f * 0.93, t); // lip scoop up to the note
    o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.07, dur * 0.4));
    o.detune.value = det;
    const g = c.createGain();
    g.gain.value = level;
    o.connect(g).connect(drive);
    oscs.push(o);
  }
  if (dur > 0.8) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 5.3;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(9, t + 0.9); // vibrato grows in
    lfo.connect(lg);
    for (const o of oscs) lg.connect(o.detune);
    lfo.start(t);
    lfo.stop(end + 0.05);
  }
  for (const o of oscs) {
    o.start(t);
    o.stop(end + 0.05);
  }

  // the breath at the attack
  const nLen = Math.floor(c.sampleRate * 0.12);
  const nb = c.createBuffer(1, nLen, c.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nLen; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.03));
  const ns = c.createBufferSource();
  ns.buffer = nb;
  const nf = c.createBiquadFilter();
  nf.type = 'bandpass';
  nf.frequency.value = 1800;
  nf.Q.value = 0.8;
  const ng = c.createGain();
  ng.gain.value = 0.05;
  ns.connect(nf).connect(ng).connect(out);
  ns.start(t);
  return end;
}

/** Tekiah – teruah – tekiah on two silver trumpets, starting at time `t`. Returns the end time. */
export function trumpetCall(c: BaseAudioContext, out: AudioNode, t: number): number {
  let at = blast(c, out, t, 2.2); // tekiah
  at += 0.35;
  for (let i = 0; i < 9; i++) at = blast(c, out, at, 0.14) + 0.07; // teruah
  at += 0.3;
  return blast(c, out, at, 2.2); // tekiah
}
