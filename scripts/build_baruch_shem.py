#!/usr/bin/env python3
"""
"Baruuuch, shem kevoood malchutooo le'olaaam va'eeed", called out by the people in the Azara, each word held on its
last vowel. Two files in public/sounds, played by src/scenario/baruch-shem.ts:

    baruch-shem-vidui.m4a   as long as the vidui, over which the Kohen Gadol is heard
    baruch-shem.m4a         the short one, at the lots

MEN, each with a voice of his own: another speaker, or the same one with another throat (its size) and another height.
None has the Kohen Gadol's voice (michael). Each word is spoken with its vowel already long, and that vowel is then
held as long as needed, while the other sounds keep their own length. The men are some 30 ms
apart, and do not run out of breath together at the end. The voices only speak, so each is lifted, pressed and brightened to sound as one who calls out
loud. No echo: it is under the open sky.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_baruch_shem.py [--clips FILE] [--solo DIR]

--solo: also each man alone, to hear him (or have him transcribed). Needs what build_voice_he.py needs, and ffmpeg
with rubberband.
"""
import argparse
import os
import pickle
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from build_birkat import HOP, follow, pitch, spectrum

SOUNDS = Path(__file__).parent.parent / 'public' / 'sounds'
OWN = Path(__file__).with_name('voices')
# (word, how long it is in the long cry and in the short one, the breath after it) in seconds; a length of 0: as it is said
WORDS = [
    ('baʁˈuuuuuuuuχ', 3.0, 1.1, 0.12),
    ('ʃˈem', 0, 0, 0.12),
    ('kvˈoooooooood', 3.3, 1.1, 0.05),
    ('malχutˈoooooooo', 3.4, 1.5, 0.3),
    ('leʔolˈaaaaaaaam', 3.3, 1.3, 0.05),
    ('vaʔˈeeeeeeeed!', 3.15, 1.5, 0),
]
SHEM = 0.75  # about how long that short word is
# voice, size of the throat (over 1: smaller), height of the voice, seed
MEN = [
    ('jonathan', 1.0, 1.1, 20), ('david', 1.0, 1.25, 23), ('elazar', 1.0, 1.1, 41), ('ethan', 1.0, 1.02, 4),
    ('adam', 1.0, 1.3, 27), ('daniel', 1.0, 1.2, 6), ('ariel', 1.0, 1.12, 7),
    ('jonathan', 0.86, 0.84, 8), ('david', 1.14, 1.5, 9), ('elazar', 0.88, 0.98, 29), ('ethan', 1.13, 1.27, 11),
    ('adam', 0.89, 1.08, 12), ('daniel', 0.9, 0.94, 32), ('ariel', 0.84, 0.88, 14),
]
NEAR = 6  # of them stand close by
LEAD = 0.12
TAIL = 0.45


def record(job):
    voice, seeds = job
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts = load_text_to_speech(str(b / 'onnx'))
    sr = tts.sample_rate
    own = OWN / f'{voice}.json'
    style = load_voice_style([str(own if own.exists() else b / 'voices' / f'{voice}.json')])
    out = {}
    for seed in seeds:
        for i, (word, *_) in enumerate(WORDS):
            np.random.seed(seed)
            w, _ = tts(word, lang='he', style=style, total_step=10, speed=.8, text_is_phonemes=True, silence_duration=.1)
            w = np.asarray(w, dtype=np.float64).reshape(-1)
            loud = np.where(abs(w) > .03 * abs(w).max())[0]
            out[voice, seed, i] = w[max(0, loud[0] - int(.02 * sr)):loud[-1] + int(.03 * sr)]
    return sr, out


def band(w, sr, points):
    """`w` with its loudness at each pitch changed: points = [(Hz, dB)]."""
    f = np.fft.rfftfreq(len(w), 1 / sr)
    hz, db = zip(*points)
    return np.fft.irfft(np.fft.rfft(w) * 10 ** (np.interp(np.log(f + 1), np.log(hz), db) / 20), len(w))


def shout(w, sr):
    """A loud voice has less at the bottom and much more where the ear is keenest, and hardly rises and falls in strength."""
    w = band(w, sr, [(60, -30), (180, -9), (500, 0), (1200, 7), (2800, 10), (4500, 5), (9000, -2), (16000, -14)])
    k = np.hanning(int(.08 * sr))
    env = np.sqrt(np.convolve(w ** 2, k / k.sum(), 'same')) + 1e-6
    w = w * (env / env.max() + .03) ** -.6
    w /= np.sqrt((w ** 2).mean())
    return np.tanh(w * .9) / .9


def rubber(w, sr, longer=1.0, higher=1.0):
    """`w` so many times longer and higher, its throat as it was."""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af',
                        f'rubberband=tempo={1 / longer}:pitch={higher}:formant=preserved:pitchq=quality', '-f', 'f32le', '-'],
                       input=w.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, '<f4').astype(np.float64)


