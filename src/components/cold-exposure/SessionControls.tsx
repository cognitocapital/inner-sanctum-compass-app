import { Pause, Play, Square, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

type SessionControlsProps = {
  paused: boolean;
  onPauseToggle: () => void;
  onBack: () => void;
  onStop: () => void;
};

export function SessionControls({ paused, onPauseToggle, onBack, onStop }: SessionControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2" data-testid="session-controls">
      <Button
        type="button"
        variant="outline"
        onClick={onBack}
        className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA] hover:bg-[#2C2722] min-w-[96px]"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back
      </Button>
      <Button
        type="button"
        onClick={onPauseToggle}
        className="bg-[#D97742] hover:bg-[#E48957] text-[#1A1410] font-semibold min-w-[120px]"
      >
        {paused ? <Play className="mr-2 h-4 w-4" /> : <Pause className="mr-2 h-4 w-4" />}
        {paused ? "Resume" : "Pause"}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onStop}
        className="bg-[#24201C] border-[#F6F1EA]/12 text-[#F6F1EA] hover:bg-[#2C2722] min-w-[96px]"
      >
        <Square className="mr-2 h-4 w-4" />
        Stop
      </Button>
    </div>
  );
}
