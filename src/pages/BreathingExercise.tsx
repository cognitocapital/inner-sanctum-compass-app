import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Pause, Play, RotateCcw, Settings, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ShareMomentButton } from "@/components/share/ShareMomentButton";
import SEOHead from "@/components/seo/SEOHead";
import { PageFrame } from "@/components/layout/PageFrame";
import { cn } from "@/lib/utils";
import {
  BREATHING_PHASE_FILES,
  breathingPhaseSrc,
  cancelFallbackSpeech,
  createStudioClipPlayer,
  speakFallback,
  type StudioClipPlayer,
} from "@/lib/studioAudio";

type Phase = "inhale" | "hold" | "exhale" | "pause";

type Pattern = {
  name: string;
  description: string;
  cycles: number;
  pattern: { inhale: number; hold: number; exhale: number; pause: number };
};

const PATTERNS: Pattern[] = [
  { name: "Calm", description: "2–3 min gentle exhale", cycles: 6, pattern: { inhale: 4, hold: 0, exhale: 6, pause: 0 } },
  { name: "Balance", description: "5 min coherent breathing", cycles: 10, pattern: { inhale: 5, hold: 0, exhale: 5, pause: 0 } },
  { name: "4-7-8", description: "Settle and wind down", cycles: 4, pattern: { inhale: 4, hold: 7, exhale: 8, pause: 0 } },
  { name: "Box", description: "4-4-4-4 steady focus", cycles: 6, pattern: { inhale: 4, hold: 4, exhale: 4, pause: 4 } },
];

const PHASES: Phase[] = ["inhale", "hold", "exhale", "pause"];

const PHASE_COPY: Record<Phase, string> = {
  inhale: "Breathe in",
  hold: "Hold gently",
  exhale: "Breathe out",
  pause: "Rest",
};

