#!/usr/bin/env python3
"""
Birkat Kohanim, said by many Kohanim together (public/sounds/birkat-0.m4a, -1, -2).

Fifteen men: three takes of each of five voices, a little higher or lower. Each man's words are
laid along those of one of them (the leader), and then let go a little: he begins a moment before
or after the others, and hurries or lingers a little on the way. So they are together, but never
exactly. Three files, one for each part of the row (five men each, one of every voice), all of
the same length: the game plays them at the same moment from three places (src/scenario/birkat.ts).

The Name is said "Hashem", as in all the recordings. One long blessing: only a breath between
the pesukim (Tamid 7:2; Sotah 7:6).

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_birkat.py [--wav FILE] [--clips FILE]

Prints where each pasuk begins, for PESUKIM in birkat.ts. Needs what build_voice_he.py needs.
"""
import argparse
import os
import pickle
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

OUT = Path(__file__).parent.parent / 'public' / 'sounds'
LINES = [
    # (a light stress on the segol of the resh too: without it the voices swallow that vowel)
    'jevaʁˈeχeχˈa haʃˈem, vejiʃmeʁˈeχa.',
    'jaʔˈeʁ haʃˈem panˈav ʔelˈeχa, viχunˈeka.',
    'jisˈa haʃˈem panˈav ʔelˈeχa, vejasˈem leχˈa ʃalˈom.',
]
# the seeds of each voice, for each pasuk: takes in which every word was heard right when transcribed
TAKES = {
    'jonathan': [[1, 3, 4], [6, 12, 13], [3, 4, 5]],
    'michael': [[3, 4, 5], [8, 9, 16], [1, 2, 5]],
    'ethan': [[1, 3, 10], [2, 5, 6], [6, 7, 10]],
    'daniel': [[1, 3, 4], [13, 15, 18], [1, 2, 5]],
    'david': [[1, 3, 5], [3, 11, 14], [1, 2, 7]],
}
HIGHER = [1.0, 0.94, 1.05]  # the three men of one voice
LEAD = 0.3  # seconds before the first word of the leader (EARLY fits in it)
EARLY = 0.2  # the most a man can be before or after him
BREATH = 0.5  # between the pesukim
TAIL = 0.5
HOP = 0.01  # seconds, for laying one man's words along another's


def record(voice: str):
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts = load_text_to_speech(str(b / 'onnx'))
    sr = tts.sample_rate
    style = load_voice_style([str(b / 'voices' / f'{voice}.json')])

    def say(text, seed):
        np.random.seed(seed)
        w, _ = tts(text, lang='he', style=style, total_step=10, speed=.8, text_is_phonemes=True, silence_duration=.25)
        w = np.asarray(w, dtype=np.float64).reshape(-1)
        loud = np.where(abs(w) > .01 * abs(w).max())[0]
        w = w[max(0, loud[0] - int(.03 * sr)):loud[-1] + int(.08 * sr)]
        return w * .1 / np.sqrt((w[abs(w) > .01] ** 2).mean())
    return sr, [[say(t, s) for s in seeds] for t, seeds in zip(LINES, TAKES[voice])]


def pitch(w, k):
    return np.interp(np.arange(0, len(w) - 1, k), np.arange(len(w)), w)


