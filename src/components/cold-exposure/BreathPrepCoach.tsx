import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  pauseColdCueAudio,
  playBreathRhythmTone,
  playColdVoiceCue,
  playMilestoneGong,
  resumeColdCueAudio,
  setColdMediaPlaybackState,
  startAmbient,
  startKeepAlive,
  stopColdSessionAudio,
  stopColdSessionBed,
  unlockColdAudio,
  updateColdMediaSession,
  waitForCurrentCueEnd,
} from "@/lib/coldExposure/audio";
import {
  DEFAULT_BREATH_COUNT,
  DEFAULT_BREATH_RHYTHM_ENABLED,
  DEFAULT_VOICE_COACH_ENABLED,
  DEFAULT_WARM_AMBIENT_ENABLED,
  PACE_TIMING,
  RETENTION_MILESTONE_CUE,
  STAGE1_VOICE_CUE_SCRIPTS,
  clampBreathCount,
  createRetentionSession,
  endRetentionDeliberately,
  formatClock,
  logRecoveryBreath,
  shouldAnnounceRetentionComplete,
  shouldAnnounceRetentionMilestone,
  stage1VoiceCueForBreathStart,
  tickRetention,
  type BreathPace,
  type RetentionSession,
} from "@/lib/coldExposure/protocol";
import { releaseScreenWakeLock, requestScreenWakeLock } from "@/lib/coldExposure/wakeLock";
import { DryOnlyGuardrail } from "./DryOnlyGuardrail";
import { SessionControls } from "./SessionControls";

type Phase = "setup" | "breathing" | "retention" | "recovery";

export type BreathPrepResult = {
  breathCount: number;
  holdSeconds: number;
  recoveryBreaths: number;
};

type BreathPrepCoachProps = {
  onBackHome: () => void;
  onStop: () => void;
  onFinished: (result: BreathPrepResult) => void;
};

