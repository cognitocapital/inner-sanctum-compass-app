import { Flame, Target } from "lucide-react";
import { cn } from "@/lib/utils";

interface MindGamificationProps {
  sessionsLogged: number;
  totalXP: number;
  level: number;
  achievements: Achievement[];
  weeklyGoal: { current: number; target: number };
  className?: string;
}

interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  earned: boolean;
  earnedDate?: string;
  category: "cognitive" | "consistency" | "milestone" | "ninds";
}

export const defaultAchievements: Achievement[] = [
  { id: "first_assessment", name: "First Steps", description: "Complete your first assessment", icon: "star", earned: false, category: "milestone" },
  { id: "week_streak", name: "Consistent Mind", description: "Complete 7 assessments", icon: "flame", earned: false, category: "consistency" },
  { id: "phq9_improve", name: "Mood Rising", description: "PHQ-9 score improved by 3+ points", icon: "trophy", earned: false, category: "cognitive" },
  { id: "moca_normal", name: "Cognitive Champion", description: "Achieve normal MoCA score (26+)", icon: "brain", earned: false, category: "ninds" },
  { id: "game_master", name: "N-Back Master", description: "Score 90%+ on 3-Back game", icon: "zap", earned: false, category: "cognitive" },
  { id: "monthly_streak", name: "Phoenix Rising", description: "Log 30 practices", icon: "crown", earned: false, category: "consistency" },
  { id: "all_assessments", name: "Full Battery", description: "Complete all 4 clinical assessments", icon: "medal", earned: false, category: "milestone" },
  { id: "ninds_target", name: "Steady practice", description: "Keep a gentle weekly rhythm", icon: "target", earned: false, category: "ninds" },
];

export const MindGamification = ({
  sessionsLogged,
  weeklyGoal,
  className,
}: MindGamificationProps) => {
  return (
    <div className={cn("rounded-2xl border border-[#F6F1EA]/10 bg-[#1D1A17] p-6 space-y-5", className)}>
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#877E75]">This week</p>
        <h3 className="font-serif text-2xl text-[#F6F1EA] mt-1">Mind practice</h3>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#24201C] p-4">
          <Flame className="h-5 w-5 text-[#D97742] mb-2" />
          <div className="text-2xl font-serif text-[#F6F1EA]">{sessionsLogged}</div>
          <div className="text-sm text-[#877E75]">Practices logged</div>
        </div>
        <div className="rounded-2xl bg-[#24201C] p-4">
          <Target className="h-5 w-5 text-[#7FA88C] mb-2" />
          <div className="text-2xl font-serif text-[#F6F1EA]">{weeklyGoal.current}/{weeklyGoal.target}</div>
          <div className="text-sm text-[#877E75]">This week's rhythm</div>
        </div>
      </div>
      <p className="text-sm text-[#B8AFA6] leading-relaxed">
        Short sessions count. Stop whenever your head needs a rest.
      </p>
    </div>
  );
};

export default MindGamification;
