type SpeakOptions = {
  enabled: boolean;
  rate?: number;
};

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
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
