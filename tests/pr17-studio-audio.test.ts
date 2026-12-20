import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { COLD_TONE_FILES, COLD_VOICE_CUE_FILES } from "../src/lib/coldExposure/protocol";
import { brainRegions } from "../src/data/brainRegions";
import {
  BRAIN_COMPASS_STUDIO_REGION_IDS,
  BREATHING_PHASE_FILES,
  brainCompassRegionSrc,
  breathingPhaseSrc,
  createStudioClipPlayer,
  hasBrainCompassStudioClip,
  type StudioAudioElement,
} from "../src/lib/studioAudio";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

/** Reads the first MPEG audio frame header after any ID3v2 tag. */
function mp3Header(file: string): { sampleRate: number; bitrateKbps: number; stereo: boolean } {
  const buf = readFileSync(file);
  let offset = 0;
  if (buf.subarray(0, 3).toString("latin1") === "ID3") {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    offset = 10 + size;
  }
  while (offset < buf.length - 4 && !(buf[offset] === 0xff && (buf[offset + 1] & 0xe0) === 0xe0)) offset += 1;
  const b1 = buf[offset + 1];
  const b2 = buf[offset + 2];
  const b3 = buf[offset + 3];
  const mpeg1 = ((b1 >> 3) & 0x03) === 0x03;
  const layer3 = ((b1 >> 1) & 0x03) === 0x01;
  expect(mpeg1 && layer3, file).toBe(true);
  const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const rates = [44100, 48000, 32000];
  return {
    bitrateKbps: bitrates[(b2 >> 4) & 0x0f],
    sampleRate: rates[(b2 >> 2) & 0x03],
    stereo: ((b3 >> 6) & 0x03) !== 0x03,
  };
}

function expectStudioMaster(rel: string) {
  const file = path.join(root, rel);
  expect(existsSync(file), rel).toBe(true);
  expect(statSync(file).size, rel).toBeGreaterThan(2000);
  const header = mp3Header(file);
  expect(header.sampleRate, rel).toBe(48000);
  expect(header.bitrateKbps, rel).toBe(192);
  expect(header.stereo, rel).toBe(true);
}

