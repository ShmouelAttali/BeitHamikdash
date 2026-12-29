#!/usr/bin/env python3
"""
The Hebrew recordings (public/voice/he): BlueTTS on this computer, one voice per speaker.

scripts/voice-he.json holds every line, by its key (voiceKey in src/scenario/voice.ts):
  n         its number on the review page
  text      the words as the game shows them (a changed line gets a new key, so a new entry)
  voice     who says it: elazar = Elazar, the old Kohen who walks with you (scripts/voices/elazar.json,
            made from ariel lowered), jonathan / michael / ethan / daniel = the other people, the
            same with -old = the old ones among them (the same take, then lower, slower and with a
            slight tremor), ariel = Yehudah, who walks with you on erev Pesach, adam = the source
            quotes, slower
  reviewed  the day the user listened to this recording and approved it (an -old one: to this take,
            before it was aged); null = not heard yet
  tempo     of an -old one, where it isn't the usual .88 (1 = not slowed)
  part      said in one go with other lines: `of` the key of the whole, and from and to which second this line is
  units     its sentences: `text` with full nikud and punctuation, `ipa` (ˈ before the stressed
            vowel; as many words as the text), `say` where the voice needs other phonemes than
            the correct ones, `seed` of the chosen take, `speed` where it isn't the voice's own, `cut` [from, to] seconds taken out

A line that two people say in turn (Elazar, and Yehudah on erev Pesach) has a second entry whose
key ends in -yehudah, with its own voice and recording (Voice.speaker in voice.ts).

    python scripts/build_voice_he.py --list        # what is recorded, reviewed, missing
    python scripts/build_voice_he.py               # record the lines that have no mp3
    python scripts/build_voice_he.py --takes 8 --only KEY --out DIR   # takes to choose a seed from
    python scripts/build_voice_he.py --reviewed KEY ...   # mark as heard and approved today
    python scripts/build_voice_he.py --prune       # drop lines and recordings the game no longer has

After every run that changes something, docs/voice-review.md is written again.
Recording needs https://github.com/maxmelichov/BlueTTS installed, its BlueV3 ONNX bundle
(BLUE_BUNDLE = its folder) and ffmpeg. The rest runs on plain Python.
"""
import argparse
import datetime
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_voice as bv  # noqa: E402

BOOK = Path(__file__).with_name('voice-he.json')
OUT = bv.OUT / 'he'
REPORT = bv.ROOT / 'docs' / 'voice-review.md'
QUOTES = 'adam'
OWN = Path(__file__).with_name('voices')  # voices of our own, beside the bundle's
SPEED = {QUOTES: .88, 'elazar': .86}
OLD = '-old'
SLOW = .88  # how much slower the old ones speak
AGED = 'rubberband=pitch=0.88:tempo={tempo}:formant=shifted,vibrato=f=5.2:d=0.08,tremolo=f=5.2:d=0.12'


def load() -> dict:
    return json.loads(BOOK.read_text(encoding='utf-8'))


def check(book: dict) -> None:
    for k, l in book.items():
        assert bv.key(l['text']) == k.split('-')[0], (k, 'the text does not match its key')
        for u in l['units']:
            assert len(u['text'].split()) == len(u['ipa'].split()), (k, 'words in text and ipa differ', u['text'])


def engine():
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts, styles = load_text_to_speech(str(b / 'onnx')), {}

    def say(u: dict, voice: str, seed: int):
        import numpy as np
        voice = voice.removesuffix(OLD)  # aged when saved
        if voice not in styles:
            own = OWN / f'{voice}.json'
            styles[voice] = load_voice_style([str(own if own.exists() else b / 'voices' / f'{voice}.json')])
        np.random.seed(seed)
        w, _ = tts(u.get('say', u['ipa']), lang='he', style=styles[voice], total_step=10, speed=u.get('speed', SPEED.get(voice, 1.0)),
                   text_is_phonemes=True, silence_duration=.25)
        return finish(np.asarray(w).reshape(-1), tts.sample_rate, u.get('cut') if seed == u.get('seed') else None)
    return say, tts.sample_rate


def finish(w, sr: int, cut=None):
    """No silence around the words, one loudness for all, and a pause shortened where asked."""
    import numpy as np
    from blue_onnx import limit_peak
    loud = np.where(abs(w) > .01 * abs(w).max())[0]
    w = limit_peak(w[max(0, loud[0] - int(.04 * sr)):loud[-1] + int(.09 * sr)])
    w = limit_peak(w * (.1 / np.sqrt((w[abs(w) > .01] ** 2).mean())))
    if cut:
        a, b, n = int(cut[0] * sr), int(cut[1] * sr), int(.01 * sr)
        f = np.linspace(0, 1, n, dtype=np.float32)
        w = np.concatenate([w[:a], w[a:a + n] * (1 - f) + w[b:b + n] * f, w[b + n:]])
    return w


