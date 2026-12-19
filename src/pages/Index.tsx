import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Music } from "lucide-react";
import SEOHead from "@/components/seo/SEOHead";
import BookSchema from "@/components/seo/BookSchema";
import BetaDisclaimerBanner from "@/components/ui/beta-disclaimer-banner";
import { CommunityFooter } from "@/components/ui/community-footer";
import { useAuth } from "@/contexts/AuthContext";
import { HOME_PATH } from "@/lib/frontDoor";
import landingIllustration from "@/assets/landing-phoenix-illustration.jpg";

const Index = () => {
    const navigate = useNavigate();
    const { user, isGuest, continueAsGuest } = useAuth();

    const startPhoenix = () => {
        if (!user && !isGuest) continueAsGuest();
        navigate(HOME_PATH);
    };

    return (
        <div className="min-h-screen bg-canvas text-cream relative overflow-hidden">
            <SEOHead
                title="What a Journey - TBI Recovery Story by Michael Heron"
                description="An intimate account of recovering from a traumatic brain injury, finding new strength, and embracing life's unwritten chapters."
                path="/"
            />
            <BookSchema />

            <section className="relative min-h-[100svh] w-full overflow-hidden flex flex-col">
                <img
                    src={landingIllustration}
                    alt="A man kneels holding an open, glowing book with a luminous feather rising from its pages, surrounded by scattered photographs and broken frames — visual metaphor for the What a Journey memoir of TBI recovery, resilience and rewriting one's story."
                    className="absolute inset-0 w-full h-full object-cover object-[center_28%] md:object-center"
                    loading="eager"
                />

                <div className="absolute inset-0 bg-[#141210]/50" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(20,18,16,0.28)_0%,_rgba(20,18,16,0.72)_70%,_rgba(20,18,16,0.92)_100%)]" />
                <div className="absolute inset-x-0 bottom-0 h-[78%] bg-gradient-to-b from-transparent via-[#141210]/88 to-[#141210]" />
                <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#141210]/70 to-transparent" />

                <Link
                    to="/soundscapes"
                    className="absolute top-5 right-5 z-20 min-h-[48px] min-w-[48px] rounded-full bg-[#1D1A17]/80 hover:bg-[#25211D] border border-[rgba(246,241,234,0.10)] flex items-center justify-center text-cream"
                    title="Healing Soundscapes"
                >
                    <Music className="h-5 w-5" />
                </Link>

                <div className="relative z-10 mt-auto px-5 md:px-16 pb-10 md:pb-16">
                    <div className="max-w-xl mx-auto md:mx-0 md:max-w-2xl rounded-3xl border border-[rgba(246,241,234,0.10)] bg-[#1D1A17] px-5 py-7 sm:px-8 sm:py-9 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.7)]">
                        <p className="text-terracotta-soft tracking-[0.28em] text-xs font-medium uppercase mb-3">
                            A Memoir · Michael Heron
                        </p>
                        <h1 className="font-serif font-semibold text-cream text-[2.6rem] sm:text-5xl md:text-6xl leading-[1.05]">
                            What a Journey
                        </h1>
                        <p className="mt-4 text-cream-muted text-base md:text-lg leading-relaxed">
                            An intimate account of recovering from a traumatic brain injury,
                            finding new strength, and embracing life's unwritten chapters.
                        </p>

                        <div className="mt-7 flex flex-col gap-3">
                            <Button
                                type="button"
                                size="lg"
                                data-testid="landing-try-phoenix"
                                onClick={startPhoenix}
                                className="h-14 min-h-[56px] w-full bg-terracotta hover:bg-terracotta-soft text-[#1A1410] text-lg font-semibold"
                            >
                                Talk to Phoenix
                                <ArrowRight className="ml-2 h-5 w-5" />
                            </Button>
                            <p className="text-sm text-cream-muted text-center md:text-left">
                                No account needed. Check in on how your head feels.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <Button asChild size="lg" className="h-12 min-h-[48px] flex-1 bg-[#25211D] hover:bg-[#2C2722] text-cream border border-[rgba(246,241,234,0.10)]">
                                    <Link to="/disclaimer" data-testid="landing-read-book">
                                        Read the book
                                    </Link>
                                </Button>
                                <Button asChild size="lg" variant="outline" className="h-12 min-h-[48px] flex-1 bg-transparent hover:bg-[#25211D] text-cream border border-[rgba(246,241,234,0.16)]">
                                    <Link to="/auth" data-testid="landing-sign-in">
                                        Sign in
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <p className="mt-6 text-sm text-cream-muted leading-relaxed">
                            This is a beta prototype for demonstration purposes. Content is not medical advice.{" "}
                            <Link to="/disclaimer" className="underline text-terracotta-soft hover:text-cream">
                                See full disclaimer
                            </Link>.
                        </p>
                    </div>
                </div>
            </section>

            <div className="relative z-10 container mx-auto px-4 pb-8">
                <BetaDisclaimerBanner />
            </div>
            <CommunityFooter />
        </div>
    );
};

export default Index;
