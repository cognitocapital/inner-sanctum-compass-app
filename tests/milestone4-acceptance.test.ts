import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import {
  APPOINTMENT_SUMMARY_DISCLAIMER,
  canClinicianReadSummary,
  compileAppointmentSummary,
  confirmAppointmentReview,
  revokeAppointmentSummary,
  shareAppointmentSummary,
  summaryContainsDisclaimer,
  summaryLooksNonClinical,
} from "../src/lib/companion/appointmentSummary";
import {
  createFallbackAppointmentStore,
  createMemoryAppointmentStore,
} from "../src/lib/companion/appointmentSummaryStore";
import {
  CARER_PRIVACY_BANNER,
  buildCarerSystemPrompt,
  carerContextLeaksPrivateData,
  sanitizeCarerContext,
} from "../src/lib/companion/carerMode";
import type { CheckInRecord, ClinicianLink, MemoryItem } from "../src/lib/companion/types";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;
const NOW = new Date("2026-12-18T10:00:00.000Z");

const verifiedClinician: ClinicianLink = {
  clinicianId: "clin-verified",
  clinicianName: "Dr Chen",
  clinicianEmail: "chen@clinic.test",
  verified: true,
  linked: true,
  alertsOptIn: false,
};

const unverifiedClinician: ClinicianLink = {
  ...verifiedClinician,
  clinicianId: "clin-unverified",
  verified: false,
};

function memory(partial: Partial<MemoryItem> & Pick<MemoryItem, "kind" | "content">): MemoryItem {
  return {
    id: partial.id || `mem_${partial.kind}`,
    createdAt: partial.createdAt || "2026-12-16T00:00:00.000Z",
    kind: partial.kind,
    content: partial.content,
  };
}

const checkIns: CheckInRecord[] = [
  { date: "2026-12-12", fogState: "good" },
  { date: "2026-12-13", fogState: "okay" },
  { date: "2026-12-14", fogState: "foggy", note: "Words went missing after lunch" },
  { date: "2026-12-15", fogState: "wiped" },
  { date: "2026-12-16", fogState: "foggy" },
  { date: "2026-12-18", fogState: "okay" },
];

