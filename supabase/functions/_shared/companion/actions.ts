import type { FogState } from "./types.ts";
import { isLowLoad } from "./fog.ts";

export type CompanionActionType =
  | "breather"
  | "save_note"
  | "book_chapter"
  | "guided_session"
  | "appointment_prep";

export type CompanionAudienceKind = "survivor" | "carer";

export interface CompanionBookChapter {
  number: number;
  title: string;
  to: string;
}

export interface CompanionActionCard {
  type: CompanionActionType;
  title: string;
  body: string;
  cta: string;
  durationSeconds?: number;
  noteDraft?: string;
  chapterNumber?: number;
  chapterTitle?: string;
  chapterTo?: string;
  sessionType?: string;
}

export interface CompanionLaunchpadStarter {
  id: string;
  title: string;
  blurb: string;
  prompt: string;
}

export interface AgenticPayload {
  suggestedReplies: string[];
  actionCards: CompanionActionCard[];
}

export interface ModelAgenticFields {
  suggestedReplies?: unknown;
  actionType?: unknown;
  actionCards?: unknown;
}

/** Real memoir titles and routes copied from the app's book data. Do not invent titles. */
export const COMPANION_BOOK_CHAPTERS: CompanionBookChapter[] = [
  { number: 1, title: "Australia Day", to: "/chapter-1" },
  { number: 2, title: "Hospital Daze", to: "/chapter-2" },
  { number: 3, title: "The Gun to My Head", to: "/chapter-3" },
  { number: 4, title: "Finding My Footing", to: "/chapter-4" },
  { number: 5, title: "Choose Your Own Adventure", to: "/chapter-5" },
  { number: 6, title: "The Roller Coaster", to: "/chapter-6" },
  { number: 7, title: "Mind Games", to: "/chapter-7" },
  { number: 8, title: "Nourishing the Body", to: "/chapter-8" },
  { number: 9, title: "The Business Dilemma", to: "/chapter-9" },
  { number: 10, title: "A New Chapter", to: "/chapter-10" },
  { number: 11, title: "The Inner Work", to: "/chapter-11" },
  { number: 12, title: "Reclaiming Independence", to: "/chapter-12" },
  { number: 13, title: "The Power of Gratitude", to: "/chapter-13" },
  { number: 14, title: "The Universe's Message", to: "/chapter-14" },
  { number: 15, title: "Still Standing", to: "/chapter-15" },
  { number: 16, title: "Looking Forward", to: "/chapter-16" },
  { number: 17, title: "The Torch Rekindled", to: "/chapter-17" },
  { number: 18, title: "Unwritten Chapters", to: "/chapter-18" },
  { number: 19, title: "A New Resource", to: "/chapter-19" },
  { number: 20, title: "The Next Page", to: "/chapter-20" },
  { number: 21, title: "Acknowledgments", to: "/chapter-21" },
];

const ALLOWED_ACTION_TYPES: CompanionActionType[] = [
  "breather",
  "save_note",
  "book_chapter",
  "guided_session",
  "appointment_prep",
];

export const FOGGY_LAUNCHPAD: CompanionLaunchpadStarter[] = [
  {
    id: "fog_reset",
    title: "2-minute fog reset",
    blurb: "A quiet breath, right here.",
    prompt: "2-minute fog reset",
  },
  {
    id: "hold_thought",
    title: "Hold a thought for me",
    blurb: "Save it before it slips.",
    prompt: "Hold a thought for me",
  },
  {
    id: "tiny_step",
    title: "One tiny next step",
    blurb: "Just the next little while.",
    prompt: "One tiny next step",
  },
  {
    id: "steady_read",
    title: "Read me something steady",
    blurb: "A real chapter from the book.",
    prompt: "Read me something steady",
  },
];

export const STEADY_LAUNCHPAD: CompanionLaunchpadStarter[] = [
  {
    id: "plan_30",
    title: "Plan my next 30 minutes",
    blurb: "Pace it so you don't crash later.",
    prompt: "Plan my next 30 minutes",
  },
  {
    id: "hold_thought",
    title: "Hold a thought for me",
    blurb: "Catch it while it's here.",
    prompt: "Hold a thought for me",
  },
  {
    id: "appointment_prep",
    title: "Prep for my next appointment",
    blurb: "Gather notes you can take with you.",
    prompt: "Prep for my next appointment",
  },
  {
    id: "sit_chapter",
    title: "Sit with a chapter",
    blurb: "Open a real chapter from the book.",
    prompt: "Sit with a chapter",
  },
];

