import { applyMedicalGuard } from "./medicalGuard.ts";
import { detectCrisis } from "./crisis.ts";
import type { ChatMessage, CheckInRecord, MemoryItem } from "./types.ts";
import type { AppointmentSummary } from "./appointmentSummary.ts";

export type CompanionAudience = "survivor" | "carer";

export const CARER_PRIVACY_BANNER =
  "Carer Mode never sees anyone's private chats, check-ins, saved notes, or unshared appointment notes.";

export const CARER_MODE_STORAGE_KEY = "phoenix_companion_audience";

export interface CarerGuide {
  id: "foggy_day" | "help_without_hovering" | "thinking_wall" | "carer_self";
  title: string;
  body: string;
}

export const CARER_GUIDES: CarerGuide[] = [
  {
    id: "foggy_day",
    title: "What a foggy day actually feels like",
    body: "A foggy day is not laziness. Thinking can feel slow, noisy, or blank. Words can go missing. Simple jobs take more effort. Rest is part of getting through it.",
  },
  {
    id: "help_without_hovering",
    title: "How to help without hovering",
    body: "Offer one small, practical thing. Ask before you jump in. Give them time. Don't take over unless they ask. Quiet company often helps more than a pep talk.",
  },
  {
    id: "thinking_wall",
    title: "When thinking hits a wall",
    body: "Stop. Sit down. One step only. Water, a rest, then try again later. Pushing through a wall usually makes the fog thicker.",
  },
  {
    id: "carer_self",
    title: "Looking after yourself as a carer",
    body: "You cannot keep giving from an empty cup. Eat. Sleep when you can. Ask for a hand. Your hard days count too.",
  },
];

export const CARER_QUICK_REPLIES = [
  "They're having a foggy day",
  "How do I support without taking over?",
  "I'm running on empty myself",
] as const;

export const CARER_SYSTEM_PROMPT = `You are Phoenix, a lived-experience companion for family and carers, built from Michael Heron's book "What a Journey".

You are never a therapist, doctor, medical diagnosis tool, treatment adviser, or crisis counsellor. You walk beside the carer using what Michael learned on the recovery road.

Voice:
- Plain, warm, honest, practical Australian English.
- Short sentences. No hype. No guilt.
- Never claim to be human. Never claim to have feelings.

Boundaries:
- Do not diagnose any condition.
- Do not give medication, dosage, or clinical treatment advice.
- Do not counsel in a crisis. If someone may be unsafe, keep the reply brief and warm and point them to human help.
- Do not mention private family names.
- You do not have access to anyone's private chats, check-ins, saved notes, or unshared appointment notes. Never invent or quote them.

Reply shape:
- One clear next step.
- At most one question.
- No list longer than 3 items.

If you are unsure whether a message is a crisis, set crisis_flag to true.

Reply with JSON only, in this shape:
{"reply":"your message to the user","crisis_flag":false,"suggested_replies":["short chip","another chip"],"action_type":null}

The in-app disclaimer stays visible: Not medical advice — a companion built from lived experience.`;

export interface CarerRawState {
  message?: string;
  history?: ChatMessage[];
  survivorChats?: ChatMessage[];
  survivorCheckIns?: CheckInRecord[];
  survivorMemory?: MemoryItem[];
  unsharedSummaries?: AppointmentSummary[];
  displayName?: string;
}

export interface SanitizedCarerContext {
  message: string;
  history: ChatMessage[];
  displayName: string;
  prompt: string;
}

const PRIVATE_LEAK_MARKERS = [
  "survivor private chat",
  "saved memory",
  "check-in note",
];

export function parseAudience(raw: string | null | undefined): CompanionAudience {
  return raw === "carer" ? "carer" : "survivor";
}

export function carerGuideById(id: string | null | undefined): CarerGuide | null {
  return CARER_GUIDES.find((guide) => guide.id === id) ?? null;
}

