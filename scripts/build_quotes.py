#!/usr/bin/env python3
"""
Build src/scenario/quotes.ts: the short line from the Torah or the Mishnah that is read
aloud at each scenario step, cut word for word out of Sefaria's texts (the same export
the Shir shel Yom uses, storage.googleapis.com/sefaria-export).

Each line names its place and its first and last words (letters only, no nikud); the
script finds them in the text and keeps the nikud, without the cantillation marks.
The Name is shown as ה׳ and read aloud as "השם".

    python3 scripts/build_quotes.py
"""
import json
import re
import unicodedata
import urllib.request
from pathlib import Path

BASE = 'https://storage.googleapis.com/sefaria-export/json/'
WORKS = {
    'Shemot': ('Tanakh/Torah/Exodus', 'שמות', 'Shemot'),
    'Vayikra': ('Tanakh/Torah/Leviticus', 'ויקרא', 'Vayikra'),
    'Bamidbar': ('Tanakh/Torah/Numbers', 'במדבר', 'Bamidbar'),
    'Devarim': ('Tanakh/Torah/Deuteronomy', 'דברים', 'Devarim'),
    'Tamid': ('Mishnah/Seder Kodashim/Mishnah Tamid', 'משנה תמיד', 'Mishnah Tamid'),
    'DivreiHayamimB': ('Tanakh/Writings/II Chronicles', 'דברי הימים ב', 'II Divrei HaYamim'),
    'Yoma': ('Mishnah/Seder Moed/Mishnah Yoma', 'משנה יומא', 'Mishnah Yoma'),
    'Keritot': ('Talmud/Bavli/Seder Kodashim/Keritot', 'כריתות', 'Keritot'),  # by daf and segment: 6a:15
    'YerushalmiYoma': ('Talmud/Yerushalmi/Seder Moed/Jerusalem Talmud Yoma', 'ירושלמי יומא', 'Yerushalmi Yoma'),  # by chapter, halachah and segment: 4:5:2
    'Pesachim': ('Mishnah/Seder Moed/Mishnah Pesachim', 'משנה פסחים', 'Mishnah Pesachim'),
}