export const CARER_LAUNCHPAD: CompanionLaunchpadStarter[] = [
  {
    id: "wiped_help",
    title: "They're wiped out — how do I help?",
    blurb: "One practical thing, not a pep talk.",
    prompt: "They're wiped out — how do I help?",
  },
  {
    id: "without_hovering",
    title: "Helping without hovering",
    blurb: "Stay close without taking over.",
    prompt: "Helping without hovering",
  },
  {
    id: "eggshells",
    title: "Walking on eggshells",
    blurb: "Care without reading every mood.",
    prompt: "Walking on eggshells",
  },
  {
    id: "two_min_self",
    title: "Take 2 minutes for yourself",
    blurb: "A short pause that belongs to you.",
    prompt: "Take 2 minutes for yourself",
  },
];

export function launchpadStarters(
  fogState?: FogState | null,
  audience: CompanionAudienceKind = "survivor",
): CompanionLaunchpadStarter[] {
  if (audience === "carer") return CARER_LAUNCHPAD;
  return isLowLoad(fogState) ? FOGGY_LAUNCHPAD : STEADY_LAUNCHPAD;
}

export function chapterByNumber(number: number): CompanionBookChapter | null {
  return COMPANION_BOOK_CHAPTERS.find((chapter) => chapter.number === number) ?? null;
}

export function pickBookChapter(opts: {
  message?: string;
  fogState?: FogState | null;
  carerMode?: boolean;
}): CompanionBookChapter {
  const text = (opts.message || "").toLowerCase();
  if (opts.carerMode || /\b(carer|caring|hover|eggshell)/.test(text)) {
    return chapterByNumber(6)!;
  }
  if (/\b(food|eat|nourish|body|energy|crash|pacing|pace)\b/.test(text)) {
    return chapterByNumber(8)!;
  }
  if (/\b(gratitude|thank|small win)\b/.test(text)) {
    return chapterByNumber(13)!;
  }
  if (/\b(appointment|doctor|clinic)\b/.test(text)) {
    return chapterByNumber(16)!;
  }
  if (isLowLoad(opts.fogState) || /\b(fog|steady|wiped|scrambled)\b/.test(text)) {
    return chapterByNumber(15)!;
  }
  if (/\b(mind|memory|thought)\b/.test(text)) {
    return chapterByNumber(7)!;
  }
  return chapterByNumber(16)!;
}

export function bookChapterCard(chapter: CompanionBookChapter): CompanionActionCard {
  return {
    type: "book_chapter",
    title: chapter.title,
    body: `Chapter ${chapter.number} from What a Journey. Open it or listen when you're ready.`,
    cta: "Open chapter",
    chapterNumber: chapter.number,
    chapterTitle: chapter.title,
    chapterTo: chapter.to,
  };
}

export function breatherCard(seconds = 120): CompanionActionCard {
  const minutes = seconds >= 120 ? "2-minute" : "60-second";
  return {
    type: "breather",
    title: `${minutes} reset`,
    body: "Stay in the chat. Follow the circle. Stop anytime.",
    cta: seconds >= 120 ? "Start 2-min reset" : "Start 60-second reset",
    durationSeconds: seconds,
  };
}

export function saveNoteCard(draft?: string): CompanionActionCard {
  return {
    type: "save_note",
    title: "Hold this thought",
    body: draft?.trim()
      ? "This looks worth keeping. Save it to your notes?"
      : "Say it however it comes. I'll hold it in Saved notes.",
    cta: "Save to my notes",
    noteDraft: draft?.trim() || "",
  };
}

export function appointmentPrepCard(): CompanionActionCard {
  return {
    type: "appointment_prep",
    title: "Appointment Summary",
    body: "Gather a few notes you can read before you go. You confirm before anything is shared.",
    cta: "Open Appointment Summary",
  };
}

export function guidedSessionCard(sessionType = "sit_with_uncomfortable"): CompanionActionCard {
  return {
    type: "guided_session",
    title: "Sitting with the Uncomfortable",
    body: "A short guided sit. You can pause or stop whenever you need.",
    cta: "Start guided session",
    sessionType,
  };
}

