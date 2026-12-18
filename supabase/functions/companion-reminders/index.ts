import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildReminderEmail,
  emailPayloadsForDue,
  isReminderEligible,
  listDueReminders,
  markTriggered,
  recordDelivery,
  reminderEmailEnabled,
  type CompanionReminder,
  type ReminderDelivery,
} from "../_shared/companion/reminders.ts";
import {
  deliveryFromRow,
  deliveryToRow,
  reminderFromRow,
  reminderToRow,
} from "../_shared/companion/reminderStore.ts";
import type { FogState, MemoryItem } from "../_shared/companion/types.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const cronSecret = Deno.env.get("COMPANION_REMINDER_CRON_SECRET") || "";
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const headerSecret = req.headers.get("x-cron-secret") || "";
    const isService = Boolean(token && token === serviceKey);
    const isCron = Boolean(cronSecret && headerSecret && headerSecret === cronSecret);

    const supabase = createClient(supabaseUrl, serviceKey);
    const now = new Date();
    const origin = Deno.env.get("APP_ORIGIN") || "https://whatajourney.app";
    const emailEnabled = reminderEmailEnabled({
      COMPANION_REMINDER_EMAIL_ENABLED: Deno.env.get("COMPANION_REMINDER_EMAIL_ENABLED") || "",
      RESEND_API_KEY: Deno.env.get("RESEND_API_KEY") || "",
    });

    if (isService || isCron) {
      const result = await evaluateAllUsers(supabase, now, origin, emailEnabled);
      return json(result, 200);
    }

    if (!authHeader.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      return json({ error: "Unauthorized" }, 401);
    }
    const userId = claimsData.claims.sub as string;
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const fogState = (body.fogState || null) as FogState | null;
    const evaluated = await evaluateUser(supabase, userId, now, origin, emailEnabled, fogState, false);
    return json(evaluated, 200);
  } catch (e) {
    console.error("companion-reminders error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

async function evaluateAllUsers(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  now: Date,
  origin: string,
  emailEnabled: boolean,
) {
  const { data, error } = await supabase
    .from("companion_reminders")
    .select("user_id")
    .eq("opted_in", true);
  if (error) {
    console.error("reminder user list fallback:", error);
    return { users: 0, due: 0, emails: 0 };
  }
  const userIds = [...new Set((data || []).map((row: { user_id: string }) => row.user_id))];
  let dueCount = 0;
  let emailCount = 0;
  for (const userId of userIds) {
    const result = await evaluateUser(supabase, userId, now, origin, emailEnabled, null, true);
    dueCount += result.due.length;
    emailCount += result.emailPayloads.length;
  }
  return { users: userIds.length, due: dueCount, emails: emailCount };
}

async function evaluateUser(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  userId: string,
  now: Date,
  origin: string,
  emailEnabled: boolean,
  fogState: FogState | null,
  sendEmail: boolean,
) {
  const [reminderRes, deliveryRes, memoryRes, checkinRes] = await Promise.all([
    supabase.from("companion_reminders").select("*").eq("user_id", userId),
    supabase
      .from("companion_reminder_deliveries")
      .select("*")
      .eq("user_id", userId)
      .order("delivered_at", { ascending: true }),
    supabase
      .from("companion_memory")
      .select("id, kind, content, created_at")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("companion_checkins")
      .select("fog_state")
      .eq("user_id", userId)
      .order("check_date", { ascending: false })
      .limit(1),
  ]);

  const reminders = ((reminderRes.data || []) as Record<string, unknown>[])
    .map(reminderFromRow)
    .filter((row): row is CompanionReminder => Boolean(row));
  const deliveries = ((deliveryRes.data || []) as Record<string, unknown>[])
    .map(deliveryFromRow)
    .filter((row): row is ReminderDelivery => Boolean(row));
  const memory: MemoryItem[] = (memoryRes.data || []).map(
    (row: { id: string; kind: MemoryItem["kind"]; content: string; created_at: string }) => ({
      id: row.id,
      kind: row.kind,
      content: row.content,
      createdAt: row.created_at,
    }),
  );
  const todayFog = (checkinRes.data?.[0]?.fog_state as FogState | undefined) || fogState;

  const due = listDueReminders({
    reminders,
    deliveries,
    memory,
    fogState: todayFog,
    now,
  });

  let to: string | null = null;
  if (sendEmail && emailEnabled) {
    try {
      const { data: userData } = await supabase.auth.admin.getUserById(userId);
      to = userData?.user?.email ?? null;
    } catch {
      to = null;
    }
  }

  const emailPayloads = emailPayloadsForDue({
    due,
    to,
    origin,
    emailEnabled: sendEmail && emailEnabled,
  });

  if (sendEmail) {
    for (const item of due) {
      if (!isReminderEligible(item.reminder, deliveries, now)) continue;
      const delivery = recordDelivery({
        reminder: item.reminder,
        status: item.reminder.channel === "email" ? "sent" : "due",
        now,
      });
      await supabase.from("companion_reminder_deliveries").insert(deliveryToRow(delivery));
      const triggered = markTriggered(item.reminder, now);
      await supabase.from("companion_reminders").upsert(reminderToRow(triggered));
    }
    if (emailEnabled) {
      await sendReminderEmails(emailPayloads);
    } else if (emailPayloads.length > 0) {
      console.log("companion reminder email skipped (provider not configured)", {
        count: emailPayloads.length,
      });
    }
  }

  return {
    due: due.map((item) => ({
      reminderId: item.reminder.id,
      kind: item.reminder.kind,
      label: item.reminder.label,
      copy: item.copy,
      followUp: item.followUp
        ? { memoryId: item.followUp.memoryId, copy: item.followUp.copy }
        : null,
    })),
    emailPayloads: sendEmail ? emailPayloads : [],
  };
}

async function sendReminderEmails(
  payloads: Array<{ to: string; subject: string; text: string }>,
) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("COMPANION_REMINDER_EMAIL_FROM") || "reminders@whatajourney.app";
  if (!resendKey) return;
  for (const payload of payloads) {
    try {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
        }),
      });
      if (!resp.ok) console.error("reminder email send failed", await resp.text());
    } catch (err) {
      console.error("reminder email send failed", err);
    }
  }
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Keep the email builder reachable for audits without sending chat content.
void buildReminderEmail;
