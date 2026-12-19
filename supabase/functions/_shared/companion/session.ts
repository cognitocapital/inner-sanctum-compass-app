import type { FogState } from "./types.ts";
import { constrainReply, isLowLoad } from "./fog.ts";

export function openingReply(fogState: FogState | null, recap?: string | null): string {
  if (recap && isLowLoad(fogState)) {
    return constrainReply(`${recap} We'll keep this small. Next step: tap a card below, or tell me one thing you need.`, fogState);
  }
  if (isLowLoad(fogState)) {
    return constrainReply(
      "Foggy days happen. We'll keep this small. Next step: tap one card below, and I'll take it from there.",
      fogState,
    );
  }
  if (recap) {
    return constrainReply(`${recap} We can pick that up, or start with one of the cards below.`, fogState);
  }
  return constrainReply("Hey. Rough days still count. Tap a card if typing feels like too much, and we'll take one small step together.", fogState);
}