class FakeAudio implements StudioAudioElement {
  static fail = new Set<string>();
  static created: FakeAudio[] = [];
  preload = "auto";
  currentTime = 0;
  muted = false;
  volume = 1;
  paused = true;
  onended: StudioAudioElement["onended"] = null;
  onerror: StudioAudioElement["onerror"] = null;
  play = vi.fn(() => {
    if (FakeAudio.fail.has(this.src)) return Promise.reject(new Error("NotSupportedError"));
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  constructor(public src: string) {
    FakeAudio.created.push(this);
  }
  finish() {
    this.paused = true;
    this.onended?.call(this, new Event("ended"));
  }
}

const factory = (src: string) => new FakeAudio(src);

describe("PR 17 — Studio audio upgrade (Joseph V3, mastered)", () => {
  it("documents Joseph V3 PRO_STUDIO and the -18 LUFS master in the swap-ready manifests", () => {
    const manifest = JSON.parse(read("public/audio/cold-exposure/manifest.json"));
    const readme = read("public/audio/cold-exposure/README.md");
    expect(manifest.voice).toContain("Joseph V3");
    expect(manifest.voice).toContain("PRO_STUDIO");
    expect(manifest.format).toContain("48 kHz stereo");
    expect(manifest.format).toContain("192 kbps");
    expect(manifest.format).toContain("-18 LUFS");
    expect(manifest.soundDesign.toLowerCase()).toContain("zero synthetic sine waves");
    expect(JSON.stringify(manifest)).not.toContain("WilliamNeural");
    expect(manifest.cues.map((c: { key: string }) => c.key)).toEqual(Object.keys(COLD_VOICE_CUE_FILES));
    expect(manifest.tones.map((t: { key: string }) => t.key)).toEqual(Object.keys(COLD_TONE_FILES));
    expect(readme).toContain("Joseph V3");
    expect(readme).toContain("-18 LUFS");
    expect(readme.toLowerCase()).toContain("replace");

    const breathing = JSON.parse(read("public/audio/breathing/manifest.json"));
    expect(breathing.cues.map((c: { filename: string }) => c.filename)).toEqual(Object.values(BREATHING_PHASE_FILES));
    expect(breathing.cues.map((c: { script: string }) => c.script)).toEqual(["Breathe in", "Hold gently", "Breathe out", "Rest"]);

    const compass = JSON.parse(read("public/audio/brain-compass/manifest.json"));
    expect(compass.cues.map((c: { key: string }) => c.key)).toEqual([...BRAIN_COMPASS_STUDIO_REGION_IDS]);
    for (const cue of compass.cues as Array<{ key: string; script: string }>) {
      const region = brainRegions.find((r) => r.id === cue.key);
      expect(region, cue.key).toBeTruthy();
      expect(cue.script).toBe(`${region!.label}. ${region!.function} ${region!.tbiSequelae}`);
    }
  });

  it("ships every Cold Exposure, Breathing and Brain Compass clip as a 48 kHz stereo 192 kbps master", () => {
    for (const filename of Object.values(COLD_VOICE_CUE_FILES)) expectStudioMaster(`public/audio/cold-exposure/${filename}`);
    for (const filename of Object.values(COLD_TONE_FILES)) expectStudioMaster(`public/audio/cold-exposure/${filename}`);
    for (const filename of Object.values(BREATHING_PHASE_FILES)) expectStudioMaster(`public/audio/breathing/${filename}`);
    for (const id of BRAIN_COMPASS_STUDIO_REGION_IDS) expectStudioMaster(`public/audio/brain-compass/${id}.mp3`);
  });

  it("keeps the Web Audio sine fallback out of the shipped tone files", () => {
    const audio = read("src/lib/coldExposure/audio.ts");
    expect(audio).toContain('safePause(opposite, true)');
    // Sine chime only fires if an MP3 fails; every tone has a real file.
    expect(audio).toContain("if (!played) playWebAudioChime");
  });

  it("Breathing Exercise plays studio MP3s first and keeps speech only as a fallback", async () => {
    const page = read("src/pages/BreathingExercise.tsx");
    expect(breathingPhaseSrc("inhale")).toBe("/audio/breathing/breathe-in.mp3");
    expect(breathingPhaseSrc("hold")).toBe("/audio/breathing/hold-gently.mp3");
    expect(breathingPhaseSrc("exhale")).toBe("/audio/breathing/breathe-out.mp3");
    expect(breathingPhaseSrc("pause")).toBe("/audio/breathing/rest.mp3");
    expect(page).toContain("createStudioClipPlayer");
    expect(page).toContain("breathingPhaseSrc(phaseToSay)");
    expect(page).toContain("if (!played) speakFallback(PHASE_COPY[phaseToSay]");
    expect(page).toContain("getStudioVoice().unlock()");
    expect(page).toContain("stopVoice()");
    expect(page).toContain("useState(false)"); // voice stays opt-in
    expect(page).not.toContain("new SpeechSynthesisUtterance");
    expect(page).toContain("Stop if you feel dizzy");

    FakeAudio.fail.clear();
    FakeAudio.created = [];
    const player = createStudioClipPlayer(factory);
    player.preload((["inhale", "hold", "exhale", "pause"] as const).map(breathingPhaseSrc));
    expect(FakeAudio.created).toHaveLength(4);
    player.unlock();
    await Promise.resolve();
    expect(await player.play(breathingPhaseSrc("inhale"))).toBe(true);
    expect(player.isPlaying()).toBe(true);
    const inhale = FakeAudio.created.find((a) => a.src.endsWith("breathe-in.mp3"))!;
    expect(await player.play(breathingPhaseSrc("exhale"))).toBe(true);
    expect(inhale.pause).toHaveBeenCalled();
    player.stop();
    expect(player.isPlaying()).toBe(false);

    FakeAudio.fail.add(breathingPhaseSrc("hold"));
    expect(await player.play(breathingPhaseSrc("hold"))).toBe(false);
    expect(player.isPlaying()).toBe(false);
  });

  it("Brain Compass Fog Day plays the region's studio MP3, toggles stop, and falls back to speech", async () => {
    const fog = read("src/components/brain-compass/FogDayFallback.tsx");
    expect(fog).toContain("brainCompassRegionSrc(region.id)");
    expect(fog).toContain("if (!played) runFallback()");
    expect(fog).toContain("Stop reading");
    expect(fog).toContain("Listen to this region");
    expect(fog).toContain("not diagnostic");
    expect(brainCompassRegionSrc("hippocampus")).toBe("/audio/brain-compass/hippocampus.mp3");
    expect(hasBrainCompassStudioClip("amygdala")).toBe(true);
    expect(hasBrainCompassStudioClip("not-a-region")).toBe(false);

    FakeAudio.fail.clear();
    FakeAudio.created = [];
    const player = createStudioClipPlayer(factory);
    const onEnded = vi.fn();
    expect(await player.play(brainCompassRegionSrc("amygdala"), { onEnded })).toBe(true);
    FakeAudio.created[0].finish();
    expect(onEnded).toHaveBeenCalledTimes(1);
    expect(player.isPlaying()).toBe(false);

    // A stale clip ending after the user switched regions must not flip state.
    const staleEnded = vi.fn();
    await player.play(brainCompassRegionSrc("dlpfc"), { onEnded: staleEnded });
    const dlpfc = FakeAudio.created.find((a) => a.src.endsWith("dlpfc.mp3"))!;
    await player.play(brainCompassRegionSrc("ofc"));
    dlpfc.finish();
    expect(staleEnded).not.toHaveBeenCalled();

    FakeAudio.fail.add(brainCompassRegionSrc("insula"));
    expect(await player.play(brainCompassRegionSrc("insula"))).toBe(false);
  });

  it("keeps companion and audio copy free of private names and clinical advice", () => {
    const files = [
      "public/audio/cold-exposure/manifest.json",
      "public/audio/cold-exposure/README.md",
      "public/audio/breathing/manifest.json",
      "public/audio/brain-compass/manifest.json",
      "src/lib/studioAudio.ts",
    ];
    for (const rel of files) {
      const text = read(rel);
      expect(text, rel).not.toMatch(/Bailey/i);
      expect(text, rel).not.toMatch(/\b(diagnos(e|is)|prescri|dosage)\b/i);
    }
  });
});
