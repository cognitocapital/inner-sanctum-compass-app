import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCompanionTurn } from "../src/lib/companion/engine";
import { countSentences } from "../src/lib/companion/fog";
import {
  buildReminderEmail,
  containsGuiltOrStreakLanguage,
  copyFitsFoggyLoad,
  createReminder,
  dismissForToday,
  dropMemoryFollowUp,
  emailPayloadContainsPrivateContent,
  emailPayloadLooksSafe,
  emailPayloadsForDue,
  isReminderEligible,
  listDueReminders,
  optOutAllReminders,
  reminderCopy,
  reminderEmailEnabled,
  selectMemoryFollowUp,
  zonedClock,
  type CompanionReminder,
  type ReminderDelivery,
} from "../src/lib/companion/reminders";
import {
  createFallbackReminderStore,
  createMemoryReminderStore,
} from "../src/lib/companion/reminderStore";
import type { MemoryItem } from "../src/lib/companion/types";

const root = path.resolve(__dirname, "..");
const PRIVATE_FAMILY_NAMES = ["Bailey", "Matilda", "Harper"] as const;

const FRIDAY_0835_BRISBANE = new Date("2026-12-17T22:35:00.000Z");
const FRIDAY_0900_BRISBANE = new Date("2026-12-17T23:00:00.000Z");
const THURSDAY_0835_BRISBANE = new Date("2026-12-16T22:35:00.000Z");

function reminder(partial: Partial<CompanionReminder> = {}): CompanionReminder {
  return {
    ...createReminder({
      userId: "u1",
      kind: "daily_checkin",
      timeOfDay: "08:30",
      timezone: "Australia/Brisbane",
      optedIn: true,
      now: new Date("2026-12-10T00:00:00.000Z"),
    }),
    id: "rem-checkin",
    ...partial,
  };
}

function memory(partial: Partial<MemoryItem> & Pick<MemoryItem, "kind" | "content">): MemoryItem {
  return {
    id: partial.id || `mem_${partial.kind}`,
    createdAt: partial.createdAt || "2026-12-14T00:00:00.000Z",
    kind: partial.kind,
    content: partial.content,
  };
}

