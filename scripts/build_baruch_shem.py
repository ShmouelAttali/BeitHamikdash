#!/usr/bin/env python3
"""
"Baruuuch, shem kevoood malchutooo le'olaaam va'eeed", sung out by the people in the Azara. Two files in
public/sounds, played by src/scenario/baruch-shem.ts:

    baruch-shem-vidui.m4a   as long as the vidui, over which the Kohen Gadol is heard
    baruch-shem.m4a         the same with its long vowels shorter, at the lots

The tune and the length of every syllable (PLAN, TUNE) are those the user sang.

MEN, each with a voice of his own: another speaker, or the same one with another throat (its size). None has the
Kohen Gadol's voice (michael). Each word is spoken with its vowel already long; then it is laid along the tune, beat
of the voice by beat (sing), so that the throat stays as it was. The men are some 30 ms apart, each a very little off
the tune and with a sway of his own, and do not run out of breath together at the end. The voices only speak, so each
is pressed and brightened to sound as one who calls out loud. No echo: it is under the open sky.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_baruch_shem.py [--clips FILE] [--solo DIR]

--solo: also each man alone, to hear him (or have him transcribed). Needs what build_voice_he.py needs.
"""
import argparse
import os
import pickle
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from build_birkat import HOP, pitch, spectrum

SOUNDS = Path(__file__).parent.parent / 'public' / 'sounds'
OWN = Path(__file__).with_name('voices')
# (word; when it begins, its long vowel begins, that vowel ends, the word ends), in seconds
PLAN = [
    ('baʁˈuuuuuuuuχ', 1.5, 2.0, 4.25, 4.5),
    ('ʃˈem', 4.58, None, None, 5.22),
    ('kevˈoooooooood', 5.24, 5.76, 7.42, 7.6),
    ('malχutˈoooooooo', 7.56, 8.27, 10.9, 11.02),
    ('leʔolˈaaaaaaaam', 11.4, 12.0, 14.6, 14.82),
    ('vaʔˈeeeeeeeed!', 14.8, 15.06, 18.9, 19.15),
]
BEGIN, END = 1.45, 19.2
# the tune: (when, how many semitones over 110 Hz)
TUNE = [
    (1.45, 2), (1.6, 3.8), (1.75, 4.9), (1.95, 3.8), (2.06, 9), (2.15, 10.4), (4.5, 10.6), (4.6, 9.6), (4.85, 10),
    (5.22, 10), (5.3, 10.7), (5.7, 10.8), (5.78, 13.05), (6.15, 13.2), (6.32, 14), (7.55, 14), (7.66, 13),
    (7.86, 12.4), (7.98, 11.2), (8.2, 11.0), (8.32, 10.2), (8.7, 9.9), (8.95, 9.9), (9.1, 8), (9.3, 5.4), (9.42, 8),
    (9.55, 9.5), (10.3, 9.8), (11.05, 10), (11.42, 6.6), (11.58, 9.1), (11.72, 8.1), (11.95, 8.9), (12.05, 8.0),
    (12.2, 8.4), (12.36, 7), (12.42, 5.2), (12.5, 8.6), (12.6, 5.8), (12.72, 3.6), (12.84, 4.8), (13.0, 2.9),
    (13.14, 5), (13.24, 2.2), (13.5, 2.4), (14.75, 2.5), (14.82, 11.2), (14.96, 11.4), (15.04, 5.7), (15.3, 6.7),
    (15.5, 5.6), (15.62, 4.2), (15.78, 6), (15.88, 1.6), (16.1, 2.6), (16.32, 2.9), (16.42, 4.6), (17, 4.9),
    (19.2, 4.9),
]
SHORT = 0.4  # in the short one the long vowels take this much of their time, and the rest as long as in the other
# voice, size of the throat (over 1: smaller), seed
MEN = [
    ('jonathan', 1.0, 20), ('david', 1.0, 23), ('elazar', 1.0, 41), ('ethan', 1.0, 4),
    ('adam', 1.0, 27), ('daniel', 1.0, 6), ('ariel', 1.0, 7), ('jonathan', 0.86, 8),
    ('david', 1.14, 9), ('elazar', 0.88, 29), ('ethan', 1.13, 11), ('adam', 0.89, 12),
    ('daniel', 0.9, 32), ('ariel', 0.84, 14),
]
NEAR = 6  # of them stand close by
LEAD = 0.12
TAIL = 0.45
STEP = 0.005  # seconds, for the tune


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
        for i, (word, *_) in enumerate(PLAN):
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


