import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ReportData {
  patient: {
    name: string;
    injuryType: string | null;
    injuryDate: string | null;
    primaryGoals: string[];
  };
  progress: {
    currentLevel: number;
    totalXp: number;
    currentStreak: number;
    longestStreak: number;
  };
  clinicalAssessments: Array<{
    type: string;
    score: number | null;
    date: string;
    severity: string | null;
    subscores: Record<string, number> | null;
    interpretation?: string | null;
    instrumentVersion?: string | null;
    redFlagCount?: number;
  }>;
  redFlags?: Array<{
    flagType: string;
    severity: string;
    instrument: string | null;
    message: string | null;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  sessionSummary: {
    totalSessions: number;
    totalMinutes: number;
    moduleBreakdown: Record<string, { sessions: number; minutes: number }>;
    weeklyAverage: number;
  };
  recentCheckins: Array<{
    date: string;
    mood: number | null;
    energy: number | null;
    sleep: number | null;
    symptoms: string[];
  }>;
  phoenixObservations: Array<{
    date: string;
    title: string;
    phase: number;
    moodTag: string | null;
    content: string;
  }>;
  trends: {
    moodTrend: 'improving' | 'stable' | 'declining' | 'insufficient_data';
    activityTrend: 'increasing' | 'stable' | 'decreasing' | 'insufficient_data';
    clinicalTrend: string;
  };
  appointmentSummaries?: Array<{
    title: string;
    periodDays: number;
    summaryMarkdown: string;
    reviewedAt: string | null;
    sharedAt: string | null;
    revokedAt: string | null;
    createdAt: string;
  }>;
  coldSessions?: Array<{
    tier: string;
    targetSeconds: number;
    actualSeconds: number;
    status: string;
    startedAt: string;
  }>;
  generatedAt: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get user from token
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch all relevant data
    const [profileRes, progressRes, assessmentsRes, sessionsRes, checkinsRes, journalRes, redFlagsRes, appointmentRes, coldRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("user_progress").select("*").eq("user_id", user.id).single(),
      supabase.from("clinical_assessments").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("session_logs").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("daily_checkins").select("*").eq("user_id", user.id).order("check_date", { ascending: false }).limit(30),
      supabase.from("user_journal_entries").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("clinical_red_flag_events").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("companion_appointment_summaries").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("companion_cold_sessions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);

    const profile = profileRes.data;
    const progress = progressRes.data;
    const assessments = assessmentsRes.data || [];
    const sessions = sessionsRes.data || [];
    const checkins = checkinsRes.data || [];
    const journal = journalRes.data || [];
    const redFlags = redFlagsRes.data || [];
    const appointmentSummaries = appointmentRes.data || [];
    const coldSessions = coldRes.data || [];

    // Calculate session summary
    const moduleBreakdown: Record<string, { sessions: number; minutes: number }> = {};
    let totalMinutes = 0;
    
    for (const session of sessions) {
      const moduleType = session.module_type;
      if (!moduleBreakdown[moduleType]) {
        moduleBreakdown[moduleType] = { sessions: 0, minutes: 0 };
      }
      moduleBreakdown[moduleType].sessions++;
      const minutes = (session.duration_seconds || 0) / 60;
      moduleBreakdown[moduleType].minutes += minutes;
      totalMinutes += minutes;
    }

    // Calculate weekly average
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const recentSessions = sessions.filter(s => new Date(s.created_at) >= oneWeekAgo);
    const weeklyAverage = recentSessions.length / Math.max(1, 1); // sessions per week

    // Calculate trends
    const moodTrend = calculateMoodTrend(checkins);
    const activityTrend = calculateActivityTrend(sessions);
    const clinicalTrend = calculateClinicalTrend(assessments);

    const report: ReportData = {
      patient: {
        name: profile?.display_name || user.email || "Patient",
        injuryType: profile?.injury_type || null,
        injuryDate: profile?.injury_date || null,
        primaryGoals: profile?.primary_goals || [],
      },
      progress: {
        currentLevel: progress?.current_level || 1,
        totalXp: progress?.total_xp || 0,
        currentStreak: progress?.current_streak || 0,
        longestStreak: progress?.longest_streak || 0,
      },
      clinicalAssessments: assessments.map(a => ({
        type: a.assessment_type,
        score: a.score,
        date: a.created_at,
        severity: a.severity,
        subscores: a.subscores as Record<string, number> | null,
        interpretation: a.interpretation ?? null,
        instrumentVersion: a.instrument_version ?? null,
        redFlagCount: Array.isArray(a.red_flags) ? a.red_flags.length : 0,
      })),
      redFlags: redFlags.map((f: any) => ({
        flagType: f.flag_type,
        severity: f.severity,
        instrument: f.instrument,
        message: f.message,
        createdAt: f.created_at,
        resolvedAt: f.resolved_at,
      })),
      sessionSummary: {
        totalSessions: sessions.length,
        totalMinutes: Math.round(totalMinutes),
        moduleBreakdown,
        weeklyAverage: Math.round(weeklyAverage * 10) / 10,
      },
      recentCheckins: checkins.slice(0, 14).map(c => ({
        date: c.check_date,
        mood: c.mood,
        energy: c.energy_level,
        sleep: c.sleep_quality,
        symptoms: (c.symptoms_today as string[]) || [],
      })),
      phoenixObservations: journal.map((j: any) => ({
        date: j.created_at,
        title: j.title,
        phase: j.phase,
        moodTag: j.mood_tag,
        content: j.content,
      })),
      trends: {
        moodTrend,
        activityTrend,
        clinicalTrend,
      },
      appointmentSummaries: appointmentSummaries.map((row: {
        title: string;
        period_days: number;
        summary_markdown: string;
        reviewed_at: string | null;
        shared_at: string | null;
        revoked_at: string | null;
        created_at: string;
      }) => ({
        title: row.title,
        periodDays: row.period_days,
        summaryMarkdown: row.summary_markdown,
        reviewedAt: row.reviewed_at,
        sharedAt: row.shared_at,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
      })),
      coldSessions: coldSessions.map((row: {
        tier: string;
        target_seconds: number;
        actual_seconds: number;
        status: string;
        started_at: string;
      }) => ({
        tier: row.tier,
        targetSeconds: row.target_seconds,
        actualSeconds: row.actual_seconds,
        status: row.status,
        startedAt: row.started_at,
      })),
      generatedAt: new Date().toISOString(),
    };

    // Generate HTML report
    const htmlReport = generateHTMLReport(report);

    return new Response(JSON.stringify({ 
      report,
      html: htmlReport,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error) {
    console.error("Export report error:", error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : "Unknown error" 
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function calculateMoodTrend(checkins: Array<{ mood: number | null }>): 'improving' | 'stable' | 'declining' | 'insufficient_data' {
  const moods = checkins.filter(c => c.mood !== null).map(c => c.mood!).slice(0, 14);
  if (moods.length < 3) return 'insufficient_data';
  
  const recentAvg = moods.slice(0, 5).reduce((a, b) => a + b, 0) / Math.min(5, moods.length);
  const olderAvg = moods.slice(5).reduce((a, b) => a + b, 0) / Math.max(1, moods.length - 5);
  
  const diff = recentAvg - olderAvg;
  if (diff > 0.5) return 'improving';
  if (diff < -0.5) return 'declining';
  return 'stable';
}

function calculateActivityTrend(sessions: Array<{ created_at: string }>): 'increasing' | 'stable' | 'decreasing' | 'insufficient_data' {
  if (sessions.length < 5) return 'insufficient_data';
  
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  
  const thisWeek = sessions.filter(s => new Date(s.created_at) >= oneWeekAgo).length;
  const lastWeek = sessions.filter(s => {
    const date = new Date(s.created_at);
    return date >= twoWeeksAgo && date < oneWeekAgo;
  }).length;
  
  if (thisWeek > lastWeek + 2) return 'increasing';
  if (thisWeek < lastWeek - 2) return 'decreasing';
  return 'stable';
}

function calculateClinicalTrend(assessments: Array<{ assessment_type: string; score: number | null; created_at: string }>): string {
  const byType: Record<string, number[]> = {};
  
  for (const a of assessments) {
    if (a.score === null) continue;
    if (!byType[a.assessment_type]) byType[a.assessment_type] = [];
    byType[a.assessment_type].push(a.score);
  }
  
  const trends: string[] = [];
  for (const [type, scores] of Object.entries(byType)) {
    if (scores.length < 2) continue;
    const diff = scores[0] - scores[scores.length - 1];
    // For most assessments, lower is better (PHQ-9, GAD-7)
    // For GOSE, higher is better
    if (type.toLowerCase().includes('gose')) {
      trends.push(`${type}: ${diff > 0 ? 'Improving' : diff < 0 ? 'Needs attention' : 'Stable'}`);
    } else {
      trends.push(`${type}: ${diff < 0 ? 'Improving' : diff > 0 ? 'Needs attention' : 'Stable'}`);
    }
  }
  
  return trends.length > 0 ? trends.join('; ') : 'Insufficient assessment data';
}

function generateHTMLReport(report: ReportData): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <title>Phoenix Recovery Clinical Report</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; background: #0f172a; color: #e2e8f0; }
    .header { text-align: center; border-bottom: 2px solid #f97316; padding-bottom: 20px; margin-bottom: 30px; }
    .header h1 { color: #f97316; margin: 0; }
    .header .subtitle { color: #94a3b8; }
    .section { margin-bottom: 30px; background: #1e293b; padding: 20px; border-radius: 12px; }
    .section h2 { color: #f97316; margin-top: 0; border-bottom: 1px solid #334155; padding-bottom: 10px; }
    .stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; }
    .stat { text-align: center; background: #0f172a; padding: 15px; border-radius: 8px; }
    .stat .value { font-size: 24px; font-weight: bold; color: #f97316; }
    .stat .label { font-size: 12px; color: #94a3b8; }
    .assessment-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #334155; }
    .trend-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; }
    .trend-improving { background: #22c55e20; color: #22c55e; }
    .trend-stable { background: #eab30820; color: #eab308; }
    .trend-declining { background: #ef444420; color: #ef4444; }
    .footer { text-align: center; color: #64748b; font-size: 12px; margin-top: 40px; }
    @media print { body { background: white; color: black; } .section { background: #f8fafc; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>🔥 Phoenix Recovery Report</h1>
    <p class="subtitle">Clinical Progress Summary</p>
    <p>Generated: ${new Date(report.generatedAt).toLocaleDateString()}</p>
  </div>

  <div class="section">
    <h2>Patient Information</h2>
    <p><strong>Name:</strong> ${report.patient.name}</p>
    <p><strong>Injury Type:</strong> ${report.patient.injuryType || 'Not specified'}</p>
    <p><strong>Primary Goals:</strong> ${report.patient.primaryGoals.join(', ') || 'Not specified'}</p>
  </div>

  <div class="section">
    <h2>Progress Overview</h2>
    <div class="stat-grid">
      <div class="stat">
        <div class="value">${report.progress.currentLevel}</div>
        <div class="label">Current Level</div>
      </div>
      <div class="stat">
        <div class="value">${report.progress.totalXp}</div>
        <div class="label">Total XP</div>
      </div>
      <div class="stat">
        <div class="value">${report.sessionSummary.totalSessions}</div>
        <div class="label">Practices logged</div>
      </div>
      <div class="stat">
        <div class="value">${report.sessionSummary.totalSessions}</div>
        <div class="label">Total Sessions</div>
      </div>
    </div>
  </div>

  <div class="section">
    <h2>Session Activity</h2>
    <p><strong>Total Time:</strong> ${report.sessionSummary.totalMinutes} minutes</p>
    <p><strong>Weekly Average:</strong> ${report.sessionSummary.weeklyAverage} sessions/week</p>
    <h3>By Module:</h3>
    ${Object.entries(report.sessionSummary.moduleBreakdown).map(([mod, stats]) => `
      <div class="assessment-row">
        <span>${mod}</span>
        <span>${stats.sessions} sessions (${Math.round(stats.minutes)} min)</span>
      </div>
    `).join('')}
  </div>

  <div class="section">
    <h2>Clinical Assessments</h2>
    ${report.clinicalAssessments.length > 0 ? report.clinicalAssessments.slice(0, 10).map(a => `
      <div class="assessment-row">
        <span><strong>${a.type}</strong>${a.instrumentVersion ? ` <span style="color:#64748b; font-size:11px;">v${a.instrumentVersion}</span>` : ''}</span>
        <span>Score: ${a.score}${a.severity ? ` (${a.severity})` : ''}${a.redFlagCount ? ` · <span style="color:#f87171;">${a.redFlagCount} flag${a.redFlagCount === 1 ? '' : 's'}</span>` : ''}</span>
        <span>${new Date(a.date).toLocaleDateString()}</span>
      </div>
      ${a.interpretation ? `<p style="font-size:12px; color:#94a3b8; margin:2px 0 8px 0; padding-left:8px; border-left:2px solid #334155;">${escapeHtml(a.interpretation)}</p>` : ''}
    `).join('') : '<p>No clinical assessments recorded</p>'}
  </div>

  ${(report.redFlags && report.redFlags.length > 0) ? `
  <div class="section" style="border:1px solid #f43f5e80;">
    <h2 style="color:#fb7185;">⚠ Safety Flags</h2>
    <p style="color:#94a3b8; font-size:12px; margin-top:-6px;">Automatically generated from validated screening responses. Each flag should be reviewed clinically.</p>
    ${report.redFlags.map(f => `
      <div style="background:#1e0a0e; padding:12px; border-radius:8px; margin-bottom:8px; border-left:3px solid #f43f5e;">
        <div style="display:flex; justify-content:space-between; font-size:12px; color:#94a3b8;">
          <span><strong style="color:#fb7185;">${escapeHtml(f.flagType)}</strong> · ${escapeHtml(f.severity)}${f.instrument ? ` · ${escapeHtml(f.instrument)}` : ''}</span>
          <span>${new Date(f.createdAt).toLocaleDateString()}${f.resolvedAt ? ' · resolved' : ''}</span>
        </div>
        ${f.message ? `<div style="font-size:13px; margin-top:4px;">${escapeHtml(f.message)}</div>` : ''}
      </div>
    `).join('')}
  </div>` : ''}

  <div class="section">
    <h2>Recent Daily Check-ins (last 14)</h2>
    ${report.recentCheckins.length > 0 ? `
      <table style="width:100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="border-bottom: 1px solid #334155; color:#94a3b8;">
            <th style="text-align:left; padding:6px;">Date</th>
            <th style="text-align:left; padding:6px;">Mood</th>
            <th style="text-align:left; padding:6px;">Energy</th>
            <th style="text-align:left; padding:6px;">Sleep</th>
            <th style="text-align:left; padding:6px;">Symptoms</th>
          </tr>
        </thead>
        <tbody>
          ${report.recentCheckins.map(c => `
            <tr style="border-bottom: 1px solid #1e293b;">
              <td style="padding:6px;">${new Date(c.date).toLocaleDateString()}</td>
              <td style="padding:6px;">${c.mood ?? '—'}</td>
              <td style="padding:6px;">${c.energy ?? '—'}</td>
              <td style="padding:6px;">${c.sleep ?? '—'}</td>
              <td style="padding:6px;">${(c.symptoms || []).join(', ') || '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : '<p>No recent check-ins recorded</p>'}
  </div>

  <div class="section">
    <h2>Phoenix Observations (Patient Journal)</h2>
    <p style="color:#94a3b8; font-size:12px; margin-top:-6px;">First-person reflections recorded by the patient. Provided for clinical context only.</p>
    ${report.phoenixObservations.length > 0 ? report.phoenixObservations.map(o => `
      <div style="background:#0f172a; padding:14px; border-radius:8px; margin-bottom:10px; border-left:3px solid #f97316;">
        <div style="display:flex; justify-content:space-between; font-size:12px; color:#94a3b8; margin-bottom:6px;">
          <span><strong style="color:#e2e8f0;">${escapeHtml(o.title)}</strong> · Phase ${o.phase}${o.moodTag ? ` · ${escapeHtml(o.moodTag)}` : ''}</span>
          <span>${new Date(o.date).toLocaleDateString()}</span>
        </div>
        <div style="white-space:pre-wrap; font-size:13px; line-height:1.5;">${escapeHtml(o.content)}</div>
      </div>
    `).join('') : '<p>No journal observations recorded</p>'}
  </div>

  <div class="section">
    <h2>Appointment notes</h2>
    <p style="color:#94a3b8; font-size:12px; margin-top:-6px;">Personal recovery notes prepared by the user from lived-experience tracking — not a clinical diagnosis or medical record.</p>
    ${(report.appointmentSummaries && report.appointmentSummaries.length > 0) ? report.appointmentSummaries.map(item => `
      <div style="background:#0f172a; padding:14px; border-radius:8px; margin-bottom:10px; border-left:3px solid #f97316;">
        <div style="display:flex; justify-content:space-between; font-size:12px; color:#94a3b8; margin-bottom:6px;">
          <span><strong style="color:#e2e8f0;">${escapeHtml(item.title)}</strong> · last ${item.periodDays} days</span>
          <span>${new Date(item.createdAt).toLocaleDateString()}</span>
        </div>
        <div style="white-space:pre-wrap; font-size:13px; line-height:1.5;">${escapeHtml(item.summaryMarkdown)}</div>
      </div>
    `).join('') : '<p>No appointment notes saved</p>'}
  </div>

  <div class="section">
    <h2>Ice bath session records</h2>
    <p style="color:#94a3b8; font-size:12px; margin-top:-6px;">Lived-experience session notes from the Ice Bath companion — not medical clearance or a clinical record.</p>
    ${(report.coldSessions && report.coldSessions.length > 0) ? report.coldSessions.map(item => `
      <div style="background:#0f172a; padding:14px; border-radius:8px; margin-bottom:10px; border-left:3px solid #38bdf8;">
        <div style="display:flex; justify-content:space-between; font-size:12px; color:#94a3b8; margin-bottom:6px;">
          <span><strong style="color:#e2e8f0;">${escapeHtml(item.tier)}</strong> · ${item.actualSeconds}s of ${item.targetSeconds}s · ${escapeHtml(item.status)}</span>
          <span>${new Date(item.startedAt).toLocaleDateString()}</span>
        </div>
      </div>
    `).join('') : '<p>No ice bath session records saved</p>'}
  </div>

  <div class="section">
    <h2>Trends Analysis</h2>
    <p>
      <strong>Mood:</strong> 
      <span class="trend-badge trend-${report.trends.moodTrend === 'improving' ? 'improving' : report.trends.moodTrend === 'declining' ? 'declining' : 'stable'}">
        ${report.trends.moodTrend.replace('_', ' ')}
      </span>
    </p>
    <p>
      <strong>Activity:</strong> 
      <span class="trend-badge trend-${report.trends.activityTrend === 'increasing' ? 'improving' : report.trends.activityTrend === 'decreasing' ? 'declining' : 'stable'}">
        ${report.trends.activityTrend.replace('_', ' ')}
      </span>
    </p>
    <p><strong>Clinical:</strong> ${report.trends.clinicalTrend}</p>
  </div>

  <div class="footer">
    <p>This report is generated from Phoenix Recovery app data.</p>
    <p>Not a substitute for professional medical evaluation.</p>
  </div>
</body>
</html>
  `;
}

function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
