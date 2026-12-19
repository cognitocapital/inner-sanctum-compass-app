import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Pause, Play, RotateCcw, Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import FrostSafetyQuiz from "@/components/ice/FrostSafetyQuiz";
import { useAuth } from "@/contexts/AuthContext";
import {
  clearanceFromQuizResult,
  pendingColdClearance,
  writeColdClearance,
} from "@/lib/companion/coldClearance";
import { ShareMomentButton } from "@/components/share/ShareMomentButton";
import SEOHead from "@/components/seo/SEOHead";
import { PageFrame } from "@/components/layout/PageFrame";
import { cn } from "@/lib/utils";

const DURATIONS = [
  { seconds: 20, label: "Cool splash", hint: "Face and wrists" },
  { seconds: 30, label: "Gentle start", hint: "Stay comfortable" },
  { seconds: 45, label: "A little longer", hint: "Only if settled" },
  { seconds: 60, label: "One minute", hint: "Stop if uneasy" },
];

const ColdExposure = () => {
  const { isGuest } = useAuth();
  const { toast } = useToast();
  const [showSafetyQuiz, setShowSafetyQuiz] = useState(true);
  const [safetyPassed, setSafetyPassed] = useState(false);
  const [safetyRecommendations, setSafetyRecommendations] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [completedSessions, setCompletedSessions] = useState(0);
  const [personalBest, setPersonalBest] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    writeColdClearance(pendingColdClearance(isGuest), localStorage);
  }, [isGuest]);

  useEffect(() => {
    const savedBest = localStorage.getItem("frostForgeBest");
    const savedSessions = localStorage.getItem("frostForgeSessions");
    if (savedBest) setPersonalBest(parseInt(savedBest, 10) || 0);
    if (savedSessions) setCompletedSessions(parseInt(savedSessions, 10) || 0);
  }, []);

  const completeSession = () => {
    setIsActive(false);
    const nextSessions = completedSessions + 1;
    setCompletedSessions(nextSessions);
    localStorage.setItem("frostForgeSessions", String(nextSessions));
    if (selectedDuration > personalBest) {
      setPersonalBest(selectedDuration);
      localStorage.setItem("frostForgeBest", String(selectedDuration));
    }
    toast({ title: "Session complete", description: "Warm up slowly. You did enough." });
  };

  useEffect(() => {
    if (isActive && timeLeft > 0) {
      intervalRef.current = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
    } else if (isActive && timeLeft === 0) {
      completeSession();
    }
    return () => {
      if (intervalRef.current) clearTimeout(intervalRef.current);
    };
  }, [isActive, timeLeft]);

  const handleSafetyComplete = (passed: boolean, recommendations: string[]) => {
    writeColdClearance(clearanceFromQuizResult(passed, { isGuest }), localStorage);
    setSafetyPassed(passed);
    setSafetyRecommendations(recommendations);
    setShowSafetyQuiz(false);
    if (!passed) {
      toast({
        title: "Session not recommended",
        description: "Based on your responses, please skip this session for safety.",
        variant: "destructive",
      });
    }
  };

  const startSession = (duration: number) => {
    // Hard-enforced clearance gate — never start a session without a passed safety quiz.
    if (!safetyPassed) {
      toast({
        title: "Safety check required",
        description: "Please complete the safety check before starting a cold session.",
        variant: "destructive",
      });
      setShowSafetyQuiz(true);
      return;
    }
    setSelectedDuration(duration);
    setTimeLeft(duration);
    setIsActive(true);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (showSafetyQuiz) {
    return (
      <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
        <SEOHead title="Cold comfort — What a Journey" description="A gentle, safety-gated cool practice." path="/cold-exposure" />
        <PageFrame>
          <Button asChild variant="ghost" className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C] mb-6 px-2">
            <Link to="/practice">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Practice
            </Link>
          </Button>
          <header className="space-y-2 mb-8">
            <p className="text-xs tracking-[0.18em] uppercase text-[#7FA88C]">Practice</p>
            <h1 className="font-serif text-4xl">Cold comfort</h1>
            <p className="text-[#B8AFA6] leading-relaxed">
              Start with a cool face splash. Never chase shock. If anything feels wrong, stop.
            </p>
          </header>
          <FrostSafetyQuiz onComplete={handleSafetyComplete} onCancel={() => window.history.back()} />
        </PageFrame>
      </div>
    );
  }

  // Hard-enforced "not cleared today" screen — user must retake the quiz or leave.
  // This is the component-level gate; navigation alone is not sufficient.
  if (!safetyPassed) {
    return (
      <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
        <PageFrame>
          <Button asChild variant="ghost" className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C] mb-6 px-2">
            <Link to="/today">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Today
            </Link>
          </Button>
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-6 sm:p-8 space-y-5 text-center">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#D97742]/12 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-[#D97742]" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="font-serif text-2xl">Cold practice isn't recommended for you today</h2>
                <p className="text-sm text-[#B8AFA6] leading-relaxed">
                  Based on your safety check, this session is being held back. Cool water can still be a lot after a brain injury.
                </p>
                {safetyRecommendations[0] && (
                  <p className="text-sm text-[#F6F1EA] leading-relaxed pt-1">{safetyRecommendations[0]}</p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button
                  onClick={() => { setSafetyPassed(false); setSafetyRecommendations([]); setShowSafetyQuiz(true); }}
                  className="flex-1 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
                >
                  Re-take safety check
                </Button>
                <Button asChild variant="outline" className="flex-1 bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]">
                  <Link to="/breathing">Try breathing instead</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </PageFrame>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
      <SEOHead title="Cold comfort — What a Journey" description="A gentle, safety-gated cool practice." path="/cold-exposure" />
      <PageFrame>
        <div className="flex items-center justify-between mb-6">
          <Button asChild variant="ghost" className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C] px-2">
            <Link to="/practice">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Practice
            </Link>
          </Button>
          <ShareMomentButton toolId="cold-exposure" label="Share this practice" />
        </div>

        <header className="space-y-2 mb-8">
          <p className="text-xs tracking-[0.18em] uppercase text-[#7FA88C]">Practice</p>
          <h1 className="font-serif text-4xl">Cold comfort</h1>
          <p className="text-[#B8AFA6] leading-relaxed">
            Cool water on the face or wrists. Gradual comfort only. Stop if you feel dizzy, numb, or unwell.
          </p>
        </header>

        {safetyRecommendations.length > 0 && (
          <div className="mb-6 rounded-2xl border border-[#D97742]/25 bg-[#D97742]/10 p-4 text-sm text-[#F6F1EA]">
            {safetyRecommendations[0]}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mb-6">
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-4">
              <p className="text-2xl font-serif">{completedSessions}</p>
              <p className="text-sm text-[#877E75]">Sessions completed</p>
            </CardContent>
          </Card>
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-4">
              <p className="text-2xl font-serif">{personalBest}s</p>
              <p className="text-sm text-[#877E75]">Longest gentle session</p>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-[#1D1A17] border-[#F6F1EA]/10 mb-6">
          <CardContent className="p-6 space-y-6">
            <div className="flex justify-center">
              <div className="flex h-44 w-44 flex-col items-center justify-center rounded-full border border-[#F6F1EA]/10 bg-[#7FA88C]/10">
                <Snowflake className="w-6 h-6 text-[#7FA88C] mb-2" />
                <div className="font-serif text-4xl">{formatTime(timeLeft || selectedDuration)}</div>
                <div className="text-xs uppercase tracking-[0.16em] text-[#877E75] mt-1">
                  {isActive ? "Stay easy" : "Ready"}
                </div>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <Button
                onClick={() => setIsActive(!isActive)}
                disabled={!safetyPassed || (!isActive && timeLeft === 0)}
                className="bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold min-w-[140px]"
              >
                {isActive ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                {isActive ? "Pause" : "Resume"}
              </Button>
              <Button
                variant="outline"
                onClick={() => { setIsActive(false); setTimeLeft(selectedDuration); }}
                className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>

            {!isActive && (
              <div className="grid grid-cols-2 gap-3">
                {DURATIONS.map((item) => (
                  <button
                    key={item.seconds}
                    type="button"
                    onClick={() => startSession(item.seconds)}
                    className={cn(
                      "rounded-2xl border p-4 text-left min-h-[80px]",
                      selectedDuration === item.seconds
                        ? "bg-[#D97742]/12 border-[#D97742]/40"
                        : "bg-[#24201C] border-[#F6F1EA]/10 hover:bg-[#2C2722]",
                    )}
                  >
                    <div className="font-medium text-[#F6F1EA]">{item.label}</div>
                    <div className="text-sm text-[#877E75]">{item.seconds}s · {item.hint}</div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </PageFrame>
    </div>
  );
};

export default ColdExposure;
