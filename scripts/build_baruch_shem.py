#!/usr/bin/env python3
"""
"Baruuuch, shem kevoood malchutooo le'olaaam va'eeed", sung by the people in the Azara. Two files in
public/sounds, played by src/scenario/baruch-shem.ts:

    baruch-shem-vidui.m4a   as long as the vidui, over which the Kohen Gadol is heard
    baruch-shem.m4a         the same with its long vowels shorter, at the lots

All of it is the singing of one man (the user), who recorded it on a phone; the recording is not in the repository.
Each of MEN is that recording in another tone: the hills of its spectrum are moved up or down, as by a smaller or a
larger throat, and nothing of the long one is cut or rejoined, so that the words stay clear (voices made by a machine, and beats of
the voice laid one by one, sounded like robots). Each also runs a very little ahead and behind of the others, which
bends his tune a little too; more than some 20 ms apart, the last word is no longer understood. No echo: it is
under the open sky.

    python scripts/build_baruch_shem.py RECORDING [--solo DIR]

--solo: also each man alone, to hear him (or have him transcribed). Needs numpy and ffmpeg.
"""
import argparse
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

SOUNDS = Path(__file__).parent.parent / 'public' / 'sounds'
SR = 44100
BEGIN, END = 1.3, 19.4  # the singing in the recording (s)
# its long vowels in the recording (s): baruuuch, kevoood, malchutooo, le'olaaam, va'eeed
LONG = [(2.0, 4.25), (5.76, 7.42), (8.27, 10.9), (12.0, 14.6), (15.06, 18.9)]
SHORT = 0.4  # in the short one they take this much of their time
SECONDS = 18.32  # the long file; its words are over 0.45 s before (TAIL in baruch-shem.ts)
# throat (over 1: smaller), dB an octave above 500 Hz, (Hz, dB there), sway (semitones), seed,
# how loud, side (-1 left .. 1 right), late (s)
MEN = {
    'as he is': (.97, 0, (2600, 1), 0, 1, 1, .1, 0),
    'thick': (.88, -1, (350, 1), 0, 2, .9, -.45, .0045),
    'very thick': (.80, -2, (280, 2), 0, 3, .85, .65, .00825),
    'thin': (1.10, .5, (3000, 2), 0, 4, .85, -.8, .00225),
    'very thin': (1.19, 1, (1800, 2), 0, 5, .7, .4, .0105),
    'old': (.93, -2.5, (1100, 2), .15, 9, .8, -.2, .0063),
}


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(float)


