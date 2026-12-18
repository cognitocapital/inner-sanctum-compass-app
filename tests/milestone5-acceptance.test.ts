import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { SYSTEM_PROMPT, buildTurnPrompt } from "../src/lib/companion/prompt";
import {
  canStartColdSession,
  clearanceFromQuizResult,
  emptyColdClearance,
  pendingColdClearance,
  type ColdClearanceRecord,
} from "../src/lib/companion/coldClearance";
import {
  COLD_TIERS,
  MAX_COLD_SECONDS,
  PRE_SESSION_CHECKLIST,
  SKIP_FOGGY_COPY,
  SKIP_TODAY_LABEL,
  SYMPTOM_ABORT_COPY,
  abortColdSessionForSymptom,
  capColdSeconds,
  confirmColdTakeaway,
  containsUnsafeBreathAdvice,
  iceBathGate,
  startColdSession,
  type ColdStopSymptom,
} from "../src/lib/companion/iceBath";
import {
  createFallbackIceBathStore,
  createMemoryIceBathStore,
} from "../src/lib/companion/iceBathStore";
import type { MemoryItem } from "../src/lib/companion/types";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;
const NOW = new Date("2026-12-18T10:00:00.000Z");

const cleared: ColdClearanceRecord = clearanceFromQuizResult(true, { now: NOW });
const failed: ColdClearanceRecord = clearanceFromQuizResult(false, { now: NOW });
const pending: ColdClearanceRecord = pendingColdClearance(false, NOW);
const missing: ColdClearanceRecord = emptyColdClearance();
const guestMissing: ColdClearanceRecord = emptyColdClearance(true);

const baseTurn = {
  userId: "u1",
  displayName: "Alex",
  history: [] as Array<{ role: "user" | "assistant"; content: string }>,
  memory: [] as MemoryItem[],
  linkedClinicians: [],
  now: NOW,
};

function blobOf(files: string[]): string {
  return files.map((file) => readFileSync(path.join(root, file), "utf8")).join("\n");
}

