import { useState } from "react";
import { Link } from "react-router-dom";
import type { CompanionActionCard } from "@/lib/companion/types";
import { InlineBreather } from "./InlineBreather";

export function CompanionActionCards({
  cards,
  onSaveNote,
  onOpenAppointment,
  onStartGuided,
}: {
  cards: CompanionActionCard[];
  onSaveNote: (note: string) => void;
  onOpenAppointment: () => void;
  onStartGuided: (sessionType?: string) => void;
}) {
  if (!cards.length) return null;
  return (
    <div className="mt-3 space-y-3" data-testid="companion-action-cards">
      {cards.slice(0, 2).map((card) => (
        <ActionCard
          key={`${card.type}-${card.title}`}
          card={card}
          onSaveNote={onSaveNote}
          onOpenAppointment={onOpenAppointment}
          onStartGuided={onStartGuided}
        />
      ))}
    </div>
  );
}

function ActionCard({
  card,
  onSaveNote,
  onOpenAppointment,
  onStartGuided,
}: {
  card: CompanionActionCard;
  onSaveNote: (note: string) => void;
  onOpenAppointment: () => void;
  onStartGuided: (sessionType?: string) => void;
}) {
  const [draft, setDraft] = useState(card.noteDraft || "");
  const [saved, setSaved] = useState(false);

  return (
    <div
      className="rounded-2xl border border-terracotta/35 bg-[#1D1A17] p-3 space-y-2"
      data-testid={`action-card-${card.type}`}
    >
      <p className="text-sm font-medium text-cream">{card.title}</p>
      {card.type !== "breather" && <p className="text-sm text-cream-muted leading-relaxed">{card.body}</p>}

      {card.type === "breather" && <InlineBreather durationSeconds={card.durationSeconds || 120} />}

      {card.type === "save_note" && (
        <div className="space-y-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="The thought you want held"
            data-testid="save-note-input"
            className="w-full min-h-[48px] rounded-2xl border border-[rgba(246,241,234,0.10)] bg-[#25211D] px-3 text-sm text-cream placeholder:text-cream-muted"
          />
          <button
            type="button"
            data-testid="save-note-button"
            disabled={!draft.trim() || saved}
            onClick={() => {
              onSaveNote(draft.trim());
              setSaved(true);
            }}
            className="w-full min-h-[48px] rounded-2xl bg-terracotta text-[#1A1410] text-sm font-medium disabled:opacity-40"
          >
            {saved ? "Saved to your notes" : card.cta}
          </button>
        </div>
      )}

      {card.type === "book_chapter" && card.chapterTo && (
        <Link
          to={card.chapterTo}
          data-testid="book-chapter-link"
          className="flex min-h-[48px] items-center justify-center rounded-2xl border border-terracotta/30 bg-terracotta/15 text-sm text-cream"
        >
          {card.cta}
        </Link>
      )}

      {card.type === "appointment_prep" && (
        <button
          type="button"
          data-testid="appointment-prep-button"
          onClick={onOpenAppointment}
          className="w-full min-h-[48px] rounded-2xl border border-terracotta/30 bg-terracotta/15 text-sm text-cream"
        >
          {card.cta}
        </button>
      )}

      {card.type === "guided_session" && (
        <button
          type="button"
          data-testid="guided-session-button"
          onClick={() => onStartGuided(card.sessionType)}
          className="w-full min-h-[48px] rounded-2xl border border-terracotta/30 bg-terracotta/15 text-sm text-cream"
        >
          {card.cta}
        </button>
      )}
    </div>
  );
}

export function SuggestedReplyChips({
  replies,
  onPick,
}: {
  replies: string[];
  onPick: (reply: string) => void;
}) {
  if (!replies.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2" data-testid="suggested-replies">
      {replies.slice(0, 3).map((reply) => (
        <button
          key={reply}
          type="button"
          data-testid={`suggested-reply-${reply}`}
          onClick={() => onPick(reply)}
          className="min-h-[48px] rounded-full border border-[rgba(246,241,234,0.12)] bg-[#25211D] px-4 text-sm text-cream"
        >
          {reply}
        </button>
      ))}
    </div>
  );
}

export function PhoenixThinking() {
  return (
    <div className="flex justify-start" data-testid="phoenix-thinking">
      <div className="bg-[#25211D] border border-[rgba(246,241,234,0.12)] rounded-3xl rounded-bl-lg px-4 py-3 flex items-center gap-2">
        <span className="flex gap-1" aria-hidden>
          <span className="h-2 w-2 rounded-full bg-terracotta-soft animate-pulse" />
          <span className="h-2 w-2 rounded-full bg-terracotta-soft animate-pulse [animation-delay:150ms]" />
          <span className="h-2 w-2 rounded-full bg-terracotta-soft animate-pulse [animation-delay:300ms]" />
        </span>
        <span className="text-sm text-cream-muted">Phoenix is thinking...</span>
      </div>
    </div>
  );
}
