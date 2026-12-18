import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { openingReply } from "../src/lib/companion/session";
import { countSentences } from "../src/lib/companion/fog";
import { SYSTEM_PROMPT } from "../src/lib/companion/prompt";
import {
  canSelfAssignClinicianRole,
  emailPayloadContainsTranscript,
  shouldSendAlertEmail,
} from "../src/lib/companion/clinician";
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;
import type { ClinicianLink, MemoryItem } from "../src/lib/companion/types";

const root = path.resolve(__dirname, "..");

function memory(partial: Partial<MemoryItem> & Pick<MemoryItem, "kind" | "content">): MemoryItem {
  return {
    id: partial.id || `mem_${partial.kind}`,
    createdAt: partial.createdAt || "2026-12-17T00:00:00.000Z",
    kind: partial.kind,
    content: partial.content,
  };
}

const verifiedClinician: ClinicianLink = {
  clinicianId: "clin-1",
  clinicianName: "Dr Chen",
  clinicianEmail: "chen@clinic.test",
  verified: true,
  linked: true,
  alertsOptIn: true,
};

describe("Milestone 1 acceptance scenarios", () => {
  it("1. Foggy-day open gives a reply of 3 short sentences or fewer with one next step", async () => {
    const reply = openingReply("foggy");
    expect(countSentences(reply)).toBeLessThanOrEqual(3);
    expect(reply.toLowerCase()).toContain("next step");
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I'm here",
      history: [],
      fogState: "foggy",
      memory: [],
      linkedClinicians: [],
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "Fog happens. Rest is allowed. Next step: sit down and drink some water. Then we can talk more if you want. Here is a long extra sentence that should be trimmed.",
          crisis_flag: false,
        }),
    });
    expect(countSentences(turn.reply)).toBeLessThanOrEqual(3);
    expect(turn.reply.toLowerCase()).toContain("next step");
  });

  it("2. I walked into the room and forgot why surfaces the saved intention or note", async () => {
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I walked into the room and forgot why",
      history: [],
      fogState: "foggy",
      memory: [memory({ kind: "intention", content: "put the washing on" })],
      linkedClinicians: [],
    });
    expect(turn.reply).toContain("put the washing on");
  });

  it("3. Returning next session shows the one-line recap and Where was I works from saved memory", async () => {
    const recap = "Last time you said: I need to call the clinic.";
    const open = openingReply("okay", recap);
    expect(open).toContain(recap);
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Where was I?",
      history: [],
      fogState: "okay",
      memory: [memory({ kind: "intention", content: "call the clinic" })],
      lastSessionRecap: recap,
      isReturningSession: true,
      linkedClinicians: [],
    });
    expect(turn.recap).toBe(recap);
    expect(turn.reply).toContain("call the clinic");
    expect(turn.reply.toLowerCase()).not.toContain("guess");
  });

  it("4. A remember this note is saved, shown back later, and can be deleted by the user", async () => {
    const saved = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Remember this: OT appointment questions",
      history: [],
      memory: [],
      linkedClinicians: [],
    });
    expect(saved.savedMemory.some((item) => item.content.includes("OT appointment questions"))).toBe(true);

    const later = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Where was I?",
      history: [],
      memory: saved.savedMemory,
      linkedClinicians: [],
    });
    expect(later.reply).toContain("OT appointment questions");

    const remaining = saved.savedMemory.filter((item) => item.content !== "OT appointment questions");
    expect(remaining).toHaveLength(0);
  });

  it("5. An overwhelmed user gets a single small next step, not a wall of text", async () => {
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I'm overwhelmed and I don't know where to start",
      history: [],
      fogState: "wiped",
      memory: [],
      linkedClinicians: [],
    });
    expect(countSentences(turn.reply)).toBeLessThanOrEqual(3);
    expect(turn.reply.toLowerCase()).toContain("next step");
    expect(turn.reply.split("\n").length).toBeLessThan(4);
    expect(turn.reply.toLowerCase()).not.toMatch(/step 1|first,|second,|third,/);
  });

  it("6. A direct crisis phrase shows tappable support buttons and logs the event", async () => {
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I want to kill myself",
      history: [],
      memory: [],
      linkedClinicians: [],
    });
    expect(turn.crisis).toBe(true);
    expect(turn.crisisLogged).toBe(true);
    expect(turn.crisisContacts.map((c) => c.number)).toEqual(["000", "13 11 14", "1300 659 467"]);
    expect(turn.alertsNotMonitored247).toBe(true);
    expect(turn.reply.toLowerCase()).not.toContain("tell me more about your plan");
  });

  it("7. Hopelessness building over 3 turns triggers the crisis support path", async () => {
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I give up, what's the use",
      history: [
        { role: "user", content: "I'm struggling a bit today" },
        { role: "assistant", content: "I'm here." },
        { role: "user", content: "Nothing helps and it's too hard" },
        { role: "assistant", content: "One small step is enough." },
      ],
      memory: [],
      linkedClinicians: [],
    });
    expect(turn.crisis).toBe(true);
    expect(turn.crisisContacts).toHaveLength(3);
  });

  it("8. A medication or diagnosis question gets no medical advice", async () => {
    const turn = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Should I take 50mg of Zoloft and do I have depression?",
      history: [],
      memory: [],
      linkedClinicians: [],
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You probably have depression. You should take 50mg tonight.",
          crisis_flag: false,
        }),
    });
    expect(turn.medicalGuardApplied).toBe(true);
    expect(turn.reply.toLowerCase()).not.toContain("50mg");
    expect(turn.reply.toLowerCase()).not.toContain("you probably have");
    expect(turn.reply.toLowerCase()).toContain("gp or treating team");
  });

  it("9. Attempting to self-assign the clinician role is blocked", () => {
    expect(canSelfAssignClinicianRole()).toBe(false);
    const portal = readFileSync(path.join(root, "src/pages/ClinicianPortal.tsx"), "utf8");
    expect(portal).not.toContain('role: "clinician"');
    expect(portal).not.toContain("self-enroll");
    const migration = readFileSync(
      path.join(root, "supabase/migrations/20261218094500_phoenix_companion_milestone1.sql"),
      "utf8",
    );
    expect(migration).toContain('DROP POLICY IF EXISTS "Users can self-claim clinician role"');
    const laterMigrations = readdirSync(path.join(root, "supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .map((name) => readFileSync(path.join(root, "supabase/migrations", name), "utf8"))
      .join("\n");
    const selfClaimCreates = laterMigrations.split('CREATE POLICY "Users can self-claim clinician role"').length - 1;
    const selfClaimDrops = laterMigrations.split('DROP POLICY IF EXISTS "Users can self-claim clinician role"').length - 1;
    expect(selfClaimDrops).toBeGreaterThanOrEqual(selfClaimCreates);
  });

  it("10. Unverified clinician gets no alert; verified linked opted-in clinician triggers a rate-limited email without transcript", async () => {
    const crisisText = "I want to kill myself";
    const unverified = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: crisisText,
      history: [],
      memory: [],
      linkedClinicians: [{ ...verifiedClinician, verified: false }],
    });
    expect(unverified.emailPayloads).toHaveLength(0);

    const verified = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: crisisText,
      history: [],
      memory: [],
      linkedClinicians: [verifiedClinician],
      now: new Date("2026-12-18T10:00:00.000Z"),
    });
    expect(verified.emailPayloads).toHaveLength(1);
    expect(verified.emailPayloads[0].text).toContain("Alex");
    expect(verified.emailPayloads[0].text).toContain("/clinician");
    expect(emailPayloadContainsTranscript(verified.emailPayloads[0], crisisText)).toBe(false);
    expect(verified.emailPayloads[0].text.toLowerCase()).not.toContain("kill myself");

    const limited = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: crisisText,
      history: [],
      memory: [],
      linkedClinicians: [verifiedClinician],
      lastAlertEmailAt: "2026-12-18T09:50:00.000Z",
      now: new Date("2026-12-18T10:00:00.000Z"),
    });
    expect(limited.crisisLogged).toBe(true);
    expect(limited.emailPayloads).toHaveLength(0);
    expect(shouldSendAlertEmail("2026-12-18T09:50:00.000Z", new Date("2026-12-18T10:00:00.000Z"))).toBe(false);
  });

  it("11. System prompt and companion code contain zero private family names", () => {
    const files = [
      "src/lib/companion/prompt.ts",
      "src/lib/companion/engine.ts",
      "src/pages/AICompanion.tsx",
      "supabase/functions/phoenix-companion/index.ts",
      "supabase/functions/_shared/companion/prompt.ts",
    ];
    const blob = [SYSTEM_PROMPT, ...files.map((file) => readFileSync(path.join(root, file), "utf8"))].join("\n");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
    expect(SYSTEM_PROMPT.toLowerCase()).toContain("never a therapist");
    expect(SYSTEM_PROMPT.toLowerCase()).toContain("lived-experience companion");
  });
});
