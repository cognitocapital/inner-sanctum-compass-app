import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { WIM_HOF_LINKS } from "@/lib/coldExposure/protocol";
import { localDemoVideoAvailable } from "@/lib/coldExposure/demoVideo";

export function VideoDemonstration() {
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    localDemoVideoAvailable().then((ready) => {
      if (!cancelled) setVideoReady(ready);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card className="bg-[#1D1A17] border-[#F6F1EA]/10" data-testid="video-demonstration">
      <CardContent className="p-5 sm:p-6 space-y-4">
        <div>
          <p className="text-xs tracking-[0.16em] uppercase text-[#7FA88C]">Demonstration</p>
          <h2 className="font-serif text-2xl text-[#F6F1EA] mt-1">Video demonstration</h2>
        </div>

        {videoReady ? (
          <video
            className="w-full rounded-2xl bg-[#141210] border border-[#F6F1EA]/10"
            controls
            playsInline
            preload="metadata"
            src="/videos/cold-exposure-demo.mp4"
            onError={() => setVideoReady(false)}
          >
            Your browser cannot play this demonstration clip.
          </video>
        ) : (
          <div className="rounded-2xl border border-[#F6F1EA]/10 bg-[#141210] p-5 space-y-4" data-testid="animated-demo-fallback">
            <div className="flex justify-center py-4">
              <div
                className="h-28 w-28 rounded-full border border-[#F6F1EA]/10"
                style={{
                  background:
                    "radial-gradient(circle at 50% 38%, rgba(217,119,66,0.28), rgba(127,168,140,0.14) 55%, rgba(20,18,16,0.4) 75%)",
                  animation: "cold-demo-breathe 5s ease-in-out infinite",
                }}
              />
            </div>
            <p className="text-sm text-[#B8AFA6] leading-relaxed text-center">
              Michael&apos;s own clip will play here when it is uploaded. Until then, follow the three steps above,
              or watch Wim Hof&apos;s guided cold exposure.
            </p>
            <style>{`
              @keyframes cold-demo-breathe {
                0%, 100% { transform: scale(0.92); }
                50% { transform: scale(1.08); }
              }
            `}</style>
          </div>
        )}

        <a
          href={WIM_HOF_LINKS.practice}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex text-sm text-[#D97742] hover:text-[#E48957] underline-offset-4 hover:underline"
        >
          Watch Wim Hof&apos;s guided cold exposure
        </a>
      </CardContent>
    </Card>
  );
}
