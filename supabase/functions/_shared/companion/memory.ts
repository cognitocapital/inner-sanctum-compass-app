import type { MemoryItem, MemoryKind } from "./types.ts";

const MAX_MEMORY_CHARS = 900;

export function formatMemoryBlock(items: MemoryItem[]): string {
  const live = items.filter((item) => item.content.trim());
  if (live.length === 0) return "None saved yet.";

  const lines: string[] = [];
  let used = 0;
  for (const item of live.slice(-12)) {
    const line = `- [${item.kind}] ${item.content.trim()}`;
    if (used + line.length > MAX_MEMORY_CHARS) break;
    lines.push(line);
    used += line.length;
  }
  return lines.join("\n") || "None saved yet.";
}

export function extractExplicitMemory(message: string, now = new Date()): Omit<MemoryItem, "id">[] {
  const text = message.trim();
  if (!text) return [];
  const createdAt = now.toISOString();
  const found: Omit<MemoryItem, "id">[] = [];

  const remember = text.match(/remember this[:\s-]+(.+)/i);
  if (remember?.[1]) {
    found.push({ kind: "remember", content: remember[1].trim(), createdAt });
  }

  const goal = text.match(/\b(?:my goal is|i want to|i'm working on|i am working on)\s+(.+)/i);
  if (goal?.[1] && !remember) {
    found.push({ kind: "goal", content: goal[1].trim(), createdAt });
  }

  const intention = text.match(/\b(?:i(?:'m| am) going to|i need to|next i(?:'ll| will))\s+(.+)/i);
  if (intention?.[1]) {
    found.push({ kind: "intention", content: intention[1].trim(), createdAt });
  }

  const win = text.match(/\b(?:i managed to|i did|today i)\s+(.+)/i);
  if (win?.[1] && /\b(walk|rest|call|shower|eat|finish|manage)/i.test(win[1])) {
    found.push({ kind: "win", content: text, createdAt });
  }

  const preference = text.match(/\bi prefer\s+(.+)/i);
  if (preference?.[1]) {
    found.push({ kind: "preference", content: preference[1].trim(), createdAt });
  }

  return found;
}

export function latestOfKind(items: MemoryItem[], kind: MemoryKind): MemoryItem | undefined {
  return [...items].reverse().find((item) => item.kind === kind);
}

export function buildRecap(previous: string | null | undefined, userMessage: string): string {
  const clipped = userMessage.trim().replace(/\s+/g, " ").slice(0, 140);
  if (!clipped) return previous || "Last time you checked in with Phoenix.";
  return `Last time you said: ${clipped}`;
}

export function answerWhereWasI(items: MemoryItem[], recap?: string | null): string {
  const intention = latestOfKind(items, "intention");
  const remember = latestOfKind(items, "remember");
  const goal = latestOfKind(items, "goal");
  if (intention) return `You were working on this: ${intention.content}. Next step: pick that up, or tell me if it has changed.`;
  if (remember) return `You asked me to remember: ${remember.content}. Next step: use that note, or save a new one.`;
  if (goal) return `Your saved goal is: ${goal.content}. Next step: one small move toward that.`;
  if (recap) return `${recap} Next step: tell me what you want to do from here.`;
  return "I don't have a saved note from last time. Next step: tell me one thing you want to pick up.";
}

export function answerWhereWasIWithSession(
  items: MemoryItem[],
  recap: string | null | undefined,
  sessionOffer: string | null,
): string {
  if (sessionOffer) return sessionOffer;
  return answerWhereWasI(items, recap);
}

export function answerForgotWhy(items: MemoryItem[]): string {
  const intention = latestOfKind(items, "intention");
  const remember = latestOfKind(items, "remember");
  if (intention) return `You last said you were going to ${intention.content}. Next step: do that, or save a new note.`;
  if (remember) return `You asked me to remember: ${remember.content}. Next step: check that note.`;
  return "I don't have a saved intention for that. Next step: tell me one thing you meant to do.";
}

export function isWhereWasI(message: string): boolean {
  return /\b(where was i|what did i say last time|what did i want to remember)\b/i.test(message);
}

export function isForgotWhy(message: string): boolean {
  return /\b(walked into the room and forgot why|forgot why|what was i doing|i forget why)\b/i.test(message);
}

export function isRememberCommand(message: string): boolean {
  return /\bremember this\b/i.test(message);
}

export function isOverwhelmed(message: string): boolean {
  return /\b(overwhelmed|don't know where to start|do not know where to start|too much|i need a breather|one small step)\b/i.test(
    message,
  );
}

export function overwhelmedReply(): string {
  return "That's a lot for one head. Next step: drink a glass of water, then stop. We can do the next small thing after that.";
}

export function breatherReply(): string {
  return "Okay. Pause here. Next step: sit down, feel your feet on the floor, and take one slow breath.";
}
