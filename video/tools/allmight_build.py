"""Builds the soundtrack and timeline for "Could prime All Might beat up Osama bin Laden?" (slug allmight-vs).

    uv run python video/tools/allmight_build.py            # -> out/allmight-vs/raw/soundtrack.wav + timeline.json

Inputs (gitignored, in out/allmight-vs/raw/): the narrator take (ElevenLabs, narr1.mp3), the goofy victory
cue (goofy2.mp3), impact and twinkle effects. Everything else (the phonk beat, the bell, thunder, the
explosion rumble, the tape stop, heartbeats, the charge-up, whooshes) is synthesised here, so the whole
mix is placed on one timeline whose event times drive the picture. Deterministic: fixed seeds only.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyloudnorm
from scipy import signal
from scipy.ndimage import maximum_filter1d

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "out" / "allmight-vs" / "raw"
SR = 48000
TEMPO = 1.04            # narration speed-up (pitch kept) so the cut lands under 45 s
BPM = 140.0
BEAT = 60.0 / BPM

# ElevenLabs alignment of the narrator take (seconds in the original take). The script is ours.
WORDS = """Could 0.206 0.24|PRIME 0.32 0.64|All 0.72 0.88|Might... 0.96 1.36|beat 1.52 1.68|up 1.76 1.84|Osama 1.96 2.24|bin 2.32 2.48|Laden? 2.56 3.12
Let's 3.44 3.68|break 3.76 3.84|it 3.92 4.0|down! 4.08 4.6
In 4.88 4.96|this 5.04 5.2|corner... 5.28 5.92|the 5.96 6.0|Symbol 6.16 6.48|of 6.56 6.64|Peace! 6.72 7.2
His 7.44 7.6|punches 7.68 8.08|literally 8.24 8.64|change 8.72 9.04|the 9.08 9.12|WEATHER. 9.2 9.6
And 10.126 10.16|in 10.28 10.4|THAT 10.44 10.56|corner... 10.64 11.28|the 11.36 11.44|world's 11.6 11.84|most 12.0 12.16|wanted 12.24 12.48|man. 12.56 13.0
Undefeated 13.12 13.76|hide-and-seek 13.84 14.32|champion. 14.4 15.04
Bin 15.328 15.36|Laden's 15.4 15.68|plan? 15.76 16.24|Hide 16.4 16.56|in 16.64 16.68|a 16.72 16.76|cave. 16.8 17.36
All 17.6 17.68|Might's 17.76 18.0|plan? 18.16 18.48|Remove... 19.173 19.36|the 19.44 19.52|mountain. 19.6 20.2
He 20.4 20.48|tries 20.56 20.8|to 20.88 20.96|run... 21.04 21.52|but 21.6 21.68|prime 21.76 22.0|All 22.08 22.16|Might 22.24 22.4|is 22.48 22.64|FASTER 22.8 23.12|than 23.2 23.28|sound! 23.44 23.92
Time... 24.24 25.04|slows... 25.16 26.0|down. 26.24 26.56
He 26.96 27.12|winds 27.16 27.44|up 27.52 27.6|the 27.64 27.68|United 27.76 28.08|States 28.16 28.4|of 28.48 28.56|Smash... 28.64 29.36
and 29.4 29.44|at 29.48 29.52|the 29.6 29.68|very 29.84 30.08|last 30.16 30.32|second... 30.4 31.36
Bin 32.8 32.96|Laden 33.04 33.28|has 33.36 33.52|now 33.6 33.68|been 33.76 33.84|located... 33.92 34.64|in 34.72 34.8|low 34.88 35.04|Earth 35.12 35.28|orbit. 35.36 35.68
The 36.067 36.08|verdict? 36.16 36.68|All 36.8 36.96|Might 37.04 37.28|wins. 37.36 37.92|It 38.0 38.08|wasn't 38.16 38.4|even 38.48 38.56|CLOSE! 38.72 39.52"""

