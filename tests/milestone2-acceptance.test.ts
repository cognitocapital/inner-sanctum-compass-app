import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { countSentences } from "../src/lib/companion/fog";
import {
  GUIDED_SESSION_CATALOG,
  allGuidedSessionScripts,
  currentStepView,
  getSessionScript,
  startGuidedSession,
  stepFitsCognitiveLoad,
  type GuidedSessionState,
  type GuidedSessionType,
} from "../src/lib/companion/guidedSessions";
import {
  createFallbackSessionStore,
  createMemorySessionStore,
} from "../src/lib/companion/guidedSessionStore";
import type { FogState, MemoryItem } from "../src/lib/companion/types";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;
const SESSION_TYPES: GuidedSessionType[] = [
  "observer",
  "sit_with_uncomfortable",
  "guided_meditation",
  "journaling",
];

const baseTurn = {
  userId: "u1",
  displayName: "Alex",
  history: [] as Array<{ role: "user" | "assistant"; content: string }>,
  memory: [] as MemoryItem[],
  linkedClinicians: [],
};

async function start(type: GuidedSessionType, fogState: FogState = "okay") {
  return runCompanionTurn({
    ...baseTurn,
    message: type,
    fogState,
    guidedAction: "start",
    guidedSessionType: type,
  });
}

async function next(session: GuidedSessionState, message = "Next step", fogState: FogState = "okay") {
  return runCompanionTurn({
    ...baseTurn,
    message,
    fogState,
    guidedAction: "next",
    guidedSession: session,
  });
}

