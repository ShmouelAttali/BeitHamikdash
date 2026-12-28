import { Object3D, type Vector3 } from 'three';
import type { AudioEngine, PositionalSound } from '../engine/audio/engine';
import { BEIN, MORNING } from '../scenario/scenarios';
import type { Crowds } from './crowds';
import type { Crowd, Look } from './people';

/**
 * Words heard in passing: walk close by someone standing in the courts or in the Beit HaMoked, and now and
 * then he says a sentence to the one beside him. Over the murmur of the many (murmur.ts), from where
 * he stands. Recorded by scripts/build_passing_words.py, which has the words as they are said.
 *
 * Seldom, so it stays a surprise: at least GAP seconds apart, and none comes twice in a place before all
 * the others that fit there. Whoever has spoken keeps his voice. ASSUMPTION: the wording, and who says what where.
 */
type Who = 'man' | 'old' | 'boy' | 'woman';
type Where = 'nashim' | 'maamad' | 'moked';

/** Where the day stands: the step (its place in DAY), and whether it is Shabbat. */
export interface Moment {
  at: number;
  shabbat: boolean;
}

interface Words {
  /** The recording: public/sounds/words/<id>.mp3 */
  id: string;
  /** The voice it is recorded in: one person never has two. */
  voice: string;
  who: Who;
  where: Where;
  when?: (m: Moment) => boolean;
}

const DAY = ['lm-wake', ...MORNING, 'lm-korbanot', ...BEIN, 'lm-sleep'];
const step = (id: string) => DAY.indexOf(id);
/** Nobody chats here: the ketoret, when everyone withdraws (Tamid 6:3), the brachah of the Kohanim, and Shema. */
const SILENT = new Set(['shema', 'sh-bracha', 'ketoret', 'ba-ketoret', 'birkat']);

/** The moment for a step of a scenario, or null where nobody talks (the other scenarios are other days). */
export function momentOf(scenario: string | undefined, id: string | undefined): Moment | null {
  if (!id || (scenario !== 'weekday' && scenario !== 'shabbat') || SILENT.has(id)) return null;
  const i = step(id);
  return { at: i >= 0 ? i : step('lm-korbanot'), shabbat: scenario === 'shabbat' }; // (Musaf and after it)
}

/** A step at which nobody chats. */
export const isSilent = (id: string | undefined): boolean => !!id && SILENT.has(id);

const weekday = (m: Moment) => !m.shabbat;
const beforeLots = (m: Moment) => m.at <= step('payis2');

const WORDS: Words[] = [
  // --- Ezrat Nashim ---
  // "You came from the Galil? You must have walked for days!"
  { id: '01', voice: 'daniel', who: 'man', where: 'nashim', when: weekday },
  // "Soon ours will be offered too. No korban comes before the morning Tamid." (Pesachim 58b)
  { id: '02', voice: 'jonathan', who: 'man', where: 'nashim', when: (m) => !m.shabbat && m.at < step('lm-korbanot') },
  // "I checked the lamb again and again. There is no blemish in it." (Vayikra 22:21)
  { id: '03', voice: 'jonathan', who: 'man', where: 'nashim', when: (m) => !m.shabbat && m.at <= step('lm-korbanot') },
  // "We'll eat the shelamim today in Yerushalayim, the whole family together." (Zevachim 5:7)
  { id: '04', voice: 'daniel', who: 'man', where: 'nashim', when: (m) => !m.shabbat && m.at <= step('lm-korbanot') },
  // "Abba, are these Nikanor's doors? The ones saved from the sea?" (Yoma 38a)
  { id: '05', voice: 'boy', who: 'boy', where: 'nashim' },
  // "Look at the smoke. No wind overcomes it!" (Avot 5:5)
  { id: '06', voice: 'david', who: 'man', where: 'nashim', when: (m) => m.at > step('maarachah') },
  // "I was here at Simchat Beit HaShoevah. I never saw such joy in my life!" (Sukkah 5:1)
  { id: '07', voice: 'daniel-old', who: 'old', where: 'nashim' },
  // "Do you smell it? That's the ketoret! A bride in Yerushalayim needs no perfume." (Yoma 39b)
  { id: '08', voice: 'noa', who: 'woman', where: 'nashim', when: (m) => m.at > step('ketoret') },
  // "In which shofar does one put the money for the pairs of birds?" (Shekalim 6:5)
  { id: '09', voice: 'shira', who: 'woman', where: 'nashim', when: weekday },
  // "The great gate is heard as far as Yericho!" (Tamid 3:8)
  { id: '10', voice: 'jonathan', who: 'man', where: 'nashim', when: (m) => m.at >= step('gates') },
  // --- the Ma'amad, in Ezrat Yisrael ---
  // "How can a man's korban be offered, and he not stand by it? That's why we are here." (Ta'anit 4:2)
  { id: '11', voice: 'jonathan-old', who: 'old', where: 'maamad' },
  // "In our town they are now reading the account of Creation." (Ta'anit 4:2; not on Shabbat, 4:3)
  { id: '12', voice: 'david', who: 'man', where: 'maamad', when: weekday },
  // "When they blow, we all bow down." (Tamid 7:3)
  { id: '13', voice: 'daniel', who: 'man', where: 'maamad' },
  // "We stand crowded, and still everyone has room to bow down." (Avot 5:5)
  { id: '14', voice: 'ethan', who: 'man', where: 'maamad' },
  // --- the Kohanim in the Beit HaMoked, at night ---
  // "I have immersed already. Maybe today I'll win in the lot!" (Tamid 1:2)
  { id: '15', voice: 'jonathan', who: 'man', where: 'moked', when: beforeLots },
  // "Come, warm yourself by the fire." (Tamid 1:1)
  { id: '16', voice: 'daniel', who: 'man', where: 'moked' },
  // "I haven't won the ketoret yet, and they say it makes one rich." (Yoma 26a)
  { id: '17', voice: 'ethan', who: 'man', where: 'moked', when: beforeLots },
  // "Shh, the elders of the beit av are asleep." (Tamid 1:1)
  { id: '18', voice: 'daniel', who: 'man', where: 'moked', when: (m) => m.at <= step('payis1') || m.at === step('lm-sleep') },
];

