import {
  COLD_VOICE_CUE_FILES,
  COLD_VOICE_CUE_SCRIPTS,
  type ColdVoiceCueKey,
} from "./protocol";

type SpeakOptions = {
  enabled: boolean;
  rate?: number;
};

let audioContext: AudioContext | null = null;
let currentCueAudio: HTMLAudioElement | null = null;
const cuePlayers = new Map<ColdVoiceCueKey, HTMLAudioElement>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

function cueSrc(key: ColdVoiceCueKey): string {
  return `/audio/cold-exposure/${COLD_VOICE_CUE_FILES[key]}`;
}

function getCuePlayer(key: ColdVoiceCueKey): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  const existing = cuePlayers.get(key);
  if (existing) return existing;
  const audio = new Audio(cueSrc(key));
  audio.preload = "auto";
  cuePlayers.set(key, audio);
  return audio;
}

export function speakCue(text: string, options: SpeakOptions): void {
  if (!options.enabled) return;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = options.rate ?? 0.92;
    utterance.pitch = 1;
    utterance.lang = "en-AU";
    window.speechSynthesis.speak(utterance);
  } catch {
    /* graceful fallback: visual cue still shows */
  }
}

export function stopSpeech(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export function stopColdCueAudio(): void {
  if (currentCueAudio) {
    try {
      currentCueAudio.pause();
      currentCueAudio.currentTime = 0;
    } catch {
      /* ignore */
    }
    currentCueAudio = null;
  }
}

export function pauseColdCueAudio(): void {
  if (!currentCueAudio) return;
  try {
    currentCueAudio.pause();
  } catch {
    /* ignore */
  }
}

export function resumeColdCueAudio(): void {
  if (!currentCueAudio) return;
  try {
    void currentCueAudio.play();
  } catch {
    /* ignore */
  }
}

export function playChime(enabled: boolean, kind: "soft" | "finish" = "soft"): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(kind === "finish" ? 523.25 : 659.25, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(kind === "finish" ? 0.08 : 0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "finish" ? 0.9 : 0.55));
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + (kind === "finish" ? 0.95 : 0.6));
  } catch {
    /* no external audio files needed; fail quietly */
  }
}

/** Call synchronously inside the Start tap so iOS Safari can play later cues. */
export function unlockColdAudio(): void {
  if (typeof window === "undefined") return;

  try {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    }
  } catch {
    /* AudioContext may be unavailable */
  }

  try {
    (Object.keys(COLD_VOICE_CUE_FILES) as ColdVoiceCueKey[]).forEach((key) => {
      const player = getCuePlayer(key);
      player?.load();
    });
    const primer = getCuePlayer("breath-in");
    if (primer) {
      primer.muted = true;
      const playPromise = primer.play();
      if (playPromise) {
        void playPromise
          .then(() => {
            primer.pause();
            primer.currentTime = 0;
            primer.muted = false;
          })
          .catch(() => {
            primer.muted = false;
          });
      } else {
        primer.muted = false;
      }
    }
  } catch {
    /* HTMLAudio may be blocked; later playback falls back */
  }
}

export async function playColdVoiceCue(
  key: ColdVoiceCueKey,
  options: { voiceEnabled: boolean; chimesEnabled?: boolean },
): Promise<boolean> {
  if (!options.voiceEnabled) return false;
  const script = COLD_VOICE_CUE_SCRIPTS[key];

  try {
    stopSpeech();
    stopColdCueAudio();
    const player = getCuePlayer(key);
    if (!player) throw new Error("audio unavailable");
    player.muted = false;
    player.currentTime = 0;
    currentCueAudio = player;
    await player.play();
    return true;
  } catch {
    currentCueAudio = null;
    speakCue(script, { enabled: true });
    playChime(Boolean(options.chimesEnabled), "soft");
    return false;
  }
}
