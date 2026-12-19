import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";

const STORAGE_KEY = "beta-disclaimer-dismissed";

const BetaDisclaimerBanner = () => {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const wasDismissed = sessionStorage.getItem(STORAGE_KEY);
    if (!wasDismissed) setDismissed(false);
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem(STORAGE_KEY, "true");
    setDismissed(true);
  };

  if (dismissed) return null;

  return (
    <div className="relative z-10 mt-2 rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] px-4 py-3">
      <div className="container mx-auto flex items-start justify-between gap-3">
        <p className="text-sm text-cream-muted leading-relaxed">
          Beta prototype — not medical advice.{" "}
          <Link to="/disclaimer" className="underline text-terracotta-soft hover:text-cream">Disclaimer</Link>
          <span className="text-cream-muted/70"> · </span>
          <Link to="/privacy" className="underline text-terracotta-soft hover:text-cream">Privacy</Link>
          <span className="text-cream-muted/70"> · </span>
          <Link to="/terms" className="underline text-terracotta-soft hover:text-cream">Terms</Link>
        </p>
        <button
          onClick={handleDismiss}
          className="text-cream-muted hover:text-cream flex-shrink-0 min-h-[48px] min-w-[48px] flex items-center justify-center"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default BetaDisclaimerBanner;
