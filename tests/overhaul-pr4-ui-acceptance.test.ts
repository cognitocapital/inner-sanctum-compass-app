import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const USER_FACING_PAGES = [
  "src/pages/BreathingExercise.tsx",
  "src/pages/ColdExposure.tsx",
  "src/pages/MindTraining.tsx",
  "src/pages/GratitudeJourney.tsx",
  "src/pages/INCOG.tsx",
  "src/pages/Soundscapes.tsx",
  "src/pages/DailyProtocol.tsx",
  "src/pages/BrainCompass.tsx",
  "src/pages/Insights.tsx",
  "src/pages/Settings.tsx",
  "src/pages/CarerCircle.tsx",
  "src/pages/ClinicianPortal.tsx",
  "src/pages/Resources.tsx",
  "src/pages/Install.tsx",
  "src/pages/Directory.tsx",
  "src/pages/UnwrittenChapters.tsx",
  "src/pages/MyPhoenixChapters.tsx",
  "src/pages/PhoenixPath.tsx",
  "src/pages/QuestView.tsx",
  "src/pages/Auth.tsx",
  "src/pages/Today.tsx",
  "src/pages/AICompanion.tsx",
  "src/pages/rooms/PracticeRoom.tsx",
  "src/pages/rooms/ProgressRoom.tsx",
  "src/pages/rooms/BookRoom.tsx",
] as const;

describe("Overhaul PR 4 — Full App-Wide UI, Desktop Sidebar & Sub-Page Overhaul", () => {
  it("1. BreathingExercise renders TBI-safe patterns and no leftover template clutter", () => {
    const breathing = read("src/pages/BreathingExercise.tsx");

    expect(breathing).not.toContain("Wim Hof");
    expect(breathing).not.toMatch(/\bXP\b/);
    expect(breathing).not.toContain("INCOG 2.0");
    expect(breathing).not.toContain("40% HRV");
    expect(breathing).not.toContain("HRV");
    expect(breathing).not.toContain("Personalize");
    expect(breathing).toContain("Customise");
    expect(breathing).toContain('name: "Calm"');
    expect(breathing).toContain('name: "Balance"');
    expect(breathing).toContain('name: "4-7-8"');
    expect(breathing).toContain('name: "Box"');
    expect(breathing).toContain("Sessions completed");
    expect(breathing).toContain("Minutes practised");
    expect(breathing).toContain('toolId="breathing"');
    expect(breathing).toContain("#141210");
  });

  it("2. PrimaryNav and AppShell render a desktop sidebar and hide the mobile dock on desktop", () => {
    const nav = read("src/components/navigation/PrimaryNav.tsx");
    const shell = read("src/components/layout/AppShell.tsx");
    const app = read("src/App.tsx");

    expect(nav).toContain('data-testid="desktop-sidebar"');
    expect(nav).toContain('data-testid="primary-nav"');
    expect(nav).toContain("hidden lg:flex");
    expect(nav).toContain("lg:hidden");
    expect(nav).toContain("w-60");
    expect(nav).toContain("#181512");
    expect(nav).toContain("What a Journey");
    expect(nav).toContain('to="/settings"');
    expect(nav).toContain('HIDE_ON = new Set<string>(["/", "/auth"])');

    expect(shell).toContain('data-testid="app-shell"');
    expect(shell).toContain("lg:pl-60");
    expect(shell).toContain("pb-24");
    expect(shell).toContain('FULL_BLEED = new Set(["/", "/auth"])');

    expect(app).toContain("AppShell");
    expect(app).toContain("<AppShell>");
  });

  it("3. Active user-facing pages drop navy template surfaces and leftover badges", () => {
    for (const file of USER_FACING_PAGES) {
      const source = read(file);
      expect(source, file).not.toContain("bg-slate-900");
      expect(source, file).not.toContain("bg-slate-950");
      if (file !== "src/pages/ColdExposure.tsx") {
        expect(source, file).not.toContain("Wim Hof");
      }
      expect(source, file).not.toContain("0/100 XP");
      expect(source, file).not.toContain("+25 XP");
      expect(source, file).not.toContain("INCOG 2.0");
    }

    const auth = read("src/pages/Auth.tsx");
    expect(auth).not.toContain("INCOG 2.0");
    expect(auth.toLowerCase()).not.toContain("clinical");
  });
});
