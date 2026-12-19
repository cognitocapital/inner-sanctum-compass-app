import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COLD_DURATION_PRESETS,
  COLD_START_DELAY_SECONDS,
  DEFAULT_BREATH_COUNT,
  DEFAULT_COLD_DURATION_SECONDS,
  DRY_ONLY_WARNING,
  PAGE_SUBTITLE,
  PAGE_TITLE,
  RETENTION_MILESTONE_CUE,
  RETENTION_WINDOW_SECONDS,
  WIM_HOF_LINKS,
  coldCueForElapsed,
  createRetentionSession,
  endRetentionDeliberately,
  logRecoveryBreath,
  phoneDownCueForRemaining,
  shouldAnnounceFiveBreathsLeft,
  shouldAnnounceRetentionComplete,
  shouldAnnounceRetentionMilestone,
  tickRetention,
} from "../src/lib/coldExposure/protocol";
import {
  createSessionId,
  readColdSummary,
  saveColdSession,
  summariseColdHistory,
} from "../src/lib/coldExposure/sessionHistory";
import { localDemoVideoAvailable } from "../src/lib/coldExposure/demoVideo";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

function readColdUi(): string {
  return [
    "src/pages/ColdExposure.tsx",
    "src/pages/rooms/PracticeRoom.tsx",
    "src/components/cold-exposure/WimHofAttribution.tsx",
    "src/components/cold-exposure/HowItWorks.tsx",
    "src/components/cold-exposure/VideoDemonstration.tsx",
    "src/components/cold-exposure/DryOnlyGuardrail.tsx",
    "src/components/cold-exposure/BreathPrepCoach.tsx",
    "src/components/cold-exposure/GuidedColdCoach.tsx",
    "src/components/cold-exposure/HistoryStrip.tsx",
    "src/components/cold-exposure/SessionControls.tsx",
    "src/components/ice/FrostSafetyQuiz.tsx",
    "src/lib/coldExposure/protocol.ts",
  ]
    .map(read)
    .join("\n");
}

