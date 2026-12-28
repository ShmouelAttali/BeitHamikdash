import { MathUtils, Object3D, type Vector3 } from 'three';
import type { AudioEngine, PositionalSound } from '../engine/audio/engine';
import type { Crowds } from './crowds';
import type { Crowd } from './people';

/**
 * The murmur of the people in the courts. Every voice comes from the mouth of one certain person: in
 * Ezrat Nashim two who stand together talk, one says a line and the other answers; a man on his own, and
 * the Ma'amad in Ezrat Yisrael, say Tehillim quietly. So it is stronger the nearer you come to
 * him, and with nobody near there is nothing. Only the nearest few are heard at once.
 *
 * The same words, or the same voice, are never heard from two places at once: that sounds like a choir
 * reciting. Whoever speaks keeps his voice, also for the words said in passing (passing.ts).
 * Recorded by scripts/build_murmurs.py, which has the words. ASSUMPTION: the talk, and the levels.
 */

/** By the look of the person, the voices he may have: those who begin a talk, and those who answer. */
const VOICES = {
  man: [['jonathan', 'david'], ['daniel', 'ethan']],
  old: [['daniel-old'], ['jonathan-old']],
  woman: [['noa', 'tamar'], ['shira', 'yael']],
} as const;

/** Talks for an ordinary day only: coming from afar yesterday, a todah, money (their numbers in build_murmurs.py). */
const WEEKDAY = { m: new Set([0, 10, 11]), w: new Set([3, 6]) };

/** How far one is heard (amot), and the levels, full up to REF from him. */
const FAR = 28;
const REF = 3;
const TALK = 0.3;
const PRAYER = 0.22;
/** How many are heard at once: talking pairs and men praying together. */
const MOST = { low: 3, high: 5, full: 6 };
/** The mouth, above the feet. */
const MOUTH = 3.2;
/** So many talks go by before one comes again, and so many recordings are kept ready. */
const RECENT = 8;
const KEEP = 48;

interface Speaker {
  key: string;
  voice: string;
  /** A little higher or lower than another with the same voice. */
  rate: number;
  mouth: Object3D;
}

interface Source {
  crowd: Crowd;
  x: number;
  y: number;
  z: number;
  who: Speaker[]; // one who prays, or two who talk
  kind: 'm' | 'w' | 't';
  /** The recordings of the talk (or verses) going on, the one to come, and when (audio clock). */
  lines: string[];
  at: number;
  next: number;
  /** Till when his sentence is heard. */
  until: number;
  loading: boolean;
  verse: number;
  sound: PositionalSound | null;
}

interface Index {
  men: number[];
  women: number[];
  tehillim: Record<string, number>;
}

export interface MurmurNow {
  /** The sun's elevation in degrees: before dawn the people have not come yet. */
  sun: number;
  /** An ordinary weekday (or no scenario at all). */
  weekday: boolean;
  /** Nobody chats now (the ketoret, Shema); Tehillim may go on. */
  noTalk: boolean;
  /** Someone says his words in passing: the others are softer, and he and his voice aren't heard twice. */
  passing: { who: string; voice: string } | null;
}

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

export class Murmurs {
  /** Who is heard now (for looking at it in the console). */
  readonly heard = new Set<Source>();
  private readonly sources = new Map<Crowd, Source[]>();
  private readonly voices = new Map<string, string>();
  private readonly bus: GainNode;
  private readonly ready: string[] = [];
  private readonly recent: string[] = [];
  private index: Index | null = null;
  private asked = false;
  private scan = 0;

  constructor(private audio: AudioEngine, out: GainNode, private crowds: Crowds, private low: boolean) {
    this.bus = audio.ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
    for (const c of [crowds.nashim, crowds.maamad]) this.sources.set(c, this.speakersOf(c));
  }

  /** The voice of someone who murmurs ('nashim:12'), if he does. */
  voiceOf(who: string): string | undefined {
    return this.voices.get(who);
  }

