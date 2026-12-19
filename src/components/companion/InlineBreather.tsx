import { useEffect, useState } from "react";

export function InlineBreather({
  durationSeconds = 120,
  onDone,
}: {
  durationSeconds?: number;
  onDone?: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(durationSeconds);
  const [phase, setPhase] = useState<"in" | "out">("in");

  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          window.clearInterval(tick);
          setRunning(false);
          onDone?.();
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [running, onDone]);

  useEffect(() => {
    if (!running) return;
    const breath = window.setInterval(() => {
      setPhase((current) => (current === "in" ? "out" : "in"));
    }, 4000);
    return () => window.clearInterval(breath);
  }, [running]);

  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, "0");

  return (
    <div className="mt-3 rounded-2xl border border-terracotta/30 bg-[#1D1A17] p-3 space-y-2" data-testid="inline-breather">
      <div className="flex items-center justify-center py-1">
        <div
          className={`h-14 w-14 rounded-full border-2 border-terracotta/50 bg-terracotta/15 transition-transform duration-1000 ${
            running && phase === "in" ? "scale-110" : "scale-90"
          }`}
          aria-hidden
        />
      </div>
      <p className="text-center text-sm text-cream">
        {remaining === 0 ? "That's enough for now." : running ? (phase === "in" ? "Breathe in" : "Breathe out") : "Ready when you are"}
      </p>
      <p className="text-center text-lg font-serif text-cream pointer-events-none" data-testid="inline-breather-timer">
        {minutes}:{seconds}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          data-testid="inline-breather-start"
          onClick={() => {
            if (remaining === 0) setRemaining(durationSeconds);
            setRunning(true);
          }}
          className="min-h-[48px] rounded-2xl bg-terracotta text-[#1A1410] text-sm font-medium"
        >
          Start
        </button>
        <button
          type="button"
          data-testid="inline-breather-pause"
          onClick={() => setRunning(false)}
          className="min-h-[48px] rounded-2xl border border-[rgba(246,241,234,0.12)] bg-[#25211D] text-sm text-cream"
        >
          Pause
        </button>
        <button
          type="button"
          data-testid="inline-breather-done"
          onClick={() => {
            setRunning(false);
            onDone?.();
          }}
          className="min-h-[48px] rounded-2xl border border-[rgba(246,241,234,0.12)] bg-[#25211D] text-sm text-cream"
        >
          Done
        </button>
      </div>
    </div>
  );
}