def save(units: list, waves: list, sr: int, path: Path, voice: str, tempo: float = SLOW, part: dict | None = None) -> None:
    import numpy as np
    af = [AGED.format(tempo=tempo)] if voice.endswith(OLD) else []
    if part:
        af += [f"atrim={part['from']}:{part['to']}", 'asetpts=PTS-STARTPTS', 'afade=in:d=0.012']
    parts = []
    for i, w in enumerate(waves):
        if i:
            parts.append(np.zeros(int(sr * (.35 if units[i - 1]['text'][-1] in '.!?' else .2)), np.float32))
        parts.append(w)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-',
                    *(['-af', ','.join(af)] if af else []), '-b:a', '64k', str(path)],
                   input=np.concatenate(parts).astype('<f4').tobytes(), check=True)


def report(book: dict) -> None:
    done = [l for l in book.values() if l['reviewed']]
    todo = sorted((l for l in book.values() if not l['reviewed']), key=lambda l: l['n'])
    out = ['# Hebrew recordings: what was listened to', '',
           'Written by `scripts/build_voice_he.py`; do not edit by hand. The mark of each line is `reviewed` in',
           '`scripts/voice-he.json` (the day the user heard that recording and approved it). A line whose words',
           'change gets a new key, so it counts as not heard again.', '',
           f'- **Approved by ear:** {len(done)} of {len(book)} lines.',
           f'- **Not heard yet:** {len(todo)}. These were only checked by transcribing them.', '']
    if todo:
        out += ['## Not heard yet', '', '| No. | Key | Voice | Line | Listen for |', '| --- | --- | --- | --- | --- |']
        out += [f"| {l['n']} | `{l['key']}` | {l['voice']} | {l['text'].replace('|', '/')} | {l.get('listen', '')} |" for l in todo]
        out.append('')
    REPORT.write_bytes('\n'.join(out).encode('utf-8'))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--prune', action='store_true')
    ap.add_argument('--only', nargs='+', default=[], help='record these keys, even if they have an mp3')
    ap.add_argument('--takes', type=int, help='with --only and --out: this many seeds of each sentence')
    ap.add_argument('--out', type=Path)
    ap.add_argument('--reviewed', nargs='+', default=[])
    a = ap.parse_args()
    if a.takes and not (a.only and a.out):
        ap.error('--takes needs --only and --out')
    book = load()
    check(book)
    want = {bv.key(t): t for t in bv.lines()['he']}
    want.update({k: want[k.split('-')[0]] for k in book if '-' in k and k.split('-')[0] in want})
    unknown = [k for k in [*a.only, *a.reviewed] if k not in book]
    if unknown:
        sys.exit(f'not in {BOOK.name}: {unknown}')
    new = [k for k in want if k not in book]
    missing = [k for k in want if k in book and not (OUT / f'{k}.mp3').exists()]
    old = [k for k in book if k not in want]
    print(f"{len(want)} lines, {sum(bool(l['reviewed']) for l in book.values())} approved by ear, "
          f'{len(missing)} to record, {len(new)} with no entry yet, {len(old)} no longer in the game')
    for k in new:
        print('  no entry yet (write its nikud, punctuation and ipa in voice-he.json):', k, want[k])
    if a.list:
        return
    if a.takes:
        a.out.mkdir(parents=True, exist_ok=True)
        say, sr = engine()
        for k in a.only:
            for i, u in enumerate(book[k]['units']):
                for s in range(1, a.takes + 1):
                    save([u], [say(u, book[k]['voice'], s)], sr, a.out / f'{k}-{i}-{s}.mp3', book[k]['voice'])
        return
    todo = list(dict.fromkeys([*missing, *a.only]))
    if todo:
        say, sr = engine()
        for k in todo:
            l = book[k]
            save(l['units'], [say(u, l['voice'], u['seed']) for u in l['units']], sr, OUT / f'{k}.mp3', l['voice'], l.get('tempo', SLOW), l.get('part'))
            l['reviewed'] = None  # another recording: to be heard again
    for k in a.reviewed:
        book[k]['reviewed'] = datetime.date.today().isoformat()
    if a.prune:
        book = {k: l for k, l in book.items() if k in want}
        for f in OUT.glob('*.mp3'):
            if f.stem not in want:
                f.unlink()
    BOOK.write_bytes((json.dumps(book, ensure_ascii=False, indent=1) + '\n').encode('utf-8'))
    (OUT / 'index.json').write_text(json.dumps(sorted(f.stem for f in OUT.glob('*.mp3'))))
    report(book)


if __name__ == '__main__':
    main()
