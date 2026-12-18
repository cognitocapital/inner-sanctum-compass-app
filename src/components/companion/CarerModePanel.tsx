import {
  CARER_GUIDES,
  CARER_PRIVACY_BANNER,
  CARER_QUICK_REPLIES,
  type CarerGuide,
  type CompanionAudience,
} from "@/lib/companion/carerMode";

interface CarerModePanelProps {
  audience: CompanionAudience;
  onAudience?: (audience: CompanionAudience) => void;
  onGuide: (guide: CarerGuide) => void;
  onQuickReply: (label: string) => void;
}

export function AudienceToggle({
  audience,
  onAudience,
}: {
  audience: CompanionAudience;
  onAudience: (audience: CompanionAudience) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="audience-toggle">
      <button
        onClick={() => onAudience("survivor")}
        className={`min-h-[56px] rounded-xl border text-base ${
          audience === "survivor"
            ? "border-orange-400/40 bg-orange-500/15"
            : "border-white/10 bg-white/[0.05]"
        }`}
        data-testid="audience-survivor"
      >
        Survivor
      </button>
      <button
        onClick={() => onAudience("carer")}
        className={`min-h-[56px] rounded-xl border text-base ${
          audience === "carer"
            ? "border-orange-400/40 bg-orange-500/15"
            : "border-white/10 bg-white/[0.05]"
        }`}
        data-testid="audience-carer"
      >
        Carer
      </button>
    </div>
  );
}

export function CarerModePanel({
  audience,
  onGuide,
  onQuickReply,
}: CarerModePanelProps) {
  return (
    <div className="space-y-3" data-testid="carer-mode-panel">
      {audience === "carer" && (
        <>
          <div
            className="sticky top-0 z-10 rounded-2xl border border-orange-400/25 bg-gray-950/95 px-4 py-3 text-sm text-orange-50 leading-relaxed"
            data-testid="carer-privacy-banner"
          >
            {CARER_PRIVACY_BANNER}
          </div>
          <div className="grid gap-2">
            {CARER_GUIDES.map((guide) => (
              <button
                key={guide.id}
                onClick={() => onGuide(guide)}
                className="min-h-[56px] rounded-xl border border-white/10 bg-white/[0.05] px-4 text-left text-sm"
                data-testid={`carer-guide-${guide.id}`}
              >
                {guide.title}
              </button>
            ))}
          </div>
          <div className="grid gap-2">
            {CARER_QUICK_REPLIES.map((label) => (
              <button
                key={label}
                onClick={() => onQuickReply(label)}
                className="min-h-[52px] rounded-xl border border-white/10 bg-white/[0.05] text-sm"
                data-testid={`carer-quick-${label}`}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
