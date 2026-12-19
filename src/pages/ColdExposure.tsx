import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import { BreathPrepCoach, type BreathPrepResult } from "@/components/cold-exposure/BreathPrepCoach";
import { GuidedColdCoach, type GuidedColdResult } from "@/components/cold-exposure/GuidedColdCoach";
import { DryOnlyGuardrail } from "@/components/cold-exposure/DryOnlyGuardrail";
import { HistoryStrip } from "@/components/cold-exposure/HistoryStrip";
import { HowItWorks } from "@/components/cold-exposure/HowItWorks";
import { VideoDemonstration } from "@/components/cold-exposure/VideoDemonstration";
import { WimHofAttribution } from "@/components/cold-exposure/WimHofAttribution";
import { PAGE_SUBTITLE, PAGE_TITLE } from "@/lib/coldExposure/protocol";
import {
  createSessionId,
  readColdSummary,
  saveColdSession,
  type ColdExposureSummary,
} from "@/lib/coldExposure/sessionHistory";
import { releaseScreenWakeLock } from "@/lib/coldExposure/wakeLock";

type View = "home" | "stage1" | "stage2" | "after-breath";

const ColdExposure = () => {
  const { isGuest, user } = useAuth();
  const { toast } = useToast();
  const [showSafetyQuiz, setShowSafetyQuiz] = useState(true);
  const [safetyPassed, setSafetyPassed] = useState(false);
  const [safetyRecommendations, setSafetyRecommendations] = useState<string[]>([]);
  const [view, setView] = useState<View>("home");
  const [summary, setSummary] = useState<ColdExposureSummary>({
    sessionsCompleted: 0,
    longestHoldSeconds: 0,
    timeInColdSeconds: 0,
  });
  const [pendingBreath, setPendingBreath] = useState<BreathPrepResult | null>(null);

  useEffect(() => {
    writeColdClearance(pendingColdClearance(isGuest), localStorage);
  }, [isGuest]);

  useEffect(() => {
    setSummary(readColdSummary(localStorage));
  }, []);

  useEffect(() => {
    return () => {
      void releaseScreenWakeLock();
    };
  }, []);

  const persistSession = async (input: {
    breath?: BreathPrepResult | null;
    cold?: GuidedColdResult | null;
  }) => {
    const record = {
      id: createSessionId(),
      completedAt: new Date().toISOString(),
      breathCount: input.breath?.breathCount ?? 0,
      holdSeconds: input.breath?.holdSeconds ?? 0,
      recoveryBreaths: input.breath?.recoveryBreaths ?? 0,
      coldSeconds: input.cold?.coldSeconds ?? 0,
      coldBreaths: input.cold?.coldBreaths ?? 0,
      mode: input.cold?.mode ?? "breath-only",
    } as const;

    const next = saveColdSession(record, localStorage);
    setSummary(next);

    if (user && !isGuest) {
      try {
        await supabase.from("session_logs").insert({
          user_id: user.id,
          module_type: "cold_exposure",
          exercise_id: record.mode,
          duration_seconds: record.holdSeconds + record.coldSeconds,
          xp_earned: 0,
          metrics: {
            holdSeconds: record.holdSeconds,
            coldSeconds: record.coldSeconds,
            coldBreaths: record.coldBreaths,
            recoveryBreaths: record.recoveryBreaths,
            breathCount: record.breathCount,
          },
        });
      } catch {
        /* offline or unauthenticated use still keeps the local history */
      }
    }
  };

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

  const goHome = () => {
    setView("home");
    setPendingBreath(null);
  };

  if (showSafetyQuiz) {
    return (
      <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
        <SEOHead
          title="Cold Exposure — What a Journey"
          description="Deliberate cold exposure, built safely for recovery."
          path="/cold-exposure"
        />
        <PageFrame>
          <Button asChild variant="ghost" className="text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#24201C] mb-6 px-2">
            <Link to="/practice">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Practice
            </Link>
          </Button>
          <header className="space-y-2 mb-8">
            <p className="text-xs tracking-[0.18em] uppercase text-[#7FA88C]">Practice</p>
            <h1 className="font-serif text-4xl">Cold Exposure</h1>
            <p className="text-[#B8AFA6] leading-relaxed">
              Deliberate cold exposure, built safely for recovery. First, a calm safety check.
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
                  Based on your safety check, this session is being held back. Cold water can still be a lot after a brain injury.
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

  const startStage1 = () => {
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
    setView("stage1");
  };

  const startStage2 = () => {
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
    setView("stage2");
  };

  return (
    <div className="min-h-screen bg-[#141210] text-[#F6F1EA]">
      <SEOHead
        title="Cold Exposure — What a Journey"
        description="Deliberate cold exposure, built safely for recovery."
        path="/cold-exposure"
      />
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
          <h1 className="font-serif text-4xl">{PAGE_TITLE}</h1>
          <p className="text-[#B8AFA6] leading-relaxed">{PAGE_SUBTITLE}.</p>
        </header>

        {safetyRecommendations.length > 0 && (
          <div className="mb-6 rounded-2xl border border-[#D97742]/25 bg-[#D97742]/10 p-4 text-sm text-[#F6F1EA]">
            {safetyRecommendations[0]}
          </div>
        )}

        {view === "home" && (
          <div className="space-y-6" data-testid="cold-exposure-home">
            {/* Sessions completed · Longest hold · Time in the cold */}
            <HistoryStrip summary={summary} />
            <DryOnlyGuardrail />
            <div className="grid sm:grid-cols-2 gap-3">
              <Button
                type="button"
                onClick={startStage1}
                className="h-14 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
              >
                Start breath prep
              </Button>
              <Button
                type="button"
                onClick={startStage2}
                variant="outline"
                className="h-14 bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
              >
                Guided Cold Exposure
              </Button>
            </div>
            <HowItWorks />
            <VideoDemonstration />
            <WimHofAttribution />
          </div>
        )}

        {view === "stage1" && (
          <BreathPrepCoach
            onBackHome={goHome}
            onStop={goHome}
            onFinished={(result) => {
              setPendingBreath(result);
              setView("after-breath");
            }}
          />
        )}

        {view === "after-breath" && pendingBreath && (
          <Card className="bg-[#1D1A17] border-[#F6F1EA]/10" data-testid="after-breath">
            <CardContent className="p-6 space-y-4">
              <h2 className="font-serif text-2xl">Breath prep complete</h2>
              <p className="text-sm text-[#B8AFA6] leading-relaxed">
                Stay dry until you feel steady. Then you can continue to guided cold exposure, or rest here.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  onClick={startStage2}
                  className="flex-1 bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold"
                >
                  Continue to Guided Cold Exposure
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    await persistSession({ breath: pendingBreath });
                    toast({ title: "Session saved", description: "Rest. You did enough." });
                    goHome();
                  }}
                  className="flex-1 bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA]"
                >
                  Finish here
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {view === "stage2" && (
          <GuidedColdCoach
            onBackHome={goHome}
            onStop={goHome}
            onFinished={async (result) => {
              await persistSession({ breath: pendingBreath, cold: result });
              toast({ title: "Session complete", description: "Warm up slowly. You did enough." });
              goHome();
            }}
          />
        )}
      </PageFrame>
    </div>
  );
};

export default ColdExposure;
