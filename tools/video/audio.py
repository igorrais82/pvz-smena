# -*- coding: utf-8 -*-
"""Музыка, звуковые эффекты и финальный микс серии."""
import json
import os
import subprocess
import sys

import numpy as np
from scipy.signal import lfilter

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BUILD = os.path.join(ROOT, "build", "video")
SR = 44100

TL = json.load(open(os.path.join(BUILD, "timeline.json"), encoding="utf-8"))
VO = json.load(open(os.path.join(BUILD, "vo.json"), encoding="utf-8"))
DUR = TL["duration"]
N = int(DUR * SR) + SR


def tt(n):
    return np.arange(n) / SR


def env_ad(n, a=0.01, d=0.2, curve=4.0):
    t = tt(n)
    at = np.clip(t / max(a, 1e-4), 0, 1)
    de = np.exp(-np.maximum(0, t - a) * curve / max(d, 1e-3))
    return at * de


def sine(f, n, ph=0.0):
    return np.sin(2 * np.pi * f * tt(n) + ph)


def saw(f, n):
    return 2 * ((f * tt(n)) % 1.0) - 1


def noise(n, seed=1):
    rng = np.random.default_rng(seed)
    return rng.standard_normal(n)


def _biquad(x, b, a):
    return lfilter(b, a, x)


def lp(x, f, q=0.7):
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    a = [1 + al, -2 * c, 1 - al]
    return _biquad(x, [v / a[0] for v in b], [1, a[1] / a[0], a[2] / a[0]])


def hp(x, f, q=0.7):
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    a = [1 + al, -2 * c, 1 - al]
    return _biquad(x, [v / a[0] for v in b], [1, a[1] / a[0], a[2] / a[0]])


def bp(x, f, q=1.0):
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    b = [al, 0, -al]
    a = [1 + al, -2 * c, 1 - al]
    return _biquad(x, [v / a[0] for v in b], [1, a[1] / a[0], a[2] / a[0]])


def place(buf, sig, start, gain=1.0):
    i = int(start * SR)
    if i < 0:
        sig = sig[-i:]
        i = 0
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i] * gain


# ---------------- звуки ----------------
def sfx_boom():
    n = int(1.4 * SR)
    t = tt(n)
    f = 28 + 44 * np.exp(-t * 3.2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 1.9)
    s += 0.35 * lp(noise(n, 3), 260) * np.exp(-t * 7)
    return s * 0.95


def sfx_hit():
    n = int(0.5 * SR)
    t = tt(n)
    f = 40 + 90 * np.exp(-t * 14)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9) * 0.8


def sfx_knock():
    n = int(0.6 * SR)
    out = np.zeros(n)
    for k in range(2):
        m = int(0.12 * SR)
        s = bp(noise(m, 10 + k), 210, 1.2) * env_ad(m, 0.002, 0.09, 10)
        place(out, s, 0.02 + k * 0.13, 0.9)
    return out


def sfx_tick(dur=1.6):
    n = int(dur * SR)
    out = np.zeros(n)
    k = 0.0
    while k < dur - 0.05:
        m = int(0.06 * SR)
        s = hp(noise(m, 40 + int(k * 10)), 2600) * env_ad(m, 0.001, 0.03, 20)
        s += sine(2200, m) * env_ad(m, 0.001, 0.02, 30) * 0.3
        place(out, s, k, 0.5)
        k += 0.5
    return out


