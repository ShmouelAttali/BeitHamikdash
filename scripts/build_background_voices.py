#!/usr/bin/env python3
"""
The voices in the background (public/sounds/): people talking, and people saying Tehillim.

    talk.m4a     men talking with each other, some way off
    prayer.m4a   men saying pesukim of Tehillim (those of the Shir shel Yom and the others in psalms-data.ts),
                 each one by himself and at his own pace

Several voices over each other, so that no single sentence stands out. Both play as loops
(src/engine/audio/ambience.ts): PAD seconds of the loop's other end are kept before and after
it, so the loop points sit inside the file and the AAC padding is never heard.
ASSUMPTION: men's voices only. No recording of a real person; the voices are the same BlueTTS
ones as the Hebrew narration, never those of Elazar (ariel) or the source quotes (adam).

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_background_voices.py [--wav DIR] [--clips FILE]

Needs what scripts/build_voice_he.py needs, and renikud-plus (its model is in the bundle).
"""
import argparse
import inspect
import json
import os
import pickle
import random
import re
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).parent.parent
OUT = ROOT / 'public' / 'sounds'
PSALMS = ROOT / 'src' / 'engine' / 'audio' / 'shir' / 'psalms-data.ts'
VOICES = ['jonathan', 'michael', 'ethan', 'daniel', 'david']
LOOP = 48  # seconds
PAD = 0.5  # as in ambience.ts

TALK = [
    'שָׁלוֹם עֲלֵיכֶם! מָתַי הִגַּעְתֶּם לִירוּשָׁלַיִם?',
    'הִגַּעְנוּ אֶתְמוֹל בָּעֶרֶב, הָלַכְנוּ שְׁלוֹשָׁה יָמִים.',
    'בָּרוּךְ הַבָּא! וְאֵיךְ הַיְלָדִים?',
    'כֻּלָּם בְּסֵדֶר, תּוֹדָה. הַגָּדוֹל כְּבָר לוֹמֵד מִשְׁנָה.',
    'אַתֶּם יְשֵׁנִים אֵצֶל קְרוֹבִים?',
    'כֵּן, אֵצֶל אָחִי, לֹא רָחוֹק מֵהַשִּׁלּוֹחַ.',
    'רָאִיתָ אֶת הָעַמּוּדִים? אֵיזֶה יֹפִי!',
    'בְּכָל פַּעַם אֲנִי מִתְרַגֵּשׁ מֵחָדָשׁ.',
    'בּוֹא נַעֲמֹד כָּאן, מִפֹּה רוֹאִים טוֹב.',
    'אֲנִי מְחַכֶּה לְאַבָּא שֶׁלִּי, הוּא עוֹלֶה לְאַט.',
    'הַדֶּרֶךְ הָיְתָה אֲרֻכָּה, אֲבָל טוֹב לִהְיוֹת כָּאן.',
    'הַשָּׁנָה הָיָה הַרְבֵּה גֶּשֶׁם, וְהַשָּׂדוֹת יְרֻקִּים.',
    'הַזֵּיתִים אֶצְלֵנוּ יָפִים מְאוֹד הַשָּׁנָה.',
    'תַּגִּיד, מֵאֵיפֹה עוֹלִים לָעֲזָרָה?',
    'יָשָׁר, וְאַחַר כָּךְ בַּמַּדְרֵגוֹת לְמַעְלָה.',
    'עוֹד מְעַט יַתְחִילוּ, בּוֹא נִתְקָרֵב קְצָת.',
]


def g2p():
    import renikud_onnx
    cls = next(c for c in vars(renikud_onnx).values() if inspect.isclass(c) and hasattr(c, 'phonemize'))
    m = cls(str(Path(os.environ['BLUE_BUNDLE']) / 'frontend' / 'renikud' / 'model.onnx'))
    return lambda t: m.phonemize(t, niqqud='use')


def verses() -> list:
    src = PSALMS.read_text(encoding='utf-8')
    data = json.loads(re.search(r'PSALMS: PsalmData\[\] = (\[.*\]);', src, re.S).group(1))
    out = []
    for p in data:
        for v in p['verses']:
            t = ' '.join(v['he']).replace('־', ' ')
            t = re.sub(r'(^|\s)ה׳', r'\1הַשֵּׁם', t)
            t = re.sub(r'([\u0590-\u05ff])ה׳', r'\1הַשֵּׁם', t)
            t = re.sub(r'[^\u05b0-\u05bc\u05c1\u05c2\u05c7א-ת ]', '', t)
            if 4 <= len(t.split()) <= 13:
                out.append(t + '.')
    return out


def lp(w, sr, f):
    """A gentle low-pass (two one-pole stages, by FFT): the farther the voice, the duller."""
    s = np.fft.rfft(w)
    return np.fft.irfft(s / (1 + (np.fft.rfftfreq(len(w), 1 / sr) / f) ** 2), len(w))


