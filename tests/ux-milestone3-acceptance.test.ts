import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";
import {
  MEMOIR_CHAPTERS,
  memoirChapterLabel,
} from "../src/data/memoirChapters";
import {
  containsGuiltCopy,
  returningPracticeCopy,
} from "../src/lib/calmProgress";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const ACTIVE_UI_SCREENS = [
  "src/pages/BreathingExercise.tsx",
  "src/pages/ColdExposure.tsx",
  "src/pages/MindTraining.tsx",
  "src/pages/UnwrittenChapters.tsx",
  "src/pages/Insights.tsx",
  "src/pages/Today.tsx",
  "src/pages/rooms/BookRoom.tsx",
  "src/pages/rooms/PracticeRoom.tsx",
  "src/pages/rooms/ProgressRoom.tsx",
  "src/components/insights/InsightsDashboard.tsx",
  "src/components/protocol/ProgressExport.tsx",
  "src/components/mind/MindGamification.tsx",
  "src/components/dashboard/PersonalizedHeader.tsx",
  "src/components/tbi/NeuroArsenalGamification.tsx",
  "src/components/ui/heart-garden.tsx",
  "src/components/ui/phoenix-gamification.tsx",
  "src/components/onboarding/OnboardingFlow.tsx",
  "src/components/book/ChapterEndNav.tsx",
];

const STREAK_COUNTER_LABEL =
  /Day Streak|day streak|label:\s*["']Streak["']|>\s*Streak\s*</i;

const GUILT_COPY =
  /you missed|don't break|do not break|keep your streak|missed[- ]day|broken streak|you failed|behind on/i;

function chapterTitleFromPage(chapterNumber: number): string {
  const source = read(`src/pages/Chapter${chapterNumber}.tsx`);
  const schema = source.match(/<ChapterSchema title="([^"]+)"/);
  expect(schema?.[1]).toBeTruthy();
  const raw = schema![1];
  if (chapterNumber === 21) {
    expect(raw).toBe("Acknowledgments");
    return raw;
  }
  const match = raw.match(/^Chapter \d+:\s*(.+)$/);
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

describe("UX Milestone 3 — calm the app: no streaks, clearer book, lighter onboarding", () => {
  it("1. Active UI screens show no Day Streak counters, and a returning user sees no guilt copy", () => {
    for (const file of ACTIVE_UI_SCREENS) {
      const source = read(file);
      expect(source, file).not.toMatch(STREAK_COUNTER_LABEL);
      expect(source, file).not.toMatch(GUILT_COPY);
    }

    const breathing = read("src/pages/BreathingExercise.tsx");
    const cold = read("src/pages/ColdExposure.tsx");
    const mind = read("src/pages/MindTraining.tsx");
    const insights = read("src/components/insights/InsightsDashboard.tsx");
    const exportCard = read("src/components/protocol/ProgressExport.tsx");

    expect(breathing).toContain("Sessions completed");
    expect(cold).toContain("Sessions completed");
    expect(mind).toContain("practices logged");
    expect(insights).toContain("Practices logged");
    expect(insights).toContain("returningPracticeCopy");
    expect(exportCard).toContain("Practices logged");
    expect(exportCard).not.toMatch(/Streak:/);

    const welcomeBack = returningPracticeCopy(12);
    expect(welcomeBack.toLowerCase()).toContain("welcome back");
    expect(containsGuiltCopy(welcomeBack)).toBe(false);
    expect(welcomeBack.toLowerCase()).not.toMatch(/streak|missed|failed|behind/);
  });

  it("2. BookRoom shows real chapter titles sourced from the chapter pages", () => {
    const book = read("src/pages/rooms/BookRoom.tsx");
    expect(book).toContain("MEMOIR_CHAPTERS");
    expect(book).toContain("memoirChapterLabel");
    expect(book).not.toMatch(/label:\s*`Chapter \$\{i \+ 1\}`/);
    expect(book).not.toContain('label: `Chapter ${i + 1}`');

    expect(MEMOIR_CHAPTERS).toHaveLength(21);
    for (const chapter of MEMOIR_CHAPTERS) {
      const pageTitle = chapterTitleFromPage(chapter.number);
      expect(chapter.title).toBe(pageTitle);
      expect(memoirChapterLabel(chapter)).toContain(pageTitle);
      expect(book).toContain("memoirChapterLabel");
    }

    const titlesModule = read("src/data/memoirChapters.ts");
    for (const chapter of MEMOIR_CHAPTERS) {
      expect(titlesModule).toContain(chapter.title);
    }

    expect(book).toContain('data-testid="book-guided-sessions"');
    expect(book).toContain("Open Guided Sessions");
  });

  it("3. Chapters end with one calm next step, and Chapter 16 still opens Guided Sessions", () => {
    const endNav = read("src/components/book/ChapterEndNav.tsx");
    expect(endNav).toContain('data-testid="chapter-next-step"');
    expect(endNav).toContain("Next: {next.title}");
    expect(endNav).toContain("Back to the Book");

    for (let n = 1; n <= 21; n += 1) {
      const chapter = read(`src/pages/Chapter${n}.tsx`);
      expect(chapter).toContain(`<ChapterEndNav chapterNumber={${n}} />`);
    }

    const chapter16 = read("src/pages/Chapter16.tsx");
    expect(chapter16).toContain('data-testid="chapter16-guided-sessions"');
    expect(chapter16).toContain('to="/ai-companion?sessions=1"');
    expect(chapter16).toContain("Open Guided Sessions");
  });

  it("4. Onboarding reaches /today in at most 2 steps and supports skipping cleanly", () => {
    const onboarding = read("src/components/onboarding/OnboardingFlow.tsx");
    expect(onboarding).toContain("ONBOARDING_MAX_STEPS = 2");
    expect(onboarding).toContain('ONBOARDING_HOME_PATH = "/today"');
    expect(onboarding).toContain('data-testid="onboarding-skip"');
    expect(onboarding).toContain("Skip");
    expect(onboarding).toContain('data-testid="onboarding-finish"');
    expect(onboarding).toContain("Go to Today");
    expect(onboarding).toContain("navigate(ONBOARDING_HOME_PATH)");
    expect(onboarding).toContain("onboarding_completed: true");
    expect(onboarding).not.toContain("Choose Your Path");
    expect(onboarding).not.toContain("Set Your Daily Practice");
    expect(onboarding).not.toContain("Your Phoenix Promise");
    expect(onboarding).not.toContain("Begin My Journey");

    const today = read("src/pages/Today.tsx");
    expect(today).toContain("OnboardingFlow");
    expect(today).toContain("onboarding_completed");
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

    const coldPage = read("src/pages/ColdExposure.tsx");
    expect(coldPage).toContain("Hard-enforced clearance gate");
    expect(coldPage).toContain("if (!safetyPassed)");
  });
});
