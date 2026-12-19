import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareMomentButton } from "@/components/share/ShareMomentButton";
import {
  nextMemoirChapter,
  previousMemoirChapter,
} from "@/data/memoirChapters";

type ChapterEndNavProps = {
  chapterNumber: number;
};

export function ChapterEndNav({ chapterNumber }: ChapterEndNavProps) {
  const previous = previousMemoirChapter(chapterNumber);
  const next = nextMemoirChapter(chapterNumber);

  return (
    <div
      data-testid={`chapter-${chapterNumber}-end`}
      className="flex flex-col gap-3 mt-14 pt-8 border-t border-[#F6F1EA]/10"
    >
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
      {previous ? (
        <Button
          asChild
          variant="ghost"
          className="min-h-[48px] text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#1D1A17]"
        >
          <Link to={previous.to}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Previous
          </Link>
        </Button>
      ) : (
        <Button
          asChild
          variant="ghost"
          className="min-h-[48px] text-[#B8AFA6] hover:text-[#F6F1EA] hover:bg-[#1D1A17]"
        >
          <Link to="/book">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to the Book
          </Link>
        </Button>
      )}

      {next ? (
        <Button
          asChild
          className="min-h-[56px] bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-medium"
        >
          <Link to={next.to} data-testid="chapter-next-step">
            Next: {next.title}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      ) : (
        <Button
          asChild
          className="min-h-[56px] bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-medium"
        >
          <Link to="/book" data-testid="chapter-next-step">
            Back to the Book
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      )}
      </div>
      <div className="flex justify-center">
        <ShareMomentButton chapterNumber={chapterNumber} label="Share this chapter" />
      </div>
    </div>
  );
}

export default ChapterEndNav;
