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
PAIR = re.compile(r'\bL\(\s*(?:' + STR + r')\s*,\s*(?:' + STR + r')\s*,?\s*\)', re.S)
SOURCE = re.compile(r'\s*\((?:[^()]*?\b[א-ת]{1,3}[׳"]?,\s*[א-ת]{1,3}[׳"]?|[^()]*\d+:\d+)[^()]*\)')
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


# Only what the game reads aloud gets a recording: the people's lines (talk.ts), the guide's
# hints (said without what to press), the steps' "about" (his answer to "why?") and the step's quote (quotes.ts).
# Titles, cards, notes (c.say), action labels, sources and the menu are shown, never read.
UI_FILES = {'scenarios.ts', 'menu.ts', 'ui.ts', 'end-screen.ts', 'index.ts', 'roles.ts'}
SHOWN_PROPS = {'title', 'source', 'label', 'name', 'who', 'what', 'length', 'done', 'watchText'}
SHOWN_CALLS = {'again', 'say', 'changeGarments', 'veil', 'payis'}
TALK_CALLS = {'talk', 'ask', 'you', 'elder', 'people', 'head', 'leviim', 'kohen', 'lines'}
# the guide says a hint without its "press E" (withoutPress in guide-kohen.ts does the same)
PRESS_HE = re.compile(r'[,.:]?\s*ו?לחצו E(?![A-Za-z])')
PRESS_EN = re.compile(r'[,.:]?\s*(?:\band )?\b[Pp]ress E(?![A-Za-z])')
PRESS_WORDS = re.compile(r'\bE\b|לחצו|לחיצה')


def without_press(t: str, lang: str) -> str:
    if lang == 'he':
        return re.sub(r'^כדי ', '', PRESS_HE.sub('', t).strip())
    t = re.sub(r'^to ', '', PRESS_EN.sub('', t).strip())
    return t[:1].upper() + t[1:]


def enclosing_call(src: str, at: int):
    """The call whose argument list holds position `at`: (its name, the argument's index), or None."""
    depth, commas = 0, 0
    i = at - 1
    quote = None
    while i >= 0:
        ch = src[i]
        if quote:
            if ch == quote and src[i - 1] != '\\':
                quote = None
        elif ch in '\'"`':
            quote = ch
        elif ch in ')]}':
            depth += 1
        elif ch in '([{':
            if depth == 0:
                if ch != '(':
                    return None
                m = re.search(r'([\w.]+)\s*$', src[:i])
                return (m.group(1).split('.')[-1] if m else '', commas)
            depth -= 1
        elif ch == ',' and depth == 0:
            commas += 1
        elif ch == ';' and depth == 0:
            return None
        i -= 1
    return None


def role_blocks(f: str, src: str) -> list:
    """Spans of step parts for a role no scenario plays: the Levi everywhere, and the Yisrael outside Pesach."""
    roles = 'levi|yisrael' if Path(f).name != 'pesach.ts' else 'levi'
    return blocks(src, r'\b(?:' + roles + r')\s*:\s*async[^{]*\{')


def blocks(src: str, start: str) -> list:
    """Spans from each match of start (ending in an open brace) to its closing brace."""
    spans = []
    for m in re.finditer(start, src):
        depth, i = 1, m.end()
        while depth and i < len(src):
            depth += {'{': 1, '}': -1}.get(src[i], 0)
            i += 1
        spans.append((m.start(), i))
    return spans


