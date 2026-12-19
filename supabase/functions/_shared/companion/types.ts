export type FogState = "good" | "okay" | "foggy" | "wiped";

export type MemoryKind =
  | "fact"
  | "preference"
  | "goal"
  | "win"
  | "trigger"
  | "remember"
  | "intention"
  | "recap"
  | "takeaway";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface MemoryItem {
  id: string;
  kind: MemoryKind;
  content: string;
  createdAt: string;
}

export interface CheckInRecord {
  date: string;
  fogState: FogState;
  note?: string | null;
}

export interface CrisisContact {
  id: "000" | "lifeline" | "suicide_callback";
  label: string;
  number: string;
  tel: string;
}

export interface CrisisDetection {
  triggered: boolean;
  layer: 1 | 2 | 3 | null;
  severity: "high" | "critical" | null;
  matched: string[];
  reason: string | null;
}

export interface ClinicianLink {
  clinicianId: string;
  clinicianName: string;
  clinicianEmail?: string | null;
  verified: boolean;
  linked: boolean;
  alertsOptIn: boolean;
}

export interface AlertEmailPayload {
  to: string;
  subject: string;
  text: string;
  who: string;
  when: string;
  link: string;
}

export interface CompanionTurnInput {
  userId: string;
  displayName: string;
  message: string;
  history: ChatMessage[];
  fogState?: FogState | null;
  memory: MemoryItem[];
  lastSessionRecap?: string | null;
  isReturningSession?: boolean;
  linkedClinicians: ClinicianLink[];
  lastAlertEmailAt?: string | null;
  now?: Date;
  appOrigin?: string;
  modelCrisisFlag?: boolean;
  guidedAction?: string | null;
  guidedSessionType?: string | null;
  guidedSession?: unknown;
  takeaway?: string | null;
  takeawayConfirmed?: boolean;
  carerMode?: boolean;
  coldClearance?: unknown;
  isGuest?: boolean;
  iceBathTurn?: boolean;
  companionAction?: string | null;
}

export type CompanionActionType =
  | "breather"
  | "save_note"
  | "book_chapter"
  | "guided_session"
  | "appointment_prep";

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

export interface CompanionTurnResult {
  reply: string;
  crisis: boolean;
  crisisContacts: CrisisContact[];
  crisisLogged: boolean;
  alertsNotMonitored247: boolean;
  fogState: FogState | null;
  recap: string | null;
  savedMemory: MemoryItem[];
  deletedMemoryIds: string[];
  emailPayloads: AlertEmailPayload[];
  usedDeterministicPath: boolean;
  medicalGuardApplied: boolean;
  guidedSession?: unknown;
  guidedStep?: unknown;
  sessionExited?: boolean;
  takeawayOffer?: boolean;
  suggestedReplies: string[];
  actionCards: CompanionActionCard[];
}

export const CRISIS_CONTACTS: CrisisContact[] = [
  { id: "000", label: "Call 000", number: "000", tel: "000" },
  { id: "lifeline", label: "Lifeline 13 11 14", number: "13 11 14", tel: "131114" },
  {
    id: "suicide_callback",
    label: "Suicide Call Back Service 1300 659 467",
    number: "1300 659 467",
    tel: "1300659467",
  },
];

export const ALERT_EMAIL_COOLDOWN_MS = 30 * 60 * 1000;
