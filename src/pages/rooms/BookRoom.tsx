import { Link } from "react-router-dom";
import { Headphones, BookOpen, MessageCircle } from "lucide-react";
import SEOHead from "@/components/seo/SEOHead";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MEMOIR_CHAPTERS, memoirChapterLabel } from "@/data/memoirChapters";

type Entry = { to: string; label: string; chapterId: string };

// TODO (open call B): the unified Journal ("My Phoenix Chapters") will be wired
// into this room and/or Today in Slice 3.
const FRONT_MATTER: Entry[] = [
  { to: "/dedication",   label: "Dedication",   chapterId: "dedication" },
  { to: "/disclaimer",   label: "Disclaimer",   chapterId: "disclaimer" },
  { to: "/prologue",     label: "Prologue",     chapterId: "prologue" },
  { to: "/introduction", label: "Introduction", chapterId: "introduction" },
];

const CHAPTERS: Entry[] = MEMOIR_CHAPTERS.map((chapter) => ({
  to: chapter.to,
  label: memoirChapterLabel(chapter),
  chapterId: chapter.chapterId,
}));

const openAudiobook = (chapterId?: string) => {
  const opener = (window as Window & { openAudiobook?: (chapterId?: string) => void }).openAudiobook;
  if (typeof window !== "undefined" && opener) {
    opener(chapterId);
  }
};

const Row = ({ entry }: { entry: Entry }) => (
  <Card className="p-3 bg-[#1D1A17] border-[rgba(246,241,234,0.10)] hover:border-terracotta/35 transition-colors flex items-center justify-between gap-3">
    <Link to={entry.to} className="flex-1 min-h-[48px] flex items-center text-cream font-medium leading-snug">
      {entry.label}
    </Link>
    <Button
      variant="ghost"
      size="sm"
      onClick={() => openAudiobook(entry.chapterId)}
      className="text-terracotta-soft hover:text-cream min-h-[48px] min-w-[48px]"
      aria-label={`Listen to ${entry.label}`}
    >
      <Headphones size={16} />
    </Button>
  </Card>
);

const BookRoom = () => {
  return (
    <div className="min-h-screen bg-canvas text-cream">
      <SEOHead
        title="Book — What a Journey"
        description="Read or listen to the memoir: prologue, introduction, and chapters 1–21."
        path="/book"
      />
      <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-7">
        <header className="space-y-3">
          <h1 className="text-3xl font-serif text-cream flex items-center gap-2">
            <BookOpen size={22} className="text-terracotta-soft" />
            Book
          </h1>
          <p className="text-base text-cream-muted">The memoir behind the platform.</p>
          <Button
            onClick={() => openAudiobook("dedication")}
            className="bg-terracotta hover:bg-terracotta-soft text-[#1A1410] min-h-[48px] font-semibold"
          >
            <Headphones size={16} className="mr-2" /> Listen to Audiobook
          </Button>
        </header>

        <Card className="p-5 bg-[#1D1A17] border-[rgba(246,241,234,0.10)] space-y-4">
          <p className="text-base text-cream-muted leading-relaxed">
            Chapter 16 practices sit with Phoenix. One tap opens Guided Sessions.
          </p>
          <Button asChild className="w-full min-h-[56px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] font-semibold">
            <Link to="/ai-companion?sessions=1" data-testid="book-guided-sessions">
              <MessageCircle size={18} className="mr-2" />
              Open Guided Sessions
            </Link>
          </Button>
        </Card>

        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-[0.18em] text-terracotta-soft font-medium">Front Matter</h2>
          <div className="grid gap-2">
            {FRONT_MATTER.map((e) => <Row key={e.to} entry={e} />)}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-[0.18em] text-terracotta-soft font-medium">Chapters</h2>
          <div className="grid gap-2" data-testid="book-chapter-list">
            {CHAPTERS.map((e) => <Row key={e.to} entry={e} />)}
          </div>
        </section>
      </div>
    </div>
  );
};

export default BookRoom;