def is_read(f: str, src: str, m: re.Match, he: str) -> bool:
    if Path(f).name in UI_FILES:
        return False
    if any(a <= m.start() < b for a, b in role_blocks(f, src)):
        return False  # no scenario plays this role here
    pre = src[max(0, m.start() - 80):m.start()]
    prop = re.search(r'(\w+)\s*:\s*$', pre)
    if prop and prop.group(1) in SHOWN_PROPS:
        return False
    if prop and prop.group(1) == 'about':
        # what happens in a step: the guide says it when asked why. He isn't at the korbanot people bring (k-*)
        ids = re.findall(r"\bid: '([^']+)'", src[:m.start()])
        return not (ids and ids[-1].startswith('k-'))
    call = enclosing_call(src, m.start())
    name, arg = call if call else ('', -1)
    if name in {'again', 'as'} and arg == 3:
        return True  # the step's "about"
    if name in SHOWN_CALLS or (name == 'as' and arg >= 2) or (name == 'hand' and arg == 1):
        return False
    if EMOJI.match(he):
        return False  # a note on the screen (c.say)
    if re.search(r'const [A-Z_]+(?:\s*:\s*\w+)?\s*=\s*$', pre):
        return False  # a fixed label (a garment's name, a speaker)
    if any(a <= m.start() < b for a, b in blocks(src, r'\bforbidden\s*:\s*\([^)]*\)\s*=>\s*\{')):
        return False  # a place you may not go: shown, not read
    if prop and prop.group(1) == 'words' or re.search(r'\[Label,\s*Label\]\s*=\s*\[\s*$', pre):
        return False  # shown; its pair (wordsSay, the second Label) is read
    if name == 'you' and arg == 0 and re.match(r'\s*,\s*L\(', src[m.end():]):
        return False  # shown; the second Label is read
    loop = re.search(r'for \(const (\w+) of \[[^\]]*$', src[max(0, m.start() - 400):m.start()])
    if loop and re.match(r'[^\]]*\]\)\s*\{\s*c\.say\(' + loop.group(1), src[m.end():]):
        return False  # notes shown one by one
    if name == 'press' and arg == 1:
        return False  # the action's label
    if name == 'onFire' and arg == 3:
        return False
    if name in TALK_CALLS or (prop and prop.group(1) in {'text', 'say', 'hello', 'bye', 'words', 'wordsSay'}):
        return True
    # a hint: the guide reads it without what to press
    return not PRESS_WORDS.search(without_press(he, 'he'))


def lines() -> dict:
    out = {'he': set(), 'en': set()}
    for f in sorted(glob.glob(str(ROOT / 'src' / 'scenario' / '*.ts'))):
        src = Path(f).read_text(encoding='utf-8')
        if f.endswith('quotes.ts'):
            for m in re.finditer(r'say: ("(?:\\.|[^"\\])*"), en: ("(?:\\.|[^"\\])*")', src):
                out['he'].add(json.loads(m.group(1)))
                out['en'].add(json.loads(m.group(2)))
            continue
        for m in PAIR.finditer(src):
            he = unescape(m.group(1) if m.group(1) is not None else m.group(2))
            en = unescape(m.group(3) if m.group(3) is not None else m.group(4))
            if '${' in he or not re.search('[א-ת]', he) or not is_read(f, src, m, he):
                continue
            if PRESS_HE.search(he):
                he, en = without_press(he, 'he'), without_press(en, 'en')
            out['he'].add(he)
            out['en'].add(en)
    return {l: {norm(t) for t in v if norm(t)} for l, v in out.items()}


