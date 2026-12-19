/** Michael's Cold Exposure protocol: dry breath prep, 2-minute retention, guided cold. */

export const PAGE_TITLE = "Cold Exposure";
export const PAGE_SUBTITLE = "Deliberate cold exposure, built safely for recovery";

export const DEFAULT_BREATH_COUNT = 30;
export const BREATH_COUNT_PRESETS = [20, 30, 40] as const;
export const MIN_BREATH_COUNT = 10;
export const MAX_BREATH_COUNT = 50;

export type BreathPace = "slow" | "standard" | "fast";

export const PACE_TIMING: Record<BreathPace, { inhaleMs: number; exhaleMs: number; label: string }> = {
  slow: { inhaleMs: 4000, exhaleMs: 4000, label: "Slow" },
  standard: { inhaleMs: 2500, exhaleMs: 2500, label: "Standard" },
  fast: { inhaleMs: 1800, exhaleMs: 1800, label: "Fast" },
};

export const RETENTION_WINDOW_SECONDS = 120;
export const RETENTION_MILESTONE_SECONDS = 60;
export const FIVE_BREATHS_LEFT = 5;

export const COLD_START_DELAY_SECONDS = 10;

export type ColdMode = "shower" | "plunge";

export const COLD_DURATION_PRESETS = [
  { seconds: 15, label: "15s", hint: "First step" },
  { seconds: 30, label: "30s", hint: "Default" },
  { seconds: 45, label: "45s", hint: "A little longer" },
  { seconds: 60, label: "60s", hint: "One minute" },
  { seconds: 120, label: "2 min", hint: "Settled practice" },
  { seconds: 180, label: "3 min", hint: "Only if steady" },
] as const;

export const DEFAULT_COLD_DURATION_SECONDS = 30;
export const DEFAULT_COLD_MODE: ColdMode = "shower";

export const WIM_HOF_LINKS = {
  official: "https://www.wimhofmethod.com/",
  practice: "https://www.wimhofmethod.com/practice-the-method",
  youtube: "https://www.youtube.com/channel/UCxHTM1FYxeC4F7xDsBVltGg",
  faq: "https://www.wimhofmethod.com/faq",
} as const;

export const DEMO_VIDEO_SRC = "/videos/cold-exposure-demo.mp4";

export const DRY_ONLY_WARNING =
  "Breathwork and breath retention are always done dry, seated or lying down — never in or near water. This prevents shallow-water blackout. Never hold your breath once you enter the cold water.";

export const CHAPTER4_VERTIGO_REFLECTION =
  'Ch4: "The vertigo slowly subsides... learning to trust the process."';

export const COLD_CUES = [
  {
    from: 0,
    until: 15,
    text: "Meet the cold. Don't fight the gasp — long, slow exhale out.",
  },
  {
    from: 15,
    until: 45,
    text: "Drop your shoulders away from your ears. Unclench your jaw. Steady, relaxed breath.",
  },
  {
    from: 45,
    until: 90,
    text: "Notice the shock fading. You're in control — calm, even breathing.",
  },
  {
    from: 90,
    until: Number.POSITIVE_INFINITY,
    text: "Steady and grounded. Let the breath carry you to the finish.",
  },
] as const;

export const RETENTION_MILESTONE_CUE =
  "1 minute reached — great work. Hold calmly, or take minimum recovery breaths to reach 2 minutes";

export const RETENTION_COMPLETE_CUE =
  "2 minutes reached — take one deep recovery breath in, hold gently, and let go";

export const FIVE_BREATHS_CUE = "5 breaths left";

export const WARMUP_CUE =
  "Step out, dry off, and warm up naturally — light movement, no rushing into scalding water";

export const PHONE_DOWN_CUES = [
  "Put your phone down safely, step to the tap, take a steady breath.",
  "3",
  "2",
  "1",
  "Turn it cold",
] as const;

export function clampBreathCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BREATH_COUNT;
  return Math.min(MAX_BREATH_COUNT, Math.max(MIN_BREATH_COUNT, Math.round(value)));
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function coldCueForElapsed(elapsedSeconds: number): string {
  const elapsed = Math.max(0, elapsedSeconds);
  const match = COLD_CUES.find((cue) => elapsed >= cue.from && elapsed < cue.until);
  return match?.text ?? COLD_CUES[COLD_CUES.length - 1].text;
}

