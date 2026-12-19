import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, useState } from "react";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SoundscapeProvider } from "@/contexts/SoundscapeContext";
import { GlobalSoundscapePlayer } from "@/components/ui/global-soundscape-player";
import { AppShell } from "./components/layout/AppShell";

const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const PhoenixPath = lazy(() => import("./pages/PhoenixPath"));
const QuestView = lazy(() => import("./pages/QuestView"));
const MyPhoenixChapters = lazy(() => import("./pages/MyPhoenixChapters"));
const Directory = lazy(() => import("./pages/Directory"));
const BreathingExercise = lazy(() => import("./pages/BreathingExercise"));
const ColdExposure = lazy(() => import("./pages/ColdExposure"));
const Dedication = lazy(() => import("./pages/Dedication"));
const Disclaimer = lazy(() => import("./pages/Disclaimer"));
const Prologue = lazy(() => import("./pages/Prologue"));
const Introduction = lazy(() => import("./pages/Introduction"));
const Chapter1 = lazy(() => import("./pages/Chapter1"));
const Chapter2 = lazy(() => import("./pages/Chapter2"));
const Chapter3 = lazy(() => import("./pages/Chapter3"));
const Chapter4 = lazy(() => import("./pages/Chapter4"));
const Chapter5 = lazy(() => import("./pages/Chapter5"));
const Chapter6 = lazy(() => import("./pages/Chapter6"));
const Chapter7 = lazy(() => import("./pages/Chapter7"));
const Chapter8 = lazy(() => import("./pages/Chapter8"));
const Chapter9 = lazy(() => import("./pages/Chapter9"));
const Chapter10 = lazy(() => import("./pages/Chapter10"));
const Chapter11 = lazy(() => import("./pages/Chapter11"));
const Chapter12 = lazy(() => import("./pages/Chapter12"));
const Chapter13 = lazy(() => import("./pages/Chapter13"));
const Chapter14 = lazy(() => import("./pages/Chapter14"));
const Chapter15 = lazy(() => import("./pages/Chapter15"));
const Chapter16 = lazy(() => import("./pages/Chapter16"));
const Chapter17 = lazy(() => import("./pages/Chapter17"));
const Chapter18 = lazy(() => import("./pages/Chapter18"));
const Chapter19 = lazy(() => import("./pages/Chapter19"));
const Chapter20 = lazy(() => import("./pages/Chapter20"));
const Chapter21 = lazy(() => import("./pages/Chapter21"));
const MindTraining = lazy(() => import("./pages/MindTraining"));
const GratitudeJourney = lazy(() => import("./pages/GratitudeJourney"));
const UnwrittenChapters = lazy(() => import("./pages/UnwrittenChapters"));
const Resources = lazy(() => import("./pages/Resources"));
const NotFound = lazy(() => import("./pages/NotFound"));
const INCOG = lazy(() => import("./pages/INCOG"));
const Install = lazy(() => import("./pages/Install"));
const Insights = lazy(() => import("./pages/Insights"));
const Soundscapes = lazy(() => import("./pages/Soundscapes"));
const DailyProtocol = lazy(() => import("./pages/DailyProtocol"));
const AICompanion = lazy(() => import("./pages/AICompanion"));
const BrainCompass = lazy(() => import("./pages/BrainCompass"));
const Settings = lazy(() => import("./pages/Settings"));
const ClinicianPortal = lazy(() => import("./pages/ClinicianPortal"));
const CarerCircle = lazy(() => import("./pages/CarerCircle"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const PracticeRoom = lazy(() => import("./pages/rooms/PracticeRoom"));
const ProgressRoom = lazy(() => import("./pages/rooms/ProgressRoom"));
const BookRoom = lazy(() => import("./pages/rooms/BookRoom"));
const Today = lazy(() => import("./pages/Today"));
const GlobalAudiobookPlayer = lazy(() =>
  import("@/components/ui/global-audiobook-player").then((mod) => ({
    default: mod.GlobalAudiobookPlayer,
  })),
);

const queryClient = new QueryClient();

function RouteFallback() {
  return (
    <div
      className="min-h-screen bg-canvas text-cream-muted flex items-center justify-center"
      role="status"
      aria-live="polite"
      data-testid="route-fallback"
    >
      <p className="font-serif italic text-sm">One moment…</p>
    </div>
  );
}

// Create a context for audiobook visibility
export const useAudiobookPlayer = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [startChapter, setStartChapter] = useState("dedication");

  const showPlayer = (chapterId?: string) => {
    if (chapterId) setStartChapter(chapterId);
    setIsVisible(true);
  };

  const hidePlayer = () => setIsVisible(false);

  return { isVisible, startChapter, showPlayer, hidePlayer };
};

const AppContent = () => {
  const [audiobookVisible, setAudiobookVisible] = useState(false);
  const [startChapterId, setStartChapterId] = useState("dedication");
  const [autoPlayOnOpen, setAutoPlayOnOpen] = useState(false);

  // Expose global function for opening audiobook
  if (typeof window !== "undefined") {
    (window as Window & { openAudiobook?: (chapterId?: string) => void }).openAudiobook = (chapterId?: string) => {
      if (chapterId) setStartChapterId(chapterId);
      setAutoPlayOnOpen(true);
      setAudiobookVisible(true);
    };
  }

  return (
    <>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppShell>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public routes - accessible without auth */}
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />

            {/* Book content - accessible without auth (guest friendly) */}
            <Route path="/dedication" element={<Dedication />} />
            <Route path="/disclaimer" element={<Disclaimer />} />
            <Route path="/prologue" element={<Prologue />} />
            <Route path="/introduction" element={<Introduction />} />
            <Route path="/chapter-1" element={<Chapter1 />} />
            <Route path="/chapter-2" element={<Chapter2 />} />
            <Route path="/chapter-3" element={<Chapter3 />} />
            <Route path="/chapter-4" element={<Chapter4 />} />
            <Route path="/chapter-5" element={<Chapter5 />} />
            <Route path="/chapter-6" element={<Chapter6 />} />
            <Route path="/chapter-7" element={<Chapter7 />} />
            <Route path="/chapter-8" element={<Chapter8 />} />
            <Route path="/chapter-9" element={<Chapter9 />} />
            <Route path="/chapter-10" element={<Chapter10 />} />
            <Route path="/chapter-11" element={<Chapter11 />} />
            <Route path="/chapter-12" element={<Chapter12 />} />
            <Route path="/chapter-13" element={<Chapter13 />} />
            <Route path="/chapter-14" element={<Chapter14 />} />
            <Route path="/chapter-15" element={<Chapter15 />} />
            <Route path="/chapter-16" element={<Chapter16 />} />
            <Route path="/chapter-17" element={<Chapter17 />} />
            <Route path="/chapter-18" element={<Chapter18 />} />
            <Route path="/chapter-19" element={<Chapter19 />} />
            <Route path="/chapter-20" element={<Chapter20 />} />
            <Route path="/chapter-21" element={<Chapter21 />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/circle" element={<CarerCircle />} />
            <Route path="/install" element={<Install />} />
            <Route path="/soundscapes" element={<Soundscapes />} />
            <Route path="/brain-compass" element={<BrainCompass />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />

            {/* Protected routes - require auth or guest mode */}
            <Route path="/daily-protocol" element={
              <ProtectedRoute>
                <DailyProtocol />
              </ProtectedRoute>
            } />
            <Route path="/dashboard" element={<Navigate to="/today" replace />} />
            <Route path="/phoenix-path" element={
              <ProtectedRoute>
                <PhoenixPath />
              </ProtectedRoute>
            } />
            <Route path="/quest/:questKey" element={
              <ProtectedRoute>
                <QuestView />
              </ProtectedRoute>
            } />
            <Route path="/my-chapters" element={
              <ProtectedRoute>
                <MyPhoenixChapters />
              </ProtectedRoute>
            } />
            <Route path="/directory" element={<Directory />} />
            <Route path="/breathing" element={
              <ProtectedRoute>
                <BreathingExercise />
              </ProtectedRoute>
            } />
            <Route path="/cold-exposure" element={
              <ProtectedRoute>
                <ColdExposure />
              </ProtectedRoute>
            } />
            <Route path="/neuro-rehab" element={
              <ProtectedRoute>
                <INCOG />
              </ProtectedRoute>
            } />
            <Route path="/tbi-programs" element={
              <ProtectedRoute>
                <INCOG />
              </ProtectedRoute>
            } />
            <Route path="/incog" element={
              <ProtectedRoute>
                <INCOG />
              </ProtectedRoute>
            } />
            <Route path="/mind" element={
              <ProtectedRoute>
                <MindTraining />
              </ProtectedRoute>
            } />
            <Route path="/gratitude" element={
              <ProtectedRoute>
                <GratitudeJourney />
              </ProtectedRoute>
            } />
            <Route path="/unwritten" element={
              <ProtectedRoute>
                <UnwrittenChapters />
              </ProtectedRoute>
            } />
            <Route path="/insights" element={
              <ProtectedRoute>
                <Insights />
              </ProtectedRoute>
            } />
            <Route path="/ai-companion" element={
              <ProtectedRoute>
                <AICompanion />
              </ProtectedRoute>
            } />
            <Route path="/settings" element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            } />
            <Route path="/clinician" element={
              <ProtectedRoute>
                <ClinicianPortal />
              </ProtectedRoute>
            } />
            <Route path="/practice" element={
              <ProtectedRoute>
                <PracticeRoom />
              </ProtectedRoute>
            } />
            <Route path="/progress" element={
              <ProtectedRoute>
                <ProgressRoom />
              </ProtectedRoute>
            } />
            <Route path="/book" element={
              <ProtectedRoute>
                <BookRoom />
              </ProtectedRoute>
            } />
            <Route path="/today" element={
              <ProtectedRoute>
                <Today />
              </ProtectedRoute>
            } />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <GlobalSoundscapePlayer />
        </AppShell>
      </BrowserRouter>

      {/* Global Audiobook Player — loaded only when opened */}
      {audiobookVisible && (
        <Suspense fallback={null}>
          <GlobalAudiobookPlayer
            isVisible={audiobookVisible}
            onClose={() => { setAudiobookVisible(false); setAutoPlayOnOpen(false); }}
            startChapterId={startChapterId}
            autoPlay={autoPlayOnOpen}
          />
        </Suspense>
      )}
    </>
  );
};

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <SoundscapeProvider>
            <AppContent />
          </SoundscapeProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
