import type { Label } from '../engine/interact';
import type { Role } from './roles';

/**
 * The scenarios: each is one whole stretch of time in the Mikdash, played straight
 * through from its first step to its last (a step's id is a step in tamid.ts or
 * more-steps.ts). They replace the old quest log. The start screen lists them
 * (menu.ts) and a running one is saved, so it can be picked up again.
 */

const L = (he: string, en: string): Label => ({ he, en });

/** Where the sun is: elevation and azimuth in degrees (azimuth 0 = north, 90 = east). */
export type SunAt = [elevation: number, azimuth: number];

export interface Scenario {
  id: string;
  icon: string;
  title: Label;
  /** Who you are in it. */
  who: Label;
  blurb: Label;
  /** About how long it takes. */
  length: Label;
  role: Role;
  /** The steps, in order. Empty while it is still being built. */
  steps: () => string[];
  /** Steps whose results make the world it starts in (before its own first step). */
  prior?: string[];
  /** Where the player stands when it starts (a point name: src/world/*.points). */
  startAt?: string;
  /** The weekday whose Shir shel Yom the Levi'im sing (0 Sunday .. 6 Shabbat). */
  day?: () => number;
  sun: (stepId: string) => SunAt;
  done: Label;
  doneSub?: Label;
}

/** The sun before any scenario runs: mid-morning, from the east-south-east. */
export const FREE_SUN: SunAt = [38, 110];

/**
 * Seder HaShachar starts in the dark, long before dawn (Tamid 1:2); the memuneh calls
 * "Barkai!" when the east lights up (Tamid 3:2), and the sun rises during the service.
 */
const DAWN: Record<string, number> = {
  payis1: -12, kiyor: -11, deshen: -10, maarachah: -9, payis2: -7, barkai: -4, lamb: -2, gates: -1,
  neirot5: 0, shechita: 1, neirot2: 2, evarim: 3, shema: 5, ketoret: 7, birkat: 9, haktarah: 11,
};

export const MORNING = ['payis1', 'kiyor', 'deshen', 'maarachah', 'payis2', 'barkai', 'lamb', 'gates', 'neirot5', 'shechita', 'neirot2', 'evarim', 'shema', 'ketoret', 'birkat', 'haktarah'];
export const BEIN = ['ba-kiyor', 'ba-lamb', 'ba-shechita', 'ba-ketoret', 'ba-neirot', 'ba-evarim', 'ba-haktarah'];

/**
 * The korbanot of one person each (no korbanot of the tzibbur: the inner chatat is the
 * Kohen Gadol's or the Sanhedrin's). ASSUMPTION until the people who bring them are built:
 * three of them a day, picked at random when the scenario starts.
 */