def sfx_meow():
    n = int(0.75 * SR)
    t = tt(n)
    f = 430 + 260 * np.sin(np.pi * np.clip(t / 0.75, 0, 1)) + 18 * np.sin(2 * np.pi * 7 * t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = 0.7 * np.sin(ph) + 0.3 * np.sin(2 * ph)
    s = bp(s, 950, 1.6) + 0.4 * bp(s, 1900, 2.2)
    return s * np.minimum(1, t / 0.06) * np.exp(-np.maximum(0, t - 0.42) * 6) * 0.55


def sfx_switch():
    n = int(0.5 * SR)
    out = np.zeros(n)
    s = hp(noise(int(0.03 * SR), 7), 1500) * env_ad(int(0.03 * SR), 0.001, 0.02, 30)
    place(out, s, 0.0, 1.0)
    hum = sine(100, int(0.4 * SR)) * 0.08 * env_ad(int(0.4 * SR), 0.02, 0.3, 3)
    place(out, hum, 0.03, 1.0)
    return out


def sfx_lamp():
    n = int(0.9 * SR)
    hum = (sine(100, n) * 0.5 + sine(200, n) * 0.2) * env_ad(n, 0.05, 0.8, 2.5)
    hum += hp(noise(n, 8), 4000) * 0.04 * env_ad(n, 0.05, 0.6, 3)
    return hum * 0.35


def sfx_beep():
    n = int(0.35 * SR)
    out = np.zeros(n)
    for i, f in enumerate([2100, 2600]):
        m = int(0.09 * SR)
        place(out, np.sign(sine(f, m)) * env_ad(m, 0.002, 0.05, 12) * 0.25, i * 0.09)
    return out


def sfx_scanfail():
    n = int(0.35 * SR)
    t = tt(n)
    f = 300 - 120 * t / 0.35
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sign(np.sin(ph)) * np.exp(-t * 5) * 0.3


def sfx_key():
    n = int(0.12 * SR)
    return np.sign(sine(1500, n)) * env_ad(n, 0.001, 0.04, 20) * 0.2


def sfx_ui():
    n = int(0.25 * SR)
    return (sine(660, n) * 0.6 + sine(990, n) * 0.4) * env_ad(n, 0.004, 0.14, 6) * 0.3


def sfx_cash():
    n = int(0.5 * SR)
    out = np.zeros(n)
    place(out, sine(1040, int(0.2 * SR)) * env_ad(int(0.2 * SR), 0.002, 0.12, 8) * 0.4, 0.0)
    place(out, hp(noise(int(0.18 * SR), 12), 2500) * env_ad(int(0.18 * SR), 0.002, 0.1, 9) * 0.25, 0.05)
    return out


def sfx_paper():
    n = int(0.6 * SR)
    s = bp(noise(n, 15), 2400, 0.6)
    mod = 0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 9 * tt(n)))
    return s * mod * env_ad(n, 0.01, 0.3, 4) * 0.35


def sfx_steps():
    n = int(1.1 * SR)
    out = np.zeros(n)
    for i in range(3):
        m = int(0.09 * SR)
        place(out, lp(noise(m, 20 + i), 600) * env_ad(m, 0.002, 0.07, 12) * 0.5, 0.05 + i * 0.32)
    return out


def sfx_crowd(dur=2.2):
    n = int(dur * SR)
    s = bp(noise(n, 30), 520, 0.7) + 0.6 * bp(noise(n, 31), 1100, 1.2)
    mod = 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 2.7 * tt(n))) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * tt(n) + 1))
    return s * mod * env_ad(n, 0.2, dur * 0.8, 1.5) * 0.18


def sfx_wind(dur=2.0):
    n = int(dur * SR)
    s = lp(noise(n, 35), 500)
    return s * (0.4 + 0.6 * np.sin(np.pi * tt(n) / dur)) * env_ad(n, 0.3, dur * 0.7, 1.5) * 0.35


def sfx_whisper(dur=1.6):
    n = int(dur * SR)
    s = bp(noise(n, 45), 1800, 1.4) + 0.5 * bp(noise(n, 46), 3200, 2.0)
    syll = np.abs(np.sin(2 * np.pi * 3.1 * tt(n))) ** 3
    return s * syll * env_ad(n, 0.15, dur * 0.7, 2) * 0.22


def sfx_lock():
    n = int(0.9 * SR)
    out = np.zeros(n)
    for i, f in enumerate([1400, 2100]):
        m = int(0.25 * SR)
        place(out, np.sign(sine(f, m)) * env_ad(m, 0.001, 0.12, 9) * 0.12, 0.02 + i * 0.05)
    place(out, hp(noise(int(0.05 * SR), 50), 2500) * env_ad(int(0.05 * SR), 0.001, 0.03, 20) * 0.6, 0.07)
    return out


def sfx_heart():
    n = int(1.1 * SR)
    out = np.zeros(n)
    for i in range(2):
        m = int(0.35 * SR)
        t = tt(m)
        ph = 2 * np.pi * np.cumsum(52 - 14 * t) / SR
        place(out, np.sin(ph) * np.exp(-t * 10) * 0.7, i * 0.34)
    return out


def sfx_box():
    n = int(0.4 * SR)
    s = lp(noise(n, 60), 420) * env_ad(n, 0.002, 0.12, 10)
    s += sine(120, n) * env_ad(n, 0.002, 0.1, 12) * 0.3
    return s * 0.5


