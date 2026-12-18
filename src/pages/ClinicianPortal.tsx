import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, Stethoscope, Users, Bell, Shield, ChevronRight, Loader2, ShieldOff } from "lucide-react";
import { useUserRoles, useClinicianCaseload, useClinicianAlerts } from "@/hooks/use-clinician";
import { PatientDetailView } from "@/components/clinical/PatientDetailView";
import ClinicalDisclaimer from "@/components/clinical/ClinicalDisclaimer";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

type Verification = { status: "pending" | "verified" | "rejected"; method?: string | null } | null;

export default function ClinicianPortal() {
  const { user } = useAuth();
  const { isClinician, isAdmin, loading: rolesLoading } = useUserRoles();
  const { patients, loading: caseloadLoading, acceptInvite, refresh } = useClinicianCaseload();
  const { alerts, acknowledge } = useClinicianAlerts();
  const [selected, setSelected] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<Verification>(null);
  const [pending, setPending] = useState<Array<{ user_id: string; requested_at: string }>>([]);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);

  const loadVerification = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("clinician_verifications")
      .select("status, method")
      .eq("user_id", user.id)
      .maybeSingle();
    setVerification((data as Verification) || null);
    if (isAdmin) {
      const { data: rows } = await supabase
        .from("clinician_verifications")
        .select("user_id, requested_at")
        .eq("status", "pending");
      setPending(rows || []);
    }
  };

  useEffect(() => {
    loadVerification();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAdmin]);

  const invokeAccess = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("clinician-access", { body });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  };

  const requestAccess = async () => {
    setBusy(true);
    try {
      await invokeAccess({ action: "request" });
      toast.success("Request sent", { description: "Your clinician access stays pending until an admin approves it." });
      await loadVerification();
    } catch (err) {
      toast.error("Could not request access", { description: err instanceof Error ? err.message : "Unknown error" });
    } finally {
      setBusy(false);
    }
  };

  const redeemCode = async () => {
    setBusy(true);
    try {
      await invokeAccess({ action: "redeem", code: verifyCode });
      toast.success("Clinician access verified");
      window.location.reload();
    } catch (err) {
      toast.error("Could not verify code", { description: err instanceof Error ? err.message : "Unknown error" });
    } finally {
      setBusy(false);
    }
  };

  const approve = async (userId: string) => {
    try {
      await invokeAccess({ action: "approve", userId });
      toast.success("Clinician approved");
      await loadVerification();
    } catch (err) {
      toast.error("Could not approve", { description: err instanceof Error ? err.message : "Unknown error" });
    }
  };

  const issueCode = async () => {
    try {
      const data = await invokeAccess({ action: "issue_code" });
      setIssuedCode(data.code);
    } catch (err) {
      toast.error("Could not issue code", { description: err instanceof Error ? err.message : "Unknown error" });
    }
  };

  const handleAccept = async () => {
    setAccepting(true);
    const { error } = await acceptInvite(code);
    setAccepting(false);
    if (error) toast.error("Could not accept invite", { description: error.message });
    else { toast.success("Patient linked to your caseload"); setCode(""); }
  };

  const selectedPatient = patients.find((p) => p.patient_id === selected);
  const verified = verification?.status === "verified" && isClinician;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-background/80">
      <Helmet>
        <title>Clinician Portal | What a Journey</title>
        <meta name="description" content="Hospital-grade clinician portal: patient roster, alerts, validated assessment trends, FHIR exports." />
      </Helmet>

      <div className="container mx-auto max-w-5xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/dashboard"><ArrowLeft className="h-4 w-4 mr-2" />Back</Link>
          </Button>
          <div className="flex items-center gap-2 text-amber-400">
            <Stethoscope className="h-5 w-5" />
            <h1 className="text-lg font-semibold">Clinician Portal</h1>
          </div>
        </div>

        <ClinicalDisclaimer type="info" title="Verified clinical access">
          Visualisation and decision-support only. Not a substitute for clinical judgement. All access is audit-logged. Patients control their own consent and may revoke access at any time. Crisis alerts are not monitored 24/7.
        </ClinicalDisclaimer>

        {isAdmin && (
          <Card className="bg-card/40 border-border/40">
            <CardHeader>
              <CardTitle className="text-base">Admin verification</CardTitle>
              <CardDescription>Approve pending clinicians or issue a single-use verification code.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button onClick={issueCode} variant="outline">Issue verification code</Button>
              {issuedCode && <p className="font-mono text-sm">{issuedCode}</p>}
              {pending.length === 0 ? (
                <p className="text-xs text-muted-foreground">No pending requests.</p>
              ) : pending.map((row) => (
                <div key={row.user_id} className="flex items-center justify-between text-sm">
                  <span className="font-mono">{row.user_id.slice(0, 8)}</span>
                  <Button size="sm" onClick={() => approve(row.user_id)}>Approve</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {rolesLoading ? (
          <div className="text-sm text-muted-foreground py-12 text-center">Loading…</div>
        ) : !verified ? (
          <Card className="bg-card/40 border-border/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><ShieldOff className="h-4 w-4" />Clinician access required</CardTitle>
              <CardDescription>
                This portal is for licensed clinicians, OTs, SLPs, neuropsychologists and rehab professionals.
                Access stays pending until an admin approves it or you enter a single-use verification code.
                You cannot grant yourself the clinician role.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {verification?.status === "pending" ? (
                <p className="text-sm text-amber-200">Your request is pending review.</p>
              ) : (
                <Button onClick={requestAccess} disabled={busy} className="w-full">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Request clinician access"}
                </Button>
              )}
              <Input value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} placeholder="Verification code" className="font-mono uppercase" />
              <Button onClick={redeemCode} disabled={busy || verifyCode.length < 8} variant="outline" className="w-full">
                Verify with code
              </Button>
            </CardContent>
          </Card>
        ) : selected && selectedPatient ? (
          <PatientDetailView
            patientId={selectedPatient.patient_id}
            displayName={selectedPatient.display_name}
            consentScope={selectedPatient.consent_scope}
            onBack={() => { setSelected(null); refresh(); }}
          />
        ) : (
          <Tabs defaultValue="caseload" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="caseload"><Users className="h-3 w-3 mr-1" />Caseload</TabsTrigger>
              <TabsTrigger value="alerts"><Bell className="h-3 w-3 mr-1" />Alerts {alerts.filter((a) => !a.acknowledged_at).length > 0 && <Badge variant="destructive" className="ml-2">{alerts.filter((a) => !a.acknowledged_at).length}</Badge>}</TabsTrigger>
              <TabsTrigger value="invite"><Shield className="h-3 w-3 mr-1" />Accept invite</TabsTrigger>
            </TabsList>

            <TabsContent value="caseload" className="space-y-2 mt-4">
              {caseloadLoading ? (
                <div className="text-xs text-muted-foreground">Loading…</div>
              ) : patients.length === 0 ? (
                <Card className="bg-card/40 border-border/40">
                  <CardContent className="py-6 text-center text-sm text-muted-foreground">
                    No patients yet. Ask a patient to share their invite code from Settings → Share with clinician.
                  </CardContent>
                </Card>
              ) : (
                patients.map((p) => (
                  <button key={p.link_id} onClick={() => setSelected(p.patient_id)} className="w-full text-left">
                    <Card className="bg-card/40 backdrop-blur border-border/40 hover:border-amber-400/50 transition">
                      <CardContent className="py-3 flex items-center justify-between">
                        <div>
                          <div className="font-medium text-sm">{p.display_name || "Anonymous patient"}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">#{p.patient_id.slice(0, 8)} · linked {p.accepted_at ? format(new Date(p.accepted_at), "MMM d, yyyy") : "—"}</div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </CardContent>
                    </Card>
                  </button>
                ))
              )}
            </TabsContent>

            <TabsContent value="alerts" className="space-y-2 mt-4">
              <p className="text-xs text-muted-foreground">Alerts are not monitored 24/7. If someone is in immediate danger, call 000.</p>
              {alerts.length === 0 ? (
                <Card className="bg-card/40 border-border/40">
                  <CardContent className="py-6 text-center text-sm text-muted-foreground">No alerts.</CardContent>
                </Card>
              ) : (
                alerts.map((a) => (
                  <Card key={a.id} className={`border-border/40 ${a.acknowledged_at ? "bg-card/20 opacity-70" : "bg-card/40"}`}>
                    <CardContent className="py-3 flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Badge variant={a.severity === "critical" ? "destructive" : "outline"} className="text-[10px]">{a.severity}</Badge>
                          <span className="text-sm font-medium">{a.title}</span>
                        </div>
                        {a.message && <p className="text-xs text-muted-foreground mt-1">{a.message}</p>}
                        <div className="text-[11px] text-muted-foreground mt-1">{format(new Date(a.created_at), "MMM d, yyyy HH:mm")}</div>
                      </div>
                      {!a.acknowledged_at && (
                        <Button variant="ghost" size="sm" onClick={() => acknowledge(a.id)}>Ack</Button>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="invite" className="mt-4">
              <Card className="bg-card/40 border-border/40">
                <CardHeader>
                  <CardTitle className="text-base">Accept patient invite</CardTitle>
                  <CardDescription>Enter the 8-character code your patient shared.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-EFGH" className="font-mono uppercase tracking-wider" />
                  <Button onClick={handleAccept} disabled={accepting || code.length < 8} className="w-full">
                    {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Link patient to caseload"}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
