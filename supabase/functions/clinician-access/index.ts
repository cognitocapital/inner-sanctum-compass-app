import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { redeemVerificationCode } from "../_shared/companion/clinician.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) return json({ error: "Unauthorized" }, 401);
    const userId = claimsData.claims.sub as string;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json();
    const action = body.action as string;

    if (action === "request") {
      const { error } = await admin.from("clinician_verifications").upsert({
        user_id: userId,
        status: "pending",
        method: "request",
        requested_at: new Date().toISOString(),
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true, status: "pending" }, 200);
    }

    if (action === "redeem") {
      const code = String(body.code || "").trim().toUpperCase();
      const { data: codes } = await admin
        .from("clinician_verification_codes")
        .select("id, code, used_at, expires_at");
      const check = redeemVerificationCode({
        code,
        codes: (codes || []).map((row: { code: string; used_at: string | null; expires_at: string }) => ({
          code: row.code,
          usedAt: row.used_at,
          expiresAt: row.expires_at,
        })),
      });
      if (!check.ok) return json({ error: check.reason }, 400);
      const match = (codes || []).find((row: { code: string }) => row.code === code);
      await admin
        .from("clinician_verification_codes")
        .update({ used_at: new Date().toISOString(), used_by: userId })
        .eq("id", match.id)
        .is("used_at", null);
      await grantClinician(admin, userId, userId, "invite_code");
      return json({ ok: true, status: "verified" }, 200);
    }

    if (action === "approve" || action === "reject" || action === "issue_code") {
      const { data: adminRole } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();
      if (!adminRole) return json({ error: "Admin only" }, 403);

      if (action === "issue_code") {
        const code = randomCode();
        const { error } = await admin.from("clinician_verification_codes").insert({
          code,
          created_by: userId,
        });
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true, code }, 200);
      }

      const targetId = String(body.userId || "");
      if (!targetId) return json({ error: "userId required" }, 400);
      if (action === "reject") {
        await admin.from("clinician_verifications").upsert({
          user_id: targetId,
          status: "rejected",
          method: "admin",
          verified_by: userId,
        });
        return json({ ok: true, status: "rejected" }, 200);
      }
      await grantClinician(admin, targetId, userId, "admin");
      return json({ ok: true, status: "verified" }, 200);
    }

    if (action === "status") {
      const { data } = await admin
        .from("clinician_verifications")
        .select("status, method, requested_at, verified_at")
        .eq("user_id", userId)
        .maybeSingle();
      return json({ ok: true, verification: data || null }, 200);
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

async function grantClinician(
  // deno-lint-ignore no-explicit-any
  admin: any,
  targetId: string,
  verifiedBy: string,
  method: string,
) {
  await admin.from("clinician_verifications").upsert({
    user_id: targetId,
    status: "verified",
    method,
    verified_at: new Date().toISOString(),
    verified_by: verifiedBy,
  });
  await admin.from("user_roles").upsert({ user_id: targetId, role: "clinician" }, { onConflict: "user_id,role" });
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