NIKUD = re.compile('[\u0591-\u05C7]')
# A fix carries as little nikud as works: full nikud made the voice worse (tried 2026-12).
# Words the voice misreads in plain text, and the spelling it reads right: found by
# transcribing every recording with Whisper and comparing it with the line (scripts/check_voice.py).
# Only whole words are swapped, so a fix touches no other word.
FIXES: dict = {
    # sha'ar (gate), not se'ar (hair)
    'שער': 'שַׁעַר', 'השער': 'הַשַּׁעַר', 'בשער': 'בַּשַּׁעַר', 'ושער': 'וְשַׁעַר', 'שערי': 'שַׁעֲרֵי', 'השערים': 'הַשְּׁעָרִים',
    # evarim (limbs), not ivrim (Hebrews)
    'האיברים': 'האֵברים', 'איברי': 'אֵברי',
    # leviyim, not Elohim
    'הלויים': 'הלֵוִיִּים', 'והלויים': 'והלֵוִיִּים',
    # bein ha'arbayim, not arba'im (forty)
    'הערביים': 'הערבַּיִם',
    'ימינך': 'יְמִינְךָ',
    # Shmouel's corrections (2026-12-20): habitu, Nikanor. The voice says a vowel for a silent
    # shva even with nikud; picked by ear: a yod before it (ולִיחְצוּ), or a space after it (הַגְ בַּה)
    'הביטו': 'הַבִּיטוּ', 'ניקנור': 'נִיקָנוֹר',
    'ולחצו': 'ולִח צֻ', 'לחצו': 'לִיחְצוּ', 'עמדו': 'עִימְדוּ', 'ועמדו': 'ועִימְדוּ', 'הגבה': 'הַגְ בַּה',
    # from the user's review of the recordings (2026-12-20): their spellings, as they wrote them
    'כוז': 'כּוּז', 'הכוז': 'הַכּוּז', 'בכוז': 'בַּכּוּז',
    'מחתה': 'מָחְתָה', 'המחתה': 'הַמָּחְתָה', 'במחתה': 'בַּמָּחְתָה', 'מחתת': 'מַחְתַת', 'מחתות': 'מַחְתוֹת',
    'הביאו': 'הַבִיאוּ', 'בכל': 'בְּכֹל', 'הדשן': 'הַדֶשֶן', 'דשן': 'דֶשֶן',
    'כיור': 'כִּיוֹר', 'הכיור': 'הַכִּיוֹר', 'מהכיור': 'מֵהַכִּיוֹר', 'בכיור': 'בַּכִּיוֹר',
    'מביא': 'מֵבִיא', 'קרבן': 'קוֹרְבַּן', 'פסח': 'פֶּסַח',
    # second review: mizbeach, the kevesh (ramp) as the user spelled it, Shemaniyah
    # (picked by ear: 1 on its own, 8 in smichut, "מזבח הזהב")
    'מזבח': 'מִזְבַּח', 'המזבח': 'הַמִּזְבֵּחַ', 'למזבח': 'לַמִּזְבֵּחַ', 'מהמזבח': 'מֵהַמִּזְבֵּחַ', 'המזבחה': 'הַמִּזְבֵּחָה',
    # the voice says a sin even with a shin dot; a kuf with a shin dot came out KEVESH (user's pick)
    'הכבש': 'הקֶבֶשׁ', 'בכבש': 'בַּקֶבֶשׁ', 'לכבש': 'לַקֶבֶשׁ', 'מהכבש': 'מהקֶבֶשׁ',
    'כבשי': 'כִּבְשֵׂי', 'כבשה': 'כִּבְשָׂה', 'שמניה': 'שמנֵיהָ', 'והניחו': 'וְהַנִּיחוּ', 'רדו': 'רֶדוּ', 'השליכו': 'הַשְלִיכוּ', 'שבעזרה': 'שֵבַּעַזַרַה',
}
# where the same letters are the lamb (keves, sin) and not the ramp (kevesh): fixed before FIXES
PHRASES: dict = {
    'רדו מהכבש והניחו': 'רדו מהכבש, והניחו',
    'שחטו את הכבש': 'שחטו את הַכֶּבֶשׂ', 'וזה הכבש': 'וזה הַכֶּבֶשׂ', 'כסף לכבש': 'כסף לְכֶבֶשׂ', 'כבש לעולה': 'כֶּבֶשׂ לעולה',
}


def fix_words(t: str) -> str:
    for a, b in PHRASES.items():
        t = t.replace(a, b)
    parts = re.split(r'([\u05D0-\u05EA\u0591-\u05C7"\'׳״]+)', t)
    return ''.join(FIXES.get(w, w) for w in parts)


def spoken(t: str, lang: str) -> str:
    """What the voice is given: the Name read as "Hashem", no emoji, and the misread words fixed."""
    t = EMOJI.sub('', t)
    # a source in brackets, "(תמיד א, א)" or "(Tamid 1:1)", is for the eye only
    t = SOURCE.sub('', t)
    if lang == 'he':
        t = t.replace('ה׳', 'השם').replace("ה'", 'השם')
        t = norm(t)
        return fix_words(t)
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
    ap.add_argument('--force', action='store_true', help='record every line again')
    ap.add_argument('--fixed', action='store_true', help='record again the Hebrew lines that have a word from FIXES')
    ap.add_argument('--word', action='append', help='record again the Hebrew lines that have this word (after a change to its fix)')
    ap.add_argument('--lang', choices=['he', 'en'], action='append')
    ap.add_argument('--engine', choices=['edge', 'google'], default='edge')
    a = ap.parse_args()
    all_lines = lines()
    for lang in a.lang or ['he', 'en']:
        want = {key(t): t for t in all_lines[lang]}
        d = OUT / lang
        d.mkdir(parents=True, exist_ok=True)
        def redo(t: str) -> bool:
            if lang == 'he' and a.word and any(w in re.findall(r'[\u05D0-\u05EA\u0591-\u05C7"\'׳״]+', norm(t)) for w in a.word):
                return True
            return a.force or (a.fixed and lang == 'he' and fix_words(norm(t)) != norm(t))
        missing = [k for k, t in want.items() if redo(t) or not (d / f'{k}.mp3').exists()]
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
