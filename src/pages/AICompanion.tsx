import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Home, Send, Flame, Volume2, VolumeX, VolumeOff, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import ReactMarkdown from "react-markdown";
import SEOHead from "@/components/seo/SEOHead";
import { CrisisSupport } from "@/components/ui/crisis-support";
import { COMPANION_PRIVACY_NOTICE, MEDICAL_DISCLAIMER } from "@/lib/companion/privacy";
import { FOGGY_QUICK_REPLIES, isLowLoad } from "@/lib/companion/fog";
import { openingReply } from "@/lib/companion/session";
import { chunkReplyForStream, launchpadStarters } from "@/lib/companion/actions";
import type { CheckInRecord, ClinicianLink, CompanionActionCard, CrisisContact, FogState, MemoryItem } from "@/lib/companion/types";
import { CompanionLaunchpad } from "@/components/companion/CompanionLaunchpad";
import { CompanionActionCards, PhoenixThinking, SuggestedReplyChips } from "@/components/companion/CompanionActionCards";
import { CRISIS_CONTACTS } from "@/lib/companion/types";
import { GuidedSessionsPanel } from "@/components/companion/GuidedSessionsPanel";
import { RemindersPanel } from "@/components/companion/RemindersPanel";
import { AppointmentSummaryPanel } from "@/components/companion/AppointmentSummaryPanel";
import { AudienceToggle, CarerModePanel } from "@/components/companion/CarerModePanel";
import { IceBathPanel } from "@/components/companion/IceBathPanel";
import {
  readColdClearance,
  type ColdClearanceRecord,
} from "@/lib/companion/coldClearance";
import {
  sessionFromRow,
  sessionToRow,
  type ColdSessionRecord,
} from "@/lib/companion/iceBath";
import {
  ICE_BATH_STORAGE_KEY,
  parseColdSessions,
  serializeColdSessions,
} from "@/lib/companion/iceBathStore";
import {
  appointmentDownloadName,
  compileAppointmentSummary,
  confirmAppointmentReview,
  editAppointmentSummary,
  removeNoteFromDraft,
  renderAppointmentMarkdown,
  revokeAppointmentSummary,
  shareAppointmentSummary,
  summaryToPlainText,
  updateDraftNote,
  type AppointmentPeriodDays,
  type AppointmentSummary,
  type AppointmentSummaryDraft,
} from "@/lib/companion/appointmentSummary";
import {
  APPOINTMENT_SUMMARY_STORAGE_KEY,
  appointmentSummaryFromRow,
  appointmentSummaryToRow,
  parseAppointmentSummaries,
  serializeAppointmentSummaries,
} from "@/lib/companion/appointmentSummaryStore";
import {
  CARER_MODE_STORAGE_KEY,
  carerGuideReply,
  carerOpeningReply,
  parseAudience,
  type CarerGuide,
  type CompanionAudience,
} from "@/lib/companion/carerMode";
import {
  currentStepView,
  whereWasIForSession,
  type GuidedSessionAction,
  type GuidedSessionState,
  type GuidedSessionType,
  type GuidedStepView,
} from "@/lib/companion/guidedSessions";
import {
  GUIDED_SESSION_STORAGE_KEY,
  parseSession,
  serializeSession,
} from "@/lib/companion/guidedSessionStore";
import { runCompanionTurn } from "@/lib/companion/engine";
import {
  completeReminder,
  defaultReminders,
  dismissForToday,
  dropMemoryFollowUp,
  isValidTimeOfDay,
  listDueReminders,
  markTriggered,
  optOutAllReminders,
  pendingTodayCard,
  pickSingleDueCard,
  recordDelivery,
  toggleReminderOptIn,
  type CompanionReminder,
  type DueReminder,
  type ReminderChannel,
  type ReminderDelivery,
} from "@/lib/companion/reminders";
import {
  REMINDER_STORAGE_KEY,
  deliveryFromRow,
  deliveryToRow,
  emptyReminderState,
  parseReminderState,
  reminderFromRow,
  reminderToRow,
  serializeReminderState,
  type ReminderStoreState,
} from "@/lib/companion/reminderStore";

type Msg = {
  role: "user" | "assistant";
  content: string;
  suggestedReplies?: string[];
  actionCards?: CompanionActionCard[];
};

const GUEST_MEMORY_KEY = "phoenix_companion_guest_memory";