# step ids, place (work chapter:verse), first words, last words, English
LINES = [
    (['lm-wake'], 'Tamid 1:2', 'מי שהוא רוצה', 'יבא הממנה', 'Whoever wants to clear the Mizbeach rises early and immerses before the memuneh comes.'),
    (['payis1'], 'Tamid 1:2', 'הממנה בא ודופק', 'יבא ויפיס', 'The memuneh comes and knocks, and they open for him. He says: whoever has immersed, come and cast lots.'),
    (['kiyor', 'ba-kiyor'], 'Shemot 30:19', 'ורחצו', 'רגליהם', 'Aharon and his sons shall wash their hands and their feet from it.'),
    (['deshen'], 'Vayikra 6:3', 'והרים את הדשן', 'אצל המזבח', 'He shall lift the ashes of what the fire consumed of the olah on the Mizbeach, and put them beside the Mizbeach.'),
    (['maarachah'], 'Vayikra 6:6', 'אש תמיד', 'לא תכבה', 'A fire shall burn on the Mizbeach always; it shall not go out.'),
    (['payis2'], 'Tamid 3:1', 'אמר להם הממנה', 'מי זורק', 'The memuneh said to them: come and cast lots, who slaughters, who throws the blood.'),
    (['barkai'], 'Tamid 3:2', 'צאו וראו', 'ברקאי', 'Go out and see if the time to slaughter has come. If it has, the one who sees says: Barkai!'),
    (['lamb'], 'Tamid 3:3', 'צאו והביאו', 'הטלאים', 'Go and bring a lamb from the Chamber of the Lambs.'),
    (['gates'], 'Tamid 3:7', 'לא היה שוחט', 'שנפתח', 'The one who slaughters did not slaughter until he heard the sound of the great gate opening.'),
    (['neirot5'], 'Tamid 3:9', 'נכנס ומצא', 'את השאר', 'He went in and found the two eastern lamps burning; he cleaned out the rest.'),
    (['shechita', 'ba-lamb'], 'Bamidbar 28:4', 'את הכבש אחד', 'הערבים', 'The one lamb you shall offer in the morning, and the second lamb in the afternoon.'),
    (['neirot2'], 'Tamid 6:1', 'מדשן את המזרחי', 'בין הערבים', 'He cleans the eastern lamp and leaves the western one burning, for from it he lights the Menorah in the afternoon.'),
    (['evarim', 'ba-evarim'], 'Tamid 4:3', 'הלכו ונתנום', 'ומלחום', 'They went and laid them on the lower half of the kevesh, on its west side, and salted them.'),
    (['shema'], 'Tamid 5:1', 'אמר להם הממנה', 'שמוע ויאמר', 'The memuneh said to them: say one blessing; and they did. They read the Ten Commandments, Shema, VeHayah im shamoa and Vayomer.'),
    (['ketoret'], 'Tamid 5:6', 'אין אדם שומע', 'המגרפה', 'No one in Yerushalayim could hear his friend for the sound of the magrefah.'),
    (['ba-ketoret', 'yk-ketoret3'], 'Shemot 30:8', 'ובהעלת', 'לדרתיכם', 'When Aharon lights the lamps in the afternoon he shall burn it, a ketoret always before Hashem, for all your generations.'),
    (['birkat'], 'Bamidbar 6:23', 'כה תברכו', 'אמור להם', 'This is how you shall bless the children of Israel: say to them.'),
    (['haktarah', 'ba-haktarah', 'yk-haktarah', 'yk-haktarah2'], 'Tamid 7:3', 'שחה לנסך', 'בשיר', 'He bent down to pour the wine; the segan waved the cloths, Ben Arza struck the cymbal, and the Levi\'im began the song.'),
    (['ba-shechita', 'yk-tamid2'], 'Tamid 4:1', 'של בין הערבים', 'טבעת שניה', 'The afternoon Tamid was slaughtered at the north-east corner, at the second ring.'),
    (['ba-neirot', 'yk-neirot3'], 'Shemot 27:20', 'שמן זית', 'נר תמיד', 'Pure olive oil, crushed, for the light, to raise up a lamp always.'),
    (['k-olah'], 'Vayikra 1:4', 'וסמך', 'לכפר עליו', 'He shall lean his hand on the head of the olah, and it will be accepted for him, to atone for him.'),
    (['k-chatat'], 'Vayikra 4:29', 'וסמך', 'העלה', 'He shall lean his hand on the head of the chatat, and slaughter the chatat where the olah is slaughtered.'),
    (['k-asham'], 'Vayikra 5:25', 'ואת אשמו', 'אל הכהן', 'He shall bring his asham to Hashem, a ram without blemish, to the Kohen.'),
    (['k-shelamim'], 'Vayikra 3:2', 'וסמך', 'ושחטו', 'He shall lean his hand on the head of his korban and slaughter it.'),
    (['k-todah'], 'Vayikra 7:12', 'אם על תודה', 'בלולת בשמן', 'If he offers it as a thanksgiving, he shall offer with it unleavened loaves mixed with oil.'),
    (['k-bechor'], 'Bamidbar 18:17', 'את דמם', 'תקטיר', 'Their blood you shall throw on the Mizbeach, and their fat you shall burn.'),
    (['k-maaser'], 'Vayikra 27:32', 'וכל מעשר', 'קדש', 'Every tenth of the cattle and the flock, whatever passes under the rod, the tenth shall be holy.'),
    (['k-olat-haof'], 'Vayikra 1:15', 'והקריבו', 'קיר המזבח', 'The Kohen shall bring it to the Mizbeach, nip off its head, and its blood shall be drained on the wall of the Mizbeach.'),
    (['k-chatat-haof'], 'Vayikra 5:9', 'והזה', 'יסוד המזבח', 'He shall sprinkle of the blood of the chatat on the wall of the Mizbeach, and the rest of the blood shall be drained at the base.'),
    (['k-minchah'], 'Vayikra 2:1', 'ונפש כי תקריב', 'לבנה', 'When a person brings a minchah, his korban shall be fine flour; he shall pour oil on it and put levonah on it.'),
    (['lm-korbanot'], 'Vayikra 1:2', 'אדם כי יקריב', 'קרבנכם', 'When any of you brings a korban to Hashem, from the cattle or from the flock you shall bring your korban.'),
    (['k-nazir'], 'Bamidbar 6:18', 'וגלח הנזיר', 'השלמים', 'The nazir shall shave his consecrated head at the entrance of the Ohel Moed, and put the hair on the fire under the shelamim.'),
    (['lm-sleep'], 'Tamid 1:1', 'בית המוקד כפה', 'בידם', 'Beit HaMoked was a domed hall, a great house, with stone ledges all around; the elders slept there with the keys of the Azara.'),
    (['sh-musaf'], 'Bamidbar 28:9', 'וביום השבת', 'תמימם', 'And on the Shabbat day, two lambs in their first year, without blemish.'),
    (['sh-lechem'], 'Shemot 25:30', 'ונתת', 'תמיד', 'You shall put the Lechem HaPanim on the Shulchan before Me always.'),
    (['sh-bazichin'], 'Vayikra 24:7', 'ונתת', 'לאזכרה', 'You shall put pure levonah on each row, and it shall be for the bread a remembrance.'),
    (['sh-shir'], 'Devarim 32:1', 'האזינו', 'אמרי פי', 'Listen, O heavens, and I will speak; hear, O earth, the words of my mouth.'),
    (['lm-eat'], 'Vayikra 24:9', 'והיתה', 'במקום קדש', 'It shall be for Aharon and his sons, and they shall eat it in a holy place.'),
    (['sh-bracha'], 'Tamid 5:1', 'ובשבת', 'היוצא', 'And on Shabbat they add one blessing for the outgoing mishmar.'),
    (['sh-home'], 'DivreiHayamimB 23:8', 'באי השבת', 'יוצאי השבת', 'Those coming in on Shabbat with those going out on Shabbat.'),
    # Yom Kippur
    (['yk-erev'], 'Yoma 1:5', 'משביעין אנו עליך', 'שאמרנו לך', 'We make you swear by the One who made His Name dwell in this House, that you will not change anything of all that we told you.'),
    (['yk-night'], 'Yoma 1:7', 'בקש להתנמנם', 'על הרצפה', 'If he wanted to doze, young Kohanim would snap their middle finger before him and say: my master, Kohen Gadol, stand up and cool off once on the floor.'),
    (['yk-t1'], 'Yoma 3:4', 'פרסו סדין', 'ונסתפג', 'They spread a linen sheet between him and the people. He undressed, went down and immersed, came up and dried himself.'),
    (['yk-shechita'], 'Yoma 3:4', 'הביאו לו את התמיד', 'על ידו', 'They brought him the Tamid; he cut it, and another finished the shechita for him.'),
    (['yk-ketoret1'], 'Yoma 3:4', 'נכנס להקטיר', 'את הנרות', 'He went in to burn the morning ketoret and to tend the lamps.'),
    (['yk-neirot'], 'Shemot 30:7', 'והקטיר עליו', 'יקטירנה', 'Aharon shall burn ketoret of spices on it every morning; when he tends the lamps he shall burn it.'),
    (['yk-musaf1'], 'Bamidbar 29:8', 'והקרבתם עלה', 'יהיו לכם', 'You shall offer an olah to Hashem, a pleasing scent: one par, one ram, seven lambs in their first year, without blemish.'),
    (['yk-t2'], 'Vayikra 16:4', 'כתנת בד קדש', 'ולבשם', 'He shall wear a holy linen tunic, linen trousers, a linen sash and a linen turban; they are holy garments; he shall bathe his body in water and put them on.'),
    (['yk-vidui1'], 'Vayikra 16:6', 'והקריב אהרן', 'ובעד ביתו', 'Aharon shall bring his own par of the chatat and atone for himself and for his household.'),
    (['yk-goralot'], 'Vayikra 16:8', 'ונתן אהרן', 'לעזאזל', 'Aharon shall put lots on the two goats: one lot for Hashem and one lot for Azazel.'),
    (['yk-vidui2'], 'Yoma 4:2', 'אנא השם', 'קדושיך', 'Please, Hashem, I have sinned, done wrong and rebelled before You, I and my household and the sons of Aharon, Your holy people.'),
    (['yk-ketoret2'], 'Vayikra 16:12', 'ולקח מלא המחתה', 'מבית לפרכת', 'He shall take a machta full of burning coals from the Mizbeach before Hashem, and two handfuls of fine ketoret of spices, and bring it inside the Parochet.'),
    (['yk-dam-par'], 'Yoma 5:3', 'נטל את הדם', 'אחת ושבע', 'He took the blood from the one stirring it, went in where he had gone in, stood where he had stood, and sprinkled once upward and seven times downward… and so he would count: one, one and one, one and two… one and seven.'),
    (['yk-dam-sair'], 'Vayikra 16:15', 'ושחט את שעיר', 'אל מבית לפרכת', 'He shall slaughter the goat of the chatat that is for the people, and bring its blood inside the Parochet.'),
    (['yk-parochet'], 'Yoma 5:4', 'נטל דם הפר', 'מבחוץ', 'He took the par\'s blood and put down the goat\'s, and sprinkled from it on the Parochet opposite the Aron, from outside.'),
    (['yk-hazahav'], 'Vayikra 16:18', 'ויצא אל המזבח', 'סביב', 'He shall go out to the Mizbeach that is before Hashem and atone for it; he shall take of the blood of the par and of the goat and put it on the karnot of the Mizbeach all around.'),
    (['yk-azazel'], 'Vayikra 16:21', 'וסמך אהרן', 'המדברה', 'Aharon shall lean both his hands on the head of the live goat and confess over it all the sins of the children of Israel… and send it away to the desert.'),
    (['yk-eimurim'], 'Vayikra 16:25', 'ואת חלב החטאת', 'המזבחה', 'The fat of the chatat he shall burn on the Mizbeach.'),
    (['yk-kriah'], 'Yoma 7:1', 'בא לו כהן גדול לקרות', 'משלו', 'The Kohen Gadol came to read. If he wished to read in the linen garments he read; if not, he read in a white robe of his own.'),
    (['yk-t3', 'yk-t5'], 'Vayikra 16:24', 'ורחץ את בשרו', 'את בגדיו', 'He shall bathe his body in water in a holy place and put on his garments.'),
    (['yk-musaf2'], 'Vayikra 16:24', 'ויצא ועשה', 'ובעד העם', 'He shall go out and offer his olah and the olah of the people, and atone for himself and for the people.'),
    (['yk-t4'], 'Vayikra 16:23', 'ובא אהרן', 'והניחם שם', 'Aharon shall come into the Ohel Moed and take off the linen garments that he wore when he went into the Kodesh, and leave them there.'),
    (['yk-hotzaah'], 'Yoma 7:4', 'נכנס להוציא', 'המחתה', 'He went in to bring out the kaf and the machta.'),
    (['yk-home'], 'Yoma 7:4', 'הביאו לו בגדי עצמו', 'מן הקדש', 'They brought him his own clothes and he put them on; they walked him to his house, and he made a celebration for his friends, for having come out of the Kodesh in peace.'),
    # erev Pesach
    (['p-bechirah'], 'Shemot 12:5', 'שה תמים', 'תקחו', 'Your lamb shall be without blemish, a male in its first year; take it from the sheep or from the goats.'),
    (['p-tamid'], 'Pesachim 5:1', 'בערבי פסחים', 'בשמנה ומחצה', 'On the eve of Pesach the Tamid was slaughtered at seven and a half hours and offered at eight and a half.'),
    (['p-kat'], 'Pesachim 5:5', 'נכנסה כת הראשונה', 'הריעו ותקעו', 'The first group went in, the Azara was filled, and the doors of the Azara were locked. They blew tekiah, teruah, tekiah.'),
    (['p-shechita'], 'Pesachim 5:6', 'שחט ישראל', 'כנגד היסוד', 'A Yisrael slaughtered and the Kohen received; he gave it to his fellow and his fellow to his fellow; the Kohen nearest the Mizbeach threw it once opposite the yesod.'),
    (['p-hafshatah'], 'Pesachim 5:9', 'וכל מי שאין לו מקום', 'ותולה ומפשיט', 'Whoever had no place to hang and flay: thin smooth poles were there; he put it on his shoulder and his friend\'s shoulder, hung it and flayed it.'),
    (['p-yetziah'], 'Shemot 12:8', 'ואכלו את הבשר', 'יאכלהו', 'They shall eat the meat on this night, roasted over fire, with matzot; with bitter herbs they shall eat it.'),
    # Beit Avtinas makes the ketoret
    (['av-megillah'], 'Shemot 30:34', 'קח לך סמים', 'ולבנה זכה', 'Take for yourself spices: nataf, shechelet and chelbenah, spices and pure levonah.'),
    (['av-tziporen'], 'Keritot 6a:16', 'בורית כרשינה', 'שתהא עזה', 'Borit karshina, with which the tziporen is rubbed so that it is beautiful; wine of Kafrisin, in which the tziporen is soaked so that it is strong.'),
    # the Yerushalmi's wording, seventy of each (asked for by the user); the Bavli (Keritot 6a) has "שבעים של שבעים מנה"
    (['av-mishkal'], 'YerushalmiYoma 4:5:2', 'הצרי והציפורן', 'שבעים מנה', 'The tzori, the tziporen, the chelbenah and the levonah: a weight of seventy maneh of each.'),
    (['av-shechikah'], 'Keritot 6b:4', 'וכשהוא שוחק', 'היטב הדק', 'And when he grinds he says: fine and well, well and fine.'),
    (['av-iruv'], 'Shemot 30:35', 'ועשית אתה', 'קדש', 'You shall make of it ketoret, blended as by a perfumer, salted, pure, holy.'),
    (['av-siyum'], 'Shemot 30:36', 'ושחקת ממנה', 'תהיה לכם', 'You shall grind some of it fine, and put some of it before the testimony in the Ohel Moed; it shall be most holy to you.'),
]