describe("PR 14 — Cold Exposure Coach and Michael's breath-retention protocol", () => {
  it("renames Cold comfort back to Cold Exposure on Practice and the coach page", () => {
    const practice = read("src/pages/rooms/PracticeRoom.tsx");
    const cold = read("src/pages/ColdExposure.tsx");
    const gratitude = read("src/pages/GratitudeJourney.tsx");

    expect(practice).toContain('label: "Cold Exposure"');
    expect(practice).toContain("Deliberate cold exposure, built safely for recovery");
    expect(practice).not.toContain("Cold comfort");
    expect(cold).toContain("Cold Exposure");
    expect(cold).toContain(PAGE_SUBTITLE);
    expect(cold).not.toContain("Cold comfort");
    expect(gratitude).toContain("Open Cold Exposure");
    expect(gratitude).not.toContain("Open cold comfort");
    expect(PAGE_TITLE).toBe("Cold Exposure");
  });

  it("credits Wim Hof as the OG inspiration with verified external links", () => {
    const attribution = read("src/components/cold-exposure/WimHofAttribution.tsx");
    const cold = read("src/pages/ColdExposure.tsx");

    expect(cold).toContain("WimHofAttribution");
    expect(attribution).toContain("Wim Hof");
    expect(attribution).toContain("OG pioneer");
    expect(attribution).toContain("Michael");
    expect(attribution).toContain('target="_blank"');
    expect(attribution).toContain('rel="noopener noreferrer"');
    expect(attribution).toContain("Wim Hof Method — Official Site");
    expect(attribution).toContain("Wim Hof Method — How to Start Practising");
    expect(attribution).toContain("Wim Hof — Official YouTube Channel");
    expect(WIM_HOF_LINKS.official).toBe("https://www.wimhofmethod.com/");
    expect(WIM_HOF_LINKS.practice).toBe("https://www.wimhofmethod.com/practice-the-method");
    expect(WIM_HOF_LINKS.youtube).toBe("https://www.youtube.com/channel/UCxHTM1FYxeC4F7xDsBVltGg");
  });

  it("shows the visual walkthrough and a drop-in video slot with a graceful fallback", async () => {
    const how = read("src/components/cold-exposure/HowItWorks.tsx");
    const video = read("src/components/cold-exposure/VideoDemonstration.tsx");
    const cold = read("src/pages/ColdExposure.tsx");

    expect(cold).toContain("HowItWorks");
    expect(cold).toContain("VideoDemonstration");
    expect(how).toContain("Dry breath prep and retention, seated");
    expect(how).toContain("Phone down, then enter the cold");
    expect(how).toContain("Steady shoulders, then warm up naturally");
    expect(video).toContain("/videos/cold-exposure-demo.mp4");
    expect(video).toContain("animated-demo-fallback");
    expect(video).toContain("Watch Wim Hof");

    const missing = await localDemoVideoAvailable("/videos/cold-exposure-demo.mp4", async () =>
      new Response("missing", { status: 404, headers: { "content-type": "text/html" } }),
    );
    expect(missing).toBe(false);

    const present = await localDemoVideoAvailable("/videos/cold-exposure-demo.mp4", async () =>
      new Response(null, { status: 200, headers: { "content-type": "video/mp4" } }),
    );
    expect(present).toBe(true);
  });

  it("keeps the TBI vertigo check first and shows the dry-only breathwork guardrail before Stage 1", () => {
    const quiz = read("src/components/ice/FrostSafetyQuiz.tsx");
    const cold = read("src/pages/ColdExposure.tsx");
    const breath = read("src/components/cold-exposure/BreathPrepCoach.tsx");
    const guardrail = read("src/components/cold-exposure/DryOnlyGuardrail.tsx");

    expect(cold).toContain("FrostSafetyQuiz");
    expect(cold).toContain("showSafetyQuiz");
    expect(quiz).toContain("Are you experiencing vertigo or dizziness today?");
    expect(quiz).toContain('Ch4: "The vertigo slowly subsides... learning to trust the process."');
    expect(breath).toContain("DryOnlyGuardrail");
    expect(guardrail).toContain(DRY_ONLY_WARNING);
    expect(DRY_ONLY_WARNING.toLowerCase()).toContain("never in or near water");
    expect(DRY_ONLY_WARNING.toLowerCase()).toContain("never hold your breath");
    expect(guardrail).toContain("https://www.wimhofmethod.com/faq");
  });

  it("defaults breath prep to 30 breaths and runs a 2-minute retention window with a 1:00 milestone", () => {
    const breath = read("src/components/cold-exposure/BreathPrepCoach.tsx");
    expect(DEFAULT_BREATH_COUNT).toBe(30);
    expect(breath).toContain("DEFAULT_BREATH_COUNT");
    expect(breath).toContain("20");
    expect(breath).toContain("30");
    expect(breath).toContain("40");
    expect(breath).toContain("Voice coach");
    expect(breath).toContain("Breath rhythm");
    expect(read("src/lib/coldExposure/protocol.ts")).toContain("5 breaths left");
    expect(breath).toContain("stage1VoiceCueForBreathStart");
    expect(read("src/lib/coldExposure/protocol.ts")).toContain("stage1-five-left");
    expect(breath).toContain("Take recovery breath");
    expect(breath).toContain("End retention");
    expect(breath).toContain("retention-centre-control");
    expect(breath).toContain('data-testid="stage1-retention"');
    expect(breath).toContain('className="space-y-5" data-testid="stage1-retention"');
    expect(breath).not.toContain('data-testid="stage1-retention" onClick');
    expect(shouldAnnounceFiveBreathsLeft(25, 30)).toBe(true);
    expect(shouldAnnounceFiveBreathsLeft(24, 30)).toBe(false);

    let session = createRetentionSession();
    for (let i = 0; i < 59; i += 1) session = tickRetention(session);
    expect(session.elapsedSeconds).toBe(59);
    expect(session.milestoneReached).toBe(false);

    const beforeMilestone = session.elapsedSeconds;
    session = tickRetention(session);
    expect(session.elapsedSeconds).toBe(60);
    expect(session.milestoneReached).toBe(true);
    expect(shouldAnnounceRetentionMilestone(beforeMilestone, session.elapsedSeconds)).toBe(true);
    expect(RETENTION_MILESTONE_CUE).toContain("1 minute reached");

    session = logRecoveryBreath(session);
    session = logRecoveryBreath(session);
    expect(session.recoveryBreaths).toBe(2);
    expect(session.elapsedSeconds).toBe(60);

    for (let i = 0; i < 60; i += 1) session = tickRetention(session);
    expect(session.elapsedSeconds).toBe(RETENTION_WINDOW_SECONDS);
    expect(session.completed).toBe(true);
    expect(shouldAnnounceRetentionComplete(119, 120)).toBe(true);
    expect(session.recoveryBreaths).toBe(2);

    const early = endRetentionDeliberately(createRetentionSession());
    expect(early.endedEarly).toBe(true);
  });

  it("offers guided cold presets, a 10-second phone-down delay, and Pause/Back/Stop", () => {
    const coldCoach = read("src/components/cold-exposure/GuidedColdCoach.tsx");
    const controls = read("src/components/cold-exposure/SessionControls.tsx");
    const home = read("src/pages/ColdExposure.tsx");

    expect(home).toContain("Guided Cold Exposure");
    expect(COLD_DURATION_PRESETS.map((preset) => preset.seconds)).toEqual([15, 30, 45, 60, 120, 180]);
    expect(DEFAULT_COLD_DURATION_SECONDS).toBe(30);
    expect(COLD_START_DELAY_SECONDS).toBe(10);
    expect(coldCoach).toContain("Cold shower finish");
    expect(coldCoach).toContain("Cold plunge");
    expect(coldCoach).toContain("Start Cold Exposure");
    expect(coldCoach).toContain("COLD_START_DELAY_SECONDS");
    expect(coldCoach).toContain("SessionControls");
    expect(controls).toContain("Pause");
    expect(controls).toContain("Back");
    expect(controls).toContain("Stop");
    expect(phoneDownCueForRemaining(10)).toContain("Put your phone down safely");
    expect(phoneDownCueForRemaining(3)).toBe("3");
    expect(phoneDownCueForRemaining(0)).toBe("Turn it cold");
    expect(coldCueForElapsed(0)).toContain("Meet the cold");
    expect(coldCueForElapsed(15)).toContain("Drop your shoulders");
    expect(coldCueForElapsed(45)).toContain("shock fading");
    expect(coldCueForElapsed(90)).toContain("Steady and grounded");
    expect(coldCoach).toContain("Never hold your breath in the water");
    expect(read("src/lib/coldExposure/protocol.ts")).toContain("warm up naturally");
    expect(coldCoach).toContain("WARMUP_CUE");
  });

  it("saves a calm session history with no XP, levels, INCOG badges, or fake HRV", () => {
    const ui = readColdUi();
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    saveColdSession(
      {
        id: createSessionId(new Date("2026-12-19T04:00:00.000Z")),
        completedAt: "2026-12-19T04:00:00.000Z",
        breathCount: 30,
        holdSeconds: 120,
        recoveryBreaths: 1,
        coldSeconds: 30,
        mode: "shower",
      },
      storage,
    );

    const summary = readColdSummary(storage);
    expect(summary.sessionsCompleted).toBe(1);
    expect(summary.longestHoldSeconds).toBe(120);
    expect(summary.timeInColdSeconds).toBe(30);
    expect(summariseColdHistory([]).sessionsCompleted).toBe(0);

    const history = read("src/components/cold-exposure/HistoryStrip.tsx");
    expect(history).toContain("Sessions completed");
    expect(history).toContain("Longest hold");
    expect(history).toContain("Time in the cold");

    expect(ui).not.toMatch(/\bXP\b/);
    expect(ui).not.toMatch(/\bLevel\b/);
    expect(ui).not.toContain("INCOG 2.0");
    expect(ui).not.toContain("HRV");
    expect(ui).not.toContain("Cold comfort");
    expect(read("src/pages/ColdExposure.tsx")).toContain("Hard-enforced clearance gate");
    expect(read("src/pages/ColdExposure.tsx")).toContain("if (!safetyPassed)");
    expect(read("src/pages/ColdExposure.tsx")).toContain('toolId="cold-exposure"');
    expect(read("src/lib/coldExposure/wakeLock.ts")).toContain("wakeLock");
  });
});
