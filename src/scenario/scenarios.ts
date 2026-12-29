import type { Label } from '../engine/interact';
import type { Role } from './roles';
import { COURSE } from '../contest/course';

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
  /** Played as a contest (src/contest): nothing shows the way, and it isn't saved. */
  contest?: boolean;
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

const sunOf = (id: string): SunAt | null => {
  if (id === 'lm-wake') return [-14, 95]; // long before dawn
  if (id in DAWN) return [DAWN[id], 105];
  if (id.startsWith('k-') || id === 'lm-korbanot') return [45, 160];
  if (id.startsWith('ba-')) return [30 - Math.max(0, BEIN.indexOf(id)) * 2, 232];
  if (id === 'lm-sleep') return [-6, 265]; // nightfall
  return null;
};

/**
 * Is the song of the Levi'im near? They are called to the Duchan by the magrefah, before the ketoret (Tamid 5:6),
 * and stay till after the nesech; in the steps of the ketoret itself (null) it is the magrefah that calls them. All erev Pesach they are there: they say the Hallel at each group (Pesachim 5:7).
 */
export const songNear = (scenario: string | null | undefined, step: string | undefined): boolean | null =>
  scenario && !!step && ['ketoret', 'z-ketoret', 'ba-ketoret', 'yk-ketoret1', 'yk-ketoret3'].includes(step) ? null : scenario === 'pesach' || (!!scenario && !!step && ['birkat', 'haktarah', 'z-haktarah', 'ba-neirot', 'ba-evarim', 'ba-haktarah', 'sh-shir', 'yk-neirot2', 'yk-haktarah', 'yk-musaf1', 'yk-tamid2', 'yk-haktarah2'].includes(step));

/** Yom Kippur in the Rambam's order (Avodat Yom HaKippurim 4:1–2): yom-kippur.ts. */
export const YOM_KIPPUR = [
  'yk-erev', 'yk-night',
  // golden garments
  'yk-t1', 'yk-shechita', 'yk-neirot', 'yk-ketoret1', 'yk-neirot2', 'yk-haktarah', 'yk-musaf1',
  // white
  'yk-t2', 'yk-vidui1', 'yk-goralot', 'yk-vidui2', 'yk-ketoret2', 'yk-dam-par', 'yk-dam-sair', 'yk-parochet', 'yk-hazahav', 'yk-azazel', 'yk-eimurim', 'yk-kriah',
  // golden
  'yk-t3', 'yk-musaf2', 'yk-tamid2', 'yk-haktarah2',
  // white
  'yk-t4', 'yk-hotzaah',
  // golden
  'yk-t5', 'yk-ketoret3', 'yk-neirot3',
  'yk-home',
];
/** The sky through the day: erev Yom Kippur at sunset, the night, then dawn to nightfall. */
const YK_SUN: Record<string, SunAt> = {
  'yk-erev': [6, 262], 'yk-night': [-20, 330],
  'yk-t1': [-4, 100], 'yk-shechita': [1, 102], 'yk-neirot': [3, 103], 'yk-ketoret1': [5, 104], 'yk-neirot2': [7, 106], 'yk-haktarah': [10, 108], 'yk-musaf1': [16, 112],
  'yk-t2': [24, 118], 'yk-vidui1': [28, 122], 'yk-goralot': [32, 127], 'yk-vidui2': [36, 132], 'yk-ketoret2': [40, 138], 'yk-dam-par': [44, 145],
  'yk-dam-sair': [47, 152], 'yk-parochet': [50, 160], 'yk-hazahav': [52, 168], 'yk-azazel': [53, 178], 'yk-eimurim': [53, 186], 'yk-kriah': [51, 195],
  'yk-t3': [48, 203], 'yk-musaf2': [44, 210], 'yk-tamid2': [34, 228], 'yk-haktarah2': [30, 233],
  'yk-t4': [24, 240], 'yk-hotzaah': [20, 244], 'yk-t5': [15, 249], 'yk-ketoret3': [11, 253], 'yk-neirot3': [7, 257], 'yk-home': [-3, 266],
};

/** Erev Pesach (pesach.ts): from just after midday to the end of the afternoon. */
export const PESACH = ['p-bechirah', 'p-tamid', 'p-kat', 'p-shechita', 'p-hafshatah', 'p-yetziah'];
const PESACH_SUN: Record<string, SunAt> = {
  'p-bechirah': [55, 200], 'p-tamid': [48, 215], 'p-kat': [40, 228], 'p-shechita': [36, 234], 'p-hafshatah': [30, 240], 'p-yetziah': [18, 250],
};

