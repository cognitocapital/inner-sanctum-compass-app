import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  APPOINTMENT_PERIODS,
  APPOINTMENT_SUMMARY_DISCLAIMER,
  type AppointmentPeriodDays,
  type AppointmentSummary,
  type AppointmentSummaryDraft,
} from "@/lib/companion/appointmentSummary";
import type { ClinicianLink } from "@/lib/companion/types";

interface AppointmentSummaryPanelProps {
  open: boolean;
  busy: boolean;
  draft: AppointmentSummaryDraft | null;
  summary: AppointmentSummary | null;
  markdown: string;
  questionsText: string;
  reviewConfirmed: boolean;
  linkedClinician: ClinicianLink | null;
  statusMessage: string | null;
  onOpen: () => void;
  onClose: () => void;
  onGenerate: (periodDays: AppointmentPeriodDays) => void;
  onMarkdownChange: (value: string) => void;
  onQuestionsChange: (value: string) => void;
  onRemoveNote: (noteId: string) => void;
  onEditNote: (noteId: string, content: string) => void;
  onConfirmReview: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onShare: () => void;
  onRevoke: () => void;
}

export function AppointmentSummaryPanel({
  open,
  busy,
  draft,
  summary,
  markdown,
  questionsText,
  reviewConfirmed,
  linkedClinician,
  statusMessage,
  onOpen,
  onClose,
  onGenerate,
  onMarkdownChange,
  onQuestionsChange,
  onRemoveNote,
  onEditNote,
  onConfirmReview,
  onCopy,
  onDownload,
  onShare,
  onRevoke,
}: AppointmentSummaryPanelProps) {
  const canShare = Boolean(linkedClinician?.verified && linkedClinician.linked);
  const shared = Boolean(summary?.sharedAt && !summary.revokedAt);
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (statusMessage) statusRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [statusMessage]);

  return (
    <div className="space-y-3">
      {!open && (
        <button
          onClick={onOpen}
          className="w-full min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base text-[#F6F1EA]/80"
          data-testid="open-appointment-summary"
        >
          Appointment notes
        </button>
      )}

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50 bg-[#141210] text-[#F6F1EA] px-4 py-6 overflow-y-auto">
          <div
            className="max-w-lg mx-auto rounded-2xl border border-[#F6F1EA]/10 bg-[#141210] p-4 space-y-4"
            data-testid="appointment-summary-panel"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-serif">Appointment notes</h3>
              <button
                onClick={onClose}
                className="min-h-[52px] min-w-[72px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] px-3 text-sm"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#F6F1EA]/55">
              A plain 1-page note for your own appointment. You can change or delete anything before you share.
            </p>

            <div className="grid grid-cols-3 gap-2">
              {APPOINTMENT_PERIODS.map((days) => (
                <button
                  key={days}
                  onClick={() => onGenerate(days)}
                  disabled={busy}
                  className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
                  data-testid={`generate-summary-${days}`}
                >
                  Last {days} days
                </button>
              ))}
            </div>

            {draft && (
              <div className="space-y-3">
                <p className="text-sm text-[#B8AFA6]">Saved notes — your own words</p>
                {draft.notes.length === 0 ? (
                  <p className="text-sm text-[#877E75]">No saved notes in this window.</p>
                ) : (
                  draft.notes.map((note) => (
                    <div key={note.id} className="rounded-xl border border-[#F6F1EA]/10 p-3 space-y-2">
                      <p className="text-xs text-[#877E75]">{note.attribution}</p>
                      <textarea
                        value={note.content}
                        onChange={(event) => onEditNote(note.id, event.target.value)}
                        className="w-full min-h-[72px] bg-[#24201C] border border-[#F6F1EA]/10 rounded-xl px-3 py-3 text-sm"
                      />
                      <button
                        onClick={() => onRemoveNote(note.id)}
                        className="min-h-[48px] w-full rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-sm"
                        data-testid={`remove-note-${note.id}`}
                      >
                        Remove this note
                      </button>
                    </div>
                  ))
                )}

                <label className="block text-sm text-[#B8AFA6]">
                  Things to bring up
                  <textarea
                    value={questionsText}
                    onChange={(event) => onQuestionsChange(event.target.value)}
                    placeholder="One item per line"
                    className="mt-1 w-full min-h-[88px] bg-[#24201C] border border-[#F6F1EA]/10 rounded-xl px-3 py-3 text-sm"
                    data-testid="appointment-questions"
                  />
                </label>
              </div>
            )}

            {summary && (
              <label className="block text-sm text-[#B8AFA6]">
                Your notes
                <textarea
                  value={markdown}
                  onChange={(event) => onMarkdownChange(event.target.value)}
                  className="mt-1 w-full min-h-[220px] bg-[#24201C] border border-[#F6F1EA]/10 rounded-xl px-3 py-3 text-sm leading-relaxed"
                  data-testid="appointment-summary-editor"
                />
              </label>
            )}

            {summary && (
              <button
                onClick={onConfirmReview}
                disabled={busy}
                className={`w-full min-h-[56px] rounded-xl border text-base ${
                  reviewConfirmed
                    ? "border-orange-400/40 bg-orange-500/20"
                    : "border-[#F6F1EA]/10 bg-white/[0.05]"
                }`}
                data-testid="confirm-appointment-review"
              >
                I've read this and want to share / export
              </button>
            )}

            {statusMessage && (
              <p ref={statusRef} className="text-sm text-orange-100" data-testid="appointment-status">
                {statusMessage}
              </p>
            )}

            {summary && reviewConfirmed && (
              <div className="grid gap-2">
                <button
                  onClick={onCopy}
                  className="min-h-[56px] rounded-xl border border-orange-400/30 bg-orange-500/20 text-base"
                  data-testid="copy-appointment-summary"
                >
                  Copy
                </button>
                <button
                  onClick={onDownload}
                  className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base"
                  data-testid="download-appointment-summary"
                >
                  Download
                </button>
                {canShare && !shared && (
                  <button
                    onClick={onShare}
                    className="min-h-[56px] rounded-xl border border-[#F6F1EA]/10 bg-white/[0.05] text-base"
                    data-testid="share-appointment-summary"
                  >
                    Share with {linkedClinician?.clinicianName || "clinician"}
                  </button>
                )}
                {shared && (
                  <button
                    onClick={onRevoke}
                    className="min-h-[56px] rounded-xl border border-amber-300/30 bg-amber-500/15 text-base"
                    data-testid="revoke-appointment-summary"
                  >
                    Revoke sharing
                  </button>
                )}
              </div>
            )}

            <p className="text-xs text-[#877E75] leading-relaxed">{APPOINTMENT_SUMMARY_DISCLAIMER}</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
