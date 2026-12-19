/**
 * Memoir chapter titles copied from the existing chapter pages
 * (`ChapterSchema title` / SEO titles). Do not invent titles.
 */
export type MemoirChapter = {
  number: number;
  title: string;
  to: string;
  chapterId: string;
};

export const MEMOIR_CHAPTERS: MemoirChapter[] = [
  { number: 1, title: "Australia Day", to: "/chapter-1", chapterId: "chapter-1" },
  { number: 2, title: "Hospital Daze", to: "/chapter-2", chapterId: "chapter-2" },
  { number: 3, title: "The Gun to My Head", to: "/chapter-3", chapterId: "chapter-3" },
  { number: 4, title: "Finding My Footing", to: "/chapter-4", chapterId: "chapter-4" },
  { number: 5, title: "Choose Your Own Adventure", to: "/chapter-5", chapterId: "chapter-5" },
  { number: 6, title: "The Roller Coaster", to: "/chapter-6", chapterId: "chapter-6" },
  { number: 7, title: "Mind Games", to: "/chapter-7", chapterId: "chapter-7" },
  { number: 8, title: "Nourishing the Body", to: "/chapter-8", chapterId: "chapter-8" },
  { number: 9, title: "The Business Dilemma", to: "/chapter-9", chapterId: "chapter-9" },
  { number: 10, title: "A New Chapter", to: "/chapter-10", chapterId: "chapter-10" },
  { number: 11, title: "The Inner Work", to: "/chapter-11", chapterId: "chapter-11" },
  { number: 12, title: "Reclaiming Independence", to: "/chapter-12", chapterId: "chapter-12" },
  { number: 13, title: "The Power of Gratitude", to: "/chapter-13", chapterId: "chapter-13" },
  { number: 14, title: "The Universe's Message", to: "/chapter-14", chapterId: "chapter-14" },
  { number: 15, title: "Still Standing", to: "/chapter-15", chapterId: "chapter-15" },
  { number: 16, title: "Looking Forward", to: "/chapter-16", chapterId: "chapter-16" },
  { number: 17, title: "The Torch Rekindled", to: "/chapter-17", chapterId: "chapter-17" },
  { number: 18, title: "Unwritten Chapters", to: "/chapter-18", chapterId: "chapter-18" },
  { number: 19, title: "A New Resource", to: "/chapter-19", chapterId: "chapter-19" },
  { number: 20, title: "The Next Page", to: "/chapter-20", chapterId: "chapter-20" },
  { number: 21, title: "Acknowledgments", to: "/chapter-21", chapterId: "chapter-21" },
];

export function memoirChapterLabel(chapter: MemoirChapter): string {
  return `${chapter.number}. ${chapter.title}`;
}

export function nextMemoirChapter(chapterNumber: number): MemoirChapter | null {
  return MEMOIR_CHAPTERS.find((chapter) => chapter.number === chapterNumber + 1) ?? null;
}

export function previousMemoirChapter(chapterNumber: number): MemoirChapter | null {
  return MEMOIR_CHAPTERS.find((chapter) => chapter.number === chapterNumber - 1) ?? null;
}
