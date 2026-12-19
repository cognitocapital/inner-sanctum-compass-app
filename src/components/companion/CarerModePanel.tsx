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
  compact?: boolean;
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
        className={`min-h-[48px] rounded-2xl border text-base text-cream ${
          audience === "survivor"
            ? "border-terracotta/40 bg-terracotta/15"
            : "border-[rgba(246,241,234,0.10)] bg-[#25211D]"
        }`}
        data-testid="audience-survivor"
      >
        Survivor
      </button>
      <button
        onClick={() => onAudience("carer")}
        className={`min-h-[48px] rounded-2xl border text-base text-cream ${
          audience === "carer"
            ? "border-terracotta/40 bg-terracotta/15"
            : "border-[rgba(246,241,234,0.10)] bg-[#25211D]"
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
  compact = false,
}: CarerModePanelProps) {
  return (
    <div className="space-y-3" data-testid="carer-mode-panel">
      {audience === "carer" && (
        <>
          <div
            className="rounded-2xl border border-terracotta/25 bg-[#1D1A17]/95 px-3 py-1.5 text-xs text-cream leading-snug"
            data-testid="carer-privacy-banner"
          >
            {CARER_PRIVACY_BANNER}
          </div>
          {!compact && (
            <>
              <div className="grid gap-2">
                {CARER_GUIDES.map((guide) => (
                  <button
                    key={guide.id}
                    onClick={() => onGuide(guide)}
                    className="min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] px-4 text-left text-sm text-cream"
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
                    className="min-h-[52px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-sm text-cream"
                    data-testid={`carer-quick-${label}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