NAME = re.compile('י[֑-ׇ]*ה[֑-ׇ]*ו[֑-ׇ]*ה[֑-ׇ]*')
CANT = re.compile('[֑-ֽ֯׀׃]')  # cantillation, meteg, paseq, sof pasuq
LETTERS = re.compile('[^א-ת]')

cache: dict = {}


def text(work: str) -> list:
    if work not in cache:
        url = BASE + urllib.request.quote(WORKS[work][0]) + '/Hebrew/merged.json'
        with urllib.request.urlopen(url) as r:
            cache[work] = json.load(r)['text']
    return cache[work]


def bare(w: str) -> str:
    # ktiv chaser for matching: no nikud, and no vav/yod that the full spelling adds
    return LETTERS.sub('', w)


def clean(s: str) -> str:
    s = re.sub('<[^>]+>', '', s).replace('&nbsp;', ' ').replace('&thinsp;', ' ')
    s = re.sub(r'\{[^}]*\}', '', s)
    s = re.sub(r'\*\([^)]*\)', '', s)
    s = unicodedata.normalize('NFC', s)
    s = CANT.sub('', s)
    s = s.replace('־', ' ').replace('׀', ' ')  # maqaf and paseq: separate words
    return re.sub(r'\s+', ' ', s).strip()


def loose(a: str, b: str) -> bool:
    """Same word, allowing the full and the defective spelling (extra vav or yod)."""
    return a == b or a.replace('ו', '').replace('י', '') == b.replace('ו', '').replace('י', '')


