#!/usr/bin/env python3
"""
Builds the opening music (public/music/overture.m4a) and the title-screen loop
(public/music/title-loop.m4a). Everything is synthesized here with numpy, except the
silver trumpets, which use the project's own recording (public/sounds/chatzotzrah.wav).

The opening flight (src/ui/intro.ts) is timed to this score: keep the times in
INTRO_TIMES there in step with the constants below.

  python3 scripts/build_overture.py      (needs numpy and ffmpeg)

The score, in D (60 bpm, one beat = 1 s):
  0-8    the dawn: a low drone and a far choir on D minor, wind
  8-16   the kinnor (lyre) enters with slow arpeggios, a soft frame drum
  16-25  rising: Bb, Gm, A; strings climb, a noise riser and a drum roll
  ~24.6  the whoosh as the camera sweeps over the Nikanor gate
  26     the reveal: timpani, the choir in D major, and the silver trumpets
         (teki'ah, teru'ah, teki'ah)
  26-46  D, G, A, D; settles into the title loop
"""
import os
import subprocess
import wave

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'music')
rng = np.random.default_rng(7)

REVEAL = 26.0
WHOOSH = 24.6
LENGTH = 46.0
LOOP = 24.0


def hz(note: str) -> float:
    names = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7,
             'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
    n, o = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


class Track:
    def __init__(self, seconds: float):
        self.n = int(seconds * SR)
        self.buf = np.zeros((2, self.n))

    def add(self, sig: np.ndarray, t0: float, pan: float = 0.0, gain: float = 1.0) -> None:
        """Mix a mono signal in at t0 (s), pan -1 (left) .. 1 (right)."""
        i = max(0, int(t0 * SR))
        if i >= self.n:
            return
        sig = sig[: self.n - i]
        l = np.cos((pan + 1) * np.pi / 4)
        r = np.sin((pan + 1) * np.pi / 4)
        self.buf[0, i:i + len(sig)] += sig * l * gain
        self.buf[1, i:i + len(sig)] += sig * r * gain

    def add_stereo(self, st: np.ndarray, t0: float, gain: float = 1.0) -> None:
        i = int(t0 * SR)
        m = min(st.shape[1], self.n - i)
        self.buf[:, i:i + m] += st[:, :m] * gain


def env(n: int, attack: float, release: float, curve: float = 1.0) -> np.ndarray:
    t = np.arange(n) / SR
    dur = n / SR
    a = np.clip(t / max(attack, 1e-3), 0, 1) ** curve
    r = np.clip((dur - t) / max(release, 1e-3), 0, 1) ** curve
    return a * r


def tvec(seconds: float) -> np.ndarray:
    return np.arange(int(seconds * SR)) / SR


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    """Gentle FFT low-pass (a soft roll-off above the cutoff)."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x))


def bandpass_sweep(seconds: float, f0: float, f1: float, q: float = 2.0, shape=None) -> np.ndarray:
    """White noise through a band-pass whose centre glides f0 -> f1 (block-wise FFT filtering)."""
    n = int(seconds * SR)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    block = 2048
    hop = block // 2
    win = np.hanning(block)
    freqs = np.fft.rfftfreq(block, 1 / SR)
    for start in range(0, n - block, hop):
        k = start / max(1, n - block)
        if shape is not None:
            k = shape(k)
        fc = f0 * (f1 / f0) ** k
        bw = fc / q
        H = np.exp(-0.5 * ((freqs - fc) / bw) ** 2)
        seg = np.fft.irfft(np.fft.rfft(noise[start:start + block] * win) * H, block)
        out[start:start + block] += seg
    return out / (np.max(np.abs(out)) + 1e-9)


# ---------- instruments ----------

def strings(freq: float, seconds: float, attack=2.5, release=3.0, bright=6.0, voices=3) -> np.ndarray:
    """A bowed-string section note: detuned saw-like voices built from harmonics, slow vibrato."""
    t = tvec(seconds)
    out = np.zeros_like(t)
    for v in range(voices):
        det = 2 ** ((rng.uniform(-7, 7)) / 1200)
        vib = 1 + 0.0025 * np.sin(2 * np.pi * rng.uniform(4.6, 5.6) * t + rng.uniform(0, 6)) * np.clip(t / 1.5, 0, 1)
        phase = 2 * np.pi * freq * det * np.cumsum(vib) / SR
        for h in range(1, 14):
            if freq * h > 9000:
                break
            out += np.sin(h * phase + rng.uniform(0, 6)) * (1 / h) * np.exp(-h / bright)
    return out * env(len(t), attack, release, 1.5) / voices


def choir(freq: float, seconds: float, vowel='a', attack=3.0, release=3.5, singers=4) -> np.ndarray:
    """Voices singing a vowel: harmonics weighted by the vowel's formants, each singer a little off."""
    formants = {'a': [(800, 80, 1.0), (1150, 90, 0.5), (2900, 120, 0.12)],
                'o': [(450, 70, 1.0), (800, 80, 0.45), (2830, 100, 0.05)],
                'u': [(325, 60, 1.0), (700, 60, 0.2), (2530, 100, 0.03)]}[vowel]
    t = tvec(seconds)
    out = np.zeros_like(t)
    for s in range(singers):
        det = 2 ** (rng.uniform(-9, 9) / 1200)
        vib = 1 + 0.006 * np.sin(2 * np.pi * rng.uniform(5.0, 6.0) * t + rng.uniform(0, 6)) * np.clip((t - 0.6) / 1.2, 0, 1)
        phase = 2 * np.pi * freq * det * np.cumsum(vib) / SR
        for h in range(1, 40):
            f = freq * h
            if f > 5000:
                break
            g = sum(a * np.exp(-0.5 * ((f - fc) / bw) ** 2) for fc, bw, a in formants) + 0.02 / h
            out += np.sin(h * phase + rng.uniform(0, 6)) * g
        # a breath of air in the voice
    breath = lowpass(rng.standard_normal(len(t)), 2500) * 0.015
    return (out / singers + breath) * env(len(t), attack, release, 1.5)


