import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Home, Send, Flame, Loader2, Mic, MicOff, Volume2, VolumeX, VolumeOff, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import ReactMarkdown from "react-markdown";
import SEOHead from "@/components/seo/SEOHead";
import { CrisisSupport } from "@/components/ui/crisis-support";
import { COMPANION_PRIVACY_NOTICE, MEDICAL_DISCLAIMER } from "@/lib/companion/privacy";
import { FOGGY_QUICK_REPLIES, isLowLoad } from "@/lib/companion/fog";
import { openingReply } from "@/lib/companion/session";
import type { CrisisContact, FogState, MemoryItem } from "@/lib/companion/types";
import { CRISIS_CONTACTS } from "@/lib/companion/types";

type Msg = { role: "user" | "assistant"; content: string };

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
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [autoRead, setAutoRead] = useState(true);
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void; abort: () => void } | null>(null);
  const lastReadIdxRef = useRef<number>(-1);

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
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-AU";
    recognition.onresult = (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      setInput(transcript);
    };
    recognition.onerror = (event: { error: string }) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        toast({ title: "Microphone blocked", description: "Please allow microphone access in your browser settings.", variant: "destructive" });
      }
    };
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, [toast]);

  useEffect(() => {
    if (!user) {
      setHistoryLoaded(true);
      return;
    }
    const load = async () => {
      const { data } = await supabase
        .from("ai_companion_logs")
        .select("role, content")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(40);
      if (data && data.length > 0) {
        setMessages(data.map((d) => ({ role: d.role as "user" | "assistant", content: d.content })));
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
      setHistoryLoaded(true);
    };
    load();
  }, [user]);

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
    if (!autoRead || isLoading) return;
    const lastIdx = messages.length - 1;
    const lastMsg = messages[lastIdx];
    if (lastMsg?.role === "assistant" && lastIdx > lastReadIdxRef.current) {
      lastReadIdxRef.current = lastIdx;
      speakText(lastMsg.content, lastIdx);
    }
  }, [messages, isLoading, autoRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, crisisActive]);

  const saveCheckIn = async (state: FogState | null) => {
    setFogState(state);
    setCheckInDone(true);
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

  const deleteMemory = async (id: string) => {
    await supabase
      .from("companion_memory")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);
    setMemory((prev) => prev.filter((item) => item.id !== id));
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      toast({ title: "Not supported", description: "Voice input isn't available in this browser. Try Chrome or Safari.", variant: "destructive" });
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setInput("");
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
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);
    setChatError(null);

    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      if (!token) {
        const message = "Please sign in to chat with Phoenix. Guest mode can look around, but replies need an account.";
        setChatError(message);
        toast({ title: "Sign in required", description: message, variant: "destructive" });
        setIsLoading(false);
        return;
      }

      const resp = await fetch(COMPANION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          messages: [...messages, userMsg],
          fogState,
          responseFormat: "json",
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

      const payload = await resp.json();
      const reply = payload.reply || payload.choices?.[0]?.message?.content || "";
      if (payload.crisis) {
        setCrisisActive(true);
        setCrisisContacts(payload.crisisContacts?.length ? payload.crisisContacts : CRISIS_CONTACTS);
      }
      if (payload.recap) setRecap(payload.recap);
      if (reply) setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      await refreshMemory();
    } catch (e) {
      console.error("Companion error:", e);
      setChatError("Couldn't reach Phoenix. Try again.");
      toast({ title: "Connection error", description: "Couldn't reach Phoenix. Try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const lowLoad = isLowLoad(fogState);

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950 text-white flex flex-col">
      <SEOHead
        title="Phoenix AI Companion — TBI Recovery Chat"
        description="Talk with the Phoenix AI Companion: a supportive conversational guide for traumatic brain injury recovery, reflections, and daily encouragement."
        path="/ai-companion"
      />
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[400px] h-[400px] bg-orange-500/[0.03] rounded-full blur-[120px]" />
      </div>

      <header className="sticky top-0 z-30 bg-gray-950/90 backdrop-blur-md border-b border-white/[0.04]">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <Button asChild variant="ghost" size="sm" className="text-white/50 hover:text-white">
            <Link to="/dashboard"><ArrowLeft className="w-4 h-4" /></Link>
          </Button>
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400" />
            <span className="text-sm font-serif text-white/60">Phoenix Companion</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setAutoRead(!autoRead); if (!autoRead) stopSpeaking(); }}
              className={`text-xs gap-1 ${autoRead ? "text-orange-300" : "text-white/30"}`}
            >
              {autoRead ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeOff className="w-3.5 h-3.5" />}
            </Button>
            <Button asChild variant="ghost" size="sm" className="text-white/50 hover:text-white">
              <Link to="/"><Home className="w-4 h-4" /></Link>
            </Button>
          </div>
        </div>
      </header>

      {!checkInDone && historyLoaded && (
        <div className="px-4 pt-6 max-w-lg mx-auto w-full">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-4">
            <h2 className="text-2xl font-serif">How's the head today?</h2>
            <p className="text-sm text-white/50">One tap is enough. You can skip this.</p>
            <div className="grid grid-cols-2 gap-3">
              {FOG_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  onClick={() => saveCheckIn(option.id)}
                  className="min-h-[56px] rounded-xl border border-white/10 bg-white/[0.05] text-lg hover:bg-orange-500/15"
                >
                  {option.label}
                </button>
              ))}
            </div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional one-line note"
              className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-3 py-3 text-sm"
            />
            <button onClick={() => saveCheckIn(null)} className="text-sm text-white/45 underline">
              Skip for now
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 max-w-lg mx-auto w-full">
        {recap && checkInDone && (
          <div className="rounded-xl border border-orange-500/20 bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
            {recap}
          </div>
        )}

        {messages.length === 0 && historyLoaded && checkInDone && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-center py-10 space-y-4">
            <h2 className="text-xl font-serif text-white">Hey, I'm Phoenix</h2>
            <p className="text-sm text-white/40 max-w-xs mx-auto leading-relaxed">
              Built from Michael's lived experience. I'm here to walk beside you. Ask me anything about your recovery journey.
            </p>
          </motion.div>
        )}

        {messages.map((msg, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${msg.role === "user" ? "bg-orange-500/20 text-white/90 rounded-br-md" : "bg-white/[0.04] text-white/80 border border-white/[0.06] rounded-bl-md"}`}>
              {msg.role === "assistant" ? (
                <>
                  <div className="prose prose-sm prose-invert max-w-none [&_p]:mb-2 [&_p:last-child]:mb-0">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                  <button
                    onClick={() => speakingIdx === i ? stopSpeaking() : speakText(msg.content, i)}
                    className={`mt-2 flex items-center gap-1.5 text-[11px] ${speakingIdx === i ? "text-orange-400" : "text-white/25"}`}
                  >
                    {speakingIdx === i ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingIdx === i ? "Stop" : "Listen"}
                  </button>
                </>
              ) : (
                msg.content
              )}
            </div>
          </motion.div>
        ))}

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
          <div className="rounded-xl border border-orange-400/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
            {chatError}
          </div>
        )}

        {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
          <div className="flex justify-start">
            <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl rounded-bl-md px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="sticky bottom-0 bg-gray-950/95 backdrop-blur-md border-t border-white/[0.04] p-4">
        {lowLoad && checkInDone && (
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-2 mb-3">
            {FOGGY_QUICK_REPLIES.map((label) => (
              <button
                key={label}
                onClick={() => sendMessage(label === "Remember this" ? "Remember this: " : label)}
                className="min-h-[52px] rounded-xl border border-white/10 bg-white/[0.05] text-sm"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="max-w-lg mx-auto mb-2">
          <CrisisSupport variant="compact" />
        </div>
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
            placeholder={isListening ? "Listening…" : "Talk to Phoenix…"}
            rows={1}
            className={`flex-1 bg-white/[0.04] border rounded-xl px-4 py-3 text-white placeholder:text-white/20 text-[15px] resize-none focus:outline-none min-h-[48px] max-h-[120px] ${isListening ? "border-orange-500/50 bg-orange-500/[0.06]" : "border-white/[0.08] focus:border-orange-500/30"}`}
          />
          <Button onClick={toggleListening} className={`rounded-xl min-h-[48px] min-w-[48px] px-3 ${isListening ? "bg-red-500/30 text-red-300 border border-red-500/30" : "bg-white/[0.04] text-white/40 border border-white/[0.08]"}`}>
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </Button>
          <Button onClick={() => sendMessage()} disabled={!input.trim() || isLoading} className="rounded-xl bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/20 min-h-[48px] px-4 disabled:opacity-30">
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <div className="max-w-lg mx-auto mt-2 flex items-center justify-between gap-2">
          <button onClick={() => setShowMemory((v) => !v)} className="text-[11px] text-white/40 underline">Saved notes</button>
          <button onClick={() => setShowPrivacy((v) => !v)} className="text-[11px] text-white/40 underline">Privacy</button>
        </div>
        {showMemory && (
          <div className="max-w-lg mx-auto mt-2 rounded-xl border border-white/10 p-3 space-y-2">
            {memory.length === 0 ? (
              <p className="text-xs text-white/40">No saved notes yet.</p>
            ) : (
              memory.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 text-xs text-white/70">
                  <span><strong className="text-white/50">{item.kind}:</strong> {item.content}</span>
                  <button onClick={() => deleteMemory(item.id)} aria-label="Delete saved note">
                    <Trash2 className="w-3.5 h-3.5 text-white/40" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
        {showPrivacy && (
          <div className="max-w-lg mx-auto mt-2 rounded-xl border border-white/10 p-3 space-y-2 text-[12px] text-white/60 leading-relaxed">
            <p className="text-white/80 font-medium">{COMPANION_PRIVACY_NOTICE.title}</p>
            <p>{COMPANION_PRIVACY_NOTICE.stored}</p>
            <p>{COMPANION_PRIVACY_NOTICE.retention}</p>
            <p>{COMPANION_PRIVACY_NOTICE.overseas}</p>
            <p>{COMPANION_PRIVACY_NOTICE.deletion}</p>
            <p>{COMPANION_PRIVACY_NOTICE.alerts}</p>
          </div>
        )}
        <p className="text-[10px] text-white/20 text-center mt-2">
          {MEDICAL_DISCLAIMER} Beta prototype.
        </p>
      </div>
    </div>
  );
};

export default AICompanion;