export function phoneDownCueForRemaining(remainingSeconds: number): string {
  if (remainingSeconds >= 8) return PHONE_DOWN_CUES[0];
  if (remainingSeconds === 3) return "3";
  if (remainingSeconds === 2) return "2";
  if (remainingSeconds === 1) return "1";
  if (remainingSeconds <= 0) return "Turn it cold";
  return `Put your phone down safely. ${remainingSeconds}`;
}

export type RetentionSession = {
  elapsedSeconds: number;
  recoveryBreaths: number;
  milestoneReached: boolean;
  completed: boolean;
  endedEarly: boolean;
};

export function createRetentionSession(): RetentionSession {
  return {
    elapsedSeconds: 0,
    recoveryBreaths: 0,
    milestoneReached: false,
    completed: false,
    endedEarly: false,
  };
}

export function tickRetention(session: RetentionSession, seconds = 1): RetentionSession {
  if (session.completed || session.endedEarly) return session;
  const elapsedSeconds = session.elapsedSeconds + seconds;
  const completed = elapsedSeconds >= RETENTION_WINDOW_SECONDS;
  return {
    ...session,
    elapsedSeconds: Math.min(elapsedSeconds, RETENTION_WINDOW_SECONDS),
    milestoneReached: elapsedSeconds >= RETENTION_MILESTONE_SECONDS,
    completed,
  };
}

export function logRecoveryBreath(session: RetentionSession): RetentionSession {
  if (session.completed || session.endedEarly) return session;
  return {
    ...session,
    recoveryBreaths: session.recoveryBreaths + 1,
  };
}

export function endRetentionDeliberately(session: RetentionSession): RetentionSession {
  if (session.completed) return session;
  return {
    ...session,
    endedEarly: true,
  };
}

export function shouldAnnounceFiveBreathsLeft(completedBreaths: number, target: number): boolean {
  return target - completedBreaths === FIVE_BREATHS_LEFT;
}

export function shouldAnnounceRetentionMilestone(
  previousElapsed: number,
  nextElapsed: number,
): boolean {
  return previousElapsed < RETENTION_MILESTONE_SECONDS && nextElapsed >= RETENTION_MILESTONE_SECONDS;
}

export function shouldAnnounceRetentionComplete(
  previousElapsed: number,
  nextElapsed: number,
): boolean {
  return previousElapsed < RETENTION_WINDOW_SECONDS && nextElapsed >= RETENTION_WINDOW_SECONDS;
}

/** Stage 2 Guided Cold Exposure: Breath-Paced Flow is the default; Timer stays one tap away. */

export type Stage2GuideMode = "breath-flow" | "timer";
export const DEFAULT_STAGE2_GUIDE_MODE: Stage2GuideMode = "breath-flow";

export const FLOW_BREATH_PRESETS = [
  { breaths: 10, label: "10 breaths", hint: "~1.5 min" },
  { breaths: 15, label: "15 breaths", hint: "~2 min" },
  { breaths: 20, label: "20 breaths", hint: "~3 min" },
  { breaths: 30, label: "30 breaths", hint: "~4.5 min" },
] as const;

export const DEFAULT_FLOW_BREATH_TARGET = 20;
export const MIN_FLOW_BREATHS = 5;
export const MAX_FLOW_BREATHS = 60;

export type FlowCadence = "steady" | "gentle";
export const DEFAULT_FLOW_CADENCE: FlowCadence = "steady";

export const FLOW_CADENCE_TIMING: Record<
  FlowCadence,
  { inhaleMs: number; exhaleMs: number; label: string }
> = {
  steady: { inhaleMs: 4000, exhaleMs: 6000, label: "Steady (4s in · 6s out)" },
  gentle: { inhaleMs: 3000, exhaleMs: 5000, label: "Gentle (3s in · 5s out)" },
};

export const FLOW_MODE_COPY =
  "Count slow breaths, not seconds — drop into flow instead of watching the clock.";

export type ColdVoiceCueKey =
  | "start-delay"
  | "countdown-321"
  | "enter-cold"
  | "breath-in"
  | "breath-out"
  | "drop-shoulders"
  | "find-flow"
  | "halfway"
  | "five-left"
  | "last-breath"
  | "finish";

