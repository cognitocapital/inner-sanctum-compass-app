#!/usr/bin/env python3
"""Generate warm harmonic MP3 tones for Cold Exposure bench playback."""

from __future__ import annotations

import math
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
TONE_DIR = ROOT / "public" / "audio" / "cold-exposure" / "tones"
SAMPLE_RATE = 24000


def write_wav(path: Path, samples: np.ndarray) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(pcm.tobytes())


def encode_mp3(wav_path: Path, mp3_path: Path, bitrate: str = "64k") -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(wav_path),
            "-codec:a",
            "libmp3lame",
            "-b:a",
            bitrate,
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "1",
            str(mp3_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wav_path.unlink(missing_ok=True)


def fade(samples: np.ndarray, fade_in: float, fade_out: float) -> np.ndarray:
    n = len(samples)
    env = np.ones(n, dtype=np.float64)
    fi = min(n, int(fade_in * SAMPLE_RATE))
    fo = min(n, int(fade_out * SAMPLE_RATE))
    if fi > 0:
        env[:fi] *= np.linspace(0.0, 1.0, fi)
    if fo > 0:
        env[-fo:] *= np.linspace(1.0, 0.0, fo)
    return samples * env


def harmonic_tone(
    duration: float,
    freqs: list[tuple[float, float]],
    *,
    attack: float,
    release: float,
    peak: float,
) -> np.ndarray:
    t = np.arange(int(duration * SAMPLE_RATE), dtype=np.float64) / SAMPLE_RATE
    wave_out = np.zeros_like(t)
    for freq, amp in freqs:
        wave_out += amp * np.sin(2.0 * math.pi * freq * t)
    env = np.ones_like(t)
    a = max(1, int(attack * SAMPLE_RATE))
    r = max(1, int(release * SAMPLE_RATE))
    env[:a] = np.linspace(0.0, 1.0, a)
    env[-r:] *= np.linspace(1.0, 0.0, r)
    peak_abs = np.max(np.abs(wave_out)) or 1.0
    return (wave_out / peak_abs) * env * peak


def sweep_tone(duration: float, start_hz: float, end_hz: float, peak: float) -> np.ndarray:
    n = int(duration * SAMPLE_RATE)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    freqs = np.linspace(start_hz, end_hz, n)
    phase = 2.0 * math.pi * np.cumsum(freqs) / SAMPLE_RATE
    fundamental = np.sin(phase)
    warmth = 0.28 * np.sin(2.0 * phase)
    air = 0.08 * np.sin(3.0 * phase)
    body = fundamental + warmth + air
    swell = np.sin(np.linspace(0.0, math.pi, n)) ** 1.15
    peak_abs = np.max(np.abs(body)) or 1.0
    return (body / peak_abs) * swell * peak


def singing_bowl(duration: float = 2.8, peak: float = 0.22) -> np.ndarray:
    t = np.arange(int(duration * SAMPLE_RATE), dtype=np.float64) / SAMPLE_RATE
    partials = [
        (196.00, 1.00, 1.8),
        (392.00, 0.42, 2.4),
        (587.33, 0.22, 3.1),
        (784.00, 0.10, 4.0),
        (203.50, 0.18, 2.0),
    ]
    wave_out = np.zeros_like(t)
    for freq, amp, decay in partials:
        wave_out += amp * np.sin(2.0 * math.pi * freq * t) * np.exp(-decay * t)
    strike = np.exp(-t * 18.0) * 0.12 * np.sin(2.0 * math.pi * 980.0 * t)
    wave_out += strike
    wave_out = fade(wave_out, 0.01, 0.35)
    peak_abs = np.max(np.abs(wave_out)) or 1.0
    return (wave_out / peak_abs) * peak


def keep_alive(duration: float = 2.0) -> np.ndarray:
    t = np.arange(int(duration * SAMPLE_RATE), dtype=np.float64) / SAMPLE_RATE
    # Near-silent but valid looping audio so iOS keeps the HTML audio session alive.
    tone = 0.004 * np.sin(2.0 * math.pi * 174.61 * t)
    tone += 0.002 * np.sin(2.0 * math.pi * 220.00 * t)
    return fade(tone, 0.05, 0.05)


def ambient_drone(duration: float = 12.0, peak: float = 0.10) -> np.ndarray:
    t = np.arange(int(duration * SAMPLE_RATE), dtype=np.float64) / SAMPLE_RATE
    layers = [
        (110.00, 0.55, 0.07),
        (164.81, 0.32, 0.05),
        (220.00, 0.22, 0.04),
        (329.63, 0.08, 0.03),
    ]
    wave_out = np.zeros_like(t)
    for freq, amp, lfo in layers:
        mod = 0.82 + 0.18 * np.sin(2.0 * math.pi * lfo * t)
        wave_out += amp * mod * np.sin(2.0 * math.pi * freq * t)
    # Crossfade the loop ends so the sanctuary bed stays seamless.
    fade_n = int(0.8 * SAMPLE_RATE)
    head = wave_out[:fade_n].copy()
    tail = wave_out[-fade_n:].copy()
    ramp = np.linspace(0.0, 1.0, fade_n)
    wave_out[:fade_n] = tail * (1.0 - ramp) + head * ramp
    wave_out[-fade_n:] = wave_out[:fade_n]
    peak_abs = np.max(np.abs(wave_out)) or 1.0
    return (wave_out / peak_abs) * peak


def emit(name: str, samples: np.ndarray, bitrate: str = "64k") -> None:
    TONE_DIR.mkdir(parents=True, exist_ok=True)
    wav_path = TONE_DIR / f"{name}.wav"
    mp3_path = TONE_DIR / f"{name}.mp3"
    write_wav(wav_path, samples)
    encode_mp3(wav_path, mp3_path, bitrate=bitrate)
    print(f"wrote {mp3_path.relative_to(ROOT)} ({mp3_path.stat().st_size} bytes)")


def main() -> None:
    emit("breath-inhale", sweep_tone(1.15, 196.0, 293.66, peak=0.16))
    emit("breath-exhale", sweep_tone(1.35, 293.66, 174.61, peak=0.15))
    emit("milestone-gong", singing_bowl())
    emit(
        "soft-chime",
        harmonic_tone(
            0.7,
            [(523.25, 0.7), (659.25, 0.35), (783.99, 0.12)],
            attack=0.02,
            release=0.45,
            peak=0.12,
        ),
    )
    emit(
        "finish-chime",
        harmonic_tone(
            1.05,
            [(392.00, 0.65), (523.25, 0.4), (659.25, 0.18)],
            attack=0.02,
            release=0.7,
            peak=0.14,
        ),
    )
    emit("keep-alive", keep_alive(), bitrate="48k")
    emit("ambient-sanctuary", ambient_drone(), bitrate="64k")


if __name__ == "__main__":
    main()