const COMPANION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/phoenix-companion`;

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const FOG_OPTIONS: { id: FogState; label: string }[] = [
  { id: "good", label: "Good" },
  { id: "okay", label: "Okay" },
  { id: "foggy", label: "Foggy" },
  { id: "wiped", label: "Wiped" },
];

const AICompanion = () => {
  const { user, isGuest } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voicePreview, setVoicePreview] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [autoRead, setAutoRead] = useState(false);
  const [pastMessages, setPastMessages] = useState<Msg[]>([]);
  const [pastChatsOpen, setPastChatsOpen] = useState(false);
  const [fogState, setFogState] = useState<FogState | null>(null);
  const [checkInDone, setCheckInDone] = useState(false);
  const [note, setNote] = useState("");
  const [recap, setRecap] = useState<string | null>(null);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [showMemory, setShowMemory] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [crisisActive, setCrisisActive] = useState(false);
  const [crisisContacts, setCrisisContacts] = useState<CrisisContact[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [guidedSession, setGuidedSession] = useState<GuidedSessionState | null>(null);
  const [guidedStep, setGuidedStep] = useState<GuidedStepView | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [takeawayDraft, setTakeawayDraft] = useState("");
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderState, setReminderState] = useState<ReminderStoreState>(emptyReminderState());
  const [dueCard, setDueCard] = useState<DueReminder | null>(null);
  const [audience, setAudience] = useState<CompanionAudience>(() =>
    parseAudience(typeof localStorage === "undefined" ? null : localStorage.getItem(CARER_MODE_STORAGE_KEY)),
  );
  const [carerMessages, setCarerMessages] = useState<Msg[]>([]);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [appointmentDraft, setAppointmentDraft] = useState<AppointmentSummaryDraft | null>(null);
  const [appointmentSummary, setAppointmentSummary] = useState<AppointmentSummary | null>(null);
  const [appointmentMarkdown, setAppointmentMarkdown] = useState("");
  const [appointmentQuestions, setAppointmentQuestions] = useState("");
  const [appointmentReviewed, setAppointmentReviewed] = useState(false);
  const [appointmentStatus, setAppointmentStatus] = useState<string | null>(null);
  const [checkInHistory, setCheckInHistory] = useState<CheckInRecord[]>([]);
  const [linkedClinician, setLinkedClinician] = useState<ClinicianLink | null>(null);
  const [savedTakeaway, setSavedTakeaway] = useState<string | null>(null);
  const [iceBathOpen, setIceBathOpen] = useState(false);
  const [coldClearance, setColdClearance] = useState<ColdClearanceRecord | null>(null);
  const [coldSessions, setColdSessions] = useState<ColdSessionRecord[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const checkInRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void; abort: () => void } | null>(null);
  const lastReadIdxRef = useRef<number>(-1);
  const pendingVoiceSendRef = useRef<string | null>(null);

  const stripMarkdown = (md: string) =>
    md.replace(/[#*_~`>[\]()!-]/g, "").replace(/\n+/g, ". ").trim();

  const speakText = (text: string, idx: number) => {
    window.speechSynthesis.cancel();
    const clean = stripMarkdown(text);
    if (!clean) return;
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 0.9;
    utterance.pitch = 0.95;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(
      (v) => v.name.includes("Samantha") || v.name.includes("Karen") || v.name.includes("Daniel") || v.name.includes("Google UK English"),
    );
    if (preferred) utterance.voice = preferred;
    utterance.onstart = () => setSpeakingIdx(idx);
    utterance.onend = () => setSpeakingIdx(null);
    utterance.onerror = () => setSpeakingIdx(null);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setSpeakingIdx(null);
  };

  useEffect(() => {
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }
    setSpeechSupported(true);
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-AU";
    recognition.onresult = (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      setInput(transcript);
      setVoicePreview(transcript);
    };
    recognition.onerror = (event: { error: string }) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        toast({ title: "Microphone blocked", description: "Please allow microphone access in your browser settings.", variant: "destructive" });
      }
    };
    recognition.onend = () => {
      setIsListening(false);
      setVoicePreview((current) => {
        const spoken = current.trim();
        if (spoken) pendingVoiceSendRef.current = spoken;
        return spoken;
      });
    };
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, [toast]);

  useEffect(() => {
    if (!user) {
      restoreLocalCheckIn();
      setCheckInHistory(loadLocalCheckInHistory());
      setMemory(loadGuestMemory());
      const local = parseSession(localStorage.getItem(GUIDED_SESSION_STORAGE_KEY));
      if (local) applySession(local);
      const localReminders = ensureReminderDefaults(
        parseReminderState(localStorage.getItem(REMINDER_STORAGE_KEY)),
        "guest",
      );
      setReminderState(localReminders);
      localStorage.setItem(REMINDER_STORAGE_KEY, serializeReminderState(localReminders));
      const localSummaries = parseAppointmentSummaries(localStorage.getItem(APPOINTMENT_SUMMARY_STORAGE_KEY));
      if (localSummaries[0]) applyAppointmentSummary(localSummaries[0]);
      setColdClearance(readColdClearance(localStorage));
      setColdSessions(parseColdSessions(localStorage.getItem(ICE_BATH_STORAGE_KEY)));
      setHistoryLoaded(true);
      return;
    }
    const load = async () => {
      const { data } = await supabase
        .from("ai_companion_logs")
        .select("role, content, context_snapshot")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(40);
      if (data && data.length > 0) {
        setPastMessages(
          data
            .filter((d) => !(d.context_snapshot as { carerMode?: boolean } | null)?.carerMode)
            .map((d) => ({ role: d.role as "user" | "assistant", content: d.content })),
        );
      }

      const today = new Date().toISOString().slice(0, 10);
      const { data: checkin } = await supabase
        .from("companion_checkins")
        .select("fog_state, note, check_date")
        .eq("user_id", user.id)
        .eq("check_date", today)
        .maybeSingle();
      if (checkin?.fog_state) {
        setFogState(checkin.fog_state as FogState);
        setCheckInDone(true);
      } else {
        restoreLocalCheckIn();
      }

      const { data: mem } = await supabase
        .from("companion_memory")
        .select("id, kind, content, created_at")
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });
      if (mem) {
        const items = mem.map((row) => ({
          id: row.id,
          kind: row.kind as MemoryItem["kind"],
          content: row.content,
          createdAt: row.created_at,
        }));
        setMemory(items.filter((item) => item.kind !== "recap"));
        const lastRecap = [...items].reverse().find((item) => item.kind === "recap");
        if (lastRecap) setRecap(lastRecap.content);
      }

      const loadedSession = await loadGuidedSession(user.id);
      if (loadedSession) {
        applySession(loadedSession);
        if (loadedSession.savedTakeaway) setSavedTakeaway(loadedSession.savedTakeaway);
      }
      const loadedReminders = await loadReminders(user.id);
      setReminderState(loadedReminders);
      localStorage.setItem(REMINDER_STORAGE_KEY, serializeReminderState(loadedReminders));
      await loadAppointmentSources(user.id);
      setColdClearance(readColdClearance(localStorage));
      await loadColdSessions(user.id);
      setHistoryLoaded(true);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (isListening || isLoading) return;
    const spoken = pendingVoiceSendRef.current;
    if (!spoken) return;
    pendingVoiceSendRef.current = null;
    setVoicePreview("");
    void sendMessage(spoken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isListening, isLoading]);

  useEffect(() => {
    if (!historyLoaded || !checkInDone) return;
    const ctx = searchParams.get("context");
    if (ctx && messages.length === 0) {
      setInput(ctx);
      setTimeout(() => sendMessage(ctx), 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, checkInDone]);

  useEffect(() => {
    if (!historyLoaded || !checkInDone || audience === "carer") return;
    setMessages((prev) =>
      prev.length === 0 ? [{ role: "assistant", content: openingReply(fogState, recap) }] : prev,
    );
  }, [historyLoaded, checkInDone, audience, fogState, recap]);

  useEffect(() => {
    if (!historyLoaded) return;
    const wantsSessions =
      searchParams.get("sessions") === "1" ||
      searchParams.get("sessions") === "open" ||
      searchParams.get("tool") === "guided";
    if (!wantsSessions) return;
    setAudience("survivor");
    localStorage.setItem(CARER_MODE_STORAGE_KEY, "survivor");
    setMoreOpen(false);
    setRemindersOpen(false);
    setAppointmentOpen(false);
    setIceBathOpen(false);
    setPickerOpen(true);
  }, [historyLoaded, searchParams]);

  useEffect(() => {
    if (!autoRead || isLoading) return;
    const current = audience === "carer" ? carerMessages : messages;
    const lastIdx = current.length - 1;
    const lastMsg = current[lastIdx];
    if (lastMsg?.role === "assistant" && lastIdx > lastReadIdxRef.current) {
      lastReadIdxRef.current = lastIdx;
      speakText(lastMsg.content, lastIdx);
    }
  }, [messages, carerMessages, audience, isLoading, autoRead]);

  useEffect(() => {
    if (guidedStep) return;
    if (audience === "carer") return;
    chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, audience, crisisActive, guidedStep]);

  const restoreLocalCheckIn = () => {
    try {
      const raw = localStorage.getItem("phoenix_companion_checkin");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { date?: string; fogState?: FogState | null };
      const today = new Date().toISOString().slice(0, 10);
      if (parsed.date === today) {
        setFogState(parsed.fogState ?? null);
        setCheckInDone(true);
      }
    } catch {
      /* ignore bad local cache */
    }
  };

  const saveCheckIn = async (state: FogState | null) => {
    setFogState(state);
    setCheckInDone(true);
    localStorage.setItem(
      "phoenix_companion_checkin",
      JSON.stringify({ date: new Date().toISOString().slice(0, 10), fogState: state }),
    );
    if (state) {
      const nextHistory = upsertLocalCheckInHistory({
        date: new Date().toISOString().slice(0, 10),
        fogState: state,
        note: note.trim() || null,
      });
      setCheckInHistory(nextHistory);
    }
    if (state) {
      setMessages((prev) =>
        prev.length === 0 ? [{ role: "assistant", content: openingReply(state, recap) }] : prev,
      );
    } else if (recap && messages.length === 0) {
      setMessages([{ role: "assistant", content: openingReply("okay", recap) }]);
    }
    if (!user || !state) return;
    const today = new Date().toISOString().slice(0, 10);
    await supabase.from("companion_checkins").upsert(
      {
        user_id: user.id,
        check_date: today,
        fog_state: state,
        note: note.trim() || null,
      },
      { onConflict: "user_id,check_date" },
    );
  };

  const refreshMemory = async () => {
    if (!user) return;
    const { data: mem } = await supabase
      .from("companion_memory")
      .select("id, kind, content, created_at")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .neq("kind", "recap")
      .order("created_at", { ascending: true });
    if (mem) {
      setMemory(
        mem.map((row) => ({
          id: row.id,
          kind: row.kind as MemoryItem["kind"],
          content: row.content,
          createdAt: row.created_at,
        })),
      );
    }
  };

  const applySession = (session: GuidedSessionState | null) => {
    setGuidedSession(session);
    const showCard = Boolean(
      session &&
        (session.status === "active" ||
          session.status === "paused" ||
          (session.status === "completed" && session.takeawayOffered)),
    );
    setGuidedStep(showCard && session ? currentStepView(session) : null);
    if (session?.pendingTakeaway && !takeawayDraft) setTakeawayDraft(session.pendingTakeaway);
    if (!showCard) {
      setPickerOpen(false);
      setTakeawayDraft("");
    }
  };

  const persistLocalSession = (session: GuidedSessionState | null) => {
    if (!session || ["dropped"].includes(session.status)) {
      localStorage.removeItem(GUIDED_SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(GUIDED_SESSION_STORAGE_KEY, serializeSession(session));
  };

  const loadGuidedSession = async (userId: string): Promise<GuidedSessionState | null> => {
    try {
      const { data, error } = await supabase
        .from("companion_guided_sessions")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (!error && data) {
        return {
          id: data.id,
          sessionType: data.session_type as GuidedSessionState["sessionType"],
          status: data.status as GuidedSessionState["status"],
          stepIndex: data.step_index,
          totalSteps: data.total_steps,
          fogState: (data.fog_state as FogState | null) ?? null,
          lowLoad: data.low_load,
          responses: Array.isArray(data.responses)
            ? (data.responses as unknown as GuidedSessionState["responses"])
            : [],
          pendingTakeaway: data.pending_takeaway,
          savedTakeaway: data.saved_takeaway,
          takeawayOffered: data.takeaway_offered,
          updatedAt: data.updated_at,
        };
      }
    } catch {
      /* migration may not be applied yet */
    }
    return parseSession(localStorage.getItem(GUIDED_SESSION_STORAGE_KEY));
  };

  const persistReminderState = async (next: ReminderStoreState) => {
    setReminderState(next);
    localStorage.setItem(REMINDER_STORAGE_KEY, serializeReminderState(next));
    if (!user) return;
    try {
      if (next.reminders.length > 0) {
        await supabase.from("companion_reminders").upsert(next.reminders.map((item) => reminderToRow(item)));
      }
      if (next.deliveries.length > 0) {
        await supabase
          .from("companion_reminder_deliveries")
          .upsert(next.deliveries.map((item) => deliveryToRow(item)));
      }
    } catch {
      /* local fallback already saved */
    }
  };

  const loadReminders = async (userId: string): Promise<ReminderStoreState> => {
    const local = parseReminderState(localStorage.getItem(REMINDER_STORAGE_KEY));
    try {
      const [{ data: reminderRows, error: reminderError }, { data: deliveryRows }] = await Promise.all([
        supabase.from("companion_reminders").select("*").eq("user_id", userId),
        supabase
          .from("companion_reminder_deliveries")
          .select("*")
          .eq("user_id", userId)
          .order("delivered_at", { ascending: true }),
      ]);
      if (!reminderError && reminderRows) {
        const reminders = reminderRows
          .map((row) => reminderFromRow(row as Record<string, unknown>))
          .filter((row): row is CompanionReminder => Boolean(row));
        const deliveries = (deliveryRows || [])
          .map((row) => deliveryFromRow(row as Record<string, unknown>))
          .filter((row): row is ReminderDelivery => Boolean(row));
        return ensureReminderDefaults(
          {
            reminders,
            deliveries,
            droppedMemoryIds: local.droppedMemoryIds,
            lastFollowUpAt: local.lastFollowUpAt,
          },
          userId,
        );
      }
    } catch {
      /* migration may not be applied yet */
    }
    return ensureReminderDefaults(local, userId);
  };

  const loadColdSessions = async (userId: string) => {
    const local = parseColdSessions(localStorage.getItem(ICE_BATH_STORAGE_KEY));
    try {
      const { data, error } = await supabase
        .from("companion_cold_sessions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (!error && data) {
        const rows = data
          .map((row) => sessionFromRow(row as Record<string, unknown>))
          .filter((row): row is ColdSessionRecord => Boolean(row));
        setColdSessions(rows);
        localStorage.setItem(ICE_BATH_STORAGE_KEY, serializeColdSessions(rows));
        return;
      }
    } catch {
      /* migration may not be applied yet */
    }
    setColdSessions(local);
  };

  const persistColdSession = async (session: ColdSessionRecord) => {
    setColdSessions((prev) => {
      const next = [...prev.filter((item) => item.id !== session.id), session];
      localStorage.setItem(ICE_BATH_STORAGE_KEY, serializeColdSessions(next));
      return next;
    });
    if (!user) return;
    try {
      const row = sessionToRow({ ...session, userId: user.id });
      await supabase.from("companion_cold_sessions").upsert({
        user_id: user.id,
        tier: session.tier,
        target_seconds: session.targetSeconds,
        actual_seconds: session.actualSeconds,
        water_temp_c: session.waterTempC,
        head_state: session.headState,
        status: session.status,
        stop_reason: session.stopReason,
        warmup_confirmed: session.warmupConfirmed,
        takeaway: session.takeaway,
        started_at: session.startedAt,
        ended_at: session.endedAt,
        created_at: session.createdAt,
        ...(typeof row.id === "string" ? { id: row.id } : {}),
      });
    } catch {
      /* local fallback already saved */
    }
  };

  const saveColdTakeaway = async (text: string) => {
    const item = {
      id: `mem_${Math.random().toString(36).slice(2, 10)}`,
      kind: "takeaway" as const,
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMemory((prev) => [...prev, item]);
    if (!user) return;
    try {
      await supabase.from("companion_memory").insert({
        user_id: user.id,
        kind: "takeaway",
        content: text,
        source: "user",
      });
    } catch {
      /* local memory already updated */
    }
  };

  const persistGuidedSession = async (session: GuidedSessionState | null) => {
    persistLocalSession(session);
    if (!user || !session) return;
    try {
      await supabase.from("companion_guided_sessions").upsert(
        {
          user_id: user.id,
          session_type: session.sessionType,
          status: session.status,
          step_index: session.stepIndex,
          total_steps: session.totalSteps,
          fog_state: session.fogState,
          low_load: session.lowLoad,
          responses: session.responses as unknown as import("@/integrations/supabase/types").Json,
          pending_takeaway: session.pendingTakeaway,
          saved_takeaway: session.savedTakeaway,
          takeaway_offered: session.takeawayOffered,
          updated_at: session.updatedAt,
        },
        { onConflict: "user_id" },
      );
    } catch {
      /* local fallback already saved */
    }
  };

  const deleteMemory = async (id: string) => {
    setMemory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (!user) localStorage.setItem(GUEST_MEMORY_KEY, JSON.stringify(next));
      return next;
    });
    if (!user) return;
    await supabase
      .from("companion_memory")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      toast({ title: "Voice isn't available here", description: "You can still type, or tap a card. Try Chrome or Safari for Tap to talk.", variant: "destructive" });
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setInput("");
      setVoicePreview("");
      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const text = overrideText || input.trim();
    if (!text || isLoading) return;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    setInput("");
    const userMsg: Msg = { role: "user", content: text };
    if (audience === "carer") {
      setCarerMessages((prev) => [...prev, userMsg]);
    } else {
      setMessages((prev) => [...prev, userMsg]);
    }
    setIsLoading(true);
    setChatError(null);

    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      if (!token) {
        const local = await runCompanionTurn({
          userId: "guest",
          displayName: "Friend",
          message: text,
          history: audience === "carer" ? carerMessages : messages,
          fogState: audience === "carer" ? null : fogState,
          memory: audience === "carer" ? [] : memory,
          linkedClinicians: [],
          carerMode: audience === "carer",
          isGuest: true,
          coldClearance: audience === "carer" ? null : readColdClearance(localStorage),
        });
        if (local.crisis) {
          setCrisisActive(true);
          setCrisisContacts(local.crisisContacts.length ? local.crisisContacts : CRISIS_CONTACTS);
        }
        await revealAssistantReply(local, audience === "carer" ? "carer" : "survivor");
        setIsLoading(false);
        return;
      }

      const resp = await fetch(COMPANION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          messages: audience === "carer" ? [...carerMessages, userMsg] : [...messages, userMsg],
          fogState: audience === "carer" ? null : fogState,
          freshChat: audience !== "carer" && messages.every((msg) => msg.role === "assistant"),
          useSessionHistory: true,
          responseFormat: "sse",
          guidedSession: audience === "carer" ? null : guidedSession,
          carerMode: audience === "carer",
          coldClearance: audience === "carer" ? null : readColdClearance(localStorage),
          isGuest: Boolean(isGuest && !user),
          iceBathTurn: audience !== "carer" && iceBathOpen,
        }),
      });

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        if (resp.status === 429) {
          toast({ title: "Slow down", description: "Too many requests — try again in a moment.", variant: "destructive" });
        } else if (resp.status === 402) {
          toast({ title: "Credits needed", description: "AI credits exhausted. Please add credits.", variant: "destructive" });
        } else {
          toast({ title: "Error", description: errBody.error || "Something went wrong.", variant: "destructive" });
        }
        setChatError(errBody.error || "Something went wrong.");
        setIsLoading(false);
        return;
      }

      const payload = await readCompanionResponse(resp, (partial) => {
        const draft: Msg = { role: "assistant", content: partial };
        if (audience === "carer") {
          setCarerMessages((prev) => replaceTrailingAssistant(prev, draft));
        } else {
          setMessages((prev) => replaceTrailingAssistant(prev, draft));
        }
      });
      const reply = payload.reply || payload.choices?.[0]?.message?.content || "";
      if (payload.crisis) {
        setCrisisActive(true);
        setCrisisContacts(payload.crisisContacts?.length ? payload.crisisContacts : CRISIS_CONTACTS);
        applySession(payload.guidedSession || (guidedSession ? { ...guidedSession, status: "crisis_exit" } : null));
      } else if (payload.guidedSession) {
        applySession(payload.guidedSession as GuidedSessionState);
        await persistGuidedSession(payload.guidedSession as GuidedSessionState);
      }
      if (payload.recap && audience !== "carer") setRecap(payload.recap);
      if (reply) {
        const assistantMsg: Msg = {
          role: "assistant",
          content: reply,
          suggestedReplies: payload.crisis ? [] : payload.suggestedReplies || [],
          actionCards: payload.crisis ? [] : payload.actionCards || [],
        };
        if (audience === "carer") {
          setCarerMessages((prev) => replaceTrailingAssistant(prev, assistantMsg));
        } else {
          setMessages((prev) => replaceTrailingAssistant(prev, assistantMsg));
        }
        window.setTimeout(() => {
          chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
        }, 40);
      }
      if (audience !== "carer") await refreshMemory();
    } catch (e) {
      console.error("Companion error:", e);
      setChatError("Couldn't reach Phoenix. Try again.");
      toast({ title: "Connection error", description: "Couldn't reach Phoenix. Try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const revealAssistantReply = async (
    payload: {
      reply: string;
      crisis?: boolean;
      suggestedReplies?: string[];
      actionCards?: CompanionActionCard[];
    },
    target: "survivor" | "carer",
  ) => {
    const setter = target === "carer" ? setCarerMessages : setMessages;
    setter((prev) => [...prev, { role: "assistant", content: "" }]);
    let built = "";
    for (const chunk of chunkReplyForStream(payload.reply)) {
      built += chunk;
      const snapshot = built;
      setter((prev) => replaceTrailingAssistant(prev, { role: "assistant", content: snapshot }));
      await wait(16);
    }
        setter((prev) =>
      replaceTrailingAssistant(prev, {
        role: "assistant",
        content: payload.reply,
        suggestedReplies: payload.crisis ? [] : payload.suggestedReplies || [],
        actionCards: payload.crisis ? [] : payload.actionCards || [],
      }),
    );
    window.setTimeout(() => {
      chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
    }, 40);
  };

  const saveCompanionNote = async (content: string) => {
    const item: MemoryItem = {
      id: `mem_${Math.random().toString(36).slice(2, 10)}`,
      kind: "remember",
      content,
      createdAt: new Date().toISOString(),
    };
    setMemory((prev) => {
      const next = [...prev, item];
      if (!user) localStorage.setItem(GUEST_MEMORY_KEY, JSON.stringify(next));
      return next;
    });
    toast({ title: "Saved to your notes", description: "I'll hold that thought for you." });
    if (!user) return;
    try {
      await supabase.from("companion_memory").insert({
        user_id: user.id,
        kind: "remember",
        content,
        source: "user",
      });
    } catch {
      /* local memory already updated */
    }
  };

  const sendGuidedAction = async (
    action: GuidedSessionAction,
    extra?: { sessionType?: GuidedSessionType; takeaway?: string; takeawayConfirmed?: boolean; message?: string },
  ) => {
    if (isLoading) return;
    const text = extra?.message || action.replace(/_/g, " ");
    setIsLoading(true);
    setChatError(null);
    try {
      const sessionAuth = await supabase.auth.getSession();
      const token = sessionAuth.data.session?.access_token;
      let payload: {
        reply?: string;
        crisis?: boolean;
        crisisContacts?: CrisisContact[];
        guidedSession?: GuidedSessionState | null;
      } | null = null;
      if (token) {
        const resp = await fetch(COMPANION_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            messages: [{ role: "user", content: extra?.message || text }],
            fogState,
            responseFormat: "json",
            guidedAction: action,
            guidedSessionType: extra?.sessionType,
            guidedSession,
            takeaway: extra?.takeaway,
            takeawayConfirmed: extra?.takeawayConfirmed,
          }),
        });
        if (resp.ok) payload = await resp.json();
      }
      if (!payload || !payload.guidedSession) {
        payload = (await runCompanionTurn({
          userId: user?.id || "local",
          displayName: "Friend",
          message: extra?.message || text,
          history: messages,
          fogState,
          memory,
          linkedClinicians: [],
          guidedAction: action,
          guidedSessionType: extra?.sessionType,
          guidedSession,
          takeaway: extra?.takeaway,
          takeawayConfirmed: extra?.takeawayConfirmed,
        })) as typeof payload;
      }
      if (payload.crisis) {
        setCrisisActive(true);
        setCrisisContacts(
          Array.isArray(payload.crisisContacts) && payload.crisisContacts.length
            ? (payload.crisisContacts as CrisisContact[])
            : CRISIS_CONTACTS,
        );
      }
      const nextSession = (payload.guidedSession as GuidedSessionState | null) || null;
      applySession(nextSession);
      await persistGuidedSession(nextSession);
      if (typeof payload.reply === "string" && payload.reply) {
        setMessages((prev) => [...prev, { role: "assistant", content: payload!.reply as string }]);
      }
      if (action === "save_takeaway") await refreshMemory();
      if (action === "start") setPickerOpen(false);
    } catch (e) {
      console.error("Guided session error:", e);
      setChatError("Couldn't update the session. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const refreshDueCard = (state: ReminderStoreState, now = new Date()) => {
    const pending = pendingTodayCard({
      reminders: state.reminders,
      deliveries: state.deliveries,
      memory,
      droppedMemoryIds: state.droppedMemoryIds,
      lastFollowUpAt: state.lastFollowUpAt,
      fogState,
      now,
    });
    if (pending) {
      setDueCard(pending);
      return;
    }
    const due = pickSingleDueCard(
      listDueReminders({
        reminders: state.reminders,
        deliveries: state.deliveries,
        memory,
        droppedMemoryIds: state.droppedMemoryIds,
        lastFollowUpAt: state.lastFollowUpAt,
        fogState,
        now,
      }),
    );
    if (!due) {
      setDueCard(null);
      return;
    }
    const delivery = recordDelivery({ reminder: due.reminder, status: "due", now });
    const next: ReminderStoreState = {
      ...state,
      reminders: state.reminders.map((item) =>
        item.id === due.reminder.id ? markTriggered(item, now) : item,
      ),
      deliveries: [...state.deliveries, delivery],
    };
    setDueCard(due);
    void persistReminderState(next);
  };

  useEffect(() => {
    if (!historyLoaded) return;
    if (searchParams.get("reminders") === "off") {
      if (reminderState.reminders.some((item) => item.optedIn) || dueCard) {
        const next = {
          ...reminderState,
          reminders: optOutAllReminders(reminderState.reminders),
        };
        void persistReminderState(next);
        setDueCard(null);
      }
      return;
    }
    refreshDueCard(reminderState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, reminderState.reminders, reminderState.deliveries, fogState, memory, searchParams]);

  const updateReminders = async (reminders: CompanionReminder[]) => {
    const next = { ...reminderState, reminders };
    await persistReminderState(next);
  };

  const handleToggleKind = async (kind: CompanionReminder["kind"], optedIn: boolean) => {
    const now = new Date();
    const reminders = reminderState.reminders.map((item) =>
      item.kind === kind ? toggleReminderOptIn(item, optedIn, now) : item,
    );
    await updateReminders(reminders);
  };

  const handleTime = async (time: string) => {
    if (!isValidTimeOfDay(time)) return;
    const now = new Date().toISOString();
    await updateReminders(
      reminderState.reminders.map((item) => ({ ...item, timeOfDay: time, updatedAt: now })),
    );
  };

  const handleChannel = async (channel: ReminderChannel) => {
    const now = new Date().toISOString();
    await updateReminders(
      reminderState.reminders.map((item) => ({ ...item, channel, updatedAt: now })),
    );
  };

  const handleSessionType = async (type: GuidedSessionType) => {
    const now = new Date().toISOString();
    await updateReminders(
      reminderState.reminders.map((item) =>
        item.kind === "guided_session" ? { ...item, sessionId: type, updatedAt: now } : item,
      ),
    );
  };

  const handleTurnOffAll = async () => {
    await persistReminderState({
      ...reminderState,
      reminders: optOutAllReminders(reminderState.reminders),
    });
    setDueCard(null);
    setRemindersOpen(false);
  };

  const handleNotToday = async () => {
    if (!dueCard) return;
    const now = new Date();
    const result = dismissForToday(dueCard.reminder, now);
    await persistReminderState({
      ...reminderState,
      reminders: reminderState.reminders.map((item) =>
        item.id === result.reminder.id ? result.reminder : item,
      ),
      deliveries: [...reminderState.deliveries, result.delivery],
      lastFollowUpAt: dueCard.followUp ? now.toISOString() : reminderState.lastFollowUpAt,
    });
    setDueCard(null);
  };

  const handleDropFollowUp = async () => {
    if (!dueCard?.followUp) return;
    const now = new Date();
    const result = dismissForToday(dueCard.reminder, now);
    await persistReminderState({
      ...reminderState,
      reminders: reminderState.reminders.map((item) =>
        item.id === result.reminder.id ? result.reminder : item,
      ),
      deliveries: [...reminderState.deliveries, result.delivery],
      droppedMemoryIds: dropMemoryFollowUp(reminderState.droppedMemoryIds, dueCard.followUp.memoryId),
      lastFollowUpAt: now.toISOString(),
    });
    setDueCard(null);
  };

  const finishDueCard = async () => {
    if (!dueCard) return;
    const now = new Date();
    const result = completeReminder(dueCard.reminder, now);
    await persistReminderState({
      ...reminderState,
      reminders: reminderState.reminders.map((item) =>
        item.id === result.reminder.id ? result.reminder : item,
      ),
      deliveries: [...reminderState.deliveries, result.delivery],
      lastFollowUpAt: dueCard.followUp ? now.toISOString() : reminderState.lastFollowUpAt,
    });
    setDueCard(null);
  };

  const handleStartReminder = async () => {
    if (!dueCard) return;
    if (dueCard.reminder.kind === "daily_checkin") {
      setCheckInDone(false);
      setTimeout(() => checkInRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      await finishDueCard();
      return;
    }
    if (dueCard.reminder.kind === "guided_session") {
      const sessionType = (dueCard.reminder.sessionId || "observer") as GuidedSessionType;
      await finishDueCard();
      await sendGuidedAction("start", { sessionType, message: sessionType });
      return;
    }
    await finishDueCard();
    inputRef.current?.focus();
  };

  const handleReplyFollowUp = async () => {
    if (!dueCard?.followUp) return;
    const prompt = dueCard.copy;
    setMessages((prev) => [...prev, { role: "assistant", content: prompt }]);
    setInput("");
    await finishDueCard();
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const applyAppointmentSummary = (summary: AppointmentSummary) => {
    setAppointmentSummary(summary);
    setAppointmentMarkdown(summary.summaryMarkdown);
    setAppointmentReviewed(Boolean(summary.reviewedAt));
  };

  const persistAppointmentSummaries = async (summaries: AppointmentSummary[]) => {
    localStorage.setItem(APPOINTMENT_SUMMARY_STORAGE_KEY, serializeAppointmentSummaries(summaries));
    if (!user) return;
    try {
      if (summaries.length > 0) {
        await supabase.from("companion_appointment_summaries").upsert(summaries.map((item) => appointmentSummaryToRow(item)));
      }
    } catch {
      /* local fallback already saved */
    }
  };

  const loadAppointmentSources = async (userId: string) => {
    setCheckInHistory(loadLocalCheckInHistory());
    try {
      const { data: checkins } = await supabase
        .from("companion_checkins")
        .select("check_date, fog_state, note")
        .eq("user_id", userId)
        .order("check_date", { ascending: true });
      if (checkins) {
        setCheckInHistory(
          checkins.map((row) => ({
            date: row.check_date,
            fogState: row.fog_state as FogState,
            note: row.note,
          })),
        );
      }
    } catch {
      /* local history already loaded */
    }

    try {
      const { data } = await supabase
        .from("companion_appointment_summaries")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      const rows = (data || [])
        .map((row) => appointmentSummaryFromRow(row as Record<string, unknown>))
        .filter((row): row is AppointmentSummary => Boolean(row));
      if (rows[0]) {
        applyAppointmentSummary(rows[0]);
        localStorage.setItem(APPOINTMENT_SUMMARY_STORAGE_KEY, serializeAppointmentSummaries(rows));
      } else {
        const local = parseAppointmentSummaries(localStorage.getItem(APPOINTMENT_SUMMARY_STORAGE_KEY));
        if (local[0]) applyAppointmentSummary(local[0]);
      }
    } catch {
      const local = parseAppointmentSummaries(localStorage.getItem(APPOINTMENT_SUMMARY_STORAGE_KEY));
      if (local[0]) applyAppointmentSummary(local[0]);
    }

    try {
      const { data: links } = await supabase
        .from("patient_clinician_links")
        .select("clinician_id, status")
        .eq("patient_id", userId)
        .eq("status", "active")
        .not("clinician_id", "is", null)
        .limit(1);
      const clinicianId = links?.[0]?.clinician_id;
      if (clinicianId) {
        const { data: verified } = await supabase.rpc("is_verified_clinician", { _user_id: clinicianId });
        const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", clinicianId).maybeSingle();
        setLinkedClinician({
          clinicianId,
          clinicianName: profile?.display_name || "Clinician",
          verified: Boolean(verified),
          linked: true,
          alertsOptIn: false,
        });
      }
    } catch {
      setLinkedClinician(null);
    }
  };

  const rebuildAppointmentMarkdown = (draft: AppointmentSummaryDraft, questions: string) => {
    const nextDraft = {
      ...draft,
      questions: questions.split("\n").map((line) => line.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean),
    };
    setAppointmentDraft(nextDraft);
    const markdown = renderAppointmentMarkdown(nextDraft);
    setAppointmentMarkdown(markdown);
    return { draft: nextDraft, markdown };
  };

  const handleGenerateAppointment = (periodDays: AppointmentPeriodDays) => {
    const compiled = compileAppointmentSummary({
      userId: user?.id || "guest",
      periodDays,
      checkIns: checkInHistory,
      memory,
      takeaways: savedTakeaway ? [{ id: "session-takeaway", content: savedTakeaway }] : [],
      questions: appointmentQuestions.split("\n").map((line) => line.trim()).filter(Boolean),
    });
    setAppointmentDraft(compiled.draft);
    applyAppointmentSummary(compiled.summary);
    setAppointmentReviewed(false);
    setAppointmentStatus("Notes ready. Read them, then confirm before you copy or share.");
    void persistAppointmentSummaries([compiled.summary]);
  };

  const handleAppointmentMarkdown = (value: string) => {
    setAppointmentMarkdown(value);
    setAppointmentReviewed(false);
    if (!appointmentSummary) return;
    const edited = editAppointmentSummary(appointmentSummary, value);
    setAppointmentSummary(edited);
    void persistAppointmentSummaries([edited]);
  };

  const handleConfirmAppointmentReview = () => {
    if (!appointmentSummary) return;
    const reviewed = confirmAppointmentReview({
      ...appointmentSummary,
      summaryMarkdown: appointmentMarkdown,
    });
    applyAppointmentSummary(reviewed);
    setAppointmentStatus("You confirmed these notes. You can copy, download, or share.");
    void persistAppointmentSummaries([reviewed]);
  };

  const handleCopyAppointment = async () => {
    if (!appointmentReviewed) {
      setAppointmentStatus("Please confirm you've read the notes first.");
      return;
    }
    try {
      await navigator.clipboard.writeText(summaryToPlainText(appointmentMarkdown));
      setAppointmentStatus("Copied. You can paste this into a note or email.");
    } catch {
      setAppointmentStatus("Copy didn't work in this browser. Try Download instead.");
    }
  };

  const handleDownloadAppointment = () => {
    if (!appointmentSummary || !appointmentReviewed) {
      setAppointmentStatus("Please confirm you've read the notes first.");
      return;
    }
    const blob = new Blob([appointmentMarkdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = appointmentDownloadName(appointmentSummary.periodDays);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setAppointmentStatus("Downloaded. You can take this to any GP, OT, or psychologist.");
  };

  const handleShareAppointment = () => {
    if (!appointmentSummary) return;
    const result = shareAppointmentSummary({
      summary: { ...appointmentSummary, summaryMarkdown: appointmentMarkdown },
      clinician: linkedClinician,
    });
    if (result.ok === false) {
      setAppointmentStatus(result.reason);
      return;
    }
    applyAppointmentSummary(result.summary);
    setAppointmentStatus("Shared with your verified clinician. You can revoke this in one tap.");
    void persistAppointmentSummaries([result.summary]);
  };

  const handleRevokeAppointment = () => {
    if (!appointmentSummary) return;
    const revoked = revokeAppointmentSummary(appointmentSummary);
    applyAppointmentSummary(revoked);
    setAppointmentReviewed(false);
    setAppointmentStatus("Sharing revoked. Your clinician can no longer open these notes.");
    void persistAppointmentSummaries([revoked]);
  };

  const switchAudience = (next: CompanionAudience) => {
    setAudience(next);
    localStorage.setItem(CARER_MODE_STORAGE_KEY, next);
    setCrisisActive(false);
    setChatError(null);
    if (next === "carer" && carerMessages.length === 0) {
      setCarerMessages([{ role: "assistant", content: carerOpeningReply() }]);
    }
    setTimeout(() => chatScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  const handleCarerGuide = (guide: CarerGuide) => {
    setCarerMessages((prev) => [...prev, { role: "assistant", content: carerGuideReply(guide) }]);
    setTimeout(() => chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" }), 50);
  };

  const closeCompanionTools = () => {
    setMoreOpen(false);
    setPickerOpen(false);
    setRemindersOpen(false);
    setAppointmentOpen(false);
    setIceBathOpen(false);
    setPastChatsOpen(false);
  };

  const startNewChat = () => {
    stopSpeaking();
    lastReadIdxRef.current = -1;
    setMessages([]);
    setCarerMessages([]);
    setInput("");
    setChatError(null);
    setCrisisActive(false);
    setPastChatsOpen(false);
    setMoreOpen(false);
    setCheckInDone(false);
    setFogState(null);
  };

  const openPastChats = async () => {
    setMoreOpen(false);
    setPastChatsOpen(true);
    if (!user) return;
    const { data } = await supabase
      .from("ai_companion_logs")
      .select("role, content, context_snapshot")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(40);
    if (data) {
      setPastMessages(
        data
          .filter((d) => !(d.context_snapshot as { carerMode?: boolean } | null)?.carerMode)
          .map((d) => ({ role: d.role as "user" | "assistant", content: d.content })),
      );
    }
  };

  const resumePastChats = () => {
    if (pastMessages.length === 0) return;
    setMessages(pastMessages);
    setPastChatsOpen(false);
    setCheckInDone(true);
    lastReadIdxRef.current = pastMessages.length - 1;
  };

  const openCompanionTool = (tool: "guided" | "reminders" | "ice" | "appointment") => {
    setMoreOpen(false);
    setPickerOpen(tool === "guided");
    setRemindersOpen(tool === "reminders");
    setAppointmentOpen(tool === "appointment");
    if (tool === "ice") {
      setColdClearance(readColdClearance(localStorage));
      setIceBathOpen(true);
    } else {
      setIceBathOpen(false);
    }
  };

  const visibleMessages = audience === "carer" ? carerMessages : messages;
  const showLaunchpad =
    historyLoaded &&
    !crisisActive &&
    !isLoading &&
    visibleMessages.every((msg) => msg.role === "assistant") &&
    (audience === "carer" || checkInDone);
  const lowLoad = isLowLoad(fogState);
  const resumeOffer =
    guidedSession && ["paused", "active"].includes(guidedSession.status) && guidedStep?.status !== "active"
      ? whereWasIForSession(guidedSession)
      : guidedSession?.status === "paused"
        ? whereWasIForSession(guidedSession)
        : null;

  return (
    <div className="h-[100dvh] overflow-hidden bg-canvas text-cream flex flex-col">
      <SEOHead
        title="Phoenix AI Companion — TBI Recovery Chat"
        description="Talk with the Phoenix AI Companion: a supportive conversational guide for traumatic brain injury recovery, reflections, and daily encouragement."
        path="/ai-companion"
      />

      <header className="sticky top-0 z-30 bg-[#141210]/94 backdrop-blur-md border-b border-[rgba(246,241,234,0.10)]">
        <div className="container mx-auto px-3 py-2 flex items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm" className="text-cream-muted hover:text-cream min-h-[48px] px-2">
            <Link to="/today" aria-label="Back to Today" data-testid="companion-back-today">
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm">Today</span>
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-terracotta-soft" />
            <span className="text-base font-serif text-cream">Phoenix</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              data-testid="companion-new-chat"
              onClick={startNewChat}
              aria-label="New chat"
              className="text-sm text-cream-muted hover:text-cream min-h-[48px] px-2"
            >
              New chat
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setAutoRead(!autoRead); if (autoRead) stopSpeaking(); }}
              className={`min-h-[48px] min-w-[48px] ${autoRead ? "text-terracotta-soft" : "text-cream-muted"}`}
              aria-label={autoRead ? "Turn auto-read off" : "Turn auto-read on"}
            >
              {autoRead ? <Volume2 className="w-4 h-4" /> : <VolumeOff className="w-4 h-4" />}
            </Button>
            {audience !== "carer" && checkInDone && (
              <Button
                variant="ghost"
                size="sm"
                data-testid="more-from-phoenix"
                onClick={() => setMoreOpen(true)}
                className="text-sm text-cream-muted hover:text-cream min-h-[48px] px-2"
              >
                More
              </Button>
            )}
            <Button asChild variant="ghost" size="sm" className="text-cream-muted hover:text-cream min-h-[48px] min-w-[48px] hidden sm:inline-flex">
              <Link to="/" aria-label="Home"><Home className="w-4 h-4" /></Link>
            </Button>
          </div>
        </div>
      </header>

      {(showLaunchpad || audience === "carer" || !checkInDone) && (
        <div className="px-4 pt-3 max-w-lg mx-auto w-full">
          <AudienceToggle audience={audience} onAudience={switchAudience} />
        </div>
      )}

      {audience !== "carer" && (checkInDone || pickerOpen || guidedStep) && (
        <div className="px-4 pt-3 pb-2 max-w-lg mx-auto w-full">
          {!iceBathOpen && (pickerOpen || guidedStep) && (
            <GuidedSessionsPanel
              pickerOpen={pickerOpen}
              step={guidedStep}
              resumeOffer={guidedStep ? null : resumeOffer}
              takeawayDraft={takeawayDraft}
              busy={isLoading}
              onOpenPicker={() => setPickerOpen(true)}
              onClosePicker={() => setPickerOpen(false)}
              onStart={(type) => sendGuidedAction("start", { sessionType: type, message: type })}
              onNext={() => sendGuidedAction("next", { message: input.trim() || "Next step" })}
              onPause={() => sendGuidedAction("pause", { message: "Pause / Save for later" })}
              onStop={() => sendGuidedAction("stop", { message: "Stop / I need a breather" })}
              onResume={() => sendGuidedAction("resume", { message: "Resume" })}
              onDrop={() => sendGuidedAction("drop", { message: "Drop it" })}
              onSaveTakeaway={() =>
                sendGuidedAction("save_takeaway", {
                  takeaway: takeawayDraft,
                  takeawayConfirmed: true,
                  message: takeawayDraft,
                })
              }
              onSkipTakeaway={() => sendGuidedAction("skip_takeaway", { message: "No thanks" })}
              onTakeawayDraft={setTakeawayDraft}
            />
          )}

          {remindersOpen && (
            <RemindersPanel
              open={remindersOpen}
              reminders={reminderState.reminders}
              dueCard={dueCard}
              busy={isLoading}
              hideBanner={Boolean(guidedStep)}
              onOpen={() => openCompanionTool("reminders")}
              onClose={() => setRemindersOpen(false)}
              onToggleKind={handleToggleKind}
              onPresetTime={handleTime}
              onCustomTime={handleTime}
              onChannel={handleChannel}
              onSessionType={handleSessionType}
              onTurnOffAll={handleTurnOffAll}
              onStart={handleStartReminder}
              onReply={handleReplyFollowUp}
              onNotToday={handleNotToday}
              onDropFollowUp={handleDropFollowUp}
            />
          )}

          {iceBathOpen && (
            <IceBathPanel
              open={iceBathOpen}
              fogState={fogState}
              clearance={coldClearance}
              isGuest={Boolean(isGuest && !user)}
              history={coldSessions}
              userId={user?.id || "guest"}
              onOpen={() => openCompanionTool("ice")}
              onClose={() => setIceBathOpen(false)}
              onPersist={(session) => {
                void persistColdSession(session);
              }}
              onSaveTakeaway={(text) => {
                void saveColdTakeaway(text);
              }}
              onBreathe={() => {
                void sendMessage("I need a breather");
              }}
            />
          )}

          {appointmentOpen && (
            <AppointmentSummaryPanel
              open={appointmentOpen}
              busy={isLoading}
              draft={appointmentDraft}
              summary={appointmentSummary}
              markdown={appointmentMarkdown}
              questionsText={appointmentQuestions}
              reviewConfirmed={appointmentReviewed}
              linkedClinician={linkedClinician}
              statusMessage={appointmentStatus}
              onOpen={() => openCompanionTool("appointment")}
              onClose={() => setAppointmentOpen(false)}
              onGenerate={handleGenerateAppointment}
              onMarkdownChange={handleAppointmentMarkdown}
              onQuestionsChange={(value) => {
                setAppointmentQuestions(value);
                if (appointmentDraft) {
                  const rebuilt = rebuildAppointmentMarkdown(appointmentDraft, value);
                  if (appointmentSummary) {
                    const edited = editAppointmentSummary(appointmentSummary, rebuilt.markdown);
                    setAppointmentSummary(edited);
                    setAppointmentReviewed(false);
                  }
                }
              }}
              onRemoveNote={(noteId) => {
                if (!appointmentDraft) return;
                const next = removeNoteFromDraft(appointmentDraft, noteId);
                const rebuilt = rebuildAppointmentMarkdown(next, appointmentQuestions);
                if (appointmentSummary) {
                  const edited = editAppointmentSummary(appointmentSummary, rebuilt.markdown);
                  setAppointmentSummary(edited);
                  setAppointmentReviewed(false);
                }
              }}
              onEditNote={(noteId, content) => {
                if (!appointmentDraft) return;
                const next = updateDraftNote(appointmentDraft, noteId, content);
                const rebuilt = rebuildAppointmentMarkdown(next, appointmentQuestions);
                if (appointmentSummary) {
                  const edited = editAppointmentSummary(appointmentSummary, rebuilt.markdown);
                  setAppointmentSummary(edited);
                  setAppointmentReviewed(false);
                }
              }}
              onConfirmReview={handleConfirmAppointmentReview}
              onCopy={handleCopyAppointment}
              onDownload={handleDownloadAppointment}
              onShare={handleShareAppointment}
              onRevoke={handleRevokeAppointment}
            />
          )}
        </div>
      )}

      {moreOpen && audience !== "carer" && (
        <div
          className="fixed inset-0 z-40 bg-[#141210]/80 px-4 py-6 overflow-y-auto"
          data-testid="more-from-phoenix-menu"
          role="dialog"
          aria-label="More from Phoenix"
        >
          <div className="max-w-lg mx-auto mt-[12vh] rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-serif text-cream">More from Phoenix</h2>
              <button
                type="button"
                onClick={closeCompanionTools}
                className="min-h-[52px] min-w-[72px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] px-3 text-sm text-cream"
              >
                Close
              </button>
            </div>
            <button
              type="button"
              data-testid="more-tool-guided"
              onClick={() => openCompanionTool("guided")}
              className="w-full min-h-[56px] rounded-2xl border border-terracotta/30 bg-terracotta/15 text-base text-cream"
            >
              Guided Sessions
            </button>
            <button
              type="button"
              data-testid="more-tool-reminders"
              onClick={() => openCompanionTool("reminders")}
              className="w-full min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-base text-cream"
            >
              Reminders
            </button>
            <button
              type="button"
              data-testid="more-tool-ice"
              onClick={() => openCompanionTool("ice")}
              className="w-full min-h-[56px] rounded-2xl border border-sage/40 bg-sage/15 text-base text-cream"
            >
              Ice Bath
            </button>
            <button
              type="button"
              data-testid="more-tool-appointment"
              onClick={() => openCompanionTool("appointment")}
              className="w-full min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-base text-cream"
            >
              Appointment Summary
            </button>
            <button
              type="button"
              data-testid="companion-past-chats"
              onClick={() => {
                void openPastChats();
              }}
              className="w-full min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-base text-cream"
            >
              Past chats
            </button>
            <button
              type="button"
              data-testid="companion-saved-notes"
              onClick={() => {
                setMoreOpen(false);
                setShowMemory(true);
              }}
              className="w-full min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-base text-cream"
            >
              Saved notes
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setShowPrivacy(true);
              }}
              className="w-full min-h-[56px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-base text-cream"
            >
              Privacy
            </button>
          </div>
        </div>
      )}

      {pastChatsOpen && audience !== "carer" && (
        <div
          className="fixed inset-0 z-40 bg-[#141210]/80 px-4 py-6 overflow-y-auto"
          data-testid="past-chats-panel"
          role="dialog"
          aria-label="Past chats"
        >
          <div className="max-w-lg mx-auto mt-[12vh] rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-serif text-cream">Past chats</h2>
              <button
                type="button"
                onClick={() => setPastChatsOpen(false)}
                className="min-h-[52px] min-w-[72px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] px-3 text-sm text-cream"
              >
                Close
              </button>
            </div>
            {pastMessages.length === 0 ? (
              <p className="text-sm text-cream-muted">No past chats saved yet.</p>
            ) : (
              <>
                <div className="max-h-[50vh] overflow-y-auto space-y-2">
                  {pastMessages.map((msg, i) => (
                    <div
                      key={`${msg.role}-${i}`}
                      className={`rounded-2xl px-3 py-2 text-sm ${msg.role === "user" ? "bg-terracotta/20 text-cream" : "bg-[#25211D] text-cream-muted"}`}
                    >
                      {msg.content}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="resume-past-chat"
                  onClick={resumePastChats}
                  className="w-full min-h-[52px] rounded-2xl border border-terracotta/30 bg-terracotta/15 text-base text-cream"
                >
                  Resume this chat
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {audience !== "carer" && !checkInDone && historyLoaded && !pickerOpen && !guidedStep && (
        <div className="px-4 pt-6 max-w-lg mx-auto w-full" ref={checkInRef} data-testid="companion-checkin">
          <div className="rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] p-5 space-y-4">
            <h2 className="text-2xl font-serif text-cream">How's the head today?</h2>
            <p className="text-base text-cream-muted">One tap is enough. You can skip this.</p>
            <div className="grid grid-cols-2 gap-3">
              {FOG_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  onClick={() => saveCheckIn(option.id)}
                  className="min-h-[56px] rounded-full border border-[rgba(246,241,234,0.12)] bg-[#25211D] text-lg text-cream hover:border-terracotta/40"
                >
                  {option.label}
                </button>
              ))}
            </div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional one-line note"
              className="w-full bg-[#25211D] border border-[rgba(246,241,234,0.10)] rounded-2xl px-4 py-3 text-base text-cream placeholder:text-cream-muted"
            />
            <button onClick={() => saveCheckIn(null)} className="text-sm text-cream-muted underline min-h-[48px]">
              Skip for now
            </button>
          </div>
        </div>
      )}

      <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-2 space-y-3 max-w-lg mx-auto w-full">
        {audience === "carer" && (
          <CarerModePanel
            audience={audience}
            compact
            onGuide={handleCarerGuide}
            onQuickReply={(label) => {
              void sendMessage(label);
              setTimeout(() => chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" }), 80);
            }}
          />
        )}
        {audience !== "carer" && recap && checkInDone && (
          <div className="rounded-2xl border border-terracotta/25 bg-terracotta/10 px-4 py-3 text-sm text-cream">
            {recap}
          </div>
        )}

        {showLaunchpad && (
          <CompanionLaunchpad
            greeting={audience === "carer" ? carerOpeningReply() : openingReply(fogState, recap)}
            starters={launchpadStarters(fogState, audience)}
            onStarter={(starter) => {
              void sendMessage(starter.prompt);
            }}
            testId={audience === "carer" ? "phoenix-carer-launchpad" : "phoenix-launchpad"}
          />
        )}

        {visibleMessages.map((msg, i) => {
          if (showLaunchpad && msg.role === "assistant" && i === 0) return null;
          const isLatestAssistant = msg.role === "assistant" && i === visibleMessages.length - 1;
          return (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[92%] rounded-3xl px-4 py-3 text-base leading-relaxed ${msg.role === "user" ? "bg-terracotta/25 text-cream rounded-br-lg" : "bg-[#25211D] text-cream border border-[rgba(246,241,234,0.12)] rounded-bl-lg"}`}>
              {msg.role === "assistant" ? (
                <>
                  <div className="max-w-none text-cream text-base leading-relaxed [&_p]:mb-2 [&_p]:text-cream [&_p:last-child]:mb-0 [&_li]:text-cream [&_strong]:text-cream">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                  {isLatestAssistant && !crisisActive && (
                    <>
                      <CompanionActionCards
                        cards={msg.actionCards || []}
                        onSaveNote={(note) => {
                          void saveCompanionNote(note);
                        }}
                        onOpenAppointment={() => openCompanionTool("appointment")}
                        onStartGuided={(sessionType) =>
                          sendGuidedAction("start", {
                            sessionType: (sessionType as GuidedSessionType) || "sit_with_uncomfortable",
                            message: sessionType || "sit_with_uncomfortable",
                          })
                        }
                      />
                      <SuggestedReplyChips
                        replies={msg.suggestedReplies || []}
                        onPick={(reply) => {
                          if (reply === "Open Appointment Summary") {
                            openCompanionTool("appointment");
                            return;
                          }
                          if (reply === "Save that note") {
                            void sendMessage("Hold a thought for me");
                            return;
                          }
                          void sendMessage(reply);
                        }}
                      />
                    </>
                  )}
                  <button
                    onClick={() => speakingIdx === i ? stopSpeaking() : speakText(msg.content, i)}
                    className={`mt-2 flex items-center gap-1.5 text-sm min-h-[48px] ${speakingIdx === i ? "text-terracotta-soft" : "text-cream-muted"}`}
                  >
                    {speakingIdx === i ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {speakingIdx === i ? "Stop" : "Listen"}
                  </button>
                </>
              ) : (
                msg.content
              )}
            </div>
          </motion.div>
          );
        })}

        {crisisActive && (
          <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 space-y-3" role="alert">
            <p className="text-sm text-amber-100">Please tap a number now. Clinician alerts are not monitored 24/7. If you are in danger, call 000.</p>
            <div className="grid gap-2">
              {(crisisContacts.length ? crisisContacts : CRISIS_CONTACTS).map((contact) => (
                <a
                  key={contact.id}
                  href={`tel:${contact.tel}`}
                  className="min-h-[52px] rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-base font-medium"
                >
                  {contact.label}
                </a>
              ))}
            </div>
          </div>
        )}

        {chatError && (
          <div className="rounded-2xl border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-cream">
            {chatError}
          </div>
        )}

        {isLoading && visibleMessages[visibleMessages.length - 1]?.role !== "assistant" && (
          <PhoenixThinking />
        )}
        <div ref={messagesEndRef} />
      </div>

      <div
        className="sticky bottom-0 z-30 px-3 pt-1 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:pb-6"
        data-testid="companion-composer"
      >
        <div className="max-w-lg mx-auto rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17]/96 backdrop-blur-md p-2">
        {audience !== "carer" && lowLoad && checkInDone && guidedStep?.status !== "active" && !showLaunchpad && !(visibleMessages[visibleMessages.length - 1]?.suggestedReplies?.length) && (
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-2 mb-3">
            {FOGGY_QUICK_REPLIES.map((label) => (
              <button
                key={label}
                onClick={() =>
                  label === "Where was I?" && guidedSession
                    ? sendGuidedAction("where_was_i", { message: "Where was I?" })
                    : sendMessage(label === "Remember this" ? "Remember this: " : label)
                }
                className="min-h-[52px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] text-sm text-cream"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="max-w-lg mx-auto mb-2">
          <CrisisSupport variant="compact" />
        </div>
        {(isListening || voicePreview) && (
          <div className="mb-2 rounded-2xl border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-cream" data-testid="voice-transcript-preview">
            {voicePreview || "Listening… speak when you're ready."}
          </div>
        )}
        <button
          type="button"
          data-testid="companion-tap-to-talk"
          onClick={toggleListening}
          className={`mb-2 w-full min-h-[52px] rounded-2xl text-base font-medium ${
            isListening
              ? "bg-terracotta text-[#1A1410] animate-pulse"
              : "bg-terracotta/90 hover:bg-terracotta-soft text-[#1A1410]"
          }`}
        >
          {isListening ? "Listening… tap to send" : speechSupported ? "Tap to talk" : "Voice unavailable — type or tap a card"}
        </button>
        <div className="max-w-lg mx-auto flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            data-testid="companion-chat-input"
            placeholder={isListening ? "Listening…" : audience === "carer" ? "Ask about caring for someone…" : "Talk to Phoenix…"}
            rows={1}
            className={`flex-1 bg-[#25211D] border rounded-2xl px-4 py-3 text-cream placeholder:text-cream-muted text-base resize-none focus:outline-none min-h-[48px] max-h-[120px] ${isListening ? "border-terracotta/50 bg-terracotta/10" : "border-[rgba(246,241,234,0.10)] focus:border-terracotta/40"}`}
          />
          <Button data-testid="companion-send" onClick={() => sendMessage()} disabled={!input.trim() || isLoading} className="rounded-2xl bg-terracotta hover:bg-terracotta-soft text-[#1A1410] min-h-[48px] px-4 disabled:opacity-30">
            <Send className="w-4 h-4" />
          </Button>
        </div>
        {audience === "carer" && (
          <div className="max-w-lg mx-auto mt-1 flex items-center justify-end">
            <button onClick={() => setShowPrivacy((v) => !v)} className="text-xs text-cream-muted underline min-h-[32px]">Privacy</button>
          </div>
        )}
        {audience !== "carer" && showMemory && (
          <div className="max-w-lg mx-auto mt-2 rounded-2xl border border-[rgba(246,241,234,0.10)] p-3 space-y-2">
            {memory.length === 0 ? (
              <p className="text-xs text-cream-muted">No saved notes yet.</p>
            ) : (
              memory.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 text-xs text-cream-muted">
                  <span><strong className="text-cream">{item.kind}:</strong> {item.content}</span>
                  <button onClick={() => deleteMemory(item.id)} aria-label="Delete saved note">
                    <Trash2 className="w-3.5 h-3.5 text-cream-muted" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
        {showPrivacy && (
          <div className="max-w-lg mx-auto mt-2 rounded-2xl border border-[rgba(246,241,234,0.10)] p-3 space-y-2 text-[12px] text-cream-muted leading-relaxed">
            <p className="text-cream font-medium">{COMPANION_PRIVACY_NOTICE.title}</p>
            <p>{COMPANION_PRIVACY_NOTICE.stored}</p>
            <p>{COMPANION_PRIVACY_NOTICE.retention}</p>
            <p>{COMPANION_PRIVACY_NOTICE.overseas}</p>
            <p>{COMPANION_PRIVACY_NOTICE.deletion}</p>
            <p>{COMPANION_PRIVACY_NOTICE.alerts}</p>
            <p>{COMPANION_PRIVACY_NOTICE.reminders}</p>
            <p>{COMPANION_PRIVACY_NOTICE.appointments}</p>
            <p>{COMPANION_PRIVACY_NOTICE.carer}</p>
          </div>
        )}
        <p className="text-[11px] text-cream-muted/80 text-center mt-2 leading-snug">
          {MEDICAL_DISCLAIMER}
        </p>
        </div>
      </div>
    </div>
  );
};

function ensureReminderDefaults(state: ReminderStoreState, userId: string): ReminderStoreState {
  if (state.reminders.length > 0) return state;
  return { ...state, reminders: defaultReminders(userId) };
}

const CHECKIN_HISTORY_KEY = "phoenix_companion_checkin_history";

function loadLocalCheckInHistory(): CheckInRecord[] {
  try {
    const raw = localStorage.getItem(CHECKIN_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CheckInRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertLocalCheckInHistory(entry: CheckInRecord): CheckInRecord[] {
  const current = loadLocalCheckInHistory().filter((item) => item.date !== entry.date);
  const next = [...current, entry];
  localStorage.setItem(CHECKIN_HISTORY_KEY, JSON.stringify(next));
  return next;
}

function loadGuestMemory(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(GUEST_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemoryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function replaceTrailingAssistant(messages: Msg[], next: Msg): Msg[] {
  if (messages.length > 0 && messages[messages.length - 1]?.role === "assistant") {
    return [...messages.slice(0, -1), next];
  }
  return [...messages, next];
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function readCompanionResponse(
  resp: Response,
  onDelta: (partial: string) => void,
): Promise<{
  reply?: string;
  crisis?: boolean;
  crisisContacts?: CrisisContact[];
  guidedSession?: GuidedSessionState | null;
  recap?: string | null;
  suggestedReplies?: string[];
  actionCards?: CompanionActionCard[];
  choices?: Array<{ message?: { content?: string } }>;
}> {
  const contentType = resp.headers.get("Content-Type") || "";
  if (!contentType.includes("text/event-stream") || !resp.body) {
    return resp.json();
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let built = "";
  let payload: Record<string, unknown> = {};
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";
    for (const part of parts) {
      const line = part.split("\n").find((entry) => entry.startsWith("data: "));
      if (!line) continue;
      const data = line.slice(6).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data) as {
          delta?: string;
          phoenix?: Record<string, unknown>;
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const chunk = parsed.delta || parsed.choices?.[0]?.delta?.content || "";
        if (chunk) {
          built += chunk;
          onDelta(built);
        }
        if (parsed.phoenix) payload = parsed.phoenix;
      } catch {
        /* ignore malformed chunk */
      }
    }
  }
  return {
    ...(payload as object),
    reply: typeof payload.reply === "string" ? payload.reply : built,
  };
}

export default AICompanion;