/** How near one passes to hear someone (amot), and how far he may be before he is cut short. */
const NEAR = 7;
const FAR = 25;
/** Seconds from the end of one to the next, and up to this many more. */
const GAP = 30;
const MORE = 20;
const VOLUME = 0.8;
/** The mouth, above the feet. */
const MOUTH = 3.2;
/** The sun's height from which people are up and about in the courts (degrees), as the murmur. */
const MORNING_SUN = -4;

const whoIs = (l: Look): Who => (l === 'yisrael-woman' ? 'woman' : l === 'yisrael-boy' ? 'boy' : l === 'yisrael-old' || l === 'kohen-elder' ? 'old' : 'man');

export interface PassingNow {
  /** Null: nobody talks now. */
  moment: Moment | null;
  /** A line is read aloud, the Levi'im sing, a scene is shown: say nothing, and break off. */
  hush: boolean;
  sun: number;
}

export class PassingWords {
  /** What was said, and by whom (for looking at it in the console). */
  readonly said: { id: string; who: string }[] = [];
  private readonly at: { where: Where; crowd: Crowd }[];
  private readonly heard = new Set<string>();
  /** The voice of each one who has spoken. */
  private readonly voices = new Map<string, string>();
  private wait = 8; // a moment to look round first
  private scan = 0;
  private loading = false;
  private speaking: { sound: PositionalSound; left: number; who: string; voice: string } | null = null;

  /** @param voiceOf the voice someone has in the murmur already */
  constructor(private audio: AudioEngine, private crowds: Crowds, private voiceOf: (who: string) => string | undefined) {
    this.at = [
      { where: 'nashim', crowd: crowds.nashim },
      { where: 'maamad', crowd: crowds.maamad },
      { where: 'moked', crowd: crowds.moked },
    ];
  }

  /** Who is saying something now. */
  get now(): { who: string; voice: string } | null {
    return this.speaking;
  }

  update(dt: number, ear: Vector3, now: PassingNow): void {
    const quiet = !now.moment || now.hush || this.crowds.full || this.crowds.bowing;
    const s = this.speaking;
    if (s) {
      s.left -= dt;
      if (quiet || s.sound.object.position.distanceTo(ear) > FAR) this.breakOff();
      else if (s.left <= 0) this.speaking = null;
      return;
    }
    this.wait -= dt;
    this.scan -= dt;
    if (quiet || this.wait > 0 || this.scan > 0) return;
    this.scan = 0.25;
    this.load();
    for (const { where, crowd } of this.at) {
      if (where !== 'moked' && now.sun < MORNING_SUN) continue;
      if (this.speak(where, crowd, ear, now.moment!)) return;
    }
  }

  private speak(where: Where, crowd: Crowd, ear: Vector3, m: Moment): boolean {
    const near: { i: number; d: number }[] = [];
    crowd.places.forEach((p, i) => {
      const d = Math.hypot(p.x - ear.x, p.z - ear.z);
      if (d < NEAR && Math.abs(p.y + MOUTH - ear.y) < 2.5 && p.pose !== 'sleep') near.push({ i, d });
    });
    if (!near.length) return false;
    const canSay = (i: number, w: Words) => {
      const his = this.voices.get(`${where}:${i}`) ?? this.voiceOf(`${where}:${i}`);
      return w.who === whoIs(crowd.looks[i]) && crowd.places[i].pose !== 'sleep' && (!his || his === w.voice);
    };
    // what fits here and now, and someone here could say
    const fits = WORDS.filter((w) => w.where === where && (w.when?.(m) ?? true) && crowd.places.some((_, i) => canSay(i, w)));
    if (fits.every((w) => this.heard.has(w.id))) for (const w of fits) this.heard.delete(w.id);
    near.sort((a, b) => a.d - b.d);
    for (const { i } of near) {
      const key = `${where}:${i}`;
      const can = fits.filter((w) => !this.heard.has(w.id) && canSay(i, w));
      if (!can.length) continue;
      const w = can[Math.floor(Math.random() * can.length)];
      const p = crowd.places[i];
      const mouth = new Object3D();
      mouth.position.set(p.x, p.y + MOUTH * crowd.scales[i], p.z);
      // past the reverb, as all voices in the open
      const sound = this.audio.playAt(mouth, `words-${w.id}`, { volume: VOLUME, refDistance: 3, bus: this.audio.master });
      if (!sound) return false; // not loaded yet
      const left = this.audio.buffer(`words-${w.id}`)!.duration;
      this.speaking = { sound, left, who: key, voice: w.voice };
      this.wait = GAP + Math.random() * MORE;
      this.heard.add(w.id);
      this.voices.set(key, w.voice);
      this.said.push({ id: w.id, who: key });
      return true;
    }
    return false;
  }

  private breakOff(): void {
    const { sound } = this.speaking!;
    this.speaking = null;
    sound.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.12);
    window.setTimeout(() => sound.stop(), 700);
  }

  /** The recordings, one after the other, once they may be needed. One that doesn't load is simply not said. */
  private load(): void {
    if (this.loading) return;
    this.loading = true;
    void (async () => {
      for (const w of WORDS) await this.audio.loadSample(`words-${w.id}`, `${import.meta.env.BASE_URL}sounds/words/${w.id}.mp3`).catch(() => {});
    })();
  }
}
