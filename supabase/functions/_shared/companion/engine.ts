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

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseModelOutput(raw: string): { reply: string; crisisFlag: boolean } {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.reply === "string") {
      return { reply: parsed.reply, crisisFlag: Boolean(parsed.crisis_flag) };
    }
  } catch {
    const match = trimmed.match(/\{[\s\S]*"reply"[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed && typeof parsed.reply === "string") {
          return { reply: parsed.reply, crisisFlag: Boolean(parsed.crisis_flag) };
        }
      } catch {
        /* fall through */
      }
    }
  }
  return { reply: trimmed, crisisFlag: false };
}

export interface ModelClient {
  complete(messages: Array<{ role: string; content: string }>): Promise<string>;
}

export async function runCompanionTurn(
  input: CompanionTurnInput,
  model?: ModelClient,
): Promise<CompanionTurnResult> {
  const now = input.now ?? new Date();
  const savedMemory: MemoryItem[] = [];
  const extracted = extractExplicitMemory(input.message, now).map((item) => ({
    ...item,
    id: newId("mem"),
  }));
  savedMemory.push(...extracted);

  const memory = [...input.memory, ...savedMemory];
  const recap = input.lastSessionRecap ?? null;

  const earlyCrisis = detectCrisis({
    message: input.message,
    history: input.history,
  });

  if (earlyCrisis.triggered) {
    return crisisResult(input, earlyCrisis.matched, savedMemory, now);
  }

  let reply = "";
  let usedDeterministicPath = true;
  let modelCrisisFlag = Boolean(input.modelCrisisFlag);

  if (isWhereWasI(input.message)) {
    reply = answerWhereWasI(memory, recap);
  } else if (isForgotWhy(input.message)) {
    reply = answerForgotWhy(memory);
  } else if (isRememberCommand(input.message) && extracted.some((item) => item.kind === "remember")) {
    const note = extracted.find((item) => item.kind === "remember")!.content;
    reply = `Saved. I'll remember: ${note}. Next step: you can ask me for it later, or delete it from Saved notes.`;
  } else if (/\bi need a breather\b/i.test(input.message)) {
    reply = breatherReply();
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
  } else {
    reply = "I'm here. Next step: tell me one thing you need right now.";
  }

  const backupCrisis = detectCrisis({
    message: input.message,
    history: input.history,
    modelCrisisFlag,
  });
  if (backupCrisis.triggered) {
    return crisisResult(input, backupCrisis.matched, savedMemory, now);
  }

  const guarded = applyMedicalGuard(input.message, reply);
  reply = constrainReply(guarded.reply, input.fogState);

  return {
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
  };
}

function crisisResult(
  input: CompanionTurnInput,
  _matched: string[],
  savedMemory: MemoryItem[],
  now: Date,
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
  };
}

export function nextRecap(previous: string | null | undefined, userMessage: string): string {
  return buildRecap(previous, userMessage);
}
