#!/usr/bin/env python3
"""
Record every line the game reads aloud, ahead of time:
public/voice/<he|en>/<key>.mp3, and public/voice/<lang>/index.json listing them.

Engine "edge" (default): Microsoft's neural voices behind Edge's Read Aloud, through the
edge-tts package (pip install edge-tts); no account or key. Host speech.platform.bing.com.
Engine "google": Google Cloud Text-to-Speech (needs a key, see below).

The lines are the step quotes (src/scenario/quotes.ts) and every Hebrew/English pair
written L('…', '…') in src/scenario/*.ts: what the people say, and the hints the old Kohen
walking with you says. A line's key is a hash of its words (voiceKey in
src/scenario/voice.ts, done the same way here), so a changed line simply gets a new file;
lines with no file are read by the device's own voice.

For Google, the API key comes from a network secret the proxy adds to requests for
texttospeech.googleapis.com (header X-Goog-Api-Key), or from GOOGLE_TTS_KEY.

    python3 scripts/build_voice.py            # record what is missing
    python3 scripts/build_voice.py --list     # only count the lines
    python3 scripts/build_voice.py --engine google
    python3 scripts/build_voice.py --prune    # also delete recordings no line uses any more
"""
import argparse
import base64
import glob
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'voice'
API = 'https://texttospeech.googleapis.com/v1'

# preferred voices, best first (the first one the API offers is used)
VOICES = {
    'he': ['he-IL-Chirp3-HD-Charon', 'he-IL-Chirp3-HD-Orus', 'he-IL-Wavenet-B', 'he-IL-Wavenet-D', 'he-IL-Standard-B'],
    'en': ['en-US-Chirp3-HD-Charon', 'en-US-Wavenet-D', 'en-US-Standard-D'],
}
RATE = {'he': 0.92, 'en': 0.95}
EDGE_VOICE = {'he': 'he-IL-AvriNeural', 'en': 'en-US-AndrewNeural'}
EDGE_RATE = {'he': '-8%', 'en': '-5%'}

STR = r"'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\""
PAIR = re.compile(r'\bL\(\s*(?:' + STR + r')\s*,\s*(?:' + STR + r')\s*\)', re.S)
EMOJI = re.compile('[\U0001F000-\U0001FFFF\u2600-\u27BF\uFE0F\u200d]')


def norm(t: str) -> str:
    """voiceText() in voice.ts."""
    return re.sub(r'\s+', ' ', re.sub('["“”]', '', t)).strip()


def key(t: str) -> str:
    """voiceKey() in voice.ts: FNV-1a over UTF-16 code units, twice."""
    t = norm(t)
    units = [int.from_bytes(t.encode('utf-16-le')[i:i + 2], 'little') for i in range(0, len(t.encode('utf-16-le')), 2)]
    a = 0x811C9DC5
    b = 0x01000193 ^ 0x5BD1E995
    m = 0xFFFFFFFF
    for c in units:
        a = ((a ^ c) * 0x01000193) & m
        b = ((b ^ c) * 0x01000193) & m
        b = ((b ^ (c >> 3)) * 0x01000193) & m
    return f'{a:08x}{b:08x}'


def unescape(s: str) -> str:
    return re.sub(r'\\(.)', lambda m: {'n': '\n'}.get(m.group(1), m.group(1)), s)


def lines() -> dict:
    out = {'he': set(), 'en': set()}
    for f in sorted(glob.glob(str(ROOT / 'src' / 'scenario' / '*.ts'))):
        src = Path(f).read_text()
        if f.endswith('quotes.ts'):
            for m in re.finditer(r'say: ("(?:\\.|[^"\\])*"), en: ("(?:\\.|[^"\\])*")', src):
                out['he'].add(json.loads(m.group(1)))
                out['en'].add(json.loads(m.group(2)))
            continue
        for m in PAIR.finditer(src):
            he = unescape(m.group(1) if m.group(1) is not None else m.group(2))
            en = unescape(m.group(3) if m.group(3) is not None else m.group(4))
            if '${' in he or not re.search('[א-ת]', he):
                continue
            out['he'].add(he)
            out['en'].add(en)
    return {l: {norm(t) for t in v if norm(t)} for l, v in out.items()}


