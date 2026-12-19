import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { openingReply } from "../src/lib/companion/session";
import { launchpadStarters, COMPANION_BOOK_CHAPTERS } from "../src/lib/companion/actions";
import { MEMOIR_CHAPTERS } from "../src/data/memoirChapters";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("Overhaul PR 3 — Full Agentic Companion Experience", () => {
  it("1. Fresh Talk to Phoenix shows action-first starter cards for foggy, steady, and carer days", () => {
    const companion = read("src/pages/AICompanion.tsx");
    const launchpad = read("src/components/companion/CompanionLaunchpad.tsx");

    expect(companion).toContain("CompanionLaunchpad");
    expect(companion).toContain("launchpadStarters");
    expect(launchpad).toContain("phoenix-launchpad");
    expect(launchpad).toContain('data-testid="phoenix-launchpad-cards"');
    expect(companion).toContain("showLaunchpad");
    expect(companion).toContain("phoenix-carer-launchpad");

    const foggy = launchpadStarters("foggy", "survivor").map((card) => card.title);
    expect(foggy).toEqual([
      "2-minute fog reset",
      "Hold a thought for me",
      "One tiny next step",
      "Read me something steady",
    ]);

    const wiped = launchpadStarters("wiped", "survivor").map((card) => card.title);
    expect(wiped).toEqual(foggy);

    const okay = launchpadStarters("okay", "survivor").map((card) => card.title);
    expect(okay).toEqual([
      "Plan my next 30 minutes",
      "Hold a thought for me",
      "Prep for my next appointment",
      "Sit with a chapter",
    ]);

    const carer = launchpadStarters("okay", "carer").map((card) => card.title);
    expect(carer).toEqual([
      "They're wiped out — how do I help?",
      "Helping without hovering",
      "Walking on eggshells",
      "Take 2 minutes for yourself",
    ]);

    const greeting = openingReply("foggy");
    expect(greeting.toLowerCase()).not.toContain("tell me one thing you need right now");
    expect(companion).not.toContain("Hey. Rough days still count. Next step: tell me one thing you need right now.");
  });

  it("2. Starter taps return interactive in-chat cards and suggested quick replies", async () => {
    const fogReset = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "2-minute fog reset",
      history: [],
      fogState: "foggy",
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    expect(fogReset.crisis).toBe(false);
    expect(fogReset.actionCards.some((card) => card.type === "breather")).toBe(true);
    expect(fogReset.suggestedReplies.length).toBeGreaterThanOrEqual(2);
    expect(fogReset.suggestedReplies.length).toBeLessThanOrEqual(3);
    expect(fogReset.actionCards.length).toBeLessThanOrEqual(2);

    const hold = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "Hold a thought for me",
      history: [],
      fogState: "okay",
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    expect(hold.actionCards.some((card) => card.type === "save_note")).toBe(true);

    const chapterTurn = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "Read me something steady",
      history: [],
      fogState: "wiped",
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    const bookCard = chapterTurn.actionCards.find((card) => card.type === "book_chapter");
    expect(bookCard).toBeTruthy();
    expect(MEMOIR_CHAPTERS.some((chapter) => chapter.title === bookCard?.chapterTitle && chapter.to === bookCard?.chapterTo)).toBe(true);

    const appointment = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "Prep for my next appointment",
      history: [],
      fogState: "good",
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    expect(appointment.actionCards.some((card) => card.type === "appointment_prep")).toBe(true);

    const modelFallback = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Today feels messy",
      history: [],
      fogState: "okay",
      memory: [],
      linkedClinicians: [],
    }, {
      complete: async () => "Just a plain sentence with no JSON.",
    });
    expect(modelFallback.suggestedReplies.length).toBeGreaterThanOrEqual(2);
    expect(modelFallback.reply.length).toBeGreaterThan(0);

    const modelStructured = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I keep losing the thread",
      history: [],
      fogState: "okay",
      memory: [],
      linkedClinicians: [],
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "Let's hold one thread. We can take the next small step from there.",
          crisis_flag: false,
          suggested_replies: ["Keep it smaller", "Hold a thought for me"],
          action_type: "save_note",
        }),
    });
    expect(modelStructured.suggestedReplies).toContain("Keep it smaller");
    expect(modelStructured.actionCards.some((card) => card.type === "save_note")).toBe(true);
  });

  it("3. Voice-forward Tap to talk, Listen, and auto-read off stay in place", () => {
    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain('data-testid="companion-tap-to-talk"');
    expect(companion).toContain("Tap to talk");
    expect(companion).toContain('data-testid="voice-transcript-preview"');
    expect(companion).toContain("const [autoRead, setAutoRead] = useState(false)");
    expect(companion).toContain('speakingIdx === i ? "Stop" : "Listen"');
    expect(companion).toContain("Voice isn't available here");
    expect(companion).toContain("PhoenixThinking");
    expect(read("src/components/companion/CompanionActionCards.tsx")).toContain("Phoenix is thinking...");
    expect(read("supabase/functions/phoenix-companion/index.ts")).toContain("chunkReplyForStream");
    expect(read("supabase/functions/phoenix-companion/index.ts")).toContain("text/event-stream");
  });

  it("4. Safety boundaries still win over agentic cards, and book cards use real titles only", async () => {
    const crisis = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "I want to kill myself",
      history: [],
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    expect(crisis.crisis).toBe(true);
    expect(crisis.crisisContacts.map((contact) => contact.number)).toEqual([
      "000",
      "13 11 14",
      "1300 659 467",
    ]);
    expect(crisis.actionCards).toEqual([]);
    expect(crisis.suggestedReplies).toEqual([]);

    const medical = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "Should I take 50mg of Zoloft and do I have depression?",
      history: [],
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You probably have depression. You should take 50mg tonight.",
          crisis_flag: false,
          action_type: "book_chapter",
          suggested_replies: ["Take the tablets", "Ignore the doctor"],
        }),
    });
    expect(medical.medicalGuardApplied).toBe(true);
    expect(medical.reply.toLowerCase()).not.toContain("50mg");

    const guestGate = canStartColdSession({
      clearance: emptyColdClearance(true),
      isGuest: true,
      now: new Date("2026-12-18T10:00:00.000Z"),
    });
    expect(guestGate.allowed).toBe(false);

    expect(COMPANION_BOOK_CHAPTERS.map((chapter) => chapter.title)).toEqual(
      MEMOIR_CHAPTERS.map((chapter) => chapter.title),
    );
    expect(read("src/lib/companion/actions.ts")).not.toContain("Daily Check-ins");

    const blob = [
      read("src/lib/companion/actions.ts"),
      read("src/lib/companion/prompt.ts"),
      read("src/pages/AICompanion.tsx"),
      read("src/components/companion/CompanionLaunchpad.tsx"),
      read("src/components/companion/CompanionActionCards.tsx"),
    ].join("\n");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }

    const prompt = read("src/lib/companion/prompt.ts");
    const shared = read("supabase/functions/_shared/companion/prompt.ts");
    expect(prompt).toContain("suggested_replies");
    expect(shared).toContain("suggested_replies");
    expect(read("src/lib/companion/engine.ts")).toContain("buildAgenticPayload");
    expect(read("supabase/functions/_shared/companion/engine.ts")).toContain("buildAgenticPayload");
    expect(read("src/pages/AICompanion.tsx")).toContain("runCompanionTurn");
    expect(read("src/pages/AICompanion.tsx")).not.toContain("Guest mode can look around, but replies need an account.");
  });
});
