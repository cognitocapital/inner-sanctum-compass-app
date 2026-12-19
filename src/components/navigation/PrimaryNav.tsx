import { Link, useLocation } from "react-router-dom";
import { Sparkles, HeartPulse, Activity, MessageCircle, BookOpen, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = {
  to: string;
  label: string;
  Icon: typeof Sparkles;
  match: (path: string) => boolean;
};

const TABS: Tab[] = [
  { to: "/today",        label: "Today",     Icon: Sparkles,       match: (p) => p === "/today" || p === "/dashboard" || p === "/phoenix-path" || p.startsWith("/quest") },
  { to: "/practice",     label: "Practice",  Icon: HeartPulse,     match: (p) => p.startsWith("/practice") || p.startsWith("/breathing") || p.startsWith("/soundscapes") || p.startsWith("/cold-exposure") || p.startsWith("/mind") || p.startsWith("/gratitude") || p.startsWith("/daily-protocol") },
  { to: "/progress",     label: "Progress",  Icon: Activity,       match: (p) => p.startsWith("/progress") || p.startsWith("/insights") || p.startsWith("/brain-compass") || p.startsWith("/incog") || p.startsWith("/neuro-rehab") || p.startsWith("/tbi-programs") },
  { to: "/ai-companion", label: "Companion", Icon: MessageCircle,  match: (p) => p.startsWith("/ai-companion") },
  { to: "/book",         label: "Book",      Icon: BookOpen,       match: (p) => p.startsWith("/book") || p.startsWith("/chapter-") || p === "/dedication" || p === "/disclaimer" || p === "/prologue" || p === "/introduction" || p === "/resources" },
];

// Hide the primary nav on public entry surfaces.
const HIDE_ON = new Set<string>(["/", "/auth"]);

export const PrimaryNav = () => {
  const { pathname } = useLocation();
  if (HIDE_ON.has(pathname)) return null;

  return (
    <>
      <aside
        data-testid="desktop-sidebar"
        aria-label="Primary"
        className="hidden lg:flex fixed inset-y-0 left-0 z-50 w-60 flex-col bg-[#181512] border-r border-[#F6F1EA]/8"
      >
        <div className="px-5 pt-7 pb-6">
          <Link to="/today" className="flex items-center gap-3 min-h-[48px]">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D97742]/12 text-[#D97742] font-serif text-lg">
              P
            </span>
            <span>
              <span className="block font-serif text-lg text-[#F6F1EA] leading-tight">Phoenix</span>
              <span className="block text-xs text-[#877E75]">What a Journey</span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 px-3 space-y-1" aria-label="Rooms">
          {TABS.map(({ to, label, Icon, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3 py-3 min-h-[48px] transition-colors",
                  active
                    ? "bg-[#D97742]/12 text-[#F6F1EA]"
                    : "text-[#B8AFA6] hover:bg-[#24201C] hover:text-[#F6F1EA]",
                )}
              >
                <span
                  className={cn(
                    "h-8 w-1 rounded-full",
                    active ? "bg-[#D97742]" : "bg-transparent",
                  )}
                  aria-hidden="true"
                />
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-sm font-medium">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="px-3 pb-6">
          <Link
            to="/settings"
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-2xl px-3 py-3 min-h-[48px] transition-colors",
              pathname.startsWith("/settings")
                ? "bg-[#D97742]/12 text-[#F6F1EA]"
                : "text-[#B8AFA6] hover:bg-[#24201C] hover:text-[#F6F1EA]",
            )}
          >
            <span
              className={cn(
                "h-8 w-1 rounded-full",
                pathname.startsWith("/settings") ? "bg-[#D97742]" : "bg-transparent",
              )}
              aria-hidden="true"
            />
            <Settings size={18} strokeWidth={1.8} />
            <span className="text-sm font-medium">Settings</span>
          </Link>
        </div>
      </aside>

      <nav
        aria-label="Primary"
        data-testid="primary-nav"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#1D1A17]/92 backdrop-blur-xl border-t border-[rgba(246,241,234,0.10)]"
      >
        <div className="flex items-center justify-around py-2 px-2 safe-area-pb max-w-2xl mx-auto">
          {TABS.map(({ to, label, Icon, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 px-3 py-2 rounded-2xl transition-colors min-w-[60px] min-h-[52px]",
                  active
                    ? "text-[#1A1410] bg-terracotta"
                    : "text-cream-muted hover:text-cream",
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-[11px] font-medium">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};

export default PrimaryNav;