def place_of(ref: str) -> tuple:
    """Chapter and verse; of a daf, its page (2a is the third in the export) and segment."""
    m = re.fullmatch(r'(\d+)([ab]):(\d+)', ref)
    if m:
        return 2 * int(m[1]) - 1 + (m[2] == 'b'), int(m[3])
    return tuple(map(int, ref.split(':')[:2]))


def cut(work: str, ref: str, first: str, last: str) -> str:
    ch, v = place_of(ref)
    verse = text(work)[ch - 1][v - 1]
    if ref.count(':') == 2:
        verse = verse[int(ref.split(':')[2]) - 1]
    words = clean(verse).split(' ')
    b = [bare(w) for w in words]
    f = first.split()
    l = last.split()
    i = next(i for i in range(len(b)) if all(loose(b[i + k], f[k]) for k in range(len(f)) if i + k < len(b)))
    j = next(j for j in range(i, len(b)) if all(j + k < len(b) and loose(b[j + k], l[k]) for k in range(len(l)))) + len(l)
    out = ' '.join(words[i:j]).rstrip(',.:;׃')
    # Sefaria points it as at a pause; read here like the word before it (asked for by the user)
    out = out.replace('וְתָקָעוּ', 'וְתָקְעוּ')
    # "kodesh kadashim", a wide kamatz (asked for by the user); and a maneh, as the weight is said
    return out.replace('קֹדֶשׁ קׇדָשִׁים', 'קֹדֶשׁ קָדָשִׁים').replace('שִׁבְעִים מְנָה', 'שִׁבְעִים מָנֶה')