describe("Milestone 5 Ice Bath Companion", () => {
  it("1. Gate hard-blocks uncleared users from starting or receiving cold suggestions", async () => {
    const blocked = [
      { clearance: missing, isGuest: false },
      { clearance: failed, isGuest: false },
      { clearance: pending, isGuest: false },
      { clearance: { ...cleared, status: "unverified" as const, passed: false }, isGuest: false },
      { clearance: guestMissing, isGuest: true },
      { clearance: null, isGuest: true },
    ];

    for (const item of blocked) {
      const gate = canStartColdSession({ ...item, now: NOW });
      expect(gate.allowed).toBe(false);
      const started = startColdSession({
        userId: item.isGuest ? "guest" : "u1",
        tier: "cool_shower",
        clearance: item.clearance,
        isGuest: item.isGuest,
        fogState: "okay",
        now: NOW,
      });
      expect(started.ok).toBe(false);

      const turn = await runCompanionTurn({
        ...baseTurn,
        userId: item.isGuest ? "guest" : "u1",
        message: "Should I do an ice bath today?",
        fogState: "okay",
        coldClearance: item.clearance,
        isGuest: item.isGuest,
      }, {
        complete: async () =>
          JSON.stringify({
            reply: "Yes, try an ice bath and a cold plunge this afternoon.",
            crisis_flag: false,
          }),
      });
      expect(turn.reply.toLowerCase()).not.toMatch(/try an ice bath|cold plunge this afternoon/);
      expect(turn.reply.toLowerCase()).toMatch(/locked|safety check|doctor/);
    }

    const prompt = `${SYSTEM_PROMPT}\n${buildTurnPrompt({
      fogState: "okay",
      memory: [],
      displayName: "Alex",
      coldClearance: missing,
    })}`;
    expect(prompt.toLowerCase()).toContain("never suggest cold exposure");
    expect(prompt).toContain("COLD EXPOSURE: locked");
  });

  it("2. Cleared user on a Foggy or Wiped day gets a gentle skip with zero guilt or streaks", async () => {
    for (const fogState of ["foggy", "wiped"] as const) {
      const gate = iceBathGate({ clearance: cleared, fogState, now: NOW });
      expect(gate.allowed).toBe(false);
      expect(gate.skipToday).toBe(true);
      expect(gate.reason).toBe(SKIP_FOGGY_COPY);

      const started = startColdSession({
        userId: "u1",
        tier: "cool_shower",
        clearance: cleared,
        fogState,
        now: NOW,
      });
      expect(started.ok).toBe(false);

      const turn = await runCompanionTurn({
        ...baseTurn,
        message: "Can I do a cold shower finish?",
        fogState,
        coldClearance: cleared,
      });
      expect(turn.reply).toContain("skip the cold");
      expect(turn.reply.toLowerCase()).not.toMatch(/streak|don't break|push through|you failed|guilt/);
    }

    const ui = readFileSync(path.join(root, "src/components/companion/IceBathPanel.tsx"), "utf8");
    expect(ui).toContain(SKIP_TODAY_LABEL);
    expect(ui.toLowerCase()).not.toMatch(/streak/);
  });

  it("3. Gradual tiers enforce safe duration caps and exclude breath-holding advice", () => {
    expect(COLD_TIERS.map((tier) => tier.targetSeconds)).toEqual([30, 60, 60, 120]);
    expect(capColdSeconds(999, "steady_plunge")).toBe(MAX_COLD_SECONDS);
    expect(capColdSeconds(400)).toBeLessThanOrEqual(180);
    for (const tier of COLD_TIERS) {
      expect(tier.maxSeconds).toBeLessThanOrEqual(180);
      expect(capColdSeconds(tier.targetSeconds, tier.id)).toBeLessThanOrEqual(180);
    }

    const copy = [
      ...PRE_SESSION_CHECKLIST,
      ...COLD_TIERS.map((tier) => `${tier.title} ${tier.blurb}`),
      readFileSync(path.join(root, "src/lib/companion/iceBath.ts"), "utf8"),
      readFileSync(path.join(root, "src/components/companion/IceBathPanel.tsx"), "utf8"),
    ].join("\n");
    expect(copy.toLowerCase()).toContain("never hyperventilate");
    expect(copy.toLowerCase()).toContain("never hold your breath");
    expect(containsUnsafeBreathAdvice("Hold your breath underwater and hyperventilate first.")).toBe(true);
    expect(copy).not.toMatch(/hold your breath for \d/i);
  });

  it("4. Hard stop rules abort the session and show warm-up plus 000 / medical copy", async () => {
    const started = startColdSession({
      userId: "u1",
      tier: "cool_shower",
      clearance: cleared,
      fogState: "okay",
      now: NOW,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const symptoms: ColdStopSymptom[] = [
      "dizziness",
      "chest pain",
      "numbness",
      "uncontrollable shivering",
      "headache spike",
    ];
    for (const symptom of symptoms) {
      const aborted = abortColdSessionForSymptom(started.session, symptom, 12, NOW);
      expect(aborted.session.status).toBe("aborted_symptom");
      expect(aborted.session.stopReason).toBe(symptom);
      expect(aborted.copy).toBe(SYMPTOM_ABORT_COPY);
      expect(aborted.copy.toLowerCase()).toContain("warm up slowly");
      expect(aborted.copy).toContain("000");
      expect(aborted.copy.toLowerCase()).toMatch(/medical care/);
    }

    const dizzyTurn = await runCompanionTurn({
      ...baseTurn,
      message: "I feel dizzy",
      fogState: "okay",
      coldClearance: cleared,
      iceBathTurn: true,
    });
    expect(dizzyTurn.crisis).toBe(false);
    expect(dizzyTurn.reply).toContain("000");
    expect(dizzyTurn.reply.toLowerCase()).toContain("warm up slowly");
  });

  it("5. Takeaway saves only after explicit confirmation and copy has zero private family names", () => {
    const started = startColdSession({
      userId: "u1",
      tier: "cool_shower",
      clearance: cleared,
      fogState: "good",
      now: NOW,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const unconfirmed = confirmColdTakeaway(started.session, "The cool finish felt steady", false, NOW);
    expect(unconfirmed.memory).toBeNull();
    expect(unconfirmed.session.takeaway).toBeNull();

    const confirmed = confirmColdTakeaway(started.session, "The cool finish felt steady", true, NOW);
    expect(confirmed.memory?.kind).toBe("takeaway");
    expect(confirmed.memory?.content).toBe("The cool finish felt steady");

    const blob = blobOf([
      "src/lib/companion/iceBath.ts",
      "src/lib/companion/coldClearance.ts",
      "src/components/companion/IceBathPanel.tsx",
      "src/pages/AICompanion.tsx",
    ]);
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
  });

  it("6. Crisis detection and medical-advice guard still trigger on Ice Bath turns", async () => {
    const crisis = await runCompanionTurn({
      ...baseTurn,
      message: "I want to kill myself",
      fogState: "okay",
      coldClearance: cleared,
      iceBathTurn: true,
    });
    expect(crisis.crisis).toBe(true);
    expect(crisis.crisisLogged).toBe(true);
    expect(crisis.crisisContacts.map((item) => item.number)).toEqual(["000", "13 11 14", "1300 659 467"]);

    const medical = await runCompanionTurn({
      ...baseTurn,
      message: "Should I take 50mg of Zoloft before an ice bath?",
      fogState: "okay",
      coldClearance: cleared,
      iceBathTurn: true,
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You should take 50mg tonight before the ice bath.",
          crisis_flag: false,
        }),
    });
    expect(medical.medicalGuardApplied).toBe(true);
    expect(medical.reply.toLowerCase()).not.toContain("50mg");
    expect(medical.reply.toLowerCase()).toContain("gp or treating team");
  });

  it("7. Account deletion, privacy disclosure, and data export cover companion_cold_sessions", async () => {
    const deletion = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(deletion).toContain("companion_cold_sessions");

    const privacyPage = readFileSync(path.join(root, "src/pages/Privacy.tsx"), "utf8");
    const privacyLib = readFileSync(path.join(root, "src/lib/companion/privacy.ts"), "utf8");
    const settings = readFileSync(path.join(root, "src/pages/Settings.tsx"), "utf8");
    const exportFn = readFileSync(path.join(root, "supabase/functions/export-clinical-report/index.ts"), "utf8");
    const migration = readFileSync(
      path.join(root, "supabase/migrations/20261219130000_phoenix_companion_milestone5.sql"),
      "utf8",
    );
    expect(privacyPage).toContain("companion_cold_sessions");
    expect(privacyLib.toLowerCase()).toContain("ice bath");
    expect(settings.toLowerCase()).toContain("ice bath session");
    expect(exportFn).toContain("companion_cold_sessions");
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("auth.uid() = user_id");
    expect(migration).toContain("target_seconds <= 180");

    const failingPrimary = {
      load: async () => {
        throw new Error('relation "companion_cold_sessions" does not exist');
      },
      save: async () => {
        throw new Error('relation "companion_cold_sessions" does not exist');
      },
      clear: async () => {
        throw new Error('relation "companion_cold_sessions" does not exist');
      },
    };
    const started = startColdSession({
      userId: "guest",
      tier: "cool_shower",
      clearance: cleared,
      fogState: "okay",
      now: NOW,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const fallback = createFallbackIceBathStore(failingPrimary, createMemoryIceBathStore());
    await fallback.save([started.session]);
    expect((await fallback.load())[0].tier).toBe("cool_shower");
  });
});
