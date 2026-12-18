import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Validate JWT from caller
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    // Admin client to wipe data + auth user
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Best-effort: delete brain scan files from storage
    try {
      const { data: files } = await admin.storage
        .from("brain-scans")
        .list(userId, { limit: 1000 });
      if (files && files.length > 0) {
        const paths = files.map((f) => `${userId}/${f.name}`);
        await admin.storage.from("brain-scans").remove(paths);
      }
    } catch (_) {
      // ignore
    }

    // Delete rows from every user-owned table
    const tables = [
      "ai_companion_logs",
      "companion_checkins",
      "companion_memory",
      "companion_guided_sessions",
      "companion_cold_sessions",
      "companion_appointment_summaries",
      "companion_reminder_deliveries",
      "companion_reminders",
      "companion_alert_emails",
      "ai_recommendations",
      "brain_region_views",
      "brain_scan_markers",
      "brain_scan_uploads",
      "clinical_assessments",
      "daily_checkins",
      "phoenix_quests",
      "session_logs",
      "user_affected_regions",
      "user_journal_entries",
      "user_progress",
      "week_progress",
    ];
    for (const t of tables) {
      await admin.from(t).delete().eq("user_id", userId);
    }
    await admin.from("profiles").delete().eq("id", userId);

    // Finally delete the auth user
    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    if (delErr) {
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: (e as Error).message ?? "Server error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});