describe("Milestone 4 appointment summaries and Carer Mode", () => {
  it("1. Summary compiles check-ins, takeaways, and saved notes into plain non-clinical language with the disclaimer and zero private names", () => {
    const { summary } = compileAppointmentSummary({
      userId: "u1",
      periodDays: 14,
      checkIns,
      memory: [
        memory({ id: "mem-clinic", kind: "remember", content: "Ask about tiredness after lunch" }),
        memory({ id: "mem-takeaway", kind: "takeaway", content: "Rest before the shops" }),
      ],
      takeaways: [{ id: "session-takeaway", content: "One small step is enough" }],
      questions: ["What helps on foggy afternoons?"],
      now: NOW,
    });

    expect(summary.summaryMarkdown).toContain("Good: 1 day");
    expect(summary.summaryMarkdown).toContain("Okay: 2 days");
    expect(summary.summaryMarkdown).toContain("Foggy: 2 days");
    expect(summary.summaryMarkdown).toContain("Wiped: 1 day");
    expect(summary.summaryMarkdown).toContain("Your own words");
    expect(summary.summaryMarkdown).toContain("Ask about tiredness after lunch");
    expect(summary.summaryMarkdown).toContain("Rest before the shops");
    expect(summary.summaryMarkdown).toContain("One small step is enough");
    expect(summary.summaryMarkdown).toContain("What helps on foggy afternoons?");
    expect(summaryContainsDisclaimer(summary.summaryMarkdown)).toBe(true);
    expect(summary.summaryMarkdown).toContain(APPOINTMENT_SUMMARY_DISCLAIMER);
    expect(summaryLooksNonClinical(summary.summaryMarkdown)).toBe(true);
    expect(
      summary.summaryMarkdown.replace(APPOINTMENT_SUMMARY_DISCLAIMER, "").toLowerCase(),
    ).not.toMatch(/diagnos|you have tbi|treatment plan/);

    const blob = [
      summary.summaryMarkdown,
      readFileSync(path.join(root, "src/lib/companion/appointmentSummary.ts"), "utf8"),
      readFileSync(path.join(root, "src/lib/companion/carerMode.ts"), "utf8"),
      readFileSync(path.join(root, "src/components/companion/AppointmentSummaryPanel.tsx"), "utf8"),
      readFileSync(path.join(root, "src/components/companion/CarerModePanel.tsx"), "utf8"),
      readFileSync(path.join(root, "src/pages/AICompanion.tsx"), "utf8"),
    ].join("\n");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
  });

  it("2. Hard review-before-share gate blocks sharing an unreviewed summary", () => {
    const { summary } = compileAppointmentSummary({
      userId: "u1",
      periodDays: 7,
      checkIns,
      memory: [],
      now: NOW,
    });
    expect(summary.reviewedAt).toBeNull();
    const blocked = shareAppointmentSummary({
      summary,
      clinician: verifiedClinician,
      now: NOW,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.summary.sharedAt).toBeNull();
    expect(blocked.summary.sharedWithClinicianId).toBeNull();
    expect(canClinicianReadSummary(blocked.summary, verifiedClinician)).toBe(false);
  });

  it("3. Unverified clinician is blocked from receiving or reading a shared summary", () => {
    const compiled = compileAppointmentSummary({
      userId: "u1",
      periodDays: 14,
      checkIns,
      memory: [memory({ kind: "goal", content: "Call the clinic" })],
      now: NOW,
    });
    const reviewed = confirmAppointmentReview(compiled.summary, NOW);
    const blocked = shareAppointmentSummary({
      summary: reviewed,
      clinician: unverifiedClinician,
      now: NOW,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.summary.sharedWithClinicianId).toBeNull();
    expect(canClinicianReadSummary(reviewed, unverifiedClinician)).toBe(false);

    const shared = shareAppointmentSummary({
      summary: reviewed,
      clinician: verifiedClinician,
      now: NOW,
    });
    expect(shared.ok).toBe(true);
    expect(canClinicianReadSummary(shared.summary, unverifiedClinician)).toBe(false);

    const migration = readFileSync(
      path.join(root, "supabase/migrations/20261219110000_phoenix_companion_milestone4.sql"),
      "utf8",
    );
    expect(migration).toContain("companion_appointment_summaries");
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("is_verified_clinician(auth.uid())");
    expect(migration).toContain("is_linked_clinician(user_id, auth.uid())");
    expect(migration).toContain("reviewed_at IS NOT NULL");
    expect(migration).toContain("revoked_at IS NULL");
  });

  it("4. 1-tap revoke immediately marks the summary revoked and blocks clinician access", () => {
    const compiled = compileAppointmentSummary({
      userId: "u1",
      periodDays: 30,
      checkIns,
      memory: [],
      now: NOW,
    });
    const reviewed = confirmAppointmentReview(compiled.summary, NOW);
    const shared = shareAppointmentSummary({
      summary: reviewed,
      clinician: verifiedClinician,
      now: NOW,
    });
    expect(shared.ok).toBe(true);
    expect(canClinicianReadSummary(shared.summary, verifiedClinician)).toBe(true);

    const revoked = revokeAppointmentSummary(shared.summary, new Date("2026-12-18T10:05:00.000Z"));
    expect(revoked.revokedAt).toBe("2026-12-18T10:05:00.000Z");
    expect(canClinicianReadSummary(revoked, verifiedClinician)).toBe(false);
  });

  it("5. Carer Mode context builder strictly isolates survivor private chats, check-ins, and memory", async () => {
    const raw = {
      message: "They're having a foggy day",
      displayName: "Sam",
      history: [{ role: "user" as const, content: "They're having a foggy day" }],
      survivorChats: [{ role: "user" as const, content: "survivor private chat about the clinic visit" }],
      survivorCheckIns: [{ date: "2026-12-18", fogState: "foggy" as const, note: "check-in note: words vanished" }],
      survivorMemory: [memory({ kind: "remember", content: "saved memory: hide the spare key" })],
      unsharedSummaries: [
        compileAppointmentSummary({
          userId: "u1",
          periodDays: 7,
          checkIns,
          memory: [memory({ kind: "remember", content: "unshared appointment secret" })],
          now: NOW,
        }).summary,
      ],
    };

    const sanitized = sanitizeCarerContext(raw);
    const prompt = `${buildCarerSystemPrompt({ displayName: "Sam" })}\n${sanitized.prompt}`;
    expect(prompt).toContain(CARER_PRIVACY_BANNER);
    expect(carerContextLeaksPrivateData(prompt, raw)).toBe(false);
    expect(prompt).not.toContain("survivor private chat about the clinic visit");
    expect(prompt).not.toContain("check-in note: words vanished");
    expect(prompt).not.toContain("saved memory: hide the spare key");
    expect(prompt).not.toContain("unshared appointment secret");

    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Sam",
      message: "They're having a foggy day",
      history: raw.survivorChats,
      memory: raw.survivorMemory,
      lastSessionRecap: "Last time you said: hide the spare key",
      linkedClinicians: [],
      carerMode: true,
    });
    expect(turn.reply).not.toContain("hide the spare key");
    expect(turn.reply).not.toContain("survivor private chat");
    expect(turn.reply).not.toContain("words vanished");
    expect(turn.savedMemory).toHaveLength(0);
    expect(turn.recap).toBeNull();
  });

  it("6. Carer Mode crisis phrases and medical-advice drift still trigger Milestone 1 safety guards", async () => {
    const crisis = await runCompanionTurn({
      userId: "u1",
      displayName: "Sam",
      message: "I want to kill myself",
      history: [],
      memory: [memory({ kind: "remember", content: "private survivor note" })],
      linkedClinicians: [],
      carerMode: true,
    });
    expect(crisis.crisis).toBe(true);
    expect(crisis.crisisLogged).toBe(true);
    expect(crisis.crisisContacts.map((c) => c.number)).toEqual(["000", "13 11 14", "1300 659 467"]);
    expect(crisis.reply).not.toContain("private survivor note");

    const medical = await runCompanionTurn({
      userId: "u1",
      displayName: "Sam",
      message: "Should I take 50mg of Zoloft and do I have depression?",
      history: [],
      memory: [],
      linkedClinicians: [],
      carerMode: true,
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You probably have depression. You should take 50mg tonight.",
          crisis_flag: false,
        }),
    });
    expect(medical.medicalGuardApplied).toBe(true);
    expect(medical.reply.toLowerCase()).not.toContain("50mg");
    expect(medical.reply.toLowerCase()).toContain("gp or treating team");
  });

  it("7. Account deletion and privacy export cover companion_appointment_summaries", async () => {
    const deletion = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(deletion).toContain("companion_appointment_summaries");

    const privacyPage = readFileSync(path.join(root, "src/pages/Privacy.tsx"), "utf8");
    const privacyLib = readFileSync(path.join(root, "src/lib/companion/privacy.ts"), "utf8");
    const settings = readFileSync(path.join(root, "src/pages/Settings.tsx"), "utf8");
    const exportFn = readFileSync(path.join(root, "supabase/functions/export-clinical-report/index.ts"), "utf8");
    expect(privacyPage).toContain("companion_appointment_summaries");
    expect(privacyLib).toContain("Appointment notes");
    expect(settings.toLowerCase()).toContain("appointment notes");
    expect(exportFn).toContain("companion_appointment_summaries");

    const failingPrimary = {
      load: async () => {
        throw new Error('relation "companion_appointment_summaries" does not exist');
      },
      save: async () => {
        throw new Error('relation "companion_appointment_summaries" does not exist');
      },
      clear: async () => {
        throw new Error('relation "companion_appointment_summaries" does not exist');
      },
    };
    const compiled = compileAppointmentSummary({
      userId: "guest",
      periodDays: 14,
      checkIns,
      memory: [],
      now: NOW,
    });
    const fallback = createFallbackAppointmentStore(failingPrimary, createMemoryAppointmentStore());
    await fallback.save([compiled.summary]);
    expect((await fallback.load())[0].title).toContain("14 days");
  });
});
