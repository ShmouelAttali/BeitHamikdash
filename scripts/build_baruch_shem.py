#!/usr/bin/env python3
"""
"Baruch Shem kevod malchuto le'olam va'ed", cried out by all the people in the Azara (public/sounds/baruch-shem.m4a).

Made as Birkat Kohanim is (build_birkat.py): many takes of five voices, each man higher or lower than the others,
laid along one of them and let go a little. But a crowd, not a row: MEN of them all round you, the near ones clear and
together, those behind them looser and softer. The voices only speak, so each is lifted, pressed and brightened to
sound as one who calls out loud. No echo: it is under the open sky.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_baruch_shem.py [--clips FILE] [--wav FILE]

Played by src/scenario/baruch-shem.ts, which takes its length from the file. Needs what build_voice_he.py needs.
"""
import argparse
import os
import pickle
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from build_birkat import HOP, along, follow, pitch

OUT = Path(__file__).parent.parent / 'public' / 'sounds' / 'baruch-shem.m4a'
LINE = 'baʁˈuχ ʃˈem kvˈod malχutˈo, leʔolˈam vaʔˈed!'
VOICES = ['jonathan', 'michael', 'ethan', 'daniel', 'david']
SEEDS = range(1, 9)
SPEED = .55  # slowly, word by word
MEN = 24
NEAR = 7  # of them stand close by
LEAD = 0.12


def record(voice):
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts = load_text_to_speech(str(b / 'onnx'))
    sr = tts.sample_rate
    style = load_voice_style([str(b / 'voices' / f'{voice}.json')])
    out = []
    for seed in SEEDS:
        np.random.seed(seed)
        w, _ = tts(LINE, lang='he', style=style, total_step=10, speed=SPEED, text_is_phonemes=True, silence_duration=.1)
        w = np.asarray(w, dtype=np.float64).reshape(-1)
        loud = np.where(abs(w) > .02 * abs(w).max())[0]
        out.append(w[max(0, loud[0] - int(.02 * sr)):loud[-1] + int(.05 * sr)])
    return sr, out


def band(w, sr, points):
    """`w` with its loudness at each pitch changed: points = [(Hz, dB)]."""
    f = np.fft.rfftfreq(len(w), 1 / sr)
    hz, db = zip(*points)
    return np.fft.irfft(np.fft.rfft(w) * 10 ** (np.interp(np.log(f + 1), np.log(hz), db) / 20), len(w))


def shout(w, sr):
    """A loud voice has less at the bottom and much more where the ear is keenest, and hardly rises and falls in strength."""
    w = band(w, sr, [(60, -30), (180, -9), (500, 0), (1200, 7), (2800, 10), (4500, 5), (9000, -2), (16000, -14)])
    k = np.hanning(int(.05 * sr))
    env = np.sqrt(np.convolve(w ** 2, k / k.sum(), 'same')) + 1e-6
    w = w * (env / env.max() + .03) ** -.45
    w /= np.sqrt((w ** 2).mean())
    return np.tanh(w * .9) / .9


def man(args):
    w, lead, sr, seed, near = args
    r = np.random.default_rng(seed)
    at = along(w, lead, sr)
    t = np.arange(len(at)) * HOP
    s = .028 if near else .06
    late = np.clip(r.normal(0 if near else .03, s), -.07, .17)
    pad = np.arange(-.1, t[-1] + .3, HOP)
    at = np.interp(pad - late - np.interp(pad, np.linspace(0, t[-1], 5), r.normal(0, s * .6, 5).clip(-.05, .05)), t, at, left=-1, right=len(w) / sr + 1)
    return shout(follow(np.concatenate([w, np.zeros(sr)]), np.where(at < 0, len(w) / sr + .5, at), sr), sr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--wav', type=Path)
    ap.add_argument('--clips', type=Path, help='keep the takes in this file, and mix from it next time')
    a = ap.parse_args()
    os.environ.setdefault('ORT_NUM_THREADS', '2')
    with ProcessPoolExecutor(6) as ex:
        if a.clips and a.clips.exists():
            got = pickle.loads(a.clips.read_bytes())
        else:
            got = list(ex.map(record, VOICES))
            if a.clips:
                a.clips.write_bytes(pickle.dumps(got))
        sr = got[0][0]
        r = np.random.default_rng(5)
        takes = [w for _, ws in got for w in ws]
        # called out: higher than they speak, each as his own throat has it
        men = [pitch(takes[i % len(takes)], 1.12 * r.uniform(.9, 1.13)) for i in range(MEN)]
        lead = sorted(men, key=len)[MEN // 2]
        said = list(ex.map(man, [(m, lead, sr, 100 + i, i < NEAR) for i, m in enumerate(men)], chunksize=4))
    size = int((LEAD + len(lead) / sr + .55) * sr)
    out = np.zeros((2, size))
    for i, w in enumerate(said):
        near = i < NEAR
        if not near:  # farther off: duller
            w = band(w, sr, [(60, 0), (1500, 0), (4000, -4), (9000, -14), (16000, -24)])
        loud = r.uniform(.6, 1) if near else r.uniform(.25, .55)
        side = r.uniform(0, np.pi / 2)
        o = int((LEAD - .1) * sr) if near else int((LEAD - .1 + r.uniform(0, .05)) * sr)
        w = w[:size - o]
        for c, g in enumerate((np.cos(side), np.sin(side))):
            d = int(abs(side - np.pi / 4) * .0004 * sr) if (side > np.pi / 4) == (c == 0) else 0  # to the farther ear a little later
            n = min(len(w), size - o - d)
            out[c, o + d:o + d + n] += w[:n] * loud * g
    out *= .16 / np.sqrt((out ** 2).mean())
    out = np.tanh(out / .8) * .8
    out[:, -int(.12 * sr):] *= np.linspace(1, 0, int(.12 * sr))
    raw = (out.T * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    for f, codec in [(OUT, ['-c:a', 'aac', '-b:a', '128k'])] + ([(a.wav, [])] if a.wav else []):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', '2', '-i', '-', *codec, str(f)], input=raw, check=True)
    print(f'{MEN} men, {size / sr:.2f} s')


if __name__ == '__main__':
    main()
