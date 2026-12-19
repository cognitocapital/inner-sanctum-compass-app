import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COLD_MEDIA_PHASE_LABELS,
  COLD_MEDIA_SESSION_TITLE,
  COLD_TONE_FILES,
  COLD_VOICE_CUE_FILES,
  COLD_VOICE_CUE_SCRIPTS,
  DEFAULT_BREATH_RHYTHM_ENABLED,
  DEFAULT_VOICE_COACH_ENABLED,
  DEFAULT_WARM_AMBIENT_ENABLED,
  STAGE1_VOICE_CUE_SCRIPTS,
  coldToneSrc,
  coldVoiceCueSrc,
  resolveColdVoiceCue,
  resolveStage2OpeningCue,
  shouldPlayBreathRhythmTone,
  stage1VoiceCueForBreathStart,
  stage2MediaPhase,
} from "../src/lib/coldExposure/protocol";
import {
  clearColdMediaSession,
  playBreathRhythmTone,
  startAmbient,
  startKeepAlive,
  stopColdSessionAudio,
  updateColdMediaSession,
} from "../src/lib/coldExposure/audio";
import {
  reacquireScreenWakeLock,
  releaseScreenWakeLock,
  requestScreenWakeLock,
  wakeLockSessionActive,
} from "../src/lib/coldExposure/wakeLock";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("PR 16 — Cold Exposure bench audio engine", () => {
  afterEach(async () => {
    stopColdSessionAudio();
    await releaseScreenWakeLock();
    vi.unstubAllGlobals();
  });

  it("resolves Stage 1 studio cues and keeps breath-by-breath speech off the robotic path", () => {
    const breath = read("src/components/cold-exposure/BreathPrepCoach.tsx");
    const audio = read("src/lib/coldExposure/audio.ts");

    expect(stage1VoiceCueForBreathStart(1, 30)).toBe("stage1-rhythm");
    expect(stage1VoiceCueForBreathStart(21, 30)).toBe("stage1-ten-left");
    expect(stage1VoiceCueForBreathStart(26, 30)).toBe("stage1-five-left");
    expect(stage1VoiceCueForBreathStart(30, 30)).toBe("stage1-last-breath");
    expect(stage1VoiceCueForBreathStart(2, 30)).toBeNull();

    expect(STAGE1_VOICE_CUE_SCRIPTS["stage1-intro"]).toContain("Never do breathwork in or near water");
    expect(COLD_VOICE_CUE_FILES["stage1-retention-start"]).toBe("stage1-retention-start.mp3");
    expect(COLD_VOICE_CUE_FILES["stage1-one-minute"]).toBe("stage1-one-minute.mp3");
    expect(COLD_VOICE_CUE_FILES["stage1-two-minutes"]).toBe("stage1-two-minutes.mp3");
    expect(COLD_VOICE_CUE_FILES["stage1-complete"]).toBe("stage1-complete.mp3");
    expect(coldVoiceCueSrc("stage1-intro")).toBe("/audio/cold-exposure/stage1-intro.mp3");

    expect(breath).toContain("stage1-intro");
    expect(breath).toContain("stage1VoiceCueForBreathStart");
    expect(breath).toContain("playBreathRhythmTone");
    expect(breath).toContain("stage1-retention-start");
    expect(breath).toContain("stage1-one-minute");
    expect(breath).toContain("stage1-two-minutes");
    expect(breath).toContain("stage1-complete");
    expect(breath).not.toContain('speakCue("Breathe in"');
    expect(breath).not.toContain('speakCue("Breathe out"');
    expect(audio).toContain("speakCue");
  });

  it("uses tailored Cold Shower and Cold Plunge opening cues", () => {
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");

    expect(resolveStage2OpeningCue("start-delay", "shower")).toBe("start-delay-shower");
    expect(resolveStage2OpeningCue("start-delay", "plunge")).toBe("start-delay-plunge");
    expect(resolveStage2OpeningCue("enter-cold", "shower")).toBe("enter-cold-shower");
    expect(resolveStage2OpeningCue("enter-cold", "plunge")).toBe("enter-cold-plunge");
    expect(resolveColdVoiceCue("enter-cold", "plunge")).toBe("enter-cold-plunge");
    expect(resolveColdVoiceCue("halfway", "shower")).toBe("halfway");

    expect(COLD_VOICE_CUE_SCRIPTS["start-delay-shower"]).toContain("Cold shower starts in ten seconds");
    expect(COLD_VOICE_CUE_SCRIPTS["enter-cold-plunge"]).toContain("Lower yourself smoothly into the cold");
    expect(coach).toContain("resolveStage2OpeningCue");
    expect(coach).toContain("openingStartCue");
    expect(coach).toContain("mode");
  });

  it("fires continuous inhale and exhale tones and keeps Warm ambient default off", () => {
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");
    const breath = read("src/components/cold-exposure/BreathPrepCoach.tsx");

    expect(DEFAULT_VOICE_COACH_ENABLED).toBe(true);
    expect(DEFAULT_BREATH_RHYTHM_ENABLED).toBe(true);
    expect(DEFAULT_WARM_AMBIENT_ENABLED).toBe(false);
    expect(shouldPlayBreathRhythmTone({ breathRhythmEnabled: true })).toBe(true);
    expect(shouldPlayBreathRhythmTone({ breathRhythmEnabled: false })).toBe(false);

    expect(coldToneSrc("breath-inhale")).toBe("/audio/cold-exposure/tones/breath-inhale.mp3");
    expect(coldToneSrc("breath-exhale")).toBe("/audio/cold-exposure/tones/breath-exhale.mp3");
    expect(COLD_TONE_FILES["ambient-sanctuary"]).toBe("tones/ambient-sanctuary.mp3");
    expect(COLD_TONE_FILES["keep-alive"]).toBe("tones/keep-alive.mp3");

    expect(coach).toContain("playBreathRhythmTone(breathPhase");
    expect(coach).toContain("DEFAULT_WARM_AMBIENT_ENABLED");
    expect(coach).toContain("Warm ambient");
    expect(coach).toContain('data-testid="audio-toggle-warm-ambient"');
    expect(breath).toContain("Warm ambient");
    expect(breath).toContain("Breath rhythm");

    const audioDir = path.join(root, "public/audio/cold-exposure");
    for (const filename of Object.values(COLD_TONE_FILES)) {
      const filePath = path.join(audioDir, filename);
      expect(existsSync(filePath), filename).toBe(true);
      expect(statSync(filePath).size).toBeGreaterThan(0);
    }
  });

  it("documents every voice and tone cue in the swap-ready manifest", () => {
    const manifest = JSON.parse(read("public/audio/cold-exposure/manifest.json")) as {
      cues: Array<{ key: string; filename: string; script: string }>;
      tones: Array<{ key: string; filename: string }>;
    };
    const readme = read("public/audio/cold-exposure/README.md");

    expect(manifest.cues.map((cue) => cue.key)).toEqual(Object.keys(COLD_VOICE_CUE_FILES));
    expect(manifest.tones.map((tone) => tone.key)).toEqual(Object.keys(COLD_TONE_FILES));
    expect(readme).toContain("stage1-intro.mp3");
    expect(readme).toContain("start-delay-shower.mp3");
    expect(readme).toContain("enter-cold-plunge.mp3");
    expect(readme).toContain("tones/breath-exhale.mp3");
    expect(readme.toLowerCase()).toContain("replace");
  });

  it("keeps Media Session and wake-lock helpers safe when browser APIs are absent", async () => {
    expect(COLD_MEDIA_SESSION_TITLE).toBe("Phoenix · Cold Exposure");
    expect(COLD_MEDIA_PHASE_LABELS["stage1-prep"]).toBe("Stage 1 · 30-Breath Prep");
    expect(COLD_MEDIA_PHASE_LABELS["stage1-retention"]).toBe("Stage 1 · Retention");
    expect(COLD_MEDIA_PHASE_LABELS["stage2-shower-flow"]).toBe("Stage 2 · Cold Shower Breath Flow");
    expect(COLD_MEDIA_PHASE_LABELS["stage2-plunge-flow"]).toBe("Stage 2 · Cold Plunge Breath Flow");
    expect(stage2MediaPhase("shower", "breath-flow")).toBe("stage2-shower-flow");
    expect(stage2MediaPhase("plunge", "breath-flow")).toBe("stage2-plunge-flow");

    expect(() => updateColdMediaSession("stage1-prep")).not.toThrow();
    expect(() => clearColdMediaSession()).not.toThrow();
    expect(() => playBreathRhythmTone("inhale", { enabled: true })).not.toThrow();
    expect(() => playBreathRhythmTone("exhale", { enabled: true })).not.toThrow();
    expect(() => startKeepAlive()).not.toThrow();
    expect(() => startAmbient(false)).not.toThrow();
    expect(() => stopColdSessionAudio()).not.toThrow();

    await expect(requestScreenWakeLock()).resolves.toBeUndefined();
    expect(wakeLockSessionActive()).toBe(true);
    await expect(reacquireScreenWakeLock()).resolves.toBeUndefined();
    await expect(releaseScreenWakeLock()).resolves.toBeUndefined();
    expect(wakeLockSessionActive()).toBe(false);

    const wake = read("src/lib/coldExposure/wakeLock.ts");
    const audio = read("src/lib/coldExposure/audio.ts");
    const breath = read("src/components/cold-exposure/BreathPrepCoach.tsx");
    const coach = read("src/components/cold-exposure/GuidedColdCoach.tsx");
    expect(wake).toContain("visibilitychange");
    expect(wake).toContain("reacquireScreenWakeLock");
    expect(audio).toContain("navigator.mediaSession");
    expect(audio).toContain("playsInline");
    expect(audio).toContain("keep-alive");
    expect(audio).toContain("HTMLAudioElement");
    expect(breath).toContain("unlockColdAudio");
    expect(coach).toContain("unlockColdAudio");
    expect(coach).toContain("Never hold your breath in the water");
  });

  it("re-acquires the screen wake lock when the tab becomes visible again", async () => {
    const request = vi.fn(async () => ({ release: vi.fn(async () => undefined) }));
    const listeners = new Map<string, EventListener>();
    vi.stubGlobal("navigator", { wakeLock: { request } });
    vi.stubGlobal("document", {
      visibilityState: "visible",
      addEventListener: (type: string, listener: EventListener) => {
        listeners.set(type, listener);
      },
      removeEventListener: (type: string) => {
        listeners.delete(type);
      },
    });

    await requestScreenWakeLock();
    expect(request).toHaveBeenCalledTimes(1);
    listeners.get("visibilitychange")?.(new Event("visibilitychange"));
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);

    await releaseScreenWakeLock();
    listeners.get("visibilitychange")?.(new Event("visibilitychange"));
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
