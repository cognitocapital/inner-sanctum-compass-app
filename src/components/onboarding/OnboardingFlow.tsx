import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ArrowRight, ShieldCheck } from "lucide-react";

interface OnboardingFlowProps {
  onComplete: () => void;
}

export const ONBOARDING_MAX_STEPS = 2;
export const ONBOARDING_HOME_PATH = "/today";

const STEPS = [
  { id: "welcome", title: "Welcome" },
  { id: "ready", title: "You're ready" },
] as const;

export const OnboardingFlow = ({ onComplete }: OnboardingFlowProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);

  const finish = async () => {
    if (!user) {
      toast.error("Please sign in to save your profile");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          onboarding_completed: true,
        })
        .eq("id", user.id);

      if (error) throw error;

      onComplete();
      navigate(ONBOARDING_HOME_PATH);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Please try again.";
      console.error("Error saving profile:", error);
      toast.error("Could not save just now", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    void finish();
  };

  const handleContinue = () => {
    if (currentStep === 0 && !privacyAcknowledged) return;
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((step) => step + 1);
      return;
    }
    void finish();
  };

  return (
    <div
      data-testid="onboarding-flow"
      data-steps={ONBOARDING_MAX_STEPS}
      className="fixed inset-0 z-50 bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950 overflow-y-auto"
    >
      <div className="min-h-screen flex flex-col items-center justify-center p-4 py-10">
        <div className="w-full max-w-md mb-6 flex items-center justify-between">
          <p className="text-xs tracking-[0.3em] uppercase text-orange-300/70">
            Step {currentStep + 1} of {STEPS.length}
          </p>
          <Button
            type="button"
            variant="ghost"
            data-testid="onboarding-skip"
            onClick={handleSkip}
            disabled={isSubmitting}
            className="min-h-[48px] text-white/70 hover:text-white hover:bg-white/10"
          >
            Skip
          </Button>
        </div>

        <div className="w-full max-w-md" data-testid={`onboarding-step-${currentStep + 1}`}>
          {currentStep === 0 && (
            <Card className="bg-white/10 backdrop-blur-md border-white/20">
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-2xl text-white">Welcome</CardTitle>
                <CardDescription className="text-white/70 text-base leading-relaxed">
                  One gentle step at a time. You can skip this and go straight to Today.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="rounded-lg p-4 border border-amber-400/25 bg-amber-500/[0.05]">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-amber-300 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <h4 className="text-amber-100 font-medium text-sm">Your notes stay private</h4>
                      <p className="text-white/65 text-[13px] mt-1 leading-relaxed">
                        Check-ins, journal, and Phoenix chats stay on your account.
                        You can export or delete them any time.
                      </p>
                      <label
                        htmlFor="privacy-ack"
                        className="mt-3 flex items-start gap-2.5 cursor-pointer"
                      >
                        <Checkbox
                          id="privacy-ack"
                          checked={privacyAcknowledged}
                          onCheckedChange={(v) => setPrivacyAcknowledged(v === true)}
                          className="mt-0.5 border-amber-300/50 data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
                        />
                        <span className="text-[13px] text-white/75 leading-snug">
                          I've read the{" "}
                          <Link
                            to="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-amber-200 underline underline-offset-2 hover:text-amber-100"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Privacy notes
                          </Link>
                          .
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 1 && (
            <Card className="bg-white/10 backdrop-blur-md border-white/20">
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-2xl text-white">You're ready</CardTitle>
                <CardDescription className="text-white/70 text-base leading-relaxed">
                  Today will offer one small step. Goals and other preferences can wait until later.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <p className="text-sm text-white/60 text-center leading-relaxed">
                  Nothing here is a test. Come back whenever it suits you.
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="w-full max-w-md mt-6">
          {currentStep < STEPS.length - 1 ? (
            <Button
              type="button"
              data-testid="onboarding-continue"
              onClick={handleContinue}
              disabled={isSubmitting || !privacyAcknowledged}
              className="w-full min-h-[56px] bg-orange-500 hover:bg-orange-400 text-white"
            >
              Continue
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              data-testid="onboarding-finish"
              onClick={handleContinue}
              disabled={isSubmitting}
              className="w-full min-h-[56px] bg-orange-500 hover:bg-orange-400 text-white"
            >
              {isSubmitting ? "Saving…" : "Go to Today"}
              {!isSubmitting && <ArrowRight className="ml-2 h-4 w-4" />}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