def ts(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def main() -> None:
    rows = []
    for ids, place, first, last, en in LINES:
        work, ref = place.split(' ')
        he = cut(work, ref, first, last)
        shown = NAME.sub('ה׳', he)
        spoken = NAME.sub('השם', he).replace('לַהשם', 'לַשֵּׁם')
        _, src_he, src_en = WORKS[work]
        ch, v = place_of(ref)
        heb = lambda n: HEB[n]
        daf = re.match(r'(\d+)([ab]):', ref)
        at_he = f'{heb(int(daf[1]))} ע"{"א" if daf[2] == "a" else "ב"}' if daf else f'{heb(ch)}, {heb(v)}'
        rows.append((ids, shown, spoken, en, f'{src_he} {at_he}', f'{src_en} {daf[1] + daf[2] if daf else f'{ch}:{v}'}'))
    out = [
        '// Generated by scripts/build_quotes.py from Sefaria\'s texts. Do not edit by hand.',
        "import type { Label } from '../engine/interact';",
        '',
        '/** The short line from the source read aloud at a step: shown with nikud, read aloud as `say`. */',
        'export interface Quote {',
        '  he: string;',
        '  /** As it is read aloud (the Name as "השם"). */',
        '  say: string;',
        '  en: string;',
        '  source: Label;',
        '}',
        '',
        'export const QUOTES: Record<string, Quote> = {',
    ]
    for ids, shown, spoken, en, sh, se in rows:
        for i in ids:
            out.append(f'  {ts(i)}: {{ he: {ts(shown)}, say: {ts(spoken)}, en: {ts(en)}, source: {{ he: {ts(sh)}, en: {ts(se)} }} }},')
    out.append('};')
    Path(__file__).resolve().parent.parent.joinpath('src/scenario/quotes.ts').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'{len(rows)} lines')


HEB = {}
_ones = 'אבגדהוזחט'
_tens = 'יכלמנסעפצ'
for n in range(1, 100):
    t, o = divmod(n, 10)
    s = (_tens[t - 1] if t else '') + (_ones[o - 1] if o else '')
    HEB[n] = {'יה': 'טו', 'יו': 'טז'}.get(s, s)

if __name__ == '__main__':
    main()