/** Beit Avtinas makes the ketoret (avtinas.ts), on the morning of an ordinary day. */
export const AVTINAS = ['av-megillah', 'av-tziporen', 'av-mishkal', 'av-shechikah', 'av-iruv', 'av-siyum'];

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
    steps: () => ['lm-wake', ...MORNING, 'lm-korbanot', ...BEIN, 'lm-sleep'],
    startAt: 'beit-hamoked',
    // the day chosen on its card (today, unless today is Shabbat)
    day: () => weekdayPick(),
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
      'השבת האחרונה של המשמר שלכם: עבודת הבוקר, ברכה למשמר הנכנס, מוסף שבת, שירת האזינו, החלפת לחם הפנים וחלוקתו בין המשמרות, ואז הביתה.',
      "Your mishmar's last Shabbat: the morning service, a blessing for the incoming mishmar, the Shabbat Musaf, the song of Haazinu, changing the Lechem HaPanim and sharing it between the mishmarot, and then home.",
    ),
    length: L('כ־40 דקות', 'About 40 minutes'),
    role: 'kohen',
    // the incoming mishmar is blessed in Lishkat HaGazit, right after Shema (Rambam Temidin uMusafin 6:4)
    steps: () => ['lm-wake', ...MORNING.flatMap((id) => (id === 'shema' ? [id, 'sh-bracha'] : [id])), 'sh-musaf', 'sh-shir', 'sh-lechem', 'sh-bazichin', 'lm-eat', 'sh-home'],
    startAt: 'beit-hamoked',
    day: () => 6,
    sun: (id) => {
      if (id === 'sh-bracha') return sunOf('shema') ?? FREE_SUN;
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
    steps: () => [...YOM_KIPPUR],
    startAt: 'lishkat-haeitz',
    day: () => new Date().getDay(),
    sun: (id) => YK_SUN[id] ?? FREE_SUN,
    done: L('🤍 גמר חתימה טובה! יצאתם בשלום מן הקודש', '🤍 May you be sealed for good! You came out of the Kodesh in peace'),
    doneSub: L(
      'עשיתם את כל עבודת יום הכיפורים: חמש טבילות, שלושה וידויים, הגורלות, הקטורת ודם הפר והשעיר לפני ולפנים, והשעיר המשתלח. ועכשיו, כמו הכהן הגדול, עושים יום טוב לאוהבים.',
      'You did the whole avodah of Yom Kippur: five immersions, three vidduyim, the lots, the ketoret and the blood of the par and the goat in the innermost place, and the goat sent away. And now, like the Kohen Gadol, a celebration with your friends.',
    ),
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
    length: L('כ־20 דקות', 'About 20 minutes'),
    role: 'yisrael',
    steps: () => [...PESACH],
    startAt: 'pesach-start',
    day: () => 2, // a weekday (erev Pesach on Shabbat goes otherwise: Rambam Korban Pesach 1:17)
    sun: (id) => PESACH_SUN[id] ?? FREE_SUN,
    done: L('🐑 חג שמח! הפסח בידיכם, ואתם בדרך הביתה', '🐑 Chag sameach! Your Pesach is in your hands, and you are on your way home'),
    doneSub: L(
      'בלילה, בירושלים, צולים את הפסח שלם על האש, ואוכלים אותו עם החבורה, עם מצות ומרורים: "ואכלו את הבשר בלילה הזה, צלי אש ומצות, על מרורים יאכלוהו".',
      'At night, in Yerushalayim, the Pesach is roasted whole over the fire and eaten with the chaburah, with matzot and maror: "They shall eat the meat on this night, roasted over fire, with matzot; with bitter herbs they shall eat it".',
    ),
  },
  {
    id: 'avtinas',
    icon: '🌿',
    title: L('בית אבטינס מכינים את הקטורת', 'Beit Avtinas makes the ketoret'),
    who: L('בן למשפחת אבטינס', 'One of the Avtinas family'),
    blurb: L(
      'מכינים את הקטורת לשנה שלמה: שוקלים אחד עשר סממנים במאזניים לפי מגילת הסממנים, שוחקים אותם במכתשת הנחושת, מערבים, ומגלים איך העשן עולה ישר כמו מקל.',
      'Make the ketoret for a whole year: weigh eleven spices in the balance by the megillah of the spices, grind them in the bronze mortar, mix them, and see how the smoke goes up straight as a stick.',
    ),
    length: L('כרבע שעה', 'About a quarter of an hour'),
    role: 'kohen',
    steps: () => [...AVTINAS],
    startAt: 'beit-avtinas',
    day: () => weekdayPick(),
    sun: () => [42, 140],
    done: L('🌿 הקטורת מוכנה לשנה שלמה', '🌿 The ketoret is ready for a whole year'),
    doneSub: L(
      'שקלתם אחד עשר סממנים, שלוש מאות שישים ושמונה מנה, ושחקתם ועירבתם אותם. בכל יום יעלה מהם מנה על מזבח הזהב, חצי בבוקר וחצי בין הערביים.',
      'You weighed eleven spices, three hundred and sixty-eight maneh, and ground and mixed them. Every day a maneh of them will go up on the golden Mizbeach, half in the morning and half in the afternoon.',
    ),
  },
];

/** "Kohanim Zerizim": the contest. It has its own place on the start screen, not a card among the scenarios. */
export const ZRIZIM: Scenario = {
  id: 'zrizim',
  icon: '⏱️',
  title: L('כהנים זריזים', 'Kohanim Zerizim'),
  who: L('כהן שזכה בעבודת הבוקר', 'A Kohen who won the morning avodah'),
  blurb: L(
    'עושים את העבודה לבד, בלי הדרכה. מקבלים נקודות בעיקר על דיוק, ובונוס על זריזות. על הכבש לא רצים!',
    'Do the avodah on your own, with nobody to show you. Points are mostly for doing it right, with a bonus for speed. No running on the kevesh!',
  ),
  length: L('עשרה שלבים, כרבע שעה', 'Ten steps, about a quarter of an hour'),
  role: 'kohen',
  steps: () => [...COURSE],
  startAt: 'lishkat-hagazit',
  sun: (id) => sunOf(id.replace(/^z-/, '')) ?? FREE_SUN,
  done: L('', ''),
  contest: true,
};

export const scenario = (id: string): Scenario | undefined => (id === ZRIZIM.id ? ZRIZIM : SCENARIOS.find((s) => s.id === id));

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

/** The weekday scenario's day (0 Sunday .. 5 Friday), chosen on its card; at first today, or Sunday on Shabbat. */
export function weekdayPick(): number {
  const v = Number(localStorage.getItem('weekday-day'));
  if (localStorage.getItem('weekday-day') !== null && v >= 0 && v <= 5) return v;
  const d = new Date().getDay();
  return d === 6 ? 0 : d;
}
export function setWeekdayPick(d: number): void {
  localStorage.setItem('weekday-day', String(Math.max(0, Math.min(5, d))));
}
