import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("UX Milestone 2 — Put Phoenix on Today and in the Book", () => {
  it("1. From /today, Phoenix Companion is one tap away while Today keeps one main step", () => {
    const today = read("src/pages/Today.tsx");
    expect(today).toContain("Your one step");
    expect(today).toContain("Begin");
    expect(today).toContain('data-testid="today-talk-to-phoenix"');
    expect(today).toContain('to="/ai-companion"');
    expect(today).toContain("Talk to Phoenix");
    expect(today).toContain("min-h-[56px]");
    expect(today).not.toContain("text-sm text-white/50 hover:text-white/80");
    expect(today.indexOf("Your one step")).toBeLessThan(today.indexOf("Talk to Phoenix"));
    expect(today).toContain("{checkInDone && (");
  });

  it("2. From Chapter 16 and the Book room, Guided Sessions are one tap away", () => {
    const chapter16 = read("src/pages/Chapter16.tsx");
    const book = read("src/pages/rooms/BookRoom.tsx");
    expect(chapter16).toContain('data-testid="chapter16-guided-sessions"');
    expect(chapter16).toContain('to="/ai-companion?sessions=1"');
    expect(chapter16).toContain("Open Guided Sessions");
    expect(book).toContain('data-testid="book-guided-sessions"');
    expect(book).toContain('to="/ai-companion?sessions=1"');
    expect(book).toContain("Open Guided Sessions");

    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain('searchParams.get("sessions") === "1"');
    expect(companion).toContain("setPickerOpen(true)");
    expect(companion).toContain("checkInDone || pickerOpen || guidedStep");
    expect(companion).toContain("!pickerOpen && !guidedStep");
  });

  it("3. On a foggy day, /ai-companion opens with check-in and chat only, with tools behind More from Phoenix", () => {
    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain("How's the head today?");
    expect(companion).toContain('data-testid="more-from-phoenix"');
    expect(companion).toContain("More from Phoenix");
    expect(companion).toContain('data-testid="more-from-phoenix-menu"');
    expect(companion).toContain('data-testid="more-tool-guided"');
    expect(companion).toContain('data-testid="more-tool-reminders"');
    expect(companion).toContain('data-testid="more-tool-ice"');
    expect(companion).toContain('data-testid="more-tool-appointment"');
    expect(companion).toContain("Guided Sessions");
    expect(companion).toContain("Reminders");
    expect(companion).toContain("Ice Bath");
    expect(companion).toContain("Appointment Summary");
    expect(companion).toContain("AudienceToggle");

    expect(companion).toContain("{!iceBathOpen && (pickerOpen || guidedStep) && (");
    expect(companion).toContain("{remindersOpen && (");
    expect(companion).toContain("{iceBathOpen && (");
    expect(companion).toContain("{appointmentOpen && (");
    expect(companion).not.toMatch(
      /audience !== "carer" && checkInDone && \(\s*<div className="sticky top-\[57px\]/,
    );
    expect(companion).not.toMatch(
      /Skip for now[\s\S]{0,400}<RemindersPanel/,
    );
  });

  it("4. Bottom nav stays visible on /ai-companion and back points to /today", () => {
    const nav = read("src/components/navigation/PrimaryNav.tsx");
    expect(nav).toContain('HIDE_ON = new Set<string>(["/", "/auth"])');
    expect(nav).not.toMatch(/HIDE_ON = new Set<string>\(\[[^\]]*\/ai-companion/);
    expect(nav).toContain('to: "/ai-companion"');
    expect(nav).toContain('data-testid="primary-nav"');
    expect((nav.match(/to: "/g) || []).length).toBe(5);

    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain('data-testid="companion-back-today"');
    expect(companion).toContain('to="/today"');
    expect(companion).toContain('aria-label="Back to Today"');
    expect(companion).not.toContain('to="/dashboard"');
    expect(companion).toContain('data-testid="companion-composer"');
    expect(companion).toContain("5.75rem");
    expect(companion).toContain('data-testid="companion-chat-input"');
    expect(companion).toContain('data-testid="companion-send"');
  });

  it("5. Existing safety guards still hold for crisis, medical advice, and guest cold clearance", async () => {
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
  });
});
