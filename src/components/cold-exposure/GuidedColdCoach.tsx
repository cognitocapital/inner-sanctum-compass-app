import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { playChime, speakCue, stopSpeech } from "@/lib/coldExposure/audio";
import {
  COLD_DURATION_PRESETS,
  COLD_START_DELAY_SECONDS,
  DEFAULT_COLD_DURATION_SECONDS,
  DEFAULT_COLD_MODE,
  WARMUP_CUE,
  coldCueForElapsed,
  formatClock,
  phoneDownCueForRemaining,
  type ColdMode,
} from "@/lib/coldExposure/protocol";
import { releaseScreenWakeLock, requestScreenWakeLock } from "@/lib/coldExposure/wakeLock";
import { DryOnlyGuardrail } from "./DryOnlyGuardrail";
import { SessionControls } from "./SessionControls";

type Phase = "setup" | "delay" | "active" | "warmup";

export type GuidedColdResult = {
  coldSeconds: number;
  mode: ColdMode;
};

type GuidedColdCoachProps = {
  onBackHome: () => void;
  onStop: () => void;
  onFinished: (result: GuidedColdResult) => void;
};

export function GuidedColdCoach({ onBackHome, onStop, onFinished }: GuidedColdCoachProps) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [duration, setDuration] = useState(DEFAULT_COLD_DURATION_SECONDS);
  const [mode, setMode] = useState<ColdMode>(DEFAULT_COLD_MODE);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [chimesEnabled, setChimesEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [delayLeft, setDelayLeft] = useState(COLD_START_DELAY_SECONDS);
  const [elapsed, setElapsed] = useState(0);

  const remaining = Math.max(0, duration - elapsed);
  const cue = coldCueForElapsed(elapsed);

  useEffect(() => {
    if (phase === "delay" || phase === "active") {
      void requestScreenWakeLock();
    } else {
      void releaseScreenWakeLock();
    }
    return () => {
      void releaseScreenWakeLock();
      stopSpeech();
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "delay" || paused) return;
    if (delayLeft <= 0) {
      speakCue("Turn it cold", { enabled: voiceEnabled });
      playChime(chimesEnabled, "soft");
      setPhase("active");
      setElapsed(0);
      speakCue(coldCueForElapsed(0), { enabled: voiceEnabled });
      return;
    }
    speakCue(phoneDownCueForRemaining(delayLeft), { enabled: voiceEnabled });
    const timer = window.setTimeout(() => setDelayLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [chimesEnabled, delayLeft, paused, phase, voiceEnabled]);

  useEffect(() => {
    if (phase !== "active" || paused) return;
    if (elapsed >= duration) {
      playChime(chimesEnabled, "finish");
      speakCue(WARMUP_CUE, { enabled: voiceEnabled });
      setPhase("warmup");
      return;
    }
    if (elapsed === 0 || elapsed === 15 || elapsed === 45 || elapsed === 90) {
      speakCue(coldCueForElapsed(elapsed), { enabled: voiceEnabled });
    }
    const timer = window.setTimeout(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [chimesEnabled, duration, elapsed, paused, phase, voiceEnabled]);

  const startDelay = () => {
    setPaused(false);
    setDelayLeft(COLD_START_DELAY_SECONDS);
    setElapsed(0);
    setPhase("delay");
  };

  const handleBack = () => {
    stopSpeech();
    if (phase === "setup") {
      onBackHome();
      return;
    }
    setPaused(false);
    setPhase("setup");
  };

  const handleStop = () => {
    stopSpeech();
    void releaseScreenWakeLock();
    onStop();
  };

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

            <div className="space-y-2">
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

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setVoiceEnabled((value) => !value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm border",
                  voiceEnabled
                    ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                    : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                )}
              >
                Voice coach
              </button>
              <button
                type="button"
                onClick={() => setChimesEnabled((value) => !value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm border",
                  chimesEnabled
                    ? "bg-[#7FA88C]/15 border-[#7FA88C]/40 text-[#F6F1EA]"
                    : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                )}
              >
                Gentle chimes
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
              Step to the tap, take a steady breath. You do not need the phone in the shower.
            </p>
            <div className="font-serif text-6xl text-[#F6F1EA]" data-testid="phone-down-countdown">
              {delayLeft}
            </div>
            <p className="text-sm text-[#F6F1EA]">{phoneDownCueForRemaining(delayLeft)}</p>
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
              {cue}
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
          <p className="text-sm text-[#B8AFA6] leading-relaxed">{WARMUP_CUE}</p>
          <Button
            type="button"
            onClick={() => onFinished({ coldSeconds: duration, mode })}
            className="bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
          >
            Finish session
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
