import { countSentences, isLowLoad } from "./fog.ts";
import type { FogState } from "./types.ts";

export type GuidedSessionType =
  | "observer"
  | "sit_with_uncomfortable"
  | "guided_meditation"
  | "journaling";

export type GuidedSessionStatus =
  | "active"
  | "paused"
  | "completed"
  | "stopped"
  | "dropped"
  | "crisis_exit";

export type GuidedSessionAction =
  | "start"
  | "next"
  | "pause"
  | "resume"
  | "stop"
  | "drop"
  | "save_takeaway"
  | "skip_takeaway"
  | "where_was_i";

export interface GuidedStep {
  text: string;
  expectsReply: boolean;
}

export interface GuidedSessionResponse {
  stepIndex: number;
  text: string;
}

export interface GuidedSessionState {
  id: string;
  sessionType: GuidedSessionType;
  status: GuidedSessionStatus;
  stepIndex: number;
  totalSteps: number;
  fogState: FogState | null;
  lowLoad: boolean;
  responses: GuidedSessionResponse[];
  pendingTakeaway: string | null;
  savedTakeaway: string | null;
  takeawayOffered: boolean;
  updatedAt: string;
}

export interface GuidedStepView {
  sessionType: GuidedSessionType;
  title: string;
  progressLabel: string;
  stepNumber: number;
  totalSteps: number;
  text: string;
  expectsReply: boolean;
  status: GuidedSessionStatus;
  takeawayOffered: boolean;
  controls: {
    next: boolean;
    pause: boolean;
    stop: boolean;
    resume: boolean;
    drop: boolean;
  };
}

export const GUIDED_SESSION_CATALOG: Array<{
  id: GuidedSessionType;
  title: string;
  blurb: string;
}> = [
  {
    id: "observer",
    title: "The Observer",
    blurb: "Step back and notice a thought or feeling.",
  },
  {
    id: "sit_with_uncomfortable",
    title: "Sitting with the Uncomfortable",
    blurb: "Stay steady for a short moment. Stop anytime.",
  },
  {
    id: "guided_meditation",
    title: "Guided Meditation",
    blurb: "A calm, short breath practice.",
  },
  {
    id: "journaling",
    title: "Journaling Prompts",
    blurb: "One focused prompt at a time.",
  },
];

const STANDARD_SCRIPTS: Record<GuidedSessionType, GuidedStep[]> = {
  observer: [
    {
      text: "We'll take this one small step at a time. Notice one thought or feeling that's here right now.",
      expectsReply: false,
    },
    {
      text: "You don't have to fix it. Just notice it, like watching weather pass.",
      expectsReply: false,
    },
    {
      text: "If you like, name it in a few words. Something like: worry is here. That's enough.",
      expectsReply: true,
    },
    {
      text: "You're allowed to step back. That's enough for now.",
      expectsReply: false,
    },
  ],
  sit_with_uncomfortable: [
    {
      text: "This is a short sit with discomfort. If it gets too much, tap Stop. No pushing through.",
      expectsReply: false,
    },
    {
      text: "Feel your feet on the floor. Notice the discomfort without fighting it for a few breaths.",
      expectsReply: false,
    },
    {
      text: "You don't have to like it. You just stay steady for a moment.",
      expectsReply: false,
    },
    {
      text: "That's enough. You did not have to win against it. Stop whenever you need.",
      expectsReply: false,
    },
  ],
  guided_meditation: [
    {
      text: "Sit if you can. Let your shoulders drop.",
      expectsReply: false,
    },
    {
      text: "Breathe in slowly. Breathe out slowly.",
      expectsReply: false,
    },
    {
      text: "Notice the breath. No need to change it.",
      expectsReply: false,
    },
    {
      text: "If your mind wanders, come back to the next breath.",
      expectsReply: false,
    },
    {
      text: "When you're ready, open your eyes. That's the session.",
      expectsReply: false,
    },
  ],
  journaling: [
    {
      text: "What's one small win from today, even a tiny one?",
      expectsReply: true,
    },
    {
      text: "What's one thing you're grateful for right now?",
      expectsReply: true,
    },
    {
      text: "What drained you today?",
      expectsReply: true,
    },
    {
      text: "What helped today?",
      expectsReply: true,
    },
    {
      text: "What's one thing you can look forward to?",
      expectsReply: true,
    },
  ],
};

const LOW_LOAD_SCRIPTS: Record<GuidedSessionType, GuidedStep[]> = {
  observer: [
    {
      text: "Notice one thought or feeling. You don't have to fix it.",
      expectsReply: false,
    },
    {
      text: "Name it in a few words if you can. That's enough.",
      expectsReply: true,
    },
    {
      text: "You can step back. Stop anytime you need a breather.",
      expectsReply: false,
    },
  ],
  sit_with_uncomfortable: [
    {
      text: "Short sit only. Stop anytime. No pushing through.",
      expectsReply: false,
    },
    {
      text: "Feet on the floor. Notice the feeling for one breath.",
      expectsReply: false,
    },
    {
      text: "That's enough. You can stop here.",
      expectsReply: false,
    },
  ],
  guided_meditation: [
    {
      text: "Sit if you can. One slow breath in, one slow breath out.",
      expectsReply: false,
    },
    {
      text: "Notice the next breath. That's all.",
      expectsReply: false,
    },
    {
      text: "Open your eyes when you're ready.",
      expectsReply: false,
    },
  ],
  journaling: [
    {
      text: "One small win from today?",
      expectsReply: true,
    },
    {
      text: "One thing that helped today?",
      expectsReply: true,
    },
    {
      text: "One thing to look forward to?",
      expectsReply: true,
    },
  ],
};