def sfx_smash():
    n = int(1.1 * SR)
    s = hp(noise(n, 70), 900) * env_ad(n, 0.002, 0.5, 6)
    s += lp(noise(n, 71), 300) * env_ad(n, 0.002, 0.35, 8) * 0.8
    s += sfx_boom()[:n] * 0.5
    return s * 0.55


def sfx_cup():
    n = int(0.6 * SR)
    s = sine(1800, n) * env_ad(n, 0.001, 0.18, 10)
    s += sine(2600, n) * env_ad(n, 0.001, 0.1, 12) * 0.5
    return s * 0.18


def sfx_tape():
    n = int(0.5 * SR)
    return hp(noise(n, 80), 1800) * env_ad(n, 0.01, 0.28, 6) * 0.35


def sfx_clock(dur=1.4):
    n = int(dur * SR)
    out = np.zeros(n)
    for k in range(int(dur / 0.5)):
        m = int(0.05 * SR)
        place(out, hp(noise(m, 90 + k), 3000) * env_ad(m, 0.001, 0.02, 25) * 0.3, k * 0.5)
    return out


def sfx_drone(dur=2.0):
    n = int(dur * SR)
    s = sine(48, n) * 0.6 + sine(72, n) * 0.25
    return s * env_ad(n, 0.5, dur * 0.5, 1.2) * 0.35


SFX = {
    "boom": sfx_boom, "hit": sfx_hit, "knock": sfx_knock, "knock2": sfx_knock,
    "tick": sfx_tick, "meow": sfx_meow, "switch": sfx_switch, "lamp": sfx_lamp,
    "beep": sfx_beep, "scanFail": sfx_scanfail, "key": sfx_key, "ui": sfx_ui,
    "cash": sfx_cash, "paper": sfx_paper, "steps": sfx_steps, "crowd": sfx_crowd,
    "wind": sfx_wind, "whisper": sfx_whisper, "lock": sfx_lock, "heart": sfx_heart,
    "box": sfx_box, "smash": sfx_smash, "cup": sfx_cup, "tape": sfx_tape,
    "clock": sfx_clock, "drone": sfx_drone, "warm": None
}


# ---------------- музыка ----------------
def music_bed():
    t = tt(N)
    out = np.zeros(N)

    # низкий дрон
    lfo = 0.65 + 0.35 * np.sin(2 * np.pi * 0.055 * t)
    out += 0.085 * np.sin(2 * np.pi * 55 * t) * lfo
    out += 0.05 * np.sin(2 * np.pi * 82.41 * t + 0.4) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.031 * t + 1))
    out += 0.035 * np.sin(2 * np.pi * 110 * t + 1.2) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.043 * t))
    out += 0.02 * np.sin(2 * np.pi * 164.8 * t + 2.1)

    # воздух
    air = lp(noise(N, 100), 240)
    out += air * (0.05 + 0.02 * np.sin(2 * np.pi * 0.02 * t)) * 0.5

    # пульс после начала правил
    t_start = TL["lead"] + 6
    beat = 1.85
    k = t_start
    while k < TL["duration"] - 3:
        m = int(0.5 * SR)
        tt2 = tt(m)
        ph = 2 * np.pi * np.cumsum(30 + 40 * np.exp(-tt2 * 20)) / SR
        s = np.sin(ph) * np.exp(-tt2 * 7)
        gain = 0.10 + 0.10 * min(1, (k - t_start) / 40)
        place(out, s, k, gain)
        k += beat

    # нарастание к финалу
    last = next((l for l in TL["lines"] if l["id"] == "last"), None)
    if last:
        rs = max(0, last["start"] - 7)
        n = int((last["start"] - rs) * SR)
        if n > SR:
            tt2 = tt(n)
            r = bp(noise(n, 111), 300, 0.8)
            # поднимаем фильтр грубо: смешиваем два слоя
            r2 = bp(noise(n, 112), 1400, 1.2)
            mix = r * (1 - tt2 / tt2[-1]) + r2 * (tt2 / tt2[-1])
            i0 = int(rs * SR)
            i1 = min(N, i0 + n)
            out[i0:i1] += mix[: i1 - i0] * (tt2[: i1 - i0] / tt2[-1]) ** 2 * 0.11

    # тёплая концовка
    card = next((l for l in TL["lines"] if l["id"] == "card"), None)
    if card:
        cs = max(0, int((card["start"] - 0.6) * SR))
        cs = min(cs, N - int(0.5 * SR))
        n = max(0, N - cs)
        tt2 = tt(n)
        warm = np.zeros(n)
        chords = [
            ([220.0, 261.6, 329.6], 0.0),
            ([174.6, 220.0, 261.6], 2.2),
            ([196.0, 246.9, 293.7], 4.4),
            ([220.0, 277.2, 329.6], 6.6),
        ]
        for freqs, off in chords:
            m = int(2.6 * SR)
            env = np.minimum(1, tt(m) / 0.25) * np.exp(-np.maximum(0, tt(m) - 1.6) * 1.6)
            i0 = int(off * SR)
            if i0 >= n:
                continue
            i1 = min(n, i0 + m)
            seg = sum(np.sin(2 * np.pi * f * tt(m)) + 0.25 * np.sin(2 * np.pi * f * 2 * tt(m)) for f in freqs)
            warm[i0:i1] += (seg * env * 0.05)[: i1 - i0]
        warm += lp(noise(n, 120), 1400) * 0.012
        # винил
        crack = (np.random.default_rng(121).random(n) > 0.9993) * 0.25
        crack = lp(crack, 6000)
        warm += crack[:n]
        out[cs:] = out[cs:] * 0.25 + warm[: len(out) - cs]
    return out