export function parseSuggestedReplies(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const replies: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().replace(/\s+/g, " ");
    if (!trimmed || trimmed.length > 42) continue;
    if (!replies.includes(trimmed)) replies.push(trimmed);
    if (replies.length >= 3) break;
  }
  return replies;
}

export function parseActionType(value: unknown): CompanionActionType | null {
  if (typeof value !== "string") return null;
  return ALLOWED_ACTION_TYPES.includes(value as CompanionActionType)
    ? (value as CompanionActionType)
    : null;
}

function asCard(value: unknown): CompanionActionCard | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const type = parseActionType(raw.type);
  if (!type) return null;
  if (type === "book_chapter") {
    const number = Number(raw.chapterNumber);
    const chapter = chapterByNumber(number);
    if (!chapter) return null;
    return bookChapterCard(chapter);
  }
  if (type === "breather") {
    const seconds = Number(raw.durationSeconds) === 60 ? 60 : 120;
    return breatherCard(seconds);
  }
  if (type === "save_note") {
    return saveNoteCard(typeof raw.noteDraft === "string" ? raw.noteDraft : "");
  }
  if (type === "appointment_prep") return appointmentPrepCard();
  if (type === "guided_session") {
    const sessionType = typeof raw.sessionType === "string" ? raw.sessionType : "sit_with_uncomfortable";
    return guidedSessionCard(sessionType);
  }
  return null;
}

export function parseActionCards(value: unknown): CompanionActionCard[] {
  if (!Array.isArray(value)) return [];
  const cards: CompanionActionCard[] = [];
  for (const item of value) {
    const card = asCard(item);
    if (!card) continue;
    if (cards.some((existing) => existing.type === card.type && existing.title === card.title)) continue;
    cards.push(card);
    if (cards.length >= 2) break;
  }
  return cards;
}

export function cardFromActionType(
  type: CompanionActionType | null,
  opts: { message?: string; fogState?: FogState | null; carerMode?: boolean; noteDraft?: string },
): CompanionActionCard | null {
  if (!type) return null;
  if (type === "breather") return breatherCard(isLowLoad(opts.fogState) ? 120 : 120);
  if (type === "save_note") return saveNoteCard(opts.noteDraft);
  if (type === "book_chapter") return bookChapterCard(pickBookChapter(opts));
  if (type === "appointment_prep") return opts.carerMode ? null : appointmentPrepCard();
  if (type === "guided_session") return guidedSessionCard();
  return null;
}

function uniqueCards(cards: CompanionActionCard[]): CompanionActionCard[] {
  const out: CompanionActionCard[] = [];
  for (const card of cards) {
    if (out.some((item) => item.type === card.type)) continue;
    out.push(card);
    if (out.length >= 2) break;
  }
  return out;
}

function uniqueReplies(replies: string[]): string[] {
  const out: string[] = [];
  for (const reply of replies) {
    const trimmed = reply.trim();
    if (!trimmed || out.includes(trimmed)) continue;
    out.push(trimmed);
    if (out.length >= 3) break;
  }
  return out;
}

export function matchLaunchpadStarter(message: string): CompanionLaunchpadStarter | null {
  const text = message.trim().toLowerCase();
  const all = [...FOGGY_LAUNCHPAD, ...STEADY_LAUNCHPAD, ...CARER_LAUNCHPAD];
  return all.find((starter) => starter.prompt.toLowerCase() === text || starter.title.toLowerCase() === text) ?? null;
}

