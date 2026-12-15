import type { Label } from '../engine/interact';

/**
 * The quest log: every avodah in the simulator as a quest, and each quest as a
 * tree of steps. A step that can be played points at a step of the scenario
 * (its `id` in tamid.ts), so the morning Tamid, the Menorah and the Ketoret
 * share one set of rules: tending the lamps in the Menorah quest is the very
 * same step as in the whole Tamid, and finishing it checks it off in both.
 */

const L = (he: string, en: string): Label => ({ he, en });

export interface QuestNode {
  /** A scenario step id (playable) or, for groups and "coming soon" leaves, any unique id. */
  id: string;
  title: Label;
  /** Steps grouped under a heading. */
  children?: QuestNode[];
}

export interface Quest {
  id: string;
  icon: string;
  title: Label;
  blurb: Label;
  source?: Label;
  /** `scenario`: steps of the Tamid scenario; `hunt`: the treasure hunt; `soon`: planned, not playable yet. */
  kind: 'scenario' | 'hunt' | 'soon';
  tree: QuestNode[];
  /** Shown when the whole quest is played through. */
  done?: Label;
  doneSub?: Label;
}

const T = (id: string, he: string, en: string): QuestNode => ({ id, title: L(he, en) });
const G = (id: string, he: string, en: string, children: QuestNode[]): QuestNode => ({ id, title: L(he, en), children });

