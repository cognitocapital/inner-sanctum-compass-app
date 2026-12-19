import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COLD_VOICE_CUE_FILES,
  COLD_VOICE_CUE_SCRIPTS,
  DEFAULT_FLOW_BREATH_TARGET,
  DEFAULT_FLOW_CADENCE,
  DEFAULT_STAGE2_GUIDE_MODE,
  FLOW_BREATH_PRESETS,
  FLOW_CADENCE_TIMING,
  FLOW_MODE_COPY,
  clampFlowBreathTarget,
  flowCueForBreath,
  halfwayFlowBreath,
} from "../src/lib/coldExposure/protocol";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("PR 15 — Cold Exposure Breath-Paced Flow Mode", () => {
  it("defaults Stage 2 Guided Cold Exposure to Breath Flow and keeps Timer selectable", () => {
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");
    const page = read("src/pages/ColdExposure.tsx");

    expect(DEFAULT_STAGE2_GUIDE_MODE).toBe("breath-flow");
    expect(page).toContain("GuidedColdCoach");
    expect(coach).toContain("DEFAULT_STAGE2_GUIDE_MODE");
    expect(coach).toContain('useState<Stage2GuideMode>(DEFAULT_STAGE2_GUIDE_MODE)');
    expect(coach).toContain("Breath Flow");
    expect(coach).toContain("FLOW_MODE_COPY");
    expect(FLOW_MODE_COPY).toBe(
      "Count slow breaths, not seconds — drop into flow instead of watching the clock.",
    );
    expect(coach).toContain('data-testid="guide-mode-timer"');
    expect(coach).toContain("Timer");
    expect(coach).toContain("COLD_DURATION_PRESETS");
    expect(coach).toContain("timer-duration-ladder");
    expect(read("src/lib/coldExposure/protocol.ts")).toContain('label: "15s"');
  });

  it("renders breath target presets, custom stepper, and cadence options", () => {
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");

    expect(DEFAULT_FLOW_BREATH_TARGET).toBe(20);
    expect(DEFAULT_FLOW_CADENCE).toBe("steady");
    expect(FLOW_BREATH_PRESETS.map((preset) => preset.breaths)).toEqual([10, 15, 20, 30]);
    expect(FLOW_BREATH_PRESETS.map((preset) => preset.hint)).toEqual([
      "~1.5 min",
      "~2 min",
      "~3 min",
      "~4.5 min",
    ]);
    expect(FLOW_CADENCE_TIMING.steady.label).toBe("Steady (4s in · 6s out)");
    expect(FLOW_CADENCE_TIMING.gentle.label).toBe("Gentle (3s in · 5s out)");
    expect(coach).toContain("FLOW_BREATH_PRESETS");
    expect(coach).toContain("flow-breath-presets");
    expect(coach).toContain("flow-breath-target");
    expect(coach).toContain("clampFlowBreathTarget");
    expect(coach).toContain("Fewer breaths");
    expect(coach).toContain("More breaths");
    expect(coach).toContain("FLOW_CADENCE_TIMING");
    expect(coach).toContain("flow-cadence-options");
    expect(coach).toContain("Voice coach (Studio AU)");
    expect(coach).toContain("Breath rhythm");
    expect(coach).toContain("Warm ambient");
    expect(coach).toContain("Cold shower finish");
    expect(coach).toContain("Cold plunge");

    expect(clampFlowBreathTarget(20)).toBe(20);
    expect(clampFlowBreathTarget(4)).toBe(5);
    expect(clampFlowBreathTarget(61)).toBe(60);
    expect(clampFlowBreathTarget(15)).toBe(15);
  });

  it("schedules calm, non-annoying studio cues across the breath-paced session", () => {
    expect(flowCueForBreath(1, 20, "inhale").voiceCue).toBe("enter-cold");
    expect(flowCueForBreath(2, 20, "inhale").voiceCue).toBe("breath-in");
    expect(flowCueForBreath(2, 20, "exhale").voiceCue).toBe("breath-out");
    expect(flowCueForBreath(3, 20, "inhale").voiceCue).toBe("drop-shoulders");
    expect(flowCueForBreath(4, 20, "inhale").voiceCue).toBeNull();
    expect(flowCueForBreath(4, 20, "inhale").playChime).toBe(true);
    expect(flowCueForBreath(5, 20, "inhale").voiceCue).toBeNull();
    expect(flowCueForBreath(6, 20, "inhale").voiceCue).toBe("find-flow");
    expect(halfwayFlowBreath(20)).toBe(10);
    expect(flowCueForBreath(10, 20, "inhale").voiceCue).toBe("halfway");
    expect(flowCueForBreath(16, 20, "inhale").voiceCue).toBe("five-left");
    expect(flowCueForBreath(20, 20, "inhale").voiceCue).toBe("last-breath");
    expect(flowCueForBreath(6, 8, "inhale").voiceCue).toBeNull();
    expect(flowCueForBreath(4, 8, "inhale").voiceCue).toBe("five-left");
  });

  it("renders Breath X of Y in the active flow ring and never shows XP, levels, INCOG, or fake HRV", () => {
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");
    const page = read("src/pages/ColdExposure.tsx");
    const audio = read("src/lib/coldExposure/audio.ts");
    const ui = [coach, page, audio, read("src/lib/coldExposure/protocol.ts")].join("\n");

    expect(coach).toContain("Breath {breathNumber} of {breathTarget}");
    expect(coach).toContain("BREATHE IN");
    expect(coach).toContain("SLOW EXHALE");
    expect(coach).toContain('data-testid="stage2-active-flow"');
    expect(coach).toContain("flow-elapsed-note");
    expect(coach).toContain("unlockColdAudio");
    expect(coach).toContain("Never hold your breath in the water");
    expect(coach).toContain("SessionControls");
    expect(coach).toContain("requestScreenWakeLock");
    expect(audio).toContain("playColdVoiceCue");
    expect(audio).toContain("speakCue");
    expect(audio).toContain("coldVoiceCueSrc");
    expect(read("src/lib/coldExposure/protocol.ts")).toContain("/audio/cold-exposure/");

    expect(ui).not.toMatch(/\bXP\b/);
    expect(ui).not.toMatch(/\bLevel\b/);
    expect(ui).not.toContain("INCOG 2.0");
    expect(ui).not.toContain("HRV");
  });

  it("ships the studio Australian cue pack with a swap-ready manifest", () => {
    const audioDir = path.join(root, "public/audio/cold-exposure");
    const manifestPath = path.join(audioDir, "manifest.json");
    const readmePath = path.join(audioDir, "README.md");

    expect(existsSync(manifestPath)).toBe(true);
    expect(existsSync(readmePath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      cues: Array<{ key: string; filename: string; script: string }>;
      tones: Array<{ key: string; filename: string; script: string }>;
    };
    expect(manifest.cues.length).toBeGreaterThanOrEqual(11);

    const originalStage2Keys = [
      "start-delay",
      "countdown-321",
      "enter-cold",
      "breath-in",
      "breath-out",
      "drop-shoulders",
      "find-flow",
      "halfway",
      "five-left",
      "last-breath",
      "finish",
    ] as const;
    for (const key of originalStage2Keys) {
      const cue = manifest.cues.find((entry) => entry.key === key);
      expect(cue, key).toBeTruthy();
      expect(cue?.filename).toBe(COLD_VOICE_CUE_FILES[key]);
      expect(cue?.script).toBe(COLD_VOICE_CUE_SCRIPTS[key]);
    }

    for (const cue of manifest.cues) {
      expect(cue.filename).toBe(COLD_VOICE_CUE_FILES[cue.key as keyof typeof COLD_VOICE_CUE_FILES]);
      expect(cue.script).toBe(COLD_VOICE_CUE_SCRIPTS[cue.key as keyof typeof COLD_VOICE_CUE_SCRIPTS]);
      const filePath = path.join(audioDir, cue.filename);
      expect(existsSync(filePath), cue.filename).toBe(true);
      expect(statSync(filePath).size).toBeGreaterThan(0);
    }

    expect(manifest.tones.length).toBeGreaterThanOrEqual(5);
    for (const tone of manifest.tones) {
      const filePath = path.join(audioDir, tone.filename);
      expect(existsSync(filePath), tone.filename).toBe(true);
      expect(statSync(filePath).size).toBeGreaterThan(0);
    }

    const readme = readFileSync(readmePath, "utf8");
    expect(readme.toLowerCase()).toContain("replace");
    expect(readme).toContain(".mp3");
  });
});
