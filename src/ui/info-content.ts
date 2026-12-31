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
      he: 'מזבח גדול של אבנים שלמות, 32 על 32 אמה. הכהנים עלו אליו בכבש מצד דרום, ועליו בערה אש תמיד. החוט האדום באמצע הגובה מסמן איפה זורקים את הדם למעלה ואיפה למטה. המזבח היה משוך לדרום, 60.5 אמה מהכותל הצפוני. בין הכבש למזבח היה מעט אויר, ושני כבשים קטנים יצאו מהכבש אל היסוד והסובב, מובדלים מהמזבח כמלא נימא.',
      en: 'A huge altar of whole stones, 32 by 32 amot. The kohanim walked up the ramp (kevesh) on its south side, and a fire burned on it all the time. The red line around its middle showed where blood was sprinkled above and where below. The Mizbeach was drawn to the south, 60.5 amot from the north wall. A little air separated the kevesh from it, and two small ramps branched off the kevesh to the yesod and the sovev, a hairbreadth away from the Mizbeach.',
    },
    source: 'מידות ג, א-ג; רמב"ם בית הבחירה ב, יג-יד; ה, טו',
  },
  'kevesh-katan-sovev': {
    name: { he: 'הכבש הקטן: עלייה לסובב', en: 'Small Ramp: Up to the Sovev' },
    text: {
      he: 'כבש קטן שיוצא מצד מזרח של הכבש הגדול. הוא עולה לאט מהרצפה, צמוד לכבש הגדול, עד הסובב, המדרכה שמסביב למזבח. משם הכהנים הלכו על הסובב אל הקרנות, למשל כדי לתת את דם החטאת. הכבש הקטן לא נגע במזבח: היה ביניהם רווח כמלא נימא, דק כמו שערה.',
      en: 'A small ramp that comes out of the east side of the big kevesh. It rises slowly from the floor, right beside the big kevesh, up to the sovev, the ledge around the Mizbeach. From there the kohanim walked along the sovev to the corners, for example to put the blood of a chatat on them. The small ramp did not touch the Mizbeach: a gap as thin as a hair stood between them.',
    },
    source: 'רמב"ם בית הבחירה ב, יד; זבחים סב ע"ב',
  },
  'kevesh-katan-yesod': {
    name: { he: 'הכבש הקטן: מעבר מהסובב וירידה ליסוד', en: 'Small Ramp: From the Sovev Down to the Yesod' },
    text: {
      he: 'מצד מערב של הכבש הגדול יורד מעבר מהסובב, צמוד לכבש. בסופו פונים אחורה, ובכבש קטן שני יורדים אל היסוד בפינה הדרומית מערבית של המזבח. על היסוד שפכו את שירי הדם. גם הכבשים האלה היו מובדלים מהמזבח כמלא נימא.',
      en: 'On the west side of the big kevesh a passage comes down from the sovev, right beside the kevesh. At its end you turn back, and a second small ramp goes down to the yesod at the south-west corner of the Mizbeach. The leftover blood was poured out on the yesod. These ramps too stood a hairbreadth apart from the Mizbeach.',
    },
    source: 'רמב"ם בית הבחירה ב, יד; זבחים סב ע"ב',
  },
  rovuvah: {
    name: { he: 'הרבובה: החלון שבכבש', en: 'The Rovuvah: the Window in the Kevesh' },
    text: {
      he: 'חלון קטן, אמה על אמה, בצד מערב של הכבש. כשקרבן חטאת של עוף נפסל, לא שרפו אותו מיד: הניחו אותו בחלון הזה עד שתעובר צורתו, כלומר עד שיתקלקל ויעבור לילה, ורק אז הוציאו אותו לבית השריפה.',
      en: 'A small window, one amah by one amah, in the west side of the kevesh. When a bird sin-offering (chatat ha\'of) became unfit, it was not burned right away: it was put in this window until its form spoiled, after a night had passed, and only then taken out to be burned.',
    },
    source: 'מידות ג, ג (מקום החלון לאורך הכבש ועומקו: הנחה)',
  },
  nivreshet: {
    name: { he: 'הנברשת של הילני המלכה', en: "Queen Heleni's Golden Lamp" },
    text: {
      he: 'הילני המלכה עשתה נברשת של זהב ותלתה אותה מעל פתחו של ההיכל. כשהשמש זרחה, ניצוצות של אור יצאו ממנה, וכל העם ידע שהגיע זמן קריאת שמע של שחרית.',
      en: 'Queen Heleni made a golden lamp (nivreshet) and hung it over the entrance of the Heichal. When the sun rose, sparks of light flashed from it, and everyone knew it was time to say the morning Shema.',
    },
    source: 'יומא ג, י; יומא לז ע"ב',
  },
  'tavla-sotah': {
    name: { he: 'הטבלה של הילני: פרשת סוטה', en: "Heleni's Golden Tablet (Parashat Sotah)" },
    text: {
      he: 'הילני המלכה עשתה גם טבלה של זהב, שפרשת סוטה כתובה עליה. כשהכהן היה צריך לכתוב את הפרשה במגילה של סוטה, הוא העתיק ממנה. מקומה המדויק לא ידוע, ושמנו אותה בכותל האולם ליד פתח ההיכל.',
      en: 'Queen Heleni also made a golden tablet with the parashah of Sotah written on it. When a kohen had to write that parashah on a scroll, he copied it from the tablet. Its exact place is not known; here it hangs on the wall of the Ulam beside the door of the Heichal.',
    },
    source: 'יומא ג, י; יומא לז ע"ב',
  },
  kiyor: {
    name: { he: 'הכיור', en: 'The Kiyor (Washing Basin)' },
    text: {
      he: 'כיור נחושת שבו הכהנים רחצו ידיים ורגליים לפני העבודה. בן קטין הכהן הגדול עשה לו שנים עשר ברזים, כדי שכל הכהנים העוסקים בתמיד יתקדשו יחד. הוא עשה לו גם "מוכני", גלגל שמשקיע את הכיור במים בלילה, כדי שהמים שבו לא ייפסלו בלינה.',
      en: 'A copper basin where the kohanim washed their hands and feet before serving. Ben Katin, a Kohen Gadol, gave it twelve spouts so all the kohanim serving in the Tamid could wash at once. He also made it a "mukheni", a wheel that sank the Kiyor into water each night, so its water would not become unfit by staying overnight.',
    },
    source: 'רמב"ם בית הבחירה ג, יח; מידות ג, ו; יומא ג, י',
  },
  cheil: {
    name: { he: 'החיל והסורג', en: 'The Cheil and the Soreg' },
    text: {
      he: 'בתוך הר הבית היה סורג, גדר נמוכה של עשרה טפחים, ומעבר לו החיל, רצועה של עשר אמות מסביב לעזרה. שערי העזרה ובית המוקד נפתחו אל החיל, ולכן כאן, בצפון, בדרום ובמערב, הוא רחבה בגובה רצפת העזרה, ויורדים ממנה להר הבית במדרגות רחבות עם משטחי מנוחה. צורת המדרגות והגובה הם השערה. נכנסים דרך שלושה פתחים בסורג, במזרח, בצפון ובדרום, ועמודי אבן לבנים משני צידי כל פתח. מקום הפתחים והעמודים הם השערה. גויים וטמאי מת לא נכנסו מכאן והלאה. מלכי יון פרצו בסורג שלוש עשרה פרצות. כשחזרו וגדרו אותן, תקנו חכמים להשתחוות כנגד כל פרצה, שלוש עשרה השתחוויות. את הפרצות המתוקנות תוכלו לזהות לפי הגדר הבהירה והאטומה, ולפני כל אחת אבן נמוכה שעליה משתחווים.',
      en: 'Inside Har HaBayit stood the Soreg, a low fence ten tefachim high, and beyond it the Cheil, a strip ten amot wide around the courts. The gates of the Azara and Beit HaMoked opened onto the Cheil, so here, on the north, south and west, it is a walk level with the Azara floor, and broad steps with landings lead down from it to Har HaBayit. The form and height of the steps are a guess. You go in through three openings in the Soreg, on the east, north and south, each between two white stone posts. The places of the openings and the posts are a guess. Gentiles and people impure from a dead body could go no further. The Greek kings broke thirteen breaches in the Soreg. When they were closed again, the Sages ordained a bow facing each one: thirteen bows. You can spot the repaired breaches by their pale, solid fence, with a low stone in front of each where people bowed.',
    },
    source: 'מידות א, ה; א, ז; ב, ג; רמב"ם בית הבחירה ה, ג; ז, טז',
  },
  'beit-hanitzotz': {
    name: { he: 'בית הניצוץ', en: 'Beit HaNitzotz' },
    text: {
      he: 'לפני שער הניצוץ הייתה אכסדרה, ועליה בנויה עלייה. בלילה שמרו הכהנים הצעירים למעלה והלויים למטה. במקדש היו עשרים וארבעה משמרות בכל לילה: הכהנים בשלושה מקומות, בבית אבטינס, בבית הניצוץ ובבית המוקד, והלויים בעשרים ואחד. מגיעים אליו מהעזרה: הוא בכותל הצפוני, בין לשכת הגזית לעזרת ישראל. השער שמאחוריו יוצא לחיל ולהר הבית. אפשר לעלות לעלייה במדרגות הסגורות שמצד מזרח. המשנה לא אומרת איך עלו, והמדרגות כאן הן השערה.',
      en: 'In front of Sha\'ar HaNitzotz stood a porch with an upper room built on it. At night the young kohanim kept watch above and the Levi\'im below. The Temple had twenty-four guard posts every night: the kohanim in three places, Beit Avtinas, Beit HaNitzotz and Beit HaMoked, and the Levi\'im in twenty-one. Reach it from the Azara: it is on the north wall, between Lishkat HaGazit and Ezrat Yisrael. The gate behind it leads out to the Cheil and Har HaBayit. You can go up to the upper room by the closed stair on its east side. The Mishnah does not say how one went up, and the stair here is a guess.',
    },
    source: 'רמב"ם בית הבחירה ח, ד-ה; מידות א, א; א, ה',
  },
  'lishkat-pinchas': {
    name: { he: 'לשכת פנחס המלביש', en: 'Chamber of Pinchas the Dresser' },
    text: {
      he: 'מימין לשער ניקנור, בעזרת ישראל. כאן שמרו את בגדי הכהונה, ופנחס הממונה על המלבוש הלביש בהם את הכהנים.',
      en: 'On the right of Sha\'ar Nikanor, in Ezrat Yisrael. The kohanim\'s garments were kept here, and Pinchas, who was in charge of them, dressed the kohanim.',
    },
    source: 'רמב"ם בית הבחירה ה, יז; שקלים ה, א',
  },
  'lishkat-chavitin': {
    name: { he: 'לשכת עושי חביתין', en: 'Chamber of the Chavitin Bakers' },
    text: {
      he: 'משמאל לשער ניקנור. כאן אפו בכל יום את מנחת החביתין של הכהן הגדול על מחבת. בכל בוקר יצאו הכהנים משער בית המוקד עם אבוקות, בשתי כתות, ובדקו את כל העזרה עד שנפגשו כאן ואמרו "שלום, הכל שלום".',
      en: 'On the left of Sha\'ar Nikanor. Every day the Kohen Gadol\'s chavitin offering was baked here on a griddle. Each morning the kohanim came out of Beit HaMoked with torches in two groups, checked the whole Azara, and met here saying "All is well!"',
    },
    source: 'רמב"ם בית הבחירה ה, יז; ח, יא',
  },
  sefalim: {
    name: { he: 'שני ספלי הכסף לניסוך', en: 'The Two Silver Cups for the Libations' },
    text: {
      he: 'בפינה הדרומית-מערבית שבראש המזבח עמדו שני ספלים של כסף, ובתחתית כל אחד נקב, כמו שני חוטמים דקים. לתוך הספל המזרחי מנסכים את היין, ולתוך המערבי את המים בחג הסוכות. הנקב של היין רחב יותר, כי היין סמיך מהמים, כדי ששניהם יתרוקנו בבת אחת. מן הספלים יורדים היין והמים אל השיתין, חלל עמוק מתחת למזבח. בכל יום, אחרי שמעלים את איברי התמיד, כהן מנסך את היין, הסגן מניף בסודרין, והלויים פותחים בשיר.',
      en: 'At the south-west corner on top of the Mizbeach stood two silver cups, each with a hole in its bottom like a thin nostril. Wine was poured into the eastern cup, and on Sukkot water into the western one. The wine\'s hole was wider, because wine is thicker than water, so both emptied at the same moment. From the cups the wine and water ran down into the shitin, a deep hollow under the Mizbeach. Every day, after the limbs of the Tamid were brought up, a Kohen poured the wine, the Segan waved the flags, and the Levi\'im began their song.',
    },
    source: 'משנה סוכה ד, ט; סוכה מח ע"ב; תמיד ז, ג',
  },
  'beit-hamitbachayim': {
    name: { he: 'בית המטבחיים', en: 'The Slaughter Area' },
    text: {
      he: 'בצפון העזרה, בין המזבח לכותל הצפוני: שמונה אמות מהמזבח, ואז מקום הטבעות שבהן שוחטים, אחריו מקום שמונת שולחנות השיש שעליהם מדיחים את הבשר, ובסוף בית המטבחיים, עמודים עם ווים לתלות ולהפשיט, שמונה אמות מהכותל.',
      en: 'In the north of the Azara, between the Mizbeach and the north wall: eight amot from the Mizbeach, then the rings where animals were slaughtered, then the eight marble tables for washing the meat, and last Beit HaMitbachayim, pillars with hooks for hanging and skinning, eight amot from the wall.',
    },
    source: 'רמב"ם בית הבחירה ה, יג-יד; מידות ג, ה',
  },
  menorah: {
    name: { he: 'המנורה', en: 'The Menorah' },
    text: {
      he: 'מנורת זהב עם שבעה קנים, גובהה שמונה עשר טפחים, ועומדת על שלוש רגליים. יש בה 22 גביעים, 11 כפתורים ו־9 פרחים, והקנים ישרים כמו בציור של הרמב"ם. ששת הנרות פונים אל הנר האמצעי, והנר האמצעי פונה למערב, אל קודש הקדשים. הכהן הדליק אותה בכל ערב בשמן זית טהור. היא עמדה בצד דרום של ההיכל, וקניה פרושים מצפון לדרום.',
      en: 'A golden menorah with seven branches, eighteen tefachim tall, standing on three legs. It has 22 cups (gevi\'im), 11 knobs (kaftorim) and 9 flowers (perachim), and its branches are straight, as the Rambam drew them. The six outer lamps face the middle one, and the middle one faces west, toward the Kodesh HaKodashim. A kohen lit it every evening with pure olive oil. It stood on the south side of the Heichal, its branches spread from north to south.',
    },
    source: 'רמב"ם בית הבחירה ג, א-יא; שמות כה',
  },
  shulchan: {
    name: { he: 'השולחן ולחם הפנים', en: 'The Shulchan and the Lechem HaPanim' },
    text: {
      he: 'על שולחן הזהב בצד צפון היו שתים עשרה חלות, בשני סדרים של שש. בין חלה לחלה היו שלושה קנים של זהב (שניים מתחת לעליונה), ארבעה עשר לכל סדר, והם נשענו על ארבעה סניפין, עמודי זהב מפוצלים. בצד הסדרים עמדו שני בזיכי לבונה. בכל שבת הניחו לחם חדש, ובנס הלחם הישן נשאר חם וטרי כאילו נאפה עכשיו.',
      en: 'On the golden table on the north side were twelve loaves, in two stacks of six. Between the loaves lay gold half-tubes (kanim), three under each loaf and two under the top one, fourteen to a stack, resting on four forked gold posts (senifin). Beside the stacks stood two dishes of levonah. New bread was put out every Shabbat, and by a miracle the old bread stayed warm and fresh.',
    },
    source: 'רמב"ם בית הבחירה ג, יב-טו; ויקרא כד; מנחות יא, ד; חגיגה כו ע"ב',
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
      he: 'בבית שני היו שתי פרוכות, ואמה ביניהן. הן היו ארוגות מתכלת, ארגמן, תולעת שני ושש: כל חוט היה שזור מעשרים וארבעה חוטים, שישה מכל צבע, ובהן ארוגים כרובים. רק הכהן הגדול נכנס מאחוריהן, ורק ביום הכיפורים.',
      en: 'In the Second Temple there were two curtains with one amah between them, woven of blue, purple, red and white: every thread was twisted of 24 strands, six of each colour, with keruvim woven into them. Only the Kohen Gadol went behind them, and only on Yom Kippur.',
    },
    source: 'יומא ה, א',
  },
  'gate-shushan': {
    name: { he: 'שער שושן (שער המזרח)', en: 'Shushan Gate (the East Gate)' },
    text: {
      he: 'השער המזרחי של הר הבית, ועליו צורת שושן הבירה. הכותל שמעליו נבנה נמוך, כדי שהכהן השורף את הפרה האדומה בהר המשחה יראה את פתח ההיכל בשעה שהוא מזה מדמה. להר הבית היו חמישה שערים, כל אחד רחב עשר אמות וגבוה עשרים, ולהם דלתות. לפרה האדומה עשו כבש מהר הבית להר המשחה, קשתות על גבי קשתות, ובו יצאו הכהן השורף את הפרה, הפרה וכל מסעדיה. הנחה שלנו: רוחב הכבש, מידות הקשתות, ושהוא עמד תמיד.',
      en: 'The eastern gate of Har HaBayit, with a picture of the city of Shushan on it. The wall above it was built low, so the kohen burning the Parah Adumah on Har HaMishchah could see the door of the Heichal while sprinkling its blood. Har HaBayit had five gates, each 10 amot wide and 20 high, with doors. For the Parah Adumah they built a ramp from Har HaBayit to Har HaMishchah, arches upon arches, and on it went out the kohen who burned the Parah, the Parah and all who helped. Our assumption: the width of the ramp, the size of its arches, and that it always stood.',
    },
    source: 'רמב"ם בית הבחירה ה, ב; ו, ה; מידות א, ג; פרה ג, ו; שקלים ד, ב',
  },
  'gate-kiponos': {
    name: { he: 'שער קיפונוס (שער המערב)', en: 'Kiponos Gate (the West Gate)' },
    text: {
      he: 'השער המערבי של הר הבית, שדרכו יצאו ובאו לעיר. בתוך כל חומות הר הבית היה סטיו לפנים מסטיו, שתי שורות של עמודים תחת גג אחד. בחפירות נמצא שהשערים במערב ובדרום נפתחו בגובה הרחוב, ומשם עלו בתוך ההר. יוספוס מספר על שער מערבי שממנו עברו אל העיר מעל הגיא. הנחה שלנו: שזה השער הזה, והגשר על הקשתות שמחוצה לו.',
      en: 'The western gate of Har HaBayit, leading to and from the city. All around the inside of the walls ran a stav within a stav: two rows of columns under one roof. Excavations found that the gates on the west and south opened at street level, and one climbed up inside the mount. Josephus tells of a western gate with a passage over the valley to the city. Our assumption: that it was this gate, and the bridge on arches outside it.',
    },
    source: 'רמב"ם בית הבחירה ה, א-ב; מידות א, ג; יוספוס, קדמוניות טו, יא, ה (הגשר שמחוץ לשער: הנחה)',
  },
  'gate-tadi': {
    name: { he: 'שער טדי (שער הצפון)', en: 'Tadi Gate (the North Gate)' },
    text: {
      he: 'השער הצפוני של הר הבית. לא השתמשו בו בכל יום. כהן שנטמא בלילה יצא דרכו, במסיבה שמתחת לבית המוקד. לכל השערים היה משקוף ישר, חוץ מהשער הזה: מעליו היו שתי אבנים נשענות זו על זו. הנחה שלנו: שהקרקע מצפון הייתה גבוהה כמעט כמו השער, ועלו אליו בכמה מדרגות רחבות.',
      en: 'The northern gate of Har HaBayit. It was not used every day. A kohen who became impure at night went out through it, by the tunnel under Beit HaMoked. All the gates had a straight lintel except this one: above it two stones leaned on one another. Our assumption: that the ground on the north was almost as high as the gate, with a few broad steps up to it.',
    },
    source: 'רמב"ם בית הבחירה ה, ב; מידות א, ג; א, ט; ב, ג (הקרקע והמדרגות שמחוץ לשער: הנחה)',
  },
  'gate-chulda-west': {
    name: { he: 'שערי חולדה (דרום)', en: 'The Chulda Gates (South)' },
    text: {
      he: 'שני שערים בדרום הר הבית, שדרכם נכנסו ויצאו רוב העם. כל הנכנס להר הבית נכנס דרך ימין, מקיף ויוצא דרך שמאל, חוץ מאבל ומנודה שהקיפו לשמאל. הנחה שלנו: המדרגות הרחבות שמחוץ לשערים, ומספרן. שרידים של מדרגות רחבות נראים שם עד היום.',
      en: 'Two gates on the south of Har HaBayit, which most people used to come and go. Everyone entered on the right, went around and left on the left, except a mourner or someone in cherem, who went around to the left. Our assumption: the broad steps outside the gates, and their number. Remains of a broad stair can still be seen there.',
    },
    source: 'רמב"ם בית הבחירה ה, ב; ז, ג; מידות א, ג; ב, ב (המדרגות שמחוץ לשער: הנחה)',
  },
  'gate-chulda-east': {
    name: { he: 'שערי חולדה (דרום)', en: 'The Chulda Gates (South)' },
    text: {
      he: 'שני שערים בדרום הר הבית, שדרכם נכנסו ויצאו רוב העם. כל הנכנס להר הבית נכנס דרך ימין, מקיף ויוצא דרך שמאל, חוץ מאבל ומנודה שהקיפו לשמאל. הנחה שלנו: המדרגות הרחבות שמחוץ לשערים, ומספרן. שרידים של מדרגות רחבות נראים שם עד היום.',
      en: 'Two gates on the south of Har HaBayit, which most people used to come and go. Everyone entered on the right, went around and left on the left, except a mourner or someone in cherem, who went around to the left. Our assumption: the broad steps outside the gates, and their number. Remains of a broad stair can still be seen there.',
    },
    source: 'רמב"ם בית הבחירה ה, ב; ז, ג; מידות א, ג; ב, ב (המדרגות שמחוץ לשער: הנחה)',
  },
  'gate-hadelek': {
    name: { he: "שער הדלק", en: "Sha'ar HaDelek (Gate of Kindling)" },
    text: {
      he: 'השער המערבי בדרום העזרה. המשנה מזכירה רק את שמו, ומסבירים שדרכו הכניסו את העצים לאש שעל המזבח. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב. הנחה שלנו: הרחבה שלפני השער, והמדרגות שיורדות ממנה.',
      en: 'The western gate on the south side of the Azara. The Mishnah gives only its name, and it is explained that the wood for the fire on the Mizbeach was brought in through it. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold. Our assumption: the raised walk before the gate, and the steps down from it.',
    },
    source: 'מידות א, ד; ב, ג',
  },
  'gate-habechorot': {
    name: { he: "שער הבכורות", en: "Sha'ar HaBechorot (Gate of the Firstborn)" },
    text: {
      he: 'השער האמצעי בדרום. המשנה מזכירה רק את שמו, ומסבירים שדרכו הכניסו את הבכורות של הבהמות, שמותר לשחוט אותם בכל מקום בעזרה, גם בדרום. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב. הנחה שלנו: הרחבה שלפני השער, והמדרגות שיורדות ממנה.',
      en: 'The middle gate on the south side. The Mishnah gives only its name, and it is explained that firstborn animals were brought in through it, since they may be slaughtered anywhere in the Azara, even on the south side. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold. Our assumption: the raised walk before the gate, and the steps down from it.',
    },
    source: 'מידות א, ד; ב, ג; זבחים ה, ח',
  },
  'gate-hamayim': {
    name: { he: "שער המים", en: "Sha'ar HaMayim (Water Gate)" },
    text: {
      he: 'השער המזרחי בדרום. דרכו הכניסו בחג הסוכות את צלוחית המים, שמילאו בשילוח, לניסוך המים על המזבח. רבי אליעזר בן יעקב אומר שבו המים מפכים, ולעתיד לבוא יצאו מתחת מפתן הבית. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב. הנחה שלנו: הרחבה שלפני השער, והמדרגות שיורדות ממנה.',
      en: 'The eastern gate on the south side. On Sukkot the flask of water, filled at the Shiloach, was carried in through it for pouring on the Mizbeach. Rabbi Eliezer ben Yaakov says water will one day trickle out from it, from under the threshold of the House. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold. Our assumption: the raised walk before the gate, and the steps down from it.',
    },
    source: 'מידות א, ד; ב, ו; ב, ג; סוכה ד, ט',
  },
  'gate-hanitzotz': {
    name: { he: "שער הניצוץ", en: "Sha'ar HaNitzotz (Gate of the Spark)" },
    text: {
      he: 'השער המזרחי בצפון. היה בנוי כמו מרפסת ועליה עלייה: הכהנים שמרו למעלה והלויים למטה, והיה לו פתח אל החיל. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב. הנחה שלנו: המדרגות הסגורות אל העלייה, הרחבה שלפני השער, והמדרגות שיורדות ממנה.',
      en: 'The eastern gate on the north side. It was built like a porch with an upper room: kohanim kept watch above and levi\'im below, and it had a door out to the Cheil. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold. Our assumption: the closed stair to the upper room, the raised walk before the gate, and the steps down from it.',
    },
    source: 'מידות א, ה; ב, ג',
  },
  'gate-hakorban': {
    name: { he: "שער הקרבן", en: "Sha'ar HaKorban (Gate of the Offering)" },
    text: {
      he: 'השער השני בצפון. המשנה מזכירה רק את שמו, ומסבירים שדרכו הכניסו את קודשי הקודשים, שנשחטים בצפון העזרה. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב. הנחה שלנו: הרחבה שלפני השער, והמדרגות שיורדות ממנה.',
      en: 'The second gate on the north side. The Mishnah gives only its name, and it is explained that the most holy offerings were brought in through it, since they are slaughtered on the north side of the Azara. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold. Our assumption: the raised walk before the gate, and the steps down from it.',
    },
    source: 'מידות א, ה; ב, ג; זבחים ה, א',
  },
  'gate-nikanor': {
    name: { he: "שערי ניקנור", en: "The Gates of Nikanor" },
    text: {
      he: 'השער הגדול בין עזרת ישראל לעזרת נשים, הכניסה הראשית לעזרה. בפתחו עמדו המצורעים והיולדות בשעת טהרתם. כל השערים הוחלפו לזהב חוץ משערי ניקנור, מפני שנעשה בהם נס, ויש אומרים מפני שהנחושת שלהם הבריקה כמו זהב. בשני צידיו היו שני פשפשים, דלתות קטנות.',
      en: 'The great gate between Ezrat Yisrael and Ezrat Nashim, and the main way into the Azara. Metzoraim and women after childbirth stood at its entrance to be purified. All the gates were changed to gold except the gates of Nikanor, because a miracle happened with them, and some say because their bronze shone like gold. On its two sides were two pishpashim, small doors.',
    },
    source: 'מידות ב, ג; ב, ו; סוטה א, ה; יומא לח ע"א',
  },
  'nikanor-wickets': {
    name: { he: 'הפשפשים של שער ניקנור', en: 'The Two Small Doors of Nikanor' },
    text: {
      he: 'שני פשפשים, דלתות קטנות, היו לשער ניקנור: אחד מימינו ואחד משמאלו. פשפש הוא פתח קטן שעוברים בו גם כשהדלתות הגדולות סגורות. הנחה שלנו: גודלם, המרחק שלהם מן השער, ושעשו אותם מנחושת כמו השער. נסו לפתוח!',
      en: 'The gate of Nikanor had two pishpashim, small doors: one on its right and one on its left. A pishpash is a small opening one can pass through even when the great doors are shut. Our assumption: their size, their distance from the gate, and that they were of bronze like the gate. Try opening them!',
    },
    source: 'מידות ב, ו (הגודל והמקום: הנחה)',
  },
  'gate-en-east': {
    name: { he: "שער עזרת נשים המזרחי", en: "The East Gate of Ezrat Nashim" },
    text: {
      he: 'השער הראשי אל עזרת נשים, מול שערי ניקנור. דרכו עלו רוב הבאים אל העזרה. לפניו עולים שתים עשרה מעלות מן החיל. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב.',
      en: 'The main gate into Ezrat Nashim, opposite the gates of Nikanor. Most of those who came up to the Azara passed through it. Twelve steps lead up to it from the Cheil. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.',
    },
    source: 'מידות ב, ג',
  },
  'gate-en-north': {
    name: { he: "שער עזרת נשים הצפוני", en: "The North Gate of Ezrat Nashim" },
    text: {
      he: 'שער צדדי לעזרת נשים. יוספוס מזכיר שערים כאלה בצפון ובדרום. המשנה לא אומרת מי עבר בהם. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב.',
      en: 'A side gate into Ezrat Nashim. Josephus mentions such gates on the north and the south. The Mishnah does not say who used them. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.',
    },
    source: 'מידות ב, ג; יוספוס, מלחמת היהודים ה, ה, ב',
  },
  'gate-en-south': {
    name: { he: "שער עזרת נשים הדרומי", en: "The South Gate of Ezrat Nashim" },
    text: {
      he: 'שער צדדי לעזרת נשים. יוספוס מזכיר שערים כאלה בצפון ובדרום. המשנה לא אומרת מי עבר בהם. כל שערי המקדש היו גבוהים עשרים אמה ורחבים עשר, ודלתותיהם צופו זהב.',
      en: 'A side gate into Ezrat Nashim. Josephus mentions such gates on the north and the south. The Mishnah does not say who used them. Every gate was 20 amot high and 10 wide, with doors that were overlaid with gold.',
    },
    source: 'מידות ב, ג; יוספוס, מלחמת היהודים ה, ה, ב',
  },
  tapuach: {
    name: { he: 'התפוח', en: 'The Tapuach (ash heap)' },
    text: {
      he: 'ערמת האפר באמצע המזבח. כשהתרבה האפר ולא נשאר מקום למערכה, הורידו ממנו בפסכתר, כלי נחושת גדול, והוציאו את הדשן אל מחוץ לעיר. ברגלים לא הוציאו אותו, כי הוא נוי למזבח.',
      en: 'The heap of ashes in the middle of the Mizbeach. When there was so much ash that no room was left for the fire, it was brought down in the psachter, a big copper vessel, and taken out of the city. On the festivals it was not taken out, because it was an adornment for the Mizbeach.',
    },
    source: 'תמיד ב, ב; תמיד ה, ה; ויקרא ו, ד ורש"י',
  },
  'maarachah-sheniya': {
    name: { he: 'המערכה השנייה (של קטורת)', en: 'The Second Ma\'arachah (for the Ketoret)' },
    text: {
      he: 'מדורה קטנה על המזבח, ליד הקרן המערבית דרומית. ממנה לקחו גחלים במחתה כדי להקטיר את הקטורת על מזבח הזהב. בכל יום היו על המזבח שתי מערכות: המערכה הגדולה והמערכה השנייה, וביום הכיפורים הוסיפו מערכה שלישית.',
      en: 'A small fire on the Mizbeach, near the south-west corner. From it the kohen took coals in a machta to burn the ketoret on the golden Mizbeach. Every day there were two fires on the Mizbeach: the great ma\'arachah and this second one. On Yom Kippur a third was added.',
    },
    source: 'תמיד ב, ה; יומא ד, ו',
  },
  magrefah: {
    name: { he: 'המגרפה', en: 'The Magrefah' },
    text: {
      he: 'מגרפה גדולה של זהב שהייתה מונחת בין האולם ולמזבח. כשזרקו אותה, קולה נשמע עד יריחו, והכהנים והלויים ידעו שהגיע זמנם לעבודה.',
      en: 'A large golden rake that lay between the Ulam and the Mizbeach. When it was thrown down, its sound was heard as far as Yericho, and the kohanim and levi\'im knew it was time for their service.',
    },
    source: 'תמיד ה, ו; ג, ח; רמב"ם בית הבחירה א, יח-יט',
  },
  pispasin: {
    name: { he: 'הגבול: עד כאן לישראל', en: 'The Boundary: Up to Here for Yisrael' },
    text: {
      he: 'שורה של ראשי אבנים שמסמנת את הגבול בין עזרת ישראל לעזרת הכהנים. עד כאן נכנסים ישראל, ומכאן והלאה נכנסים הכהנים. ישראל נכנס לעזרת הכהנים רק לצורך הקרבן שלו: לסמוך עליו את ידיו, לשחוט אותו או להניף אותו. לא נאמר לנו בדיוק איך נראו הסימנים.',
      en: 'A row of stone heads that marks the border between Ezrat Yisrael and Ezrat Kohanim. Yisrael may come up to here, and from here on only Kohanim go in. A Yisrael goes into Ezrat Kohanim only for his own korban: to lean his hands on it, slaughter it or wave it. We are not told exactly what the markers looked like.',
    },
    source: 'מידות ב, ו; רמב"ם בית הבחירה א, ז; כלים א, ח',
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
      he: 'מעל פתח ההיכל עמדה גפן של זהב, מודלית על גבי כלונסות (מוטות). מי שהתנדב עלה או גרגר או אשכול של זהב, הביא אותו ותלו אותו על הגפן. לשער ההיכל היו ארבע דלתות: שתיים בחוץ, שנפתחות לתוך הפתח ומכסות את עובי הכותל, ושתיים בפנים, שנפתחות לתוך הבית ומכסות את אחורי הדלתות.',
      en: 'Above the entrance of the Heichal stood a vine made of gold, trained on poles. Anyone who donated a golden leaf, grape or cluster brought it, and it was hung on the vine. The gate of the Heichal had four doors: two outside, which opened into the doorway and covered the thickness of the wall, and two inside, which opened into the house and covered the backs of the doors.',
    },
    source: 'מידות ג, ח; רמב"ם בית הבחירה ד, ז',
  },
  'ulam-tables': {
    name: { he: 'שני השולחנות שבאולם', en: 'The Two Tables in the Ulam' },
    text: {
      he: 'באולם, ליד פתח ההיכל, עמדו שני שולחנות: אחד של שיש, שעליו הניחו את לחם הפנים החדש בדרכו פנימה, ואחד של זהב, שעליו הניחו את הלחם הישן כשהוציאו אותו, כי "מעלין בקודש ולא מורידין".',
      en: 'In the Ulam, by the door of the Heichal, stood two tables: one of marble, where the new Lechem HaPanim was put on its way in, and one of gold, for the old bread coming out, because in holiness we go up and never down.',
    },
    source: 'רמב"ם בית הבחירה ג, טז; מנחות יא, ז',
  },
  malteraot: {
    name: { he: 'מלתריות של מילא', en: 'The Oak Lintels' },
    text: {
      he: 'לפתח האולם, ארבעים אמה גובה ועשרים רוחב, לא היו דלתות. מעליו היו חמש קורות של עץ אלון (מילא), כל אחת עודפת על שמתחתיה אמה מכל צד, והעליונה ארוכה שלושים אמה. בין קורה לקורה היה נדבך של אבנים. על כותלי האולם היו רובדים: אמה חלקה ורובד של שלוש אמות, עד למעלה.',
      en: 'The opening of the Ulam, forty amot high and twenty wide, had no doors. Above it were five oak beams, each one an amah longer on each side than the one below, the top one thirty amot long, with a course of stones between each. Up the Ulam\'s walls ran ledges: an amah plain and a three-amah ledge, all the way to the top.',
    },
    source: 'רמב"ם בית הבחירה ד, ח-ט; מידות ג, ז',
  },
  pishpashim: {
    name: { he: 'הפשפשים', en: 'The Two Small Doors' },
    text: {
      he: 'משני צידי השער הגדול של ההיכל היו שני פשפשים, דלתות קטנות. בצפוני נכנס כהן בבוקר אל תא קטן שבין הכתלים, ומן התא אל ההיכל, ופתח את השער הגדול מבפנים. בדרומי לא נכנס אדם מעולם, ועליו אמר יחזקאל: "השער הזה סגור יהיה, לא ייפתח".',
      en: 'On either side of the great gate of the Heichal was a small door. Each morning a kohen went in through the northern one to a small cell between the walls, and from the cell into the Heichal, and opened the great gate from inside. No one ever went through the southern one; of it Yechezkel said, "This gate shall be shut, it shall not be opened."',
    },
    source: 'רמב"ם בית הבחירה ד, ו; מידות ד, ב-ג; יחזקאל מד, ב',
  },
  gezuztra: {
    name: { he: 'הגזוזטרא', en: 'The Women\'s Balcony' },
    text: {
      he: 'עזרת הנשים הייתה מוקפת גזוזטרא, מרפסת, כדי שהנשים יראו מלמעלה והאנשים מלמטה, ולא יתערבבו, בייחוד בשמחת בית השואבה. עלו אליה במדרגות הסגורות שליד השער המזרחי. צורת המדרגות ומקומן הם השערה.',
      en: 'Ezrat Nashim was surrounded by a balcony, so the women could watch from above and the men from below without mixing, above all at the Simchat Beit HaSho\'evah. Climb the closed stair beside the east gate; its form and place are a guess.',
    },
    source: 'רמב"ם בית הבחירה ה, ט; מידות ב, ה; סוכה נא ע"ב',
  },
  'lishkat-kli-shir-0': {
    name: { he: 'לשכות כלי השיר', en: 'The Chambers of the Instruments' },
    text: {
      he: 'מתחת לעזרת ישראל היו לשכות שנפתחו לעזרת הנשים. שם הניחו הלויים את הכינורות, הנבלים, המצלתיים וכל כלי השיר. משם עלו לדוכן, שעליו עמדו בשעה שאמרו שירה על הקרבן.',
      en: 'Under Ezrat Yisrael were chambers that opened into Ezrat Nashim. Here the Levi\'im kept their lyres, harps, cymbals and all the instruments of song. From here they went up to the Duchan, where they stood to sing over the korbanot.',
    },
    source: 'רמב"ם בית הבחירה ו, ו; מידות ב, ו',
  },
  'lishkat-kli-shir-1': {
    name: { he: 'לשכות כלי השיר', en: 'The Chambers of the Instruments' },
    text: {
      he: 'מתחת לעזרת ישראל היו לשכות שנפתחו לעזרת הנשים. שם הניחו הלויים את הכינורות, הנבלים, המצלתיים וכל כלי השיר. משם עלו לדוכן, שעליו עמדו בשעה שאמרו שירה על הקרבן.',
      en: 'Under Ezrat Yisrael were chambers that opened into Ezrat Nashim. Here the Levi\'im kept their lyres, harps, cymbals and all the instruments of song. From here they went up to the Duchan, where they stood to sing over the korbanot.',
    },
    source: 'רמב"ם בית הבחירה ו, ו; מידות ב, ו',
  },
  'lishkat-hagazit': {
    name: { he: 'לשכת הגזית', en: 'Lishkat HaGazit (Hall of Hewn Stone)' },
    text: {
      he: 'כאן ישבה הסנהדרין הגדולה, שבעים ואחד חכמים, בחצי גורן עגולה כדי שיראו זה את זה, ופסקה את דיני התורה לכל ישראל. לפניהם ישבו שני סופרי הדיינים ושלוש שורות של עשרים ושלושה תלמידים. הלשכה הייתה גדולה כמו בסילקי, חציה קודש וחציה חול, ולה שני פתחים, אחד לקודש ואחד לחול. הסנהדרין ישבו רק בחצי של החול, כי אסור לשבת בעזרה. בחצי של הקודש עשו הכהנים את הפייס.',
      en: 'The Great Sanhedrin of 71 sages sat here in a half circle, so they could all see each other, and decided Torah law for all of Israel. Before them sat two scribes and three rows of 23 students. The hall was as big as a basilica, half holy and half not, with a door to each side. The Sanhedrin sat only in the outer half, because no one may sit in the Azara. In the holy half the kohanim held the payis (lottery).',
    },
    source: 'רמב"ם בית הבחירה ה, יז; ז, ו; סנהדרין ד, ג-ד; יומא כה ע"א',
  },
  'lishkat-hagolah': {
    name: { he: 'לשכת הגולה', en: 'Lishkat HaGolah (the Well Chamber)' },
    text: {
      he: 'כאן היה בור מים, ועליו גלגל ששאבו בו מים לכל צורכי העזרה. היא עמדה בצפון העזרה, בין לשכת הגזית ללשכת העץ.',
      en: 'There was a well here, with a wheel for drawing water for everything needed in the Azara. It stood on the north of the Azara, between Lishkat HaGazit and Lishkat HaEitz.',
    },
    source: 'רמב"ם בית הבחירה ה, יז; מידות ה, ד',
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
      he: 'משפחת אבטינס הכינה כאן את הקטורת מאחד עשר סממנים, וידעה סוד שגרם לעשן לעלות ישר כמקל. לאורך הקיר הדרומי עומדים השקים של אחד עשר הסממנים. במאזניים שוקלים כל סממן מול משקולות אבן, לפי מגילת הסממנים: שלוש מאות שישים ושמונה מנה לשנה, כמאה חמישים ושישה קילוגרם. מה שנשקל עומד בקערות על השולחן. בשוקת שליד הקיר המערבי משפים את הציפורן ושורים אותה ביין. במכתשת הנחושת שוחקים, ובקערה הגדולה מערבים. בכד הכסף ובכד הזהב שליד הדלת שומרים את הקטורת המוכנה, ומכד הכסף ממלאים בכל יום את הכף. (במקדש זו הייתה עלייה, כאן היא בקומת הקרקע כדי שאפשר יהיה לבקר בה.)',
      en: 'The Avtinas family prepared the ketoret here from eleven spices, and knew a secret that made its smoke rise straight up like a stick. Along the south wall stand the sacks of the eleven spices. On the balance each spice is weighed against stones, by the megillah of the spices: three hundred and sixty-eight maneh for a year, some hundred and fifty-six kilograms. What was weighed stands in bowls on the table. In the trough by the west wall the tziporen is rubbed clean and soaked in wine. In the bronze mortar the spices are ground, and in the great basin mixed. The silver and gold jars by the door hold the ketoret that is ready, and from the silver one the kaf is filled each day. (It was an upper room; here it is on the ground floor so you can visit.)',
    },
    source: 'יומא ג, יא; כריתות ו ע"א; מידות א, א',
  },
  'lishkat-hamedichin': {
    name: { he: 'לשכת המדיחין', en: 'Lishkat HaMedichin (the Washing Chamber)' },
    text: {
      he: 'כאן שטפו את קרבי הקרבנות לפני שהעלו אותם על המזבח. ממנה עלתה מסיבה (מדרגות) לגג לשכת הפרווה. נסו לעלות!',
      en: 'Here the innards of the korbanot were washed before being brought up to the Mizbeach. From it a stair went up to the roof of Lishkat HaParvah. Try climbing it!',
    },
    source: 'רמב"ם בית הבחירה ה, יז',
  },
  'lishkat-haparvah': {
    name: { he: 'לשכת הפרווה', en: 'Lishkat HaParvah (the Hides Chamber)' },
    text: {
      he: 'כאן מלחו את עורות הקרבנות. על גגה היה בית הטבילה שבו טבל הכהן הגדול ביום הכיפורים, ועלו אליו במדרגות מלשכת המדיחין. המעקה סביב הגג הוא השערה.',
      en: 'Here the hides of the korbanot were salted. On its roof was the mikveh where the Kohen Gadol immersed on Yom Kippur, reached by the stair from Lishkat HaMedichin. The parapet round the roof is our assumption.',
    },
    source: 'רמב"ם בית הבחירה ה, יז; יומא ג, ג',
  },
  'lishkat-hamelach': {
    name: { he: 'לשכת המלח', en: 'Lishkat HaMelach (the Salt Chamber)' },
    text: {
      he: 'כאן שמרו את המלח, כי על כל קרבן נותנים מלח: "על כל קרבנך תקריב מלח". בשלושה מקומות מלחו: כאן את עורות הקדשים, על הכבש את האיברים, ובראש המזבח את הקומץ, הלבונה, המנחות הנשרפות ועולת העוף. המלח בא משל ציבור.',
      en: 'Salt was kept here, because salt was put on every korban: "with all your offerings you shall offer salt". Salting was done in three places: here the hides of the holy korbanot, on the kevesh the limbs, and on top of the Mizbeach the kometz, the levonah, the menachot that are burnt and the bird olah. The salt was paid for by the community.',
    },
    source: 'רמב"ם בית הבחירה ה, יז; איסורי מזבח ה, יא-יג; ויקרא ב, יג',
  },
  'beit-hamoked': {
    name: { he: 'בית המוקד', en: 'Beit HaMoked (the Fire House)' },
    text: {
      he: 'בית גדול עם כיפה ואש דולקת, בין העזרה לחיל, ומוקף רובדי אבן. היו לו שני פתחים, אחד לעזרה ואחד לחיל. כאן ישנו הכהנים ששמרו בלילה, הזקנים על רובדי האבן והצעירים על הרצפה, ומפתחות העזרה בידם. בארבע פינותיו היו ארבע לשכות קטנות, שתיים בקודש ושתיים בחול, ו"ראשי פספסין" (אבני סימון ברצפה) הבדילו בין הקודש לחול.',
      en: 'A large domed hall with a fire, between the Azara and the Cheil, lined with stone ledges. It had two doors, one into the Azara and one out to the Cheil. Kohanim on night watch slept here, the elders on the stone ledges and the young ones on the floor, and they kept the keys of the Azara. Four small chambers stood in its corners, two holy and two not, and marker stones in the floor showed where the holy part ended.',
    },
    source: 'רמב"ם בית הבחירה ה, ט-י; ח, ה; מידות א, ו-ח',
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
    name: { he: 'בית הטבילה', en: 'Beit HaTevilah (the Mikveh)' },
    text: {
      he: 'מכאן ירדו במדרגות מתחת לבירה אל בית הטבילה, ונרות דולקים מכאן ומכאן. כהן שנטמא בלילה ירד, טבל כל גופו במקווה, עלה ונסתפג, וחזר להתחמם ליד המדורה. מקווה צריך להחזיק לפחות ארבעים סאה, אמה על אמה ברום שלוש אמות.',
      en: 'From here stairs went down under the Birah to the mikveh, with lamps burning on either side. A kohen who became impure at night went down, immersed his whole body, came up and dried himself, and came back to warm up by the fire. A mikveh must hold at least forty se\'ah: one amah by one amah, three amot deep.',
    },
    source: 'מידות א, ו, ט; תמיד א, א; עירובין ד ע"ב',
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
      he: 'כאן כהנים בעלי מום בדקו את העצים, וכל עץ שנמצאה בו תולעת לא עלה על המזבח. הנחה שלנו: בבוקר הכהן מביא מכאן את גזרי העצים למערכה. המשנה אומרת רק "התחילו מעלין בגזירין", ולא מאיפה הביאו אותם.',
      en: 'Kohanim with blemishes checked the wood here; any wood with a worm in it could not go on the Mizbeach. Our assumption: in the morning the Kohen takes the logs for the fire from here. The Mishnah only says "they began bringing up the logs", not where from.',
    },
    source: 'מידות ב, ה; תמיד ב, ג (מקום העצים לסידור המערכה: הנחה)',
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
  cell: { he: 'התא שליד ההיכל', en: 'The cell beside the Heichal' },
  heichal: { he: 'ההיכל', en: 'The Heichal' },
  kodeshHaKodashim: { he: 'קודש הקדשים', en: 'Kodesh HaKodashim' },
  'lishkat-hagazit': { he: 'לשכת הגזית', en: 'Lishkat HaGazit' },
  'beit-hamoked': { he: 'בית המוקד', en: 'Beit HaMoked' },
  'beit-hanitzotz': { he: 'בית הניצוץ', en: 'Beit HaNitzotz' },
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
  'beit-hanitzotz': { he: 'בית הניצוץ', en: 'Beit HaNitzotz' },
  'kevesh-katan': { he: 'הכבשים הקטנים', en: 'The Small Ramps' },
};

