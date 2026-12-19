import { createPortal } from "react-dom";
import { PRESET_TIMES, type CompanionReminder, type DueReminder, type ReminderChannel } from "@/lib/companion/reminders";
import type { GuidedSessionType } from "@/lib/companion/guidedSessions";
import { GUIDED_SESSION_CATALOG } from "@/lib/companion/guidedSessions";

interface RemindersPanelProps {
  open: boolean;
  reminders: CompanionReminder[];
  dueCard: DueReminder | null;
  busy: boolean;
  hideBanner?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onToggleKind: (kind: CompanionReminder["kind"], optedIn: boolean) => void;
  onPresetTime: (time: string) => void;
  onCustomTime: (time: string) => void;
  onChannel: (channel: ReminderChannel) => void;
  onSessionType: (type: GuidedSessionType) => void;
  onTurnOffAll: () => void;
  onStart: () => void;
  onReply: () => void;
  onNotToday: () => void;
  onDropFollowUp: () => void;
}

function kindOn(reminders: CompanionReminder[], kind: CompanionReminder["kind"]): boolean {
  return reminders.some((item) => item.kind === kind && item.optedIn);
}

function currentTime(reminders: CompanionReminder[]): string {
  return reminders.find((item) => item.optedIn)?.timeOfDay || reminders[0]?.timeOfDay || "08:30";
}

function currentChannel(reminders: CompanionReminder[]): ReminderChannel {
  return reminders.find((item) => item.optedIn)?.channel || reminders[0]?.channel || "in_app";
}

function currentSession(reminders: CompanionReminder[]): GuidedSessionType {
  const value = reminders.find((item) => item.kind === "guided_session")?.sessionId;
  if (value === "sit_with_uncomfortable" || value === "guided_meditation" || value === "journaling") {
    return value;
  }
  return "observer";
}

export function RemindersPanel({
  open,
  reminders,
  dueCard,
  busy,
  hideBanner,
  onOpen,
  onClose,
  onToggleKind,
  onPresetTime,
  onCustomTime,
  onChannel,
  onSessionType,
  onTurnOffAll,
  onStart,
  onReply,
  onNotToday,
  onDropFollowUp,
}: RemindersPanelProps) {
  const anyOn = reminders.some((item) => item.optedIn);
  const time = currentTime(reminders);
  const channel = currentChannel(reminders);
  const sessionType = currentSession(reminders);
  const followUp = dueCard?.followUp ?? null;

  return (
    <div className="space-y-3">
      {dueCard && !hideBanner && (
        <div
          className="rounded-2xl border border-orange-400/25 bg-[#141210] p-4 space-y-3"
          data-testid="due-reminder-banner"
        >
          <p className="text-[15px] leading-relaxed text-[#F6F1EA]">{dueCard.copy}</p>
          <div className="grid gap-2">
            {followUp ? (
              <button
                onClick={onReply}
                disabled={busy}
                className="min-h-[56px] rounded-xl border border-orange-400/30 bg-orange-500/20 text-base"
              >
                Reply
              </button>
            ) : (
              <button
                onClick={onStart}
                disabled={busy}
                className="min-h-[56px] rounded-xl border border-orange-400/30 bg-orange-500/20 text-base"
              >
                Start
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onNotToday}
                disabled={busy}
                className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base"
              >
                Not today
              </button>
              <button
                onClick={onTurnOffAll}
                disabled={busy}
                className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base"
              >
                Turn off
              </button>
            </div>
            {followUp && (
              <button
                onClick={onDropFollowUp}
                disabled={busy}
                className="min-h-[52px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
              >
                Drop it
              </button>
            )}
          </div>
        </div>
      )}

      {!open && (
        <button
          onClick={onOpen}
          className="w-full min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base text-[#F6F1EA]/80"
          data-testid="open-reminders"
        >
          Reminders
        </button>
      )}

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50 bg-[#141210] text-[#F6F1EA] px-4 py-6 overflow-y-auto">
        <div
          className="max-w-lg mx-auto rounded-2xl border border-[#F6F1EA]/10 bg-[#141210] p-4 space-y-4"
          data-testid="reminders-panel"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-serif">Reminders</h3>
            <button
              onClick={onClose}
              className="min-h-[52px] min-w-[72px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] px-3 text-sm"
            >
              Close
            </button>
          </div>
          <p className="text-sm text-[#F6F1EA]/55">Off until you turn them on. No streaks. Skip any day.</p>

          <ToggleRow
            label="Daily check-in"
            on={kindOn(reminders, "daily_checkin")}
            onToggle={(next) => onToggleKind("daily_checkin", next)}
          />
          <ToggleRow
            label="Guided session"
            on={kindOn(reminders, "guided_session")}
            onToggle={(next) => onToggleKind("guided_session", next)}
          />
          {kindOn(reminders, "guided_session") && (
            <div className="grid gap-2">
              {GUIDED_SESSION_CATALOG.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onSessionType(item.id)}
                  className={`min-h-[52px] rounded-xl border px-4 text-left text-sm ${
                    sessionType === item.id
                      ? "border-orange-400/40 bg-orange-500/15"
                      : "border-[#F6F1EA]/10 bg-white/[0.05]"
                  }`}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
          <ToggleRow
            label="Gentle follow-ups"
            on={kindOn(reminders, "memory_followup")}
            onToggle={(next) => onToggleKind("memory_followup", next)}
          />

          <div className="space-y-2">
            <p className="text-sm text-[#B8AFA6]">Time</p>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_TIMES.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => onPresetTime(preset.time)}
                  className={`min-h-[56px] rounded-xl border text-sm ${
                    time === preset.time
                      ? "border-orange-400/40 bg-orange-500/15"
                      : "border-[#F6F1EA]/10 bg-white/[0.05]"
                  }`}
                >
                  <div>{preset.label}</div>
                  <div className="text-xs text-[#877E75]">{preset.time}</div>
                </button>
              ))}
            </div>
            <label className="block text-sm text-[#B8AFA6]">
              Other time
              <input
                type="time"
                value={time}
                onChange={(event) => onCustomTime(event.target.value)}
                className="mt-1 w-full min-h-[52px] bg-[#24201C] border border-[#F6F1EA]/10 rounded-xl px-3 py-3 text-base"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-sm text-[#B8AFA6]">Where to nudge</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onChannel("in_app")}
                className={`min-h-[52px] rounded-xl border text-sm ${
                  channel === "in_app"
                    ? "border-orange-400/40 bg-orange-500/15"
                    : "border-[#F6F1EA]/10 bg-white/[0.05]"
                }`}
              >
                In the app
              </button>
              <button
                onClick={() => onChannel("email")}
                className={`min-h-[52px] rounded-xl border text-sm ${
                  channel === "email"
                    ? "border-orange-400/40 bg-orange-500/15"
                    : "border-[#F6F1EA]/10 bg-white/[0.05]"
                }`}
              >
                Email
              </button>
            </div>
          </div>

          <button
            onClick={onTurnOffAll}
            disabled={busy || !anyOn}
            className="w-full min-h-[56px] rounded-xl border border-orange-400/30 bg-orange-500/15 text-base disabled:opacity-40"
            data-testid="turn-off-all-reminders"
          >
            Turn off all reminders
          </button>
        </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function ToggleRow({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      onClick={() => onToggle(!on)}
      className="w-full min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] px-4 flex items-center justify-between text-left"
      aria-pressed={on}
    >
      <span className="text-base">{label}</span>
      <span className={`text-sm ${on ? "text-orange-200" : "text-[#877E75]"}`}>{on ? "On" : "Off"}</span>
    </button>
  );
}
