import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  pauseColdCueAudio,
  playBreathRhythmTone,
  playChime,
  playColdVoiceCue,
  playMilestoneGong,
  resumeColdCueAudio,
  setColdMediaPlaybackState,
  speakCue,
  startAmbient,
  startKeepAlive,
  stopColdSessionAudio,
  stopColdSessionBed,
  unlockColdAudio,
  updateColdMediaSession,
} from "@/lib/coldExposure/audio";
import {
  COLD_DURATION_PRESETS,
  COLD_START_DELAY_SECONDS,
  COLD_VOICE_CUE_SCRIPTS,
  DEFAULT_BREATH_RHYTHM_ENABLED,
  DEFAULT_COLD_DURATION_SECONDS,
  DEFAULT_COLD_MODE,
  DEFAULT_FLOW_BREATH_TARGET,
  DEFAULT_FLOW_CADENCE,
  DEFAULT_STAGE2_GUIDE_MODE,
  DEFAULT_VOICE_COACH_ENABLED,
  DEFAULT_WARM_AMBIENT_ENABLED,
  FLOW_BREATH_PRESETS,
  FLOW_CADENCE_TIMING,
  FLOW_MODE_COPY,
  WARMUP_CUE,
  clampFlowBreathTarget,
  coldCueForElapsed,
  flowCueForBreath,
  formatClock,
  phoneDownCueForRemaining,
  resolveStage2OpeningCue,
  stage2MediaPhase,
  type ColdMode,
  type FlowBreathPhase,
  type FlowCadence,
  type Stage2GuideMode,
} from "@/lib/coldExposure/protocol";
import { releaseScreenWakeLock, requestScreenWakeLock } from "@/lib/coldExposure/wakeLock";
import { DryOnlyGuardrail } from "./DryOnlyGuardrail";
import { SessionControls } from "./SessionControls";

type Phase = "setup" | "delay" | "active" | "warmup";

export type GuidedColdResult = {
  coldSeconds: number;
  coldBreaths?: number;
  mode: ColdMode;
};

type GuidedColdCoachProps = {
  onBackHome: () => void;
  onStop: () => void;
  onFinished: (result: GuidedColdResult) => void;
};

