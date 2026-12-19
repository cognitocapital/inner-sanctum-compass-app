import { applyMedicalGuard } from "./medicalGuard.ts";
import { constrainReply } from "./fog.ts";
import {
  answerForgotWhy,
  answerWhereWasI,
  breatherReply,
  buildRecap,
  extractExplicitMemory,
  isForgotWhy,
  isOverwhelmed,
  isRememberCommand,
  isWhereWasI,
  overwhelmedReply,
} from "./memory.ts";
import { CRISIS_REPLY, detectCrisis } from "./crisis.ts";
import {
  buildAlertEmail,
  eligibleAlertRecipients,
  shouldSendAlertEmail,
} from "./clinician.ts";
import type {
  CompanionTurnInput,
  CompanionTurnResult,
  MemoryItem,
} from "./types.ts";
import { CRISIS_CONTACTS } from "./types.ts";
import {
  buildAgenticPayload,
  emptyAgenticPayload,
  starterReply,
  type ModelAgenticFields,
} from "./actions.ts";
import {
  ACUTE_DISTRESS_REPLY,
  DROP_REPLY,
  PAUSE_REPLY,
  STOP_BREATHER_REPLY,
  TAKEAWAY_OFFER,
  advanceGuidedSession,
  confirmTakeaway,
  currentStepView,
  detectStartSessionType,
  dropGuidedSession,
  exitGuidedSessionForCrisis,
  isAcuteDistress,
  isNextPhrase,
  isPausePhrase,
  isStopPhrase,
  parseSessionType,
  pauseGuidedSession,
  recordGuidedResponse,
  replyForSession,
  resumeGuidedSession,
  startGuidedSession,
  whereWasIForSession,
  type GuidedSessionAction,
  type GuidedSessionState,
  type GuidedSessionType,
} from "./guidedSessions.ts";
import {
  carerGuideReply,
  deterministicCarerReply,
  matchCarerGuide,
  sanitizeCarerContext,
} from "./carerMode.ts";
import {
  canStartColdSession,
  normalizeColdClearance,
  type ColdClearanceRecord,
} from "./coldClearance.ts";
import {
  clearedColdGuidance,
  foggySkipReply,
  matchStopSymptom,
  mentionsColdExposure,
  sanitizeColdReply,
  SYMPTOM_ABORT_COPY,
  unclearedColdReply,
} from "./iceBath.ts";

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseModelOutput(raw: string): {
  reply: string;
  crisisFlag: boolean;
  suggestedReplies?: unknown;
  actionType?: unknown;
  actionCards?: unknown;
} {
  const trimmed = raw.trim();
  const fromParsed = (parsed: Record<string, unknown> | null) => {
    if (parsed && typeof parsed.reply === "string") {
      return {
        reply: parsed.reply,
        crisisFlag: Boolean(parsed.crisis_flag),
        suggestedReplies: parsed.suggested_replies ?? parsed.suggestedReplies,
        actionType: parsed.action_type ?? parsed.actionType,
        actionCards: parsed.action_cards ?? parsed.actionCards,
      };
    }
    return null;
  };
  try {
    const parsed = fromParsed(JSON.parse(trimmed) as Record<string, unknown>);
    if (parsed) return parsed;
  } catch {
    const match = trimmed.match(/\{[\s\S]*"reply"[\s\S]*\}/);
    if (match) {
      try {
        const parsed = fromParsed(JSON.parse(match[0]) as Record<string, unknown>);
        if (parsed) return parsed;
      } catch {
        /* fall through */
      }
    }
  }
  return { reply: trimmed, crisisFlag: false };
}

function withAgenticPayload(
  input: CompanionTurnInput,
  result: CompanionTurnResult,
  model?: ModelAgenticFields | null,
): CompanionTurnResult {
  const payload = result.crisis
    ? emptyAgenticPayload()
    : buildAgenticPayload({
        message: input.message,
        reply: result.reply,
        fogState: input.fogState,
        carerMode: Boolean(input.carerMode),
        crisis: result.crisis,
        medicalGuardApplied: result.medicalGuardApplied,
        model,
      });
  return { ...result, ...payload };
}

