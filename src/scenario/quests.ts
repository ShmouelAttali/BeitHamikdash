import type { Label } from '../engine/interact';

/**
 * The quest log: every avodah in the simulator as a quest, and each quest as a
 * tree of steps. A step that can be played points at a step of the scenario
 * (its `id` in tamid.ts or more-steps.ts). The Menorah and the Ketoret are only
 * done inside the service (Seder HaShachar, Bein HaArbayim), never on their own.
 */

const L = (he: string, en: string): Label => ({ he, en });

export interface QuestNode {
  /** A scenario step id (playable) or, for groups and "coming soon" leaves, any unique id. */
  id: string;
  title: Label;
  /** Steps grouped under a heading. */
  children?: QuestNode[];
}

/** Where the sun is: elevation and azimuth in degrees (azimuth 0 = north, 90 = east). */
export type SunAt = [elevation: number, azimuth: number];

export interface Quest {
  id: string;
  icon: string;
  title: Label;
  blurb: Label;
  source?: Label;
  /** `scenario`: steps of the scenario; `hunt`: the treasure hunt; `soon`: planned, not playable yet. */
  kind: 'scenario' | 'hunt' | 'soon';
  tree: QuestNode[];
  /** Shown when the whole quest is played through. */
  done?: Label;
  doneSub?: Label;
  /** Steps whose results make the world this quest starts in (default: the steps before it). */
  prior?: string[];
  /** Pick a role (Kohen, Kohen Gadol, Levi, Yisrael); otherwise a Kohen. */
  roles?: boolean;
  /** The sun while playing it, by step. */
  sun?: (stepId: string, pos: number, count: number) => SunAt;
}

const T = (id: string, he: string, en: string): QuestNode => ({ id, title: L(he, en) });
const G = (id: string, he: string, en: string, children: QuestNode[]): QuestNode => ({ id, title: L(he, en), children });

/** The sun when no quest is running: mid-morning, from the east-south-east. */
export const FREE_SUN: SunAt = [38, 110];

/**
 * Seder HaShachar starts in the dark, long before dawn (Tamid 1:2); the memuneh calls
 * "Barkai!" when the east lights up (Tamid 3:2), and the sun rises during the service.
 */
const DAWN: Record<string, number> = {
  payis1: -12, kiyor: -11, deshen: -10, maarachah: -9, payis2: -7, barkai: -4, lamb: -2, gates: -1,
  neirot5: 0, shechita: 1, neirot2: 2, evarim: 3, shema: 5, ketoret: 7, birkat: 9, haktarah: 11,
};

const MORNING = ['payis1', 'kiyor', 'deshen', 'maarachah', 'payis2', 'barkai', 'lamb', 'gates', 'neirot5', 'shechita', 'neirot2', 'evarim', 'shema', 'ketoret', 'birkat', 'haktarah'];

