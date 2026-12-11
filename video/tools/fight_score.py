"""Builds the original score and every sound effect for "Deku & Bakugo vs Levi, Mikasa & Naoya" (slug fight-vs).

    uv run python video/tools/fight_score.py [--overview PNG]
        -> out/fight-vs/raw/soundtrack.wav, out/fight-vs/raw/stems/{music,sfx}.wav, out/fight-vs/raw/timeline.json

Everything is synthesised here, driven by the shot table in fight_plan.py (150 BPM, 4/4, 126 bars = 201.6 s):

- the score: a hybrid anime-battle track in D minor, lifting to E minor for the comeback and resolving to a
  D major (Picardy) chord. Drums, taiko and timpani, a distorted 16th-note bass with sub, supersaw stabs, a
  brass lead (detuned saws through a filter envelope), spiccato and pad strings, a formant-filtered saw choir,
  a piano-like pluck and a drone, arranged act by act from ACTS, with stutter edits and tape stops on Naoya's
  freezes and dead stops before the two biggest hits;
- one synthesised sound per cue from the SFX palette, each occurrence its own seeded variant, panned slightly.

The music is sidechain-ducked under big hits and silenced on `silence` cues, then the mix is normalised to
-14 LUFS integrated with a true-peak limiter at -1 dBTP. Deterministic: every random draw is seeded.
"""

from __future__ import annotations

import argparse
import json
import sys
import zlib
from pathlib import Path

import numpy as np
import pyloudnorm
from scipy import signal
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fight_plan as plan  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "out" / "fight-vs" / "raw"
SR = 48000
SEED = 20261211
BEAT = plan.BEAT
BAR = plan.BAR
NBEATS = plan.TOTAL_BEATS
DUR = NBEATS * BEAT
N = int(round(DUR * SR))


def tb(beat: float) -> float:
    return beat * BEAT


def tbar(bar: float, step: float = 0.0) -> float:
    """Seconds at a bar plus a number of 16th steps."""
    return bar * BAR + step * BEAT / 4


def rng_for(*key) -> np.random.Generator:
    return np.random.default_rng([SEED, zlib.crc32(repr(key).encode())])


# ---------------------------------------------------------------- io

def write_wav(path: Path, x: np.ndarray) -> None:
    import soundfile as sf
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), x.astype(np.float32), SR, subtype="PCM_24")


# ---------------------------------------------------------------- dsp helpers

def T(d: float) -> np.ndarray:
    return np.arange(int(round(d * SR))) / SR


def env_exp(n: int, tau: float, attack: float = 0.002) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1.0, t / max(attack, 1e-6)) * np.exp(-t / tau)


def _sos(kind, f, order=2):
    return signal.butter(order, f, btype=kind, fs=SR, output="sos")


def bp(x, lo, hi, order=2):
    return signal.sosfilt(_sos("band", [lo, min(hi, SR / 2 - 200)], order), x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(_sos("high", f, order), x, axis=0)


def lp(x, f, order=2):
    return signal.sosfilt(_sos("low", min(f, SR / 2 - 200), order), x, axis=0)


def stereo(x: np.ndarray, pan: float = 0.0) -> np.ndarray:
    """Mono -> stereo with constant-power pan in [-1, 1] (unity in the centre)."""
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1) * np.sqrt(2)