def vowel(w, sr):
    """Where the long vowel of the word is held (s): the longest stretch that sounds as most of the word does."""
    s = spectrum(w, sr)
    n = int(HOP * sr)
    loud = np.array([np.sqrt((w[i:i + 2 * n] ** 2).mean()) for i in range(0, len(w), n)])[:len(s)]
    s = s[:len(loud), :26]
    d = np.linalg.norm(s - np.median(s[loud > .4 * loud.max()], axis=0), axis=1)
    same = np.where((d < 1.6 * np.median(d)) & (loud > .25 * loud.max()))[0]
    runs = np.split(same, np.where(np.diff(same) > 6)[0] + 1)
    run = max(runs, key=len)
    a, b = run[0] * HOP + .05, run[-1] * HOP - .05
    return (a, b) if b - a > .1 else (run[0] * HOP, run[-1] * HOP)


def man(args):
    """One man's whole cry: his words begin about when the others' do."""
    i, words, long, sr = args
    _, throat, height, _ = MEN[i]
    r = np.random.default_rng(100 + i)
    near = i < NEAR
    size = LEAD + sum((l if long else s) or SHEM for _, l, s, _ in WORDS) + sum(w[3] for w in WORDS) + TAIL
    out = np.zeros(int(size * sr))
    start = LEAD
    for (word, l, s, breath), w in zip(WORDS, words):
        seconds = l if long else s
        w = pitch(w, throat)
        late = float(np.clip(r.normal(0, .022 if near else .035), -.05, .07))
        if seconds:
            a, b = vowel(w, sr)
            total = len(w) / sr
            # the last word fades out man by man; the others all close together, so that the sound that ends them is clear
            mine = seconds - (abs(r.normal(0, .15 if long else .06)) if word is WORDS[-1][0] else 0)
            hold = max(mine - (total - (b - a)), b - a)
            k = hold / (b - a)
            x = np.arange(0, a + hold + total - b, HOP)
            at = np.interp(x, [0, a, a + hold, a + hold + total - b], [0, a, b, total])
            # the voice sways a little on it, at his own pace
            at = at + .004 / k * np.sin(2 * np.pi * r.uniform(.5, 1.1) * x + r.uniform(0, 6)) * (x > a) * (x < a + hold)
            w = follow(np.concatenate([rubber(w, sr, k, height / throat), np.zeros(sr // 4)]), np.clip(at, 0, None) * k, sr)
        else:
            w = rubber(w, sr, 1, height / throat)
        n = int(.02 * sr)
        w[:n] *= np.linspace(0, 1, n)
        w[-3 * n:] *= np.linspace(1, 0, 3 * n)
        w = shout(w, sr)
        o = max(0, int((start + late) * sr))
        w = w[:len(out) - o]
        out[o:o + len(w)] += w
        start += (seconds or SHEM) + breath
    return out


def save(out, sr, path, codec=()):
    raw = (out.T * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', str(1 if out.ndim == 1 else 2), '-i', '-', *codec, str(path)], input=raw, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', type=Path, help='keep the takes in this file, and mix from it next time')
    ap.add_argument('--solo', type=Path)
    a = ap.parse_args()
    os.environ.setdefault('ORT_NUM_THREADS', '2')
    with ProcessPoolExecutor(6) as ex:
        got = pickle.loads(a.clips.read_bytes()) if a.clips and a.clips.exists() else {}
        need = {}
        for v, _, _, seed in MEN:
            if (v, seed, 0) not in got:
                need.setdefault(v, []).append(seed)
        for sr, takes in ex.map(record, need.items()):
            got.update(takes, sr=sr)
        if a.clips:
            a.clips.write_bytes(pickle.dumps(got))
        sr = got['sr']
        r = np.random.default_rng(5)
        sides = r.permutation(np.linspace(.1, np.pi / 2 - .1, len(MEN)))
        for long, name in ((True, 'baruch-shem-vidui'), (False, 'baruch-shem')):
            said = list(ex.map(man, [(i, [got[v, seed, k] for k in range(len(WORDS))], long, sr) for i, (v, _, _, seed) in enumerate(MEN)]))
            out = np.zeros((2, len(said[0])))
            for i, w in enumerate(said):
                if a.solo and long:
                    a.solo.mkdir(parents=True, exist_ok=True)
                    save(w * .2, sr, a.solo / f'{i:02d}-{MEN[i][0]}.mp3')
                near = i < NEAR
                if not near:  # farther off: duller
                    w = band(w, sr, [(60, 0), (1500, 0), (4000, -4), (9000, -14), (16000, -24)])
                loud = r.uniform(.7, 1) if near else r.uniform(.45, .65)
                for c, g in enumerate((np.cos(sides[i]), np.sin(sides[i]))):
                    out[c] += w * loud * g
            out *= .16 / np.sqrt((out ** 2).mean())
            out = np.tanh(out / .8) * .8
            save(out, sr, SOUNDS / f'{name}.m4a', ['-c:a', 'aac', '-b:a', '128k'])
            print(f'{name}: {len(MEN)} men, {out.shape[1] / sr:.2f} s')


if __name__ == '__main__':
    main()
