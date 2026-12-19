import type { CompanionLaunchpadStarter } from "@/lib/companion/actions";

export function CompanionLaunchpad({
  greeting,
  starters,
  onStarter,
  testId = "phoenix-launchpad",
}: {
  greeting: string;
  starters: CompanionLaunchpadStarter[];
  onStarter: (starter: CompanionLaunchpadStarter) => void;
  testId?: string;
}) {
  return (
    <div className="space-y-4" data-testid={testId}>
      <div className="rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] px-4 py-3">
        <p className="text-base text-cream leading-relaxed">{greeting}</p>
      </div>
      <div className="grid grid-cols-2 gap-3" data-testid="phoenix-launchpad-cards">
        {starters.map((starter) => (
          <button
            key={starter.id}
            type="button"
            data-testid={`launchpad-${starter.id}`}
            onClick={() => onStarter(starter)}
            className="min-h-[68px] rounded-2xl border border-terracotta/30 bg-[#25211D] px-3 py-2 text-left"
          >
            <span className="block text-sm font-medium text-cream leading-snug">{starter.title}</span>
            <span className="mt-1 block text-xs text-cream-muted leading-snug">{starter.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
