import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";
import { MEMOIR_CHAPTERS } from "../src/data/memoirChapters";
import {
  CHAPTER_SHARE_QUOTES,
  RECOVERY_TOOLS,
  SITE_ORIGIN,
  absoluteShareUrl,
  chapterSharePayload,
  shareMoment,
  sharePayloadContainsPrivateName,
  toolSharePayload,
  type RecoveryToolId,
} from "../src/lib/shareMoment";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("UX Milestone 4 — faster phone loads, easy return visits, shareable moments, plain copy", () => {
  it("1. PWA manifest opens installed apps on /today and drops hospital-grade claims", () => {
    const vite = read("vite.config.ts");
    expect(vite).toMatch(/start_url:\s*['"]\/today['"]/);
    expect(vite).not.toMatch(/start_url:\s*['"]\/['"]/);
    expect(vite).not.toContain("Hospital-grade");
    expect(vite.toLowerCase()).not.toContain("rehabilitation platform");
    expect(vite.toLowerCase()).not.toMatch(/clinical rehabilitation/);
    expect(vite).toContain("lived-experience companion");

    const html = read("index.html");
    expect(html).not.toContain("Hospital-grade");
    expect(html.toLowerCase()).not.toContain("clinical, agentic");
  });

  it("2. Auth copy is lived-experience, with no clinical companion claim", () => {
    const auth = read("src/pages/Auth.tsx");
    expect(auth.toLowerCase()).not.toContain("clinical");
    expect(auth).not.toContain("A clinical, agentic companion");
    expect(auth).toContain("lived-experience companion");
  });

  it("3. App routes are lazy-loaded behind a calm Suspense fallback", () => {
    const app = read("src/App.tsx");
    expect(app).toContain("lazy(");
    expect(app).toContain("Suspense");
    expect(app).toContain('lazy(() => import("./pages/Today"))');
    expect(app).toContain('lazy(() => import("./pages/AICompanion"))');
    expect(app).toContain('lazy(() => import("./pages/BrainCompass"))');
    expect(app).toContain('lazy(() => import("./pages/MindTraining"))');
    expect(app).toContain('lazy(() => import("./pages/Insights"))');
    expect(app).toContain('data-testid="route-fallback"');
    expect(app).not.toMatch(/^import Today from/m);
    expect(app).not.toMatch(/^import AICompanion from/m);
    expect(app).not.toMatch(/^import Chapter1 from/m);
  });

  it("4. Share utility builds exact whatajourney.app links from real chapter text only", async () => {
    expect(SITE_ORIGIN).toBe("https://whatajourney.app");
    expect(absoluteShareUrl("/chapter-1")).toBe("https://whatajourney.app/chapter-1");
    expect(absoluteShareUrl("/breathing")).toBe("https://whatajourney.app/breathing");

    const shareLib = read("src/lib/shareMoment.ts");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(shareLib).not.toContain(name);
    }

    expect(MEMOIR_CHAPTERS).toHaveLength(21);
    for (const chapter of MEMOIR_CHAPTERS) {
      const payload = chapterSharePayload(chapter.number);
      expect(payload.url).toBe(`https://whatajourney.app${chapter.to}`);
      expect(payload.url.startsWith("https://whatajourney.app/chapter-")).toBe(true);
      expect(sharePayloadContainsPrivateName(payload, PRIVATE_FAMILY_NAMES)).toBe(false);

      const quote = CHAPTER_SHARE_QUOTES[chapter.number];
      expect(quote).toBeTruthy();
      const chapterSource = read(`src/pages/Chapter${chapter.number}.tsx`);
      expect(chapterSource).toContain(quote);
      expect(payload.text).toContain(quote);
      for (const name of PRIVATE_FAMILY_NAMES) {
        expect(quote).not.toContain(name);
        expect(payload.text).not.toContain(name);
      }
    }

    const toolIds = Object.keys(RECOVERY_TOOLS) as RecoveryToolId[];
    for (const toolId of toolIds) {
      const payload = toolSharePayload(toolId);
      expect(payload.url).toBe(`https://whatajourney.app${RECOVERY_TOOLS[toolId].path}`);
      expect(sharePayloadContainsPrivateName(payload, PRIVATE_FAMILY_NAMES)).toBe(false);
    }

    const copied: string[] = [];
    const outcome = await shareMoment(chapterSharePayload(1), {
      clipboard: {
        writeText: async (value: string) => {
          copied.push(value);
        },
      },
    });
    expect(outcome).toBe("copied");
    expect(copied).toEqual(["https://whatajourney.app/chapter-1"]);

    const chapterNav = read("src/components/book/ChapterEndNav.tsx");
    expect(chapterNav).toContain("ShareMomentButton");
    expect(chapterNav).toContain("Share this chapter");

    const breathing = read("src/pages/BreathingExercise.tsx");
    const soundscapes = read("src/pages/Soundscapes.tsx");
    const cold = read("src/pages/ColdExposure.tsx");
    const mind = read("src/pages/MindTraining.tsx");
    expect(breathing).toContain('toolId="breathing"');
    expect(soundscapes).toContain('toolId="soundscapes"');
    expect(cold).toContain('toolId="cold-exposure"');
    expect(mind).toContain('toolId="mind"');
  });

  it("5. Install is an optional Settings/footer link, never a forced prompt", () => {
    const settings = read("src/pages/Settings.tsx");
    const footer = read("src/components/ui/community-footer.tsx");
    const install = read("src/pages/Install.tsx");
    const today = read("src/pages/Today.tsx");

    expect(settings).toContain('to="/install"');
    expect(settings).toContain('data-testid="settings-install-link"');
    expect(footer).toContain('to="/install"');
    expect(install).toContain("Continue to Today");
    expect(install).toContain("pb-24");
    expect(today).not.toContain("/install");
    expect(today).not.toMatch(/install (now|the app)|add to home screen/i);
  });

  it("6. Existing safety guards still hold for crisis, medical advice, and guest cold clearance", async () => {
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

    const coldPage = read("src/pages/ColdExposure.tsx");
    expect(coldPage).toContain("Hard-enforced clearance gate");
    expect(coldPage).toContain("if (!safetyPassed)");
  });
});