export function BreathPrepCoach({ onBackHome, onStop, onFinished }: BreathPrepCoachProps) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [breathCount, setBreathCount] = useState(DEFAULT_BREATH_COUNT);
  const [pace, setPace] = useState<BreathPace>("standard");
  const [voiceEnabled, setVoiceEnabled] = useState(DEFAULT_VOICE_COACH_ENABLED);
  const [breathRhythmEnabled, setBreathRhythmEnabled] = useState(DEFAULT_BREATH_RHYTHM_ENABLED);
  const [ambientEnabled, setAmbientEnabled] = useState(DEFAULT_WARM_AMBIENT_ENABLED);
  const [paused, setPaused] = useState(false);
  const [introPlaying, setIntroPlaying] = useState(false);
  const [completedBreaths, setCompletedBreaths] = useState(0);
  const [breathPhase, setBreathPhase] = useState<"inhale" | "exhale">("inhale");
  const [retention, setRetention] = useState<RetentionSession>(createRetentionSession);
  const announcedMilestone = useRef(false);
  const announcedComplete = useRef(false);
  const lastBreathCue = useRef("");

  const timing = PACE_TIMING[pace];
  const liveCount = Math.min(completedBreaths + 1, breathCount);
  const sessionActive = (phase === "breathing" || phase === "retention") && !paused;

  const mediaHandlers = {
    onPlay: () => setPaused(false),
    onPause: () => setPaused(true),
    onStop: () => {
      stopColdSessionAudio();
      void releaseScreenWakeLock();
      onStop();
    },
  };

  useEffect(() => {
    if (sessionActive) {
      void requestScreenWakeLock();
      startKeepAlive();
      startAmbient(ambientEnabled);
      updateColdMediaSession(
        phase === "retention" ? "stage1-retention" : "stage1-prep",
        mediaHandlers,
        "playing",
      );
    } else {
      void releaseScreenWakeLock();
      if (phase === "setup") {
        stopColdSessionAudio();
      } else if (phase === "recovery") {
        stopColdSessionBed();
        setColdMediaPlaybackState("paused");
      } else if (paused) {
        pauseColdCueAudio();
        setColdMediaPlaybackState("paused");
        updateColdMediaSession(
          phase === "retention" ? "stage1-retention" : "stage1-prep",
          mediaHandlers,
          "paused",
        );
      }
    }
    return () => {
      void releaseScreenWakeLock();
    };
  }, [ambientEnabled, paused, phase, sessionActive]);

  useEffect(() => {
    return () => {
      stopColdSessionAudio();
      void releaseScreenWakeLock();
    };
  }, []);

  useEffect(() => {
    if (paused) {
      pauseColdCueAudio();
    } else if (phase === "breathing" || phase === "retention") {
      resumeColdCueAudio();
      startKeepAlive();
      startAmbient(ambientEnabled);
    }
  }, [ambientEnabled, paused, phase]);

  useEffect(() => {
    if (phase !== "breathing" || paused || introPlaying) return;
    const cueId = `${completedBreaths}-${breathPhase}`;
    if (lastBreathCue.current !== cueId) {
      lastBreathCue.current = cueId;
      const voiceCue =
        breathPhase === "inhale" ? stage1VoiceCueForBreathStart(completedBreaths + 1, breathCount) : null;
      playBreathRhythmTone(breathPhase, {
        enabled: breathRhythmEnabled,
        ducked: Boolean(voiceCue && voiceEnabled),
      });
      if (voiceCue) {
        void playColdVoiceCue(voiceCue, { voiceEnabled, chimesEnabled: breathRhythmEnabled });
      }
    }

    const duration = breathPhase === "inhale" ? timing.inhaleMs : timing.exhaleMs;
    const timer = window.setTimeout(() => {
      if (breathPhase === "inhale") {
        setBreathPhase("exhale");
        return;
      }

      const nextCompleted = completedBreaths + 1;
      setCompletedBreaths(nextCompleted);
      if (nextCompleted >= breathCount) {
        playMilestoneGong(breathRhythmEnabled);
        setPhase("retention");
        setRetention(createRetentionSession());
        return;
      }

      setBreathPhase("inhale");
    }, duration);
    return () => window.clearTimeout(timer);
  }, [
    breathCount,
    breathPhase,
    breathRhythmEnabled,
    completedBreaths,
    introPlaying,
    paused,
    phase,
    timing.exhaleMs,
    timing.inhaleMs,
    voiceEnabled,
  ]);

  useEffect(() => {
    if (phase !== "retention") return;
    void playColdVoiceCue("stage1-retention-start", {
      voiceEnabled,
      chimesEnabled: breathRhythmEnabled,
    });
  }, [breathRhythmEnabled, phase, voiceEnabled]);

  useEffect(() => {
    if (phase !== "retention" || paused || retention.completed || retention.endedEarly) return;
    const timer = window.setTimeout(() => {
      setRetention((current) => {
        const next = tickRetention(current, 1);
        if (shouldAnnounceRetentionMilestone(current.elapsedSeconds, next.elapsedSeconds) && !announcedMilestone.current) {
          announcedMilestone.current = true;
          playMilestoneGong(breathRhythmEnabled);
          void playColdVoiceCue("stage1-one-minute", {
            voiceEnabled,
            chimesEnabled: breathRhythmEnabled,
          });
        }
        if (shouldAnnounceRetentionComplete(current.elapsedSeconds, next.elapsedSeconds) && !announcedComplete.current) {
          announcedComplete.current = true;
          playMilestoneGong(breathRhythmEnabled);
          void playColdVoiceCue("stage1-two-minutes", {
            voiceEnabled,
            chimesEnabled: breathRhythmEnabled,
          });
        }
        return next;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    breathRhythmEnabled,
    paused,
    phase,
    retention.completed,
    retention.elapsedSeconds,
    retention.endedEarly,
    voiceEnabled,
  ]);

  useEffect(() => {
    if (phase === "retention" && (retention.completed || retention.endedEarly)) {
      setPhase("recovery");
    }
  }, [phase, retention.completed, retention.endedEarly]);

  useEffect(() => {
    if (phase !== "recovery") return;
    void playColdVoiceCue("stage1-complete", {
      voiceEnabled,
      chimesEnabled: breathRhythmEnabled,
    });
  }, [breathRhythmEnabled, phase, voiceEnabled]);

  const ringScale = useMemo(() => {
    if (phase !== "breathing" || paused || introPlaying) return 1;
    return breathPhase === "inhale" ? 1.12 : 0.9;
  }, [breathPhase, introPlaying, paused, phase]);

  const startBreathing = () => {
    unlockColdAudio();
    announcedMilestone.current = false;
    announcedComplete.current = false;
    lastBreathCue.current = "";
    setCompletedBreaths(0);
    setBreathPhase("inhale");
    setRetention(createRetentionSession());
    setPaused(false);
    setIntroPlaying(true);
    setPhase("breathing");
    startKeepAlive();
    startAmbient(ambientEnabled);
    void requestScreenWakeLock();
    updateColdMediaSession("stage1-prep", mediaHandlers, "playing");
    if (!voiceEnabled) {
      setIntroPlaying(false);
      return;
    }
    void playColdVoiceCue("stage1-intro", { voiceEnabled, chimesEnabled: breathRhythmEnabled }).then(async () => {
      await waitForCurrentCueEnd(10000);
      setIntroPlaying(false);
    });
  };

  const handleBack = () => {
    stopColdSessionAudio();
    if (phase === "setup") {
      onBackHome();
      return;
    }
    setPaused(false);
    setIntroPlaying(false);
    setPhase("setup");
  };

  const handleStop = () => {
    stopColdSessionAudio();
    void releaseScreenWakeLock();
    onStop();
  };

  const endRetention = () => {
    setRetention((current) => endRetentionDeliberately(current));
  };

  const audioToggles = (
    <div className="flex flex-wrap gap-2" data-testid="stage1-audio-toggles">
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
  );

  if (phase === "setup") {
    return (
      <div className="space-y-5" data-testid="stage1-setup">
        <DryOnlyGuardrail />
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-5 sm:p-6 space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#F6F1EA]">Stage 1 — Breath prep</h2>
              <p className="text-sm text-[#B8AFA6] mt-1 leading-relaxed">
                Optional. Dry, seated or lying down. Then a calm 2-minute retention window.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm text-[#F6F1EA]">Breaths</p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBreathCount((value) => clampBreathCount(value - 1))}
                  className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
                  aria-label="Fewer breaths"
                >
                  −
                </Button>
                <div className="min-w-[72px] text-center font-serif text-3xl" data-testid="breath-count-value">
                  {breathCount}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBreathCount((value) => clampBreathCount(value + 1))}
                  className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
                  aria-label="More breaths"
                >
                  +
                </Button>
              </div>
              <div className="flex gap-2">
                {[20, 30, 40].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBreathCount(preset)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm border",
                      breathCount === preset
                        ? "bg-[#D97742]/12 border-[#D97742]/40 text-[#F6F1EA]"
                        : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm text-[#F6F1EA]">Pace</p>
              <div className="flex gap-2">
                {(["slow", "standard", "fast"] as BreathPace[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setPace(option)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm border capitalize",
                      pace === option
                        ? "bg-[#7FA88C]/15 border-[#7FA88C]/40 text-[#F6F1EA]"
                        : "bg-[#24201C] border-[#F6F1EA]/10 text-[#B8AFA6]",
                    )}
                  >
                    {PACE_TIMING[option].label}
                  </button>
                ))}
              </div>
            </div>

            {audioToggles}

            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                onClick={startBreathing}
                className="flex-1 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
              >
                Start breath prep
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

  if (phase === "breathing") {
    return (
      <div className="space-y-5" data-testid="stage1-breathing">
        <DryOnlyGuardrail />
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6">
            <div className="text-center space-y-1">
              <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Dry, seated</p>
              <h2 className="font-serif text-2xl">Breath prep</h2>
            </div>
            <div className="flex justify-center py-4">
              <div
                className="flex h-52 w-52 flex-col items-center justify-center rounded-full border border-[#F6F1EA]/10"
                style={{
                  background:
                    "radial-gradient(circle at 50% 38%, rgba(217,119,66,0.24), rgba(127,168,140,0.12) 55%, rgba(29,26,23,0.25) 75%)",
                  transform: `scale(${ringScale})`,
                  transition: `transform ${breathPhase === "inhale" ? timing.inhaleMs : timing.exhaleMs}ms ease-in-out`,
                }}
              >
                <div className="font-serif text-4xl text-[#F6F1EA]" data-testid="live-breath-count">
                  {liveCount} of {breathCount}
                </div>
                <div className="mt-2 text-sm tracking-[0.16em] uppercase text-[#B8AFA6]">
                  {paused ? "Paused" : introPlaying ? "Settling in" : breathPhase === "inhale" ? "Breathe in" : "Breathe out"}
                </div>
              </div>
            </div>
            {introPlaying && (
              <p className="text-center text-sm text-[#B8AFA6] leading-relaxed">
                {STAGE1_VOICE_CUE_SCRIPTS["stage1-intro"]}
              </p>
            )}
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

  if (phase === "retention") {
    return (
      <div className="space-y-5" data-testid="stage1-retention">
        <DryOnlyGuardrail />
        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6">
            <div className="text-center space-y-1">
              <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">2-minute window</p>
              <h2 className="font-serif text-2xl">Hold calmly</h2>
              <p className="text-sm text-[#B8AFA6]">Stay dry and seated. The timer keeps going.</p>
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={endRetention}
                className="flex h-52 w-52 flex-col items-center justify-center rounded-full border border-[#F6F1EA]/10 bg-[#7FA88C]/10"
                data-testid="retention-centre-control"
                aria-label="End retention"
              >
                <div className="font-serif text-5xl text-[#F6F1EA]" data-testid="retention-clock">
                  {formatClock(retention.elapsedSeconds)}
                </div>
                <div className="mt-2 text-xs uppercase tracking-[0.16em] text-[#877E75]">Tap centre to end</div>
              </button>
            </div>
            {retention.milestoneReached && (
              <p className="text-sm text-center text-[#F6F1EA] leading-relaxed" data-testid="retention-milestone">
                {RETENTION_MILESTONE_CUE}
              </p>
            )}
            <p className="text-center text-sm text-[#B8AFA6]" data-testid="recovery-breath-count">
              Recovery breaths: {retention.recoveryBreaths}
            </p>
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRetention((current) => logRecoveryBreath(current))}
                className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
              >
                Take recovery breath
              </Button>
            </div>
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={endRetention}
                className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
              >
                End retention
              </Button>
            </div>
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
    <div className="space-y-5" data-testid="stage1-recovery">
      <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
        <CardContent className="p-6 space-y-5 text-center">
          <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Recovery</p>
          <h2 className="font-serif text-3xl">Take one deep breath in</h2>
          <p className="text-sm text-[#B8AFA6] leading-relaxed">
            Hold gently, then let go. No countdown. Stay seated until you feel steady.
          </p>
          <p className="text-sm text-[#F6F1EA]">
            Hold {formatClock(retention.elapsedSeconds)} · Recovery breaths: {retention.recoveryBreaths}
          </p>
          <p className="text-sm text-[#B8AFA6]">{STAGE1_VOICE_CUE_SCRIPTS["stage1-complete"]}</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              onClick={() =>
                onFinished({
                  breathCount,
                  holdSeconds: retention.elapsedSeconds,
                  recoveryBreaths: retention.recoveryBreaths,
                })
              }
              className="flex-1 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
            >
              Continue
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleStop}
              className="flex-1 bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
            >
              Stop
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