export interface ModelClient {
  complete(messages: Array<{ role: string; content: string }>): Promise<string>;
}

function asSession(value: unknown): GuidedSessionState | null {
  if (!value || typeof value !== "object") return null;
  const state = value as GuidedSessionState;
  if (!state.sessionType || !state.status) return null;
  return state;
}

function asAction(value: string | null | undefined): GuidedSessionAction | null {
  if (!value) return null;
  const allowed: GuidedSessionAction[] = [
    "start",
    "next",
    "pause",
    "resume",
    "stop",
    "drop",
    "save_takeaway",
    "skip_takeaway",
    "where_was_i",
  ];
  return allowed.includes(value as GuidedSessionAction) ? (value as GuidedSessionAction) : null;
}

function guidedResult(
  input: CompanionTurnInput,
  reply: string,
  session: GuidedSessionState | null,
  savedMemory: MemoryItem[],
  extras?: Partial<CompanionTurnResult>,
): CompanionTurnResult {
  const guarded = applyMedicalGuard(input.message, reply);
  const safeReply = sanitizeColdReply(guarded.reply, {
    clearance: asClearance(input.coldClearance, input.now),
    isGuest: input.isGuest,
    fogState: input.fogState,
  });
  return {
    reply: safeReply,
    crisis: false,
    crisisContacts: [],
    crisisLogged: false,
    alertsNotMonitored247: false,
    fogState: input.fogState ?? session?.fogState ?? null,
    recap: input.lastSessionRecap ?? null,
    savedMemory,
    deletedMemoryIds: [],
    emailPayloads: [],
    usedDeterministicPath: true,
    medicalGuardApplied: guarded.applied,
    guidedSession: session,
    guidedStep: session ? currentStepView(session) : null,
    sessionExited: Boolean(session && ["stopped", "dropped", "crisis_exit"].includes(session.status)),
    takeawayOffer: Boolean(session?.takeawayOffered),
    suggestedReplies: [],
    actionCards: [],
    ...extras,
  };
}

