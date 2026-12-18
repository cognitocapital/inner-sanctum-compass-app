import type { AlertEmailPayload, ClinicianLink } from "./types.ts";
import { ALERT_EMAIL_COOLDOWN_MS } from "./types.ts";

export function canSelfAssignClinicianRole(): boolean {
  return false;
}

export function canReceiveAlerts(link: ClinicianLink): boolean {
  return Boolean(link.verified && link.linked && link.alertsOptIn && link.clinicianId);
}

export function eligibleAlertRecipients(links: ClinicianLink[]): ClinicianLink[] {
  return links.filter(canReceiveAlerts);
}

export function shouldSendAlertEmail(lastSentAt: string | null | undefined, now = new Date()): boolean {
  if (!lastSentAt) return true;
  const last = new Date(lastSentAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= ALERT_EMAIL_COOLDOWN_MS;
}

export function buildAlertEmail(opts: {
  to: string;
  who: string;
  when: string;
  link: string;
}): AlertEmailPayload {
  const text = [
    "A Phoenix companion safety alert needs your attention.",
    `Who: ${opts.who}`,
    `When: ${opts.when}`,
    `Open the in-app alert: ${opts.link}`,
    "This email does not include chat content. Alerts are not monitored 24/7.",
  ].join("\n");

  return {
    to: opts.to,
    subject: "Phoenix companion safety alert",
    text,
    who: opts.who,
    when: opts.when,
    link: opts.link,
  };
}

export function emailPayloadContainsTranscript(payload: AlertEmailPayload, transcript: string): boolean {
  if (!transcript.trim()) return false;
  return payload.text.toLowerCase().includes(transcript.trim().toLowerCase());
}

export type ClinicianVerificationStatus = "pending" | "verified" | "rejected";

export function redeemVerificationCode(opts: {
  code: string;
  codes: Array<{ code: string; usedAt: string | null; expiresAt: string }>;
  now?: Date;
}): { ok: boolean; reason?: string } {
  const now = opts.now ?? new Date();
  const match = opts.codes.find((row) => row.code === opts.code.trim().toUpperCase());
  if (!match) return { ok: false, reason: "Code not found" };
  if (match.usedAt) return { ok: false, reason: "Code already used" };
  if (new Date(match.expiresAt).getTime() < now.getTime()) return { ok: false, reason: "Code expired" };
  return { ok: true };
}