def save(out, sr, path, codec=()):
    raw = (out.T * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', str(1 if out.ndim == 1 else 2), '-i', '-', *codec, str(path)], input=raw, check=True)


def shorter(x):
    """The recording with its long vowels `SHORT` of their time: pieces of it, each begun where it goes on best from the last."""
    t = np.array([0, *(e - BEGIN for v in LONG for e in v), END - BEGIN])
    took = np.diff(t) * np.where(np.arange(len(t) - 1) % 2, SHORT, 1)
    comes = np.concatenate([[0], np.cumsum(took)])
    n, far = int(.04 * SR), int(.009 * SR)
    h = n // 2
    w = np.hanning(n + 1)[:n]
    y = np.pad(x, (n + far, SR))
    out = np.zeros(int(comes[-1] * SR) + 2 * n)
    last = None
    for o in range(0, int(comes[-1] * SR), h):
        p = int(np.interp(o / SR, comes, t) * SR) + n + far
        if last is not None:
            goes_on = y[last + h:last + h + n]
            if abs(last + h - p) <= far:
                p = last + h  # nothing to cut here
            else:
                s = np.lib.stride_tricks.sliding_window_view(y[p - far:p + far + n], n)
                p += int((s @ goes_on / (np.linalg.norm(s, axis=1) + 1e-6)).argmax()) - far
        out[o:o + n] += y[p:p + n] * w
        last = p
    return out[:int(comes[-1] * SR)]


def throat(x, size, eq):
    """The same voice, the hills of its spectrum moved by `size`; its height and its moments are untouched."""
    n = 2048
    w = np.hanning(n)
    x = np.pad(x, n)
    k = np.arange(n // 2 + 1)
    out, over = np.zeros(len(x) + n), np.zeros(len(x) + n)
    c0 = int(.0024 * SR)
    for i in range(0, len(x) - n, n // 4):
        s = np.fft.rfft(x[i:i + n] * w)
        loud = np.log(np.abs(s) + 1e-5)
        a = loud.copy()
        for _ in range(12):  # the hills go over the overtones, not between them
            c = np.fft.irfft(a)
            c[c0:-c0 + 1] = 0
            hills = np.fft.rfft(c).real
            a = np.maximum(loud, hills)
        moved = np.clip(np.interp(k / size, k, hills) - hills, -3.2, 2.3)
        out[i:i + n] += np.fft.irfft(s * np.exp(moved) * eq) * w
        over[i:i + n] += w * w
    return (out / np.maximum(over, .1))[n:len(x) - n]


def man(job):
    x, (size, tilt, (hz, db), sway, seed, *_) = job
    r = np.random.default_rng(seed)
    q = np.maximum(np.fft.rfftfreq(2048, 1 / SR), 1)
    eq = tilt * np.log2(np.maximum(q, 500) / 500) + db * np.exp(-(np.log2(q / hz) / .4) ** 2)
    y = throat(x, size, 10 ** (eq / 20))
    # a little ahead and behind, slowly
    t = np.arange(len(y)) / SR
    g = np.arange(0, t[-1] + .1, .05)
    k = np.hanning(61)
    off = np.convolve(r.normal(size=len(g) + 60), k / k.sum(), 'valid')
    off = (off - off.mean()) / off.std() * .01
    at = t + np.interp(t, g, off) + sway / 12 * np.log(2) / (2 * np.pi * 5.1) * np.sin(2 * np.pi * 5.1 * t)
    y = np.interp(np.clip(at, 0, t[-1]) * SR, np.arange(len(y)), y)
    h = np.hanning(int(.05 * SR))
    env = np.sqrt(np.convolve(y ** 2, h / h.sum(), 'same'))
    y = y * np.clip(env / np.percentile(env, 95), .05, None) ** -.25
    m = int(.05 * SR)
    y[:m] *= np.linspace(0, 1, m)
    y[-m:] *= np.linspace(1, 0, m)
    return y / np.sqrt((y ** 2).mean())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recording', type=Path)
    ap.add_argument('--solo', type=Path)
    a = ap.parse_args()
    x = load(a.recording)[int(BEGIN * SR):int(END * SR)]
    with ProcessPoolExecutor(4) as ex:
        for name, src, size in (('baruch-shem-vidui', x, int(SECONDS * SR)), ('baruch-shem', shorter(x), None)):
            size = size or len(src) + int(.33 * SR)
            out = np.zeros((2, size))
            for who, w in zip(MEN, ex.map(man, [(src, m) for m in MEN.values()])):
                *_, loud, side, late = MEN[who]
                i = int(late * SR)
                w = w[int(.03 * SR):][:size - i]
                angle = (side + 1) * np.pi / 5 + np.pi / 20
                out[0, i:i + len(w)] += w * loud * np.cos(angle)
                out[1, i:i + len(w)] += w * loud * np.sin(angle)
                if a.solo:
                    a.solo.mkdir(parents=True, exist_ok=True)
                    save(w * .1, SR, a.solo / f'{name}-{who.replace(" ", "-")}.mp3')
            out *= .9 / abs(out).max()  # (never pressed: that is heard as a machine)
            save(out, SR, SOUNDS / f'{name}.m4a', ['-c:a', 'aac', '-b:a', '160k'])
            print(f'{name}: {len(MEN)} men, {size / SR:.2f} s, strength {np.sqrt((out ** 2).mean()):.3f}')


if __name__ == '__main__':
    main()
