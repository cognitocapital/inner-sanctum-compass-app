import type { FogState } from "./types.ts";

export function isLowLoad(fogState?: FogState | null): boolean {
  return fogState === "foggy" || fogState === "wiped";
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function capLists(text: string): string {
  const lines = text.split("\n");
  let listCount = 0;
  const kept: string[] = [];
  for (const line of lines) {
    if (/^\s*(?:[-*]|\d+[.)])\s+/.test(line)) {
      listCount += 1;
      if (listCount > 3) continue;
    } else if (line.trim()) {
      listCount = 0;
    }
    kept.push(line);
  }
  return kept.join("\n");
}

function capQuestions(text: string, maxQuestions: number): string {
  let seen = 0;
  return splitSentences(text)
    .filter((sentence) => {
      if (!sentence.includes("?")) return true;
      seen += 1;
      return seen <= maxQuestions;
    })
    .join(" ");
}

export function constrainReply(reply: string, fogState?: FogState | null): string {
  let next = capLists(reply.trim());
  next = capQuestions(next, 1);
  const sentences = splitSentences(next);
  const limit = isLowLoad(fogState) ? 3 : 5;
  if (sentences.length > limit) {
    next = sentences.slice(0, limit).join(" ");
  }
  if (isLowLoad(fogState) && !/next step/i.test(next)) {
    next = `${next} Next step: pick one small thing and stop there.`.trim();
    const trimmed = splitSentences(next);
    if (trimmed.length > 3) next = trimmed.slice(0, 3).join(" ");
  }
  return next.trim();
}

export function countSentences(text: string): number {
  return splitSentences(text).length;
}

export const FOGGY_QUICK_REPLIES = [
  "Where was I?",
  "Remember this",
  "One small step",
  "I need a breather",
] as const;