def main():
    # ---------------- голос ----------------
    vo = np.zeros(N)
    for line in VO["lines"]:
        if not line.get("file"):
            continue
        p = os.path.join(ROOT, line["file"])
        if not os.path.exists(p):
            continue
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", p, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
            capture_output=True,
        ).stdout
        s = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
        # лёгкая обработка: убираем низ, чуть поджимаем
        s = hp(s, 85)
        s = np.tanh(s * 1.25) * 0.9
        place(vo, s, line["start"] + TL["lead"], 1.0)

    # ---------------- эффекты ----------------
    fx = np.zeros(N)
    for sh in TL["shots"]:
        for name in sh.get("sfx", []):
            fn = SFX.get(name)
            if not fn:
                continue
            sig = fn()
            place(fx, sig, sh["t0"] + 0.03, 0.8)

    # ---------------- музыка ----------------
    mus = music_bed()

    # приглушение музыки под голосом
    act = np.abs(vo)
    win = int(0.18 * SR)
    c = np.cumsum(np.insert(act, 0, 0))
    ma = (c[win:] - c[:-win]) / win
    act = np.concatenate([np.zeros(win // 2), ma, np.zeros(len(act) - len(ma) - win // 2)])
    act = np.clip(act * 12, 0, 1)
    mus *= (1 - 0.72 * act)

    # тишина перед котом
    cat = next((l for l in TL["lines"] if l["id"] == "cat"), None)
    if cat:
        cs = max(0, int((cat["start"] - 0.45) * SR))
        ce = min(N, int((cat["end"] + 0.55) * SR))
        ramp = np.ones(N)
        fade = int(0.35 * SR)
        if cs - fade > 0:
            ramp[cs - fade:cs] = np.linspace(1, 0.06, fade)
        ramp[cs:ce] = 0.06
        if ce + fade < N:
            ramp[ce:ce + fade] = np.linspace(0.06, 1, fade)
        mus *= ramp

    # ---------------- микс ----------------
    mix = vo * 1.0 + mus * 0.55 + fx * 0.55
    # мягкий лимитер
    mix = np.tanh(mix * 1.1)
    peak = np.max(np.abs(mix)) or 1
    mix = mix / peak * 0.95

    # стерео: голос по центру, музыка чуть шире
    delay = int(0.011 * SR)
    left = mix.copy()
    right = mix.copy()
    right[delay:] = right[delay:] * 0.98 + mix[:-delay] * 0.02

    stereo = np.stack([left, right], axis=1)
    pcm = (stereo * 32767).astype(np.int16)
    dst = os.path.join(BUILD, "mix.wav")
    import wave
    with wave.open(dst, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print("mix:", dst, "%.1fs" % (len(mix) / SR))

    # отдельно голос — для проверки
    vp = (vo / (np.max(np.abs(vo)) or 1) * 0.95 * 32767).astype(np.int16)
    with wave.open(os.path.join(BUILD, "vo-track.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(vp.tobytes())


if __name__ == "__main__":
    main()
