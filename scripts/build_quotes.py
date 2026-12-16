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
    (['shema'], 'Tamid 5:1', 'אמר להם הממנה', 'שמע', 'The memuneh said to them: say one blessing; and they did. They read the Ten Commandments and Shema.'),
    (['ketoret'], 'Tamid 5:6', 'אין אדם שומע', 'המגרפה', 'No one in Yerushalayim could hear his friend for the sound of the magrefah.'),
    (['ba-ketoret'], 'Shemot 30:8', 'ובהעלת', 'קטרת תמיד', 'When Aharon lights the lamps in the afternoon he shall burn it, a ketoret always.'),
    (['birkat'], 'Bamidbar 6:23', 'כה תברכו', 'אמור להם', 'This is how you shall bless the children of Israel: say to them.'),
    (['haktarah', 'ba-haktarah'], 'Tamid 7:3', 'שחה לנסך', 'בשיר', 'He bent down to pour the wine; the segan waved the cloths, Ben Arza struck the cymbal, and the Levi\'im began the song.'),
    (['ba-shechita'], 'Tamid 4:1', 'של בין הערבים', 'טבעת שניה', 'The afternoon Tamid was slaughtered at the north-east corner, at the second ring.'),
    (['ba-neirot'], 'Shemot 27:20', 'שמן זית', 'נר תמיד', 'Pure olive oil, crushed, for the light, to raise up a lamp always.'),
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


def cut(work: str, ref: str, first: str, last: str) -> str:
    ch, v = map(int, ref.split(':'))
    words = clean(text(work)[ch - 1][v - 1]).split(' ')
    b = [bare(w) for w in words]
    f = first.split()
    l = last.split()
    i = next(i for i in range(len(b)) if all(loose(b[i + k], f[k]) for k in range(len(f)) if i + k < len(b)))
    j = next(j for j in range(i, len(b)) if all(j + k < len(b) and loose(b[j + k], l[k]) for k in range(len(l)))) + len(l)
    out = ' '.join(words[i:j]).rstrip(',.:;׃')
    return out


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
        ch, v = map(int, ref.split(':'))
        heb = lambda n: HEB[n]
        rows.append((ids, shown, spoken, en, f'{src_he} {heb(ch)}, {heb(v)}', f'{src_en} {ch}:{v}'))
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
