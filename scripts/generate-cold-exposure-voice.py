#!/usr/bin/env python3
"""Generate studio Australian Cold Exposure voice cues with edge-tts."""

from __future__ import annotations

import asyncio
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "audio" / "cold-exposure"
VOICE = "en-AU-WilliamNeural"
RATE = "-10%"
PITCH = "-2Hz"

CUES = {
    "stage1-intro.mp3": "Sit or lie somewhere safe and dry. Never do breathwork in or near water. Let's begin.",
    "stage1-rhythm.mp3": "Full breath in. Easy let go. Find a smooth rhythm.",
    "stage1-ten-left.mp3": "Ten breaths left. Stay steady.",
    "stage1-five-left.mp3": "Five breaths left. Keep it smooth.",
    "stage1-last-breath.mp3": "Last breath. Deep in, and let it go comfortably. Hold on the exhale.",
    "stage1-retention-start.mp3": "Relax your shoulders. Aim for one minute, then take minimum recovery breaths as needed to reach two minutes.",
    "stage1-one-minute.mp3": "One minute reached. Well done. Take a calm recovery breath whenever you need, or stay relaxed.",
    "stage1-two-minutes.mp3": "Two minutes complete. Take one full recovery breath in, hold for fifteen seconds, then let it go.",
    "stage1-complete.mp3": "Stage one complete. Take a moment before stepping into the cold.",
    "start-delay-shower.mp3": "Set your phone somewhere dry, turn the tap cold, and take one steady breath. Cold shower starts in ten seconds.",
    "enter-cold-shower.mp3": "Step under the cold water. Don't fight the gasp. Drop your shoulders and let out a long, slow exhale.",
    "start-delay-plunge.mp3": "Set your phone somewhere dry, step to the tub, and take one steady breath. Cold plunge starts in ten seconds.",
    "enter-cold-plunge.mp3": "Lower yourself smoothly into the cold. Don't fight the gasp. Long, slow exhale out.",
}


async def synthesize(filename: str, text: str) -> None:
    target = OUT_DIR / filename
    communicate = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
    await communicate.save(str(target))
    print(f"wrote {target.relative_to(ROOT)} ({target.stat().st_size} bytes)")


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for filename, text in CUES.items():
        await synthesize(filename, text)


if __name__ == "__main__":
    asyncio.run(main())