# Narration segments [start, end) in take seconds; gaps between them are where the action happens.
SEGMENTS = {
    "hook": (0.0, 4.75),        # Could PRIME All Might... / Let's break it down!
    "tape": (4.75, 15.20),      # In this corner ... champion.
    "plan": (15.20, 20.30),     # Bin Laden's plan? ... Remove the mountain.
    "run": (20.30, 24.12),      # He tries to run... FASTER than sound!
    "slow": (24.12, 31.60),     # Time slows down ... very last second...
    "orbit": (None, 35.85),     # (laugh) Bin Laden has now been located... in low Earth orbit.
    "verdict": (35.85, 39.75),  # The verdict? ... CLOSE!
}


def lines():
    """[(text, t0, t1), ...] per caption line in take seconds."""
    out = []
    for row in WORDS.split("\n"):
        ws = []
        for item in row.split("|"):
            w, a, b = item.split()
            ws.append((w, float(a), float(b)))
        out.append(ws)
    return out


# ---------------------------------------------------------------- io

def decode(path: Path, sr: int = SR) -> np.ndarray:
    """Any audio file -> float32 stereo [n, 2] at sr."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(sr), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def ffmpeg_filter(x: np.ndarray, af: str) -> np.ndarray:
    """Run a stereo float buffer through an ffmpeg audio filter (e.g. rubberband)."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", af,
                        "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], input=x.astype(np.float32).tobytes(),
                       check=True, capture_output=True)
    return np.frombuffer(p.stdout, dtype=np.float32).reshape(-1, 2).copy()


def write_wav(path: Path, x: np.ndarray) -> None:
    import soundfile as sf
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), x.astype(np.float32), SR, subtype="PCM_24")


# ---------------------------------------------------------------- synthesis helpers

T = lambda d: np.arange(int(round(d * SR))) / SR  # noqa: E731


def env_exp(n: int, tau: float, attack: float = 0.002) -> np.ndarray:
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / max(attack, 1e-6))
    return a * np.exp(-t / tau)


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="high", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="low", fs=SR, output="sos"), x)


def stereo(x: np.ndarray, pan: float = 0.0) -> np.ndarray:
    """Mono -> stereo with constant-power pan in [-1, 1]."""
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1) * np.sqrt(2)