function handleGuidedTurn(
  input: CompanionTurnInput,
  savedMemory: MemoryItem[],
  now: Date,
): CompanionTurnResult | null {
  const existing = asSession(input.guidedSession);
  const action = asAction(input.guidedAction);
  const startType =
    parseSessionType(input.guidedSessionType) || detectStartSessionType(input.message);
  const inSession = Boolean(existing && ["active", "paused", "completed"].includes(existing.status));
  const wantsWhere = isWhereWasI(input.message) || action === "where_was_i";

  if (!action && !inSession && !startType && !(wantsWhere && existing)) {
    return null;
  }

  if (existing && (existing.status === "active" || existing.status === "paused")) {
    if (isAcuteDistress(input.message) && existing.sessionType === "sit_with_uncomfortable") {
      const stopped = dropOrStopAcute(existing, now);
      return guidedResult(input, ACUTE_DISTRESS_REPLY, stopped, savedMemory, { sessionExited: true });
    }
  }

  if (action === "start" || (!existing && startType && !wantsWhere)) {
    const sessionType = (parseSessionType(input.guidedSessionType) || startType) as GuidedSessionType;
    if (!sessionType) return null;
    const session = startGuidedSession({
      sessionType,
      fogState: input.fogState,
      now,
    });
    return guidedResult(input, replyForSession(session), session, savedMemory);
  }

  if (wantsWhere && existing) {
    const offer = whereWasIForSession(existing);
    if (offer) {
      return guidedResult(input, offer, existing, savedMemory);
    }
  }

  if (!existing) return null;

  if (action === "stop" || isStopPhrase(input.message)) {
    const session = existing.status === "crisis_exit" ? existing : stopSession(existing, now);
    return guidedResult(input, STOP_BREATHER_REPLY, session, savedMemory, { sessionExited: true });
  }

  if (action === "pause" || isPausePhrase(input.message)) {
    const session = pauseGuidedSession(existing, now);
    return guidedResult(input, PAUSE_REPLY, session, savedMemory);
  }

  if (action === "drop") {
    const session = dropGuidedSession(existing, now);
    return guidedResult(input, DROP_REPLY, session, savedMemory, { sessionExited: true });
  }

  if (action === "resume") {
    const session = resumeGuidedSession(existing, now);
    return guidedResult(input, replyForSession(session), session, savedMemory);
  }

  if (action === "skip_takeaway") {
    const session = { ...existing, takeawayOffered: false, pendingTakeaway: null, updatedAt: now.toISOString() };
    return guidedResult(input, "No worries. Nothing saved.", session, savedMemory, { takeawayOffer: false });
  }

  if (action === "save_takeaway") {
    const confirmed = Boolean(input.takeawayConfirmed);
    const text = (input.takeaway || input.message || "").trim();
    const { state, saved } = confirmTakeaway(existing, text, confirmed, now);
    if (saved) {
      savedMemory.push({
        id: newId("mem"),
        kind: "takeaway",
        content: saved,
        createdAt: now.toISOString(),
      });
      return guidedResult(input, `Saved your line: ${saved}`, state, savedMemory, { takeawayOffer: false });
    }
    return guidedResult(
      input,
      "Nothing saved. A takeaway only goes in if you write it and confirm.",
      state,
      savedMemory,
    );
  }

  if (existing.status === "completed" && (action === "next" || !action)) {
    return guidedResult(input, TAKEAWAY_OFFER, existing, savedMemory);
  }

  if (existing.status === "paused") {
    const offer = whereWasIForSession(existing) || PAUSE_REPLY;
    return guidedResult(input, offer, existing, savedMemory);
  }

  if (existing.status === "active" && (action === "next" || isNextPhrase(input.message))) {
    const session = advanceGuidedSession(existing, input.message, now);
    return guidedResult(input, replyForSession(session), session, savedMemory);
  }

  if (existing.status === "active" && input.message.trim()) {
    const session = recordGuidedResponse(existing, input.message, now);
    const view = currentStepView(session);
    const reply = session.responses.length > existing.responses.length
      ? `Got it. ${view.progressLabel}. Tap Next step when you're ready.`
      : view.text;
    return guidedResult(input, reply, session, savedMemory);
  }

  return guidedResult(input, replyForSession(existing), existing, savedMemory);
}

function stopSession(state: GuidedSessionState, now: Date): GuidedSessionState {
  return { ...state, status: "stopped", takeawayOffered: false, updatedAt: now.toISOString() };
}

function dropOrStopAcute(state: GuidedSessionState, now: Date): GuidedSessionState {
  return { ...state, status: "stopped", takeawayOffered: false, updatedAt: now.toISOString() };
}

async function runCarerTurn(
  input: CompanionTurnInput,
  model?: ModelClient,
): Promise<CompanionTurnResult> {
  const now = input.now ?? new Date();
  const sanitized = sanitizeCarerContext({
    message: input.message,
    history: input.history,
    displayName: input.displayName,
  });

  const earlyCrisis = detectCrisis({
    message: sanitized.message,
    history: sanitized.history,
  });
  if (earlyCrisis.triggered) {
    return crisisResult(input, earlyCrisis.matched, [], now);
  }

  let reply = "";
  let usedDeterministicPath = true;
  let modelCrisisFlag = Boolean(input.modelCrisisFlag);
  let modelFields: ModelAgenticFields | null = null;
  const starter = starterReply({ message: sanitized.message, carerMode: true });
  const guide = matchCarerGuide(sanitized.message);

  if (starter) {
    reply = starter.reply;
  } else if (guide) {
    reply = carerGuideReply(guide);
  } else if (model) {
    usedDeterministicPath = false;
    const raw = await model.complete([{ role: "user", content: sanitized.message }]);
    const parsed = parseModelOutput(raw);
    reply = parsed.reply;
    modelCrisisFlag = modelCrisisFlag || parsed.crisisFlag;
    modelFields = parsed;
  } else {
    reply = deterministicCarerReply(sanitized.message) || carerGuideReply({
      id: "help_without_hovering",
      title: "How to help without hovering",
      body: "Offer one small, practical thing. Ask before you jump in.",
    });
  }

  const backupCrisis = detectCrisis({
    message: sanitized.message,
    history: sanitized.history,
    modelCrisisFlag,
  });
  if (backupCrisis.triggered) {
    return crisisResult(input, backupCrisis.matched, [], now);
  }

  const guarded = applyMedicalGuard(sanitized.message, reply);
  return withAgenticPayload(input, {
    reply: guarded.reply,
    crisis: false,
    crisisContacts: [],
    crisisLogged: false,
    alertsNotMonitored247: false,
    fogState: null,
    recap: null,
    savedMemory: [],
    deletedMemoryIds: [],
    emailPayloads: [],
    usedDeterministicPath,
    medicalGuardApplied: guarded.applied,
    suggestedReplies: [],
    actionCards: [],
  }, modelFields);
}

