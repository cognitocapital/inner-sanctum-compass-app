import { Link } from "react-router-dom";
import { Wind, Music, Snowflake, Brain } from "lucide-react";
import SEOHead from "@/components/seo/SEOHead";
import { Card } from "@/components/ui/card";
import { ShareMomentButton } from "@/components/share/ShareMomentButton";

type Item = { to: string; label: string; desc: string; Icon: typeof Wind };

const CALM: Item[] = [
  { to: "/breathing",     label: "Breathing",     desc: "Slow, gentle breathing",    Icon: Wind },
  { to: "/soundscapes",   label: "Soundscapes",   desc: "Quiet sound for rest",        Icon: Music },
  { to: "/cold-exposure", label: "Cold Exposure", desc: "Deliberate cold exposure, built safely for recovery", Icon: Snowflake },
];

// TODO (open call A): rehab placement is provisional — Mind here under Train,
// formal rehab modules (ADL / GMT / Spaced Repetition / Speech) may move between
// Practice→Train and Progress→Rehab in a later slice.
const TRAIN: Item[] = [
  { to: "/mind", label: "Mind Training", desc: "Cognitive exercises", Icon: Brain },
];

const Section = ({ title, items }: { title: string; items: Item[] }) => (
  <section className="space-y-3">
    <h2 className="text-sm uppercase tracking-[0.18em] text-terracotta-soft font-medium">{title}</h2>
    <div className="grid gap-3">
      {items.map(({ to, label, desc, Icon }) => (
        <Link key={to} to={to}>
          <Card className="p-4 min-h-[72px] bg-[#1D1A17] border-[rgba(246,241,234,0.10)] hover:border-terracotta/35 transition-colors flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-[#25211D] text-terracotta-soft">
              <Icon size={22} />
            </div>
            <div className="flex-1">
              <div className="text-cream font-medium text-base">{label}</div>
              <div className="text-sm text-cream-muted">{desc}</div>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  </section>
);

const PracticeRoom = () => {
  return (
    <div className="min-h-screen bg-canvas text-cream">
      <SEOHead
        title="Practice — What a Journey"
        description="Self-directed practice: breathing, soundscapes, cold exposure, and cognitive training."
        path="/practice"
      />
      <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-serif text-cream">Practice</h1>
          <p className="text-base text-cream-muted">Calm the system. Train the system.</p>
        </header>
        <Section title="Calm" items={CALM} />
        <Section title="Train" items={TRAIN} />
        <div className="flex justify-center pt-2">
          <ShareMomentButton toolId="practice" label="Share Practice" />
        </div>
      </div>
    </div>
  );
};

export default PracticeRoom;
