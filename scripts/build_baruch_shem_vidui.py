#!/usr/bin/env python3
"""
"Baruch Shem kevod malchuto le'olam va'ed" drawn out by all the people for as long as the Kohen Gadol says the vidui
(public/sounds/baruch-shem-vidui.m4a): begun as they hear the Name, over a second before he ends "titharu".

The men, their voices and their distance are those of build_baruch_shem.py. Each part of the line is spoken by every
man and laid along one of them; then its vowels are held, while the consonants keep about their own length, and each
voice sways a little in its own time, as voices do in a long note.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_baruch_shem_vidui.py [--clips FILE]

Played by src/scenario/baruch-shem.ts. Needs what build_voice_he.py needs, and ffmpeg with rubberband.
"""
import argparse
import os
import pickle
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from build_baruch_shem import MEN, NEAR, VOICES, band, shout
from build_birkat import HOP, along, follow, pitch, spectrum

OUT = Path(__file__).parent.parent / 'public' / 'sounds' / 'baruch-shem-vidui.m4a'
# the parts, with a breath between them, and how long each is held (s)
PARTS = [('baʁˈuχ ʃˈem', 5.9), ('kvˈod malχutˈo', 7.8), ('leʔolˈam vaʔˈed!', 8.0)]
BREATH = 0.45
LEAD = 0.1
TAIL = 0.45
SEEDS = range(1, 6)
HELD = 5  # each voice is first drawn out this many times, evenly


def record(voice):
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts = load_text_to_speech(str(b / 'onnx'))
    sr = tts.sample_rate
    style = load_voice_style([str(b / 'voices' / f'{voice}.json')])
    out = []
    for text, _ in PARTS:
        takes = []
        for seed in SEEDS:
            np.random.seed(seed)
            w, _ = tts(text, lang='he', style=style, total_step=10, speed=.6, text_is_phonemes=True, silence_duration=.1)
            w = np.asarray(w, dtype=np.float64).reshape(-1)
            loud = np.where(abs(w) > .03 * abs(w).max())[0]
            takes.append(w[max(0, loud[0] - int(.02 * sr)):loud[-1] + int(.03 * sr)])
        out.append(takes)
    return sr, out


def drawn(w, sr):
    """`w` HELD times as long, its pitch as it was."""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af',
                        f'rubberband=tempo={1 / HELD}:formant=preserved', '-f', 'f32le', '-'], input=w.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, '<f4').astype(np.float64)


def held(lead, sr, seconds):
    """For every moment (HOP) of the long line, the moment of `lead`: slow where a vowel sounds, quick between."""
    s = spectrum(lead, sr)
    n = int(HOP * sr)
    loud = np.array([np.sqrt((lead[i:i + n * 2] ** 2).mean()) for i in range(0, len(lead), n)])[:len(s)]
    s = s[:len(loud)]
    change = np.linalg.norm(np.gradient(s[:, :26], axis=0), axis=1)
    k = np.hanning(7)
    change = np.convolve(change, k / k.sum(), 'same')
    vowel = (loud / loud.max()) ** 1.2 * np.exp(-change / np.median(change))
    # (not a hissing sound, however even it is)
    f = np.abs(np.fft.rfft(np.stack([np.pad(lead, (0, 1024))[i:i + 1024] for i in range(0, len(lead), n)][:len(s)]) * np.hanning(1024))) ** 2
    cut = int(1800 * 1024 / sr)
    vowel *= (f[:, :cut].sum(1) / f.sum(1)) ** 4
    vowel /= vowel.max()
    # how much must the vowels be held for it to come to `seconds`
    lo, hi = 0, 400
    for _ in range(40):
        m = (lo + hi) / 2
        long = np.minimum(1 + m * vowel, 22)
        lo, hi = (m, hi) if long.sum() * HOP < seconds else (lo, m)
    t = np.concatenate([[0], np.cumsum(long)]) * HOP
    return np.interp(np.arange(0, seconds, HOP), t, np.arange(len(t)) * HOP)


def man(args):
    w, lead, slow, sr, seed, near = args
    r = np.random.default_rng(seed)
    at = along(w, lead, sr)
    grid = np.arange(len(at)) * HOP
    t = np.arange(len(slow)) * HOP
    end = t[-1]
    late = np.clip(r.normal(.03, .07 if near else .14), -.1, .35)
    pad = np.arange(-.15, end + .4, HOP)
    # on a long note each goes on to the next sound a little before or after the others
    mine = pad - late - np.interp(pad, np.linspace(0, end, 7), r.normal(0, .07, 7).clip(-.14, .14))
    where = np.interp(np.interp(mine, t, slow), grid, at) * HELD
    long = np.concatenate([drawn(w, sr), np.zeros(sr)])
    # the voice sways, each at its own pace
    x = np.arange(len(pad)) * HOP
    where = where + .0022 * np.sin(2 * np.pi * r.uniform(4.2, 5.6) * x + r.uniform(0, 6)) + .006 * np.sin(2 * np.pi * r.uniform(.4, .9) * x + r.uniform(0, 6))
    out = follow(long, np.clip(where, 0, None), sr)
    # nor do all run out of breath together
    stop = end + late - abs(r.normal(0, .25))
    on = np.interp(np.arange(len(out)) / sr - .15, [late - .06, late + .05, stop - .35, stop + .02], [0, 1, 1, 0])
    return shout(out, sr) * on


def main():
    ap = argparse.ArgumentParser()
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
        high = [1.12 * r.uniform(.9, 1.13) for _ in range(MEN)]
        place = [(r.uniform(.6, 1) if i < NEAR else r.uniform(.25, .55), r.uniform(0, np.pi / 2)) for i in range(MEN)]
        total = LEAD + sum(s for _, s in PARTS) + BREATH * (len(PARTS) - 1) + TAIL
        out = np.zeros((2, int(total * sr)))
        start = LEAD
        for part, (_, seconds) in enumerate(PARTS):
            takes = [w for _, ps in got for w in ps[part]]
            men = [pitch(takes[(i * 7) % len(takes)], h) for i, h in enumerate(high)]
            lead = sorted(men, key=len)[MEN // 2]
            slow = held(lead, sr, seconds)
            said = ex.map(man, [(m, lead, slow, sr, 1000 * part + i, i < NEAR) for i, m in enumerate(men)])
            for i, w in enumerate(said):
                if i >= NEAR:  # farther off: duller
                    w = band(w, sr, [(60, 0), (1500, 0), (4000, -4), (9000, -14), (16000, -24)])
                loud, side = place[i]
                o = max(0, int((start - .15) * sr))
                w = w[int((o / sr - start + .15) * sr):]
                for c, g in enumerate((np.cos(side), np.sin(side))):
                    n = min(len(w), out.shape[1] - o)
                    out[c, o:o + n] += w[:n] * loud * g
            start += seconds + BREATH
    out *= .16 / np.sqrt((out ** 2).mean())
    out = np.tanh(out / .8) * .8
    out[:, -int(.12 * sr):] *= np.linspace(1, 0, int(.12 * sr))
    raw = (out.T * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '112k', str(OUT)], input=raw, check=True)
    print(f'{MEN} men, {total:.2f} s')


if __name__ == '__main__':
    main()