NAKDAN = 'https://nakdan-2-0.loadbalancer.dicta.org.il/api'
NIKUD = re.compile('[\u0591-\u05C7]')
# Hebrew lines with nikud added (Dicta's Nakdan), kept so a re-run doesn't ask again and a
# wrong word can be corrected by hand here: { the line as written: the line with nikud }
NIKUD_FILE = ROOT / 'scripts' / 'voice-nikud.json'
# Words of the Mikdash the Nakdan reads otherwise (the kevesh is the ramp, not a lamb or a road)
WORDS = {
    'כבש': 'כֶּבֶשׁ', 'הכבש': 'הַכֶּבֶשׁ', 'לכבש': 'לַכֶּבֶשׁ', 'בכבש': 'בַּכֶּבֶשׁ', 'מהכבש': 'מֵהַכֶּבֶשׁ',
    'כיור': 'כִּיּוֹר', 'הכיור': 'הַכִּיּוֹר', 'מחתה': 'מַחְתָּה', 'המחתה': 'הַמַּחְתָּה', 'במחתה': 'בַּמַּחְתָּה',
    'מזרק': 'מִזְרָק', 'המזרק': 'הַמִּזְרָק', 'במזרק': 'בַּמִּזְרָק', 'מזרקים': 'מִזְרָקִים',
    'דשן': 'דֶּשֶׁן', 'הדשן': 'הַדֶּשֶׁן', 'סובב': 'סוֹבֵב', 'הסובב': 'הַסּוֹבֵב', 'יסוד': 'יְסוֹד', 'היסוד': 'הַיְּסוֹד',
    'פייס': 'פַּיִס', 'הפייס': 'הַפַּיִס', 'תמיד': 'תָּמִיד', 'התמיד': 'הַתָּמִיד', 'מערכה': 'מַעֲרָכָה', 'המערכה': 'הַמַּעֲרָכָה',
    'עזרה': 'עֲזָרָה', 'העזרה': 'הָעֲזָרָה', 'בעזרה': 'בָּעֲזָרָה', 'לעזרה': 'לָעֲזָרָה',
    'אימורים': 'אֵימוּרִים', 'האימורים': 'הָאֵימוּרִים', 'מגיס': 'מָגִיס', 'המגיס': 'הַמָּגִיס',
    'שה': 'שֶׂה', 'טלה': 'טָלֶה', 'הטלה': 'הַטָּלֶה', 'חבורה': 'חֲבוּרָה', 'החבורה': 'הַחֲבוּרָה',
    'ממונה': 'מְמֻנֶּה', 'הממונה': 'הַמְמֻנֶּה', 'סגן': 'סְגָן', 'הסגן': 'הַסְּגָן', 'מגרפה': 'מַגְרֵפָה', 'המגרפה': 'הַמַּגְרֵפָה',
    'לויים': 'לְוִיִּם', 'הלויים': 'הַלְוִיִּם', 'כהן': 'כֹּהֵן', 'הכהן': 'הַכֹּהֵן', 'כהנים': 'כֹּהֲנִים', 'הכהנים': 'הַכֹּהֲנִים',
}
_nikud_cache = None


def _nikud() -> dict:
    global _nikud_cache
    if _nikud_cache is None:
        _nikud_cache = json.loads(NIKUD_FILE.read_text()) if NIKUD_FILE.exists() else {}
    return _nikud_cache


def save_nikud() -> None:
    if _nikud_cache is not None:
        NIKUD_FILE.write_text(json.dumps(dict(sorted(_nikud_cache.items())), ensure_ascii=False, indent=1) + '\n')


