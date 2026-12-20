#!/usr/bin/env python3
"""Listen to the Hebrew recordings with Whisper and list the words it heard otherwise.

  pip install openai-whisper          (the 'turbo' model, ~1.5 GB, downloads on first use)
  python3 scripts/check_voice.py [--only WORD ...] [--out heard.json]

Whisper writes what it hears in plain spelling, so most differences are spelling (קורבן for
קרבן); the list ignores letters that sound alike. What is left is worth a listen: a word read as
another word (שער as "se'ar", הערביים as "arba'im"). A fix goes into FIXES in build_voice.py,
then: build_voice.py --fixed --lang he, and check again.
"""
import argparse, difflib, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_voice as bv  # noqa: E402

NIKUD = re.compile('[\u0591-\u05C7]')
SAME = str.maketrans({'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ', 'ח': 'כ', 'ק': 'כ', 'ט': 'ת', 'ס': 'ש', 'ע': 'א'})


def words(t: str) -> list:
    t = NIKUD.sub('', t).replace('ה׳', 'השם').replace("ה'", 'השם')
    return re.findall('[א-ת]+', t)


def skel(t: str) -> str:
    return re.sub('[אה]', '', t.replace(' ', '').translate(SAME))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/tmp/voice-heard.json', help='kept between runs, so a stopped run goes on')
    ap.add_argument('--only', nargs='*', help='only the lines with these words')
    a = ap.parse_args()
    out = Path(a.out)
    res = json.loads(out.read_text()) if out.exists() else {}
    todo = [t for t in sorted(bv.lines()['he']) if not a.only or any(w in t for w in a.only)]
    todo = [t for t in todo if bv.key(t) not in res or res[bv.key(t)].get('text') != t]
    if todo:
        import whisper
        m = whisper.load_model('turbo')
        for i, t in enumerate(todo):
            f = bv.OUT / 'he' / f'{bv.key(t)}.mp3'
            if f.exists():
                r = m.transcribe(str(f), language='he', fp16=False, temperature=0, condition_on_previous_text=False)
                res[bv.key(t)] = {'text': t, 'heard': r['text'].strip()}
            if i % 10 == 9:
                out.write_text(json.dumps(res, ensure_ascii=False, indent=1))
                print(f'  {i + 1}/{len(todo)}', flush=True)
        out.write_text(json.dumps(res, ensure_ascii=False, indent=1))
    bad = {}
    for k, r in res.items():
        if a.only and not any(w in r['text'] for w in a.only):
            continue
        x, y = words(r['text']), words(r['heard'])
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=x, b=y, autojunk=False).get_opcodes():
            src, got = ' '.join(x[i1:i2]), ' '.join(y[j1:j2])
            if op != 'equal' and src and skel(src) != skel(got):
                bad.setdefault(src, []).append(got)
    for src, got in sorted(bad.items(), key=lambda b: -len(b[1])):
        print(len(got), src, '->', ' | '.join(got[:4]))


if __name__ == '__main__':
    main()
