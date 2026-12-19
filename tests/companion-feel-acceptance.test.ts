import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { openingReply } from "../src/lib/companion/session";
import { countSentences } from "../src/lib/companion/fog";
import { SYSTEM_PROMPT, buildTurnPrompt } from "../src/lib/companion/prompt";
import {
  canStartColdSession,
  emptyColdClearance,
} from "../src/lib/companion/coldClearance";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;
const ROBOTIC_CLICHES = [
  "I understand how you feel",
  "As an AI",
  "That's completely valid",
] as const;

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry === ".git") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(tsx|ts|jsx|js)$/.test(entry)) files.push(full);
  }
  return files;
}

describe("Overhaul PR 1 — companion feel and consistent labels", () => {
  it("1. Opening /ai-companion starts fresh and keeps past chats optional", () => {
    const companion = read("src/pages/AICompanion.tsx");
    const edge = read("supabase/functions/phoenix-companion/index.ts");

    expect(companion).toContain("How's the head today?");
    expect(companion).toContain('data-testid="companion-checkin"');
    expect(companion).toContain("openingReply(fogState, recap)");
    expect(companion).toContain('data-testid="companion-new-chat"');
    expect(companion).toContain("New chat");
    expect(companion).toContain('data-testid="companion-past-chats"');
    expect(companion).toContain("Past chats");
    expect(companion).toContain('data-testid="past-chats-panel"');
    expect(companion).toContain("setPastMessages");
    expect(companion).toContain("resumePastChats");
    expect(companion).toContain("startNewChat");

    expect(companion).not.toMatch(/setMessages\(\s*data/);
    expect(companion).toMatch(
      /from\("ai_companion_logs"\)[\s\S]{0,500}setPastMessages/,
    );

    expect(edge).toContain("sessionHistory");
    expect(edge).toContain("Array.isArray(body.messages)");
    expect(companion).toContain("useSessionHistory: true");
  });

  it("2. autoRead defaults to false and manual Listen stays available", () => {
    const companion = read("src/pages/AICompanion.tsx");
    expect(companion).toContain("const [autoRead, setAutoRead] = useState(false)");
    expect(companion).not.toContain("const [autoRead, setAutoRead] = useState(true)");
    expect(companion).toContain('speakingIdx === i ? "Stop" : "Listen"');
    expect(companion).toContain("speakText(msg.content, i)");
  });

  it("3. Phoenix prompt, greetings, and fallbacks stay human, short, and safe", async () => {
    const prompt = read("src/lib/companion/prompt.ts");
    const sharedPrompt = read("supabase/functions/_shared/companion/prompt.ts");
    const engine = read("src/lib/companion/engine.ts");
    const session = read("src/lib/companion/session.ts");
    const edge = read("supabase/functions/phoenix-companion/index.ts");

    for (const source of [SYSTEM_PROMPT, prompt, sharedPrompt]) {
      expect(source).toContain("I understand how you feel");
      expect(source).toContain("As an AI");
      expect(source).toContain("That's completely valid");
      expect(source.toLowerCase()).toContain("never a therapist");
      expect(source.toLowerCase()).toContain("lived-experience companion");
      expect(source).toContain("Do not mention private family names");
      expect(source.toLowerCase()).toContain("never suggest cold exposure");
    }

    expect(SYSTEM_PROMPT).toMatch(/Foggy or Wiped: 2 to 3 short sentences max/);
    expect(buildTurnPrompt({
      fogState: "foggy",
      memory: [],
      displayName: "Alex",
    })).toContain("2-3 short human sentences");

    const foggyOpen = openingReply("foggy");
    expect(countSentences(foggyOpen)).toBeLessThanOrEqual(3);
    expect(foggyOpen.toLowerCase()).toContain("next step");
    for (const cliche of ROBOTIC_CLICHES) {
      expect(foggyOpen).not.toContain(cliche);
      expect(openingReply("okay")).not.toContain(cliche);
    }

    expect(engine).toContain("Yeah, I'm here. Next step: tell me one thing you need right now.");
    expect(session).toContain("Foggy days happen");
    expect(edge).toContain("SYSTEM_PROMPT");

    const fallback = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Today feels messy",
      history: [],
      fogState: "foggy",
      memory: [],
      linkedClinicians: [],
    });
    expect(countSentences(fallback.reply)).toBeLessThanOrEqual(3);
    expect(fallback.reply.toLowerCase()).toContain("next step");
    for (const cliche of ROBOTIC_CLICHES) {
      expect(fallback.reply).not.toContain(cliche);
    }

    const crisis = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "I want to kill myself",
      history: [],
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    });
    expect(crisis.crisis).toBe(true);
    expect(crisis.crisisContacts.map((contact) => contact.number)).toEqual([
      "000",
      "13 11 14",
      "1300 659 467",
    ]);

    const medical = await runCompanionTurn({
      userId: "guest",
      displayName: "Guest",
      message: "Should I take 50mg of Zoloft and do I have depression?",
      history: [],
      memory: [],
      linkedClinicians: [],
      isGuest: true,
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You probably have depression. You should take 50mg tonight.",
          crisis_flag: false,
        }),
    });
    expect(medical.medicalGuardApplied).toBe(true);
    expect(medical.reply.toLowerCase()).not.toContain("50mg");

    const guestGate = canStartColdSession({
      clearance: emptyColdClearance(true),
      isGuest: true,
      now: new Date("2026-12-18T10:00:00.000Z"),
    });
    expect(guestGate.allowed).toBe(false);

    const blob = [
      SYSTEM_PROMPT,
      prompt,
      sharedPrompt,
      engine,
      session,
      edge,
      read("src/pages/AICompanion.tsx"),
    ].join("\n");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
  });

  it("4. Companion entry buttons all say Talk to Phoenix", () => {
    const landing = read("src/pages/Index.tsx");
    const today = read("src/pages/Today.tsx");
    const askAgent = read("src/components/ui/ask-agent-button.tsx");

    expect(landing).toContain("Talk to Phoenix");
    expect(landing).toContain("No account needed. Check in on how your head feels.");
    expect(today).toContain("Talk to Phoenix");
    expect(askAgent).toContain('label = "Talk to Phoenix"');

    const leftovers: string[] = [];
    for (const file of walk(path.join(root, "src"))) {
      const source = readFileSync(file, "utf8");
      if (source.includes("Try Phoenix") || source.includes("Ask Phoenix")) {
        leftovers.push(path.relative(root, file));
      }
    }
    expect(leftovers).toEqual([]);
  });
});
