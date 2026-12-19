import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Flame, MessageCircle, RefreshCw, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/use-profile";
import { usePhoenixGuide } from "@/hooks/use-phoenix-guide";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { getWeekData } from "@/data/protocolWeeks";
import SEOHead from "@/components/seo/SEOHead";
import type { FogState } from "@/lib/companion/types";
import {
  TODAY_CHECKIN_PROMPT,
  TODAY_FOG_OPTIONS,
  foggyNextStepCopy,
  readTodayCheckIn,
  saveTodayCheckIn,
} from "@/lib/todayCheckIn";

// Local module → route map (replicated from TodaysPath; do NOT edit TodaysPath).
const MODULE_ROUTES: Record<string, string> = {
  breathing: "/breathing",
  mind: "/mind",
  gratitude: "/gratitude",
  "cold-exposure": "/cold-exposure",
  incog: "/incog",
};

const greetingForHour = (hour: number) => {
  if (hour < 5) return "Still here";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
};

const Today = () => {
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const { profile, isLoading: profileLoading, refetch: refetchProfile } = useProfile();
  const { recommendation, isLoading, refresh } = usePhoenixGuide();

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [fogState, setFogState] = useState<FogState | null>(null);
  const [checkInDone, setCheckInDone] = useState(false);

  useEffect(() => {
    const existing = readTodayCheckIn(typeof localStorage === "undefined" ? null : localStorage);
    if (existing) {
      setFogState(existing.fogState);
      setCheckInDone(true);
    }
  }, []);

  // Onboarding gate — replicated from PhoenixPath exactly.
  useEffect(() => {
    if (!profileLoading && user && !isGuest && profile && !profile.onboarding_completed) {
      setShowOnboarding(true);
    }
  }, [profile, profileLoading, user, isGuest]);

  const handleOnboardingComplete = async () => {
    setShowOnboarding(false);
    await refetchProfile();
    toast.success("Welcome — your journey starts here.", {
      description: "One gentle step at a time.",
    });
  };

  const handleFogCheckIn = (state: FogState) => {
    saveTodayCheckIn(state, typeof localStorage === "undefined" ? null : localStorage);
    setFogState(state);
    setCheckInDone(true);
  };

  if (showOnboarding) return <OnboardingFlow onComplete={handleOnboardingComplete} />;

  // ── Layer 1: Orientation (ambient, non-tappable) ──────────────────
  const rawWeek = profile?.current_week ?? 1;
  const safeWeek = Math.min(Math.max(rawWeek, 1), 20);
  const weekData = getWeekData(safeWeek);
  const chapterTitle = weekData?.chapter; // may be undefined
  const flame = Math.max(0, Math.min(100, profile?.flame_strength ?? 0));
  const flameOpacity = 0.45 + (flame / 100) * 0.45; // 0.45 → 0.90
  const greeting = greetingForHour(new Date().getHours());

  const foggyDay = fogState === "foggy" || fogState === "wiped";
  const moduleRoute = foggyDay
    ? "/breathing"
    : (recommendation && MODULE_ROUTES[recommendation.module]) || "/breathing";

  const handleBegin = () => {
    navigate(moduleRoute);
  };

  const handleNotToday = async () => {
    if (isLoading) return;
    await refresh();
  };

  return (
    <div className="min-h-screen bg-canvas text-cream">
      <SEOHead
        title="Today — Phoenix Journey"
        description="Your Phoenix Journey today: one gentle, suggested step for TBI recovery."
        path="/today"
      />

      <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-8">
        <section
          aria-label="Where you are"
          className="select-none"
        >
          <p className="font-serif text-3xl text-cream leading-tight">{greeting}</p>
          <div className="mt-4 flex items-center gap-3 text-cream-muted">
            <Flame
              aria-hidden="true"
              className="w-5 h-5 text-terracotta-soft"
              style={{ opacity: flameOpacity }}
            />
            <p className="text-sm">
              {chapterTitle ? `Chapter ${safeWeek} · ${chapterTitle}` : `Chapter ${safeWeek}`}
            </p>
          </div>
        </section>

        <section aria-label="Your next step">
          {!checkInDone && (
            <div
              data-testid="today-fog-checkin"
              className="rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-6 sm:p-8"
            >
              <h2 className="text-2xl font-serif text-cream leading-snug text-center">
                {TODAY_CHECKIN_PROMPT}
              </h2>
              <p className="text-base text-cream-muted mt-3 text-center">
                One tap is enough.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                {TODAY_FOG_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`fog-option-${option.id}`}
                    onClick={() => handleFogCheckIn(option.id)}
                    className="min-h-[56px] rounded-full border border-[rgba(246,241,234,0.12)] bg-[#25211D] text-lg text-cream hover:bg-[#2C2722] hover:border-terracotta/40"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {checkInDone && isLoading && (
            <div className="rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-8 text-center">
              <div className="mx-auto mb-3 w-8 h-8 rounded-full border-2 border-terracotta/30 border-t-terracotta-soft animate-spin" />
              <p className="text-base text-cream-muted font-serif italic">
                Phoenix is choosing your step…
              </p>
            </div>
          )}

          {checkInDone && !isLoading && (
            <div className="rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-6 sm:p-8">
              <p className="text-xs tracking-[0.22em] uppercase text-terracotta-soft mb-3">
                Your one step
              </p>
              <h2 className="text-[1.7rem] font-serif text-cream leading-snug">
                {foggyDay ? "A single breath" : recommendation?.exercise || "A single breath"}
              </h2>
              {!foggyDay && recommendation && (
                <p className="text-sm text-cream-muted mt-2">
                  {recommendation.duration} min
                </p>
              )}
              <p className="text-base text-cream-muted mt-4 leading-relaxed">
                {foggyNextStepCopy(fogState)}
              </p>

              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <Button
                  onClick={handleBegin}
                  className="flex-1 h-14 min-h-[56px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] font-semibold"
                >
                  Begin
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
                {!foggyDay && (
                  <Button
                    onClick={handleNotToday}
                    variant="ghost"
                    disabled={isLoading}
                    className="flex-1 min-h-[48px] text-cream-muted hover:text-cream hover:bg-[#25211D]"
                  >
                    <RefreshCw className={`w-4 h-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
                    Not today
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>

        {checkInDone && (
          <section aria-label="Talk with Phoenix">
            <Link
              to="/ai-companion"
              data-testid="today-talk-to-phoenix"
              className="flex w-full min-h-[56px] items-center gap-3 rounded-3xl border border-[rgba(246,241,234,0.12)] bg-[#25211D] px-5 py-4 text-base text-cream hover:bg-[#2C2722] transition-colors"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-terracotta/15 text-terracotta-soft">
                <MessageCircle className="w-5 h-5" />
              </span>
              <span className="flex-1 text-left">
                <span className="block font-medium">Talk to Phoenix</span>
                <span className="block text-sm text-cream-muted">Whenever you need a quiet conversation.</span>
              </span>
              <ArrowRight className="w-4 h-4 text-cream-muted" />
            </Link>
          </section>
        )}
      </div>
    </div>
  );
};

export default Today;