// The 13 shofarot (Shekalim 6:5): one card each, built from what was written on it
{
  const what: [string, string, string][] = [
    ['תקלין חדתין', 'New Shekels', 'כאן נתנו את מחצית השקל של השנה הזאת, שממנה קנו את קרבנות הציבור.|Here people gave this year\'s half-shekel, which paid for the offerings of the whole people.'],
    ['תקלין עתיקין', 'Old Shekels', 'כאן נתנו מי שלא נתן בשנה שעברה את מחצית השקל שלה.|Here people gave a half-shekel they still owed from last year.'],
    ['קינין', 'Bird Pairs', 'כאן נתנו כסף לזוגות תורים או בני יונה, אחד לחטאת ואחד לעולה.|Here people gave money for pairs of birds, one for a chatat and one for an olah.'],
    ['גוזלי עולה', 'Young Birds for an Olah', 'כאן נתנו כסף לבני יונה שכולם עולות.|Here people gave money for young birds that are all brought as olot.'],
    ['עצים', 'Wood', 'כאן נתנו כסף לעצים למערכה שעל המזבח.|Here people gave money for wood for the fire on the Mizbeach.'],
    ['לבונה', 'Levonah', 'כאן נתנו כסף ללבונה.|Here people gave money for levonah (frankincense).'],
    ['זהב לכפורת', 'Gold for the Kaporet', 'כאן נתנו זהב לכלי השרת.|Here people gave gold for the vessels of the Mikdash.'],
  ];
  for (let k = 0; k < 13; k++) {
    const [he, en, t] = what[k] ?? ['נדבה', 'Nedavah', 'כאן נתנו כסף לנדבה, ובו קנו עולות שכולן לה׳.|Here people gave a free-will gift, which bought olot burnt entirely on the Mizbeach.'];
    const [the, ten] = t.split('|');
    ITEMS[`shofar-${k}`] = {
      name: { he: `שופר: ${he}`, en: `Collection chest: ${en}` },
      text: {
        he: `אחד משלושה עשר השופרות, תיבות שצורתן כמו שופר: צרות למעלה ורחבות למטה, כדי שאיש לא יוכל להכניס יד ולגנוב. ${the}`,
        en: `One of the thirteen shofarot, chests shaped like a shofar: narrow on top and wide below, so no one could reach in and steal. ${ten}`,
      },
      source: 'שקלים ו, ה; רמב"ם הלכות שקלים ב, ב',
    };
  }
}