def kinnor(freq: float, seconds=3.0, bright=1.0) -> np.ndarray:
    """A plucked lyre string: slightly inharmonic partials, the high ones die first."""
    t = tvec(seconds)
    out = np.zeros_like(t)
    for h in range(1, 16):
        f = freq * h * (1 + 0.0004 * h * h)
        if f > 12000:
            break
        a = (1 / h ** 1.1) * (0.6 + 0.4 * np.sin(h * 1.3)) ** 2 * bright ** (h / 6)
        out += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * (1.2 + 0.55 * h))
    click = rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.08
    att = np.clip(t / 0.003, 0, 1)
    return (out + click) * att


def drum(freq=110.0, seconds=1.6, decay=5.0, noise=0.25) -> np.ndarray:
    """A frame drum (tof): a pitched thump with a drop, and skin noise."""
    t = tvec(seconds)
    f = freq * (1 + 0.6 * np.exp(-t * 30))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * decay)
    skin = lowpass(rng.standard_normal(len(t)), 1800) * np.exp(-t * 25) * noise
    return body + skin


def timpani(freq=hz('D2'), seconds=5.0) -> np.ndarray:
    t = tvec(seconds)
    out = np.zeros_like(t)
    for ratio, a, d in [(1.0, 1.0, 0.9), (1.5, 0.5, 1.3), (1.98, 0.35, 1.8), (2.44, 0.2, 2.4), (2.9, 0.1, 3.0)]:
        out += a * np.sin(2 * np.pi * freq * ratio * t * (1 + 0.02 * np.exp(-t * 8))) * np.exp(-t * d)
    hit = lowpass(rng.standard_normal(len(t)), 900) * np.exp(-t * 18) * 0.6
    return (out + hit) * np.clip(t / 0.004, 0, 1)


def load_trumpet() -> np.ndarray:
    w = wave.open(os.path.join(ROOT, 'public', 'sounds', 'chatzotzrah.wav'))
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
    if w.getnchannels() == 2:
        x = x.reshape(-1, 2).mean(axis=1)
    # to 44.1 kHz
    n = int(len(x) * SR / sr)
    return np.interp(np.arange(n) * sr / SR, np.arange(len(x)), x)


TRUMPET = load_trumpet()


