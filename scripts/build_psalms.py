#!/usr/bin/env python3
"""
Builds src/engine/audio/shir/psalms-data.ts: the seven psalms of the Shir shel
Yom (Mishnah Tamid 7:4), ready to sing and to show as lyrics.

Sources (both public domain, from Sefaria's export bucket):
  Hebrew  "Tanach with Ta'amei Hamikra" (tanach.us, Leningrad Codex), with
          niqqud and te'amim. The niqqud gives the vowels the choir sings;
          the te'amim give the stressed syllable of each word and where each
          verse divides (etnachta, ole veyored).
  English "The Holy Scriptures: A New Translation (JPS 1917)".

Shown text follows the app's style: Hashem's Name as ה׳ / Hashem, אלקים, קה,
and G-d. The two places in Tehillim 82 where "elohim" means judges (82:1b,
82:6) stay as written.

Run:  python3 scripts/build_psalms.py
"""
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/engine/audio/shir/psalms-data.ts'
BASE = 'https://storage.googleapis.com/sefaria-export/json/Tanakh/Writings/Psalms/'
HE_URL = BASE + "Hebrew/Tanach%20with%20Ta'amei%20Hamikra.json"
EN_URL = BASE + 'English/The%20Holy%20Scriptures%20A%20New%20Translation%20JPS%201917.json'

# Sunday .. Shabbat (Mishnah Tamid 7:4)
DAYS = [24, 48, 82, 94, 81, 93, 92]
# The Hallel the Levi'im read while the Pesach is slaughtered (Pesachim 5:7): Tehillim 113-118
HALLEL = [113, 114, 115, 116, 117, 118]

ACCENTS = {chr(c) for c in range(0x0591, 0x05AF + 1)}
METEG = 'ֽ'
SHEVA, HATAF_SEGOL, HATAF_PATACH, HATAF_KAMATZ = 'ְ', 'ֱ', 'ֲ', 'ֳ'
HIRIQ, TZERE, SEGOL, PATACH, KAMATZ = 'ִ', 'ֵ', 'ֶ', 'ַ', 'ָ'
HOLAM, HOLAM_VAV, KUBUTZ, DAGESH = 'ֹ', 'ֺ', 'ֻ', 'ּ'
SHIN_DOT, SIN_DOT, KAMATZ_KATAN = 'ׁ', 'ׂ', 'ׇ'
ATNACH, OLE, MERKHA = '֑', '֫', '֥'
# prepositive / postpositive accents do not sit on the stressed syllable
NOT_STRESS = {'֭', '֮', '֙', '֩', '֠', '֪', '֓'}
LETTERS = re.compile('[א-ת]')
VOWEL = {
    PATACH: ('a', 0), KAMATZ: ('a', 0), HATAF_PATACH: ('a', 1), KAMATZ_KATAN: ('o', 0),
    SEGOL: ('e', 0), TZERE: ('e', 0), HATAF_SEGOL: ('e', 1),
    HIRIQ: ('i', 0), HOLAM: ('o', 0), HOLAM_VAV: ('o', 0), HATAF_KAMATZ: ('o', 1), KUBUTZ: ('u', 0),
}

# Where "elohim" means judges, not Hashem: (psalm, verse, nth occurrence in the verse)
CHOL = {(82, 1, 2), (82, 6, 1)}


def fetch(url):
    with urllib.request.urlopen(url) as r:
        return json.load(r)['text']


def letters_of(word):
    """[(letter, marks)] for a Hebrew word."""
    out = []
    for ch in word:
        if LETTERS.match(ch):
            out.append([ch, ''])
        elif out:
            out[-1][1] += ch
    return out


def consonants(word):
    return ''.join(LETTERS.findall(word))


def is_shem(word):
    return re.fullmatch('[ובלכמש]?יהוה', consonants(word)) is not None


def syllables(word):
    """The sung syllables of one (maqaf-free) word: [(vowel, short, stressed)]."""
    if is_shem(word):  # read as Adonai
        return [('a', 1, 0), ('o', 0, 0), ('a', 0, 1)]
    ls = letters_of(word)
    syl = []
    stress_at = None
    pending = False
    prev_sheva = False
    for i, (ch, marks) in enumerate(ls):
        accent = [m for m in marks if m in ACCENTS and m not in NOT_STRESS]
        if accent:
            pending = True
        v = None
        for m in marks:
            if m in VOWEL:
                v = VOWEL[m]
                if ch == 'ו' and m in (HOLAM, HOLAM_VAV) and i > 0 and not any(x in VOWEL for x in ls[i - 1][1]):
                    v = ('o', 0)  # holam male: the vowel of the letter before
        if ch == 'ו' and v is None and DAGESH in marks and SHEVA not in marks:
            v = ('u', 0)  # shuruk
        if v is None and SHEVA in marks:
            last = i == len(ls) - 1
            if not last and (i == 0 or prev_sheva):
                v = ('e', 1)  # vocal sheva
            prev_sheva = True
        else:
            prev_sheva = False
        if v is not None:
            syl.append([v[0], v[1], 0])
            if pending:
                stress_at = len(syl) - 1
                pending = False
    if not syl:
        return []
    if stress_at is None:
        stress_at = len(syl) - 1
    syl[stress_at][2] = 1
    return [tuple(s) for s in syl]