export const STOP_BREATHER_REPLY =
  "Okay. We can stop here. Sit down, feel your feet on the floor, and take one slow breath.";

export const PAUSE_REPLY =
  "Saved. You can come back when you want. No rush.";

export const DROP_REPLY =
  "Dropped. No guilt either way. Come back whenever you like.";

export const RESUME_OFFER_PREFIX = "You paused";

export const TAKEAWAY_OFFER =
  "If you want, save one line in your own words. Only what you write and confirm gets kept.";

export const ACUTE_DISTRESS_REPLY =
  "We'll stop the sit now. You don't have to push through this. Sit down, feel your feet, and take one slow breath.";

const ACUTE_DISTRESS =
  /\b(panic|panicking|freaking out|i can'?t (do|stay|sit) (this|with this)|too much right now|i'?m in panic)\b/i;

const STOP_PHRASE =
  /\b(stop(?:\s*\/\s*i need a breather)?|i need a breather|i need to stop|stop the session)\b/i;

const PAUSE_PHRASE = /\b(pause(?:\s*\/\s*save for later)?|save for later)\b/i;

const NEXT_PHRASE = /\b(next step|next)\b/i;

export function sessionTitle(type: GuidedSessionType): string {
  return GUIDED_SESSION_CATALOG.find((item) => item.id === type)?.title || type;
}

export function getSessionScript(
  type: GuidedSessionType,
  fogState?: FogState | null,
): GuidedStep[] {
  return isLowLoad(fogState) ? LOW_LOAD_SCRIPTS[type] : STANDARD_SCRIPTS[type];
}

export function allGuidedSessionScripts(): string[] {
  const texts: string[] = [];
  for (const type of Object.keys(STANDARD_SCRIPTS) as GuidedSessionType[]) {
    for (const step of STANDARD_SCRIPTS[type]) texts.push(step.text);
    for (const step of LOW_LOAD_SCRIPTS[type]) texts.push(step.text);
  }
  texts.push(
    STOP_BREATHER_REPLY,
    PAUSE_REPLY,
    DROP_REPLY,
    TAKEAWAY_OFFER,
    ACUTE_DISTRESS_REPLY,
    ...GUIDED_SESSION_CATALOG.flatMap((item) => [item.title, item.blurb]),
  );
  return texts;
}

export function startGuidedSession(opts: {
  sessionType: GuidedSessionType;
  fogState?: FogState | null;
  now?: Date;
  id?: string;
}): GuidedSessionState {
  const script = getSessionScript(opts.sessionType, opts.fogState);
  const now = opts.now ?? new Date();
  return {
    id: opts.id || `gs_${Math.random().toString(36).slice(2, 10)}`,
    sessionType: opts.sessionType,
    status: "active",
    stepIndex: 0,
    totalSteps: script.length,
    fogState: opts.fogState ?? null,
    lowLoad: isLowLoad(opts.fogState),
    responses: [],
    pendingTakeaway: null,
    savedTakeaway: null,
    takeawayOffered: false,
    updatedAt: now.toISOString(),
  };
}

export function currentStepView(state: GuidedSessionState): GuidedStepView {
  const script = getSessionScript(state.sessionType, state.fogState);
  const step = script[Math.min(state.stepIndex, script.length - 1)];
  const stepNumber = Math.min(state.stepIndex + 1, state.totalSteps);
  const active = state.status === "active";
  const paused = state.status === "paused";
  const completed = state.status === "completed";
  return {
    sessionType: state.sessionType,
    title: sessionTitle(state.sessionType),
    progressLabel: completed
      ? `Done · ${state.totalSteps} of ${state.totalSteps}`
      : `Step ${stepNumber} of ${state.totalSteps}`,
    stepNumber,
    totalSteps: state.totalSteps,
    text: completed ? TAKEAWAY_OFFER : step.text,
    expectsReply: active && step.expectsReply,
    status: state.status,
    takeawayOffered: state.takeawayOffered,
    controls: {
      next: active,
      pause: active,
      stop: active || paused,
      resume: paused,
      drop: paused || active,
    },
  };
}

export function stepFitsCognitiveLoad(text: string, fogState?: FogState | null): boolean {
  const questions = (text.match(/\?/g) || []).length;
  if (questions > 1) return false;
  if (isLowLoad(fogState) && countSentences(text) > 3) return false;
  if (!isLowLoad(fogState) && countSentences(text) > 5) return false;
  return true;
}

export function isStopPhrase(message: string): boolean {
  return STOP_PHRASE.test(message || "");
}