def blast(seconds: float, rate=1.0, attack=0.05, release=0.08) -> np.ndarray:
    """One trumpet blast from the recorded held note, looped with crossfades; rate shifts the pitch."""
    src = np.interp(np.arange(0, len(TRUMPET) - 1, rate), np.arange(len(TRUMPET)), TRUMPET)
    n = int(seconds * SR)
    out = np.zeros(n)
    seg = len(src)
    xf = int(0.12 * SR)
    pos = 0
    off = int(rng.uniform(0, seg * 0.4))
    while pos < n:
        piece = src[off:].copy()
        off = int(rng.uniform(0, seg * 0.4))
        if pos > 0:
            piece[:xf] *= np.linspace(0, 1, xf)
            out[pos - xf:pos] *= np.linspace(1, 0, xf)
            start = pos - xf
        else:
            start = 0
        m = min(len(piece), n - start)
        out[start:start + m] += piece[:m]
        pos = start + m
    t = np.arange(n) / SR
    scoop = 1  # (the recording has its own attack)
    return out * env(n, attack, release) * scoop


def tkt(start: float, track: 'Track', pan: float, rate: float, gain: float) -> None:
    """Teki'ah, teru'ah, teki'ah (Tamid 7:3)."""
    track.add(blast(1.25, rate), start, pan, gain)
    t = start + 1.45
    for i in range(9):
        track.add(blast(0.13, rate, 0.012, 0.03), t, pan, gain * 0.95)
        t += 0.19
    track.add(blast(2.6, rate, 0.05, 0.6), t + 0.15, pan, gain)


def whoosh(seconds=2.4) -> np.ndarray:
    """Air rushing past: a band of noise that rises and falls, loudest at the middle."""
    shape = lambda k: np.sin(np.pi * k) ** 0.8
    w = bandpass_sweep(seconds, 260, 1900, q=1.6, shape=shape)
    t = np.linspace(0, 1, len(w))
    amp = np.exp(-((t - 0.55) / 0.22) ** 2)
    return w * amp


def riser(seconds: float) -> np.ndarray:
    w = bandpass_sweep(seconds, 300, 5000, q=3.0)
    return w * np.linspace(0, 1, len(w)) ** 2.2