const BreathingExercise = () => {
  const { toast } = useToast();
  const [selected, setSelected] = useState<Pattern>(PATTERNS[0]);
  const [custom, setCustom] = useState<Pattern | null>(null);
  const [showCustomise, setShowCustomise] = useState(false);
  const [customInhale, setCustomInhale] = useState(4);
  const [customExhale, setCustomExhale] = useState(6);
  const [isActive, setIsActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("inhale");
  const [cycleCount, setCycleCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(PATTERNS[0].pattern.inhale);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const startedAt = useRef<number | null>(null);
  const studioVoice = useRef<StudioClipPlayer | null>(null);

  const current = custom || selected;

  useEffect(() => {
    const savedSessions = localStorage.getItem("breathingSessions");
    const savedMinutes = localStorage.getItem("breathingMinutes");
    if (savedSessions) setSessions(parseInt(savedSessions, 10) || 0);
    if (savedMinutes) setMinutes(parseInt(savedMinutes, 10) || 0);
  }, []);

  const getStudioVoice = useCallback(() => {
    if (!studioVoice.current) {
      studioVoice.current = createStudioClipPlayer();
      studioVoice.current.preload(PHASES.map((p) => breathingPhaseSrc(p)));
    }
    return studioVoice.current;
  }, []);

  const stopVoice = useCallback(() => {
    studioVoice.current?.stop();
    cancelFallbackSpeech();
  }, []);

  // Studio MP3 first (Joseph V3, mastered). Browser speech only if the MP3 cannot play.
  const speak = useCallback((phaseToSay: Phase) => {
    if (!voiceEnabled) return;
    void getStudioVoice()
      .play(breathingPhaseSrc(phaseToSay))
      .then((played) => {
        if (!played) speakFallback(PHASE_COPY[phaseToSay], { rate: 0.85 });
      });
  }, [getStudioVoice, voiceEnabled]);

  useEffect(() => () => stopVoice(), [stopVoice]);

  useEffect(() => {
    if (!voiceEnabled) stopVoice();
  }, [stopVoice, voiceEnabled]);

  const nextPhase = useCallback((from: Phase, pattern: Pattern["pattern"]): Phase => {
    let index = PHASES.indexOf(from);
    for (let i = 0; i < PHASES.length; i += 1) {
      index = (index + 1) % PHASES.length;
      const candidate = PHASES[index];
      if (pattern[candidate] > 0) return candidate;
    }
    return "inhale";
  }, []);

  const completeSession = useCallback(() => {
    setIsActive(false);
    stopVoice();
    const elapsedMs = startedAt.current ? Date.now() - startedAt.current : 0;
    const addedMinutes = Math.max(1, Math.round(elapsedMs / 60000));
    const nextSessions = sessions + 1;
    const nextMinutes = minutes + addedMinutes;
    setSessions(nextSessions);
    setMinutes(nextMinutes);
    localStorage.setItem("breathingSessions", String(nextSessions));
    localStorage.setItem("breathingMinutes", String(nextMinutes));
    startedAt.current = null;
    toast({ title: "Session complete", description: "A few quiet minutes. That is enough." });
  }, [minutes, sessions, stopVoice, toast]);

  useEffect(() => {
    if (!isActive) return;
    if (timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft((value) => value - 1), 1000);
      return () => clearTimeout(timer);
    }

    const upcoming = nextPhase(phase, current.pattern);
    if (upcoming === "inhale") {
      const nextCycle = cycleCount + 1;
      setCycleCount(nextCycle);
      if (nextCycle >= current.cycles) {
        completeSession();
        return;
      }
    }
    speak(upcoming);
    setPhase(upcoming);
    setTimeLeft(current.pattern[upcoming]);
  }, [completeSession, current, cycleCount, isActive, nextPhase, phase, speak, timeLeft]);

  const reset = () => {
    stopVoice();
    setIsActive(false);
    setPhase("inhale");
    setCycleCount(0);
    setTimeLeft(current.pattern.inhale);
    startedAt.current = null;
  };

  const choosePattern = (pattern: Pattern) => {
    stopVoice();
    setSelected(pattern);
    setCustom(null);
    setIsActive(false);
    setPhase("inhale");
    setCycleCount(0);
    setTimeLeft(pattern.pattern.inhale);
    startedAt.current = null;
  };

  const applyCustomise = () => {
    const inhale = Math.min(8, Math.max(3, customInhale));
    const exhale = Math.min(10, Math.max(4, customExhale));
    const pattern: Pattern = {
      name: "Custom",
      description: "Your gentle pace",
      cycles: 6,
      pattern: { inhale, hold: 0, exhale, pause: 0 },
    };
    setCustom(pattern);
    setShowCustomise(false);
    setIsActive(false);
    setPhase("inhale");
    setCycleCount(0);
    setTimeLeft(inhale);
  };

  const startPause = () => {
    if (isActive) {
      stopVoice();
      setIsActive(false);
      return;
    }
    if (!startedAt.current) startedAt.current = Date.now();
    if (voiceEnabled) getStudioVoice().unlock();
    setIsActive(true);
    speak(phase);
  };

  const toggleVoice = () => {
    setVoiceEnabled((value) => {
      const next = !value;
      // Unlock inside the tap so iPhone allows the studio clips to play later.
      if (next) getStudioVoice().unlock();
      return next;
    });
  };

  const scale = useMemo(() => {
    if (!isActive) return 1;
    if (phase === "inhale") return 1.18;
    if (phase === "exhale") return 0.86;
    return 1.04;
  }, [isActive, phase]);

  return (
    <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
      <SEOHead
        title="Phoenix Breath — What a Journey"
        description="Calm, TBI-safe breathing: gentle exhale, coherent breathing, 4-7-8, and box breathing."
        path="/breathing"
      />
      <PageFrame className="pb-8">
        <div className="flex items-center justify-between mb-6">
          <Button asChild variant="ghost" className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C] px-2">
            <Link to="/practice">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Practice
            </Link>
          </Button>
          <ShareMomentButton toolId="breathing" label="Share this practice" />
        </div>

        <header className="space-y-2 mb-8">
          <p className="text-xs tracking-[0.18em] uppercase text-[#D97742]">Practice</p>
          <h1 className="font-serif text-4xl text-[#F6F1EA]">Phoenix Breath</h1>
          <p className="text-[#B8AFA6] leading-relaxed">
            Slow, gentle breathing. No breath-holding contests. Stop if you feel dizzy.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3 mb-8">
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-4">
              <p className="text-2xl font-serif text-[#F6F1EA]">{sessions}</p>
              <p className="text-sm text-[#877E75]">Sessions completed</p>
            </CardContent>
          </Card>
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-4">
              <p className="text-2xl font-serif text-[#F6F1EA]">{minutes}</p>
              <p className="text-sm text-[#877E75]">Minutes practised</p>
            </CardContent>
          </Card>
        </div>

        {!isActive && cycleCount === 0 && (
          <section className="space-y-3 mb-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm uppercase tracking-[0.16em] text-[#877E75]">Choose a pattern</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCustomise((value) => !value)}
                className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA] hover:bg-[#2C2722]"
              >
                <Settings className="w-3.5 h-3.5 mr-1.5" />
                Customise
              </Button>
            </div>

            {showCustomise && (
              <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
                <CardContent className="p-4 space-y-4">
                  <p className="text-sm text-[#B8AFA6]">Set a gentle pace. Longer exhales are usually kinder.</p>
                  <label className="block text-sm text-[#F6F1EA]">
                    Inhale {customInhale}s
                    <input
                      type="range"
                      min={3}
                      max={8}
                      value={customInhale}
                      onChange={(event) => setCustomInhale(Number(event.target.value))}
                      className="w-full mt-2 accent-[#D97742]"
                    />
                  </label>
                  <label className="block text-sm text-[#F6F1EA]">
                    Exhale {customExhale}s
                    <input
                      type="range"
                      min={4}
                      max={10}
                      value={customExhale}
                      onChange={(event) => setCustomExhale(Number(event.target.value))}
                      className="w-full mt-2 accent-[#7FA88C]"
                    />
                  </label>
                  <Button onClick={applyCustomise} className="bg-[#D97742] hover:bg-[#E48957] text-[#1A1410]">
                    Use this pace
                  </Button>
                </CardContent>
              </Card>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {PATTERNS.map((pattern) => (
                <button
                  key={pattern.name}
                  type="button"
                  onClick={() => choosePattern(pattern)}
                  className={cn(
                    "text-left rounded-2xl border p-4 min-h-[88px] transition-colors",
                    selected.name === pattern.name && !custom
                      ? "bg-[#D97742]/12 border-[#D97742]/40"
                      : "bg-[#1D1A17] border-[#F6F1EA]/10 hover:bg-[#24201C]",
                  )}
                >
                  <div className="font-serif text-xl text-[#F6F1EA]">{pattern.name}</div>
                  <div className="text-sm text-[#B8AFA6] mt-1">{pattern.description}</div>
                </button>
              ))}
            </div>
          </section>
        )}

        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
          <CardContent className="p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-serif text-xl text-[#F6F1EA]">{current.name}</p>
                <p className="text-sm text-[#877E75]">
                  Cycle {Math.min(cycleCount + 1, current.cycles)} of {current.cycles}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleVoice}
                className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C]"
                aria-label={voiceEnabled ? "Turn voice off" : "Turn voice on"}
                aria-pressed={voiceEnabled}
                data-testid="breathing-voice-toggle"
                data-studio-voice={Object.values(BREATHING_PHASE_FILES).join(",")}
              >
                {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </Button>
            </div>

            <div className="flex items-center justify-center py-6">
              <div
                className="relative flex h-56 w-56 items-center justify-center rounded-full border border-[#F6F1EA]/10"
                style={{
                  background: "radial-gradient(circle at 50% 38%, rgba(217,119,66,0.22), rgba(127,168,140,0.10) 55%, rgba(29,26,23,0.2) 75%)",
                  transform: `scale(${scale})`,
                  transition: "transform 1.2s ease-in-out",
                }}
              >
                <div className="text-center">
                  <div className="font-serif text-5xl text-[#F6F1EA]">{timeLeft}</div>
                  <div className="mt-2 text-sm tracking-[0.16em] uppercase text-[#B8AFA6]">{PHASE_COPY[phase]}</div>
                </div>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <Button
                onClick={startPause}
                size="lg"
                className="flex-1 max-w-[180px] bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
              >
                {isActive ? <Pause className="mr-2 h-5 w-5" /> : <Play className="mr-2 h-5 w-5" />}
                {isActive ? "Pause" : cycleCount === 0 ? "Begin" : "Resume"}
              </Button>
              <Button
                onClick={reset}
                variant="outline"
                size="lg"
                className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA] hover:bg-[#2C2722]"
              >
                <RotateCcw className="h-5 w-5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageFrame>
    </div>
  );
};

export default BreathingExercise;