def note(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


class Bus:
    """A stereo track the length of the video; sounds are added at absolute times."""

    def __init__(self, dur: float):
        self.x = np.zeros((int(round(dur * SR)), 2), dtype=np.float64)

    def add(self, t: float, s: np.ndarray, gain: float = 1.0, pan: float = 0.0):
        if s.ndim == 1:
            s = stereo(s, pan)
        i = int(round(t * SR))
        if i < 0:
            s, i = s[-i:], 0
        n = min(len(s), len(self.x) - i)
        if n > 0:
            self.x[i:i + n] += s[:n] * gain


# ---- drums and the phonk beat

def kick808(f_end: float, dur: float, drive: float = 2.5, rng=None) -> np.ndarray:
    t = T(dur)
    f = f_end + (160 - f_end) * np.exp(-t / 0.035)          # pitch drop gives the click and thump
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * env_exp(len(t), dur * 0.45, 0.001)
    return np.tanh(drive * body) / np.tanh(drive)


def snare(rng, dur=0.22) -> np.ndarray:
    t = T(dur)
    noise = bp(rng.standard_normal(len(t)), 1200, 7000) * env_exp(len(t), 0.06)
    tone = np.sin(2 * np.pi * 190 * t) * env_exp(len(t), 0.03)
    clap = np.zeros(len(t))
    for k, d in enumerate((0.0, 0.011, 0.022)):           # a clap is a few bursts in a row
        i = int(d * SR)
        seg = bp(rng.standard_normal(len(t) - i), 900, 3500) * env_exp(len(t) - i, 0.012 if k < 2 else 0.08)
        clap[i:] += seg * (0.6 if k < 2 else 1.0)
    return 0.55 * noise + 0.35 * tone + 0.5 * clap


def hat(rng, dur=0.05, open_=False) -> np.ndarray:
    t = T(dur if not open_ else 0.25)
    return hp(rng.standard_normal(len(t)), 7500) * env_exp(len(t), 0.012 if not open_ else 0.09)


def cowbell(freq: float, dur=0.32) -> np.ndarray:
    t = T(dur)
    sq = signal.square(2 * np.pi * freq * t) + 0.8 * signal.square(2 * np.pi * freq * 1.48 * t)
    x = bp(sq, freq * 0.9, freq * 3.2) * env_exp(len(t), 0.075)
    return np.tanh(1.4 * x)


def beat_track(dur: float, seed: int, intensity: float = 1.0, rolls: bool = False) -> dict:
    """A phonk beat of `dur` seconds starting on a downbeat: dict of stems (kick/808, snare, hats, cowbell)."""
    rng = np.random.default_rng(seed)
    n = int(round(dur * SR))
    stems = {k: np.zeros(n) for k in ("kick", "snare", "hats", "bell")}
    step = BEAT / 4
    roots = [29, 29, 25, 27]                                 # F1 F1 Db1 Eb1, one per bar
    riff = [(0, 77), (3, 77), (6, 80), (8, 84), (10, 80), (12, 79), (14, 75),        # bar A
            (16, 77), (19, 77), (22, 80), (24, 84), (26, 85), (28, 84), (30, 80)]    # bar B
    sn, hh = snare(rng), hat(rng)

    def put(name, t0, s, g=1.0):
        i = int(round(t0 * SR))
        m = min(len(s), n - i)
        if m > 0:
            stems[name][i:i + m] += s[:m] * g

    bars = int(np.ceil(dur / (4 * BEAT)))
    for b in range(bars):
        t_bar = b * 4 * BEAT
        root = roots[b % 4]
        for s in (0, 6, 10):
            put("kick", t_bar + s * step, kick808(note(root), 0.9 if s == 0 else 0.5), 0.95 if s == 0 else 0.8)
        for s in (4, 12):
            put("snare", t_bar + s * step, sn, 0.9)
        for s in range(0, 16, 2):
            put("hats", t_bar + s * step, hh, 0.55 if s % 4 else 0.35)
        if rolls or b % 2 == 1:                              # a hat roll into every other bar
            for k in range(6):
                put("hats", t_bar + 13 * step + k * step / 2, hh, 0.25 + 0.06 * k)
        for s, m in riff:
            if (b % 2) * 16 <= s < (b % 2 + 1) * 16:
                put("bell", t_bar + (s % 16) * step, cowbell(note(m - 12)), 0.55)
    for k in stems:
        stems[k] *= intensity
    return stems


# ---- effects

def bell_ding(rng) -> np.ndarray:
    """A boxing bell: three strikes of an inharmonic bell."""
    t = T(1.6)
    one = sum(a * np.sin(2 * np.pi * 820 * r * t) * env_exp(len(t), d)
              for r, a, d in ((1, 1.0, 0.7), (2.76, 0.5, 0.35), (5.4, 0.3, 0.18), (8.93, 0.15, 0.1)))
    out = np.zeros(int(2.2 * SR))
    for k in range(3):
        i = int(k * 0.19 * SR)
        out[i:i + len(one)] += one * (1.0 if k == 0 else 0.8)
    return 0.35 * out


def thunder(rng, dur=2.4) -> np.ndarray:
    t = T(dur)
    brown = np.cumsum(rng.standard_normal(len(t)))
    brown = hp(brown - np.mean(brown), 20)
    brown /= np.max(np.abs(brown)) + 1e-9
    rumble = lp(brown, 180) * env_exp(len(t), 0.9, 0.03)
    crack = hp(rng.standard_normal(len(t)), 900) * env_exp(len(t), 0.06, 0.001)
    return 0.9 * rumble / (np.max(np.abs(rumble)) + 1e-9) + 0.5 * crack


def rain(rng, dur=2.2) -> np.ndarray:
    t = T(dur)
    x = bp(rng.standard_normal(len(t)), 2500, 9000)
    drops = (rng.random(len(t)) > 0.9993) * rng.random(len(t))
    x += 3 * bp(drops, 1500, 6000)
    fade = np.minimum(1, t / 0.3) * np.minimum(1, (dur - t) / 0.8)
    return 0.25 * x * fade


def drip() -> np.ndarray:
    t = T(0.25)
    f = 900 + 1500 * (t / 0.25)
    return 0.35 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(len(t), 0.04)


def rumble(rng, dur=2.6) -> np.ndarray:
    t = T(dur)
    brown = np.cumsum(rng.standard_normal(len(t)))
    brown = lp(hp(brown - brown.mean(), 18), 140)
    brown /= np.max(np.abs(brown)) + 1e-9
    debris = bp((rng.random(len(t)) > 0.997) * rng.standard_normal(len(t)), 600, 4000) * 4
    return (brown * env_exp(len(t), 1.0, 0.01) + debris * env_exp(len(t), 0.6)) * 0.8


def brass_hit(rng) -> np.ndarray:
    """A triumphant F-major brass stab with a crash cymbal."""
    t = T(1.8)
    chord = sum(signal.sawtooth(2 * np.pi * note(m) * (1 + d) * t) for m in (53, 57, 60, 65, 69)
                for d in (-0.004, 0.0, 0.005))
    cutoff = 600 + 3500 * np.exp(-t / 0.25)
    y = np.zeros(len(t))
    zi = None
    for k in range(0, len(t), 512):                          # a sweeping low-pass, block by block
        sos = signal.butter(2, cutoff[k], btype="low", fs=SR, output="sos")
        if zi is None:
            zi = signal.sosfilt_zi(sos) * 0
        y[k:k + 512], zi = signal.sosfilt(sos, chord[k:k + 512], zi=zi)
    y = y * env_exp(len(t), 0.7, 0.01) / 15
    crash = hp(rng.standard_normal(len(t)), 5000) * env_exp(len(t), 0.6, 0.002) * 0.5
    return np.tanh(1.5 * y) * 0.8 + crash


def whoosh(rng, dur=0.6, f0=300, f1=4000, peak=0.7) -> np.ndarray:
    t = T(dur)
    noise = rng.standard_normal(len(t))
    f = f0 * (f1 / f0) ** (t / dur)
    out = np.zeros(len(t))
    zi = None
    for k in range(0, len(t), 256):
        fc = f[k]
        sos = signal.butter(2, [fc * 0.7, min(fc * 1.4, SR / 2 - 100)], btype="band", fs=SR, output="sos")
        if zi is None:
            zi = signal.sosfilt_zi(sos) * 0
        out[k:k + 256], zi = signal.sosfilt(sos, noise[k:k + 256], zi=zi)
    u = t / dur
    shape = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.5)
    return out * shape * 1.6