def strip_marks(word):
    w = ''.join(ch for ch in word if ch not in ACCENTS and ch != METEG and ch != '‍')
    return w


def display_word(word, psalm, verse, counter):
    """How a word is shown on screen."""
    w = strip_marks(word)
    parts = w.split('־')
    out = []
    for p in parts:
        cons = consonants(p)
        if is_shem(p):
            pre = p[: p.index('י')] if 'י' in p else ''
            out.append(pre + 'ה׳')
        elif cons in ('יה',):
            out.append(p.replace('י', 'ק', 1))
        elif 'אלה' in cons and re.fullmatch('[ובלכמשה]?אלה(ים|י|ינו|יך|יו|י|ה)?', cons):
            counter[0] += 1
            if (psalm, verse, counter[0]) in CHOL:
                out.append(p)
            else:
                # the ה of the Name becomes ק
                idx = p.index('ה', p.index('ל'))
                out.append(p[:idx] + 'ק' + p[idx + 1:])
        else:
            out.append(p)
    return '־'.join(out)


def english(text):
    t = re.sub('<[^>]+>', ' ', text)
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r"\b[Tt]he LORD[’']S\b", 'Hashem’s', t)
    t = re.sub(r'\b[Tt]he LORD\b', 'Hashem', t)
    t = re.sub(r"\bLORD[’']S\b", 'Hashem’s', t)
    t = re.sub(r'\bLORD\b', 'Hashem', t)
    t = re.sub(r'\bGOD\b', 'Hashem', t)
    t = re.sub(r'\bGod\b', 'G-d', t)
    return t


def verse_data(psalm, vnum, he, en):
    he = re.sub(r'\S+ \[([^\]]+)\]', r'\1', he)  # read the qere
    he = he.replace('׀', ' ').replace('׃', '')
    words = he.split()
    counter = [0]
    tokens = []
    phrases = [[]]
    for wi, word in enumerate(words):
        tokens.append(display_word(word, psalm, vnum, counter))
        for part in word.split('־'):
            for v, short, st in syllables(part):
                phrases[-1].append([v, short, st, wi])
        nxt = words[wi + 1] if wi + 1 < len(words) else ''
        brk = ATNACH in word or (OLE in word and (MERKHA in word or MERKHA in nxt))
        if brk and wi < len(words) - 1 and phrases[-1]:
            phrases.append([])
    phrases = [p for p in phrases if p]
    return {'he': tokens, 'en': english(en), 'phrases': phrases}


def main():
    he = fetch(HE_URL)
    en = fetch(EN_URL)
    data = []
    for p in DAYS:
        verses = [verse_data(p, i + 1, h, e) for i, (h, e) in enumerate(zip(he[p - 1], en[p - 1]))]
        data.append({'psalm': p, 'verses': verses})
    hallel = {'psalm': HALLEL[0], 'verses': [verse_data(p, i + 1, h, e) for p in HALLEL for i, (h, e) in enumerate(zip(he[p - 1], en[p - 1]))]}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text(
        '// Generated by scripts/build_psalms.py from Sefaria\'s export (public domain:\n'
        "// Hebrew \"Tanach with Ta'amei Hamikra\", English JPS 1917). Do not edit by hand.\n"
        '// phrases: the verse cut at its etnachta / ole veyored; each syllable is\n'
        '// [vowel, short (chataf or vocal sheva), stressed, index of the word in `he`].\n'
        "import type { PsalmData } from './types';\n\n"
        f'export const PSALMS: PsalmData[] = {body};\n\n'
        '/** The Hallel, Tehillim 113-118 as one song (Pesachim 5:7). */\n'
        f'export const HALLEL: PsalmData = {json.dumps(hallel, ensure_ascii=False, separators=(",", ":"))};\n',
        encoding='utf-8',
    )
    n = sum(len(v['verses']) for v in data)
    s = sum(len(ph) for v in data for vv in v['verses'] for ph in vv['phrases'])
    print(f'wrote {OUT.relative_to(ROOT)}: {n} verses, {s} syllables')


if __name__ == '__main__':
    main()