export function starterReply(opts: {
  message: string;
  fogState?: FogState | null;
  carerMode?: boolean;
}): { reply: string; cards: CompanionActionCard[]; suggestedReplies: string[] } | null {
  const starter = matchLaunchpadStarter(opts.message);
  const text = opts.message.trim().toLowerCase();

  if (opts.carerMode) {
    if (starter?.id === "wiped_help" || /\bwiped out\b/.test(text)) {
      return {
        reply: "A wiped-out day is heavy for both of you. Offer one practical thing, then let them rest. Next step: ask if they want water, quiet, or company.",
        cards: [],
        suggestedReplies: ["Helping without hovering", "Take 2 minutes for yourself", "Keep it smaller"],
      };
    }
    if (starter?.id === "without_hovering" || /\bwithout hovering\b/.test(text)) {
      return {
        reply: "Help lands better when you ask first. Quiet company often does more than a pep talk. Next step: offer one small thing, then wait.",
        cards: [],
        suggestedReplies: ["They're wiped out — how do I help?", "Walking on eggshells", "Take 2 minutes for yourself"],
      };
    }
    if (starter?.id === "eggshells" || /\beggshells\b/.test(text)) {
      return {
        reply: "Walking on eggshells wears you both down. You can care without reading every mood. Next step: ask one simple question, then give them room.",
        cards: [bookChapterCard(chapterByNumber(6)!)],
        suggestedReplies: ["Helping without hovering", "Take 2 minutes for yourself", "Try another angle"],
      };
    }
    if (starter?.id === "two_min_self" || /\b2 minutes for yourself\b/.test(text) || /\btwo minutes for yourself\b/.test(text)) {
      return {
        reply: "You cannot keep giving from an empty cup. Two quiet minutes still count. Next step: start the short reset below, just for you.",
        cards: [breatherCard(120)],
        suggestedReplies: ["Start 2-min breather", "I'm done", "Keep it smaller"],
      };
    }
    return null;
  }

  if (starter?.id === "fog_reset" || /\b2-minute fog reset\b/.test(text) || /\bstart 2-min breather\b/.test(text)) {
    return {
      reply: isLowLoad(opts.fogState)
        ? "Okay. We'll keep this small. Next step: follow the circle for two quiet minutes."
        : "Let's take two quiet minutes. Follow the circle, and stop anytime you need.",
      cards: [breatherCard(120)],
      suggestedReplies: ["Start 2-min breather", "Keep it smaller", "I'm done"],
    };
  }

  if (starter?.id === "hold_thought" || /\bhold a thought\b/.test(text) || /\bsave that note\b/.test(text)) {
    return {
      reply: isLowLoad(opts.fogState)
        ? "I've got it. Next step: say the thought, or tap save and type it on the card."
        : "Say it however it comes. I'll hold it so it doesn't slip.",
      cards: [saveNoteCard()],
      suggestedReplies: ["Save that note", "Hold a thought for me", "Keep it smaller"],
    };
  }

  if (starter?.id === "tiny_step" || /\bone tiny next step\b/.test(text)) {
    return {
      reply: isLowLoad(opts.fogState)
        ? "We'll pick one small thing. Next step: drink some water, then stop there."
        : "The next 15 to 30 minutes only need one gentle thing. Drink some water, then we can pick the next small step.",
      cards: [],
      suggestedReplies: ["Keep it smaller", "Start 2-min breather", "Hold a thought for me"],
    };
  }

  if (starter?.id === "steady_read" || /\bread me something steady\b/.test(text)) {
    const chapter = pickBookChapter({ message: opts.message, fogState: opts.fogState });
    return {
      reply: isLowLoad(opts.fogState)
        ? `Here's a steady chapter: ${chapter.title}. Next step: open it when you're ready.`
        : `Here's a steady chapter from the book: ${chapter.title}. Open it or listen when you're ready.`,
      cards: [bookChapterCard(chapter)],
      suggestedReplies: ["Sit with a chapter", "Keep it smaller", "Try another angle"],
    };
  }

  if (starter?.id === "plan_30" || /\bplan my next 30 minutes\b/.test(text)) {
    return {
      reply: "Keep the next 30 minutes small so you don't crash later. Pick one useful thing, then a short rest.",
      cards: [],
      suggestedReplies: ["Keep it smaller", "One tiny next step", "Hold a thought for me"],
    };
  }

  if (starter?.id === "appointment_prep" || /\bprep for my next appointment\b/.test(text)) {
    return {
      reply: "We can gather a few notes for your next appointment. You read them first, and nothing is shared until you confirm.",
      cards: [appointmentPrepCard()],
      suggestedReplies: ["Open Appointment Summary", "Hold a thought for me", "Keep it smaller"],
    };
  }

  if (starter?.id === "sit_chapter" || /\bsit with a chapter\b/.test(text)) {
    const chapter = pickBookChapter({ message: opts.message, fogState: opts.fogState ?? "okay" });
    return {
      reply: `Let's sit with ${chapter.title}. Open the chapter when you're ready. No rush.`,
      cards: [bookChapterCard(chapter)],
      suggestedReplies: ["Read me something steady", "Keep it smaller", "Try another angle"],
    };
  }

  return null;
}

