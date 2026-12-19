/** Gentle, no-guilt progress copy. Gaps never reset or punish. */

export const PRACTICES_LOGGED_LABEL = "Practices logged";
export const SESSIONS_COMPLETED_LABEL = "Sessions completed";

const GUILT_PATTERN =
  /\b(streak|missed[- ]day|you missed|don't break|do not break|keep your streak|failed|you forgot to|behind on|broken streak)\b/i;

export function returningPracticeCopy(_daysAway = 0): string {
  return "Welcome back. Start whenever you're ready.";
}

export function containsGuiltCopy(text: string): boolean {
  return GUILT_PATTERN.test(text);
}

export function practicesLoggedLabel(count: number): string {
  return `${count} ${count === 1 ? "practice" : "practices"} logged`;
}