export const QUESTS: Quest[] = [
  {
    id: 'tamid',
    icon: '🌅',
    title: L('תמיד של שחר', 'The morning Tamid'),
    blurb: L(
      'בכל בוקר, עוד לפני הזריחה, מתחילה עבודת קרבן התמיד. אפשר לעבור את כל הסדר מההתחלה, או לבחור שלב אחד ולשחק רק אותו.',
      'Every morning, before sunrise, the service of the Tamid begins. Play it all from the start, or pick one step and play just that.',
    ),
    source: L('משנה תמיד; רמב"ם הלכות תמידין ומוספין', 'Mishnah Tamid; Rambam, Hilchot Temidin uMusafin'),
    kind: 'scenario',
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
    done: L('🎉 עבודת התמיד של הבוקר הושלמה! כל הכבוד!', '🎉 The morning Tamid is done! Well done!'),
    doneSub: L(
      'עכשיו מקריבים את מנחת החביתין של הכהן הגדול ואת הקרבנות של היום, ובערב עושים את התמיד של בין הערביים.',
      "Next come the Kohen Gadol's chavitin offering and the day's korbanot, and in the afternoon the Tamid is brought again.",
    ),
  },
  {
    id: 'menorah',
    icon: '🕎',
    title: L('הטבת הנרות', 'Tending the Menorah'),
    blurb: L(
      'בכל בוקר מנקים את המנורה ונותנים בה שמן ופתילות חדשים: חמישה נרות לפני זריקת הדם, ושניים אחריה. לוקחים את כוז השמן שליד המנורה.',
      'Every morning the Menorah is cleaned and given fresh oil and wicks: five lamps before the blood is thrown, and two after. Take the oil jug by the Menorah.',
    ),
    source: L('תמיד ג, ט; ו, א; רמב"ם תמידין ומוספין ג, יב', 'Tamid 3:9; 6:1; Rambam, Temidin uMusafin 3:12'),
    kind: 'scenario',
    tree: [T('neirot5', 'מזבח הזהב וחמישה נרות', 'The golden Mizbeach and five lamps'), T('neirot2', 'הטבת שני הנרות', 'The last two lamps')],
    done: L('🕎 כל שבעת הנרות מוטבים ודולקים!', '🕎 All seven lamps are clean, full and burning!'),
  },
  {
    id: 'ketoret',
    icon: '💨',
    title: L('הקטרת הקטורת', 'Offering the Ketoret'),
    blurb: L(
      'פייס מיוחד בוחר כהן שעוד לא הקטיר מעולם. הוא מביא גחלים במחתה מהמזבח החיצון, מפזר אותן על מזבח הזהב ונותן עליהן את הקטורת.',
      'A special payis picks a Kohen who has never offered it. He brings coals in the machta from the outer Mizbeach, spreads them on the golden Mizbeach and puts the ketoret on them.',
    ),
    source: L('תמיד ה, ב; ו, ב–ג', 'Tamid 5:2; 6:2–3'),
    kind: 'scenario',
    tree: [T('shema', 'קריאת שמע והפייס השלישי', 'Shema and the third payis'), T('ketoret', 'המגרפה והקטורת', 'The magrefah and the ketoret')],
    done: L('💨 הקטרתם קטורת! הענן מילא את ההיכל', '💨 You offered the ketoret! The cloud filled the Heichal'),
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
  {
    id: 'bein-haarbayim',
    icon: '🌇',
    title: L('תמיד של בין הערביים', 'The afternoon Tamid'),
    blurb: L(
      'אחר הצהריים מקריבים את הכבש השני. הפעם הקטורת והדלקת הנרות באות אחרי זריקת הדם ולפני הקטרת האיברים.',
      'In the afternoon the second lamb is offered. This time the ketoret and the lighting of the lamps come after the blood and before the parts go on the fire.',
    ),
    source: L('פסחים ה, א; יומא לג א', 'Pesachim 5:1; Yoma 33a'),
    kind: 'soon',
    tree: [
      T('ba-shechita', 'שחיטה וזריקת הדם', 'Shechita and the blood'),
      T('ba-ketoret', 'הקטרת הקטורת', 'The ketoret'),
      T('ba-hadlakah', 'הדלקת הנרות', 'Lighting the lamps'),
      T('ba-evarim', 'הקטרת האיברים', 'The parts onto the fire'),
      T('ba-nesachim', 'נסכים ושיר', 'The wine and the song'),
    ],
  },
  {
    id: 'korbanot',
    icon: '🐑',
    title: L('הקרבנות', 'The korbanot'),
    blurb: L('כל סוג קרבן והעבודה שלו: איפה שוחטים, איך זורקים את הדם, ומי אוכל ממנו.', 'Each kind of korban and its service: where it is slaughtered, how the blood is thrown, and who eats from it.'),
    source: L('זבחים ה', 'Zevachim 5'),
    kind: 'soon',
    tree: [
      T('k-olah', 'עולה', 'Olah'),
      T('k-chatat', 'חטאת', 'Chatat'),
      T('k-asham', 'אשם', 'Asham'),
      T('k-shelamim', 'שלמים', 'Shelamim'),
      T('k-todah', 'תודה', 'Todah'),
      T('k-minchah', 'מנחה', 'Minchah'),
    ],
  },
  {
    id: 'shabbat',
    icon: '🕯️',
    title: L('שבת: מוסף ולחם הפנים', 'Shabbat: Musaf and the Lechem HaPanim'),
    blurb: L(
      'בשבת מקריבים, אחרי התמיד, את מוסף השבת: שני כבשים. מחליפים את לחם הפנים על השולחן ומקטירים את הלבונה. המשמר הישן והמשמר החדש מתחלפים.',
      'On Shabbat, after the Tamid, comes the Musaf: two lambs. The Lechem HaPanim on the Shulchan is changed and its levonah offered. The old mishmar hands over to the new one.',
    ),
    source: L('במדבר כח, ט–י; מנחות יא, ז; סוכה נו ב', 'Bamidbar 28:9–10; Menachot 11:7; Sukkah 56b'),
    kind: 'soon',
    tree: [
      T('sh-tamid', 'תמיד של שחר', 'The morning Tamid'),
      T('sh-musaf', 'מוסף שבת: שני כבשים', 'Shabbat Musaf: two lambs'),
      T('sh-lechem', 'החלפת לחם הפנים', 'Changing the Lechem HaPanim'),
      T('sh-levonah', 'הקטרת הלבונה', 'Burning the levonah'),
      T('sh-shir', 'מזמור שיר ליום השבת', 'The Shabbat psalm'),
    ],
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