  update(dt: number, ear: Vector3, now: MurmurNow): void {
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.25;
      const day = MathUtils.smoothstep(now.sun, -8, 4);
      const level = (this.crowds.full ? Math.max(day, 0.7) : day) * (now.passing ? 0.45 : 1); // full courts even at night (Yoma 1:8)
      this.bus.gain.setTargetAtTime(level, this.audio.ctx.currentTime, 0.3);
      this.choose(ear, now, level > 0.01 && this.audio.isUnlocked && !this.crowds.bowing && !this.crowds.hushed);
    }
    const t = this.audio.ctx.currentTime;
    for (const s of this.heard) if (!s.loading && t >= s.next) this.speak(s, now, t);
  }

  /** The nearest are heard, no voice twice; whoever speaks ends his sentence, and goes on unless another is clearly nearer. */
  private choose(ear: Vector3, now: MurmurNow, on: boolean): void {
    const near: { s: Source; d: number }[] = [];
    const t = this.audio.ctx.currentTime;
    if (on) {
      const crowds = new Set([this.crowds.nashim, this.crowds.maamad, ...this.crowds.people]);
      for (const c of crowds) {
        if (!c.group.visible) continue;
        if (!this.sources.has(c)) this.sources.set(c, this.speakersOf(c)); // (the full courts, built later)
        for (const s of this.sources.get(c)!) {
          if (s.kind !== 't' && (now.noTalk || this.crowds.full)) continue;
          const d = Math.hypot(s.x - ear.x, s.z - ear.z, s.y + MOUTH - ear.y);
          if (d < FAR && Math.abs(s.y + MOUTH - ear.y) < 6) near.push({ s, d: !this.heard.has(s) ? d : t < s.until ? -1 : d - 2 });
        }
      }
      near.sort((a, b) => a.d - b.d);
    }
    const taken = new Set<string>(now.passing ? [now.passing.voice] : []);
    const chosen = new Set<Source>();
    const most = this.crowds.full && !this.low ? MOST.full : this.low ? MOST.low : MOST.high;
    for (const { s } of near) {
      if (chosen.size >= most) break;
      if (s.who.some((w) => taken.has(w.voice) || w.key === now.passing?.who)) continue;
      s.who.forEach((w) => taken.add(w.voice));
      chosen.add(s);
    }
    for (const s of this.heard) if (!chosen.has(s)) this.hush(s);
    for (const s of chosen) {
      if (this.heard.has(s)) continue;
      this.heard.add(s);
      s.next = this.audio.ctx.currentTime + 0.3 + Math.random() * 3; // not all at once
    }
  }

  private speak(s: Source, now: MurmurNow, t: number): void {
    s.sound = null;
    if (s.at >= s.lines.length) {
      this.begin(s, now);
      return;
    }
    const name = s.lines[s.at];
    const w = s.who[s.at % s.who.length];
    const buf = this.audio.buffer(name);
    s.at++;
    if (!buf) return; // didn't load: simply not said
    s.sound = this.audio.playAt(w.mouth, name, { volume: s.kind === 't' ? PRAYER : TALK, refDistance: REF, bus: this.bus, rate: w.rate });
    const last = s.at >= s.lines.length;
    const rest = last ? 3 + Math.random() * 6 : s.kind === 't' ? 0.7 + Math.random() * 1.5 : 0.25 + Math.random() * 0.6;
    s.until = t + buf.duration / w.rate;
    s.next = s.until + rest;
  }

  /** What he says next: a talk that hasn't been heard lately, or the next few verses of his psalm. */
  private begin(s: Source, now: MurmurNow): void {
    const ix = this.index;
    if (!ix) {
      this.loadIndex();
      s.next = this.audio.ctx.currentTime + 1;
      return;
    }
    if (s.kind === 't') {
      const v = s.who[0].voice;
      const n = ix.tehillim[v];
      s.lines = [0, 1, 2].map((k) => `t-${v}-${(s.verse + k) % n}`);
      s.verse = (s.verse + 3) % n;
    } else {
      const kind = s.kind;
      const id = (i: number) => `${kind}${String(i).padStart(2, '0')}`;
      const lengths = kind === 'm' ? ix.men : ix.women;
      const fits = lengths.map((_, i) => i).filter((i) => now.weekday || !WEEKDAY[kind].has(i));
      const mine = this.recent.filter((r) => r[0] === kind);
      // the women have fewer talks: what is going on now is always among the last few
      const fresh = fits.filter((i) => !mine.slice(-Math.min(RECENT, fits.length - 1)).includes(id(i)));
      const i = pick(fresh);
      this.recent.push(id(i));
      if (this.recent.length > 4 * RECENT) this.recent.shift();
      s.lines = Array.from({ length: lengths[i] }, (_, k) => `${id(i)}-${k}-${s.who[k % 2].voice}`);
    }
    s.at = 0;
    s.loading = true;
    void Promise.all(s.lines.map((n) => this.load(n))).then(() => (s.loading = false));
  }

  private hush(s: Source): void {
    this.heard.delete(s);
    s.lines = [];
    s.at = 0;
    s.until = 0;
    const sound = s.sound;
    s.sound = null;
    if (!sound) return;
    sound.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.15);
    window.setTimeout(() => sound.stop(), 800);
  }

  private loadIndex(): void {
    if (this.asked) return;
    this.asked = true;
    fetch(`${import.meta.env.BASE_URL}sounds/murmur/index.json`).then((r) => r.json()).then((x: Index) => (this.index = x)).catch(() => {});
  }

  /** Fetched when first needed; the ones not used for longest are let go. */
  private async load(name: string): Promise<void> {
    const i = this.ready.indexOf(name);
    if (i >= 0) this.ready.splice(i, 1);
    this.ready.push(name);
    if (this.ready.length > KEEP) this.audio.forget(this.ready.shift()!);
    if (!this.audio.buffer(name)) await this.audio.loadSample(name, `${import.meta.env.BASE_URL}sounds/murmur/${name}.mp3`).catch(() => {});
  }

  /** Who speaks in a crowd: in each group in Ezrat Nashim the first two who can talk with each other; else each man by himself. */
  private speakersOf(c: Crowd): Source[] {
    const tag = c === this.crowds.nashim ? 'nashim' : c === this.crowds.maamad ? 'maamad' : c.group.name || `full${this.sources.size}`;
    const kindOf = (i: number): keyof typeof VOICES | null => {
      const l = c.looks[i];
      return l === 'yisrael-boy' ? null : l === 'yisrael-woman' ? 'woman' : l === 'yisrael-old' ? 'old' : 'man';
    };
    const speaker = (i: number, side: number): Speaker => {
      const p = c.places[i];
      const all = VOICES[kindOf(i)!][side];
      const voice = all[Math.floor(i / 2) % all.length];
      const mouth = new Object3D();
      mouth.position.set(p.x, p.y + MOUTH * c.scales[i], p.z);
      const key = `${tag}:${i}`;
      this.voices.set(key, voice);
      return { key, voice, rate: 0.97 + ((i * 0.618) % 1) * 0.06, mouth };
    };
    const source = (who: Speaker[], kind: Source['kind'], i: number): Source => ({
      crowd: c, x: c.places[i].x, y: c.places[i].y, z: c.places[i].z, who, kind, lines: [], at: 0, next: 0, until: 0, loading: false, verse: i % 7, sound: null,
    });
    const out: Source[] = [];
    // those standing together come one after the other in the list
    const groups: number[][] = [];
    c.places.forEach((p, i) => {
      const q = c.places[i - 1];
      if (tag === 'nashim' && q && Math.hypot(p.x - q.x, p.z - q.z) < 3) groups[groups.length - 1].push(i);
      else groups.push([i]);
    });
    for (const g of groups) {
      const can = g.filter((i) => kindOf(i));
      if (!can.length) continue;
      const woman = kindOf(can[0]) === 'woman';
      const pair = can.filter((i) => (kindOf(i) === 'woman') === woman).slice(0, 2);
      if (pair.length === 2) out.push(source([speaker(pair[0], 0), speaker(pair[1], 1)], woman ? 'w' : 'm', pair[0]));
      // (a woman on her own prays like Channah: her voice is not heard, Shmuel I 1:13)
      else if (!woman) out.push(source([speaker(can[0], can[0] % 2)], 't', can[0]));
    }
    return out;
  }
}