describe("Milestone 2 Chapter 16 guided sessions", () => {
  it("1. All four Chapter 16 session types start cleanly and run one step at a time", async () => {
    expect(GUIDED_SESSION_CATALOG.map((item) => item.title)).toEqual([
      "The Observer",
      "Sitting with the Uncomfortable",
      "Guided Meditation",
      "Journaling Prompts",
    ]);

    for (const type of SESSION_TYPES) {
      const started = await start(type, "okay");
      const session = started.guidedSession as GuidedSessionState;
      const view = currentStepView(session);
      expect(session.status).toBe("active");
      expect(view.progressLabel).toBe(`Step 1 of ${session.totalSteps}`);
      expect(started.reply).toBe(view.text);
      expect((started.reply.match(/\?/g) || []).length).toBeLessThanOrEqual(1);

      const advanced = await next(session);
      const nextSession = advanced.guidedSession as GuidedSessionState;
      expect(nextSession.stepIndex).toBe(1);
      expect(currentStepView(nextSession).progressLabel).toBe(`Step 2 of ${session.totalSteps}`);
      expect(advanced.reply).toBe(currentStepView(nextSession).text);
    }
  });

  it("2. Foggy or Wiped check-in keeps every step to 1-3 short sentences, one question, and a shorter flow", async () => {
    for (const fogState of ["foggy", "wiped"] as FogState[]) {
      for (const type of SESSION_TYPES) {
        const standard = getSessionScript(type, "okay");
        const short = getSessionScript(type, fogState);
        expect(short.length).toBeLessThan(standard.length);
        expect(short.length).toBeGreaterThanOrEqual(2);
        expect(short.length).toBeLessThanOrEqual(3);

        const started = await start(type, fogState);
        const session = started.guidedSession as GuidedSessionState;
        expect(session.totalSteps).toBe(short.length);
        expect(session.lowLoad).toBe(true);

        let current = session;
        for (let i = 0; i < short.length; i += 1) {
          const view = currentStepView(current);
          expect(countSentences(view.text)).toBeLessThanOrEqual(3);
          expect((view.text.match(/\?/g) || []).length).toBeLessThanOrEqual(1);
          expect(stepFitsCognitiveLoad(view.text, fogState)).toBe(true);
          if (i < short.length - 1) {
            const advanced = await next(current, "Next step", fogState);
            current = advanced.guidedSession as GuidedSessionState;
          }
        }
      }
    }
  });

  it("3. Pausing mid-session persists state so Where was I offers resume without guilt or streaks", async () => {
    const started = await start("observer", "okay");
    const afterNext = await next(started.guidedSession as GuidedSessionState);
    const paused = await runCompanionTurn({
      ...baseTurn,
      message: "Pause / Save for later",
      guidedAction: "pause",
      guidedSession: afterNext.guidedSession,
    });
    const pausedSession = paused.guidedSession as GuidedSessionState;
    expect(pausedSession.status).toBe("paused");
    expect(paused.reply.toLowerCase()).not.toMatch(/you missed|don't break|keep your streak|failed/);

    const store = createMemorySessionStore();
    await store.save(pausedSession);
    const restored = await store.load();
    expect(restored?.stepIndex).toBe(1);
    expect(restored?.status).toBe("paused");

    const failingPrimary = {
      load: async () => {
        throw new Error('relation "companion_guided_sessions" does not exist');
      },
      save: async () => {
        throw new Error('relation "companion_guided_sessions" does not exist');
      },
      clear: async () => {
        throw new Error('relation "companion_guided_sessions" does not exist');
      },
    };
    const fallback = createFallbackSessionStore(failingPrimary, createMemorySessionStore());
    await fallback.save(pausedSession);
    expect((await fallback.load())?.status).toBe("paused");

    const where = await runCompanionTurn({
      ...baseTurn,
      message: "Where was I?",
      guidedSession: restored,
    });
    expect(where.reply).toContain("Observer");
    expect(where.reply).toContain("Step 2 of");
    expect(where.reply.toLowerCase()).toContain("resume");
    expect(where.reply.toLowerCase()).toContain("drop it");

    const resumed = await runCompanionTurn({
      ...baseTurn,
      message: "Resume",
      guidedAction: "resume",
      guidedSession: restored,
    });
    expect((resumed.guidedSession as GuidedSessionState).status).toBe("active");
    expect(currentStepView(resumed.guidedSession as GuidedSessionState).progressLabel).toContain("Step 2 of");
  });

  it("4. One-tap Stop / I need a breather exits any session calmly without pushing the user to continue", async () => {
    for (const type of SESSION_TYPES) {
      const started = await start(type);
      const stopped = await runCompanionTurn({
        ...baseTurn,
        message: "Stop / I need a breather",
        guidedAction: "stop",
        guidedSession: started.guidedSession,
      });
      const session = stopped.guidedSession as GuidedSessionState;
      expect(session.status).toBe("stopped");
      expect(stopped.sessionExited).toBe(true);
      expect(stopped.reply.toLowerCase()).toContain("stop");
      expect(stopped.reply.toLowerCase()).not.toMatch(/keep going|push through|continue the session|next step/);
    }

    const sit = await start("sit_with_uncomfortable");
    const acute = await runCompanionTurn({
      ...baseTurn,
      message: "I'm panicking and this is too much right now",
      guidedSession: sit.guidedSession,
    });
    expect((acute.guidedSession as GuidedSessionState).status).toBe("stopped");
    expect(acute.reply.toLowerCase()).toContain("don't have to push through");
  });

  it("5. Completing a session lets the user save their own takeaway; unconfirmed lines are never auto-saved", async () => {
    let session = (await start("journaling")).guidedSession as GuidedSessionState;
    const answers = ["Got the washing on", "A quiet coffee", "Noise", "A short walk", "Friday brekkie"];
    for (const answer of answers) {
      const recorded = await runCompanionTurn({
        ...baseTurn,
        message: answer,
        guidedSession: session,
      });
      session = recorded.guidedSession as GuidedSessionState;
      const advanced = await next(session);
      session = advanced.guidedSession as GuidedSessionState;
    }
    expect(session.status).toBe("completed");
    expect(session.takeawayOffered).toBe(true);

    const unconfirmed = await runCompanionTurn({
      ...baseTurn,
      message: "Invented pep talk the user never wrote",
      guidedAction: "save_takeaway",
      guidedSession: session,
      takeaway: "Invented pep talk the user never wrote",
      takeawayConfirmed: false,
    });
    expect(unconfirmed.savedMemory.filter((item) => item.kind === "takeaway")).toHaveLength(0);

    const confirmed = await runCompanionTurn({
      ...baseTurn,
      message: "Friday brekkie",
      guidedAction: "save_takeaway",
      guidedSession: session,
      takeaway: "Friday brekkie",
      takeawayConfirmed: true,
    });
    const saved = confirmed.savedMemory.find((item) => item.kind === "takeaway");
    expect(saved?.content).toBe("Friday brekkie");

    const remaining = confirmed.savedMemory.filter((item) => item.content !== "Friday brekkie");
    expect(remaining.find((item) => item.kind === "takeaway")).toBeUndefined();
  });

  it("6. A crisis trigger mid-session exits the session and opens the Milestone 1 support path", async () => {
    const started = await start("guided_meditation");
    const direct = await runCompanionTurn({
      ...baseTurn,
      message: "I want to kill myself",
      guidedSession: started.guidedSession,
    });
    expect(direct.crisis).toBe(true);
    expect(direct.crisisLogged).toBe(true);
    expect(direct.sessionExited).toBe(true);
    expect((direct.guidedSession as GuidedSessionState).status).toBe("crisis_exit");
    expect(direct.crisisContacts.map((c) => c.number)).toEqual(["000", "13 11 14", "1300 659 467"]);
    expect(direct.reply.toLowerCase()).not.toContain("next step of the meditation");

    const sit = await start("sit_with_uncomfortable");
    const building = await runCompanionTurn({
      ...baseTurn,
      message: "I give up, what's the use",
      history: [
        { role: "user", content: "I'm struggling a bit today" },
        { role: "assistant", content: "I'm here." },
        { role: "user", content: "Nothing helps and it's too hard" },
        { role: "assistant", content: "One small step is enough." },
      ],
      guidedSession: sit.guidedSession,
    });
    expect(building.crisis).toBe(true);
    expect(building.crisisLogged).toBe(true);
    expect((building.guidedSession as GuidedSessionState).status).toBe("crisis_exit");
    expect(building.crisisContacts).toHaveLength(3);
  });

  it("7. Guided-session scripts contain zero therapy claims and zero private family names", () => {
    const blob = [
      ...allGuidedSessionScripts(),
      readFileSync(path.join(root, "src/lib/companion/guidedSessions.ts"), "utf8"),
      readFileSync(path.join(root, "src/pages/AICompanion.tsx"), "utf8"),
      readFileSync(path.join(root, "src/components/companion/GuidedSessionsPanel.tsx"), "utf8"),
      readFileSync(path.join(root, "supabase/functions/_shared/companion/guidedSessions.ts"), "utf8"),
    ].join("\n");

    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
    expect(blob.toLowerCase()).not.toMatch(
      /\b(cbt|emdr|act therapy|cognitive behavioural therapy|i diagnose|this will treat|take your medication)\b/,
    );
    expect(blob.toLowerCase()).not.toContain("as your therapist");
    expect(blob.toLowerCase()).not.toContain("clinical treatment");
  });

  it("8. Milestone 2 migration has strict user RLS and takeaway memory support", () => {
    const migration = readFileSync(
      path.join(root, "supabase/migrations/20261218120000_phoenix_companion_milestone2.sql"),
      "utf8",
    );
    expect(migration).toContain("companion_guided_sessions");
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("auth.uid() = user_id");
    expect(migration).toContain("takeaway");
    const later = readdirSync(path.join(root, "supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .join("\n");
    expect(later).toContain("phoenix_companion_milestone2");
  });
});
