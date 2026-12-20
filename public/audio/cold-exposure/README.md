# Cold Exposure voice and tone cues

Replace any `.mp3` in this folder with your own recording, keeping the exact same filename.
Keep the spoken meaning close to `manifest.json` so the breath-paced coach still matches the session.
The app loads `/audio/cold-exposure/<filename>` and falls back to speech or a Web Audio chime if a file is missing.

Tone files live in `tones/`. Replace those the same way if you want a different bowl, breath swell, or ambient bed.

## How to swap in your own voice

1. Record the line listed for that cue in `manifest.json`.
2. Export a 48 kHz stereo MP3 at 192 kbps (ideally mastered around -18 LUFS to match the audiobook).
3. Save it over the existing file, using the exact filename.
4. Leave `manifest.json` unchanged unless you also change the spoken script.

Studio Australian cues in this pack were produced with **Joseph V3** (soothing neutral Australian male) via Artlist ElevenLabs Multilingual v2 (`PRO_STUDIO`, speed `0.9`, stability `0.6`) and broadcast-mastered to **48 kHz stereo, 192 kbps, -18 LUFS** (`TP <= -1.5 dBTP`) to match the audiobook. Acoustic bowls, breath swells, and the warm ambient bed come from Artlist Lyria 3 studio instrumental recordings (zero synthetic sine waves).

## Voice cues

| File | When it plays | Script |
| --- | --- | --- |
| `stage1-intro.mp3` | Stage 1 start | Sit or lie somewhere safe and dry. Never do breathwork in or near water. Let's begin. |
| `stage1-rhythm.mp3` | First Stage 1 breath | Full breath in. Easy let go. Find a smooth rhythm. |
| `stage1-ten-left.mp3` | 10 Stage 1 breaths remain | Ten breaths left. Stay steady. |
| `stage1-five-left.mp3` | 5 Stage 1 breaths remain | Five breaths left. Keep it smooth. |
| `stage1-last-breath.mp3` | Final Stage 1 breath | Last breath. Deep in, and let it go comfortably. Hold on the exhale. |
| `stage1-retention-start.mp3` | Stage 1 retention begins | Relax your shoulders. Aim for one minute, then take minimum recovery breaths as needed to reach two minutes. |
| `stage1-one-minute.mp3` | 1:00 retention milestone | One minute reached. Well done. Take a calm recovery breath whenever you need, or stay relaxed. |
| `stage1-two-minutes.mp3` | 2:00 retention complete | Two minutes complete. Take one full recovery breath in, hold for fifteen seconds, then let it go. |
| `stage1-complete.mp3` | Stage 1 recovery screen | Stage one complete. Take a moment before stepping into the cold. |
| `start-delay.mp3` | Generic Stage 2 fallback | Put your phone down safely, step to the water, and take one steady breath. Cold starts in ten seconds. |
| `start-delay-shower.mp3` | Cold shower phone-down | Set your phone somewhere dry, turn the tap cold, and take one steady breath. Cold shower starts in ten seconds. |
| `start-delay-plunge.mp3` | Cold plunge phone-down | Set your phone somewhere dry, step to the tub, and take one steady breath. Cold plunge starts in ten seconds. |
| `countdown-321.mp3` | Last 3 seconds of phone-down | Three. Two. One. Into the cold. |
| `enter-cold.mp3` | Generic Stage 2 fallback | Meet the cold. Don't fight the gasp. Long, slow exhale out. |
| `enter-cold-shower.mp3` | First cold-shower breath | Step under the cold water. Don't fight the gasp. Drop your shoulders and let out a long, slow exhale. |
| `enter-cold-plunge.mp3` | First cold-plunge breath | Lower yourself smoothly into the cold. Don't fight the gasp. Long, slow exhale out. |
| `breath-in.mp3` | Breath Flow breath 2 inhale | Breathe in, slowly. |
| `breath-out.mp3` | Breath Flow breath 2 exhale | And let it all the way out. |
| `drop-shoulders.mp3` | Breath Flow breath 3 | Drop your shoulders away from your ears. Soften your jaw. Stay with the breath, not the water. |
| `find-flow.mp3` | Breath Flow breath 6 | Let the rhythm carry you. Slow breath in, longer breath out. You're in control. |
| `halfway.mp3` | Breath Flow halfway | Halfway there. Stay with the breath. Calm and steady. |
| `five-left.mp3` | Breath Flow five breaths left | Five breaths left. Stay relaxed and smooth. |
| `last-breath.mp3` | Breath Flow final breath | Last breath. Deep in, and slow all the way out. |
| `finish.mp3` | Breath Flow complete | Well done. Step out, dry off, and let your body warm up naturally. |

## Tone cues

| File | When it plays | Meaning |
| --- | --- | --- |
| `tones/breath-inhale.mp3` | Start of every inhale when Breath rhythm is on | Soft rising breath swell |
| `tones/breath-exhale.mp3` | Start of every exhale when Breath rhythm is on | Soft falling release |
| `tones/milestone-gong.mp3` | 1-minute retention, 2-minute completion, stage finish | Warm singing-bowl gong |
| `tones/soft-chime.mp3` | Light fallback marker | Gentle harmonic chime |
| `tones/finish-chime.mp3` | Timer-mode finish fallback | Closing chime |
| `tones/keep-alive.mp3` | Loops quietly during an active session | Near-silent keep-alive for iPhone lock-screen playback |
| `tones/ambient-sanctuary.mp3` | Optional Warm ambient toggle, default off | Low sanctuary drone |
