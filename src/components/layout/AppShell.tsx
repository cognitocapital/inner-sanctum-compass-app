import { useLocation } from "react-router-dom";
import { PrimaryNav } from "@/components/navigation/PrimaryNav";

const FULL_BLEED = new Set(["/", "/auth"]);

export const AppShell = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  const fullBleed = FULL_BLEED.has(pathname);

  if (fullBleed) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-[#141210] text-[#F6F1EA]" data-testid="app-shell">
      <PrimaryNav />
      <div className="lg:pl-60 pb-24 lg:pb-0 min-h-screen">
        {children}
      </div>
    </div>
  );
};

export default AppShell;
