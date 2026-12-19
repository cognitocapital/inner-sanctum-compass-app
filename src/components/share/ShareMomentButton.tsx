import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  chapterSharePayload,
  shareMoment,
  toolSharePayload,
  type RecoveryToolId,
  type SharePayload,
} from "@/lib/shareMoment";

type ShareMomentButtonProps = {
  payload?: SharePayload;
  chapterNumber?: number;
  toolId?: RecoveryToolId;
  className?: string;
  label?: string;
};

export function ShareMomentButton({
  payload,
  chapterNumber,
  toolId,
  className,
  label = "Share",
}: ShareMomentButtonProps) {
  const [copied, setCopied] = useState(false);

  const resolved =
    payload ??
    (chapterNumber != null
      ? chapterSharePayload(chapterNumber)
      : toolId
        ? toolSharePayload(toolId)
        : null);

  if (!resolved) return null;

  const handleShare = async () => {
    try {
      const outcome = await shareMoment(resolved);
      if (outcome === "cancelled") return;
      if (outcome === "copied") {
        setCopied(true);
        toast.success("Link copied", {
          description: "You can paste it wherever you like. No pressure to share.",
        });
        window.setTimeout(() => setCopied(false), 2400);
        return;
      }
      toast.success("Shared", { description: "Thanks for passing it on, if you wanted to." });
    } catch {
      toast.error("Could not share just now", {
        description: "You can copy the address from the browser bar instead.",
      });
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={handleShare}
      data-testid="share-moment"
      data-share-url={resolved.url}
      aria-label={`${label}: ${resolved.title}`}
      className={cn(
        "min-h-[44px] text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#1D1A17]",
        className,
      )}
    >
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
      {copied ? "Link copied" : label}
    </Button>
  );
}

export default ShareMomentButton;
