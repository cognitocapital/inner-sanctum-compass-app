import { Card, CardContent } from "@/components/ui/card";
import { WIM_HOF_LINKS } from "@/lib/coldExposure/protocol";

const LINKS = [
  { href: WIM_HOF_LINKS.official, label: "Wim Hof Method — Official Site" },
  { href: WIM_HOF_LINKS.practice, label: "Wim Hof Method — How to Start Practising" },
  { href: WIM_HOF_LINKS.youtube, label: "Wim Hof — Official YouTube Channel" },
] as const;

export function WimHofAttribution() {
  return (
    <Card className="bg-[#1D1A17] border-[#F6F1EA]/10" data-testid="wim-hof-attribution">
      <CardContent className="p-5 sm:p-6 space-y-3">
        <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Inspiration</p>
        <h2 className="font-serif text-2xl text-[#F6F1EA]">Wim Hof, the OG</h2>
        <p className="text-sm text-[#B8AFA6] leading-relaxed">
          Wim Hof is the OG pioneer who inspired Michael&apos;s own cold exposure practice.
          This coach is a lived-experience adaptation for recovery — calm, gradual, and safety-first.
          Learn the original method from Wim himself.
        </p>
        <ul className="space-y-2 pt-1">
          {LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-[#D97742] hover:text-[#E48957] underline-offset-4 hover:underline"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