export function GuidedColdCoach({ onBackHome, onStop, onFinished }: GuidedColdCoachProps) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [guideMode, setGuideMode] = useState<Stage2GuideMode>(DEFAULT_STAGE2_GUIDE_MODE);
  const [duration, setDuration] = useState(DEFAULT_COLD_DURATION_SECONDS);
  const [breathTarget, setBreathTarget] = useState(DEFAULT_FLOW_BREATH_TARGET);
  const [cadence, setCadence] = useState<FlowCadence>(DEFAULT_FLOW_CADENCE);
  const [mode, setMode] = useState<ColdMode>(DEFAULT_COLD_MODE);
  const [voiceEnabled, setVoiceEnabled] = useState(DEFAULT_VOICE_COACH_ENABLED);
  const [breathRhythmEnabled, setBreathRhythmEnabled] = useState(DEFAULT_BREATH_RHYTHM_ENABLED);
  const [ambientEnabled, setAmbientEnabled] = useState(DEFAULT_WARM_AMBIENT_ENABLED);
  const [paused, setPaused] = useState(false);
  const [delayLeft, setDelayLeft] = useState(COLD_START_DELAY_SECONDS);
  const [elapsed, setElapsed] = useState(0);
  const [breathNumber, setBreathNumber] = useState(1);
  const [breathPhase, setBreathPhase] = useState<FlowBreathPhase>("inhale");
  const [completedBreaths, setCompletedBreaths] = useState(0);
  const delayCuePlayed = useRef({ start: false, countdown: false });
  const enteredCold = useRef(false);
  const lastFlowCue = useRef("");

  const remaining = Math.max(0, duration - elapsed);
  const timerCue = coldCueForElapsed(elapsed);
  const timing = FLOW_CADENCE_TIMING[cadence];
  const flowCue = flowCueForBreath(breathNumber, breathTarget, breathPhase);
  const isBreathFlow = guideMode === "breath-flow";
  const sessionActive = (phase === "delay" || phase === "active") && !paused;
  const mediaPhase = stage2MediaPhase(mode, guideMode);
  const openingStartCue = resolveStage2OpeningCue("start-delay", mode);

  const mediaHandlers = {
    onPlay: () => setPaused(false),
    onPause: () => setPaused(true),
    onStop: () => {
      stopColdSessionAudio();
      void releaseScreenWakeLock();
      onStop();
    },
  };

  const ringScale = useMemo(() => {
    if (phase !== "active" || paused || !isBreathFlow) return 1;
    return breathPhase === "inhale" ? 1.12 : 0.9;
  }, [breathPhase, isBreathFlow, paused, phase]);

  useEffect(() => {
    if (sessionActive) {
      void requestScreenWakeLock();
      startKeepAlive();
      startAmbient(ambientEnabled);
      updateColdMediaSession(mediaPhase, mediaHandlers, "playing");
    } else {
      void releaseScreenWakeLock();
      if (paused && (phase === "delay" || phase === "active")) {
        pauseColdCueAudio();
        setColdMediaPlaybackState("paused");
        updateColdMediaSession(mediaPhase, mediaHandlers, "paused");
      } else if (phase === "setup") {
        stopColdSessionAudio();
      } else if (phase === "warmup") {
        stopColdSessionBed();
        setColdMediaPlaybackState("paused");
      }
    }
    return () => {
      void releaseScreenWakeLock();
    };
  }, [ambientEnabled, mediaPhase, paused, phase, sessionActive]);

  useEffect(() => {
    return () => {
      stopColdSessionAudio();
      void releaseScreenWakeLock();
    };
  }, []);

  useEffect(() => {
    if (paused) {
      pauseColdCueAudio();
    } else if (phase === "delay" || phase === "active") {
      resumeColdCueAudio();
      startKeepAlive();
      startAmbient(ambientEnabled);
    }
  }, [ambientEnabled, paused, phase]);

  useEffect(() => {
    if (phase !== "delay" || paused) return;
    if (delayLeft <= 0) {
      if (enteredCold.current) return;
      enteredCold.current = true;
      if (isBreathFlow) {
        lastFlowCue.current = "";
        setPhase("active");
        setElapsed(0);
        setBreathNumber(1);
        setBreathPhase("inhale");
        setCompletedBreaths(0);
      } else {
        speakCue("Turn it cold", { enabled: voiceEnabled });
        playChime(breathRhythmEnabled, "soft");
        setPhase("active");
        setElapsed(0);
        speakCue(coldCueForElapsed(0), { enabled: voiceEnabled });
      }
      return;
    }

    if (isBreathFlow) {
      if (delayLeft === COLD_START_DELAY_SECONDS && !delayCuePlayed.current.start) {
        delayCuePlayed.current.start = true;
        void playColdVoiceCue(openingStartCue, { voiceEnabled, chimesEnabled: breathRhythmEnabled, mode });
      }
      if (delayLeft === 3 && !delayCuePlayed.current.countdown) {
        delayCuePlayed.current.countdown = true;
        void playColdVoiceCue("countdown-321", { voiceEnabled, chimesEnabled: breathRhythmEnabled });
      }
    } else {
      speakCue(phoneDownCueForRemaining(delayLeft), { enabled: voiceEnabled });
    }

    const timer = window.setTimeout(() => setDelayLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [
    breathRhythmEnabled,
    breathTarget,
    delayLeft,
    isBreathFlow,
    mode,
    openingStartCue,
    paused,
    phase,
    timing.inhaleMs,
    voiceEnabled,
  ]);

  useEffect(() => {
    if (phase !== "active" || paused || isBreathFlow) return;
    if (elapsed >= duration) {
      playChime(breathRhythmEnabled, "finish");
      speakCue(WARMUP_CUE, { enabled: voiceEnabled });
      setPhase("warmup");
      return;
    }
    if (elapsed === 0 || elapsed === 15 || elapsed === 45 || elapsed === 90) {
      speakCue(coldCueForElapsed(elapsed), { enabled: voiceEnabled });
    }
    const timer = window.setTimeout(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [breathRhythmEnabled, duration, elapsed, isBreathFlow, paused, phase, voiceEnabled]);

  useEffect(() => {
    if (phase !== "active" || paused || !isBreathFlow) return;
    const timer = window.setTimeout(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [elapsed, isBreathFlow, paused, phase]);

  useEffect(() => {
    if (phase !== "active" || paused || !isBreathFlow) return;

    const cue = flowCueForBreath(breathNumber, breathTarget, breathPhase);
    const cueId = `${breathNumber}-${breathPhase}`;
    if (lastFlowCue.current !== cueId) {
      lastFlowCue.current = cueId;
      playBreathRhythmTone(breathPhase, {
        enabled: breathRhythmEnabled,
        ducked: Boolean(cue.voiceCue && voiceEnabled),
      });
      if (cue.voiceCue) {
        void playColdVoiceCue(cue.voiceCue, {
          voiceEnabled,
          chimesEnabled: breathRhythmEnabled,
          mode,
        });
      }
    }

    const durationMs = breathPhase === "inhale" ? timing.inhaleMs : timing.exhaleMs;
    const timer = window.setTimeout(() => {
      if (breathPhase === "inhale") {
        setBreathPhase("exhale");
        return;
      }

      const nextCompleted = completedBreaths + 1;
      setCompletedBreaths(nextCompleted);
      if (nextCompleted >= breathTarget) {
        playMilestoneGong(breathRhythmEnabled);
        void playColdVoiceCue("finish", { voiceEnabled, chimesEnabled: breathRhythmEnabled });
        setPhase("warmup");
        return;
      }

      setBreathNumber(nextCompleted + 1);
      setBreathPhase("inhale");
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [
    breathNumber,
    breathPhase,
    breathRhythmEnabled,
    breathTarget,
    completedBreaths,
    isBreathFlow,
    mode,
    paused,
    phase,
    timing.exhaleMs,
    timing.inhaleMs,
    voiceEnabled,
  ]);

  const startDelay = () => {
    unlockColdAudio();
    delayCuePlayed.current = { start: false, countdown: false };
    enteredCold.current = false;
    lastFlowCue.current = "";
    setPaused(false);
    setDelayLeft(COLD_START_DELAY_SECONDS);
    setElapsed(0);
    setBreathNumber(1);
    setBreathPhase("inhale");
    setCompletedBreaths(0);
    setPhase("delay");
    startKeepAlive();
    startAmbient(ambientEnabled);
    void requestScreenWakeLock();
    updateColdMediaSession(mediaPhase, mediaHandlers, "playing");
  };

  const handleBack = () => {
    stopColdSessionAudio();
    if (phase === "setup") {
      onBackHome();
      return;
    }
    setPaused(false);
    setPhase("setup");
  };

  const handleStop = () => {
    stopColdSessionAudio();
    void releaseScreenWakeLock();
    onStop();
  };

  const finishResult = (): GuidedColdResult => ({
    coldSeconds: elapsed || (isBreathFlow ? completedBreaths * ((timing.inhaleMs + timing.exhaleMs) / 1000) : duration),
    coldBreaths: isBreathFlow ? completedBreaths : undefined,
    mode,
  });

  if (phase === "setup") {
    return (
      <div className="space-y-5" data-testid="stage2-setup">
        <DryOnlyGuardrail />
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-5 sm:p-6 space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#F6F1EA]">Stage 2 — Guided Cold Exposure</h2>
              <p className="text-sm text-[#B8AFA6] mt-1 leading-relaxed">
                Audio-first. Put the phone down. Keep breathing. Never hold your breath in the water.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm text-[#F6F1EA]">Guide</p>
              <div className="grid grid-cols-2 gap-2" data-testid="stage2-guide-mode">
                <button
                  type="button"
                  onClick={() => setGuideMode("breath-flow")}
                  className={cn(
                    "rounded-2xl border p-3 text-sm text-left",
                    guideMode === "breath-flow"
                      ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                      : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                  )}
                  data-testid="guide-mode-breath-flow"
                >
                  <div className="font-medium">Breath Flow</div>
                  <div className="text-xs mt-1 leading-relaxed">{FLOW_MODE_COPY}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setGuideMode("timer")}
                  className={cn(
                    "rounded-2xl border p-3 text-sm text-left",
                    guideMode === "timer"
                      ? "bg-[#7FA88C]/15 border-[#7FA88C]/40 text-[#F6F1EA]"
                      : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                  )}
                  data-testid="guide-mode-timer"
                >
                  <div className="font-medium">Timer</div>
                  <div className="text-xs mt-1 leading-relaxed">Keep the 15s–3 min duration ladder.</div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm text-[#F6F1EA]">Mode</p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: "shower", label: "Cold shower finish" },
                  { id: "plunge", label: "Cold plunge" },
                ] as const).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMode(option.id)}
                    className={cn(
                      "rounded-2xl border p-3 text-sm text-left",
                      mode === option.id
                        ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                        : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {isBreathFlow ? (
              <>
                <div className="space-y-2">
                  <p className="text-sm text-[#F6F1EA]">Breath target</p>
                  <div className="grid grid-cols-2 gap-2" data-testid="flow-breath-presets">
                    {FLOW_BREATH_PRESETS.map((preset) => (
                      <button
                        key={preset.breaths}
                        type="button"
                        onClick={() => setBreathTarget(preset.breaths)}
                        className={cn(
                          "rounded-2xl border p-3 text-left min-h-[72px]",
                          breathTarget === preset.breaths
                            ? "bg-[#7FA88C]/15 border-[#7FA88C]/40"
                            : "bg-[#24201C] border-[#F6F1EA]/10",
                        )}
                      >
                        <div className="font-medium text-[#F6F1EA]">{preset.label}</div>
                        <div className="text-xs text-[#877E75]">{preset.hint}</div>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setBreathTarget((value) => clampFlowBreathTarget(value - 1))}
                      className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
                      aria-label="Fewer breaths"
                    >
                      −
                    </Button>
                    <div className="min-w-[72px] text-center font-serif text-3xl" data-testid="flow-breath-target">
                      {breathTarget}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setBreathTarget((value) => clampFlowBreathTarget(value + 1))}
                      className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
                      aria-label="More breaths"
                    >
                      +
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm text-[#F6F1EA]">Breath cadence</p>
                  <div className="grid gap-2" data-testid="flow-cadence-options">
                    {(Object.keys(FLOW_CADENCE_TIMING) as FlowCadence[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setCadence(option)}
                        className={cn(
                          "rounded-2xl border p-3 text-sm text-left",
                          cadence === option
                            ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                            : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                        )}
                      >
                        {FLOW_CADENCE_TIMING[option].label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-2" data-testid="timer-duration-ladder">
                <p className="text-sm text-[#F6F1EA]">Time in the cold</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {COLD_DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.seconds}
                      type="button"
                      onClick={() => setDuration(preset.seconds)}
                      className={cn(
                        "rounded-2xl border p-3 text-left min-h-[72px]",
                        duration === preset.seconds
                          ? "bg-[#7FA88C]/15 border-[#7FA88C]/40"
                          : "bg-[#24201C] border-[#F6F1EA]/10",
                      )}
                    >
                      <div className="font-medium text-[#F6F1EA]">{preset.label}</div>
                      <div className="text-xs text-[#877E75]">{preset.hint}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2" data-testid="stage2-audio-toggles">
              <button
                type="button"
                onClick={() => setVoiceEnabled((value) => !value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm border",
                  voiceEnabled
                    ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                    : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                )}
                data-testid="audio-toggle-voice"
              >
                Voice coach (Studio AU)
              </button>
              <button
                type="button"
                onClick={() => setBreathRhythmEnabled((value) => !value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm border",
                  breathRhythmEnabled
                    ? "bg-[#7FA88C]/15 border-[#7FA88C]/40 text-[#F6F1EA]"
                    : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                )}
                data-testid="audio-toggle-breath-rhythm"
              >
                Breath rhythm
              </button>
              <button
                type="button"
                onClick={() => setAmbientEnabled((value) => !value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm border",
                  ambientEnabled
                    ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                    : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                )}
                data-testid="audio-toggle-warm-ambient"
                aria-pressed={ambientEnabled}
              >
                Warm ambient
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                onClick={startDelay}
                className="flex-1 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
                data-testid="start-cold-exposure"
              >
                Start Cold Exposure
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={onBackHome}
                className="flex-1 bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
              >
                Back
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "delay") {
    return (
      <div className="space-y-5" data-testid="stage2-delay">
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6 text-center">
            <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Phone down</p>
            <h2 className="font-serif text-3xl">Put your phone down safely</h2>
            <p className="text-sm text-[#B8AFA6] leading-relaxed">
              Step to the water, take a steady breath. You do not need the phone in the cold.
            </p>
            <div className="font-serif text-6xl text-[#F6F1EA]" data-testid="phone-down-countdown">
              {delayLeft}
            </div>
            <p className="text-sm text-[#F6F1EA]">
              {isBreathFlow
                ? delayLeft <= 3
                  ? COLD_VOICE_CUE_SCRIPTS["countdown-321"]
                  : COLD_VOICE_CUE_SCRIPTS[openingStartCue]
                : phoneDownCueForRemaining(delayLeft)}
            </p>
            <SessionControls
              paused={paused}
              onPauseToggle={() => setPaused((value) => !value)}
              onBack={handleBack}
              onStop={handleStop}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "active" && isBreathFlow) {
    return (
      <div className="space-y-5" data-testid="stage2-active-flow">
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6">
            <div className="text-center space-y-1">
              <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">
                {mode === "shower" ? "Cold shower finish" : "Cold plunge"}
              </p>
              <h2 className="font-serif text-2xl">Stay with the breath</h2>
              <p className="text-sm text-[#B8AFA6]">Never hold your breath in the water.</p>
            </div>
            <div className="flex justify-center py-2">
              <div
                className="flex h-56 w-56 flex-col items-center justify-center rounded-full border border-[#F6F1EA]/10"
                style={{
                  background:
                    "radial-gradient(circle at 50% 38%, rgba(217,119,66,0.24), rgba(127,168,140,0.12) 55%, rgba(29,26,23,0.25) 75%)",
                  transform: `scale(${ringScale})`,
                  transition: `transform ${breathPhase === "inhale" ? timing.inhaleMs : timing.exhaleMs}ms ease-in-out`,
                }}
                data-testid="flow-breath-ring"
              >
                <div className="font-serif text-3xl text-[#F6F1EA]" data-testid="flow-breath-count">
                  Breath {breathNumber} of {breathTarget}
                </div>
                <div
                  className="mt-2 text-sm tracking-[0.16em] uppercase text-[#B8AFA6]"
                  data-testid="flow-breath-phase"
                >
                  {paused ? "Paused" : breathPhase === "inhale" ? "BREATHE IN" : "SLOW EXHALE"}
                </div>
              </div>
            </div>
            <p className="text-center text-[#F6F1EA] leading-relaxed" data-testid="flow-live-cue">
              {breathNumber === 1 && breathPhase === "inhale"
                ? COLD_VOICE_CUE_SCRIPTS[resolveStage2OpeningCue("enter-cold", mode)]
                : flowCue.visualCue}
            </p>
            <p className="text-center text-xs text-[#877E75]" data-testid="flow-elapsed-note">
              {formatClock(elapsed)} in the cold
            </p>
            <SessionControls
              paused={paused}
              onPauseToggle={() => setPaused((value) => !value)}
              onBack={handleBack}
              onStop={handleStop}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "active") {
    return (
      <div className="space-y-5" data-testid="stage2-active">
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6">
            <div className="text-center space-y-1">
              <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">
                {mode === "shower" ? "Cold shower finish" : "Cold plunge"}
              </p>
              <h2 className="font-serif text-2xl">Stay with the breath</h2>
              <p className="text-sm text-[#B8AFA6]">Never hold your breath in the water.</p>
            </div>
            <div className="flex justify-center">
              <div className="flex h-48 w-48 flex-col items-center justify-center rounded-full border border-[#F6F1EA]/10 bg-[#7FA88C]/10">
                <div className="font-serif text-5xl" data-testid="cold-remaining">
                  {formatClock(remaining)}
                </div>
                <div className="text-xs uppercase tracking-[0.16em] text-[#877E75] mt-1">
                  {paused ? "Paused" : "In the cold"}
                </div>
              </div>
            </div>
            <p className="text-center text-[#F6F1EA] leading-relaxed" data-testid="cold-live-cue">
              {timerCue}
            </p>
            <SessionControls
              paused={paused}
              onPauseToggle={() => setPaused((value) => !value)}
              onBack={handleBack}
              onStop={handleStop}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="stage2-warmup">
      <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
        <CardContent className="p-6 space-y-5 text-center">
          <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Warm-up</p>
          <h2 className="font-serif text-3xl">Warm up naturally</h2>
          <p className="text-sm text-[#B8AFA6] leading-relaxed">
            {isBreathFlow ? COLD_VOICE_CUE_SCRIPTS.finish : WARMUP_CUE}
          </p>
          <p className="text-sm text-[#F6F1EA]" data-testid="warmup-session-summary">
            {isBreathFlow
              ? `${completedBreaths} breaths completed · ${formatClock(elapsed)} in the cold`
              : `${formatClock(duration)} in the cold`}
          </p>
          <Button
            type="button"
            onClick={() => onFinished(finishResult())}
            className="bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
          >
            Finish session
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