def heartbeat() -> np.ndarray:
    t = T(0.6)
    lub = np.sin(2 * np.pi * 55 * t) * env_exp(len(t), 0.06, 0.004)
    dub = np.zeros(len(t))
    i = int(0.22 * SR)
    dub[i:] = np.sin(2 * np.pi * 48 * t[: len(t) - i]) * env_exp(len(t) - i, 0.05, 0.004) * 0.7
    return np.tanh(2.2 * (lub + dub)) * 0.9


def riser(rng, dur: float) -> np.ndarray:
    """The charge-up: a rising saw and a noise swell with crackles, ending at full intensity."""
    t = T(dur)
    u = t / dur
    f = 70 * (14 ** (u ** 1.6))
    saw = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.5 * signal.sawtooth(2 * np.pi * np.cumsum(f * 1.5) / SR)
    saw = lp(saw, 2500) * 0.25
    noise = hp(rng.standard_normal(len(t)), 2000) * 0.25
    crackle = hp((rng.random(len(t)) > 1 - 0.0004 * (1 + 8 * u)) * rng.standard_normal(len(t)), 1500) * 2.5
    return (saw + noise * u + crackle * u) * (u ** 1.3)


def reverse_swell(rng, dur: float) -> np.ndarray:
    t = T(dur)
    return hp(rng.standard_normal(len(t)), 3000) * (t / dur) ** 3 * 0.6