def reverb(st: np.ndarray, seconds=3.6, wet=0.32, pre=0.025) -> np.ndarray:
    """A big stone hall: convolution with decaying, darkening stereo noise."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, st.shape[1] + n))
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t * 6.9 / seconds)
        ir = lowpass(ir, 4500) * np.exp(-t * 0.4)
        ir = np.concatenate([np.zeros(int(pre * SR)), ir])[:n]
        ir /= np.sqrt(np.sum(ir ** 2))
        L = st.shape[1] + n
        size = 1 << (L - 1).bit_length()
        y = np.fft.irfft(np.fft.rfft(st[c], size) * np.fft.rfft(ir, size), size)[:L]
        out[c] = y * wet
        out[c, :st.shape[1]] += st[c] * (1 - wet * 0.5)
    return out


def chord(track: Track, notes, t0, dur, kind='strings', gain=0.12, **kw):
    for i, nt in enumerate(notes):
        pan = (i / max(1, len(notes) - 1) - 0.5) * 0.9
        sig = strings(hz(nt), dur, **kw) if kind == 'strings' else choir(hz(nt), dur, **kw)
        track.add(sig, t0, pan, gain)


def arpeggio(track: Track, notes, t0, step, count, gain=0.16, bright=1.0, pan_spread=0.6):
    for i in range(count):
        nt = notes[i % len(notes)]
        pan = np.sin(i * 1.7) * pan_spread
        track.add(kinnor(hz(nt), 3.2, bright), t0 + i * step + rng.uniform(-0.012, 0.012), pan, gain * (0.85 + 0.3 * rng.random()))


# ---------- the overture ----------

def overture() -> np.ndarray:
    tr = Track(LENGTH + 1)
    # 0-8 dawn: drone, wind, far choir
    drone = strings(hz('D2'), 26.5, attack=5, release=1.5, bright=3) + 0.7 * strings(hz('A2'), 26.5, attack=6, release=1.5, bright=3)
    tr.add(drone, 0.0, 0, 0.16)
    wind = bandpass_sweep(26, 300, 700, q=0.8, shape=lambda k: 0.5 + 0.5 * np.sin(k * 9))
    tr.add(wind * env(len(wind), 4, 3) * 0.05, 0.0, -0.3)
    tr.add(wind[::-1].copy() * env(len(wind), 4, 3) * 0.05, 0.0, 0.3)
    chord(tr, ['D4', 'F4', 'A4'], 2.5, 7.5, 'choir', 0.075, vowel='u', attack=3.5, release=2.5)
    # 8-16 the kinnor: D minor, then Bb
    arpeggio(tr, ['D4', 'A4', 'D5', 'F5', 'A4', 'D5'], 8.0, 0.5, 8, 0.13)
    arpeggio(tr, ['Bb3', 'F4', 'Bb4', 'D5', 'F4', 'Bb4'], 12.0, 0.5, 8, 0.13)
    chord(tr, ['D3', 'A3', 'F4'], 8.0, 4.6, 'strings', 0.06, attack=1.5, release=1.2)
    chord(tr, ['Bb2', 'F3', 'D4'], 12.0, 4.6, 'strings', 0.06, attack=1.2, release=1.2)
    for b in range(8, 16, 2):
        tr.add(drum(98, 1.6), b, -0.1, 0.22)
        tr.add(drum(140, 0.8, 9), b + 1.5, 0.15, 0.1)
    # 16-26 rising: Gm, then A (the dominant), strings climbing, riser, drum roll
    chord(tr, ['G2', 'D3', 'Bb3', 'G4'], 16.0, 4.6, 'strings', 0.07, attack=1.0, release=1.2, bright=8)
    chord(tr, ['A2', 'E3', 'C#4', 'A4', 'E5'], 20.0, 6.3, 'strings', 0.075, attack=1.8, release=0.4, bright=10)
    chord(tr, ['G4', 'Bb4', 'D5'], 16.0, 4.6, 'choir', 0.06, vowel='o', attack=1.5, release=1.0)
    chord(tr, ['A4', 'C#5', 'E5'], 20.0, 6.2, 'choir', 0.065, vowel='a', attack=2.5, release=0.3)
    arpeggio(tr, ['G3', 'D4', 'G4', 'Bb4', 'D5', 'G5'], 16.0, 0.333, 12, 0.12, 1.3)
    arpeggio(tr, ['A3', 'E4', 'A4', 'C#5', 'E5', 'A5'], 20.0, 0.25, 22, 0.11, 1.5)
    for b in [16, 17, 18, 19, 20, 21, 22, 23]:
        tr.add(drum(98, 1.4), b, -0.1, 0.25)
    t = 23.5
    k = 0
    while t < REVEAL - 0.05:
        tr.add(drum(120, 0.5, 14, 0.4), t, np.sin(k) * 0.3, 0.07 + 0.2 * (t - 23.5) / 2.5)
        step = 0.25 - 0.16 * (t - 23.5) / 2.5
        t += step
        k += 1
    r = riser(5.5)
    tr.add(r * 0.12, REVEAL - 5.5, 0)
    # the whoosh over the gate: it travels from left to right
    w = whoosh(2.6)
    n = len(w)
    pan = np.linspace(-0.9, 0.9, n)
    st = np.vstack([w * np.cos((pan + 1) * np.pi / 4), w * np.sin((pan + 1) * np.pi / 4)])
    tr.add_stereo(st, WHOOSH - 1.3, 0.55)
    # 26 the reveal: timpani, D major tutti, the trumpets
    tr.add(timpani(hz('D2')), REVEAL, 0, 0.55)
    tr.add(timpani(hz('A1'), 4), REVEAL + 0.04, 0.2, 0.25)
    tr.add(drum(70, 2.5, 3, 0.5), REVEAL, 0, 0.35)
    chord(tr, ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'], REVEAL, 8.5, 'strings', 0.075, attack=0.25, release=3.0, bright=10)
    chord(tr, ['D4', 'F#4', 'A4', 'D5'], REVEAL, 8.5, 'choir', 0.085, vowel='a', attack=0.6, release=3.0)
    tkt(REVEAL + 0.3, tr, -0.35, 1.0, 0.42)
    tkt(REVEAL + 0.33, tr, 0.35, 293.66 / 218.5, 0.3)  # the recording is an A3; the second trumpet a fourth above, on D4
    arpeggio(tr, ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6'], REVEAL + 0.1, 0.12, 7, 0.12, 1.6)
    # 34-46: G, A, D, settling
    chord(tr, ['G2', 'D3', 'B3', 'G4'], 34.0, 4.6, 'strings', 0.065, attack=1.5, release=1.5)
    chord(tr, ['G4', 'B4', 'D5'], 34.0, 4.6, 'choir', 0.06, vowel='o', attack=1.5, release=1.5)
    arpeggio(tr, ['G3', 'D4', 'G4', 'B4', 'D5', 'B4'], 34.0, 0.5, 8, 0.11)
    chord(tr, ['A2', 'E3', 'C#4', 'G4'], 38.0, 3.6, 'strings', 0.06, attack=1.2, release=1.0)
    arpeggio(tr, ['A3', 'E4', 'A4', 'C#5'], 38.0, 0.5, 6, 0.1)
    chord(tr, ['D2', 'A2', 'D3', 'F#3', 'A3'], 41.5, LENGTH - 41.5, 'strings', 0.065, attack=1.8, release=3.5)
    chord(tr, ['D4', 'F#4', 'A4'], 41.5, LENGTH - 41.5, 'choir', 0.05, vowel='u', attack=2, release=3.5)
    arpeggio(tr, ['D4', 'A4', 'D5', 'F#5', 'A5'], 41.6, 0.6, 5, 0.09)
    for b in [34, 36, 38, 40, 41.5]:
        tr.add(drum(98, 1.6), b, -0.1, 0.16)
    return tr.buf


def title_loop() -> np.ndarray:
    """A quiet loop for the title and the scenario cards: D, G/D, Bm, A; the tail wraps round to the head."""
    tail = 6.0
    tr = Track(LOOP + tail)
    prog = [(['D3', 'A3', 'F#4'], ['D4', 'A4', 'D5', 'F#5'], ['D2']),
            (['D3', 'B3', 'G4'], ['G3', 'D4', 'G4', 'B4'], ['G2']),
            (['B2', 'F#3', 'D4'], ['B3', 'F#4', 'B4', 'D5'], ['B1']),
            (['A2', 'E3', 'C#4'], ['A3', 'E4', 'A4', 'C#5'], ['A1'])]
    for i, (pad, arp, bass) in enumerate(prog):
        t0 = i * 6.0
        chord(tr, pad, t0, 7.5, 'strings', 0.06, attack=2.5, release=2.5, bright=4)
        chord(tr, [p[:-1] + str(int(p[-1]) + 1) for p in pad[1:]], t0, 7.5, 'choir', 0.03, vowel='u', attack=3, release=3)
        tr.add(strings(hz(bass[0]), 7.5, attack=2, release=2.5, bright=2), t0, 0, 0.09)
        order = [0, 1, 2, 3, 2, 1, 0, 2]
        for j, k in enumerate(order):
            if rng.random() < 0.82:
                tr.add(kinnor(hz(arp[k]), 3.2, 0.9), t0 + j * 0.75 + rng.uniform(-0.01, 0.01), np.sin(j * 1.9 + i) * 0.5, 0.085)
    buf = reverb(tr.buf, 3.6, 0.35)
    n = int(LOOP * SR)
    out = buf[:, :n].copy()
    rest = buf[:, n:]
    m = min(rest.shape[1], n)
    out[:, :m] += rest[:, :m]
    # the first 7.5 s lacks the previous chord's tail before the wrap: the wrap adds it
    return out


def master(st: np.ndarray, peak=0.89) -> np.ndarray:
    # clear the rumble under the drone and drums (phone speakers can't play it anyway, and it eats headroom)
    f = np.fft.rfftfreq(st.shape[1], 1 / SR)
    hp = 1 / np.sqrt(1 + (40 / np.maximum(f, 1)) ** 8)
    shelf = 0.6 + 0.4 / np.sqrt(1 + (110 / np.maximum(f, 1)) ** 4)  # about -4 dB below ~110 Hz
    st = np.vstack([np.fft.irfft(np.fft.rfft(c) * hp * shelf, st.shape[1]) for c in st])
    st = np.tanh(st * 1.4) / 1.4
    st *= peak / (np.max(np.abs(st)) + 1e-9)
    return st


def write(path: str, st: np.ndarray) -> None:
    wav = path.replace('.m4a', '.wav')
    pcm = (np.clip(st.T, -1, 1) * 32767).astype(np.int16)
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '128k', path], check=True)
    os.remove(wav)
    print(path, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    o = reverb(overture(), 3.8, 0.33)
    o = o[:, : int(LENGTH * SR)]
    fade = int(3.0 * SR)
    o[:, -fade:] *= np.linspace(1, 0, fade) ** 1.5
    o[:, :int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))
    write(os.path.join(OUT, 'overture.m4a'), master(o))
    write(os.path.join(OUT, 'title-loop.m4a'), master(title_loop(), 0.6))
