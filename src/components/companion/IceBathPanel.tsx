import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { FogState } from "@/lib/companion/types";
import {
  COLD_CLEARANCE_PATH,
  DOCTOR_CHECK_LINE,
  canStartColdSession,
  type ColdClearanceRecord,
} from "@/lib/companion/coldClearance";
import {
  BREATHING_CUE,
  COLD_TIERS,
  PRE_SESSION_CHECKLIST,
  SKIP_FOGGY_COPY,
  SKIP_TODAY_LABEL,
  SYMPTOM_ABORT_COPY,
  TAKEAWAY_OFFER,
  WARMUP_COPY,
  abortColdSessionForSymptom,
  capColdSeconds,
  completeColdSession,
  confirmColdTakeaway,
  confirmWarmup,
  iceBathGate,
  recommendedTier,
  skipFoggySession,
  startColdSession,
  stopColdSessionEarly,
  unlockedTiers,
  type ColdSessionRecord,
  type ColdStopSymptom,
  type ColdTier,
} from "@/lib/companion/iceBath";

type PanelStep =
  | "closed"
  | "locked"
  | "skip"
  | "checklist"
  | "tier"
  | "timer"
  | "warmup"
  | "aborted";

interface IceBathPanelProps {
  open: boolean;
  fogState: FogState | null;
  clearance: ColdClearanceRecord | null;
  isGuest: boolean;
  history: ColdSessionRecord[];
  userId: string;
  onOpen: () => void;
  onClose: () => void;
  onPersist: (session: ColdSessionRecord) => void;
  onSaveTakeaway: (text: string) => void;
  onBreathe: () => void;
}

