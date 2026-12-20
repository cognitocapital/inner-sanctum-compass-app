/**
 * Studio-produced guided audio for Breathing Exercise and Brain Compass Fog Day.
 *
 * Every clip is a mastered MP3 (48 kHz stereo, 192 kbps, about -18 LUFS) voiced by
 * Joseph V3 (Artlist, ElevenLabs Multilingual v2, Pro Studio). Browser speech is only a
 * fallback when an MP3 cannot play.
 */

export type BreathingPhase = "inhale" | "hold" | "exhale" | "pause";

export const BREATHING_AUDIO_BASE = "/audio/breathing";

export const BREATHING_PHASE_FILES: Record<BreathingPhase, string> = {
  inhale: "breathe-in.mp3",
  hold: "hold-gently.mp3",
  exhale: "breathe-out.mp3",
  pause: "rest.mp3",
};

export function breathingPhaseSrc(phase: BreathingPhase): string {
  return `${BREATHING_AUDIO_BASE}/${BREATHING_PHASE_FILES[phase]}`;
}

export const BRAIN_COMPASS_AUDIO_BASE = "/audio/brain-compass";

/** The 12 Fog Day regions that have a studio-voiced clip. */
export const BRAIN_COMPASS_STUDIO_REGION_IDS = [
  "dlpfc",
  "ofc",
  "acc",
  "insula",
  "amygdala",
  "hippocampus",
  "thalamus",
  "dmn",
  "vestibular",
  "cerebellum",
  "brainstem",
  "occipital",
] as const;

export type BrainCompassStudioRegionId = (typeof BRAIN_COMPASS_STUDIO_REGION_IDS)[number];

export function hasBrainCompassStudioClip(regionId: string): regionId is BrainCompassStudioRegionId {
  return (BRAIN_COMPASS_STUDIO_REGION_IDS as readonly string[]).includes(regionId);
}

export function brainCompassRegionSrc(regionId: string): string {
  return `${BRAIN_COMPASS_AUDIO_BASE}/${regionId}.mp3`;
}

export interface StudioAudioElement {
  src: string;
  preload: string;
  currentTime: number;
  muted: boolean;
  volume: number;
  onended: ((this: unknown, ev: Event) => unknown) | null;
  onerror: ((this: unknown, ev: Event | string) => unknown) | null;
  play(): Promise<void> | void;
  pause(): void;
  setAttribute?(name: string, value: string): void;
}

export type StudioAudioFactory = (src: string) => StudioAudioElement | null;

function defaultFactory(src: string): StudioAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  const audio = new Audio() as HTMLAudioElement & { playsInline?: boolean };
  audio.preload = "auto";
  audio.playsInline = true;
  audio.setAttribute("playsinline", "true");
  audio.setAttribute("webkit-playsinline", "true");
  audio.src = src;
  return audio as unknown as StudioAudioElement;
}

export interface StudioClipHandlers {
  onEnded?: () => void;
}

export interface StudioClipPlayer {
  /** Create and buffer elements so the first cue starts without a gap. */
  preload(srcs: string[]): void;
  /** Call inside a tap: primes each preloaded element so iOS lets it play later. */
  unlock(): void;
  /** Plays one clip, stopping any clip already playing. Resolves false if the MP3 cannot play. */
  play(src: string, handlers?: StudioClipHandlers): Promise<boolean>;
  stop(): void;
  isPlaying(): boolean;
}

function safeResult(result: Promise<void> | void): Promise<boolean> {
  if (!result || typeof (result as Promise<void>).then !== "function") return Promise.resolve(true);
  return (result as Promise<void>).then(() => true).catch(() => false);
}

export function createStudioClipPlayer(factory: StudioAudioFactory = defaultFactory): StudioClipPlayer {
  const elements = new Map<string, StudioAudioElement>();
  let current: StudioAudioElement | null = null;
  let token = 0;

  const get = (src: string): StudioAudioElement | null => {
    const existing = elements.get(src);
    if (existing) return existing;
    const created = factory(src);
    if (created) elements.set(src, created);
    return created;
  };

  const halt = (audio: StudioAudioElement | null) => {
    if (!audio) return;
    try {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.currentTime = 0;
    } catch {
      /* ignore */
    }
  };

  return {
    preload(srcs) {
      srcs.forEach((src) => get(src));
    },
    unlock() {
      elements.forEach((audio) => {
        if (audio === current) return;
        try {
          audio.muted = true;
          void safeResult(audio.play()).then(() => {
            if (audio === current) return;
            try {
              audio.pause();
              audio.currentTime = 0;
            } catch {
              /* ignore */
            }
            audio.muted = false;
          });
        } catch {
          audio.muted = false;
        }
      });
    },
    async play(src, handlers = {}) {
      token += 1;
      const mine = token;
      halt(current);
      current = null;
      const audio = get(src);
      if (!audio) return false;
      try {
        audio.muted = false;
        audio.volume = 1;
        audio.currentTime = 0;
      } catch {
        /* ignore */
      }
      audio.onended = () => {
        if (mine !== token) return;
        current = null;
        handlers.onEnded?.();
      };
      audio.onerror = () => {
        if (mine !== token) return;
        current = null;
      };
      current = audio;
      let ok = false;
      try {
        ok = await safeResult(audio.play());
      } catch {
        ok = false;
      }
      if (!ok && mine === token) {
        halt(audio);
        current = null;
      }
      return ok && mine === token;
    },
    stop() {
      token += 1;
      halt(current);
      current = null;
    },
    isPlaying() {
      return current !== null;
    },
  };
}

/** Browser speech fallback, used only when a studio MP3 fails to play. */
export function speakFallback(
  text: string,
  options: { rate?: number; onStart?: () => void; onEnd?: () => void } = {},
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = options.rate ?? 0.9;
    utter.pitch = 1;
    utter.lang = "en-AU";
    utter.onstart = () => options.onStart?.();
    utter.onend = () => options.onEnd?.();
    utter.onerror = () => options.onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function cancelFallbackSpeech(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}
