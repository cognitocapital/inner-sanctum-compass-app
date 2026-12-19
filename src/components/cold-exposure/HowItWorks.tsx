import { Card, CardContent } from "@/components/ui/card";

const STEPS = [
  {
    n: "1",
    title: "Dry breath prep and retention, seated",
    cue: "Sit or lie down on dry land. Breathe, then hold calmly. Never in or near water.",
  },
  {
    n: "2",
    title: "Phone down, then enter the cold",
    cue: "Put the phone down. Step into the cold shower or plunge. Take a long, slow exhale.",
  },
  {
    n: "3",
    title: "Steady shoulders, then warm up naturally",
    cue: "Drop the shoulders, keep breathing, then dry off and warm up without rushing.",
  },
] as const;

export function HowItWorks() {
  return (
    <section className="space-y-3" data-testid="how-it-works">
      <h2 className="font-serif text-2xl text-[#F6F1EA]">How it works</h2>
      <p className="text-sm text-[#B8AFA6] leading-relaxed">
        Three calm steps. Breath stays on dry land. Cold stays gradual.
      </p>
      <div className="grid gap-3">
        {STEPS.map((step) => (
          <Card key={step.n} className="bg-[#1D1A17] border-[#F6F1EA]/10">
            <CardContent className="p-4 flex gap-4 items-start">
              <div className="h-12 w-12 shrink-0 rounded-full bg-[#7FA88C]/15 border border-[#7FA88C]/30 flex items-center justify-center font-serif text-xl text-[#7FA88C]">
                {step.n}
              </div>
              <div className="space-y-1">
                <h3 className="font-medium text-[#F6F1EA]">{step.title}</h3>
                <p className="text-sm text-[#B8AFA6] leading-relaxed">{step.cue}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