def track(x, sr):
    """The height of the voice every STEP (Hz), and whether it sounds there."""
    n, h = int(.04 * sr), int(STEP * sr)
    lo, hi = int(sr / 330), int(sr / 70)
    win = np.hanning(n)
    own = np.fft.irfft(abs(np.fft.rfft(win, 4 * n)) ** 2)[:hi + 2]
    like, loud = [], []
    y = np.pad(x, n // 2)
    for i in range(0, len(x), h):
        s = y[i:i + n]
        s = np.pad(s, (0, n - len(s)))
        loud.append(np.sqrt((s ** 2).mean()))
        a = np.fft.irfft(abs(np.fft.rfft((s - s.mean()) * win, 4 * n)) ** 2)[:hi + 2] / (own + 1e-9)
        like.append(a[lo:hi] / (a[0] + 1e-9))
    like, loud = np.array(like), np.array(loud)
    lags = np.arange(lo, hi)
    like = (like - .06 * np.log2(lags / lo))[:, ::2]  # rather the higher octave
    lags = lags[::2]
    # the best way through all of it that doesn't jump
    far = abs(np.log2(lags)[:, None] - np.log2(lags)[None]) * 4
    score, back = like[0], []
    for c in like[1:]:
        m = score[None, :] - far
        k = m.argmax(1)
        back.append(k)
        score = m[np.arange(len(k)), k] + c
    j = score.argmax()
    way = [j]
    for k in back[::-1]:
        j = k[j]
        way.append(j)
    way = np.array(way[::-1])
    return sr / lags[way], (like[np.arange(len(way)), way] > .45) & (loud > .06 * loud.max())


def beats(x, sr):
    """Where each beat of the voice is (samples), and whether it is one (between them: every 6 ms, for the hissing sounds)."""
    f, voiced = track(x, sr)
    k = np.fft.rfftfreq(len(x), 1 / sr)
    low = np.fft.irfft(np.fft.rfft(x) * np.exp(-(k / 500) ** 4), len(x))
    if (low ** 3).mean() < 0:
        low = -low
    at, real, t = [], [], 0
    while t < len(x) - 1:
        j = min(int(t / int(STEP * sr)), len(f) - 1)
        if voiced[j]:
            one = sr / f[j]
            a, b = (int(at[-1] + .75 * one), int(at[-1] + 1.25 * one)) if real and real[-1] else (int(t), int(t + one))
            b = min(b, len(x))
            if b - a < 2:
                break
            q = a + int(low[a:b].argmax())
            t = q + one * .9
        else:
            q = int(t)
            t += .006 * sr
        at.append(q)
        real.append(bool(voiced[j]))
    return np.array(at), np.array(real)


def sing(x, sr, at, hz, r):
    """`x` as it is at the moments `at`, at the heights `hz` (both every STEP), its throat as it was (PSOLA)."""
    m, real = beats(x, sr)
    size = int(len(at) * STEP * sr)
    pad = 4000
    out, y = np.zeros(size + pad), np.pad(x, pad)
    t, last = 0., -1
    while t < size - 1:
        g = min(int(t / sr / STEP), len(at) - 1)
        p = at[g] * sr
        j = min(max(int(np.searchsorted(m, p)), 0), len(m) - 1)
        if j and abs(m[j - 1] - p) < abs(m[j] - p):
            j -= 1
        speed = (at[min(g + 4, len(at) - 1)] - at[max(g - 4, 0)]) / (8 * STEP)
        if real[j]:
            if speed < .5:  # held: not the same beat again and again
                q = j + int(r.integers(-3, 4))
                if 0 <= q < len(m) and real[min(j, q):max(j, q) + 1].all() and q != last:
                    j = q
            last = j
            near = [abs(m[k] - m[j]) for k in (j - 1, j + 1) if 0 <= k < len(m) and real[k]]
            one = int(min(max(np.mean(near) if near else sr / 130, sr / 330), sr / 70))
            step = sr / hz[g]
        else:
            one = step = int(.006 * sr)
        grain = y[m[j] + pad - one:m[j] + pad + one] * np.hanning(2 * one)
        if real[j]:
            grain = grain * (step / one) ** .5
        elif speed < .5 and r.random() < .5:
            grain = grain[::-1]
        o = int(t)
        a, e = max(0, one - o), min(2 * one, len(out) - o + one)
        out[o - one + a:o - one + e] += grain[a:e]
        t += step
    return out[:size]


def clock(k):
    """The moments of the tune, and when each comes if the long vowels take `k` of their time."""
    if k == 1:
        return np.array([BEGIN, END]), np.array([0, END - BEGIN])
    t = [BEGIN, *(x for p in PLAN if p[2] for x in p[2:4]), END]
    took = [(b - a) * (k if i % 2 else 1) for i, (a, b) in enumerate(zip(t, t[1:]))]
    return np.array(t), np.concatenate([[0], np.cumsum(took)])


def man(args):
    """One man's whole cry; `k`: how much of their time the long vowels take."""
    i, words, k, sr = args
    _, throat, _ = MEN[i]
    r = np.random.default_rng(200 + i)
    near = i < NEAR
    times, comes = clock(k)
    out = np.zeros(int((comes[-1] + LEAD + TAIL) * sr))

    def moments(a, b):
        if k == 1:
            return np.arange(a, b, STEP)
        return np.interp(np.arange(np.interp(a, times, comes), np.interp(b, times, comes), STEP), comes, times)
    when, tune = np.array(TUNE).T
    off, rate, sway, slow = float(r.normal(0, .1)), r.uniform(4.6, 5.8), r.uniform(0, 6), r.uniform(0, 6)
    for (word, begins, held, let, ends), x in zip(PLAN, words):
        x = pitch(x, throat)
        size = len(x) / sr
        late = float(np.clip(r.normal(0, .02 if near else .033), -.05, .06))
        if held:
            p, q = vowel(x, sr)
            end = ends - (abs(r.normal(0, .15)) if word is PLAN[-1][0] else 0)
            tail = min(size - q, ends - let + .06)
            t = moments(begins, end)
            at = np.interp(t, [begins, held, end - tail, end], [0, p, q, size])
        else:
            t = moments(begins, ends)
            at = np.interp(t, [begins, ends], [0, size])
        win = np.hanning(9)
        high = np.convolve(np.pad(np.interp(t, when, tune), 4, mode='edge'), win / win.sum(), 'valid')
        now = begins + np.arange(len(t)) * STEP
        high = high + off + .12 * np.sin(2 * np.pi * .37 * now + slow) + .22 * np.sin(2 * np.pi * rate * now + sway)
        w = sing(x, sr, at, 110 * 2 ** (high / 12), r)
        n = int(.015 * sr)
        w[:n] *= np.linspace(0, 1, n)
        w[-4 * n:] *= np.linspace(1, 0, 4 * n)
        w = shout(w, sr)
        o = max(0, int((np.interp(begins, times, comes) + LEAD + late) * sr))
        w = w[:len(out) - o]
        out[o:o + len(w)] += w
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
        for v, _, seed in MEN:
            if (v, seed, 0) not in got:
                need.setdefault(v, []).append(seed)
        for sr, takes in ex.map(record, need.items()):
            got.update(takes, sr=sr)
        if a.clips:
            a.clips.write_bytes(pickle.dumps(got))
        sr = got['sr']
        r = np.random.default_rng(5)
        sides = r.permutation(np.linspace(.1, np.pi / 2 - .1, len(MEN)))
        for k, name in ((1, 'baruch-shem-vidui'), (SHORT, 'baruch-shem')):
            said = list(ex.map(man, [(i, [got[v, seed, n] for n in range(len(PLAN))], k, sr) for i, (v, _, seed) in enumerate(MEN)]))
            out = np.zeros((2, len(said[0])))
            for i, w in enumerate(said):
                if a.solo and k == 1:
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
