import type { Label } from '../engine/interact';

export type Role = 'kohen' | 'kohenGadol' | 'levi' | 'yisrael';

export interface RoleInfo {
  id: Role;
  icon: string;
  name: Label;
  blurb: Label;
  /** What they wear, shown on the role badge. */
  garments: Label;
  /** Does the avodah (the service) with their own hands. */
  serves: boolean;
}

export const ROLES: RoleInfo[] = [
  {
    id: 'kohen',
    icon: '🔥',
    name: { he: 'כהן', en: 'Kohen' },
    blurb: { he: 'עושים את כל העבודה בעצמכם: מהדשן ועד הקטורת', en: 'Do the whole service yourself, from the ash to the ketoret' },
    garments: { he: '4 בגדי לבן: כתונת, מכנסיים, מצנפת ואבנט', en: '4 white garments: tunic, trousers, turban and sash' },
    serves: true,
  },
  {
    id: 'kohenGadol',
    icon: '👑',
    name: { he: 'כהן גדול', en: 'Kohen Gadol' },
    blurb: { he: 'כמו כהן, ועוד: הכהן הגדול מקריב חלק ראשון כשהוא רוצה (יומא א, ב)', en: 'Like a Kohen, and more: the Kohen Gadol offers the first part whenever he wishes (Yoma 1:2)' },
    garments: {
      he: '8 בגדי זהב: כתונת, מכנסיים, מצנפת, אבנט, מעיל, אפוד, חושן וציץ',
      en: '8 golden garments: tunic, trousers, turban, sash, robe, ephod, breastplate and tzitz',
    },
    serves: true,
  },
  {
    id: 'levi',
    icon: '🎵',
    name: { he: 'לוי', en: 'Levi' },
    blurb: { he: 'שומרים על השערים ופותחים אותם, ושרים את שיר של יום על הדוכן', en: 'Guard and open the gates, and sing the Shir shel Yom on the Duchan' },
    garments: { he: 'בגדים רגילים', en: 'Ordinary clothes' },
    serves: false,
  },
  {
    id: 'yisrael',
    icon: '🙏',
    name: { he: 'ישראל', en: 'Yisrael' },
    blurb: { he: 'עומדים עם אנשי המעמד בעזרת ישראל, רואים הכול ומשתחווים', en: 'Stand with the Ma\'amad in Ezrat Yisrael, watch everything and bow down' },
    garments: { he: 'בגדים רגילים', en: 'Ordinary clothes' },
    serves: false,
  },
];

export const role = (id: Role): RoleInfo => ROLES.find((r) => r.id === id)!;

/** Shir shel Yom for each day of the week (Tamid 7:4). Sunday is 0. */
export const SHIR_SHEL_YOM: { psalm: number; day: Label; first: Label }[] = [
  { psalm: 24, day: { he: 'יום ראשון', en: 'Sunday' }, first: { he: 'לה׳ הארץ ומלואה', en: 'The earth is Hashem’s, and all that is in it' } },
  { psalm: 48, day: { he: 'יום שני', en: 'Monday' }, first: { he: 'גדול ה׳ ומהולל מאד', en: 'Great is Hashem and much praised' } },
  { psalm: 82, day: { he: 'יום שלישי', en: 'Tuesday' }, first: { he: 'אלקים נצב בעדת אל', en: 'Hashem stands in the assembly of judges' } },
  { psalm: 94, day: { he: 'יום רביעי', en: 'Wednesday' }, first: { he: 'אל נקמות ה׳', en: 'Hashem is a G-d of justice' } },
  { psalm: 81, day: { he: 'יום חמישי', en: 'Thursday' }, first: { he: 'הרנינו לאלקים עוזנו', en: 'Sing joyfully to Hashem our strength' } },
  { psalm: 93, day: { he: 'יום שישי', en: 'Friday' }, first: { he: 'ה׳ מלך גאות לבש', en: 'Hashem reigns, He is robed in majesty' } },
  { psalm: 92, day: { he: 'שבת', en: 'Shabbat' }, first: { he: 'מזמור שיר ליום השבת', en: 'A psalm, a song for the Shabbat day' } },
];