const KORBANOT = ['k-olah', 'k-chatat', 'k-asham', 'k-shelamim', 'k-todah', 'k-bechor', 'k-maaser', 'k-olat-haof', 'k-chatat-haof', 'k-minchah'];
function threeKorbanot(): string[] {
  const pool = [...KORBANOT];
  return [0, 1, 2].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

const sunOf = (id: string): SunAt | null => {
  if (id === 'lm-wake') return [-14, 95]; // long before dawn
  if (id in DAWN) return [DAWN[id], 105];
  if (id.startsWith('k-')) return [40, 150];
  if (id.startsWith('ba-')) return [30 - Math.max(0, BEIN.indexOf(id)) * 2, 232];
  if (id === 'lm-sleep') return [-6, 265]; // nightfall
  return null;
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'weekday',
    icon: '🌅',
    title: L('כהן ביום רגיל', 'A Kohen on an ordinary day'),
    who: L('כהן', 'A Kohen'),
    blurb: L(
      'כהן מעיר אתכם בבית המוקד עוד לפני עלות השחר. טובלים, מפיסים, ועושים את כל סדר השחר. אחר כך מקריבים את הקרבנות שאנשים הביאו, ובסוף היום את סדר בין הערביים, והולכים לישון.',
      'A Kohen wakes you in Beit HaMoked long before dawn. Immerse, cast the lots and do all of Seder HaShachar. Then offer the korbanot people brought, and at the end of the day Seder Bein HaArbayim, and go to sleep.',
    ),
    length: L('כ־40 דקות', 'About 40 minutes'),
    role: 'kohen',
    steps: () => ['lm-wake', ...MORNING, ...threeKorbanot(), ...BEIN, 'lm-sleep'],
    startAt: 'beit-hamoked',
    // a weekday: today, unless today is Shabbat
    day: () => {
      const d = new Date().getDay();
      return d === 6 ? 0 : d;
    },
    sun: (id) => sunOf(id) ?? FREE_SUN,
    done: L('🌙 יום של עבודה במקדש הסתיים. לילה טוב!', '🌙 A day of service in the Mikdash is over. Good night!'),
    doneSub: L(
      'עשיתם את כל עבודת היום: מתרומת הדשן ועד הדלקת הנרות בערב. מחר בבוקר הממונה יבוא שוב.',
      'You did the whole day\'s avodah: from clearing the ashes to lighting the lamps in the evening. Tomorrow morning the memuneh will come again.',
    ),
  },
  {
    id: 'shabbat',
    icon: '🕯️',
    title: L('כהן בשבת', 'A Kohen on Shabbat'),
    who: L('כהן מהמשמר היוצא', 'A Kohen of the outgoing mishmar'),
    blurb: L(
      'השבת האחרונה של המשמר שלכם: עבודת הבוקר, מוסף שבת, שירת האזינו, החלפת לחם הפנים עם המשמר הנכנס, ואז הביתה.',
      "Your mishmar's last Shabbat: the morning service, the Shabbat Musaf, the song of Haazinu, changing the Lechem HaPanim with the incoming mishmar, and then home.",
    ),
    length: L('כ־40 דקות', 'About 40 minutes'),
    role: 'kohen',
    steps: () => ['lm-wake', ...MORNING, 'sh-musaf', 'sh-shir', 'sh-lechem', 'sh-bazichin', 'lm-eat', 'sh-home'],
    startAt: 'beit-hamoked',
    day: () => 6,
    sun: (id) => {
      if (id.startsWith('sh-') || id === 'lm-eat') return id === 'sh-home' ? [34, 225] : [50, 175];
      return sunOf(id) ?? FREE_SUN;
    },
    done: L('🕯️ שבת שלום! המשמר שלכם יצא הביתה', '🕯️ Shabbat shalom! Your mishmar has gone home'),
    doneSub: L(
      'המשמר הנכנס כבר עומד בצפון העזרה, ובערב הוא יעשה את תמיד של בין הערביים. בעוד כחצי שנה תחזרו לשבוע נוסף.',
      'The incoming mishmar stands on the north side of the Azara, and this afternoon it will offer the Tamid of Bein HaArbayim. In about half a year you will be back for another week.',
    ),
  },
  {
    id: 'yom-kippur',
    icon: '🤍',
    title: L('כהן גדול ביום הכיפורים', 'The Kohen Gadol on Yom Kippur'),
    who: L('הכהן הגדול', 'The Kohen Gadol'),
    blurb: L(
      'מערב יום הכיפורים ועד שהעם מלווה את הכהן הגדול לביתו: חמש טבילות, בגדי זהב ובגדי לבן, הגורלות, הכניסה לקודש הקודשים והשעיר המשתלח.',
      'From the eve of Yom Kippur until the people walk the Kohen Gadol home: five immersions, the golden and the white garments, the lots, entering the Kodesh HaKodashim, and the goat sent away.',
    ),
    length: L('כשעה', 'About an hour'),
    role: 'kohenGadol',
    steps: () => [],
    sun: () => FREE_SUN,
    done: L('', ''),
  },
  {
    id: 'pesach',
    icon: '🐑',
    title: L('ישראל מביא קרבן פסח', 'Bringing the korban Pesach'),
    who: L('ישראל, עם החבורה שלו', 'A Yisrael, with his chaburah'),
    blurb: L(
      'ערב פסח: בוחרים שה, נכנסים לעזרה בכת הראשונה, שוחטים בזמן שהלויים קוראים את ההלל, תולים ומפשיטים, ויוצאים לצלות את הפסח.',
      'Erev Pesach: choose a lamb, go into the Azara with the first group, slaughter it while the Levi\'im sing Hallel, hang it and flay it, and go out to roast the Pesach.',
    ),
    length: L('כ־30 דקות', 'About 30 minutes'),
    role: 'yisrael',
    steps: () => [],
    sun: () => FREE_SUN,
    done: L('', ''),
  },
];

export const scenario = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id);

/** A scenario that can be played already (the others are still being built). */
export const ready = (s: Scenario): boolean => s.steps().length > 0;

const SAVE = 'scenario-save';

/** Where a scenario was left: its id, the steps of this play (the korbanot are picked once), and the step. */
export interface Saved {
  id: string;
  steps: string[];
  step: string;
}

export function loadSaved(): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Saved | null;
    if (v && scenario(v.id) && Array.isArray(v.steps) && v.steps.includes(v.step)) return v;
  } catch {
    /* nothing saved */
  }
  return null;
}

export function save(v: Saved | null): void {
  if (v) localStorage.setItem(SAVE, JSON.stringify(v));
  else localStorage.removeItem(SAVE);
}