def spectrum(w, sr):
    """What is heard, every HOP seconds: the loudness in 26 bands, as a shape."""
    n, h = 1024, int(HOP * sr)
    x = np.pad(w, n // 2)
    f = np.abs(np.fft.rfft(np.stack([x[i:i + n] for i in range(0, len(w), h)]) * np.hanning(n)))
    edge = np.geomspace(150, 7500, 27) * n / sr
    b = np.log(np.stack([f[:, int(a):max(int(a) + 1, int(c))].mean(1) for a, c in zip(edge, edge[1:])], 1) + .05)
    loud = b.mean(1, keepdims=True)
    return np.concatenate([b - loud, 2 * (loud - loud.mean())], 1)


def along(w, lead, sr):
    """For every moment (HOP) of `lead`, the moment of `w` with the same sound (dynamic time warping)."""
    a, b = spectrum(lead, sr), spectrum(w, sr)
    d = np.sqrt(((a[:, None] - b[None]) ** 2).sum(2))
    c = np.full((len(a) + 1, len(b) + 1), np.inf)
    c[0, 0] = 0
    for i in range(len(a)):
        for j in range(len(b)):
            c[i + 1, j + 1] = d[i, j] + min(c[i, j], c[i, j + 1] + .3 * d[i, j], c[i + 1, j] + .3 * d[i, j])
    i, j, path = len(a), len(b), []
    while i and j:
        path.append((i - 1, j - 1))
        i, j = min(((i - 1, j - 1), (i - 1, j), (i, j - 1)), key=lambda p: c[p])
    p = np.array(path[::-1])
    m = np.array([p[p[:, 0] == t, 1].mean() for t in range(len(a))])
    k = np.hanning(15)
    return np.convolve(np.pad(m, 7, mode='edge'), k / k.sum(), 'valid') * HOP


def follow(w, at, sr):
    """`w` played so that at every HOP it is at the moments `at`, without changing its pitch (WSOLA)."""
    n = int(.04 * sr) // 2 * 2
    h, s = n // 2, int(.008 * sr)
    x = np.pad(w, n + s)
    size = int(len(at) * HOP * sr)
    out, win, last = np.zeros(size + 2 * n), np.hanning(n + 1)[:n], None
    for o in range(0, size, h):
        p = int(np.interp(o / sr / HOP, np.arange(len(at)), at) * sr) + n + s - h
        p = min(max(p, s), len(x) - n - s)
        if last is not None and last + h + n <= len(x):
            c = np.correlate(x[p - s:p + s + n], x[last + h:last + h + n], 'valid')
            p += int(c.argmax()) - s
        out[o:o + n] += x[p:p + n] * win
        last = p
    return out[h:h + size]


def man(args):
    """One man's three pesukim, along the leader's, each a little in his own time."""
    takes, leads, sr, seed = args
    r = np.random.default_rng(seed)
    out = []
    for w, lead in zip(takes, leads):
        at = along(w, lead, sr)
        t = np.arange(len(at)) * HOP
        # begins a little before or after, and wanders a little on the way
        late = np.clip(r.normal(0, .028), -.055, .065)
        wander = np.interp(t, np.linspace(0, t[-1], 5), np.clip(r.normal(0, .02, 5), -.035, .035))
        pad = np.arange(-EARLY, t[-1] + EARLY, HOP)  # room for being early or late
        at = np.interp(pad - late - np.interp(pad, t, wander), t, at, left=-1, right=len(w) / sr + 1)
        out.append(follow(np.concatenate([w, np.zeros(sr)]), np.where(at < 0, len(w) / sr + .5, at), sr))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--wav', type=Path, help='also the three parts together, to listen to')
    ap.add_argument('--clips', type=Path, help='keep the takes in this file, and mix from it next time')
    a = ap.parse_args()
    voices = list(TAKES)
    os.environ.setdefault('ORT_NUM_THREADS', '3')
    with ProcessPoolExecutor(5) as ex:
        if a.clips and a.clips.exists():
            got = pickle.loads(a.clips.read_bytes())
        else:
            got = list(ex.map(record, voices))
            if a.clips:
                a.clips.write_bytes(pickle.dumps(got))
        sr = got[0][0]
        men = [[pitch(g[1][i][j], HIGHER[j]) for i in range(3)] for j in range(3) for g in got]
        # the leader of each pasuk: the one of middle length
        leads = [sorted((m[i] for m in men), key=len)[len(men) // 2] for i in range(3)]
        said = list(ex.map(man, [(m, leads, sr, 40 + i) for i, m in enumerate(men)]))
    starts, t = [], LEAD
    for w in leads:
        starts.append(t)
        t += len(w) / sr + BREATH
    size = int((t - BREATH + TAIL) * sr)
    parts = np.zeros((3, size))
    r = np.random.default_rng(1)
    for i, m in enumerate(said):
        loud = r.uniform(.65, 1)
        for w, s in zip(m, starts):
            o = int((s - EARLY) * sr)
            w = w[:size - o]
            parts[i // 5, o:o + len(w)] += w * loud
    parts *= .1 / np.sqrt((parts.sum(0) ** 2).mean())
    parts = np.tanh(parts / .6) * .6
    for i, p in enumerate(parts):
        write(OUT / f'birkat-{i}.m4a', p, sr, ['-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart'])
    if a.wav:
        write(a.wav, parts.sum(0), sr, [])
    print('PESUKIM', [round(s, 2) for s in starts], 'length', round(size / sr, 2))


def write(path, w, sr, how):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', *how, str(path)],
                   input=w.astype('<f4').tobytes(), check=True)
    print(path, path.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