export async function runCompanionTurn(
  input: CompanionTurnInput,
  model?: ModelClient,
): Promise<CompanionTurnResult> {
  if (input.carerMode) {
    return runCarerTurn(input, model);
  }

  const now = input.now ?? new Date();
  const savedMemory: MemoryItem[] = [];
  const extracted = extractExplicitMemory(input.message, now).map((item) => ({
    ...item,
    id: newId("mem"),
  }));
  savedMemory.push(...extracted);

  const memory = [...input.memory, ...savedMemory];
  const recap = input.lastSessionRecap ?? null;
  const existingSession = asSession(input.guidedSession);

  const earlyCrisis = detectCrisis({
    message: input.message,
    history: input.history,
  });

  if (earlyCrisis.triggered) {
    const exited = existingSession ? exitGuidedSessionForCrisis(existingSession, now) : null;
    return crisisResult(input, earlyCrisis.matched, savedMemory, now, exited);
  }

  const guided = handleGuidedTurn(input, savedMemory, now);
  if (guided) {
    const backupCrisis = detectCrisis({
      message: input.message,
      history: input.history,
      modelCrisisFlag: input.modelCrisisFlag,
    });
    if (backupCrisis.triggered) {
      const exited = existingSession
        ? exitGuidedSessionForCrisis(existingSession, now)
        : asSession(guided.guidedSession)
          ? exitGuidedSessionForCrisis(asSession(guided.guidedSession)!, now)
          : null;
      return crisisResult(input, backupCrisis.matched, savedMemory, now, exited);
    }
    return withAgenticPayload(input, guided);
  }

  let reply = "";
  let usedDeterministicPath = true;
  let modelCrisisFlag = Boolean(input.modelCrisisFlag);
  let modelFields: ModelAgenticFields | null = null;
  const starter = starterReply({ message: input.message, fogState: input.fogState });

  if (isWhereWasI(input.message)) {
    reply = answerWhereWasI(memory, recap);
  } else if (isForgotWhy(input.message)) {
    reply = answerForgotWhy(memory);
  } else if (isRememberCommand(input.message) && extracted.some((item) => item.kind === "remember")) {
    const note = extracted.find((item) => item.kind === "remember")!.content;
    reply = `Saved. I'll remember: ${note}. Next step: you can ask me for it later, or delete it from Saved notes.`;
  } else if (/\bi need a breather\b/i.test(input.message)) {
    reply = breatherReply();
  } else if (starter) {
    reply = starter.reply;
  } else if (isOverwhelmed(input.message)) {
    reply = overwhelmedReply();
  } else if (model) {
    usedDeterministicPath = false;
    const raw = await model.complete([
      { role: "user", content: input.message },
    ]);
    const parsed = parseModelOutput(raw);
    reply = parsed.reply;
    modelCrisisFlag = modelCrisisFlag || parsed.crisisFlag;
    modelFields = parsed;
  } else {
    reply = "Yeah, I'm here. Next step: tell me one thing you need right now.";
  }

  const backupCrisis = detectCrisis({
    message: input.message,
    history: input.history,
    modelCrisisFlag,
  });
  if (backupCrisis.triggered) {
    return crisisResult(input, backupCrisis.matched, savedMemory, now);
  }

  const clearance = asClearance(input.coldClearance, input.now);
  const iceBathHandled = handleIceBathTurn(input, reply, usedDeterministicPath, clearance);
  reply = iceBathHandled.reply;
  usedDeterministicPath = iceBathHandled.usedDeterministicPath;

  const guarded = applyMedicalGuard(input.message, reply);
  reply = iceBathHandled.usedDeterministicPath && (input.iceBathTurn || mentionsColdExposure(input.message) || matchStopSymptom(input.message))
    ? guarded.reply
    : constrainReply(guarded.reply, input.fogState);
  reply = sanitizeColdReply(reply, {
    clearance,
    isGuest: input.isGuest,
    fogState: input.fogState,
  });

  return withAgenticPayload(input, {
    reply,
    crisis: false,
    crisisContacts: [],
    crisisLogged: false,
    alertsNotMonitored247: false,
    fogState: input.fogState ?? null,
    recap,
    savedMemory,
    deletedMemoryIds: [],
    emailPayloads: [],
    usedDeterministicPath,
    medicalGuardApplied: guarded.applied,
    suggestedReplies: [],
    actionCards: [],
  }, modelFields);
}

