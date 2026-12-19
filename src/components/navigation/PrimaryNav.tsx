import { Link, useLocation } from "react-router-dom";
import { Sparkles, HeartPulse, Activity, MessageCircle, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = {
  to: string;
  label: string;
  Icon: typeof Sparkles;
  match: (path: string) => boolean;
};

const TABS: Tab[] = [
  { to: "/today",        label: "Today",     Icon: Sparkles,       match: (p) => p === "/today" || p === "/dashboard" || p === "/phoenix-path" || p.startsWith("/quest") },
  { to: "/practice",     label: "Practice",  Icon: HeartPulse,     match: (p) => p.startsWith("/practice") },
  { to: "/progress",     label: "Progress",  Icon: Activity,       match: (p) => p.startsWith("/progress") },
  { to: "/ai-companion", label: "Companion", Icon: MessageCircle,  match: (p) => p.startsWith("/ai-companion") },
  { to: "/book",         label: "Book",      Icon: BookOpen,       match: (p) => p.startsWith("/book") },
];

// Hide the primary nav on public entry surfaces.
const HIDE_ON = new Set<string>(["/", "/auth"]);

export const PrimaryNav = () => {
  const { pathname } = useLocation();
  if (HIDE_ON.has(pathname)) return null;

  return (
    <nav
      aria-label="Primary"
      data-testid="primary-nav"
      className="fixed bottom-0 left-0 right-0 z-50 bg-[#1D1A17]/92 backdrop-blur-xl border-t border-[rgba(246,241,234,0.10)]"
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
                  : "text-cream-muted hover:text-cream"
              )}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span className="text-[11px] font-medium">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default PrimaryNav;