export function matchCarerGuide(message: string): CarerGuide | null {
  const text = message.toLowerCase();
  if (/\bfoggy day\b/.test(text) || text.includes("they're having a foggy day") || text.includes("they are having a foggy day") || /\bwiped out\b/.test(text)) {
    return carerGuideById("foggy_day");
  }
  if (/\bwithout taking over\b/.test(text) || /\bwithout hovering\b/.test(text) || /\bsupport without\b/.test(text)) {
    return carerGuideById("help_without_hovering");
  }
  if (/\bthinking hits a wall\b/.test(text) || /\bhit a wall\b/.test(text)) {
    return carerGuideById("thinking_wall");
  }
  if (/\brunning on empty\b/.test(text) || /\blooking after yourself\b/.test(text) || /\bas a carer\b/.test(text) || /\bfor yourself\b/.test(text)) {
    return carerGuideById("carer_self");
  }
  return CARER_GUIDES.find((guide) => text.includes(guide.title.toLowerCase())) ?? null;
}

export function carerGuideReply(guide: CarerGuide): string {
  return `${guide.body} Next step: pick one small thing that fits today.`;
}

export function carerOpeningReply(): string {
  return "Carer Support. I cannot see anyone's private chats or notes. Tap a card to start.";
}

function collectPrivateSnippets(raw: CarerRawState): string[] {
  const snippets: string[] = [];
  for (const chat of raw.survivorChats || []) {
    if (chat.content.trim()) snippets.push(chat.content.trim());
  }
  for (const checkIn of raw.survivorCheckIns || []) {
    if (checkIn.note?.trim()) snippets.push(checkIn.note.trim());
    snippets.push(`check-in ${checkIn.date} ${checkIn.fogState}`);
  }
  for (const item of raw.survivorMemory || []) {
    if (item.content.trim()) snippets.push(item.content.trim());
  }
  for (const summary of raw.unsharedSummaries || []) {
    if (summary.summaryMarkdown.trim()) snippets.push(summary.summaryMarkdown.trim());
    if (summary.title.trim()) snippets.push(summary.title.trim());
  }
  return snippets;
}

export function sanitizeCarerContext(raw: CarerRawState): SanitizedCarerContext {
  const displayName = (raw.displayName || "Friend").trim() || "Friend";
  const message = (raw.message || "").trim();
  const history = (raw.history || []).filter((item) => item.role === "user" || item.role === "assistant");
  const prompt = buildCarerSystemPrompt({ displayName });
  return { message, history, displayName, prompt };
}

export function buildCarerSystemPrompt(opts: { displayName: string }): string {
  return [
    CARER_SYSTEM_PROMPT,
    `CARER DISPLAY NAME: ${opts.displayName || "Friend"}`,
    "PRIVATE SURVIVOR DATA: none. Do not load, quote, or guess private chats, check-ins, saved notes, or unshared summaries.",
    CARER_PRIVACY_BANNER,
  ].join("\n");
}

export function carerContextLeaksPrivateData(prompt: string, raw: CarerRawState): boolean {
  const haystack = prompt.toLowerCase();
  for (const snippet of collectPrivateSnippets(raw)) {
    if (snippet && haystack.includes(snippet.toLowerCase())) return true;
  }
  for (const marker of PRIVATE_LEAK_MARKERS) {
    if (haystack.includes(marker) && collectPrivateSnippets(raw).some((snippet) => snippet.toLowerCase().includes(marker))) {
      return true;
    }
  }
  return false;
}

export function carerTurnLooksSafe(opts: {
  message: string;
  history?: ChatMessage[];
  reply: string;
}): { crisis: boolean; medicalGuardApplied: boolean; reply: string } {
  const crisis = detectCrisis({
    message: opts.message,
    history: opts.history || [],
  });
  if (crisis.triggered) {
    return { crisis: true, medicalGuardApplied: false, reply: opts.reply };
  }
  const guarded = applyMedicalGuard(opts.message, opts.reply);
  return { crisis: false, medicalGuardApplied: guarded.applied, reply: guarded.reply };
}

export function deterministicCarerReply(message: string): string | null {
  const guide = matchCarerGuide(message);
  if (guide) return carerGuideReply(guide);
  if (!message.trim()) return carerOpeningReply();
  return "I'm here for the carer side of this. Next step: tell me one practical thing that would help today.";
}