export const QUESTS: Quest[] = [
  {
    id: 'tamid',
    icon: '🌅',
    title: L('סדר השחר', 'Seder HaShachar'),
    blurb: L(
      'עוד לפני עלות השחר מתחילה עבודת הבוקר: מהדשן ועד הקטורת, הנרות ושיר של יום. אפשר לעבור את כל הסדר מההתחלה, או לבחור שלב אחד ולשחק רק אותו.',
      'The morning service begins long before dawn: from the ash to the ketoret, the lamps and the Shir shel Yom. Play it all from the start, or pick one step and play just that.',
    ),
    source: L('משנה תמיד; רמב"ם הלכות תמידין ומוספין', 'Mishnah Tamid; Rambam, Hilchot Temidin uMusafin'),
    kind: 'scenario',
    roles: true,
    sun: (id) => [DAWN[id] ?? 4, 105],
    tree: [
      G('dawn', 'לפני עלות השחר', 'Before dawn', [
        T('payis1', 'הפייס הראשון', 'The first payis'),
        T('kiyor', 'קידוש ידיים ורגליים', 'Washing at the Kiyor'),
        T('deshen', 'תרומת הדשן', 'Terumat hadeshen'),
        T('maarachah', 'סידור המערכה', 'Arranging the fire'),
      ]),
      G('lamb', 'הטלה והשערים', 'The lamb and the gates', [
        T('payis2', 'הפייס השני', 'The second payis'),
        T('barkai', 'ברקאי!', 'Barkai!'),
        T('lamb', 'הבאת הטלה', 'Bringing the lamb'),
        T('gates', 'פתיחת השערים', 'Opening the gates'),
      ]),
      G('blood', 'הנרות והדם', 'The lamps and the blood', [
        T('neirot5', 'מזבח הזהב וחמישה נרות', 'The golden Mizbeach and five lamps'),
        T('shechita', 'השחיטה וזריקת הדם', 'The shechita and the blood'),
        T('neirot2', 'הטבת שני הנרות', 'The last two lamps'),
        T('evarim', 'הולכת האיברים לכבש', 'Carrying the parts to the kevesh'),
      ]),
      G('end', 'קטורת, ברכה ושיר', 'Ketoret, blessing and song', [
        T('shema', 'קריאת שמע והפייס השלישי', 'Shema and the third payis'),
        T('ketoret', 'המגרפה והקטורת', 'The magrefah and the ketoret'),
        T('birkat', 'ברכת כהנים', 'Birkat Kohanim'),
        T('haktarah', 'הקטרה, נסכים ושיר', 'Onto the fire, the wine and the song'),
      ]),
    ],
    done: L('🎉 סדר השחר הושלם! כל הכבוד!', '🎉 Seder HaShachar is done! Well done!'),
    doneSub: L(
      'עכשיו מקריבים את מנחת החביתין של הכהן הגדול ואת הקרבנות של היום, ואחר הצהריים את סדר בין הערביים.',
      "Next come the Kohen Gadol's chavitin offering and the day's korbanot, and in the afternoon Seder Bein HaArbayim.",
    ),
  },
  {
    id: 'bein-haarbayim',
    icon: '🌇',
    title: L('סדר בין הערביים', 'Seder Bein HaArbayim'),
    blurb: L(
      'אחר הצהריים מקריבים את הכבש השני. הפעם הסדר שונה: אחרי זריקת הדם מקטירים קטורת ומדליקים את הנרות, ורק אז מעלים את האיברים על האש.',
      'In the afternoon the second lamb is offered. This time the order changes: after the blood come the ketoret and the lighting of the lamps, and only then do the parts go on the fire.',
    ),
    source: L('פסחים ה, א; יומא לג א', 'Pesachim 5:1; Yoma 33a'),
    kind: 'scenario',
    roles: true,
    prior: ['deshen', 'maarachah', 'gates'],
    // eight and a half hours into the day, the sun low in the south-west (Pesachim 5:1)
    sun: (_id, pos, count) => [32 - (pos / Math.max(1, count - 1)) * 12, 232],
    tree: [
      T('ba-kiyor', 'קידוש ידיים ורגליים', 'Washing at the Kiyor'),
      T('ba-lamb', 'הבאת הכבש השני', 'Bringing the second lamb'),
      T('ba-shechita', 'השחיטה וזריקת הדם', 'The shechita and the blood'),
      T('ba-ketoret', 'הקטרת קטורת של בין הערביים', 'The afternoon ketoret'),
      T('ba-neirot', 'הדלקת הנרות', 'Lighting the lamps'),
      T('ba-evarim', 'הולכת האיברים לכבש', 'Carrying the parts to the kevesh'),
      T('ba-haktarah', 'הקטרה, נסכים ושיר', 'Onto the fire, the wine and the song'),
    ],
    done: L('🌇 סדר בין הערביים הושלם! הנרות ידלקו כל הלילה', '🌇 Seder Bein HaArbayim is done! The lamps will burn all night'),
  },
  {
    id: 'shabbat',
    icon: '🕯️',
    title: L('ביום השבת', 'On Shabbat'),
    blurb: L(
      'בשבת, אחרי התמיד של שחר, מקריבים את מוסף השבת: שני כבשים. מחליפים את לחם הפנים שעל השולחן, מקטירים את הלבונה, והלויים שרים את "האזינו".',
      'On Shabbat, after the morning Tamid, comes the Musaf: two lambs. The Lechem HaPanim on the Shulchan is changed, its levonah is burnt, and the Levi\'im sing Haazinu.',
    ),
    source: L('במדבר כח, ט–י; מנחות יא, ז', 'Bamidbar 28:9–10; Menachot 11:7'),
    kind: 'scenario',
    roles: true,
    prior: MORNING.filter((x) => x !== 'ketoret'),
    sun: (_id, pos) => [16 + pos * 5, 118],
    tree: [
      T('sh-musaf', 'מוסף שבת: שני כבשים', 'Shabbat Musaf: two lambs'),
      T('sh-lechem', 'החלפת לחם הפנים', 'Changing the Lechem HaPanim'),
      T('sh-bazichin', 'הקטרת הבזיכים', 'Burning the levonah'),
      T('sh-shir', 'שירת האזינו במוסף', 'Haazinu at the Musaf'),
    ],
    done: L('🕯️ עבודת השבת הושלמה! שבת שלום', '🕯️ The Shabbat service is done! Shabbat shalom'),
  },
  {
    id: 'korbanot',
    icon: '🐑',
    title: L('קרבנות', 'Korbanot'),
    blurb: L(
      'לכל קרבן העבודה שלו: איפה שוחטים אותו, איך נותנים את הדם, מה עולה על המזבח ומי אוכל ממנו.',
      'Each korban has its own service: where it is slaughtered, how its blood is put on the Mizbeach, what goes on the fire and who eats from it.',
    ),
    source: L('זבחים ה; מנחות ה–ו', 'Zevachim 5; Menachot 5–6'),
    kind: 'scenario',
    prior: ['deshen', 'maarachah', 'gates'],
    sun: () => [52, 165],
    tree: [
      G('kodshei-kodashim', 'קדשי קדשים', 'Most holy offerings', [
        T('k-olah', 'עולה', 'An olah'),
        T('k-chatat', 'חטאת', 'A chatat'),
        T('k-chatat-pnimit', 'חטאת פנימית', 'An inner chatat'),
        T('k-asham', 'אשם', 'An asham'),
      ]),
      G('kodashim-kalim', 'קדשים קלים', 'Lighter offerings', [
        T('k-shelamim', 'שלמים', 'Shelamim'),
        T('k-todah', 'תודה', 'A todah'),
        T('k-bechor', 'בכור', 'A bechor'),
        T('k-maaser', 'מעשר בהמה', "Ma'aser behemah"),
      ]),
      G('of', 'קרבנות העוף', 'Bird offerings', [
        T('k-olat-haof', 'עולת העוף', 'A bird olah'),
        T('k-chatat-haof', 'חטאת העוף', 'A bird chatat'),
      ]),
      G('menachot', 'מנחות', 'Menachot', [T('k-minchah', 'מנחה', 'A minchah')]),
    ],
    done: L('🐑 הקרבתם את כל סוגי הקרבנות!', '🐑 You offered every kind of korban!'),
  },
  {
    id: 'pesach',
    icon: '🍷',
    title: L('חג הפסח', 'Pesach'),
    blurb: L(
      'ערב פסח במקדש: קרבן הפסח נשחט בשלוש כתות, הלויים קוראים את ההלל, והכהנים עומדים בשורות עם בזיכי כסף וזהב. בחג עצמו: מוסף, חגיגה ועומר.',
      "Erev Pesach in the Mikdash: the korban Pesach is slaughtered in three groups while the Levi'im sing Hallel, and the Kohanim stand in rows with silver and gold bowls. On the festival: the Musaf, the chagigah and the omer.",
    ),
    source: L('פסחים ה, ה–י; מנחות י', 'Pesachim 5:5–10; Menachot 10'),
    kind: 'soon',
    tree: [
      T('p-tamid', 'תמיד של ערב פסח', 'The Tamid on erev Pesach'),
      T('p-pesach', 'שחיטת הפסח בשלוש כתות', 'The Pesach in three groups'),
      T('p-hallel', 'הלל', 'Hallel'),
      T('p-musaf', 'מוסף החג', 'The festival Musaf'),
      T('p-omer', 'קצירת העומר והנפתו', 'Reaping and waving the omer'),
    ],
  },
  {
    id: 'hunt',
    icon: '🔍',
    title: L('חיפוש אוצרות', 'Treasure hunt'),
    blurb: L(
      'מצאו את כל הכלים בבית המקדש! התקרבו לכל אחד והביטו בו כדי לקבל חותמת.',
      'Find all the vessels in the Temple! Walk up to each one and look at it to collect its stamp.',
    ),
    kind: 'hunt',
    tree: [], // filled from the hunt's targets
  },
];

/** Every playable leaf of a quest, in order. */
export function leaves(q: Quest): QuestNode[] {
  const out: QuestNode[] = [];
  const walk = (ns: QuestNode[]) => ns.forEach((n) => (n.children ? walk(n.children) : out.push(n)));
  walk(q.tree);
  return out;
}

const KEY = 'quest-steps';

/** Which scenario steps have been played to the end (saved in the browser). */
export class QuestProgress {
  readonly done = new Set<string>(read());
  private listeners = new Set<() => void>();

  mark(stepId: string): void {
    if (this.done.has(stepId)) return;
    this.done.add(stepId);
    localStorage.setItem(KEY, JSON.stringify([...this.done]));
    this.changed();
  }

  /** Forget a quest's steps (they stay checked in other quests that share them only if played again). */
  clear(ids: string[]): void {
    for (const id of ids) this.done.delete(id);
    localStorage.setItem(KEY, JSON.stringify([...this.done]));
    this.changed();
  }

  subscribe(fn: () => void): void {
    this.listeners.add(fn);
  }

  changed(): void {
    for (const f of this.listeners) f();
  }
}

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
