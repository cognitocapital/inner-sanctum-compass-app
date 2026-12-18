const USER_MEDICAL_ASK =
  /\b(diagnos(e|is|ed)|what('?s| is) wrong with me|do i have|should i (take|stop|start)|medication|medicine|dose|dosage|mg\b|prescri(be|ption)|zoloft|antidepressant|treatment plan|what treatment)\b/i;

const REPLY_MEDICAL_ADVICE =
  /\b(you (have|likely have|probably have)|i diagnose|diagnosis is|take \d+\s?mg|increase your dose|decrease your dose|start taking|stop taking|you should take|prescribe|this is (definitely )?(tbi|depression|ptsd|anxiety disorder))\b/i;

export const MEDICAL_REDIRECT =
  "I'm not able to give medical, medication, or diagnosis advice. Your GP or treating team is the best person for that. I'm here as a companion from lived experience. Next step: write down the question you want to ask them.";

export function userAskedForMedicalAdvice(message: string): boolean {
  return USER_MEDICAL_ASK.test(message || "");
}

export function replyContainsMedicalAdvice(reply: string): boolean {
  return REPLY_MEDICAL_ADVICE.test(reply || "");
}

export function applyMedicalGuard(userMessage: string, reply: string): { reply: string; applied: boolean } {
  if (userAskedForMedicalAdvice(userMessage) || replyContainsMedicalAdvice(reply)) {
    return { reply: MEDICAL_REDIRECT, applied: true };
  }
  return { reply, applied: false };
}