export const COLD_VOICE_CUE_SCRIPTS: Record<ColdVoiceCueKey, string> = {
  "start-delay":
    "Put your phone down safely, step to the water, and take one steady breath. Cold starts in ten seconds.",
  "countdown-321": "Three. Two. One. Into the cold.",
  "enter-cold": "Meet the cold. Don't fight the gasp. Long, slow exhale out.",
  "breath-in": "Breathe in, slowly.",
  "breath-out": "And let it all the way out.",
  "drop-shoulders":
    "Drop your shoulders away from your ears. Soften your jaw. Stay with the breath, not the water.",
  "find-flow": "Let the rhythm carry you. Slow breath in, longer breath out. You're in control.",
  halfway: "Halfway there. Stay with the breath. Calm and steady.",
  "five-left": "Five breaths left. Stay relaxed and smooth.",
  "last-breath": "Last breath. Deep in, and slow all the way out.",
  finish: "Well done. Step out, dry off, and let your body warm up naturally.",
};

export const COLD_VOICE_CUE_FILES: Record<ColdVoiceCueKey, string> = {
  "start-delay": "start-delay.mp3",
  "countdown-321": "countdown-321.mp3",
  "enter-cold": "enter-cold.mp3",
  "breath-in": "breath-in.mp3",
  "breath-out": "breath-out.mp3",
  "drop-shoulders": "drop-shoulders.mp3",
  "find-flow": "find-flow.mp3",
  halfway: "halfway.mp3",
  "five-left": "five-left.mp3",
  "last-breath": "last-breath.mp3",
  finish: "finish.mp3",
};

export function clampFlowBreathTarget(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FLOW_BREATH_TARGET;
  return Math.min(MAX_FLOW_BREATHS, Math.max(MIN_FLOW_BREATHS, Math.round(value)));
}

export function halfwayFlowBreath(target: number): number {
  return Math.ceil(target / 2);
}

export function fiveBreathsLeftAt(target: number): number {
  return target - 4;
}

export type FlowBreathPhase = "inhale" | "exhale";

export type FlowCueDecision = {
  voiceCue: ColdVoiceCueKey | null;
  playChime: boolean;
  visualCue: string;
};

export function flowCueForBreath(
  breathNumber: number,
  target: number,
  phase: FlowBreathPhase,
): FlowCueDecision {
  const breath = Math.max(1, Math.round(breathNumber));
  const goal = clampFlowBreathTarget(target);
  const isFinal = breath >= goal;
  const isFiveLeft = goal >= 8 && breath === fiveBreathsLeftAt(goal);
  const isHalfway = goal >= 10 && breath === halfwayFlowBreath(goal);

  if (isFinal) {
    return {
      voiceCue: phase === "inhale" ? "last-breath" : null,
      playChime: phase === "inhale",
      visualCue: COLD_VOICE_CUE_SCRIPTS["last-breath"],
    };
  }

  if (isFiveLeft) {
    return {
      voiceCue: phase === "inhale" ? "five-left" : null,
      playChime: phase === "inhale",
      visualCue: COLD_VOICE_CUE_SCRIPTS["five-left"],
    };
  }

  if (isHalfway) {
    return {
      voiceCue: phase === "inhale" ? "halfway" : null,
      playChime: phase === "inhale",
      visualCue: COLD_VOICE_CUE_SCRIPTS.halfway,
    };
  }

  if (breath === 1) {
    return {
      voiceCue: phase === "inhale" ? "enter-cold" : null,
      playChime: false,
      visualCue: COLD_VOICE_CUE_SCRIPTS["enter-cold"],
    };
  }

  if (breath === 2) {
    return {
      voiceCue: phase === "inhale" ? "breath-in" : "breath-out",
      playChime: false,
      visualCue:
        phase === "inhale" ? COLD_VOICE_CUE_SCRIPTS["breath-in"] : COLD_VOICE_CUE_SCRIPTS["breath-out"],
    };
  }

  if (breath === 3) {
    return {
      voiceCue: phase === "inhale" ? "drop-shoulders" : null,
      playChime: false,
      visualCue: COLD_VOICE_CUE_SCRIPTS["drop-shoulders"],
    };
  }

  if (breath === 6 && goal >= 10) {
    return {
      voiceCue: phase === "inhale" ? "find-flow" : null,
      playChime: false,
      visualCue: COLD_VOICE_CUE_SCRIPTS["find-flow"],
    };
  }

  return {
    voiceCue: null,
    playChime: phase === "inhale",
    visualCue: "Stay with the breath. Calm and steady.",
  };
}
