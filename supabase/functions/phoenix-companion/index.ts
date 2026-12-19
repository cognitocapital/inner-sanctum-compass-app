import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { AI_PROVIDER, SYSTEM_PROMPT, buildTurnPrompt } from "../_shared/companion/prompt.ts";
import { runCompanionTurn, nextRecap } from "../_shared/companion/engine.ts";
import { chunkReplyForStream } from "../_shared/companion/actions.ts";
import { detectCrisis } from "../_shared/companion/crisis.ts";
import { buildCarerSystemPrompt, sanitizeCarerContext } from "../_shared/companion/carerMode.ts";
import type { ClinicianLink, FogState, MemoryItem } from "../_shared/companion/types.ts";
import type { GuidedSessionState } from "../_shared/companion/guidedSessions.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return json({ error: "Unauthorized" }, 401);
    }
    const userId = claimsData.claims.sub as string;
    const supabase = createClient(supabaseUrl, serviceKey);

    const body = await req.json();
    const userMessages = body.messages || [];
    const latestUserMessage = userMessages?.[userMessages.length - 1]?.content || body.takeaway || body.guidedAction || "";
    const fogState = (body.fogState || null) as FogState | null;
    const guidedAction = (body.guidedAction || null) as string | null;
    const guidedSessionType = (body.guidedSessionType || null) as string | null;
    const carerMode = Boolean(body.carerMode);
    const wantsJson =
      body.responseFormat === "json" ||
      (req.headers.get("Accept") || "").includes("application/json");
    const wantsStream =
      body.responseFormat === "sse" ||
      (req.headers.get("Accept") || "").includes("text/event-stream");

    const [profileRes, historyRes, memoryRes, recapRes, linksRes, emailRes, sessionRes] = await Promise.all([
      safeSingle(supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle()),
      carerMode
        ? Promise.resolve([])
        : safeList(
            supabase
              .from("ai_companion_logs")
              .select("role, content, created_at, context_snapshot")
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .limit(20),
          ),
      carerMode
        ? Promise.resolve([])
        : safeList(
            supabase
              .from("companion_memory")
              .select("id, kind, content, created_at")
              .eq("user_id", userId)
              .is("deleted_at", null)
              .order("created_at", { ascending: true })
              .limit(40),
          ),
      carerMode
        ? Promise.resolve([])
        : safeList(
            supabase
              .from("companion_memory")
              .select("content, created_at")
              .eq("user_id", userId)
              .eq("kind", "recap")
              .is("deleted_at", null)
              .order("created_at", { ascending: false })
              .limit(1),
          ),
      safeList(
        supabase
          .from("patient_clinician_links")
          .select("clinician_id, consent_scope, status")
          .eq("patient_id", userId)
          .eq("status", "active")
          .not("clinician_id", "is", null),
      ),
      safeList(
        supabase
          .from("companion_alert_emails")
          .select("sent_at")
          .eq("patient_id", userId)
          .order("sent_at", { ascending: false })
          .limit(1),
      ),
      carerMode
        ? Promise.resolve(null)
        : safeSingle(
            supabase
              .from("companion_guided_sessions")
              .select("*")
              .eq("user_id", userId)
              .maybeSingle(),
          ),
    ]);

    const sessionHistory = (userMessages || [])
      .slice(0, -1)
      .filter((row: { role?: string; content?: string }) =>
        (row?.role === "user" || row?.role === "assistant") && typeof row?.content === "string",
      )
      .map((row: { role: string; content: string }) => ({
        role: row.role,
        content: row.content,
      }));
    const storedHistory = (historyRes || [])
      .filter((row: { context_snapshot?: { carerMode?: boolean } | null }) => !row.context_snapshot?.carerMode)
      .reverse()
      .map((row: { role: string; content: string }) => ({
        role: row.role,
        content: row.content,
      }));
    const carerHistory = sessionHistory;
    const history = carerMode
      ? sanitizeCarerContext({
          message: latestUserMessage,
          history: carerHistory,
          displayName: profileRes?.display_name || "Friend",
        }).history
      : Array.isArray(body.messages)
        ? sessionHistory
        : storedHistory;
    const memory: MemoryItem[] = carerMode
      ? []
      : (memoryRes || []).map((row: { id: string; kind: MemoryItem["kind"]; content: string; created_at: string }) => ({
          id: row.id,
          kind: row.kind,
          content: row.content,
          createdAt: row.created_at,
        }));
    const recap = carerMode ? null : recapRes?.[0]?.content ?? null;
    const displayName = profileRes?.display_name || "Friend";
    const linkedClinicians = await resolveClinicians(supabase, linksRes || []);
    const lastAlertEmailAt = emailRes?.[0]?.sent_at ?? null;
    const storedSession = carerMode
      ? null
      : sessionFromRow(sessionRes) || (body.guidedSession as GuidedSessionState | null) || null;

    await supabase.from("ai_companion_logs").insert({
      user_id: userId,
      role: "user",
      content: latestUserMessage,
      context_snapshot: { fogState: carerMode ? null : fogState, carerMode },
    });

    const apiKey = Deno.env.get(AI_PROVIDER.apiKeyEnv);
    const gatewayUrl = Deno.env.get("AI_GATEWAY_URL") || AI_PROVIDER.gatewayUrl;
    const modelName = Deno.env.get("AI_MODEL") || AI_PROVIDER.model;

    const result = await runCompanionTurn(
      {
        userId,
        displayName,
        message: latestUserMessage,
        history,
        fogState,
        memory,
        lastSessionRecap: recap,
        isReturningSession: Boolean(recap),
        linkedClinicians,
        lastAlertEmailAt,
        appOrigin: Deno.env.get("APP_ORIGIN") || "https://whatajourney.app",
        guidedAction: carerMode ? null : guidedAction,
        guidedSessionType: carerMode ? null : guidedSessionType,
        guidedSession: storedSession,
        takeaway: carerMode ? null : body.takeaway || null,
        takeawayConfirmed: carerMode ? false : Boolean(body.takeawayConfirmed),
        carerMode,
        coldClearance: carerMode ? null : body.coldClearance || null,
        isGuest: Boolean(body.isGuest),
        iceBathTurn: carerMode ? false : Boolean(body.iceBathTurn),
        companionAction: typeof body.companionAction === "string" ? body.companionAction : null,
      },
      apiKey
        ? {
            complete: async () => {
              const prompt = carerMode
                ? buildCarerSystemPrompt({ displayName })
                : buildTurnPrompt({
                    fogState,
                    memory,
                    recap,
                    displayName,
                    coldClearance: body.coldClearance || null,
                    isGuest: Boolean(body.isGuest),
                  });
              const aiResponse = await fetch(gatewayUrl, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: modelName,
                  messages: [
                    { role: "system", content: carerMode ? prompt : SYSTEM_PROMPT },
                    ...(carerMode ? [] : [{ role: "system", content: prompt }]),
                    ...history.slice(-8),
                    { role: "user", content: latestUserMessage },
                  ],
                  stream: false,
                }),
              });
              if (!aiResponse.ok) {
                const errText = await aiResponse.text();
                console.error("AI gateway error:", aiResponse.status, errText);
                throw new Error(aiResponse.status === 429 ? "Rate limit exceeded. Please try again in a moment." : "AI gateway error");
              }
              const payload = await aiResponse.json();
              return payload.choices?.[0]?.message?.content || "";
            },
          }
        : undefined,
    );

    if (!carerMode && result.savedMemory.length > 0) {
      await safeWrite(
        supabase.from("companion_memory").insert(
          result.savedMemory.map((item) => ({
            user_id: userId,
            kind: item.kind,
            content: item.content,
            source: "user",
          })),
        ),
      );
    }

    if (!carerMode) {
      const recapLine = nextRecap(recap, latestUserMessage);
      await safeWrite(
        supabase.from("companion_memory").insert({
          user_id: userId,
          kind: "recap",
          content: recapLine,
          source: "system",
        }),
      );
    }

    if (!carerMode && result.guidedSession) {
      await persistGuidedSession(supabase, userId, result.guidedSession as GuidedSessionState);
    }

    if (result.crisis) {
      await logCrisisAndAlerts(supabase, userId, latestUserMessage, result, linkedClinicians);
    }

    await supabase.from("ai_companion_logs").insert({
      user_id: userId,
      role: "assistant",
      content: result.reply,
      context_snapshot: { carerMode },
    });

    if (wantsJson && !wantsStream) {
      return json(result, 200);
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };
        send({ phoenix_start: true, crisis: result.crisis });
        for (const chunk of chunkReplyForStream(result.reply)) {
          send({ choices: [{ delta: { content: chunk } }], delta: chunk });
          await new Promise((resolve) => setTimeout(resolve, 18));
        }
        send({ phoenix: result });
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("phoenix-companion error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

function sessionFromRow(row: Record<string, unknown> | null): GuidedSessionState | null {
  if (!row || !row.session_type || !row.status) return null;
  return {
    id: String(row.id || ""),
    sessionType: row.session_type as GuidedSessionState["sessionType"],
    status: row.status as GuidedSessionState["status"],
    stepIndex: Number(row.step_index || 0),
    totalSteps: Number(row.total_steps || 0),
    fogState: (row.fog_state as FogState | null) ?? null,
    lowLoad: Boolean(row.low_load),
    responses: Array.isArray(row.responses) ? (row.responses as GuidedSessionState["responses"]) : [],
    pendingTakeaway: (row.pending_takeaway as string | null) ?? null,
    savedTakeaway: (row.saved_takeaway as string | null) ?? null,
    takeawayOffered: Boolean(row.takeaway_offered),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

async function persistGuidedSession(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  userId: string,
  session: GuidedSessionState,
) {
  await safeWrite(
    supabase.from("companion_guided_sessions").upsert(
      {
        user_id: userId,
        session_type: session.sessionType,
        status: session.status,
        step_index: session.stepIndex,
        total_steps: session.totalSteps,
        fog_state: session.fogState,
        low_load: session.lowLoad,
        responses: session.responses,
        pending_takeaway: session.pendingTakeaway,
        saved_takeaway: session.savedTakeaway,
        takeaway_offered: session.takeawayOffered,
        updated_at: session.updatedAt,
      },
      { onConflict: "user_id" },
    ),
  );
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function safeSingle(query: PromiseLike<{ data: unknown; error: unknown }>) {
  try {
    const { data, error } = await query;
    if (error) {
      console.error("companion query fallback:", error);
      return null;
    }
    return data as Record<string, unknown> | null;
  } catch (err) {
    console.error("companion query fallback:", err);
    return null;
  }
}

async function safeList(query: PromiseLike<{ data: unknown; error: unknown }>) {
  try {
    const { data, error } = await query;
    if (error) {
      console.error("companion list fallback:", error);
      return [];
    }
    return (data as unknown[]) || [];
  } catch (err) {
    console.error("companion list fallback:", err);
    return [];
  }
}

async function safeWrite(query: PromiseLike<{ error: unknown }>) {
  try {
    const { error } = await query;
    if (error) console.error("companion write fallback:", error);
  } catch (err) {
    console.error("companion write fallback:", err);
  }
}

async function resolveClinicians(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  links: Array<{ clinician_id: string; consent_scope?: { alerts?: boolean; red_flags?: boolean } }>,
): Promise<ClinicianLink[]> {
  const out: ClinicianLink[] = [];
  for (const link of links) {
    const { data: verification } = await supabase
      .from("clinician_verifications")
      .select("status")
      .eq("user_id", link.clinician_id)
      .maybeSingle();
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", link.clinician_id)
      .eq("role", "clinician")
      .maybeSingle();
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", link.clinician_id)
      .maybeSingle();
    let email: string | null = null;
    try {
      const { data: userData } = await supabase.auth.admin.getUserById(link.clinician_id);
      email = userData?.user?.email ?? null;
    } catch {
      email = null;
    }
    out.push({
      clinicianId: link.clinician_id,
      clinicianName: profile?.display_name || "Clinician",
      clinicianEmail: email,
      verified: verification?.status === "verified" && Boolean(role),
      linked: true,
      alertsOptIn: link.consent_scope?.alerts === true,
    });
  }
  return out;
}

async function logCrisisAndAlerts(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  userId: string,
  userMessage: string,
  result: { reply: string; emailPayloads: Array<{ to: string; text: string; who: string; when: string; link: string }> },
  links: ClinicianLink[],
) {
  const detection = detectCrisis({ message: userMessage, history: [] });
  const excerpt = userMessage.length > 500 ? `${userMessage.slice(0, 500)}…` : userMessage;
  const { data: inserted } = await supabase
    .from("clinical_red_flag_events")
    .insert({
      user_id: userId,
      flag_type: "ai_companion_crisis_disclosure",
      severity: detection.severity || "high",
      message: excerpt,
      metadata: {
        source: "ai_companion",
        matched_terms: detection.matched,
        detected_at: new Date().toISOString(),
      },
    })
    .select("id")
    .single();

  const alertRows = links
    .filter((link) => link.verified && link.linked && link.alertsOptIn)
    .map((link) => ({
      clinician_id: link.clinicianId,
      patient_id: userId,
      alert_type: "ai_companion_red_flag",
      severity: "high",
      title: "Safety alert from a linked person",
      message: "Open the portal to review. Chat content is not included in email alerts.",
      source_table: "clinical_red_flag_events",
      source_id: inserted?.id ?? null,
      metadata: { source: "ai_companion", monitored_24_7: false },
    }));

  if (alertRows.length > 0) {
    const { error } = await supabase.from("clinician_alerts").insert(alertRows);
    if (error) console.error("clinician alert insert error:", error);
  }

  await sendAlertEmails(supabase, userId, result.emailPayloads, links);
}

async function sendAlertEmails(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  userId: string,
  payloads: Array<{ to: string; text: string; who: string; when: string; link: string }>,
  links: ClinicianLink[],
) {
  const enabled = (Deno.env.get("COMPANION_ALERT_EMAIL_ENABLED") || "").toLowerCase() === "true";
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("COMPANION_ALERT_EMAIL_FROM") || "alerts@whatajourney.app";

  for (const payload of payloads) {
    const clinician = links.find((link) => link.clinicianEmail === payload.to);
    if (!enabled || !resendKey) {
      console.log("companion alert email skipped (provider not configured)", {
        to: payload.to,
        who: payload.who,
        when: payload.when,
      });
    } else {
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
            subject: "Phoenix companion safety alert",
            text: payload.text,
          }),
        });
        if (!resp.ok) console.error("alert email send failed", await resp.text());
      } catch (err) {
        console.error("alert email send failed", err);
      }
    }

    if (clinician) {
      await safeWrite(
        supabase.from("companion_alert_emails").insert({
          patient_id: userId,
          clinician_id: clinician.clinicianId,
          payload: { who: payload.who, when: payload.when, link: payload.link },
        }),
      );
    }
  }
}
