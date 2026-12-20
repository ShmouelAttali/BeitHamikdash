import { PSALMS } from './psalms-data';
import type { Cue, Score, Syllable, VerseData, PsalmData } from './types';

/**
 * Composes the Shir shel Yom for one weekday from the words of its psalm.
 *
 * Nobody knows how the Levi'im's melodies sounded, so each day gets its own
 * made-up tune, built the way psalms have always been chanted: each verse is
 * sung in its two halves (cut where the te'amim cut it), mostly on one
 * reciting note, rising on the stressed syllables and closing with a cadence:
 * a half cadence in the middle of the verse and a full one at its end. Every
 * day has its own mode, speed and rhythm, so the seven songs sound different;
 * the same day always sounds the same, so children can learn it.
 *
 * The order follows Mishnah Tamid 7:3: two Kohanim blow tekiah–teruah–tekiah,
 * Ben Arza strikes the cymbal and the Levi'im begin. "When they reached a
 * pause, they blew, and the people bowed": here each psalm is sung in three
 * parts, with the trumpets and a bow after each.
 */

export interface DayStyle {
  /** Semitones of the mode's seven degrees. */
  mode: number[];
  /** MIDI note of the tonic, in the men's range. */
  tonic: number;
  /** Seconds per beat. */
  beat: number;
  /** Degree the verse is recited on, and the half-cadence degree. */
  recite: number;
  half: number;
  /** Beats for a stressed and an unstressed syllable. */
  stressed: number;
  plain: number;
  /** Chance of a two-note turn on a stressed syllable. */
  turn: number;
  name: { he: string; en: string };
  mood: { he: string; en: string };
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
/** The "Ahavah Rabbah" / freygish mode, with its lowered second and raised third. */
const FREYGISH = [0, 1, 4, 5, 7, 8, 10];

/** Sunday .. Shabbat. */
export const STYLES: DayStyle[] = [
  { mode: DORIAN, tonic: 50, beat: 0.3, recite: 4, half: 2, stressed: 2, plain: 1, turn: 0.35,
    name: { he: 'דוריה', en: 'Dorian' }, mood: { he: 'מלך הכבוד נכנס בשערים', en: 'the King of glory comes through the gates' } },
  { mode: IONIAN, tonic: 53, beat: 0.29, recite: 4, half: 4, stressed: 2, plain: 1, turn: 0.3,
    name: { he: 'מז׳ור', en: 'Major' }, mood: { he: 'שמחה על ירושלים והר ציון', en: 'joy over Yerushalayim and Mount Zion' } },
  { mode: AEOLIAN, tonic: 52, beat: 0.34, recite: 3, half: 2, stressed: 2, plain: 1, turn: 0.25,
    name: { he: 'מינור', en: 'Minor' }, mood: { he: 'רציני, כמו בית דין', en: 'serious, like a court of judges' } },
  { mode: FREYGISH, tonic: 52, beat: 0.32, recite: 4, half: 1, stressed: 2, plain: 1, turn: 0.45,
    name: { he: 'אהבה רבה', en: 'Ahavah Rabbah' }, mood: { he: 'קריאה לצדק', en: 'a cry for justice' } },
  { mode: MIXOLYDIAN, tonic: 55, beat: 0.23, recite: 4, half: 4, stressed: 1.5, plain: 1, turn: 0.2,
    name: { he: 'מיקסולידית', en: 'Mixolydian' }, mood: { he: 'הרנינו! מהיר ושמח', en: 'Harninu! quick and joyful' } },
  { mode: MIXOLYDIAN, tonic: 50, beat: 0.37, recite: 4, half: 4, stressed: 2, plain: 1, turn: 0.3,
    name: { he: 'מיקסולידית', en: 'Mixolydian' }, mood: { he: 'מלכותי ואיטי', en: 'slow and royal' } },
  { mode: IONIAN, tonic: 53, beat: 0.27, recite: 2, half: 4, stressed: 2, plain: 1, turn: 0.3,
    name: { he: 'מז׳ור', en: 'Major' }, mood: { he: 'שיר מנוחה, בקצב של שלוש', en: 'a song of rest, swinging in three' } },
];

/** Length of the Kohanim's tekiah–teruah–tekiah (see trumpetCall in ../music.ts). */
export const TRUMPET_CALL = 7;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** MIDI pitch of a scale degree (degree 7 is the octave; negative goes below the tonic). */
export function pitch(style: DayStyle, degree: number): number {
  const o = Math.floor(degree / 7);
  const d = ((degree % 7) + 7) % 7;
  return style.tonic + 12 * o + style.mode[d];
}

/** Split the verses into three nearly equal parts. */
export function splitSections(n: number, parts = 3): number[][] {
  const k = Math.min(parts, n);
  const out: number[][] = [];
  let at = 0;
  for (let i = 0; i < k; i++) {
    const size = Math.round((n - at) / (k - i));
    out.push(Array.from({ length: size }, (_, j) => at + j));
    at += size;
  }
  return out;
}

interface Sung {
  degree: number;
  beats: number;
  vowel: string;
  word: number;
  /** Pluck the kinnorot on this one. */
  accent: boolean;
}

/** The tune of one half-verse. */
function phraseTune(style: DayStyle, syl: Syllable[], final: boolean, lift: number, r: () => number): Sung[] {
  const R = style.recite + lift;
  const stresses = syl.map((s, i) => (s[2] ? i : -1)).filter((i) => i >= 0);
  const last = stresses[stresses.length - 1] ?? syl.length - 1;
  const before = stresses.length > 1 ? stresses[stresses.length - 2] : -1;
  // the high point of the phrase: one stressed syllable in its first half
  const peakPool = stresses.filter((i) => i < before);
  const peak = peakPool.length ? peakPool[Math.floor(r() * peakPool.length)] : -1;
  const out: Sung[] = [];
  syl.forEach(([vowel, short, stressed, word], i) => {
    let degree = R;
    let beats = short ? 0.5 : stressed ? style.stressed : style.plain;
    if (i === 0 && syl.length > 4) degree = R - 2; // intonation: rise into the reciting note
    else if (i === 1 && syl.length > 5 && !stressed) degree = R - 1;
    const prev = syl[i - 1];
    if (prev && prev[2] && prev[3] === word && !stressed && r() < 0.6) degree = R - 1; // fall after the stress
    if (i === peak) degree = R + 2;
    else if (stressed && i < before) degree = R + (r() < 0.6 ? 1 : 0);
    if (i === before) degree = final ? R - 1 : R + 1;
    if (i >= last) {
      // the cadence
      degree = final ? 0 : style.half;
      if (i > last) beats = style.plain * 1.5;
    }
    out.push({ degree, beats, vowel, word, accent: !!stressed || i === 0 });
  });
  // the stressed syllable of the cadence sings a falling turn onto its note
  const c = out[last];
  if (c) {
    const from = final ? 2 : style.half + 1;
    const turn: Sung[] = [
      { ...c, degree: from, beats: style.stressed * 0.75 },
      { ...c, degree: final ? 1 : style.half, beats: style.stressed * 0.5, accent: false },
      { ...c, degree: c.degree, beats: style.stressed * (final ? 1.5 : 1), accent: false },
    ];
    if (final || r() < 0.7) out.splice(last, 1, ...turn);
  }
  // little turns on stressed reciting notes, more in some modes
  for (let i = out.length - 2; i > 0; i--) {
    const s = out[i];
    if (s.accent && s.beats >= 1.5 && i < last - 1 && r() < style.turn) {
      out.splice(i, 1, { ...s, beats: s.beats / 2, degree: s.degree + 1 }, { ...s, beats: s.beats / 2, accent: false });
    }
  }
  // hold the last syllable
  const end = out[out.length - 1];
  end.beats += final ? 3 : 2;
  return out;
}

/** Compose a day's psalm in its style, or another song (opts.psalm, e.g. the Hallel) in that day's style. */
export function compose(day: number, opts: { chalil?: boolean; psalm?: PsalmData } = {}): Score {
  const style = STYLES[day];
  const data = opts.psalm ?? PSALMS[day];
  const r = rng(data.psalm * 7919);
  const B = style.beat;
  const sections = splitSections(data.verses.length);
  const score: Score = {
    day, psalm: data.psalm, duration: 0, sections,
    leviim: [], boys: [], kinor: [], nevel: [], chalil: [], cymbal: [], trumpets: [], cues: [],
  };
  const cue = (c: Cue) => score.cues.push(c);
  let t = 0.3;
  // "They blew tekiah, teruah, tekiah" (Tamid 7:3)
  score.trumpets.push(t);
  cue({ type: 'trumpets', t, section: -1 });
  t += TRUMPET_CALL + 0.8;

  sections.forEach((verses, si) => {
    // "Ben Arza struck the cymbal and the Levi'im began the song"
    score.cymbal.push(t);
    cue({ type: 'cymbal', t, section: si });
    cue({ type: 'section', t, section: si });
    t += 0.6;
    t = prelude(score, style, t, !!opts.chalil);
    verses.forEach((vi) => {
      cue({ type: 'verse', t, section: si, verse: vi });
      t = singVerse(score, style, data.verses[vi], vi, si, t, r, !!opts.chalil);
      // the kinnorot fill the breath between verses
      t = interlude(score, style, t, vi % 2 === 0, !!opts.chalil);
    });
    // "They reached a pause: they blew, and the people bowed"
    t += 0.4;
    score.trumpets.push(t);
    cue({ type: 'trumpets', t, section: si });
    cue({ type: 'bow', t: t + 2.2, section: si });
    t += TRUMPET_CALL + 1.6;
  });
  score.duration = t;
  cue({ type: 'end', t });
  score.cues.sort((a, b) => a.t - b.t);
  return score;

  function singVerse(sc: Score, st: DayStyle, v: VerseData, vi: number, si: number, start: number, rr: () => number, chalil: boolean): number {
    let at = start;
    let lastWord = -1;
    // the middle part rises a little; the last verse of the psalm is broader
    const lift = (si === 1 ? 1 : 0) + (vi % 2 === 1 ? 1 : 0);
    const lastVerse = vi === data.verses.length - 1;
    v.phrases.forEach((ph, pi) => {
      const final = pi === v.phrases.length - 1;
      const tune = phraseTune(st, ph, final, lift, rr);
      const slow = lastVerse && final ? 1.25 : 1;
      // the nevalim hold the ground under each half-verse
      const root = final ? 0 : pi === 0 ? 0 : 4;
      sc.nevel.push({ t: at, dur: 3, midi: pitch(st, root) - 12, vol: 0.5 });
      sc.nevel.push({ t: at + 0.02, dur: 3, midi: pitch(st, root + 4) - 12, vol: 0.32 });
      let beatCount = 0;
      tune.forEach((s) => {
        const dur = s.beats * B * slow;
        const midi = pitch(st, s.degree);
        const legato = dur;
        sc.leviim.push({ t: at, dur: legato, midi, vol: s.accent ? 1 : 0.85, vowel: s.vowel });
        // the boys join the second half of each verse
        if (final && v.phrases.length > 1) sc.boys.push({ t: at, dur: legato, midi: midi + 12, vol: 0.6, vowel: s.vowel });
        if (s.accent) {
          sc.kinor.push({ t: at, dur: 2.5, midi: midi + 12, vol: 0.55 });
          if (rr() < 0.4) sc.kinor.push({ t: at + 0.03, dur: 2.5, midi: pitch(st, s.degree + 2) + 12, vol: 0.3 });
        }
        // the chalil doubles the singers an octave up, note for note
        if (chalil) sc.chalil.push({ t: at, dur: dur * 0.97, midi: midi + 12, vol: s.accent ? 1 : 0.8 });
        if (s.word !== lastWord) {
          cue({ type: 'word', t: at, verse: vi, word: s.word });
          lastWord = s.word;
        }
        // a steady harp pulse every four beats on the long notes
        beatCount += s.beats;
        if (beatCount >= 4) {
          beatCount -= 4;
          sc.nevel.push({ t: at, dur: 2.5, midi: pitch(st, root) - 12, vol: 0.35 });
        }
        at += dur;
      });
      at += final ? 0 : B * 1.2; // a breath at the etnachta
    });
    return at;
  }
}

/** The kinnorot and nevalim set the mode before the Levi'im sing. */
function prelude(sc: Score, st: DayStyle, t: number, chalil: boolean): number {
  const B = st.beat;
  sc.nevel.push({ t, dur: 4, midi: pitch(st, 0) - 12, vol: 0.6 });
  sc.nevel.push({ t: t + 0.03, dur: 4, midi: pitch(st, 4) - 12, vol: 0.4 });
  const run = [0, 2, 4, 7, 4, 5, 4, 2, 1, 0];
  run.forEach((d, i) => sc.kinor.push({ t: t + i * B * 1.2, dur: 2.5, midi: pitch(st, d) + 12, vol: i === run.length - 1 ? 0.6 : 0.45 }));
  // on its days the chalil plays the opening run with the kinnorot
  if (chalil) run.forEach((d, i) => sc.chalil.push({ t: t + i * B * 1.2, dur: B * 1.15, midi: pitch(st, d) + 24, vol: 0.9 }));
  return t + run.length * B * 1.2 + B * 2;
}

function interlude(sc: Score, st: DayStyle, t: number, up: boolean, chalil: boolean): number {
  const B = st.beat;
  const run = up ? [0, 2, 4, 2] : [4, 3, 1, 0];
  run.forEach((d, i) => sc.kinor.push({ t: t + 0.2 + i * B, dur: 2, midi: pitch(st, d) + 12, vol: 0.35 }));
  if (chalil) run.forEach((d, i) => sc.chalil.push({ t: t + 0.2 + i * B, dur: B * 0.95, midi: pitch(st, d) + 24, vol: 0.8 }));
  return t + B * (run.length + 1.5);
}

/**
 * The 12 days a year the chalil played before the Mizbeach (Arachin 2:3): the
 * slaughter of the first and second Pesach, the first day of Pesach, Shavuot
 * and the eight days of Sukkot.
 */
export function isChalilDay(date = new Date()): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long' }).formatToParts(date);
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    if (month.startsWith('Nisan')) return d === 14 || d === 15;
    if (month.startsWith('Iyar')) return d === 14;
    if (month.startsWith('Sivan')) return d === 6;
    if (month.startsWith('Tishri')) return d >= 15 && d <= 22;
  } catch {
    /* no Hebrew calendar in this browser */
  }
  return false;
}
