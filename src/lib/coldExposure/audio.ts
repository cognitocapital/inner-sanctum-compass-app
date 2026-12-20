import {
  COLD_MEDIA_PHASE_LABELS,
  COLD_MEDIA_SESSION_TITLE,
  COLD_TONE_FILES,
  COLD_VOICE_CUE_FILES,
  COLD_VOICE_CUE_SCRIPTS,
  coldToneSrc,
  coldVoiceCueSrc,
  resolveColdVoiceCue,
  type ColdMediaPhase,
  type ColdMode,
  type ColdToneKey,
  type ColdVoiceCueKey,
} from "./protocol";

type SpeakOptions = {
  enabled: boolean;
  rate?: number;
};

type AudioLike = HTMLAudioElement & { playsInline?: boolean };

type MediaSessionHandlers = {
  onPlay?: () => void;
  onPause?: () => void;
  onStop?: () => void;
};

let audioContext: AudioContext | null = null;
let currentCueAudio: AudioLike | null = null;
let keepAliveAudio: AudioLike | null = null;
let ambientAudio: AudioLike | null = null;
let sessionPaused = false;
const cuePlayers = new Map<string, AudioLike>();
const tonePlayers = new Map<ColdToneKey, AudioLike>();

function canUseDom(): boolean {
  return typeof window !== "undefined";
}

