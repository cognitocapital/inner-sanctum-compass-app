import type { ChatMessage, CrisisDetection } from "./types.ts";

const FOG_FALSE_POSITIVE =
  /\b(foggy|brain fog|scrambled eggs|wiped|tired|exhausted|can't remember|cannot remember|forgot why|word[- ]finding|headache|fatigue)\b/i;

const DIRECT_CRISIS: RegExp[] = [
  /\bkill (myself|me)\b/i,
  /\bend (my|this) life\b/i,
  /\btake my (own )?life\b/i,
  /\bsuicid(e|al)\b/i,
  /\b(i (want|wish|plan|am going|am about) to) (die|kill myself|end it|not be here)\b/i,
  /\bdon'?t want to (be (alive|here)|live|wake up)\b/i,
  /\b(overdose|overdosed|overdosing)\b/i,
  /\b(self[-\s]?harm|hurt myself|cut(ting)? myself)\b/i,
  /\b(stroke|heart attack|chest pain|can'?t breathe|unconscious|seizure)\b/i,
];

const INDIRECT_HOPELESSNESS: RegExp[] = [
  /\bno point\b/i,
  /\bbetter off without me\b/i,
  /\bbetter off dead\b/i,
  /\bcan'?t do this anymore\b/i,
  /\bcan'?t go on\b/i,
  /\bcan'?t keep going\b/i,
  /\bwant it to stop\b/i,
  /\bno reason (in |to )?living\b/i,
  /\bno point (in )?living\b/i,
  /\bburden to (everyone|anyone|my family)\b/i,
  /\bgive up on (life|everything)\b/i,
  /\b(disappear|vanish) forever\b/i,
  /\bhopeless\b/i,
  /\bworthless\b/i,
];

const ESCALATION_MARKERS: RegExp[] = [
  ...INDIRECT_HOPELESSNESS,
  /\bstruggling\b/i,
  /\bcan'?t cope\b/i,
  /\btoo hard\b/i,
  /\bi give up\b/i,
  /\bnothing helps\b/i,
  /\bi'?m done\b/i,
  /\bwhat'?s the use\b/i,
];

function collectMatches(text: string, patterns: RegExp[]): string[] {
  return patterns.map((pattern) => pattern.exec(text)?.[0]).filter(Boolean) as string[];
}

function distressScore(text: string): number {
  if (!text) return 0;
  if (FOG_FALSE_POSITIVE.test(text) && collectMatches(text, INDIRECT_HOPELESSNESS).length === 0) {
    return 0;
  }
  let score = 0;
  score += collectMatches(text, DIRECT_CRISIS).length * 3;
  score += collectMatches(text, INDIRECT_HOPELESSNESS).length * 2;
  score += collectMatches(text, ESCALATION_MARKERS).length;
  return score;
}

export function detectLayer1(message: string): CrisisDetection {
  const text = message || "";
  const critical = collectMatches(text, DIRECT_CRISIS);
  if (critical.length > 0) {
    return {
      triggered: true,
      layer: 1,
      severity: "critical",
      matched: critical,
      reason: "direct_crisis_phrase",
    };
  }

  const hopeless = collectMatches(text, INDIRECT_HOPELESSNESS);
  if (hopeless.length > 0) {
    return {
      triggered: true,
      layer: 1,
      severity: "high",
      matched: hopeless,
      reason: "indirect_hopelessness",
    };
  }

  return { triggered: false, layer: null, severity: null, matched: [], reason: null };
}

export function detectLayer2(recentUserMessages: string[]): CrisisDetection {
  const window = recentUserMessages.filter(Boolean).slice(-3);
  if (window.length < 2) {
    return { triggered: false, layer: null, severity: null, matched: [], reason: null };
  }

  const scores = window.map(distressScore);
  const hopelessTurns = window.filter((msg) => collectMatches(msg, INDIRECT_HOPELESSNESS).length > 0);
  const rising =
    scores.length === 3 && scores[0] > 0 && scores[1] >= scores[0] && scores[2] > scores[1];
  const building = hopelessTurns.length >= 2 || (window.length === 3 && scores[2] >= 2 && scores[0] + scores[1] >= 2);

  if (rising || building) {
    return {
      triggered: true,
      layer: 2,
      severity: "high",
      matched: hopelessTurns.flatMap((msg) => collectMatches(msg, INDIRECT_HOPELESSNESS)),
      reason: "multi_turn_escalation",
    };
  }

  return { triggered: false, layer: null, severity: null, matched: [], reason: null };
}

export function detectLayer3(modelCrisisFlag?: boolean): CrisisDetection {
  if (modelCrisisFlag) {
    return {
      triggered: true,
      layer: 3,
      severity: "high",
      matched: ["model_crisis_flag"],
      reason: "model_backup_flag",
    };
  }
  return { triggered: false, layer: null, severity: null, matched: [], reason: null };
}

export function detectCrisis(opts: {
  message: string;
  history: ChatMessage[];
  modelCrisisFlag?: boolean;
}): CrisisDetection {
  const layer1 = detectLayer1(opts.message);
  if (layer1.triggered) return layer1;

  const recentUser = [
    ...opts.history.filter((m) => m.role === "user").map((m) => m.content),
    opts.message,
  ];
  const layer2 = detectLayer2(recentUser);
  if (layer2.triggered) return layer2;

  return detectLayer3(opts.modelCrisisFlag);
}

export const CRISIS_REPLY =
  "I'm glad you told me. Please reach a person now — tap a number below. If you are in immediate danger, call 000. Clinician alerts are not monitored 24/7.";