function asClearance(value: unknown, now?: Date): ColdClearanceRecord | null {
  if (!value || typeof value !== "object") return null;
  return normalizeColdClearance(value as ColdClearanceRecord, now ?? new Date());
}

function handleIceBathTurn(
  input: CompanionTurnInput,
  currentReply: string,
  usedDeterministicPath: boolean,
  clearance: ColdClearanceRecord | null,
): { reply: string; usedDeterministicPath: boolean } {
  const symptom = matchStopSymptom(input.message);
  if (input.iceBathTurn && symptom) {
    return { reply: SYMPTOM_ABORT_COPY, usedDeterministicPath: true };
  }

  const asksCold = mentionsColdExposure(input.message) || Boolean(input.iceBathTurn);
  if (!asksCold) {
    return { reply: currentReply, usedDeterministicPath };
  }

  const gate = canStartColdSession({
    clearance,
    isGuest: input.isGuest,
    now: input.now,
  });
  if (!gate.allowed) {
    return { reply: unclearedColdReply(), usedDeterministicPath: true };
  }
  if (input.fogState === "foggy" || input.fogState === "wiped") {
    return { reply: foggySkipReply(), usedDeterministicPath: true };
  }
  if (!currentReply || currentReply.startsWith("I'm here.") || currentReply.startsWith("Yeah, I'm here.")) {
    return { reply: clearedColdGuidance(input.fogState), usedDeterministicPath: true };
  }
  return { reply: currentReply, usedDeterministicPath };
}

function crisisResult(
  input: CompanionTurnInput,
  _matched: string[],
  savedMemory: MemoryItem[],
  now: Date,
  guidedSession: GuidedSessionState | null = null,
): CompanionTurnResult {
  const recipients = eligibleAlertRecipients(input.linkedClinicians);
  const canEmail = shouldSendAlertEmail(input.lastAlertEmailAt, now);
  const origin = input.appOrigin || "https://whatajourney.app";
  const emailPayloads =
    canEmail
      ? recipients
          .filter((link) => link.clinicianEmail)
          .map((link) =>
            buildAlertEmail({
              to: link.clinicianEmail as string,
              who: input.displayName || "A linked person",
              when: now.toISOString(),
              link: `${origin}/clinician`,
            }),
          )
      : [];

  return {
    reply: CRISIS_REPLY,
    crisis: true,
    crisisContacts: CRISIS_CONTACTS,
    crisisLogged: true,
    alertsNotMonitored247: true,
    fogState: input.fogState ?? null,
    recap: input.lastSessionRecap ?? null,
    savedMemory,
    deletedMemoryIds: [],
    emailPayloads,
    usedDeterministicPath: true,
    medicalGuardApplied: false,
    guidedSession,
    guidedStep: guidedSession ? currentStepView(guidedSession) : null,
    sessionExited: Boolean(guidedSession),
    takeawayOffer: false,
    suggestedReplies: [],
    actionCards: [],
  };
}

export function nextRecap(previous: string | null | undefined, userMessage: string): string {
  return buildRecap(previous, userMessage);
}
