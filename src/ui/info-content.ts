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
  'gate-hadelek': {
    name: { he: "שער הדלק", en: "Sha'ar HaDelek (Gate of Kindling)" },
    text: {
      he: "השער המערבי בדרום העזרה. נקרא כך, כפי שמסבירים, משום שדרכו הכניסו את העצים לאש שעל המזבח. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The western gate on the south side of the Azara. It is explained that it was named for the wood brought in through it for the fire on the Mizbeach. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות א, ד; ב, ג",
  },
  'gate-habechorot': {
    name: { he: "שער הבכורות", en: "Sha'ar HaBechorot (Gate of the Firstborn)" },
    text: {
      he: "השער האמצעי בדרום. דרכו הכניסו את הבכורות של הבהמות, שמותר לשחוט אותם בכל מקום בעזרה, גם בדרום. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The middle gate on the south side. Firstborn animals were brought in through it to be offered, since they may be slaughtered anywhere in the Azara, even on the south side. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות א, ד; ב, ג",
  },
  'gate-hamayim': {
    name: { he: "שער המים", en: "Sha'ar HaMayim (Water Gate)" },
    text: {
      he: "השער המזרחי בדרום. דרכו הכניסו בחג הסוכות את צלוחית המים לניסוך המים על המזבח. רבי אליעזר בן יעקב אומר שבו המים מפכים, ולעתיד לבוא יצאו מתחת מפתן הבית. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The eastern gate on the south side. On Sukkot the flask of water for pouring on the Mizbeach was carried in through it. Rabbi Eliezer ben Yaakov says water will one day trickle out from it, from under the threshold of the House. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות א, ד; ב, ו; ב, ג",
  },
  'gate-hanitzotz': {
    name: { he: "שער הניצוץ", en: "Sha'ar HaNitzotz (Gate of the Spark)" },
    text: {
      he: "השער המזרחי בצפון. היה בנוי כמו מרפסת ועליה עלייה: הכהנים שמרו למעלה והלויים למטה, והיה לו פתח אל החיל. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The eastern gate on the north side. It was built like a porch with an upper room: kohanim kept watch above and levi'im below, and it had a door out to the Cheil. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות א, ה; ב, ג",
  },
  'gate-hakorban': {
    name: { he: "שער הקרבן", en: "Sha'ar HaKorban (Gate of the Offering)" },
    text: {
      he: "השער השני בצפון. דרכו הכניסו את קודשי הקדשים, שנשחטים בצפון העזרה. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The second gate on the north side. The most holy offerings were brought in through it, since they are slaughtered on the north side of the Azara. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות א, ה; ב, ג",
  },
  'gate-nikanor': {
    name: { he: "שערי ניקנור", en: "The Gates of Nikanor" },
    text: {
      he: "השער הגדול בין עזרת ישראל לעזרת נשים. כל השערים הוחלפו לזהב חוץ משערי ניקנור, מפני שנעשה בהם נס, ויש אומרים מפני שהנחושת שלהם הבריקה כמו זהב.",
      en: "The great gate between Ezrat Yisrael and Ezrat Nashim. All the gates were changed to gold except the gates of Nikanor, because a miracle happened with them, and some say because their bronze shone like gold.",
    },
    source: "מידות ב, ג; יומא לח ע\"א",
  },
  'gate-en-east': {
    name: { he: "שער עזרת נשים המזרחי", en: "The East Gate of Ezrat Nashim" },
    text: {
      he: "השער הראשי אל עזרת נשים, מול שערי ניקנור. לפניו עולים שתים עשרה מעלות מן החיל. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "The main gate into Ezrat Nashim, opposite the gates of Nikanor. Twelve steps lead up to it from the Cheil. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות ב, ג",
  },
  'gate-en-north': {
    name: { he: "שער עזרת נשים הצפוני", en: "The North Gate of Ezrat Nashim" },
    text: {
      he: "שער צדדי לעזרת נשים. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "A side gate into Ezrat Nashim. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות ב, ג",
  },
  'gate-en-south': {
    name: { he: "שער עזרת נשים הדרומי", en: "The South Gate of Ezrat Nashim" },
    text: {
      he: "שער צדדי לעזרת נשים. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ולכולם היו דלתות שצופו זהב.",
      en: "A side gate into Ezrat Nashim. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.",
    },
    source: "מידות ב, ג",
  },
  tapuach: {
    name: { he: 'התפוח', en: 'The Tapuach (ash heap)' },
    text: {
      he: 'ערמת האפר באמצע המזבח. כשהיה גדול מאוד, היו מפנים ממנו, ולא היו מפנים את כולו, כי נוי הוא למזבח.',
      en: 'The heap of ashes in the middle of the Mizbeach. When it grew very large it was cleared, but never completely, because it was an honour for the Mizbeach.',
    },
    source: 'תמיד ב, ב',
  },
  magrefah: {
    name: { he: 'המגרפה', en: 'The Magrefah' },
    text: {
      he: 'מגרפה גדולה שהייתה מונחת בין האולם ולמזבח. כשזרקו אותה, קולה נשמע עד יריחו, והכהנים והלויים ידעו שהגיע זמנם לעבודה.',
      en: 'A large rake that lay between the Ulam and the Mizbeach. When it was thrown down, its sound was heard as far as Yericho, and the kohanim and levi\'im knew it was time for their service.',
    },
    source: 'תמיד ה, ו; ג, ח',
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
  'lishkat-hagazit': {
    name: { he: 'לשכת הגזית', en: 'Lishkat HaGazit (Hall of Hewn Stone)' },
    text: {
      he: 'כאן ישבה הסנהדרין הגדולה, שבעים ואחד חכמים, בחצי גורן עגולה כדי שיראו זה את זה, ופסקה את דיני התורה לכל ישראל. לפניהם ישבו שני סופרי הדיינים ושלוש שורות של עשרים ושלושה תלמידים. הלשכה הייתה גדולה כמו בסילקי, חציה בתוך העזרה וחציה מחוצה לה.',
      en: 'The Great Sanhedrin of 71 sages sat here in a half circle, so they could all see each other, and decided Torah law for all of Israel. Before them sat two scribes and three rows of 23 students. The hall was as big as a basilica, half inside the Azara and half outside it.',
    },
    source: 'מידות ה, ד; סנהדרין ד, ג-ד; יומא כה ע"א',
  },
  'lishkat-hagolah': {
    name: { he: 'לשכת הגולה', en: 'Lishkat HaGolah (the Well Chamber)' },
    text: {
      he: 'כאן היה בור מים, ועליו גלגל ששאבו בו מים לכל צורכי העזרה.',
      en: 'There was a well here, with a wheel for drawing water for everything needed in the Azara.',
    },
    source: 'מידות ה, ד',
  },
  'lishkat-haeitz': {
    name: { he: 'לשכת העץ (לשכת פרהדרין)', en: 'Lishkat HaEitz (the Kohen Gadol\'s Chamber)' },
    text: {
      he: 'שבעה ימים לפני יום הכיפורים עבר הכהן הגדול לגור בלשכה הזו. זקני הכהונה קראו לפניו את סדר העבודה כדי שיהיה מוכן ליום הקדוש.',
      en: 'Seven days before Yom Kippur the Kohen Gadol moved into this chamber. Elders read the order of the service to him so he would be ready for the holiest day.',
    },
    source: 'מידות ה, ד; יומא א, א-ג',
  },
  'beit-avtinas': {
    name: { he: 'בית אבטינס', en: 'Beit Avtinas (the Ketoret House)' },
    text: {
      he: 'משפחת אבטינס הכינה כאן את הקטורת מאחד עשר סממנים, וידעה סוד שגרם לעשן לעלות ישר כמקל. (במקדש זו הייתה עלייה, כאן היא בקומת הקרקע כדי שאפשר יהיה לבקר בה.)',
      en: 'The Avtinas family prepared the ketoret here from eleven spices, and knew a secret that made its smoke rise straight up like a stick. (It was an upper room; here it is on the ground floor so you can visit.)',
    },
    source: 'יומא ג, יא; מידות א, א',
  },
  'lishkat-hamedichin': {
    name: { he: 'לשכת המדיחין', en: 'Lishkat HaMedichin (the Washing Chamber)' },
    text: {
      he: 'כאן שטפו את קרבי הקרבנות לפני שהעלו אותם על המזבח.',
      en: 'Here the innards of the korbanot were washed before being brought up to the Mizbeach.',
    },
    source: 'מידות ה, ג',
  },
  'lishkat-haparvah': {
    name: { he: 'לשכת הפרווה', en: 'Lishkat HaParvah (the Hides Chamber)' },
    text: {
      he: 'כאן מלחו את עורות הקרבנות. על גגה היה בית הטבילה שבו טבל הכהן הגדול ביום הכיפורים.',
      en: 'Here the hides of the korbanot were salted. On its roof was the mikveh where the Kohen Gadol immersed on Yom Kippur.',
    },
    source: 'מידות ה, ג; יומא ג, ג',
  },
  'lishkat-hamelach': {
    name: { he: 'לשכת המלח', en: 'Lishkat HaMelach (the Salt Chamber)' },
    text: {
      he: 'כאן שמרו את המלח, כי על כל קרבן נותנים מלח: "על כל קרבנך תקריב מלח".',
      en: 'Salt was kept here, because salt was put on every korban: "with all your offerings you shall offer salt".',
    },
    source: 'מידות ה, ג; ויקרא ב, יג',
  },
  'beit-hamoked': {
    name: { he: 'בית המוקד', en: 'Beit HaMoked (the Fire House)' },
    text: {
      he: 'בית גדול עם כיפה ואש דולקת, חציו בקודש וחציו בחול. כאן ישנו הכהנים ששמרו בלילה, הזקנים על ספסלי אבן והצעירים על הרצפה. בארבע פינותיו היו ארבע לשכות קטנות.',
      en: 'A large domed hall with a fire, half inside the holy area and half outside it. Kohanim on night watch slept here, the elders on stone benches and the young ones on the floor. Four small chambers stood in its corners.',
    },
    source: 'מידות א, ו-ח; תמיד א, א',
  },
  'moked-tlaim': {
    name: { he: 'לשכת טלאי קרבן', en: 'Chamber of the Lambs' },
    text: {
      he: 'כאן חיכו הכבשים לקרבן התמיד. תמיד היו בה לפחות שישה כבשים שנבדקו שאין בהם מום.',
      en: 'Lambs for the daily Tamid offering waited here. There were always at least six lambs that had been checked for blemishes.',
    },
    source: 'מידות א, ו; ערכין ב, ה',
  },
  'moked-lechem': {
    name: { he: 'לשכת עושי לחם הפנים', en: 'Chamber of the Lechem HaPanim Bakers' },
    text: {
      he: 'כאן אפו את שתים עשרה חלות לחם הפנים. משפחת בית גרמו ידעה את סוד האפייה.',
      en: 'The twelve loaves of the Lechem HaPanim were baked here. The Garmu family knew the secret of baking them.',
    },
    source: 'מידות א, ו; יומא ג, יא',
  },
  'moked-avanim': {
    name: { he: 'לשכת אבני המזבח', en: 'Chamber of the Mizbeach Stones' },
    text: {
      he: 'כאן גנזו בית חשמונאי את אבני המזבח שטימאו היוונים.',
      en: 'The Chashmonaim stored away here the stones of the Mizbeach that the Greeks had made impure.',
    },
    source: 'מידות א, ו',
  },
  'moked-mikveh': {
    name: { he: 'ירידה לבית הטבילה', en: 'The Way Down to the Mikveh' },
    text: {
      he: 'מכאן ירדו במדרגות מתחת לבירה אל בית הטבילה, וכהן שנטמא בלילה טבל שם וחזר להתחמם ליד האש.',
      en: 'From here stairs went down under the Birah to the mikveh. A kohen who became impure at night immersed there and came back to warm up by the fire.',
    },
    source: 'מידות א, ו, ט',
  },
  'lishkat-hanezirim': {
    name: { he: 'לשכת הנזירים', en: 'Chamber of the Nezirim' },
    text: {
      he: 'כאן בישלו הנזירים את קרבן השלמים שלהם, גילחו את שערם והשליכו אותו לאש שתחת הדוד.',
      en: 'Here nezirim cooked their shelamim offering, shaved their hair and threw it into the fire under the pot.',
    },
    source: 'מידות ב, ה; במדבר ו, יח',
  },
  'lishkat-dir-haeitzim': {
    name: { he: 'לשכת דיר העצים', en: 'Chamber of the Wood' },
    text: {
      he: 'כאן כהנים בעלי מום בדקו את העצים, וכל עץ שנמצאה בו תולעת לא עלה על המזבח.',
      en: 'Kohanim with blemishes checked the wood here; any wood with a worm in it could not go on the Mizbeach.',
    },
    source: 'מידות ב, ה',
  },
  'lishkat-hametzoraim': {
    name: { he: 'לשכת המצורעים', en: 'Chamber of the Metzora\'im' },
    text: {
      he: 'כאן טבלו המצורעים שנטהרו לפני שנכנסו להביא את קרבנם.',
      en: 'Metzora\'im who had become pure immersed here before going in to bring their korban.',
    },
    source: 'מידות ב, ה',
  },
  'lishkat-beit-shemaniyah': {
    name: { he: 'לשכת בית שמניה', en: 'Chamber of Oil and Wine' },
    text: {
      he: 'אבא שאול אומר: כאן שמרו את היין והשמן לנסכים.',
      en: 'Abba Shaul says: the wine and oil for the offerings were kept here.',
    },
    source: 'מידות ב, ה',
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
  'lishkat-hagazit': { he: 'לשכת הגזית', en: 'Lishkat HaGazit' },
  'beit-hamoked': { he: 'בית המוקד', en: 'Beit HaMoked' },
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
  'lishkat-hagazit': { he: 'לשכת הגזית', en: 'Lishkat HaGazit' },
  'beit-hamoked': { he: 'בית המוקד', en: 'Beit HaMoked' },
};