export function defaultSuggestedReplies(opts: {
  fogState?: FogState | null;
  carerMode?: boolean;
  message?: string;
}): string[] {
  if (opts.carerMode) {
    return ["Helping without hovering", "Take 2 minutes for yourself", "Keep it smaller"];
  }
  if (isLowLoad(opts.fogState)) {
    return ["Start 2-min breather", "Hold a thought for me", "Keep it smaller"];
  }
  if (/\bappointment\b/i.test(opts.message || "")) {
    return ["Open Appointment Summary", "Hold a thought for me", "Keep it smaller"];
  }
  return ["Plan my next 30 minutes", "Hold a thought for me", "Try another angle"];
}

export function inferActionCards(opts: {
  message: string;
  reply: string;
  fogState?: FogState | null;
  carerMode?: boolean;
  medicalGuardApplied?: boolean;
}): CompanionActionCard[] {
  const text = `${opts.message} ${opts.reply}`.toLowerCase();
  const cards: CompanionActionCard[] = [];

  if (/\b(breath|breather|reset|ground|feet on the floor)\b/.test(text) || /\bi need a breather\b/.test(opts.message.toLowerCase())) {
    cards.push(breatherCard(120));
  }
  if (/\b(remember|save|note|don't forget|do not forget|hold a thought|slipped)\b/.test(text)) {
    const draftMatch = opts.message.match(/remember this[:\s-]+(.+)/i);
    cards.push(saveNoteCard(draftMatch?.[1] || ""));
  }
  if (/\b(chapter|book|read me|sit with)\b/.test(text)) {
    cards.push(bookChapterCard(pickBookChapter(opts)));
  }
  if (!opts.carerMode && /\bappointment\b/.test(text)) {
    cards.push(appointmentPrepCard());
  }
  if (/\bguided session\b/.test(text)) {
    cards.push(guidedSessionCard());
  }
  if (opts.medicalGuardApplied) {
    return uniqueCards(cards.filter((card) => card.type === "breather" || card.type === "save_note"));
  }
  return uniqueCards(cards);
}

export function buildAgenticPayload(opts: {
  message: string;
  reply: string;
  fogState?: FogState | null;
  carerMode?: boolean;
  crisis?: boolean;
  medicalGuardApplied?: boolean;
  model?: ModelAgenticFields | null;
}): AgenticPayload {
  if (opts.crisis) {
    return { suggestedReplies: [], actionCards: [] };
  }

  const starter = starterReply({
    message: opts.message,
    fogState: opts.fogState,
    carerMode: opts.carerMode,
  });

  const modelReplies = parseSuggestedReplies(opts.model?.suggestedReplies);
  const modelCards = parseActionCards(opts.model?.actionCards);
  const typedCard = cardFromActionType(parseActionType(opts.model?.actionType), {
    message: opts.message,
    fogState: opts.fogState,
    carerMode: opts.carerMode,
  });

  const inferred = inferActionCards(opts);
  let actionCards = uniqueCards([
    ...(starter?.cards || []),
    ...modelCards,
    ...(typedCard ? [typedCard] : []),
    ...inferred,
  ]);

  let suggestedReplies = uniqueReplies([
    ...modelReplies,
    ...(starter?.suggestedReplies || []),
    ...defaultSuggestedReplies(opts),
  ]).slice(0, 3);

  if (opts.medicalGuardApplied) {
    actionCards = actionCards.filter((card) => card.type === "breather" || card.type === "save_note");
    suggestedReplies = defaultSuggestedReplies(opts).slice(0, 3);
  }

  return {
    suggestedReplies: suggestedReplies.length >= 2 ? suggestedReplies : defaultSuggestedReplies(opts).slice(0, 3),
    actionCards,
  };
}

export function emptyAgenticPayload(): AgenticPayload {
  return { suggestedReplies: [], actionCards: [] };
}

export function chunkReplyForStream(reply: string, size = 18): string[] {
  const text = reply.trim();
  if (!text) return [];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + size);
    if (end < text.length) {
      const slice = text.slice(cursor, end + 12);
      const breakAt = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("."));
      if (breakAt > 4) end = cursor + breakAt + 1;
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks.filter(Boolean);
}
