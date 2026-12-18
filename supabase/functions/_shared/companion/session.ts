import type { FogState } from "./types.ts";
import { constrainReply, isLowLoad } from "./fog.ts";

export function openingReply(fogState: FogState | null, recap?: string | null): string {
  if (recap && isLowLoad(fogState)) {
    return constrainReply(`${recap} We'll keep this small. Next step: tap Where was I, or tell me one thing you need.`, fogState);
  }
  if (isLowLoad(fogState)) {
    return constrainReply(
      "We'll keep this small today. Next step: tap one button below, or tell me one thing you need.",
      fogState,
    );
  }
  if (recap) {
    return constrainReply(`${recap} Next step: tell me what you want to pick up.`, fogState);
  }
  return constrainReply("I'm here. Next step: tell me one thing you need right now.", fogState);
}