def tape_stop(x: np.ndarray, dur: float) -> np.ndarray:
    """Slow a stereo buffer to a halt over `dur` s (read position decelerates to 0)."""
    n = int(dur * SR)
    v = np.linspace(1, 0, n) ** 1.3
    pos = np.cumsum(v)
    pos = pos[pos < len(x) - 1]
    i = pos.astype(int)
    fr = (pos - i)[:, None]
    y = x[i] * (1 - fr) + x[i + 1] * fr
    return y * np.linspace(1, 0.3, len(y))[:, None]


def pitch(x: np.ndarray, semis: float) -> np.ndarray:
    """Resample-pitch (slower and lower for negative semis), stereo."""
    r = 2 ** (semis / 12)
    n = int(len(x) / r)
    src = np.arange(n) * r
    i = np.minimum(src.astype(int), len(x) - 2)
    fr = (src - i)[:, None]
    return x[i] * (1 - fr) + x[i + 1] * fr


# ---------------------------------------------------------------- analysis helpers

def rms_db(x: np.ndarray, win=0.02) -> np.ndarray:
    m = x.mean(axis=1) if x.ndim == 2 else x
    w = int(win * SR)
    k = len(m) // w
    r = np.sqrt((m[: k * w].reshape(k, w) ** 2).mean(axis=1) + 1e-12)
    return 20 * np.log10(r)


def onset_s(x: np.ndarray, start=0.0, thr_db=-30.0, win=0.01) -> float:
    db = rms_db(x[int(start * SR):], win)
    idx = np.argmax(db > thr_db)
    return start + idx * win


def pick_impact(paths):
    """Score impacts on sub-bass weight and punch; best first."""
    scored = []
    for p in paths:
        x = decode(p).mean(axis=1)
        o = onset_s(np.stack([x, x], 1), 0, -30)
        seg = x[int(o * SR): int((o + 0.6) * SR)]
        sub = lp(seg, 120)
        score = 20 * np.log10(np.sqrt(np.mean(sub ** 2)) + 1e-9) + 0.5 * 20 * np.log10(np.max(np.abs(seg)) / (np.sqrt(np.mean(seg ** 2)) + 1e-9))
        scored.append((score, p, o))
    return sorted(scored, reverse=True)


def limiter(x: np.ndarray, ceil_db=-1.0, look=0.005, release=0.08) -> np.ndarray:
    ceil = 10 ** (ceil_db / 20)
    peak = np.max(np.abs(x), axis=1)
    la = int(look * SR)
    pk = maximum_filter1d(peak, size=2 * la + 1)
    g = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    a = np.exp(-1 / (release * SR))
    out = np.empty_like(g)
    cur = 1.0
    for i in range(len(g)):                                     # instant attack (lookahead), smooth release
        cur = g[i] if g[i] < cur else a * cur + (1 - a) * g[i]
        out[i] = cur
    y = x * np.concatenate([out[la:], np.full(la, out[-1])])[:, None]
    return np.clip(y, -ceil, ceil)


# ---------------------------------------------------------------- build

