import { Card, CardContent } from "@/components/ui/card";
import { formatClock } from "@/lib/coldExposure/protocol";
import type { ColdExposureSummary } from "@/lib/coldExposure/sessionHistory";

export function HistoryStrip({ summary }: { summary: ColdExposureSummary }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3" data-testid="session-history-strip">
      <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xl sm:text-2xl font-serif text-[#F6F1EA]">{summary.sessionsCompleted}</p>
          <p className="text-xs sm:text-sm text-[#877E75] leading-tight">Sessions completed</p>
        </CardContent>
      </Card>
      <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xl sm:text-2xl font-serif text-[#F6F1EA]">{formatClock(summary.longestHoldSeconds)}</p>
          <p className="text-xs sm:text-sm text-[#877E75] leading-tight">Longest hold</p>
        </CardContent>
      </Card>
      <Card className="bg-[#1D1A17] border-[#F6F1EA]/10">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xl sm:text-2xl font-serif text-[#F6F1EA]">{formatClock(summary.timeInColdSeconds)}</p>
          <p className="text-xs sm:text-sm text-[#877E75] leading-tight">Time in the cold</p>
        </CardContent>
      </Card>
    </div>
  );
}