export function isPausePhrase(message: string): boolean {
  return PAUSE_PHRASE.test(message || "");
}

export function isNextPhrase(message: string): boolean {
  return NEXT_PHRASE.test((message || "").trim());
}

export function isAcuteDistress(message: string): boolean {
  return ACUTE_DISTRESS.test(message || "");
}

export function parseSessionType(value: string | null | undefined): GuidedSessionType | null {
  if (!value) return null;
  const normalised = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (normalised === "observer" || normalised === "the_observer") return "observer";
  if (
    normalised === "sit_with_uncomfortable" ||
    normalised === "sitting_with_the_uncomfortable" ||
    normalised === "sitting_with_uncomfortable"
  ) {
    return "sit_with_uncomfortable";
  }
  if (normalised === "guided_meditation" || normalised === "meditation") return "guided_meditation";
  if (normalised === "journaling" || normalised === "journaling_prompts") return "journaling";
  return null;
}

export function detectStartSessionType(message: string): GuidedSessionType | null {
  const text = message || "";
  if (/\b(start|begin|do)\b.*\bobserver\b/i.test(text) || /^the observer$/i.test(text.trim())) {
    return "observer";
  }
  if (/\bsitting with the uncomfortable\b/i.test(text)) return "sit_with_uncomfortable";
  if (/\bguided meditation\b/i.test(text)) return "guided_meditation";
  if (/\bjournaling prompts?\b/i.test(text)) return "journaling";
  return parseSessionType(text);
}

function touch(state: GuidedSessionState, now: Date, patch: Partial<GuidedSessionState>): GuidedSessionState {
  return { ...state, ...patch, updatedAt: now.toISOString() };
}

export function pauseGuidedSession(state: GuidedSessionState, now = new Date()): GuidedSessionState {
  if (state.status !== "active") return state;
  return touch(state, now, { status: "paused" });
}

export function resumeGuidedSession(state: GuidedSessionState, now = new Date()): GuidedSessionState {
  if (state.status !== "paused") return state;
  return touch(state, now, { status: "active" });
}

export function stopGuidedSession(state: GuidedSessionState, now = new Date()): GuidedSessionState {
  return touch(state, now, { status: "stopped", takeawayOffered: false });
}

export function dropGuidedSession(state: GuidedSessionState, now = new Date()): GuidedSessionState {
  return touch(state, now, { status: "dropped", takeawayOffered: false });
}

export function exitGuidedSessionForCrisis(state: GuidedSessionState, now = new Date()): GuidedSessionState {
  return touch(state, now, { status: "crisis_exit", takeawayOffered: false });
}

export function lastUserLine(state: GuidedSessionState): string | null {
  const last = [...state.responses].reverse().find((item) => item.text.trim());
  return last?.text.trim() || null;
}

export function confirmTakeaway(
  state: GuidedSessionState,
  takeaway: string,
  confirmed: boolean,
  now = new Date(),
): { state: GuidedSessionState; saved: string | null } {
  const text = takeaway.trim();
  if (!confirmed || !text) {
    return { state: touch(state, now, { pendingTakeaway: text || state.pendingTakeaway }), saved: null };
  }
  return {
    state: touch(state, now, {
      pendingTakeaway: text,
      savedTakeaway: text,
      takeawayOffered: false,
    }),
    saved: text,
  };
}

export function recordGuidedResponse(
  state: GuidedSessionState,
  userText?: string,
  now = new Date(),
): GuidedSessionState {
  if (state.status !== "active") return state;
  const clipped = (userText || "").trim();
  if (!clipped || isNextPhrase(clipped) || isStopPhrase(clipped) || isPausePhrase(clipped)) {
    return state;
  }
  return touch(state, now, {
    responses: [...state.responses, { stepIndex: state.stepIndex, text: clipped }],
  });
}

export function advanceGuidedSession(
  state: GuidedSessionState,
  userText?: string,
  now = new Date(),
): GuidedSessionState {
  if (state.status !== "active") return state;
  const withReply = recordGuidedResponse(state, userText, now);
  if (withReply.stepIndex >= withReply.totalSteps - 1) {
    return touch(withReply, now, {
      status: "completed",
      takeawayOffered: true,
      pendingTakeaway: lastUserLine(withReply),
    });
  }
  return touch(withReply, now, {
    stepIndex: withReply.stepIndex + 1,
  });
}

export function whereWasIForSession(state: GuidedSessionState | null | undefined): string | null {
  if (!state) return null;
  if (state.status === "paused" || state.status === "active") {
    const view = currentStepView(state);
    const verb = state.status === "paused" ? "paused" : "were in";
    return `You ${verb} ${view.title} at ${view.progressLabel}. Resume if you want, or drop it.`;
  }
  return null;
}

export function replyForSession(state: GuidedSessionState): string {
  if (state.status === "paused") return PAUSE_REPLY;
  if (state.status === "stopped") return STOP_BREATHER_REPLY;
  if (state.status === "dropped") return DROP_REPLY;
  if (state.status === "completed") return TAKEAWAY_OFFER;
  return currentStepView(state).text;
}