def pitch(w, k):
    """Another man from the same voice: k > 1 is higher (and a little quicker)."""
    return np.interp(np.arange(0, len(w) - 1, k), np.arange(len(w)), w)


def mix(clips, sr, people, gap, cut, seed):
    """`clips[voice]` = its sentences. Each person says one after another round the loop."""
    r = random.Random(seed)
    n = LOOP * sr
    bed = np.zeros((2, n))
    for i in range(people):
        voice = VOICES[i % len(VOICES)]
        k = [1.0, 0.93, 1.06, 0.97][(i // len(VOICES)) % 4] * r.uniform(0.985, 1.015)
        order = clips[voice][:]
        r.shuffle(order)
        pan = -0.9 + 1.8 * ((i * 0.618) % 1)
        far = r.uniform(0.55, 1)
        line = np.zeros(n)
        t, j = r.uniform(0, 4), 0
        start = t
        while True:
            w = pitch(order[j % len(order)], k)
            j += 1
            if t + len(w) / sr > start + LOOP - 0.3:
                break
            at = (int(t * sr) + np.arange(len(w))) % n
            line[at] += w * r.uniform(0.75, 1)
            t += len(w) / sr + r.uniform(*gap)
        line = lp(line, sr, cut * (0.6 + 0.6 * far)) * far
        bed[0] += line * np.sqrt((1 - pan) / 2)
        bed[1] += line * np.sqrt((1 + pan) / 2)
    # the walls of the court: a few soft echoes. (Not a dense tail: that, and voices too dull or too
    # many, melt together into a steady hush that sounds like wind.)
    dry = bed.copy()
    for d, g in ((0.061, 0.22), (0.113, 0.16), (0.187, 0.1)):
        for c in (0, 1):
            bed[c] += lp(np.roll(dry[1 - c], int(d * sr)), sr, 1800) * g
    f = np.fft.rfftfreq(n, 1 / sr)
    bed = np.fft.irfft(np.fft.rfft(bed) * (f ** 4 / (f ** 4 + 190 ** 4)), n)  # no rumble
    bed *= 0.1 / np.sqrt((bed ** 2).mean())  # one loudness for both (-20 dBFS)
    # soft limit: the odd louder word
    return np.tanh(bed / 0.6) * 0.6


def save(name, bed, sr, wav):
    p = int(PAD * sr)
    x = np.concatenate([bed[:, -p:], bed, bed[:, :p]], axis=1).T.astype('<f4')
    outs = [(OUT / f'{name}.m4a', ['-c:a', 'aac', '-b:a', '72k', '-movflags', '+faststart'])]
    if wav:
        wav.mkdir(parents=True, exist_ok=True)
        outs.append((wav / f'{name}.wav', []))
    for path, o in outs:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', '-',
                        '-ar', '32000', *o, str(path)], input=x.tobytes(), check=True)
        print(path, path.stat().st_size // 1024, 'KB')


def record(voice):
    """All the sentences of one voice (in a process of its own)."""
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts, ph = load_text_to_speech(str(b / 'onnx')), g2p()
    sr = tts.sample_rate
    style = load_voice_style([str(b / 'voices' / f'{voice}.json')])

    def say(t, speed):
        np.random.seed(1)
        w, _ = tts(ph(t), lang='he', style=style, total_step=8, speed=speed, text_is_phonemes=True, silence_duration=0.2)
        w = np.asarray(w, dtype=np.float64).reshape(-1)
        loud = np.where(abs(w) > 0.01 * abs(w).max())[0]
        w = w[loud[0]:loud[-1] + int(0.05 * sr)]
        return w * 0.1 / np.sqrt((w[abs(w) > 0.01] ** 2).mean())

    r = random.Random(VOICES.index(voice))
    return sr, [say(t, 1.05) for t in r.sample(TALK, 10)], [say(t, 0.92) for t in r.sample(verses(), 10)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--wav', type=Path)
    ap.add_argument('--clips', type=Path, help='keep the recorded sentences in this file, and mix from it next time')
    a = ap.parse_args()
    if a.clips and a.clips.exists():
        got = pickle.loads(a.clips.read_bytes())
    else:
        os.environ.setdefault('ORT_NUM_THREADS', '2')
        with ProcessPoolExecutor(len(VOICES)) as ex:
            got = list(ex.map(record, VOICES))
        if a.clips:
            a.clips.write_bytes(pickle.dumps(got))
    sr = got[0][0]
    talk = {v: g[1] for v, g in zip(VOICES, got)}
    prayer = {v: g[2] for v, g in zip(VOICES, got)}
    save('talk', mix(talk, sr, 6, (0.8, 4), 6000, 3), sr, a.wav)
    save('prayer', mix(prayer, sr, 5, (0.8, 3), 4500, 8), sr, a.wav)


if __name__ == '__main__':
    main()
