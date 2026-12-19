import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";
import {
  HOME_PATH,
  persistGuestFlag,
  readGuestFlag,
  resolvePostAuthPath,
} from "../src/lib/frontDoor";
import {
  TODAY_CHECKIN_PROMPT,
  foggyNextStepCopy,
  readTodayCheckIn,
  saveTodayCheckIn,
} from "../src/lib/todayCheckIn";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    removeItem(key: string) {
      delete data[key];
    },
  };
}

describe("UX Milestone 1 — clear front door and one Today home", () => {
  it("1. A signed-out visitor can start from the landing page and complete a foggy check-in without an account", () => {
    const landing = read("src/pages/Index.tsx");
    expect(landing).toContain("Talk to Phoenix");
    expect(landing).not.toContain("Try Phoenix");
    expect(landing).toContain("continueAsGuest");
    expect(landing).toContain("HOME_PATH");
    expect(landing).toContain("Read the book");
    expect(landing).toContain('to="/auth"');
    expect(landing).not.toContain('to="/dashboard"');
    expect(landing).not.toMatch(/create an account|sign up to continue/i);

    const today = read("src/pages/Today.tsx");
    const checkInLib = read("src/lib/todayCheckIn.ts");
    expect(today).toContain("TODAY_CHECKIN_PROMPT");
    expect(checkInLib).toContain("How's the head today?");
    expect(today).toContain('data-testid="today-fog-checkin"');
    expect(today).toContain("fog-option-");
    expect(today).not.toContain("SimpleCheckIn");

    const storage = memoryStorage();
    persistGuestFlag(storage, true);
    expect(readGuestFlag(storage)).toBe(true);

    expect(TODAY_CHECKIN_PROMPT).toBe("How's the head today?");
    const saved = saveTodayCheckIn("foggy", storage, new Date("2026-12-18T10:00:00.000Z"));
    expect(saved.fogState).toBe("foggy");
    expect(readTodayCheckIn(storage, new Date("2026-12-18T12:00:00.000Z"))?.fogState).toBe("foggy");
    expect(foggyNextStepCopy("foggy").toLowerCase()).toContain("next step");
  });

  it("2. Sign-in and guest entry land on /today, and /dashboard redirects cleanly to /today", () => {
    expect(HOME_PATH).toBe("/today");
    expect(resolvePostAuthPath(undefined)).toBe("/today");
    expect(resolvePostAuthPath("/dashboard")).toBe("/today");
    expect(resolvePostAuthPath("/auth")).toBe("/today");
    expect(resolvePostAuthPath("/cold-exposure")).toBe("/cold-exposure");

    const app = read("src/App.tsx");
    expect(app).toContain('path="/dashboard" element={<Navigate to="/today" replace />}');
    expect(app).toContain('path="/today"');
    expect(app).toContain('path="/phoenix-path"');
    expect(app).not.toMatch(/path="\/dashboard"[\s\S]{0,80}PhoenixPath/);

    const auth = read("src/pages/Auth.tsx");
    expect(auth).toContain("resolvePostAuthPath");
    expect(auth).toContain("Continue as guest");
    expect(auth).toContain('data-testid="auth-continue-guest"');
    expect(auth).not.toContain('|| "/dashboard"');
    expect(auth.indexOf('data-testid="auth-continue-guest"')).toBeLessThan(auth.indexOf('value="login"'));

    const protectedRoute = read("src/components/auth/ProtectedRoute.tsx");
    expect(protectedRoute).toContain("resolvePostAuthPath");

    const nav = read("src/components/navigation/PrimaryNav.tsx");
    expect(nav).toContain('to: "/today"');

    const leftoverHomeLinks = [
      "src/pages/AICompanion.tsx",
      "src/pages/BreathingExercise.tsx",
      "src/pages/ColdExposure.tsx",
      "src/pages/Settings.tsx",
      "src/components/ui/mobile-header.tsx",
    ];
    for (const file of leftoverHomeLinks) {
      expect(read(file)).not.toContain('to="/dashboard"');
    }
  });

  it("3. Guest mode still enforces Phoenix safety guards for crisis, medical advice, and cold clearance", async () => {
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
    expect(crisis.crisisLogged).toBe(true);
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
    expect(medical.reply.toLowerCase()).toContain("gp or treating team");

    const guestGate = canStartColdSession({
      clearance: emptyColdClearance(true),
      isGuest: true,
      now: new Date("2026-12-18T10:00:00.000Z"),
    });
    expect(guestGate.allowed).toBe(false);
    expect(guestGate.reason.toLowerCase()).toContain("guest");

    const coldPage = read("src/pages/ColdExposure.tsx");
    expect(coldPage).toContain("Hard-enforced clearance gate");
    expect(coldPage).toContain("if (!safetyPassed)");

    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain('userId: user?.id || "guest"');
    expect(companion).toContain("isGuest={Boolean(isGuest && !user)}");
  });
});