def vocalize(t: str) -> str:
    """Add nikud to the words that have none: the Mikdash words above, the rest by the Nakdan."""
    cache = _nikud()
    if t not in cache:
        body = {'task': 'nakdan', 'data': t, 'genre': 'modern', 'addmorph': False, 'keepqq': False,
                'nodageshdefmem': False, 'patachma': False, 'keepmetagim': True}
        for attempt in range(4):
            try:
                req = urllib.request.Request(NAKDAN, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
                with urllib.request.urlopen(req, timeout=60) as r:
                    toks = json.loads(r.read())
                break
            except Exception as e:  # network
                if attempt == 3:
                    raise
                print('  nakdan retry', e)
                time.sleep(2 ** attempt)
        out = []
        for tok in toks:
            w = tok['word']
            if tok.get('sep') or not tok.get('options') or NIKUD.search(w):
                out.append(w)
            else:
                out.append(tok['options'][0].replace('|', ''))
        cache[t] = ''.join(out)
    # the Mikdash words win over the Nakdan's guess
    # no meteg (a reading mark the voice doesn't need)
    words = re.split(r'([^\u05D0-\u05EA\u0591-\u05C7"\'׳״]+)', cache[t].replace('\u05BD', ''))
    plain = [NIKUD.sub('', w) for w in words]
    return ''.join(WORDS.get(pw, w) for w, pw in zip(words, plain))


def spoken(t: str, lang: str) -> str:
    """What the voice is given: the Name read as "Hashem", no emoji, and Hebrew with nikud."""
    t = EMOJI.sub('', t)
    if lang == 'he':
        t = t.replace('ה׳', 'השם').replace("ה'", 'השם')
        t = norm(t)
        # a line from the sources has its nikud already; the others get it here
        return t if len(NIKUD.findall(t)) > len(t) / 6 else vocalize(t)
    return norm(t)


def call(path: str, body=None):
    headers = {'Content-Type': 'application/json', 'X-Goog-Api-Key': os.environ.get('GOOGLE_TTS_KEY', 'placeholder-replaced-by-proxy')}
    req = urllib.request.Request(API + path, method='POST' if body else 'GET', headers=headers, data=json.dumps(body).encode() if body else None)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def pick(lang: str) -> str:
    code = 'he-IL' if lang == 'he' else 'en-US'
    have = {v['name'] for v in call(f'/voices?languageCode={code}')['voices']}
    for v in VOICES[lang]:
        if v in have:
            return v
    sys.exit(f'no {code} voice among {sorted(have)}')


def record_edge(jobs, lang: str) -> None:
    """jobs: [(text, path)]. A few at a time, retried."""
    import asyncio
    import edge_tts

    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
    sem = asyncio.Semaphore(4)
    done = 0

    async def one(text, path):
        nonlocal done
        async with sem:
            for attempt in range(5):
                try:
                    tmp = path.with_suffix('.part')
                    await edge_tts.Communicate(text, EDGE_VOICE[lang], rate=EDGE_RATE[lang], proxy=proxy).save(str(tmp))
                    if tmp.stat().st_size < 500:
                        raise RuntimeError('empty audio')
                    tmp.replace(path)
                    break
                except Exception as e:
                    if attempt == 4:
                        print('  FAILED', path.stem, e)
                        return
                    await asyncio.sleep(2 ** attempt)
            done += 1
            if done % 50 == 0:
                print(f'  {done}/{len(jobs)}')

    async def run():
        await asyncio.gather(*(one(t, p) for t, p in jobs))

    asyncio.run(run())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--prune', action='store_true')
    ap.add_argument('--force', action='store_true', help='record every line again (e.g. after changing the nikud)')
    ap.add_argument('--nikud', action='store_true', help='only add nikud to the Hebrew lines (scripts/voice-nikud.json), no recording')
    ap.add_argument('--lang', choices=['he', 'en'], action='append')
    ap.add_argument('--engine', choices=['edge', 'google'], default='edge')
    a = ap.parse_args()
    all_lines = lines()
    for lang in a.lang or ['he', 'en']:
        want = {key(t): t for t in all_lines[lang]}
        d = OUT / lang
        d.mkdir(parents=True, exist_ok=True)
        if lang == 'he' and (a.nikud or not a.list):
            for i, t in enumerate(want.values()):
                spoken(t, 'he')
                if i % 100 == 0:
                    save_nikud()
            save_nikud()
            if a.nikud:
                continue
        missing = [k for k in want if a.force or not (d / f'{k}.mp3').exists()]
        print(f'{lang}: {len(want)} lines, {sum(len(t) for t in want.values())} chars, {len(missing)} to record')
        if a.list:
            continue
        if missing and a.engine == 'edge':
            print('  voice', EDGE_VOICE[lang])
            record_edge([(spoken(want[k], lang), d / f'{k}.mp3') for k in missing], lang)
        elif missing:
            voice = pick(lang)
            print('  voice', voice)
            for i, k in enumerate(missing):
                body = {
                    'input': {'text': spoken(want[k], lang)},
                    'voice': {'languageCode': voice[:5], 'name': voice},
                    'audioConfig': {'audioEncoding': 'MP3', 'speakingRate': RATE[lang]},
                }
                for attempt in range(4):
                    try:
                        r = call('/text:synthesize', body)
                        break
                    except Exception as e:  # rate limits, network
                        if attempt == 3:
                            raise
                        print('  retry', e)
                        time.sleep(2 ** attempt * 2)
                (d / f'{k}.mp3').write_bytes(base64.b64decode(r['audioContent']))
                if i % 50 == 0:
                    print(f'  {i + 1}/{len(missing)}')
        if a.prune:
            for f in d.glob('*.mp3'):
                if f.stem not in want:
                    f.unlink()
        have = sorted(f.stem for f in d.glob('*.mp3'))
        (d / 'index.json').write_text(json.dumps(have))
        print(f'  {len(have)} recordings')


if __name__ == '__main__':
    main()