function getAudioContext(): AudioContext | null {
  if (!canUseDom()) return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

function prepareAudioElement(audio: AudioLike, src: string): AudioLike {
  audio.preload = "auto";
  audio.playsInline = true;
  audio.setAttribute("playsinline", "true");
  audio.setAttribute("webkit-playsinline", "true");
  if (audio.src !== src && !audio.src.endsWith(src)) {
    audio.src = src;
  }
  return audio;
}

function createPlayer(src: string): AudioLike | null {
  if (!canUseDom() || typeof Audio === "undefined") return null;
  const audio = new Audio() as AudioLike;
  return prepareAudioElement(audio, src);
}

function getCuePlayer(key: ColdVoiceCueKey): AudioLike | null {
  const src = coldVoiceCueSrc(key);
  const existing = cuePlayers.get(src);
  if (existing) return existing;
  const audio = createPlayer(src);
  if (!audio) return null;
  cuePlayers.set(src, audio);
  return audio;
}

function getTonePlayer(key: ColdToneKey): AudioLike | null {
  const existing = tonePlayers.get(key);
  if (existing) return existing;
  const audio = createPlayer(coldToneSrc(key));
  if (!audio) return null;
  tonePlayers.set(key, audio);
  return audio;
}

function safePlay(audio: AudioLike | null): Promise<boolean> {
  if (!audio) return Promise.resolve(false);
  try {
    const playPromise = audio.play();
    if (!playPromise) return Promise.resolve(true);
    return playPromise.then(() => true).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

function safePause(audio: AudioLike | null, reset = false): void {
  if (!audio) return;
  try {
    audio.pause();
    if (reset) audio.currentTime = 0;
  } catch {
    /* ignore */
  }
}

export function speakCue(text: string, options: SpeakOptions): void {
  if (!options.enabled) return;
  if (!canUseDom() || !("speechSynthesis" in window)) return;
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
  if (!canUseDom() || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export function stopColdCueAudio(): void {
  if (currentCueAudio) {
    safePause(currentCueAudio, true);
    currentCueAudio = null;
  }
}

export function pauseColdCueAudio(): void {
  sessionPaused = true;
  safePause(currentCueAudio);
  tonePlayers.forEach((player) => safePause(player));
  safePause(ambientAudio);
  stopKeepAlive();
}

export function resumeColdCueAudio(): void {
  sessionPaused = false;
  if (currentCueAudio) {
    void safePlay(currentCueAudio);
  }
  if (ambientAudio && ambientAudio.loop) {
    void safePlay(ambientAudio);
  }
}

function playWebAudioChime(kind: "soft" | "finish" = "soft"): void {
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
    /* fail quietly */
  }
}

export async function playTone(
  key: ColdToneKey,
  options: { enabled?: boolean; volume?: number } = {},
): Promise<boolean> {
  if (options.enabled === false || sessionPaused) return false;
  const player = getTonePlayer(key);
  if (!player) return false;
  try {
    player.loop = false;
    player.muted = false;
    player.volume = options.volume ?? 0.85;
    player.currentTime = 0;
    const played = await safePlay(player);
    return played;
  } catch {
    return false;
  }
}

export function playChime(enabled: boolean, kind: "soft" | "finish" = "soft"): void {
  if (!enabled) return;
  const tone: ColdToneKey = kind === "finish" ? "finish-chime" : "soft-chime";
  void playTone(tone, { volume: kind === "finish" ? 0.7 : 0.55 }).then((played) => {
    if (!played) playWebAudioChime(kind);
  });
}

export function playBreathRhythmTone(
  phase: "inhale" | "exhale",
  options: { enabled: boolean; ducked?: boolean },
): void {
  if (!options.enabled) return;
  const key: ColdToneKey = phase === "inhale" ? "breath-inhale" : "breath-exhale";
  // Studio breath swells ring longer than a fast breath; release the opposite swell so they never stack.
  const opposite = tonePlayers.get(phase === "inhale" ? "breath-exhale" : "breath-inhale");
  if (opposite) safePause(opposite, true);
  void playTone(key, { volume: options.ducked ? 0.28 : 0.72 }).then((played) => {
    if (!played) playWebAudioChime("soft");
  });
}

export function playMilestoneGong(enabled: boolean): void {
  if (!enabled) return;
  void playTone("milestone-gong", { volume: 0.62 }).then((played) => {
    if (!played) playWebAudioChime("finish");
  });
}

export function startKeepAlive(): void {
  if (!canUseDom() || sessionPaused) return;
  const player = keepAliveAudio ?? getTonePlayer("keep-alive");
  if (!player) return;
  keepAliveAudio = player;
  try {
    player.loop = true;
    player.muted = false;
    player.volume = 0.02;
    void safePlay(player);
  } catch {
    /* keep-alive is best-effort */
  }
}

export function stopKeepAlive(): void {
  if (!keepAliveAudio) return;
  safePause(keepAliveAudio, true);
}

export function startAmbient(enabled: boolean): void {
  if (!enabled || !canUseDom() || sessionPaused) {
    stopAmbient();
    return;
  }
  const player = ambientAudio ?? getTonePlayer("ambient-sanctuary");
  if (!player) return;
  ambientAudio = player;
  try {
    player.loop = true;
    player.muted = false;
    player.volume = 0.12;
    void safePlay(player);
  } catch {
    /* ambient is optional */
  }
}

export function stopAmbient(): void {
  if (!ambientAudio) return;
  safePause(ambientAudio, true);
}

export function stopColdSessionBed(): void {
  stopKeepAlive();
  stopAmbient();
}

export function stopColdSessionAudio(): void {
  stopSpeech();
  stopColdCueAudio();
  stopColdSessionBed();
  tonePlayers.forEach((player) => safePause(player, true));
  sessionPaused = false;
  clearColdMediaSession();
}

/** Call synchronously inside the Start tap so iOS Safari can play later cues. */
export function unlockColdAudio(): void {
  if (!canUseDom()) return;
  sessionPaused = false;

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
      getCuePlayer(key)?.load();
    });
    (Object.keys(COLD_TONE_FILES) as ColdToneKey[]).forEach((key) => {
      getTonePlayer(key)?.load();
    });

    startKeepAlive();
  } catch {
    /* HTMLAudio may be blocked; later playback falls back */
  }
}

export async function playColdVoiceCue(
  key: ColdVoiceCueKey,
  options: { voiceEnabled: boolean; chimesEnabled?: boolean; mode?: ColdMode },
): Promise<boolean> {
  if (!options.voiceEnabled) return false;
  const resolved = resolveColdVoiceCue(key, options.mode);
  const script = COLD_VOICE_CUE_SCRIPTS[resolved] ?? COLD_VOICE_CUE_SCRIPTS[key];

  try {
    stopSpeech();
    stopColdCueAudio();
    const player = getCuePlayer(resolved);
    if (!player) throw new Error("audio unavailable");
    player.muted = false;
    player.volume = 1;
    player.currentTime = 0;
    currentCueAudio = player;
    const played = await safePlay(player);
    if (!played) throw new Error("mp3 playback failed");
    return true;
  } catch {
    currentCueAudio = null;
    speakCue(script, { enabled: true });
    playChime(Boolean(options.chimesEnabled), "soft");
    return false;
  }
}

function mediaSessionAvailable(): boolean {
  return canUseDom() && typeof navigator !== "undefined" && "mediaSession" in navigator;
}

export function updateColdMediaSession(
  phase: ColdMediaPhase,
  handlers: MediaSessionHandlers = {},
  playbackState: MediaSessionPlaybackState = "playing",
): void {
  if (!mediaSessionAvailable()) return;
  try {
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({
      title: COLD_MEDIA_SESSION_TITLE,
      artist: COLD_MEDIA_PHASE_LABELS[phase],
      album: "What a Journey",
    });
    session.playbackState = playbackState;
    session.setActionHandler("play", handlers.onPlay ? () => handlers.onPlay?.() : null);
    session.setActionHandler("pause", handlers.onPause ? () => handlers.onPause?.() : null);
    session.setActionHandler("stop", handlers.onStop ? () => handlers.onStop?.() : null);
  } catch {
    /* Media Session is optional */
  }
}

export function setColdMediaPlaybackState(state: MediaSessionPlaybackState): void {
  if (!mediaSessionAvailable()) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    /* ignore */
  }
}

export function clearColdMediaSession(): void {
  if (!mediaSessionAvailable()) return;
  try {
    const session = navigator.mediaSession;
    session.metadata = null;
    session.playbackState = "none";
    session.setActionHandler("play", null);
    session.setActionHandler("pause", null);
    session.setActionHandler("stop", null);
  } catch {
    /* ignore */
  }
}

export function waitForCurrentCueEnd(timeoutMs = 12000): Promise<void> {
  const player = currentCueAudio;
  if (!player) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, Math.min(timeoutMs, 1800));
    });
  }
  if (player.ended) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      player.removeEventListener("ended", finish);
      player.removeEventListener("error", finish);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    player.addEventListener("ended", finish);
    player.addEventListener("error", finish);
  });
}

export function isColdAudioPaused(): boolean {
  return sessionPaused;
}