def build():
    rng = np.random.default_rng(20261208)
    narr = decode(RAW / "narr1.mp3")
    narr_db = rms_db(narr)

    # the laugh before "Bin Laden has now been located" starts somewhere after the long pause
    laugh = onset_s(narr, 31.75, -32.0)
    segs = dict(SEGMENTS)
    segs["orbit"] = (max(31.62, laugh - 0.06), SEGMENTS["orbit"][1])

    def seg_audio(a, b):
        x = narr[int(a * SR): int(b * SR)].copy()
        f = int(0.008 * SR)
        x[:f] *= np.linspace(0, 1, f)[:, None]
        x[-f:] *= np.linspace(1, 0, f)[:, None]
        return ffmpeg_filter(x, f"rubberband=tempo={TEMPO}:transients=crisp") if TEMPO != 1 else x

    # ---- timeline (output seconds)
    S = lambda name: segs[name]  # noqa: E731
    dur_of = lambda name: (S(name)[1] - S(name)[0]) / TEMPO  # noqa: E731
    place = {}
    t = 0.12
    place["hook"] = t; t += dur_of("hook")
    ev = {"vs": 0.0, "bell": t - 0.05}
    t += 0.45
    place["tape"] = t; t += dur_of("tape")
    place["plan"] = t; t += dur_of("plan")
    mountain_end = t
    ev["explosion"] = t + 0.05
    ev["iamhere"] = t + 0.75
    t += 2.0
    place["run"] = t; t += dur_of("run")
    place["slow"] = t; t += dur_of("slow")
    slow_end = t
    ev["ussof"] = t + 0.3
    ev["impact"] = t + 1.1
    ev["launch"] = t + 1.3
    ev["twinkle"] = t + 2.35
    t += 2.6
    place["orbit"] = t; t += dur_of("orbit")
    t += 0.15
    place["verdict"] = t; t += dur_of("verdict")
    total = t + 1.3
    ev["end"] = total

    def to_out(take_t):
        for name, (a, b) in segs.items():
            if a - 1e-6 <= take_t < b + 1e-6:
                return place[name] + (take_t - a) / TEMPO
        raise ValueError(take_t)

    caption_lines = []
    for ws in lines():
        caption_lines.append([[w, round(to_out(a), 3), round(to_out(b), 3)] for w, a, b in ws])
    word_t = {}                                                  # first occurrence of a few cue words
    for ln in caption_lines:
        for w, a, b in ln:
            word_t.setdefault(w.strip(".!?,").lower(), (a, b))
    ev["weather"] = word_t["weather"][0]
    ev["champion"] = word_t["champion"][0]
    ev["cave"] = word_t["cave"][0]
    ev["faster"] = word_t["faster"][0]
    ev["sound"] = word_t["sound"][0]
    ev["time"] = place["slow"]
    ev["winds"] = word_t["winds"][0]
    ev["smash"] = word_t["smash"][0]
    ev["second"] = word_t["second"][0]
    ev["orbit"] = word_t["orbit"][0]
    ev["verdict"] = word_t["verdict"][0]
    ev["wins"] = word_t["wins"][0]
    ev["close"] = word_t["close"][0]
    ev["mountain_end"] = mountain_end
    ev["slow_end"] = slow_end

    # ---- narration bus
    vox = Bus(total)
    for name, (a, b) in segs.items():
        vox.add(place[name], seg_audio(a, b))
    meter = pyloudnorm.Meter(SR)
    vox.x *= 10 ** ((-16.0 - meter.integrated_loudness(vox.x)) / 20)

    # ---- music bus: phonk beat in three runs, then the goofy cue
    mus = Bus(total)
    beat_starts = []

    def lay_beat(t0, t1, seed, gains, lowpass=None, rolls=False):
        d = t1 - t0
        st = beat_track(d + 1.5, seed, rolls=rolls)
        mix = (gains[0] * st["kick"] + gains[1] * st["snare"] + gains[2] * st["hats"] + gains[3] * st["bell"])
        if lowpass is not None:
            mix = lowpass(mix)
        full = stereo(mix)
        full[:, 0] += 0.15 * st["hats"]                         # hats a little wider
        x = full[: int(d * SR)].copy()
        fade = int(0.01 * SR)
        x[-fade:] *= np.linspace(1, 0, fade)[:, None]
        mus.add(t0, x, 0.5)
        k = 0
        while t0 + k * BEAT < t1 - 1e-6:
            beat_starts.append(round(t0 + k * BEAT, 4))
            k += 1
        return full[int(d * SR):]                               # what would have played next

    # intro: filtered, no snare, sweeping open until the bell
    def sweep_lp(x):
        n = len(x)
        out = np.zeros(n)
        zi = None
        for k in range(0, n, 512):
            fc = 250 * (40 ** (k / n))
            sos = signal.butter(2, min(fc, SR / 2 - 200), btype="low", fs=SR, output="sos")
            if zi is None:
                zi = signal.sosfilt_zi(sos) * 0
            out[k:k + 512], zi = signal.sosfilt(sos, x[k:k + 512], zi=zi)
        return out

    lay_beat(0.0, ev["bell"], 1, (1.0, 0.0, 0.5, 0.8), lowpass=sweep_lp)
    lay_beat(ev["bell"], mountain_end, 2, (1.0, 0.9, 0.8, 0.9))
    run_tail = lay_beat(place["run"], place["slow"], 3, (1.0, 0.9, 1.0, 0.9), rolls=True)
    # the chase beat carries on into the slow motion and grinds to a halt (tape stop)
    mus.add(place["slow"], tape_stop(run_tail, 0.75), 0.5)
    # slow motion bed: sub drone and heartbeats, then the charge
    drone_d = slow_end - place["slow"] + 1.1
    td = T(drone_d)
    drone = (np.sin(2 * np.pi * 43.65 * td) * 0.5 + lp(rng.standard_normal(len(td)), 300) * 0.08)
    drone *= np.minimum(1, td / 0.8) * np.minimum(1, (drone_d - td) / 0.05)
    mus.add(place["slow"] + 0.3, drone, 0.35)
    hb = heartbeat()
    hb_t = place["slow"] + 0.55
    heartbeats = []
    while hb_t < slow_end + 0.6:
        mus.add(hb_t, hb, 0.7)
        heartbeats.append(round(hb_t, 3))
        hb_t += 1.0 if hb_t < ev["winds"] else 0.62
    goofy = decode(RAW / "goofy2.mp3")
    g_len = total - (place["orbit"] - 0.1)
    goofy = goofy[: int(g_len * SR)]
    fo = int(1.2 * SR)
    goofy[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    mus.add(place["orbit"] - 0.1, goofy, 0.55)

    # ---- effects bus
    fx = Bus(total)
    impacts = pick_impact([RAW / f"impact{k}.mp3" for k in (1, 2, 3, 4)])
    best, second, third = impacts[0], impacts[1], impacts[2]
    imp = decode(best[1])[int(best[2] * SR):]
    vs = decode(second[1])[int(second[2] * SR): int((second[2] + 1.3) * SR)]
    vs[-int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))[:, None]
    fx.add(ev["vs"], vs, 0.8)
    zap_t = T(0.35)
    zap = np.tanh(3 * np.sin(2 * np.pi * (120 + 40 * np.sin(2 * np.pi * 30 * zap_t)) * zap_t)) * env_exp(len(zap_t), 0.12)
    fx.add(ev["vs"] + 0.02, hp(zap, 200) * 0.3)
    fx.add(ev["bell"], bell_ding(rng), 1.0)
    fx.add(ev["weather"] + 0.1, thunder(rng), 0.6)
    fx.add(ev["weather"] + 0.35, stereo(rain(rng), 0.0), 0.9)
    fx.add(ev["cave"] + 0.25, drip(), 0.8)
    expl = pitch(decode(third[1])[int(third[2] * SR):], -5)
    fx.add(ev["explosion"], expl, 0.9)
    fx.add(ev["explosion"], rumble(rng), 0.7)
    fx.add(ev["iamhere"], brass_hit(rng), 0.75)
    fx.add(ev["faster"] - 0.25, whoosh(rng, 0.55, 250, 5000, 0.8), 0.6, pan=-0.3)
    boom = decode(second[1])[int(second[2] * SR): int((second[2] + 0.9) * SR)]
    boom = np.stack([lp(boom[:, 0], 400), lp(boom[:, 1], 400)], 1)
    fx.add(ev["sound"], boom, 0.7)
    fx.add(ev["winds"], riser(rng, ev["impact"] - ev["winds"]), 0.55)
    fx.add(ev["ussof"], np.tanh(2 * kick808(note(29), 0.7, 4.0)), 0.6)
    fx.add(ev["ussof"] + 0.05, reverse_swell(rng, ev["impact"] - ev["ussof"] - 0.05), 0.8)
    fx.add(ev["impact"], imp, 1.0)
    fx.add(ev["impact"], kick808(note(29), 2.2, 3.0), 0.7)
    fx.add(ev["launch"], whoosh(rng, 1.1, 400, 7000, 0.3), 0.55)
    tw = decode(RAW / "twinkle1.mp3")
    tw_on = onset_s(tw, 0, -35)
    fx.add(ev["twinkle"], tw[int(tw_on * SR):], 0.7)
    fx.add(ev["close"] + 0.05, bell_ding(rng)[: int(0.9 * SR)], 0.5)

    # ---- duck music under the narration, then master
    v = np.abs(vox.x).mean(axis=1)
    envl = maximum_filter1d(v, int(0.03 * SR))
    a_att, a_rel = np.exp(-1 / (0.02 * SR)), np.exp(-1 / (0.3 * SR))
    sm = np.empty_like(envl)
    cur = 0.0
    for i in range(len(envl)):
        a = a_att if envl[i] > cur else a_rel
        cur = a * cur + (1 - a) * envl[i]
        sm[i] = cur
    duck = 10 ** (-7.0 * np.clip(sm / (np.percentile(sm[sm > 1e-4], 90) + 1e-9), 0, 1) / 20)
    music = mus.x * duck[:, None]
    mix = vox.x + music + fx.x * 0.9
    mix = np.stack([hp(mix[:, 0], 25), hp(mix[:, 1], 25)], 1)
    mix *= 10 ** ((-14.0 - meter.integrated_loudness(mix)) / 20)
    mix = limiter(mix, -1.0)

    write_wav(RAW / "soundtrack.wav", mix)
    write_wav(RAW / "stems" / "narration.wav", vox.x)
    write_wav(RAW / "stems" / "music.wav", music)
    write_wav(RAW / "stems" / "fx.wav", fx.x)
    timeline = {
        "duration": round(total, 3), "tempo": TEMPO, "bpm": BPM,
        "segments": {k: {"take": [round(segs[k][0], 3), round(segs[k][1], 3)], "at": round(place[k], 3),
                         "end": round(place[k] + dur_of(k), 3)} for k in segs},
        "events": {k: round(v, 3) for k, v in ev.items()},
        "beats": beat_starts,
        "heartbeats": heartbeats,
        "captions": caption_lines,
        "impacts": [[str(p.name), round(s, 2)] for s, p, _ in impacts],
    }
    (RAW / "timeline.json").write_text(json.dumps(timeline, indent=1))
    print(json.dumps({k: timeline[k] for k in ("duration", "segments", "events", "impacts")}, indent=1))
    print("loudness", round(meter.integrated_loudness(mix), 2), "LUFS; peak", round(20 * np.log10(np.max(np.abs(mix))), 2), "dBFS")


if __name__ == "__main__":
    sys.exit(build())
