import { MEMOIR_CHAPTERS } from "@/data/memoirChapters";

/** Canonical public origin for share links. */
export const SITE_ORIGIN = "https://whatajourney.app";

export const SHARE_HANDLE = "@whatajourneytbi";

/**
 * Short lines copied verbatim from the chapter pages already in this repo.
 * Do not invent quotes. Chapter 13's printed pull-quote names a private family
 * member, so the share line is a different sentence from that same chapter.
 */
export const CHAPTER_SHARE_QUOTES: Record<number, string> = {
  1: "And then… nothing but blackness and a void for possibly hours.",
  2: "It was like my brain had hit a reset button, wiping out a crucial chunk of time.",
  3: "I want this to be a story about hope, about resilience.",
  4: "You have to look after number one.",
  5: "I chose my own adventure after my traumatic brain injury.",
  6: "empathy becomes your superpower.",
  7: "I sat there, staring at the screen, feeling a mix of frustration and disbelief.",
  8: "Eating became a bloody science project.",
  9: "Resilience isn't just surviving; it's adapting, even when it bloody hurts.",
  10: "I was on the right path, my own path, and I had the support of a specialist who believed in my ability to heal.",
  11: 'This "observer" perspective became my anchor amidst the turbulent seas of recovery.',
  12: "I was the only one who could truly reclaim my independence.",
  13: "Gratitude wasn't a magic cure, but it was a powerful anchor.",
  14: "What was the purpose of your injury? Why did you need to stop?",
  15: "Everything is okay. You're okay. This will pass.",
  16: "You are stronger than you think you are. Recovery is possible.",
  17: "Flow states, where time melts and focus sharpens, helped me push through the fog.",
  18: "It's in the unwritten chapters that we have the opportunity to grow, to transform, to become the best versions of ourselves.",
  19: "That's not optimism. That's a lifeline.",
  20: "Now it's your turn. You've got your own road, your own cracks. What'll you make of them? The future's wide open—yours to shape.",
  21: "And to all those who have shared their stories of TBI recovery, thank you for your courage and for reminding me that I am not alone.",
};

export type RecoveryToolId = "breathing" | "soundscapes" | "cold-exposure" | "mind" | "practice";

export const RECOVERY_TOOLS: Record<
  RecoveryToolId,
  { path: string; title: string; blurb: string }
> = {
  breathing: {
    path: "/breathing",
    title: "Breathing",
    blurb: "A quiet breathing practice from What a Journey.",
  },
  soundscapes: {
    path: "/soundscapes",
    title: "Soundscapes",
    blurb: "Calm soundscapes from What a Journey.",
  },
  "cold-exposure": {
    path: "/cold-exposure",
    title: "Cold Exposure",
    blurb: "The safety-gated cold practice from What a Journey.",
  },
  mind: {
    path: "/mind",
    title: "Mind Training",
    blurb: "Mind training from What a Journey.",
  },
  practice: {
    path: "/practice",
    title: "Practice",
    blurb: "Practice tools from What a Journey.",
  },
};

export type SharePayload = {
  title: string;
  text: string;
  url: string;
};

export function absoluteShareUrl(path: string): string {
  const normalised = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_ORIGIN}${normalised}`;
}

export function chapterSharePath(chapterNumber: number): string {
  const chapter = MEMOIR_CHAPTERS.find((entry) => entry.number === chapterNumber);
  if (!chapter) {
    throw new Error(`Unknown chapter ${chapterNumber}`);
  }
  return chapter.to;
}

export function chapterShareQuote(chapterNumber: number): string {
  const quote = CHAPTER_SHARE_QUOTES[chapterNumber];
  if (!quote) {
    throw new Error(`No share quote for chapter ${chapterNumber}`);
  }
  return quote;
}

export function chapterSharePayload(chapterNumber: number): SharePayload {
  const chapter = MEMOIR_CHAPTERS.find((entry) => entry.number === chapterNumber);
  if (!chapter) {
    throw new Error(`Unknown chapter ${chapterNumber}`);
  }
  const quote = chapterShareQuote(chapterNumber);
  const url = absoluteShareUrl(chapter.to);
  return {
    title: `${chapter.title} — What a Journey`,
    text: `"${quote}" — from What a Journey, by Michael Heron. ${SHARE_HANDLE}`,
    url,
  };
}

export function toolSharePayload(toolId: RecoveryToolId): SharePayload {
  const tool = RECOVERY_TOOLS[toolId];
  const url = absoluteShareUrl(tool.path);
  return {
    title: `${tool.title} — What a Journey`,
    text: `${tool.blurb} ${SHARE_HANDLE}`,
    url,
  };
}

export function sharePayloadContainsPrivateName(
  payload: SharePayload,
  privateNames: readonly string[],
): boolean {
  const blob = `${payload.title}\n${payload.text}\n${payload.url}`;
  return privateNames.some((name) => blob.includes(name));
}

export type ShareOutcome = "shared" | "copied" | "cancelled";

type ShareNavigator = {
  share?: (data: SharePayload) => Promise<void>;
  clipboard?: { writeText: (value: string) => Promise<void> };
};

export async function shareMoment(
  payload: SharePayload,
  nav: ShareNavigator | undefined = typeof navigator === "undefined" ? undefined : navigator,
): Promise<ShareOutcome> {
  if (nav?.share) {
    try {
      await nav.share({
        title: payload.title,
        text: `${payload.text}\n${payload.url}`,
        url: payload.url,
      });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  if (nav?.clipboard?.writeText) {
    await nav.clipboard.writeText(payload.url);
    return "copied";
  }

  throw new Error("Sharing is not available on this device.");
}
