import { GUIDED_SESSION_CATALOG, type GuidedSessionType, type GuidedStepView } from "@/lib/companion/guidedSessions";

interface GuidedSessionsPanelProps {
  pickerOpen: boolean;
  step: GuidedStepView | null;
  resumeOffer: string | null;
  takeawayDraft: string;
  busy: boolean;
  onOpenPicker: () => void;
  onClosePicker: () => void;
  onStart: (type: GuidedSessionType) => void;
  onNext: () => void;
  onPause: () => void;
  onStop: () => void;
  onResume: () => void;
  onDrop: () => void;
  onSaveTakeaway: () => void;
  onSkipTakeaway: () => void;
  onTakeawayDraft: (value: string) => void;
}

export function GuidedSessionsPanel({
  pickerOpen,
  step,
  resumeOffer,
  takeawayDraft,
  busy,
  onOpenPicker,
  onClosePicker,
  onStart,
  onNext,
  onPause,
  onStop,
  onResume,
  onDrop,
  onSaveTakeaway,
  onSkipTakeaway,
  onTakeawayDraft,
}: GuidedSessionsPanelProps) {
  const inSession = Boolean(step && ["active", "paused", "completed"].includes(step.status));

  return (
    <div className="space-y-3">
      {!inSession && !pickerOpen && (
        <button
          onClick={onOpenPicker}
          className="w-full min-h-[56px] rounded-xl border border-orange-400/30 bg-orange-500/15 text-base text-orange-100"
        >
          Guided sessions
        </button>
      )}

      {resumeOffer && !inSession && (
        <div className="rounded-xl border border-[#F6F1EA]/10 bg-[#24201C] p-4 space-y-3">
          <p className="text-sm text-[#F6F1EA]/80">{resumeOffer}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onResume}
              disabled={busy}
              className="min-h-[52px] rounded-xl border border-orange-400/30 bg-orange-500/15 text-sm"
            >
              Resume
            </button>
            <button
              onClick={onDrop}
              disabled={busy}
              className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
            >
              Drop it
            </button>
          </div>
        </div>
      )}

      {pickerOpen && !inSession && (
        <div className="rounded-2xl border border-[#F6F1EA]/10 bg-[#24201C] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-serif">Chapter 16 practices</h3>
            <button onClick={onClosePicker} className="text-xs text-[#877E75] underline">
              Close
            </button>
          </div>
          <div className="grid gap-2">
            {GUIDED_SESSION_CATALOG.map((item) => (
              <button
                key={item.id}
                onClick={() => onStart(item.id)}
                disabled={busy}
                className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] px-4 py-3 text-left"
              >
                <div className="text-base text-[#F6F1EA]">{item.title}</div>
                <div className="text-xs text-[#877E75]">{item.blurb}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {step && inSession && (
        <div className="rounded-2xl border border-orange-400/20 bg-orange-500/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-orange-100">{step.title}</p>
            <p className="text-xs text-[#877E75]">{step.progressLabel}</p>
          </div>
          <p className="text-[15px] leading-relaxed text-[#F6F1EA]">{step.text}</p>
          {step.status === "paused" && (
            <p className="text-sm text-[#B8AFA6]">Paused. Resume when you want, or drop it.</p>
          )}
          {step.takeawayOffered && (
            <div className="space-y-2">
              <input
                value={takeawayDraft}
                onChange={(e) => onTakeawayDraft(e.target.value)}
                placeholder="Your one-line takeaway"
                className="w-full bg-[#24201C] border border-[#F6F1EA]/10 rounded-xl px-3 py-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onSaveTakeaway}
                  disabled={busy || !takeawayDraft.trim()}
                  className="min-h-[52px] rounded-xl border border-orange-400/30 bg-orange-500/15 text-sm disabled:opacity-40"
                >
                  Save my line
                </button>
                <button
                  onClick={onSkipTakeaway}
                  disabled={busy}
                  className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
                >
                  No thanks
                </button>
              </div>
            </div>
          )}
          <div className="grid gap-2">
            {step.controls.next && (
              <button
                onClick={onNext}
                disabled={busy}
                className="min-h-[52px] rounded-xl border border-orange-400/30 bg-orange-500/20 text-base"
              >
                Next step
              </button>
            )}
            {step.controls.resume && (
              <button
                onClick={onResume}
                disabled={busy}
                className="min-h-[52px] rounded-xl border border-orange-400/30 bg-orange-500/20 text-base"
              >
                Resume
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              {step.controls.pause && (
                <button
                  onClick={onPause}
                  disabled={busy}
                  className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
                >
                  Pause / Save for later
                </button>
              )}
              {step.controls.drop && step.status === "paused" && (
                <button
                  onClick={onDrop}
                  disabled={busy}
                  className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
                >
                  Drop it
                </button>
              )}
              {step.controls.stop && (
                <button
                  onClick={onStop}
                  disabled={busy}
                  className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm col-span-2"
                >
                  Stop / I need a breather
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