def note(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def fade(x: np.ndarray, fi: float = 0.003, fo: float = 0.01) -> np.ndarray:
    x = x.copy()
    a, b = min(len(x), int(fi * SR)), min(len(x), int(fo * SR))
    if a:
        x[:a] *= (np.linspace(0, 1, a) if x.ndim == 1 else np.linspace(0, 1, a)[:, None])
    if b:
        x[-b:] *= (np.linspace(1, 0, b) if x.ndim == 1 else np.linspace(1, 0, b)[:, None])
    return x


def peak_norm(x: np.ndarray, peak: float) -> np.ndarray:
    return x * (peak / (np.max(np.abs(x)) + 1e-12))


def sweep(f: np.ndarray, ph0: float = 0.0) -> np.ndarray:
    """Sine following an instantaneous-frequency curve (Hz per sample)."""
    return np.sin(ph0 + 2 * np.pi * np.cumsum(f) / SR)


def saw(f, n: int, ph0: float = 0.0) -> np.ndarray:
    """Band-limited (polyBLEP) sawtooth; f is a frequency or a per-sample frequency curve."""
    f = np.full(n, float(f)) if np.ndim(f) == 0 else np.asarray(f, float)[:n]
    dt = np.maximum(f / SR, 1e-9)
    ph = (ph0 + np.cumsum(dt)) % 1.0
    y = 2.0 * ph - 1.0
    m = ph < dt
    u = ph[m] / dt[m]
    y[m] -= 2 * u - u * u - 1
    m = ph > 1.0 - dt
    u = (ph[m] - 1.0) / dt[m]
    y[m] -= u * u + 2 * u + 1
    return y


def smooth_noise(rng, n: int, rate: float, lo: float = 0.0, hi: float = 1.0) -> np.ndarray:
    """A slow random control curve in [lo, hi] with about `rate` changes per second."""
    k = max(4, int(n / SR * rate) + 3)
    pts = rng.random(k)
    y = np.interp(np.linspace(0, k - 1, n), np.arange(k), pts)
    y = uniform_filter1d(y, max(1, int(SR / rate / 2)))
    y = (y - y.min()) / (np.ptp(y) + 1e-9)
    return lo + (hi - lo) * y


def impulses(rng, n: int, rate) -> np.ndarray:
    """Random-amplitude clicks at `rate` per second (a number or a per-sample curve)."""
    p = np.asarray(rate, float) / SR
    return (rng.random(n) < p) * rng.standard_normal(n)


def grains(rng, n: int, rate, lo: float, hi: float, gdur: float = 0.006) -> np.ndarray:
    """Granular crunch: random clicks smeared into short noise grains and band-limited."""
    imp = impulses(rng, n, rate)
    k = T(gdur * 4)
    kern = rng.standard_normal(len(k)) * np.exp(-k / gdur)
    return bp(signal.oaconvolve(imp, kern)[:n], lo, hi)


def brown(rng, n: int) -> np.ndarray:
    b = np.cumsum(rng.standard_normal(n))
    b = hp(b - b.mean(), 18)
    return b / (np.max(np.abs(b)) + 1e-9)


def morph_lp(x, env, f_lo, f_hi, order=2):
    """A filter envelope on the cheap: crossfade a dark and a bright low-pass of the same signal."""
    d, b = lp(x, f_lo, order), lp(x, f_hi, order)
    if x.ndim == 2 and np.ndim(env) == 1:
        env = env[:, None]
    return d + env * (b - d)


def tape_stop(x: np.ndarray, dur: float, curve: float = 1.4) -> np.ndarray:
    """Slow a stereo buffer to a halt over `dur` s (the read head decelerates to zero)."""
    n = int(dur * SR)
    pos = np.cumsum(np.linspace(1, 0, n) ** curve)
    pos = pos[pos < len(x) - 2]
    i = pos.astype(int)
    fr = (pos - i)[:, None]
    y = x[i] * (1 - fr) + x[i + 1] * fr
    return y * np.linspace(1, 0.2, len(y))[:, None]


def resample_pitch(x: np.ndarray, semis: float) -> np.ndarray:
    r = 2 ** (semis / 12)
    src = np.arange(int(len(x) / r)) * r
    i = np.minimum(src.astype(int), len(x) - 2)
    fr = (src - i)[:, None] if x.ndim == 2 else src - i
    return x[i] * (1 - fr) + x[i + 1] * fr


class Bus:
    """A stereo track the length of the video; sounds are added at absolute times."""

    def __init__(self, n: int = N):
        self.x = np.zeros((n, 2))

    def add(self, t: float, s: np.ndarray, gain: float = 1.0, pan: float = 0.0):
        if s.ndim == 1:
            s = stereo(s, pan)
        elif pan:
            s = s * np.array([min(1.0, 1 - pan), min(1.0, 1 + pan)])
        i = int(round(t * SR))
        if i < 0:
            s, i = s[-i:], 0
        m = min(len(s), len(self.x) - i)
        if m > 0:
            self.x[i:i + m] += s[:m] * gain


# ---------------------------------------------------------------- reverb

def make_ir(rng, rt60: float, dur: float, bright: float = 7000, dark: float = 1600, pre: float = 0.015) -> np.ndarray:
    """A decorrelated stereo hall: noise that darkens as it decays, plus a few early reflections."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    w = np.exp(-t / (0.3 * rt60))
    for c in range(2):
        z = rng.standard_normal(n)
        out[:, c] = (lp(z, bright) * w + lp(z, dark) * (1 - w)) * np.exp(-6.91 * t / rt60) * np.minimum(1, t / 0.02)
        for _ in range(6):                                    # early reflections
            i = int(rng.uniform(0.006, 0.05) * SR)
            out[i, c] += rng.uniform(0.3, 0.7) * rng.choice([-1, 1]) * 8
    out = np.concatenate([np.zeros((int(pre * SR), 2)), out])
    return out / np.sqrt(np.sum(out ** 2) / 2)


def reverb(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    m = x.mean(axis=1)
    return np.stack([signal.oaconvolve(m, ir[:, c])[:len(x)] for c in range(2)], axis=1)


# ---------------------------------------------------------------- instruments: drums and percussion

HAT_F = (205.3, 304.4, 369.6, 522.7, 540.0, 800.0)


def metal(rng, n: int, mult: float = 1.0) -> np.ndarray:
    t = np.arange(n) / SR
    return sum(signal.square(2 * np.pi * f * mult * rng.uniform(0.985, 1.015) * t + rng.random() * 6.28) for f in HAT_F)


def kick(rng, tight: float = 1.0) -> np.ndarray:
    t = T(0.45)
    f = 47 + 125 * np.exp(-t / (0.03 * tight)) + 60 * np.exp(-t / 0.004)
    body = sweep(f) * np.exp(-t / (0.16 * tight)) * np.minimum(1, t / 0.0008)
    click = hp(rng.standard_normal(len(t)), 2500) * np.exp(-t / 0.0025) * 0.35
    return np.tanh(2.2 * (body + click)) * 0.9


def snare(rng, big: bool = False) -> np.ndarray:
    t = T(0.55 if big else 0.32)
    n = len(t)
    tone = np.sin(2 * np.pi * rng.uniform(178, 196) * t) * np.exp(-t / 0.045) + 0.45 * np.sin(2 * np.pi * 330 * t) * np.exp(-t / 0.025)
    noise = bp(rng.standard_normal(n), 1400, 9500) * np.exp(-t / (0.17 if big else 0.1))
    crack = hp(rng.standard_normal(n), 3500) * np.exp(-t / 0.006)
    y = 0.55 * tone + 0.9 * noise + 0.6 * crack
    if big:
        y += 0.6 * bp(rng.standard_normal(n), 250, 1100) * np.exp(-t / 0.09)
    return np.tanh(1.6 * y) * 0.8


def hat(rng, open_: bool = False) -> np.ndarray:
    n = int((0.4 if open_ else 0.06) * SR)
    x = bp(metal(rng, n), 7000, 15000) + 0.5 * hp(rng.standard_normal(n), 8000)
    return x * env_exp(n, 0.13 if open_ else 0.017, 0.0005) * 0.35


def cymbal(rng, dur: float = 2.4) -> np.ndarray:
    n = int(dur * SR)
    x = 0.6 * hp(metal(rng, n, 1.7), 4000) + hp(rng.standard_normal(n), 3000)
    return lp(x * (env_exp(n, dur * 0.3, 0.001) + 0.6 * env_exp(n, 0.05, 0.0005)), 14000) * 0.3


def tom(rng, f0: float) -> np.ndarray:
    t = T(0.55)
    body = sweep(f0 * (1 + 0.6 * np.exp(-t / 0.04))) * np.exp(-t / 0.22)
    slap = bp(rng.standard_normal(len(t)), 400, 3000) * np.exp(-t / 0.01) * 0.4
    return np.tanh(1.5 * (body + slap)) * 0.8


def taiko(rng, f0: float = 62, big: bool = False) -> np.ndarray:
    t = T(1.8 if big else 0.9)
    n = len(t)
    body = sweep(f0 * (1 + 0.35 * np.exp(-t / 0.05))) * np.exp(-t / (0.6 if big else 0.32))
    head = np.sin(2 * np.pi * f0 * 2.3 * t) * np.exp(-t / 0.09) * 0.4
    slap = bp(rng.standard_normal(n), 250, 2200) * np.exp(-t / 0.012) * 0.7
    skin = lp(rng.standard_normal(n), 700) * np.exp(-t / 0.12) * 0.35
    return np.tanh(1.8 * (body + head + slap + skin)) * 0.9


TIMP_MODES = ((1.0, 1.0, 1.0), (1.504, 0.5, 0.7), (1.742, 0.35, 0.5), (2.0, 0.25, 0.45), (2.245, 0.15, 0.35), (2.494, 0.1, 0.3))


def timpani(rng, midi: float, dur: float = 2.5) -> np.ndarray:
    t = T(dur)
    y = sum(a * np.sin(2 * np.pi * note(midi) * r * t + rng.random() * 6.28) * np.exp(-t / (d * 1.6)) for r, a, d in TIMP_MODES)
    y += lp(rng.standard_normal(len(t)), 900) * np.exp(-t / 0.02) * 0.4
    return y * np.minimum(1, t / 0.002) * 0.6


def rev_cymbal(rng, dur: float) -> np.ndarray:
    """A reversed cymbal swell that ends exactly at `dur`."""
    x = cymbal(rng, dur + 0.05)[: int(dur * SR)][::-1]
    return fade(x, 0.05, 0.004)


class Kit:
    """Drum and percussion one-shots, a few variants each, placed on the drum bus (and its reverb send)."""

    GAIN = {"k": 0.95, "s": 0.62, "S": 0.7, "h": 0.22, "o": 0.2, "c": 0.42, "t1": 0.55, "t2": 0.58, "t3": 0.62,
            "T": 0.75, "B": 0.95, "D": 0.6, "E": 0.6, "A": 0.55, "C": 0.6, "Bt": 0.55}
    PAN = {"h": 0.3, "o": 0.3, "c": -0.35, "t1": 0.35, "t3": -0.35, "T": -0.15, "B": 0.0}
    SEND = {"k": 0.03, "s": 0.22, "S": 0.4, "h": 0.04, "o": 0.1, "c": 0.15, "t1": 0.25, "t2": 0.25, "t3": 0.25,
            "T": 0.45, "B": 0.55, "D": 0.35, "E": 0.35, "A": 0.35, "C": 0.35, "Bt": 0.35}

    def __init__(self, bus: Bus, send: Bus):
        rng = rng_for("kit")
        self.rng, self.bus, self.send, self.kicks = rng_for("kit-play"), bus, send, []
        self.v = {"k": [kick(rng, rng.uniform(0.9, 1.1)) for _ in range(4)], "s": [snare(rng) for _ in range(4)],
                  "S": [snare(rng, True) for _ in range(3)], "h": [hat(rng) for _ in range(6)],
                  "o": [hat(rng, True) for _ in range(3)], "c": [cymbal(rng) for _ in range(3)],
                  "t1": [tom(rng, 150) for _ in range(2)], "t2": [tom(rng, 112) for _ in range(2)],
                  "t3": [tom(rng, 84) for _ in range(2)], "T": [taiko(rng, rng.uniform(58, 66)) for _ in range(4)],
                  "B": [taiko(rng, rng.uniform(44, 50), True) for _ in range(3)],
                  "D": [timpani(rng, 38) for _ in range(3)], "E": [timpani(rng, 40) for _ in range(3)],
                  "A": [timpani(rng, 45) for _ in range(3)],
                  "C": [timpani(rng, 36) for _ in range(3)], "Bt": [timpani(rng, 47) for _ in range(3)]}

    def hit(self, name: str, t: float, vel: float = 1.0, send_mul: float = 1.0):
        vs = self.v[name]
        s = vs[self.rng.integers(len(vs))]
        g = vel * self.rng.uniform(0.9, 1.0) * self.GAIN[name]
        if name in ("h", "o"):
            t += self.rng.normal(0, 0.002)
        pan = self.PAN.get(name, 0.0)
        self.bus.add(t, s, g, pan)
        self.send.add(t, s, g * self.SEND.get(name, 0.1) * send_mul, pan)
        if name == "k":
            self.kicks.append(t)


# ---------------------------------------------------------------- instruments: tonal

_cache: dict = {}


def cached(key, fn):
    if key not in _cache:
        _cache[key] = fn()
    return _cache[key]


def bass_note(midi: int, dur: float, acc: float = 1.0, bright: float = 1.0) -> np.ndarray:
    """Distorted saw pair with a snappy filter envelope, plus a sine sub an octave down."""
    def make():
        n = int((dur + 0.02) * SR)
        t = np.arange(n) / SR
        f = note(midi)
        s = saw(f, n) + 0.7 * saw(f * 1.007, n, 0.3)
        y = np.tanh(2.6 * morph_lp(s, np.exp(-t / 0.045) * (0.55 + 0.45 * acc), 160, 900 + 2200 * bright))
        sub = np.sin(2 * np.pi * f * (0.5 if midi >= 36 else 1.0) * t)
        amp = np.minimum(1, t / 0.003) * np.where(t < dur, 1.0, np.exp(-(t - dur) / 0.006))
        return (0.5 * y + 0.62 * sub) * amp * (0.75 + 0.25 * acc)
    return cached(("bass", midi, round(dur, 3), acc, bright), make)


DET7 = np.array([-21, -13, -6, 0, 6, 13, 21]) / 1200


def stab(notes, dur: float, bright: float = 0.6, var: int = 0) -> np.ndarray:
    """Supersaw chord stab: seven detuned saws per note spread across the stereo field."""
    def make():
        rng = rng_for("stab", tuple(notes), var)
        n = int((dur + 0.2) * SR)
        t = np.arange(n) / SR
        out = np.zeros((n, 2))
        for m in notes:
            for k, d in enumerate(DET7):
                s = saw(note(m) * 2 ** d, n, rng.random())
                if k == 3:
                    out += 0.7 * s[:, None]
                else:
                    out[:, k % 2] += s
        out = hp(lp(out, 1800 + 6500 * bright), 140)
        e = np.minimum(1, t / 0.002) * np.exp(-t / (0.09 + 0.35 * dur)) * np.where(t < dur, 1, np.exp(-(t - dur) / 0.04))
        return out * e[:, None] / (len(notes) * 4)
    return cached(("stab", tuple(notes), round(dur, 3), bright, var % 3), make)


def brass(notes, bright: float = 0.8, octave_layer: bool = True, seed: int = 0, vib: float = 1.0) -> np.ndarray:
    """A legato brass phrase. notes: [(t, midi, dur, vel)] in seconds from the phrase start.
    Detuned saws through a filter envelope that opens with every attack, with glides and delayed vibrato."""
    rng = rng_for("brass", seed)
    n = int((max(t + d for t, m, d, v in notes) + 0.4) * SR)
    tt = np.arange(n) / SR
    pitch = np.full(n, float(notes[0][1]))
    amp, fenv, since = np.zeros(n), np.zeros(n), np.full(n, 9.0)
    for t0, m, d, v in notes:
        a = int(t0 * SR)
        pitch[a:] = m
        st = tt[a:] - t0
        since[a:] = st
        e = np.minimum(1, st / 0.03) * (0.85 + 0.15 * np.exp(-st / 0.12)) * np.where(st < d, 1.0, np.exp(-(st - d) / 0.07))
        amp[a:] = np.maximum(amp[a:] * np.where(st < 0.02, 0.75, 1.0), e * v)
        fenv[a:] = np.maximum(fenv[a:] * (st > 0.03), (0.45 + 0.55 * np.exp(-st / 0.15)) * (st < d + 0.1))
    pitch = uniform_filter1d(pitch, int(0.03 * SR))
    pitch += vib * 0.13 * np.clip((since - 0.25) / 0.3, 0, 1) * np.sin(2 * np.pi * 5.2 * tt)
    out = np.zeros((n, 2))
    for c, dets in enumerate(((-9, 2, 11), (-5, 7, -12))):
        for d in dets:
            out[:, c] += saw(440 * 2 ** ((pitch + d / 100 - 69) / 12), n, rng.random())
        if octave_layer:
            out[:, c] += 0.7 * saw(440 * 2 ** ((pitch - 12 + (c - 0.5) * 0.1 - 69) / 12), n, rng.random())
    out = morph_lp(out, fenv * amp, 450, 1400 + 4200 * bright)
    return np.tanh(1.3 * hp(out, 90) * amp[:, None] / 3)


def spic(midi: int, vel: float, var: int = 0) -> np.ndarray:
    """A spiccato string note."""
    def make():
        rng = rng_for("spic", midi, var)
        n = int(0.3 * SR)
        t = np.arange(n) / SR
        s = sum(saw(note(midi) * 2 ** (d / 1200), n, rng.random()) for d in (-7, 0, 6))
        s = hp(lp(s, 1300 + 2600 * vel), 120) + bp(rng.standard_normal(n), 2000, 6000) * np.exp(-t / 0.01) * 0.15
        return s * np.minimum(1, t / 0.006) * np.exp(-t / 0.075) * 0.33
    return cached(("spic", midi, round(vel, 1), var % 4), make)


VOWELS = {"ah": ((800, 80, 1.0), (1150, 90, 0.5), (2900, 120, 0.22), (3900, 130, 0.1)),
          "oo": ((350, 60, 1.0), (620, 70, 0.3), (2400, 100, 0.06)),
          "oh": ((480, 70, 1.0), (850, 80, 0.4), (2800, 100, 0.12))}


def formant(x: np.ndarray, vowel: str) -> np.ndarray:
    y = 0.12 * lp(x, 300)
    for f, bw, g in VOWELS[vowel]:
        b, a = signal.iirpeak(f, f / bw, fs=SR)
        y += g * signal.lfilter(b, a, x, axis=0)
    return y


def voicing(pcs, prev, lo: int, hi: int, nv: int):
    """Choose nv chord tones in [lo, hi] covering the chord, moving the voices as little as possible."""
    import itertools
    cands = [m for m in range(lo, hi + 1) if m % 12 in pcs]
    best, bc = None, 1e9
    for combo in itertools.combinations(cands, nv):
        if len({c % 12 for c in combo}) < min(nv, len(pcs)) or min(np.diff(combo)) < 3:
            continue
        cost = (sum(abs(a - b) for a, b in zip(combo, prev)) if prev else abs(np.mean(combo) - (lo + hi) / 2))
        cost += 0.3 * (combo[0] % 12 != pcs[0])                  # prefer the root in the bass voice
        if cost < bc:
            best, bc = combo, cost
    return list(best)


def pad(chords, kind: str, lo: int, hi: int, nv: int, dyn, seed: int, vowel: str = "ah", bright: float = 0.6):
    """A sustained ensemble (choir or strings) following chords [(t0, t1, pcs)] with voice-led glides.
    dyn: [(t, gain)] breakpoints in absolute seconds. Returns (start time, stereo buffer)."""
    rng = rng_for("pad", seed)
    t0, t1 = chords[0][0], chords[-1][1]
    n = int((t1 - t0 + 0.6) * SR)
    tt = t0 + np.arange(n) / SR
    tracks, prev = np.zeros((nv, n)), None
    for a, b, pcs in chords:
        prev = voicing(pcs, prev, lo, hi, nv)
        tracks[:, int((a - t0) * SR):] = np.array(prev)[:, None]
    tracks = uniform_filter1d(tracks, int(0.08 * SR), axis=1)
    out = np.zeros((n, 2))
    dets = ((-9, 6), (-4, 10)) if kind == "choir" else ((-10, 3, 12), (-6, 8, -1))
    for v in range(nv):
        vib = (0.14 if kind == "choir" else 0.08) * np.sin(2 * np.pi * rng.uniform(4.7, 5.7) * tt + rng.random() * 6.28)
        for c in range(2):
            for d in dets[c]:
                out[:, c] += saw(440 * 2 ** ((tracks[v] + vib + d / 100 - 69) / 12), n, rng.random())
    if kind == "choir":
        out = formant(out, vowel) + 0.02 * bp(rng.standard_normal((n, 2)), 500, 3000)
    else:
        out = hp(lp(out, 1800 + 3000 * bright), 150)
    g = np.interp(tt, [p[0] for p in dyn], [p[1] for p in dyn])
    return t0, fade(out * g[:, None] / nv, 0.01, 0.4)


def piano(midi: int, dur: float, vel: float, var: int = 0) -> np.ndarray:
    """A piano-like pluck: slightly stretched partials that decay faster the higher they are, plus a hammer."""
    def make():
        rng = rng_for("pno", midi, var)
        f0 = note(midi)
        n = int((dur + 1.4) * SR)
        t = np.arange(n) / SR
        y = np.zeros(n)
        for k in range(1, 13):
            fk = k * f0 * np.sqrt(1 + 0.00035 * k * k)
            if fk > 14000:
                break
            a = (1 / k ** 1.15) * (0.55 + 0.45 * vel) ** (k * 0.6)
            tau = 2.6 * (220 / f0) ** 0.35 / (1 + 0.35 * (k - 1))
            for det in ((0.0, 0.7) if k <= 4 else (0.0,)):
                y += a * np.sin(2 * np.pi * (fk + det) * t + rng.random() * 6.28) * np.exp(-t / tau)
        y += bp(rng.standard_normal(n), 1500, 5000) * np.exp(-t / 0.004) * 0.06
        return y * np.where(t < dur, 1.0, np.exp(-(t - dur) / 0.25)) * np.minimum(1, t / 0.0015) * vel * 0.3
    return cached(("pno", midi, round(dur, 2), round(vel, 2), var % 2), make)


def drone(midi: int, dur: float, seed: int, bright: float = 0.3) -> np.ndarray:
    """A dark stereo drone: sines on the root and octave plus slowly filtered detuned saws (root and fifth)."""
    rng = rng_for("drone", seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = note(midi)
    base = 0.55 * np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * 2 * f * t + 1)
    out = np.zeros((n, 2))
    for c in range(2):
        s = sum(saw(f * k * 2 ** (d / 1200), n, rng.random()) for k, d in ((1, -6 + 3 * c), (1, 7 - 2 * c), (1.5, 3), (2, -4)))
        out[:, c] = base + 0.2 * morph_lp(s, smooth_noise(rng, n, 0.25) * bright, 110, 1000)
    return fade(out, 1.0, 1.0)


# ---------------------------------------------------------------- sound effects
# Each returns (sound, preroll): the sound starts `preroll` seconds before its cue, so the cue time is the
# sound's sync point (the hit) and any wind-up (charge, clatter, whine) leads into it.

def swept_bp(x: np.ndarray, fc: np.ndarray, rel: float = 0.4, block: int = 256) -> np.ndarray:
    """Band-pass with a moving centre frequency, block by block with carried filter state."""
    out, zi = np.zeros(len(x)), None
    for k in range(0, len(x), block):
        f = float(np.clip(fc[k], 40, SR / 2.4))
        sos = _sos("band", [f * (1 - rel), min(f * (1 + rel), SR / 2 - 300)])
        if zi is None:
            zi = np.zeros((sos.shape[0], 2))
        out[k:k + block], zi = signal.sosfilt(sos, x[k:k + block], zi=zi)
    return out


def chirp_burst(f0: float, f1: float, dur: float, tau: float) -> np.ndarray:
    t = T(dur)
    return sweep(f0 * (f1 / f0) ** (t / dur)) * np.exp(-t / tau)


def add_at(y: np.ndarray, t: float, s: np.ndarray, g: float = 1.0) -> None:
    i = int(t * SR)
    m = min(len(s), len(y) - i)
    if m > 0:
        y[i:i + m] += s[:m] * g


def boom(rng, dur: float, f_hi: float, f_lo: float, tau: float, drop: float = 0.06) -> np.ndarray:
    t = T(dur)
    return sweep(f_lo + (f_hi - f_lo) * np.exp(-t / drop)) * np.exp(-t / tau) * np.minimum(1, t / 0.002)


def fx_wind(rng, beats: float = 16):
    n = int(tb(beats) * SR)
    gust = smooth_noise(rng, n, 0.3, 0.2, 1.0)
    out = np.zeros((n, 2))
    for c in range(2):
        w = rng.standard_normal(n)
        g = np.roll(gust, int(rng.uniform(0.15, 0.5) * SR))
        out[:, c] = (peak_norm(lp(w, 260), 1) * (0.45 + 0.55 * g) + 0.5 * peak_norm(bp(w, 300, 900), 1) * g ** 1.5
                     + 0.35 * peak_norm(bp(w, 950, 1100), 1) * g ** 3)
    return fade(out, min(2.0, n / SR / 4), min(2.5, n / SR / 4)), 0.0


def fx_land(rng):
    t = T(1.4)
    n = len(t)
    y = (boom(rng, 1.4, 120, 42, 0.16) + 0.7 * peak_norm(lp(rng.standard_normal(n), 260) * np.exp(-t / 0.1), 1)
         + 0.5 * peak_norm(grains(rng, n, 3000 * np.exp(-t / 0.07), 700, 5000), 1)
         + 0.3 * peak_norm(grains(rng, n, 140 * np.exp(-t / 0.4), 400, 3000), 1))
    return np.tanh(1.5 * y), 0.0


def fx_spark(rng):
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    y = hp(rng.standard_normal(n), 5000) * np.exp(-t / 0.15) * 0.08
    m = int(0.06 * SR)
    for _ in range(rng.integers(4, 8)):
        tt = t[:m]
        pop = (bp(rng.standard_normal(m), 1200, 7000) * np.exp(-tt / rng.uniform(0.002, 0.006))
               + 0.5 * np.sin(2 * np.pi * rng.uniform(140, 260) * tt) * np.exp(-tt / 0.012))
        add_at(y, rng.uniform(0, 0.38), pop, rng.uniform(0.4, 1.0))
    return y, 0.0


def fx_crackle(rng, big: bool = False):
    dur = 2.0 if big else 0.75
    n = int(dur * SR)
    t = np.arange(n) / SR
    shape = (np.minimum(1, t / 0.5) * np.exp(-np.maximum(t - 1.2, 0) / 0.25)) if big else np.exp(-t / 0.35)
    dens = smooth_noise(rng, n, 14) ** 2 * shape
    y = peak_norm(hp(impulses(rng, n, (700 if big else 450) * dens + 30), 1800), 1.0)
    buzz = np.tanh(3 * saw(rng.uniform(95, 125), n)) * (smooth_noise(rng, n, 30) > 0.55)
    y += 0.35 * peak_norm(bp(buzz, 200, 3000), 1) * shape
    for _ in range(rng.integers(2, 5) + (4 if big else 0)):
        add_at(y, rng.uniform(0, dur * 0.7), chirp_burst(rng.uniform(2500, 4000), rng.uniform(300, 600), 0.04, 0.02), 0.5)
    if big:
        surge = np.tanh(3 * (saw(55, n) + saw(110.6, n))) * shape
        y += 0.6 * peak_norm(lp(surge, 900), 1) + 0.25 * sweep(300 * 4.5 ** (t / dur)) * shape
        add_at(y, 0, boom(rng, 0.6, 140, 45, 0.15), 0.8)
    return y, 0.0


def fx_zip(rng):
    n = int(0.75 * SR)
    t = np.arange(n) / SR
    fire = hp(rng.standard_normal(n), 2000) * np.exp(-t / 0.004) * 0.8 + 0.3 * np.sin(2 * np.pi * 2600 * t) * np.exp(-t / 0.02)
    f = rng.uniform(250, 350) * (1 + 2.2 * (1 - np.exp(-t / 0.25)))
    ratchet = 0.6 + 0.4 * np.sign(np.sin(2 * np.pi * rng.uniform(55, 75) * t))
    reel = bp(np.tanh(2 * saw(f, n)) * ratchet, 300, 4000)
    e = np.minimum(1, t / 0.03) * np.exp(-t / 0.22)
    return fire + (0.5 * peak_norm(reel, 1) + 0.25 * sweep(f * 7.5)) * e, 0.0


def fx_gas(rng):
    d = rng.uniform(0.35, 0.6)
    n = int(d * SR)
    t = np.arange(n) / SR
    hiss = morph_lp(hp(rng.standard_normal(n), 1500), np.exp(-t / 0.08), 3500, 11000) * np.minimum(1, t / 0.004) * np.exp(-t / (d * 0.4))
    return peak_norm(hiss, 1) + 0.4 * peak_norm(lp(rng.standard_normal(n), 500) * np.exp(-t / 0.03), 1), 0.0


def fx_whoosh(rng, dur=None, f0=None, f1=None, peak=None):
    dur = dur or rng.uniform(0.45, 0.7)
    f0, f1 = f0 or rng.uniform(200, 400), f1 or rng.uniform(3000, 6000)
    peak = peak or rng.uniform(0.5, 0.65)
    t = T(dur)
    u = t / dur
    y = swept_bp(rng.standard_normal(len(t)), f0 * (f1 / f0) ** u)
    shape = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.5)
    return peak_norm(y * shape, 1.0), dur * peak


def fx_slash(rng):
    sw, pre = fx_whoosh(rng, rng.uniform(0.16, 0.24), 1500, rng.uniform(7000, 10000), 0.6)
    y = np.zeros(len(sw) + int(0.4 * SR))
    y[:len(sw)] = sw
    t = T(0.4)
    shing = sum(np.sin(2 * np.pi * f * rng.uniform(0.97, 1.03) * t) * np.exp(-t / d)
                for f, d in ((3100, 0.2), (4700, 0.15), (6300, 0.12), (8900, 0.08)))
    add_at(y, pre, shing, 0.12)
    return y, pre


def ring(rng, f0: float, dur: float, partials, decay_scale: float = 1.0) -> np.ndarray:
    t = T(dur)
    return sum(a * np.sin(2 * np.pi * f0 * r * rng.uniform(0.99, 1.01) * t + rng.random() * 6.28)
               * np.exp(-t / (d * decay_scale * rng.uniform(0.8, 1.2))) for r, a, d in partials)


METAL = ((1, 1.0, 0.7), (1.58, 0.6, 0.5), (2.76, 0.55, 0.38), (3.9, 0.35, 0.25), (5.4, 0.3, 0.16), (8.93, 0.2, 0.08))


def fx_clang(rng):
    t = T(1.6)
    n = len(t)
    y = 0.5 * ring(rng, rng.uniform(650, 1150), 1.6, METAL) + 2.5 * hp(rng.standard_normal(n), 2500) * np.exp(-t / 0.004)
    y += 0.6 * hp(impulses(rng, n, 900 * np.exp(-t / 0.05)), 3000)
    return y, 0.0


def fx_snap(rng):
    t = T(0.9)
    n = len(t)
    y = 3 * hp(rng.standard_normal(n), 1500) * np.exp(-t / 0.003) + 0.5 * ring(rng, rng.uniform(1800, 2600), 0.9, METAL[:4], 0.2)
    for d in (rng.uniform(0.25, 0.35), rng.uniform(0.45, 0.6)):
        add_at(y, d, ring(rng, rng.uniform(4000, 6000), 0.3, METAL[:3], 0.12), 0.25)
    return y, 0.0


def fx_click(rng):
    y = np.zeros(int(0.35 * SR))
    for k, d in enumerate((0.0, rng.uniform(0.04, 0.06))):
        t = T(0.08)
        clack = (bp(rng.standard_normal(len(t)), 1000, 5000) * np.exp(-t / 0.006)
                 + 0.5 * np.sin(2 * np.pi * rng.uniform(800, 1000) * t) * np.exp(-t / 0.025))
        add_at(y, d, clack, 0.7 if k == 0 else 1.0)
    add_at(y, 0.05, ring(rng, 3000, 0.25, METAL[:3], 0.15), 0.08)
    return y, 0.0


EXPLOSIONS = {  # dur, body low-pass, body decay, sub decay, rumble tail, drive
    "s": (1.2, 3200, 0.13, 0.12, 0.0, 1.4), "m": (2.4, 2000, 0.3, 0.25, 0.4, 1.6),
    "l": (4.0, 1300, 0.55, 0.45, 1.0, 1.8), "huge": (7.5, 800, 1.2, 1.0, 2.6, 2.0)}


def fx_explode(rng, size: str):
    dur, flp, btau, stau, tail, drive = EXPLOSIONS[size]
    n = int(dur * SR)
    t = np.arange(n) / SR
    crack = peak_norm(hp(rng.standard_normal(n), 1200) * np.exp(-t / (0.004 + 0.004 * btau)), 1.0)
    sub = boom(rng, dur, 110, 30, stau, 0.06 + 0.1 * stau)
    out = np.zeros((n, 2))
    for c in range(2):
        body = lp(rng.standard_normal(n), flp) * np.minimum(1, t / 0.003) * np.exp(-t / btau) * (0.6 + 0.8 * smooth_noise(rng, n, 25))
        roar = bp(rng.standard_normal(n), 120, 700) * np.exp(-t / (btau * 1.8))
        x = peak_norm(body, 1) + 0.5 * peak_norm(roar, 1) + 0.6 * crack + (0.6 + 0.25 * len(size)) * sub
        if tail:
            x += 0.5 * peak_norm(lp(brown(rng, n), 140) * env_exp(n, tail, 0.05), 1)
            x += 0.25 * peak_norm(grains(rng, n, 200 * np.exp(-t / tail), 400, 4000), 1)
        out[:, c] = np.tanh(drive * x * 0.7)
    return out, 0.0


def fx_beam(rng):
    pre = 0.4
    n = int((pre + 1.4) * SR)
    t = np.arange(n) / SR
    u = np.clip(t / pre, 0, 1)
    before, after = t < pre, t >= pre
    y = peak_norm(swept_bp(rng.standard_normal(n), 1500 * 5 ** u, 0.3), 0.6) * u ** 2 * before
    y += 0.25 * sweep(600 * 4 ** u) * u ** 2 * before
    ta = np.maximum(t - pre, 0)
    beam = 0.4 * np.tanh(3 * (saw(110, n) + 0.6 * saw(165.5, n))) + peak_norm(bp(rng.standard_normal(n), 500, 4000), 0.9)
    y += beam * np.exp(-ta / 0.35) * np.minimum(1, ta / 0.004) * after
    add_at(y, pre, boom(rng, 0.8, 150, 45, 0.2), 0.9)
    add_at(y, pre, hp(rng.standard_normal(int(0.05 * SR)), 1500) * np.exp(-T(0.05) / 0.005), 0.8)
    return y, pre


def fx_whip(rng):
    pre = 0.1
    n = int((pre + 0.8) * SR)
    y = np.zeros(n)
    sw, _ = fx_whoosh(rng, pre + 0.02, 600, 5000, 0.95)
    add_at(y, 0, sw, 0.5)
    t = T(0.7)
    crack = hp(rng.standard_normal(len(t)), 800) * np.exp(-t / 0.0025)
    wet = swept_bp(rng.standard_normal(len(t)), 1600 * (350 / 1600) ** np.minimum(1, t / 0.06), 0.5) * np.exp(-t / 0.04)
    tail = (hp(impulses(rng, len(t), 500 * np.exp(-t / 0.2)), 2500)
            + 0.3 * bp(np.tanh(3 * saw(120, len(t))) * (smooth_noise(rng, len(t), 30) > 0.5), 200, 3000)) * np.exp(-t / 0.2)
    add_at(y, pre, peak_norm(crack, 1) + 0.7 * peak_norm(wet, 1) + 0.35 * peak_norm(tail, 1))
    return y, pre


def fx_thud(rng):
    t = T(0.5)
    y = boom(rng, 0.5, 95, 48, 0.09, 0.025) + 0.6 * peak_norm(bp(rng.standard_normal(len(t)), 250, 1800) * np.exp(-t / 0.012), 1)
    return np.tanh(2 * y), 0.0


def fx_smash(rng, size: str):
    dur = {"s": 1.4, "m": 2.6, "huge": 7.5}[size]
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    gdur = {"s": 0.5, "m": 1.4, "huge": 3.0}[size]
    for c in range(2):
        x = boom(rng, dur, 130, 40, {"s": 0.3, "m": 0.6, "huge": 1.6}[size])
        x += 0.8 * peak_norm(hp(rng.standard_normal(n), 1500) * np.exp(-t / 0.006), 1)
        x += 0.6 * peak_norm(lp(rng.standard_normal(n), 900) * np.exp(-t / {"s": 0.08, "m": 0.2, "huge": 0.5}[size]), 1)
        g, gpre = fx_whoosh(rng, gdur, 3000, 250, 0.08)
        add_at(x, 0.02, g, {"s": 0.4, "m": 0.7, "huge": 0.8}[size])
        if size == "huge":
            x += 1.0 * sweep(24 + 60 * np.exp(-t / 0.9)) * np.exp(-t / 2.2) * np.minimum(1, t / 0.01)
            x += 0.6 * peak_norm(lp(brown(rng, n), 150) * env_exp(n, 3.0, 0.08), 1)
            x += 0.3 * peak_norm(grains(rng, n, 250 * np.exp(-t / 2.5), 400, 4000), 1)
        out[:, c] = np.tanh(1.7 * x * 0.7)
    return out, 0.0


def fx_crash(rng):
    t = T(2.0)
    n = len(t)
    y = boom(rng, 2.0, 110, 45, 0.18) + 0.8 * peak_norm(grains(rng, n, 4000 * np.exp(-t / 0.15), 600, 4500), 1)
    y += 0.6 * peak_norm(grains(rng, n, 600 * np.exp(-t / 0.6), 200, 1500, 0.012), 1)
    y += 0.5 * peak_norm(lp(rng.standard_normal(n), 400) * np.exp(-t / 0.12), 1)
    return np.tanh(1.5 * y), 0.0


def tinkle(rng, n: int, count: int, spread: float, f_lo: float, f_hi: float) -> np.ndarray:
    y = np.zeros(n)
    for _ in range(count):
        d = spread * rng.random() ** 2
        add_at(y, d, chirp_burst(*(rng.uniform(f_lo, f_hi),) * 2, 0.15, rng.uniform(0.02, 0.1)), rng.uniform(0.2, 1.0) * (1 - d / (spread + 0.3)))
    return y


def fx_glass(rng):
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    y = peak_norm(hp(rng.standard_normal(n), 2000) * np.exp(-t / 0.03), 1) + 0.8 * peak_norm(tinkle(rng, n, 70, 1.1, 2500, 9500), 1)
    return y, 0.0


def fx_debris(rng):
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    y = 0.6 * peak_norm(grains(rng, n, 160 * np.exp(-np.abs(t - 0.4) / 0.5) * smooth_noise(rng, n, 6, 0.2, 1), 250, 2500, 0.01), 1)
    add_at(y, 0.16, boom(rng, 0.6, 110, 55, 0.1) + 0.6 * peak_norm(lp(rng.standard_normal(int(0.6 * SR)), 600) * np.exp(-T(0.6) / 0.05), 1))
    for _ in range(4):
        add_at(y, rng.uniform(0.3, 1.2), boom(rng, 0.3, 160, 80, 0.05), rng.uniform(0.2, 0.4))
    return y, 0.0


def fx_freeze(rng):
    """Projector clatter at 24 frames a second that slams into a hard shutter thunk on the cue."""
    pre = 0.36
    n = int((pre + 1.4) * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k in range(int(pre * 24)):
        tt = T(0.03)
        tick = (bp(rng.standard_normal(len(tt)), 1500, 6000) * np.exp(-tt / 0.003)
                + 0.5 * np.sin(2 * np.pi * rng.uniform(2000, 2400) * tt) * np.exp(-tt / 0.012))
        add_at(y, k / 24, tick, 0.3 + 0.7 * k / (pre * 24))
    whir = lp(saw(48, n) + 0.5 * saw(96.4, n), 500) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 24 * t))) * (t < pre)
    y += 0.25 * whir * np.clip(t / pre, 0, 1)
    tt = T(1.4)
    thunk = (boom(rng, 1.4, 150, 70, 0.08, 0.02) + 1.5 * hp(rng.standard_normal(len(tt)), 1000) * np.exp(-tt / 0.003)
             + 0.25 * ring(rng, 1300, 1.4, METAL[:3], 0.4) + 0.06 * np.sin(2 * np.pi * 3520 * tt) * np.exp(-tt / 0.8))
    add_at(y, pre, np.tanh(2 * thunk))
    return y, pre


def fx_shatter(rng):
    pre = 0.06
    n = int((pre + 1.6) * SR)
    y = np.zeros(n)
    add_at(y, 0, hp(rng.standard_normal(int(pre * SR)), 3000) * np.linspace(0, 1, int(pre * SR)) ** 2, 0.4)
    g, _ = fx_glass(rng)
    add_at(y, pre, g)
    add_at(y, pre, tinkle(rng, int(1.2 * SR), 30, 0.8, 1200, 3500), 0.5)
    add_at(y, pre, boom(rng, 0.4, 130, 60, 0.08), 0.6)
    return y, pre


def fx_afterimage(rng):
    """A whoosh chopped and stepped at 24 fps, with a tick on every frame."""
    w, pre = fx_whoosh(rng, rng.uniform(0.4, 0.55), rng.uniform(300, 600), rng.uniform(4000, 7000), 0.45)
    t = np.arange(len(w)) / SR
    frame = np.floor(t * 24)
    gate = ((t * 24 - frame) < 0.6).astype(float)
    gate = uniform_filter1d(gate, 48)
    y = w * gate * (0.7 + 0.3 * (frame % 2))
    for k in range(int(len(w) / SR * 24)):
        add_at(y, k / 24, hp(rng.standard_normal(200), 3000) * np.exp(-np.arange(200) / 30), 0.15)
    pan = np.clip((frame / max(frame[-1], 1)) * 1.2 - 0.6, -0.6, 0.6) * rng.choice([-1, 1])
    a = (pan + 1) * np.pi / 4
    return np.stack([y * np.cos(a), y * np.sin(a)], 1) * np.sqrt(2), pre


def fx_smoke(rng):
    n = int(3.0 * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for c in range(2):
        w = rng.standard_normal(n)
        whoomp = swept_bp(w, 150 + 700 * np.exp(-((t - 0.15) / 0.12) ** 2), 0.6) * np.minimum(1, t / 0.025) * np.exp(-t / 0.7)
        hiss = lp(rng.standard_normal(n), 3000) * np.minimum(1, t / 0.3) * np.exp(-t / 1.0)
        out[:, c] = peak_norm(whoomp, 1) + 0.35 * peak_norm(hiss, 1) + 0.8 * boom(rng, 3.0, 90, 40, 0.3)
    return np.tanh(1.3 * out), 0.0


def fx_flash(rng):
    """Stun grenade: a rising whine into a white bang, then a long ringing in the ears."""
    pre = 0.4
    n = int((pre + 3.2) * SR)
    t = np.arange(n) / SR
    u = np.clip(t / pre, 0, 1)
    y = (0.3 * sweep(900 * 5 ** u) + 0.3 * peak_norm(swept_bp(rng.standard_normal(n), 1200 * 5 ** u, 0.3), 1)) * u ** 2 * (t < pre)
    tt = T(3.2)
    bang = (1.2 * peak_norm(rng.standard_normal(len(tt)) * np.exp(-tt / 0.03), 1) + boom(rng, 3.2, 140, 40, 0.25)
            + 0.5 * peak_norm(lp(rng.standard_normal(len(tt)), 1500) * np.exp(-tt / 0.2), 1))
    ringing = (np.sin(2 * np.pi * 3300 * tt) + 0.7 * np.sin(2 * np.pi * 3342 * tt)) * np.minimum(1, tt / 0.15) * np.exp(-tt / 1.3)
    add_at(y, pre, np.tanh(1.5 * bang) + 0.12 * ringing)
    return y, pre


def fx_spin(rng, beats: float = 6):
    dur = tb(beats)
    n = int(dur * SR)
    t = np.arange(n) / SR
    rate = 5 + 4 * np.minimum(1, t / (dur * 0.6))
    ph = 2 * np.pi * np.cumsum(rate) / SR
    pulse = (0.5 + 0.5 * np.sin(ph)) ** 3
    shape = np.minimum(1, t / 0.2) * np.minimum(1, (dur - t) / 0.3)
    air = peak_norm(bp(rng.standard_normal(n), 900, 5000), 1) * pulse + 0.5 * peak_norm(bp(rng.standard_normal(n), 150, 600), 1) * (0.5 + 0.5 * pulse)
    y = air * shape
    k = 0
    for i in np.nonzero(np.diff(np.floor(ph / (2 * np.pi))) > 0)[0]:
        k += 1
        if k % 2 == 0:
            add_at(y, i / SR, ring(rng, rng.uniform(2500, 4200), 0.25, METAL[:4], 0.25), 0.08)
    out = np.stack([y * (0.5 + 0.5 * np.cos(ph / 2)), y * (0.5 + 0.5 * np.sin(ph / 2))], 1)
    return out, 0.0


def fx_spear(rng):
    """Thunder Spear: launch hiss, a stick thunk, a fizzing fuse, and a blast two beats after the launch."""
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    y = peak_norm(bp(rng.standard_normal(n), 1000, 8000) * np.minimum(1, t / 0.01) * np.exp(-t / 0.12), 0.7)
    y += 0.25 * sweep(1200 * (0.75 ** (t / 0.3))) * np.exp(-t / 0.12)
    add_at(y, 0.3, boom(rng, 0.3, 220, 90, 0.04, 0.01) + hp(rng.standard_normal(int(0.3 * SR)), 2000) * np.exp(-T(0.3) / 0.003), 0.7)
    fz = T(0.48)
    add_at(y, 0.32, hp(impulses(rng, len(fz), 400), 3000) * 0.3 + 0.05 * hp(rng.standard_normal(len(fz)), 4000))
    blast, _ = fx_explode(rng, "s")
    add_at(y, tb(2), blast.mean(axis=1), 0.9)
    return y, 0.0


def fx_float(rng):
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    u = t / 1.8
    shape = np.sin(np.pi * np.minimum(1, u * 1.1)) ** 2
    y = 0.6 * peak_norm(swept_bp(rng.standard_normal(n), 400 * 6 ** u, 0.35), 1) * shape
    y += 0.15 * sum(sweep(note(m) * 2 ** (0.6 * u) * d) for m in (74, 81, 86) for d in (1, 1.004)) * shape
    return y, 0.0


def fx_impact(rng):
    n = int(3.5 * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for c in range(2):
        x = boom(rng, 3.5, 120, 38, 0.9, 0.08) + 0.7 * peak_norm(hp(rng.standard_normal(n), 1000) * np.exp(-t / 0.008), 1)
        x += 0.6 * peak_norm(lp(rng.standard_normal(n), 500) * np.exp(-t / 0.35), 1)
        x += 0.25 * peak_norm(hp(rng.standard_normal(n), 4000) * env_exp(n, 1.1, 0.01), 1)
        out[:, c] = np.tanh(1.6 * x * 0.7)
    return out, 0.0


def fx_riser(rng, beats: float = 4):
    dur = tb(beats)
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    f = 80 * 16 ** (u ** 1.5)
    tone = lp(saw(f, n) + 0.6 * saw(f * 1.503, n, 0.4) + 0.4 * saw(f * 2.01, n, 0.2), 2800) * 0.3
    noise = swept_bp(rng.standard_normal(n), 500 * 14 ** u, 0.5)
    crackle = hp(impulses(rng, n, 30 + 900 * u ** 2), 1500)
    y = (peak_norm(tone, 1) + 0.8 * peak_norm(noise, 1) + 0.3 * crackle) * u ** 1.6
    return fade(y, 0.01, 0.006), 0.0


def fx_heartbeat(rng, beats: float = 8):
    n = int((tb(beats) + 0.6) * SR)
    y = np.zeros(n)
    t = T(0.6)
    for k in range(int(beats // 2)):
        lub = np.sin(2 * np.pi * rng.uniform(52, 58) * t) * env_exp(len(t), 0.06, 0.004)
        dub = np.zeros(len(t))
        i = int(0.22 * SR)
        dub[i:] = 0.7 * np.sin(2 * np.pi * 47 * t[:len(t) - i]) * env_exp(len(t) - i, 0.05, 0.004)
        add_at(y, tb(2 * k), np.tanh(2.2 * (lub + dub)), 1.0 - 0.02 * k)
    return y, 0.0


SFX_FN = {
    "wind": lambda r, o: fx_wind(r, o.get("beats", 16)), "land": lambda r, o: fx_land(r),
    "spark": lambda r, o: fx_spark(r), "crackle": lambda r, o: fx_crackle(r), "crackle_big": lambda r, o: fx_crackle(r, True),
    "zip": lambda r, o: fx_zip(r), "gas": lambda r, o: fx_gas(r), "whoosh": lambda r, o: fx_whoosh(r),
    "slash": lambda r, o: fx_slash(r), "clang": lambda r, o: fx_clang(r), "snap": lambda r, o: fx_snap(r),
    "click": lambda r, o: fx_click(r), "explode_s": lambda r, o: fx_explode(r, "s"),
    "explode_m": lambda r, o: fx_explode(r, "m"), "explode_l": lambda r, o: fx_explode(r, "l"),
    "explode_huge": lambda r, o: fx_explode(r, "huge"), "beam": lambda r, o: fx_beam(r), "whip": lambda r, o: fx_whip(r),
    "thud": lambda r, o: fx_thud(r), "smash_s": lambda r, o: fx_smash(r, "s"), "smash_m": lambda r, o: fx_smash(r, "m"),
    "smash_huge": lambda r, o: fx_smash(r, "huge"), "crash": lambda r, o: fx_crash(r), "glass": lambda r, o: fx_glass(r),
    "debris": lambda r, o: fx_debris(r), "freeze": lambda r, o: fx_freeze(r), "shatter": lambda r, o: fx_shatter(r),
    "afterimage": lambda r, o: fx_afterimage(r), "smoke": lambda r, o: fx_smoke(r), "flash": lambda r, o: fx_flash(r),
    "spin": lambda r, o: fx_spin(r, o.get("beats", 6)), "spear": lambda r, o: fx_spear(r), "float": lambda r, o: fx_float(r),
    "impact": lambda r, o: fx_impact(r), "riser": lambda r, o: fx_riser(r, o.get("beats", 4)),
    "heartbeat": lambda r, o: fx_heartbeat(r, o.get("beats", 8)),
}
# peak level on the effects bus, how hard it ducks the music (0..1), and its reverb send
SFX_PEAK = {"explode_huge": 1.0, "smash_huge": 1.0, "explode_l": 0.9, "impact": 0.9, "explode_m": 0.75, "smash_m": 0.8,
            "smash_s": 0.7, "crash": 0.72, "flash": 0.8, "beam": 0.75, "spear": 0.6, "explode_s": 0.5, "land": 0.6,
            "thud": 0.55, "shatter": 0.55, "freeze": 0.6, "glass": 0.5, "clang": 0.42, "whip": 0.6, "smoke": 0.65,
            "crackle_big": 0.55, "crackle": 0.33, "spark": 0.3, "zip": 0.38, "gas": 0.32, "whoosh": 0.42, "slash": 0.42,
            "snap": 0.5, "click": 0.35, "debris": 0.45, "afterimage": 0.38, "spin": 0.5, "float": 0.35, "riser": 0.45,
            "heartbeat": 0.75, "wind": 0.2}
SFX_KEY = {"explode_huge": 1.0, "smash_huge": 1.0, "explode_l": 1.0, "impact": 1.0, "explode_m": 0.9, "smash_m": 0.9,
           "smash_s": 0.8, "crash": 0.8, "flash": 0.9, "beam": 0.8, "spear": 0.7, "explode_s": 0.6, "land": 0.6,
           "thud": 0.5, "shatter": 0.6, "freeze": 0.6, "glass": 0.5, "clang": 0.45, "whip": 0.5, "smoke": 0.6,
           "crackle_big": 0.4, "snap": 0.4}
SFX_SEND = {"explode_huge": 0.35, "smash_huge": 0.35, "explode_l": 0.3, "explode_m": 0.25, "impact": 0.35, "clang": 0.3,
            "snap": 0.25, "flash": 0.3, "smash_m": 0.3, "smash_s": 0.25, "heartbeat": 0.05, "wind": 0.0, "riser": 0.1}


# ---------------------------------------------------------------- the score: harmony, patterns, themes

PC = {"C": 0, "C#": 1, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}
QUAL = {"": (0, 4, 7), "m": (0, 3, 7), "5": (0, 7), "dim": (0, 3, 6), "sus4": (0, 5, 7)}

# one chord per bar ("X|Y" splits a bar in half). D minor, E minor from the counter, a D major (Picardy) ending.
CHART = ("Dm Dm Dm Dm Bb Bb Gm Gm Eb Eb A Dm A A "                                     # intro 0-13
         "Dm Bb C A Dm Dm Dm Bb C A Dm Bb C A Dm Eb Dm Eb Bb C Dm Gm A A "              # clash 14-37
         "Dm Dm Eb Eb Dm Dm Bb A Dm Dm Bb C D5 D5 D5 D5 "                               # freeze 38-53
         "Dm Bb F C Gm Bb C B "                                                         # rise 54-61
         "Em Em Em C F Em C D F Em C F B Em C G D C B Am Am C B B "                     # counter 62-85
         "Em C Am B Em C D G Am C D B Em Em C B "                                       # stands 86-101
         "Em Em Em C Em D Am C D B|Em C C C Am A5 A5 "                                  # finale 102-117
         "D Bb C D Gm Bb|C D D").split()                                                # outro 118-125
assert len(CHART) == 126


def chord(sym: str):
    root = sym[:2] if len(sym) > 1 and sym[1] in "#b" else sym[:1]
    r = PC[root]
    return r, [(r + i) % 12 for i in QUAL[sym[len(root):]]]


def chord_at(bar: int, beat: float = 0.0):
    parts = CHART[bar].split("|")
    return chord(parts[min(len(parts) - 1, int(beat // (4 / len(parts))))])


def bass_root(pc: int) -> int:
    m = 36 + pc
    return m - 12 if m > 44 else m


DEG = {"R": 0, "O": 12, "F": 7}

DR = {  # drum patterns, 16 steps a bar: X accent, x normal, g ghost
    "rock": {"k": "X.....x.X.x.....", "s": "....X.......X...", "h": "x.x.x.x.x.x.x.x."},
    "drive": {"k": "X..x..x.X..x..x.", "s": "....X.......X...", "h": "xxxxxxxxxxxxxxxx"},
    "drive2": {"k": "X.x...x.X.x..x..", "s": "....X..g....X..g", "h": "x.xxx.xxx.xxx.xx", "o": "..............x."},
    "sneak": {"k": "X......x..x.....", "s": "....x.......X..g", "h": "x.xx.xx.x.xx.xx."},
    "half": {"k": "X.........x.....", "s": "........X.......", "h": "x...x...x...x..."},
    "half2": {"k": "X.....x...x.....", "s": "........X.....g.", "h": "x.x.x.x.x.x.x.x."},
    "dbl": {"k": "X.x...x.X.x...x.", "s": "....X.......X...", "h": "XxxxXxxxXxxxXxxx", "o": "......x.......x."},
    "four": {"k": "X...X...X...X...", "s": "....X.......X...", "h": "xxxxxxxxxxxxxxxx", "o": "..x...x...x...x."},
    "taiko": {"T": "X..x..x...x..x..", "B": "X.......X......."},
    "toms": {"t1": "........xx......", "t2": "..........xx....", "t3": "............xxxx"},
    "toms16": {"t1": "xxxx............", "t2": "....xxxx........", "t3": "........xxxxxxxx"},
    "snare16": {"s": "........xxxxxxxx"},
    "roll": {"s": "xxxxxxxxxxxxxxxx"},
    "pulse": {"t3": "x.......x......."},
}
BP = {  # bass, 16 steps: R root, O octave, F fifth, = tie, . rest
    "drive": "RRORRORRRRORRORO", "gallop": "R.RRR.RRR.RRR.RO", "pump": "R.R.R.R.R.R.R.O.",
    "sync": "R..R..R.R..R..OF", "half": "R=======R=====O=", "hold": "R===============", "roll": "RRRRRRRRRRRRRRRR",
}
SRH = {  # stab rhythms
    "off": "..x...x...x...x.", "sync": "x..x..x...x..x..", "push": "...x..x...x..x.x", "hit1": "x...............",
    "anth": "x.....x.....x.x.", "four": "x...x...x...x...",
}
OST = {"e8": "R.O.F.O.R.O.F.O.", "s16": "RRORFRORRRORFROR", "s16b": "ROFOROFOROFOROFO", "pulse": "RRRRRRRRRRRRRRRR"}

# the clash hook (brass, D minor): per bar (16th step, midi, steps)
HOOK = {"H1": [(0, 62, 2), (2, 69, 4), (6, 67, 2), (8, 69, 3), (11, 72, 3), (14, 69, 2)],
        "H2": [(0, 70, 3), (3, 69, 3), (6, 67, 2), (8, 65, 4), (12, 67, 2), (14, 69, 2)],
        "H3": [(0, 67, 2), (2, 72, 4), (6, 70, 2), (8, 72, 3), (11, 76, 3), (14, 72, 2)],
        "H4": [(0, 76, 6), (6, 74, 2), (8, 73, 4), (12, 69, 4)],
        "H4b": [(0, 76, 3), (3, 77, 3), (6, 76, 2), (8, 73, 3), (11, 69, 3), (14, 64, 2)]}
# the hero theme: per bar (beat, midi, beats). D minor over Dm Bb F C Gm Bb C B; E minor a tone up, ending on B major.
THEME_D = [[(0, 74, 1.5), (1.5, 72, 0.5), (2, 74, 1), (3, 77, 1)], [(0, 77, 2), (2, 74, 1), (3, 70, 1)],
           [(0, 72, 1.5), (1.5, 69, 0.5), (2, 72, 1), (3, 77, 1)], [(0, 76, 3), (3, 72, 0.5), (3.5, 74, 0.5)],
           [(0, 74, 1.5), (1.5, 70, 0.5), (2, 74, 1), (3, 79, 1)], [(0, 77, 2), (2, 74, 1), (3, 77, 1)],
           [(0, 79, 2), (2, 76, 1), (3, 79, 1)], [(0, 78, 4)]]
THEME_E = [[(b, m + 2, d) for b, m, d in bar] for bar in THEME_D[:7]] + [[(0, 75, 2), (2, 78, 2)]]
OUTRO = [[(0, 74, 1.5), (1.5, 73, 0.5), (2, 74, 1), (3, 78, 1)], [(0, 77, 2), (2, 74, 1), (3, 70, 1)],
         [(0, 72, 1.5), (1.5, 74, 0.5), (2, 76, 1), (3, 79, 1)], [(0, 78, 4)],
         [(0, 74, 1.5), (1.5, 70, 0.5), (2, 74, 1), (3, 79, 1)], [(0, 77, 2), (2, 76, 1), (3, 79, 1)], [(0, 78, 7)]]


def phrase(bars, unit: str = "beat", shift: int = 0, legato: float = 0.95, vel: float = 1.0):
    """Per-bar note lists -> [(t, midi, dur, vel)] in seconds from the first bar."""
    out = []
    for k, notes in enumerate(bars):
        for p, m, d in notes:
            if unit == "step":
                p, d = p / 4, d / 4
            out.append((tb(k * 4 + p), m + shift, tb(d) * legato, vel))
    return out


class Score:
    """Music buses plus the arranging helpers; edits (stutters, tape stops, gates) are applied after the sum."""

    def __init__(self):
        self.mus, self.rv, self.drm, self.bas, self.post, self.prv = Bus(), Bus(), Bus(), Bus(), Bus(), Bus()
        self.kit = Kit(self.drm, self.rv)
        self.events, self.edits, self.stab_prev = [], [], None

    def ev(self, t: float, what: str):
        self.events.append({"t": round(t, 3), "what": what})

    def put(self, t, s, g=1.0, pan=0.0, send=0.2, post=False):
        (self.post if post else self.mus).add(t, s, g, pan)
        if send:
            (self.prv if post else self.rv).add(t, s, g * send, pan)

    def phit(self, name, t, vel=1.0):
        """A percussion hit on the post-edit bus (it survives stutters, gates and the slow-motion replay)."""
        vs = self.kit.v[name]
        s, g, pan = vs[int(t * 1000) % len(vs)], vel * Kit.GAIN[name], Kit.PAN.get(name, 0.0)
        self.post.add(t, s, g, pan)
        self.prv.add(t, s, g * Kit.SEND.get(name, 0.1), pan)

    def bstabs(self, bar, rhythm, lo, hi, gain=0.2):
        """Short brass chord stabs on a rhythm."""
        for i, c in enumerate(SRH[rhythm]):
            if c == "x":
                self.chordhit(tbar(bar, i), CHART[bar].split("|")[0], 0.2, gain, lo, hi, 3, 0.95)

    def drums(self, bar, pat, vel=1.0, steps=None, cresc=False, only=None):
        for ch, row in (DR[pat] if isinstance(pat, str) else pat).items():
            if only and ch not in only:
                continue
            for i, c in enumerate(row):
                if c != "." and (steps is None or i in steps):
                    v = {"X": 1.0, "x": 0.78, "g": 0.3}[c] * vel * ((0.45 + 0.55 * i / 15) if cresc else 1.0)
                    self.kit.hit(ch, tbar(bar, i), v)

    def bass(self, bar, pat, vel=1.0, bright=1.0, steps=None):
        row, i = BP[pat], 0
        while i < 16:
            if row[i] in ".=" or (steps is not None and i not in steps):
                i += 1
                continue
            j = i + 1
            while j < 16 and row[j] == "=":
                j += 1
            r, pcs = chord_at(bar, i / 4)
            m = bass_root(r) + DEG[row[i]]
            self.bas.add(tbar(bar, i), bass_note(m, (j - i) * BEAT / 4 * 0.92, 1.0 if i % 4 == 0 else 0.7, bright), 0.5 * vel)
            i = j

    def stabs(self, bar, rhythm, vel=1.0, bright=0.6, lo=55, hi=74, top=False, steps=None):
        row = SRH[rhythm]
        hits = [i for i, c in enumerate(row) if c == "x" and (steps is None or i in steps)]
        for k, i in enumerate(hits):
            nxt = hits[k + 1] if k + 1 < len(hits) else 16
            r, pcs = chord_at(bar, i / 4)
            self.stab_prev = voicing(pcs, self.stab_prev, lo, hi, 3)
            notes = tuple(self.stab_prev) + ((self.stab_prev[-1] + 12,) if top else ())
            self.put(tbar(bar, i), stab(notes, min(3, nxt - i) * BEAT / 4 * 0.8, bright, bar + i), 0.5 * vel, 0.0, 0.25)

    def ost(self, bar, pat, vel=0.6, octave=3, pan=-0.25, steps=None):
        for i, c in enumerate(OST[pat]):
            if c != "." and (steps is None or i in steps):
                r, pcs = chord_at(bar, i / 4)
                m = 12 * (octave + 1) + r + DEG[c]
                v = vel * (1.0 if i % 4 == 0 else 0.8)
                self.put(tbar(bar, i), spic(m, min(1.0, round(v, 1)), i), v, pan, 0.2)

    def lead(self, t0, notes, gain=0.42, bright=0.8, layer=True, seed=0, pan=0.1, send=0.3, post=False):
        self.put(t0, brass(notes, bright, layer, seed), gain, pan, send, post)

    def chordhit(self, t, sym, dur=1.2, gain=0.3, lo=50, hi=74, nv=4, bright=0.7, post=False):
        """A brass chord: one sustained brass voice per chord tone."""
        for k, m in enumerate(voicing(chord(sym)[1], None, lo, hi, nv)):
            self.lead(t, [(0, m, dur, 1.0)], gain, bright, False, seed=int(t * 10) + k, pan=(k - nv / 2) * 0.15, post=post)

    def pad(self, bar0, bar1, kind, lo, hi, nv, dyn, seed, vowel="ah", bright=0.6, gain=0.5, send=0.45, post=False):
        chords = []
        for b in range(bar0, bar1):
            parts = CHART[b].split("|")
            for k, part in enumerate(parts):
                a = tbar(b) + k * BAR / len(parts)
                chords.append((a, a + BAR / len(parts), chord(part)[1]))
        t0, buf = pad(chords, kind, lo, hi, nv, dyn, seed, vowel, bright)
        self.put(t0, buf, gain, 0.0, send, post)

    def drone(self, t0, t1, midi, gain, seed, bright=0.3, post=False):
        self.put(t0, drone(midi, t1 - t0, seed, bright), gain, 0.0, 0.3, post)

    def swell(self, t_end, dur, sym=None, gain=0.5, post=True):
        """A reverse swell (cymbal, plus a reversed chord) that lands on t_end."""
        r = rng_for("swell", t_end)
        self.put(t_end - dur, rev_cymbal(r, dur), gain, -0.2, 0.0, post)
        if sym:
            s = stab(tuple(voicing(chord(sym)[1], None, 55, 76, 4)), dur, 0.7, 7)[: int(dur * SR)][::-1]
            self.put(t_end - dur, fade(s, 0.05, 0.003), gain * 1.6, 0.0, 0.0, post)

    def troll(self, t0, t1, drum, v0=0.15, v1=1.0):
        t, k = t0, 0
        while t < t1:
            u = (t - t0) / (t1 - t0)
            self.kit.hit(drum, t, (v0 + (v1 - v0) * u ** 1.5) * (0.85 + 0.15 * (k % 2)))
            t += 0.06 - 0.018 * u
            k += 1

    def stutter(self, t0, t1, slice_beats=0.25, decay=0.9):
        """Gated repeats of the beat before t0 (Naoya's frame freeze)."""
        self.edits.append(("stutter", t0, t1, slice_beats * BEAT, decay))

    def tapestop(self, t0, dur, t_resume):
        self.edits.append(("tape", t0, dur, t_resume))

    def gate(self, t0, t1, what="dead stop"):
        self.edits.append(("gate", t0, t1))
        self.ev(t0, f"music {what} until {t1:.2f}s")

    def muffle(self, points, f_lo=350):
        self.edits.append(("muffle", points, f_lo))

    def slowmo(self, src0, src1, dst0, dst1):
        self.edits.append(("slowmo", src0, src1, dst0, dst1))


# ---------------------------------------------------------------- the acts

def act_intro(S: Score):
    k = S.kit
    S.drone(0.0, tbar(13), 38, 0.32, seed=1, bright=0.25)
    S.pad(0, 13, "choir", 50, 67, 4, [(0, 0.0), (tbar(2), 0.45), (tbar(8), 0.55), (tbar(11), 0.8), (tbar(13), 0.9)], 11, "oo", gain=0.55)
    S.pad(4, 13, "strings", 38, 57, 3, [(tbar(4), 0.0), (tbar(6), 0.35), (tbar(11), 0.6), (tbar(13), 0.85)], 12, bright=0.3, gain=0.4)
    for b in (0, 2, 4, 6):                                    # distant taiko
        k.hit("B", tbar(b), 0.42, 3.0)
        k.hit("T", tbar(b, 3), 0.2, 3.0)
    for b in (8, 9):
        k.hit("B", tbar(b), 0.6, 2.0)
        k.hit("T", tbar(b, 8), 0.42, 2.0)
        k.hit("T", tbar(b, 14), 0.3, 2.0)
    for i, v in ((0, 0.7), (6, 0.45), (8, 0.6), (12, 0.65), (14, 0.75)):
        k.hit("T", tbar(10, i), v, 1.5)
    k.hit("B", tbar(10), 0.75, 1.5)
    for b in range(4, 13):                                    # the ostinato builds
        pat, vel = ("e8", 0.3) if b < 6 else ("s16b", 0.4) if b < 8 else ("s16", 0.5 + 0.07 * (b - 8))
        steps = range(12) if b == 12 else None
        S.ost(b, "pulse" if b == 12 else pat, vel, 3, steps=steps)
        if b >= 8:
            S.ost(b, "pulse" if b == 12 else pat, vel * 0.6, 4, 0.3, steps=steps)
    t = tbar(11)                                              # VS splash
    S.ev(t, "VS splash: orchestral hit (Dm)")
    for d in ("B", "T", "c", "D"):
        k.hit(d, t, 1.0)
    S.put(t, stab((50, 57, 62, 65, 69), 0.9, 0.5), 0.6, 0.0, 0.4)
    S.chordhit(t, "Dm", 1.5, 0.32)
    S.pad(11, 13, "choir", 57, 74, 4, [(t, 0.9), (tbar(12), 0.55), (tbar(12, 12), 0.95), (tbar(13), 0.0)], 13, "ah", gain=0.5)
    for i in range(0, 12, 2):
        k.hit("T", tbar(12, i), 0.35 + 0.06 * i)
    S.troll(tbar(12), tbar(12, 12), "A", 0.1, 0.9)
    S.swell(tbar(13), BAR, gain=0.45, post=False)


def act_clash(S: Score):
    k = S.kit
    S.pad(14, 38, "strings", 50, 69, 4, [(tbar(14), 0.5), (tbar(28), 0.4), (tbar(32), 0.7), (tbar(35), 0.45), (tbar(38), 0.65)], 21, bright=0.5, gain=0.33)
    S.pad(20, 28, "choir", 57, 74, 4, [(tbar(20), 0.0), (tbar(21), 0.5), (tbar(27), 0.65), (tbar(28), 0.3)], 22, "ah", gain=0.42)
    S.pad(32, 38, "choir", 55, 72, 4, [(tbar(32), 0.3), (tbar(34), 0.85), (tbar(35), 0.4), (tbar(38), 0.75)], 23, "ah", gain=0.45)
    t = tbar(14)
    S.ev(t, "bar 14: the full score slams in on the debris landing")
    for d, v in (("c", 1.0), ("B", 1.0), ("D", 0.9)):
        k.hit(d, t, v)
    S.chordhit(t, "Dm", 0.8, 0.28)
    plan_ = {  # bar: (drums, bass, stabs, ostinato)
        14: ("rock", "drive", "off", "s16"), 15: ("rock", "drive", "off", "s16"), 16: ("rock", "drive", "sync", "s16"),
        17: ("rock", "gallop", "off", "s16"), 18: ("drive", "drive", "four", "s16"), 19: ("drive", "gallop", "four", "s16b"),
        20: ("rock", "drive", "off", "s16"), 21: ("rock", "drive", "push", "s16"), 22: ("drive", "drive", "off", "s16"),
        23: ("drive", "gallop", "sync", "s16"), 24: ("drive2", "drive", "anth", "s16b"), 25: ("drive2", "drive", "push", "s16b"),
        26: ("drive2", "drive", "anth", "s16b"), 27: ("drive2", "gallop", "sync", "s16b"), 28: ("sneak", "pump", None, "e8"),
        29: ("sneak", "pump", None, "e8"), 30: ("sneak", "pump", None, "e8"), 31: ("sneak", "pump", "hit1", "e8"),
        32: ("rock", "drive", "off", "s16"), 33: ("drive", "drive", "sync", "s16"), 34: ("drive", "drive", "hit1", "s16"),
        35: ("half", "half", None, "s16b"), 36: ("half2", "half", None, "s16b"), 37: (None, "roll", None, "pulse"),
    }
    for b, (dp, bpat, sp, op) in plan_.items():
        steps = range(8, 16) if b == 18 else None             # S14: two beats of slow motion as the blade passes
        if dp:
            S.drums(b, dp, 0.95, steps=steps)
        S.bass(b, bpat, steps=steps, bright=0.8 if b < 20 else 1.0)
        if sp:
            S.stabs(b, sp, bright=0.5 if b < 24 else 0.7, steps=steps)
        S.ost(b, op, 0.55, 3, steps=steps)
        S.ost(b, op, 0.32, 4, 0.3, steps=steps)
    S.swell(tbar(18, 8), tb(2), "Dm", 0.5)
    S.ev(tbar(18), "two beats of air (slow-motion blade pass), back in on the first clang")
    for b, f in ((17, "toms"), (23, "snare16"), (27, "toms"), (33, "toms"), (33, "snare16")):
        S.drums(b, f, 0.9, steps=range(8, 16), cresc=True)
    for b in (18.5, 20, 24, 26, 32):
        k.hit("c", tbar(b), 0.9)
    # the hook: bars 20-23, then louder with an octave on top, 24-27
    S.lead(tbar(20), phrase([HOOK[h] for h in ("H1", "H2", "H3", "H4")], "step"), 0.42, 0.75, seed=1)
    S.lead(tbar(24), phrase([HOOK[h] for h in ("H1", "H2", "H3", "H4b")], "step"), 0.42, 0.9, seed=2)
    S.lead(tbar(24), phrase([HOOK[h] for h in ("H1", "H2", "H3", "H4b")], "step", 12), 0.2, 0.9, False, seed=3, pan=-0.2)
    S.ev(tbar(20), "brass hook enters with BLACKWHIP")
    S.ev(tbar(26, 6), "explosion through the window rides the hook")
    # Naoya's motif: a creeping semitone in low brass; his freeze stutters the music
    S.lead(tbar(28), phrase([[(0, 50, 3), (3, 51, 1)], [(0, 51, 4)], [(0, 50, 2)], [(0, 51, 4)]]), 0.34, 0.45, seed=4, pan=-0.1)
    S.stutter(tb(120.5), tb(122.0), 0.25)
    S.tapestop(tb(122.0), 0.45, tb(124))
    S.swell(tb(124), tb(1.5), "Eb", 0.45)
    S.ev(tb(120.5), "freeze: the music stutters and tape-stops (PROJECTION SORCERY)")
    k.hit("c", tb(124), 0.8)
    # Deku's 45%: a rising brass call, ST. LOUIS SMASH hits on 136/137
    S.lead(tbar(32), phrase([[(0, 65, 2), (2, 67, 2)], [(0, 69, 2), (2, 72, 2)]]), 0.4, 0.8, seed=5)
    for t_, v in ((tb(136), 1.0), (tb(137), 1.0)):
        k.hit("c", t_, v)
        k.hit("B", t_, v)
    S.chordhit(tb(137), "Dm", 0.9, 0.3)
    S.ev(tb(137), "ST. LOUIS SMASH hit")
    S.drums(37, "roll", 0.85, cresc=True)
    S.troll(tbar(36), tbar(38), "A", 0.1, 0.8)


def act_freeze(S: Score):
    k = S.kit
    S.pad(38, 50, "choir", 45, 62, 4, [(tbar(38), 0.6), (tbar(46), 0.5), (tbar(48), 0.35), (tbar(50), 0.0)], 31, "oo", gain=0.5)
    S.pad(38, 50, "strings", 38, 57, 3, [(tbar(38), 0.5), (tbar(46), 0.45), (tbar(50), 0.0)], 32, bright=0.25, gain=0.38)
    S.drone(tbar(38), tbar(54) + 0.3, 38, 0.3, seed=3, bright=0.35)
    S.drone(tbar(48), tbar(54) + 0.3, 26, 0.32, seed=4, bright=0.15)
    k.hit("c", tbar(38), 0.9)
    k.hit("B", tbar(38), 0.9)
    for b, (dp, bpat) in {38: ("half", "half"), 39: ("half", "half"), 40: ("half2", "half"), 41: ("half2", "half"),
                          42: ("half", "half"), 43: ("half2", "half"), 44: ("half", "half"), 45: ("half", "half")}.items():
        S.drums(b, dp, 0.9)
        S.bass(b, bpat, 0.9, 0.6)
        S.ost(b, "e8", 0.38, 3)
    for b in (46, 47):
        k.hit("S", tbar(b, 8), 0.75)
        S.bass(b, "hold", 0.7, 0.4)
    for b in (48, 49):
        S.drums(b, "pulse", 0.6)
    S.lead(tbar(38), phrase([[(0, 50, 3), (3, 51, 1)], [(0, 50, 4)], [(0, 51, 6)], [(2, 50, 2)]]), 0.36, 0.4, seed=6, pan=-0.1)
    S.lead(tbar(42), phrase([[(0, 50, 3), (3, 51, 1)], [(0, 50, 4)], [(0, 46, 4)], [(0, 45, 4)]]), 0.34, 0.4, seed=7, pan=-0.1)
    for f, shat in ((158, 164), (178, 180.5)):                # each freeze: stutter, tape stop, swell into the shatter
        S.stutter(tb(f), tb(f + 1), 0.25 if f == 158 else 0.125)
        S.tapestop(tb(f + 1), 0.5, tb(shat))
        S.swell(tb(shat), tb(1.5 if f == 158 else 0.9), "Eb" if f == 158 else "A", 0.5)
        k.hit("c", tb(shat), 0.9)
        k.hit("B", tb(shat), 0.85)
        S.ev(tb(f), "freeze: stutter + tape stop")
        S.ev(tb(shat), "shatter hit")
    S.ev(tbar(50), "drums out: low drone and heartbeat only")
