import { ShieldAlert } from "lucide-react";

const DRY_ONLY_COPY =
  "Breathwork and breath retention are always done dry, seated or lying down — never in or near water. This prevents shallow-water blackout. Never hold your breath once you enter the cold water.";

export function DryOnlyGuardrail() {
  return (
    <div
      className="rounded-2xl border border-[#D97742]/25 bg-[#D97742]/10 p-4 space-y-2"
      data-testid="dry-only-guardrail"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#D97742] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-2">
          <p className="text-sm font-medium text-[#F6F1EA]">Dry-only breathwork</p>
          <p className="text-sm text-[#F6F1EA] leading-relaxed">{DRY_ONLY_COPY}</p>
          <p className="text-xs text-[#B8AFA6] leading-relaxed">
            This matches Wim Hof&apos;s official FAQ: breathing is seated or lying down, never in or near water.{" "}
            <a
              href="https://www.wimhofmethod.com/faq"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D97742] hover:underline"
            >
              Read the FAQ
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
