import type { Lang } from './i18n';

export interface InfoEntry {
  name: Record<Lang, string>;
  text: Record<Lang, string>;
  source: string;
}

/** Short, kid-friendly descriptions of each item and place. */
export const ITEMS: Record<string, InfoEntry> = {
  mizbeach: {
    name: { he: 'המזבח החיצון', en: 'The Outer Mizbeach (Altar)' },
    text: {
      he: 'מזבח גדול של אבנים שלמות, 32 על 32 אמה. הכהנים עלו אליו בכבש מצד דרום, ועליו בערה אש תמיד. החוט האדום באמצע הגובה מסמן איפה זורקים את הדם למעלה ואיפה למטה.',
      en: 'A huge altar of whole stones, 32 by 32 amot. The kohanim walked up the ramp (kevesh) on its south side, and a fire burned on it all the time. The red line around its middle showed where blood was sprinkled above and where below.',
    },
    source: 'מידות ג, א-ג',
  },
  kiyor: {
    name: { he: 'הכיור', en: 'The Kiyor (Washing Basin)' },
    text: {
      he: 'כיור נחושת שבו הכהנים רחצו ידיים ורגליים לפני העבודה. בן קטין הכהן הגדול עשה לו שנים עשר ברזים, כדי ששנים עשר כהנים יוכלו להתקדש יחד.',
      en: 'A copper basin where the kohanim washed their hands and feet before serving. Ben Katin, a Kohen Gadol, gave it twelve spouts so twelve kohanim could wash at once.',
    },
    source: 'מידות ג, ו; יומא ג, י',
  },
  'beit-hamitbachayim': {
    name: { he: 'בית המטבחיים', en: 'The Slaughter Area' },
    text: {
      he: 'בצפון העזרה היו טבעות ברצפה להחזיק את הקורבנות, שולחנות שיש לשטוף עליהם את הבשר, ועמודים נמוכים עם ווים לתלות עליהם.',
      en: 'In the north of the Azara were rings in the floor to hold the animals, marble tables for washing the meat, and short pillars with hooks for hanging.',
    },
    source: 'מידות ג, ה',
  },
  menorah: {
    name: { he: 'המנורה', en: 'The Menorah' },
    text: {
      he: 'מנורת זהב עם שבעה קנים, גובהה שמונה עשר טפחים. הכהן הדליק אותה בכל ערב ומילא בה שמן זית טהור. היא עמדה בצד דרום של ההיכל.',
      en: 'A golden menorah with seven branches, eighteen tefachim tall. A kohen lit it every evening with pure olive oil. It stood on the south side of the Heichal.',
    },
    source: 'שמות כה; מנחות כח ע"ב',
  },
  shulchan: {
    name: { he: 'השולחן ולחם הפנים', en: 'The Shulchan and the Lechem HaPanim' },
    text: {
      he: 'על שולחן הזהב בצד צפון היו שתים עשרה חלות, בשני סדרים של שש. בכל שבת הניחו לחם חדש, ובנס הלחם הישן נשאר חם וטרי כאילו נאפה עכשיו.',
      en: 'On the golden table on the north side were twelve loaves, in two stacks of six. New bread was put out every Shabbat, and by a miracle the old bread stayed warm and fresh.',
    },
    source: 'ויקרא כד; מנחות יא, ד; חגיגה כו ע"ב',
  },
  'mizbeach-hazahav': {
    name: { he: 'מזבח הזהב (מזבח הקטורת)', en: 'The Golden Mizbeach (for Ketoret)' },
    text: {
      he: 'מזבח קטן מצופה זהב, אמה על אמה וגובהו שתי אמות. פעמיים ביום, בבוקר ובערב, הקטירו עליו קטורת של בשמים שריחה הגיע עד יריחו.',
      en: 'A small gold-covered altar, one amah square and two amot tall. Twice a day, morning and evening, ketoret (incense) was burned on it, and its smell reached all the way to Yericho.',
    },
    source: 'שמות ל; יומא לט ע"ב',
  },
  parochet: {
    name: { he: 'הפרוכת', en: 'The Parochet (Curtain)' },
    text: {
      he: 'בבית שני היו שתי פרוכות, ואמה ביניהן. הן היו ארוגות מתכלת, ארגמן, תולעת שני ושש. רק הכהן הגדול נכנס מאחוריהן, ורק ביום הכיפורים.',
      en: 'In the Second Temple there were two curtains with one amah between them, woven of blue, purple, red and white. Only the Kohen Gadol went behind them, and only on Yom Kippur.',
    },
    source: 'יומא ה, א',
  },
  'even-hashetiya': {
    name: { he: 'אבן השתייה', en: 'The Even HaShetiya (Foundation Stone)' },
    text: {
      he: 'בבית שני לא היה ארון בקודש הקדשים, ובמקומו בלטה מהרצפה אבן, גבוהה שלוש אצבעות. עליה הניח הכהן הגדול את המחתה ביום הכיפורים.',
      en: "In the Second Temple there was no Aron in the Kodesh HaKodashim. Instead a stone stuck out three fingers above the floor, and the Kohen Gadol put the incense pan on it on Yom Kippur.",
    },
    source: 'יומא ה, ב',
  },
  'gefen-zahav': {
    name: { he: 'גפן הזהב', en: 'The Golden Vine' },
    text: {
      he: 'מעל פתח ההיכל הייתה גפן של זהב. מי שהתנדב עלה או גרגר או אשכול של זהב, הביא אותו ותלו אותו על הגפן.',
      en: 'Above the entrance of the Heichal hung a vine made of gold. Anyone who donated a golden leaf, grape or cluster brought it, and it was hung on the vine.',
    },
    source: 'מידות ג, ח',
  },
};

export const AREAS: Record<string, Record<Lang, string>> = {
  harHaBayit: { he: 'הר הבית', en: 'Har HaBayit' },
  cheil: { he: 'החיל', en: 'The Cheil' },
  ezratNashim: { he: 'עזרת נשים', en: 'Ezrat Nashim' },
  ezratYisrael: { he: 'עזרת ישראל', en: 'Ezrat Yisrael' },
  ezratKohanim: { he: 'עזרת כהנים', en: 'Ezrat Kohanim' },
  azara: { he: 'העזרה', en: 'The Azara' },
  ulam: { he: 'האולם', en: 'The Ulam' },
  heichal: { he: 'ההיכל', en: 'The Heichal' },
  kodeshHaKodashim: { he: 'קודש הקדשים', en: 'Kodesh HaKodashim' },
};

export const PLACES: Record<string, Record<Lang, string>> = {
  shushanGate: { he: 'שער שושן', en: 'Shushan Gate' },
  ezratNashimGate: { he: 'שער עזרת נשים', en: 'Ezrat Nashim Gate' },
  ezratNashim: { he: 'עזרת נשים', en: 'Ezrat Nashim' },
  ezratYisrael: { he: 'עזרת ישראל', en: 'Ezrat Yisrael' },
  mizbeach: { he: 'המזבח', en: 'The Mizbeach' },
  heichalSteps: { he: 'מעלות האולם', en: 'Steps of the Ulam' },
  heichal: { he: 'ההיכל', en: 'The Heichal' },
  kodeshHaKodashim: { he: 'קודש הקדשים', en: 'Kodesh HaKodashim' },
};