export function IceBathPanel({
  open,
  fogState,
  clearance,
  isGuest,
  history,
  userId,
  onOpen,
  onClose,
  onPersist,
  onSaveTakeaway,
  onBreathe,
}: IceBathPanelProps) {
  const gate = useMemo(
    () => iceBathGate({ clearance, isGuest, fogState }),
    [clearance, isGuest, fogState],
  );
  const startGate = canStartColdSession({ clearance, isGuest });
  const [step, setStep] = useState<PanelStep>("closed");
  const [checked, setChecked] = useState<boolean[]>(() => PRE_SESSION_CHECKLIST.map(() => false));
  const [tier, setTier] = useState<ColdTier>(recommendedTier(history).id);
  const [session, setSession] = useState<ColdSessionRecord | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [takeawayDraft, setTakeawayDraft] = useState("");
  const [takeawaySaved, setTakeawaySaved] = useState(false);

  useEffect(() => {
    if (!open) {
      setStep("closed");
      return;
    }
    if (!startGate.allowed) {
      setStep("locked");
      return;
    }
    if (gate.skipToday) {
      setStep("skip");
      return;
    }
    setStep("checklist");
    setChecked(PRE_SESSION_CHECKLIST.map(() => false));
    setTier(recommendedTier(history).id);
    setSession(null);
    setElapsed(0);
    setTakeawayDraft("");
    setTakeawaySaved(false);
    // Reset only when the panel opens or the safety/fog gate changes.
    // History updates during a live session must not kick the user back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startGate.allowed, gate.skipToday]);

  useEffect(() => {
    if (step !== "timer" || !session) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      const next = Math.floor((Date.now() - started) / 1000);
      setElapsed(next);
      if (next >= session.targetSeconds) {
        window.clearInterval(id);
        const done = completeColdSession(session, session.targetSeconds);
        setSession(done);
        onPersist(done);
        setStep("warmup");
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [step, session, onPersist]);

  const allChecked = checked.every(Boolean);
  const remaining = session ? Math.max(0, session.targetSeconds - elapsed) : 0;

  const finishStop = (kind: "early" | "symptom", symptom?: ColdStopSymptom) => {
    if (!session) return;
    if (kind === "symptom") {
      const aborted = abortColdSessionForSymptom(session, symptom || "dizziness", elapsed);
      setSession(aborted.session);
      onPersist(aborted.session);
      setStep("aborted");
      return;
    }
    const stopped = stopColdSessionEarly(session, elapsed);
    setSession(stopped);
    onPersist(stopped);
    setStep("warmup");
  };

  if (!open) {
    return (
      <button
        onClick={onOpen}
        className="w-full min-h-[56px] rounded-xl border border-cyan-300/40 bg-cyan-500/20 text-base text-cyan-50"
      >
        Ice Bath
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-[#F6F1EA]/10 bg-[#1D1A17] p-4 space-y-4 text-[#F6F1EA]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-serif text-[#F6F1EA]">Ice Bath</h3>
        <button
          onClick={onClose}
          className="min-h-[44px] min-w-[72px] rounded-xl border border-white/20 bg-white/[0.08] px-3 text-sm text-[#F6F1EA]"
        >
          Close
        </button>
      </div>

      {step === "locked" && (
        <div className="space-y-3">
          <p className="text-base leading-relaxed text-[#F6F1EA]">
            Cold exposure stays locked until the safety check is done. This is here to keep you safe.
          </p>
          <p className="text-sm leading-relaxed text-cyan-50">
            Please talk with your doctor first. Cold water can be risky after a brain injury.
          </p>
          <p className="text-sm leading-relaxed text-[#F6F1EA]/80">{DOCTOR_CHECK_LINE}</p>
          <Link
            to={COLD_CLEARANCE_PATH}
            className="flex min-h-[56px] items-center justify-center rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-base text-[#F6F1EA]"
          >
            Open the cold safety check
          </Link>
        </div>
      )}

      {step === "skip" && (
        <div className="space-y-3">
          <p className="text-base leading-relaxed text-[#F6F1EA]">{SKIP_FOGGY_COPY}</p>
          <button
            onClick={() => {
              const skipped = skipFoggySession({ userId, fogState });
              onPersist(skipped);
              onBreathe();
              onClose();
            }}
            className="w-full min-h-[56px] rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-base text-[#F6F1EA]"
          >
            Skip today — breathe instead
          </button>
        </div>
      )}

      {step === "checklist" && (
        <div className="space-y-3">
          <p className="text-sm text-cyan-50">Tick each line when it is true. Then we can pick a gentle step.</p>
          <div className="space-y-2">
            {PRE_SESSION_CHECKLIST.map((line, index) => (
              <button
                key={line}
                onClick={() =>
                  setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)))
                }
                className={`w-full min-h-[56px] rounded-xl border px-4 py-3 text-left text-sm leading-relaxed ${
                  checked[index]
                    ? "border-cyan-300/50 bg-cyan-500/25 text-[#F6F1EA]"
                    : "border-white/20 bg-white/[0.06] text-[#F6F1EA]"
                }`}
              >
                {checked[index] ? "✓ " : ""}
                {line}
              </button>
            ))}
          </div>
          <button
            onClick={() => setStep("tier")}
            disabled={!allChecked}
            className="w-full min-h-[56px] rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-base text-[#F6F1EA] disabled:opacity-40"
          >
            Next: pick a gentle step
          </button>
        </div>
      )}

      {step === "tier" && (
        <div className="space-y-3">
          <p className="text-sm text-cyan-50">Start small. You can stay on an earlier step.</p>
          <div className="grid gap-2">
            {unlockedTiers(history).map((item) => (
              <button
                key={item.id}
                onClick={() => setTier(item.id)}
                className={`w-full min-h-[56px] rounded-xl border px-4 py-3 text-left ${
                  tier === item.id
                    ? "border-cyan-300/50 bg-cyan-500/25 text-[#F6F1EA]"
                    : "border-white/20 bg-white/[0.06] text-[#F6F1EA]"
                }`}
              >
                <div className="text-base">{item.title}</div>
                <div className="text-sm text-cyan-50">{item.blurb}</div>
              </button>
            ))}
          </div>
          {COLD_TIERS.filter((item) => !unlockedTiers(history).some((openTier) => openTier.id === item.id)).length >
            0 && (
            <p className="text-sm text-[#B8AFA6]">Later steps stay closed until the earlier ones feel steady.</p>
          )}
          <button
            onClick={() => {
              const started = startColdSession({
                userId,
                tier,
                clearance,
                isGuest,
                fogState,
              });
              if (!started.ok) return;
              setSession(started.session);
              setElapsed(0);
              setStep("timer");
            }}
            className="w-full min-h-[56px] rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-base text-[#F6F1EA]"
          >
            Start {capColdSeconds(COLD_TIERS.find((item) => item.id === tier)?.targetSeconds || 30, tier)} seconds
          </button>
        </div>
      )}

      {step === "timer" && session && (
        <div className="space-y-4">
          <p className="text-center text-5xl font-serif text-[#F6F1EA]" aria-live="polite">
            {remaining}s
          </p>
          <p className="text-center text-base text-cyan-50">{BREATHING_CUE}</p>
          <button
            onClick={() => finishStop("early")}
            className="w-full min-h-[64px] rounded-xl border border-white/30 bg-white text-lg font-semibold text-slate-950"
          >
            Stop / Get out now
          </button>
          <button
            onClick={() => finishStop("symptom", "dizziness")}
            className="w-full min-h-[64px] rounded-xl border border-red-300 bg-red-600 text-lg font-semibold text-[#F6F1EA]"
          >
            I feel dizzy or off
          </button>
        </div>
      )}

      {step === "aborted" && (
        <div className="space-y-3">
          <p className="text-base leading-relaxed text-[#F6F1EA]">{SYMPTOM_ABORT_COPY}</p>
          <a
            href="tel:000"
            className="flex min-h-[56px] items-center justify-center rounded-xl border border-red-300 bg-red-600 text-base text-[#F6F1EA]"
          >
            Call 000
          </a>
          <button
            onClick={onClose}
            className="w-full min-h-[56px] rounded-xl border border-white/20 bg-white/[0.08] text-base text-[#F6F1EA]"
          >
            I'm sitting down
          </button>
        </div>
      )}

      {step === "warmup" && session && (
        <div className="space-y-3">
          <p className="text-base leading-relaxed text-[#F6F1EA]">{WARMUP_COPY}</p>
          <button
            onClick={() => {
              const warmed = confirmWarmup(session);
              setSession(warmed);
              onPersist(warmed);
            }}
            className="w-full min-h-[56px] rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-base text-[#F6F1EA]"
          >
            {session.warmupConfirmed ? "Warm-up noted" : "I've started warming up"}
          </button>
          <p className="text-sm text-cyan-50">{TAKEAWAY_OFFER}</p>
          <input
            value={takeawayDraft}
            onChange={(e) => setTakeawayDraft(e.target.value)}
            placeholder="Optional one-line takeaway"
            className="w-full min-h-[52px] rounded-xl border border-white/20 bg-white/[0.08] px-3 py-3 text-sm text-[#F6F1EA]"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                const confirmed = confirmColdTakeaway(session, takeawayDraft, true);
                if (!confirmed.memory) return;
                setSession(confirmed.session);
                onPersist(confirmed.session);
                onSaveTakeaway(confirmed.memory.content);
                setTakeawaySaved(true);
              }}
              disabled={!takeawayDraft.trim() || takeawaySaved}
              className="min-h-[52px] rounded-xl border border-cyan-300/40 bg-cyan-500/25 text-sm text-[#F6F1EA] disabled:opacity-40"
            >
              {takeawaySaved ? "Saved" : "Save my line"}
            </button>
            <button
              onClick={onClose}
              className="min-h-[52px] rounded-xl border border-white/20 bg-white/[0.08] text-sm text-[#F6F1EA]"
            >
              No thanks
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