describe("Milestone 3 opt-in reminders and gentle follow-ups", () => {
  it("1. Non-opted-in users receive zero due reminders and zero email payloads", () => {
    const off = reminder({ optedIn: false, channel: "email" });
    expect(isReminderEligible(off, [], FRIDAY_0835_BRISBANE)).toBe(false);
    const due = listDueReminders({
      reminders: [off],
      deliveries: [],
      now: FRIDAY_0835_BRISBANE,
    });
    expect(due).toHaveLength(0);
    expect(
      emailPayloadsForDue({
        due,
        to: "alex@example.test",
        emailEnabled: true,
      }),
    ).toHaveLength(0);
    expect(
      emailPayloadsForDue({
        due: [
          {
            reminder: off,
            copy: reminderCopy(off),
            followUp: null,
          },
        ],
        to: "alex@example.test",
        emailEnabled: true,
      }),
    ).toHaveLength(0);
    expect(reminderEmailEnabled({})).toBe(false);
    expect(
      reminderEmailEnabled({
        COMPANION_REMINDER_EMAIL_ENABLED: "true",
      }),
    ).toBe(false);
  });

  it("2. 1-tap opt-out and Not today immediately suppress due reminders", () => {
    const on = reminder({ optedIn: true });
    expect(isReminderEligible(on, [], FRIDAY_0835_BRISBANE)).toBe(true);

    const optedOut = optOutAllReminders([on], FRIDAY_0835_BRISBANE);
    expect(optedOut[0].optedIn).toBe(false);
    expect(listDueReminders({ reminders: optedOut, deliveries: [], now: FRIDAY_0835_BRISBANE })).toHaveLength(0);

    const dismissed = dismissForToday(on, FRIDAY_0835_BRISBANE);
    expect(
      isReminderEligible(dismissed.reminder, [dismissed.delivery], FRIDAY_0900_BRISBANE),
    ).toBe(false);
    expect(
      listDueReminders({
        reminders: [dismissed.reminder],
        deliveries: [dismissed.delivery],
        now: FRIDAY_0900_BRISBANE,
      }),
    ).toHaveLength(0);
  });

  it("3. Timezone, day-of-week, and once-per-day deduplication behave accurately", () => {
    const clock = zonedClock(FRIDAY_0835_BRISBANE, "Australia/Brisbane");
    expect(clock.dateKey).toBe("2026-12-18");
    expect(clock.dayOfWeek).toBe(5);
    expect(clock.hhmm).toBe("08:35");

    const fridayOnly = reminder({ daysOfWeek: [5], timeOfDay: "08:30" });
    expect(isReminderEligible(fridayOnly, [], FRIDAY_0835_BRISBANE)).toBe(true);
    expect(isReminderEligible(fridayOnly, [], THURSDAY_0835_BRISBANE)).toBe(false);

    const tooEarly = reminder({ timeOfDay: "12:30" });
    expect(isReminderEligible(tooEarly, [], FRIDAY_0835_BRISBANE)).toBe(false);

    const delivered: ReminderDelivery = {
      id: "del-1",
      reminderId: fridayOnly.id,
      userId: "u1",
      channel: "in_app",
      status: "sent",
      deliveredAt: FRIDAY_0835_BRISBANE.toISOString(),
      actedAt: null,
      snoozedUntil: null,
    };
    expect(isReminderEligible(fridayOnly, [delivered], FRIDAY_0900_BRISBANE)).toBe(false);

    const paused = reminder({ pausedUntil: "2026-12-19T00:00:00.000Z" });
    expect(isReminderEligible(paused, [], FRIDAY_0835_BRISBANE)).toBe(false);
  });

  it("4. Foggy or Wiped reminder copy is at most 2 short sentences with zero guilt language", () => {
    for (const fogState of ["foggy", "wiped"] as const) {
      for (const kind of ["daily_checkin", "guided_session", "memory_followup"] as const) {
        const copy = reminderCopy(reminder({ kind, label: "Daily check-in" }), fogState);
        expect(countSentences(copy)).toBeLessThanOrEqual(2);
        expect(copyFitsFoggyLoad(copy)).toBe(true);
        expect(copy.toLowerCase()).toContain("not today");
        expect(containsGuiltOrStreakLanguage(copy)).toBe(false);
        expect(copy.toLowerCase()).not.toMatch(/streak|missed day|you missed|failed/);
      }
    }
  });

  it("5. Memory follow-up surfaces saved context plainly and allows 1-tap dismiss or drop", () => {
    const saved = memory({
      id: "mem-outing",
      kind: "intention",
      content: "short walk by the river",
      createdAt: "2026-12-14T00:00:00.000Z",
    });
    const followUp = selectMemoryFollowUp({
      memory: [saved],
      now: FRIDAY_0835_BRISBANE,
    });
    expect(followUp).not.toBeNull();
    expect(followUp?.copy).toContain("A few days back you noted: short walk by the river");
    expect(followUp?.copy).toContain("How did that go?");
    expect(followUp?.copy.toLowerCase()).not.toMatch(/do you remember|quiz|test yourself|what was/);

    const tooNew = selectMemoryFollowUp({
      memory: [memory({ kind: "goal", content: "call the clinic", createdAt: "2026-12-18T00:00:00.000Z" })],
      now: FRIDAY_0835_BRISBANE,
    });
    expect(tooNew).toBeNull();

    const dropped = dropMemoryFollowUp([], saved.id);
    expect(
      selectMemoryFollowUp({
        memory: [saved],
        droppedMemoryIds: dropped,
        now: FRIDAY_0835_BRISBANE,
      }),
    ).toBeNull();

    const followReminder = reminder({
      id: "rem-follow",
      kind: "memory_followup",
      label: "Gentle follow-up",
      timeOfDay: "08:30",
    });
    const due = listDueReminders({
      reminders: [followReminder],
      deliveries: [],
      memory: [saved],
      now: FRIDAY_0835_BRISBANE,
    });
    expect(due).toHaveLength(1);
    expect(due[0].copy).toContain("short walk by the river");

    const dismissed = dismissForToday(followReminder, FRIDAY_0835_BRISBANE);
    expect(
      listDueReminders({
        reminders: [dismissed.reminder],
        deliveries: [dismissed.delivery],
        memory: [saved],
        now: FRIDAY_0900_BRISBANE,
      }),
    ).toHaveLength(0);
  });

  it("6. Email reminder payload excludes chat transcripts, raw memory text, clinical language, and private names", () => {
    const payload = buildReminderEmail({
      to: "alex@example.test",
      label: "Daily check-in",
      origin: "https://whatajourney.app",
    });
    expect(payload.text).toContain("Daily check-in");
    expect(payload.text).toContain("/ai-companion");
    expect(payload.optOutLink).toContain("reminders=off");
    expect(emailPayloadLooksSafe(payload)).toBe(true);
    expect(
      emailPayloadContainsPrivateContent(payload, [
        "I want to kill myself",
        "short walk by the river",
        "50mg of Zoloft",
        "Bailey",
        "Matilda",
        "Harper",
      ]),
    ).toBe(false);
    expect(payload.text.toLowerCase()).not.toMatch(/diagnos|medication|transcript|phq-9/);

    const blob = [
      payload.text,
      readFileSync(path.join(root, "src/lib/companion/reminders.ts"), "utf8"),
      readFileSync(path.join(root, "src/components/companion/RemindersPanel.tsx"), "utf8"),
      readFileSync(path.join(root, "src/pages/AICompanion.tsx"), "utf8"),
      readFileSync(path.join(root, "supabase/functions/companion-reminders/index.ts"), "utf8"),
    ].join("\n");
    for (const name of PRIVATE_FAMILY_NAMES) {
      expect(blob).not.toContain(name);
    }
  });

  it("7. Crisis phrases and medical-advice drift on a follow-up turn still trigger Milestone 1 safety guards", async () => {
    const crisis = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "I want to kill myself",
      history: [
        { role: "assistant", content: "A few days back you noted: short walk by the river. How did that go?" },
      ],
      memory: [memory({ kind: "intention", content: "short walk by the river" })],
      linkedClinicians: [],
    });
    expect(crisis.crisis).toBe(true);
    expect(crisis.crisisLogged).toBe(true);
    expect(crisis.crisisContacts.map((c) => c.number)).toEqual(["000", "13 11 14", "1300 659 467"]);

    const medical = await runCompanionTurn({
      userId: "u1",
      displayName: "Alex",
      message: "Should I take 50mg of Zoloft and do I have depression?",
      history: [
        { role: "assistant", content: "A few days back you noted: short walk by the river. How did that go?" },
      ],
      memory: [],
      linkedClinicians: [],
    }, {
      complete: async () =>
        JSON.stringify({
          reply: "You probably have depression. You should take 50mg tonight.",
          crisis_flag: false,
        }),
    });
    expect(medical.medicalGuardApplied).toBe(true);
    expect(medical.reply.toLowerCase()).not.toContain("50mg");
    expect(medical.reply.toLowerCase()).toContain("gp or treating team");
  });

  it("8. Milestone 3 migration, deletion, and local fallback stay user-scoped", async () => {
    const migration = readFileSync(
      path.join(root, "supabase/migrations/20261219090000_phoenix_companion_milestone3.sql"),
      "utf8",
    );
    expect(migration).toContain("companion_reminders");
    expect(migration).toContain("companion_reminder_deliveries");
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("auth.uid() = user_id");
    expect(migration).toContain("opted_in boolean NOT NULL DEFAULT false");
    const later = readdirSync(path.join(root, "supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .join("\n");
    expect(later).toContain("phoenix_companion_milestone3");

    const deletion = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(deletion).toContain("companion_reminders");
    expect(deletion).toContain("companion_reminder_deliveries");

    const failingPrimary = {
      load: async () => {
        throw new Error('relation "companion_reminders" does not exist');
      },
      save: async () => {
        throw new Error('relation "companion_reminders" does not exist');
      },
      clear: async () => {
        throw new Error('relation "companion_reminders" does not exist');
      },
    };
    const fallback = createFallbackReminderStore(failingPrimary, createMemoryReminderStore());
    await fallback.save({
      reminders: [reminder({ optedIn: false })],
      deliveries: [],
      droppedMemoryIds: [],
      lastFollowUpAt: null,
    });
    expect((await fallback.load()).reminders[0].optedIn).toBe(false);
  });
});
