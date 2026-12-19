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
  <Card className="p-3 bg-gray-900/60 border-orange-500/20 hover:border-orange-400/50 transition-colors flex items-center justify-between gap-3">
    <Link to={entry.to} className="flex-1 min-h-[48px] flex items-center text-white font-medium leading-snug">
      {entry.label}
    </Link>
    <Button
      variant="ghost"
      size="sm"
      onClick={() => openAudiobook(entry.chapterId)}
      className="text-orange-300 hover:text-orange-200 min-h-[44px] min-w-[44px]"
      aria-label={`Listen to ${entry.label}`}
    >
      <Headphones size={16} />
    </Button>
  </Card>
);

const BookRoom = () => {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-950 to-gray-900 pb-24 px-4 pt-8">
      <SEOHead
        title="Book — What a Journey"
        description="Read or listen to the memoir: prologue, introduction, and chapters 1–21."
        path="/book"
      />
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-white flex items-center gap-2">
            <BookOpen size={22} className="text-orange-400" />
            Book
          </h1>
          <p className="text-sm text-gray-400">The memoir behind the platform.</p>
          <Button
            onClick={() => openAudiobook("dedication")}
            className="bg-orange-500 hover:bg-orange-600 text-white min-h-[48px]"
          >
            <Headphones size={16} className="mr-2" /> Listen to Audiobook
          </Button>
        </header>

        <Card className="p-4 bg-gray-900/60 border-orange-500/25 space-y-3">
          <p className="text-sm text-white/70 leading-relaxed">
            Chapter 16 practices sit with Phoenix. One tap opens Guided Sessions.
          </p>
          <Button asChild className="w-full min-h-[56px] bg-orange-500 hover:bg-orange-400 text-white">
            <Link to="/ai-companion?sessions=1" data-testid="book-guided-sessions">
              <MessageCircle size={18} className="mr-2" />
              Open Guided Sessions
            </Link>
          </Button>
        </Card>

        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-wider text-orange-400/80 font-semibold">Front Matter</h2>
          <div className="grid gap-2">
            {FRONT_MATTER.map((e) => <Row key={e.to} entry={e} />)}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-wider text-orange-400/80 font-semibold">Chapters</h2>
          <div className="grid gap-2" data-testid="book-chapter-list">
            {CHAPTERS.map((e) => <Row key={e.to} entry={e} />)}
          </div>
        </section>
      </div>
    </div>
  );
};

export default BookRoom;
