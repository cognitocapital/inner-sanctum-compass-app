import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";
import authHero from "@/assets/auth-hero.jpg";
import SEOHead from "@/components/seo/SEOHead";
import { resolvePostAuthPath } from "@/lib/frontDoor";

const Auth = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, signUp, continueAsGuest } = useAuth();

  const [isLoading, setIsLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupName, setSignupName] = useState("");

  const from = resolvePostAuthPath((location.state as { from?: { pathname?: string } } | null)?.from?.pathname);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const { error } = await signIn(loginEmail, loginPassword);
    if (error) toast.error("Sign in failed", { description: error.message });
    else {
      toast.success("Welcome back", { description: "Your journey continues." });
      navigate(from, { replace: true });
    }
    setIsLoading(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    if (signupPassword.length < 6) {
      toast.error("Password too short", { description: "Use at least 6 characters." });
      setIsLoading(false);
      return;
    }
    const { error } = await signUp(signupEmail, signupPassword, signupName);
    if (error) toast.error("Sign up failed", { description: error.message });
    else {
      toast.success("Account created", { description: "Welcome to your journey." });
      navigate(from, { replace: true });
    }
    setIsLoading(false);
  };

  const handleGuestMode = () => {
    continueAsGuest();
    toast.info("Guest mode", { description: "Progress will not persist across sessions." });
    navigate(from, { replace: true });
  };

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return "Still here";
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    if (h < 21) return "Good evening";
    return "Good night";
  })();

  return (
    <div className="min-h-screen w-full bg-canvas text-cream relative overflow-hidden">
      <SEOHead
        title="Sign In or Sign Up — What a Journey"
        description="Sign in or continue as a guest. A lived-experience companion for rebuilding life after a brain injury."
        path="/auth"
      />
      <div className="fixed inset-0 z-0">
        <img
          src={authHero}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[#141210]/55" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#141210]/40 via-[#141210]/55 to-[#141210]" />
      </div>

      <Link
        to="/"
        className="fixed top-5 left-5 z-30 min-h-[48px] min-w-[48px] rounded-full bg-[#1D1A17]/85 border border-[rgba(246,241,234,0.10)] flex items-center justify-center text-cream"
        aria-label="Back to home"
      >
        <ArrowLeft className="h-5 w-5" />
      </Link>

      <div className="relative z-10 min-h-screen flex flex-col lg:flex-row">
        <section className="lg:w-1/2 flex flex-col justify-end lg:justify-center px-5 sm:px-10 lg:px-16 pt-24 pb-6 lg:py-16">
          <p className="text-xs tracking-[0.22em] uppercase text-terracotta-soft mb-4">
            {greeting} · Phoenix Journey
          </p>
          <h1 className="font-serif font-semibold text-cream text-4xl sm:text-5xl lg:text-6xl leading-[1.08]">
            Rise from <em className="italic text-terracotta-soft">stillness</em>,
            <br />
            into the <span className="text-terracotta">flame</span>.
          </h1>
          <p className="mt-5 max-w-md text-cream-muted text-lg leading-relaxed">
            A lived-experience companion for traumatic brain injury recovery.
            One small step at a time.
          </p>
          <Button
            type="button"
            data-testid="auth-continue-guest-hero"
            onClick={handleGuestMode}
            className="mt-7 w-full max-w-md h-14 min-h-[56px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] text-base font-semibold lg:hidden"
          >
            Continue as guest
          </Button>
          <p className="mt-2 max-w-md text-sm text-cream-muted lg:hidden">
            No account needed. Check in on how your head feels.
          </p>
          <div className="mt-7 flex items-center gap-4 text-[11px] tracking-[0.18em] uppercase text-cream-muted">
            <span>Lived experience</span>
            <span className="w-6 h-px bg-[rgba(246,241,234,0.16)]" />
            <span>One step at a time</span>
            <span className="w-6 h-px bg-[rgba(246,241,234,0.16)]" />
            <span>Beta</span>
          </div>
        </section>

        <section className="lg:w-1/2 flex items-center justify-center px-5 sm:px-10 lg:px-16 pb-12 lg:py-16">
          <div className="w-full max-w-md">
            <div className="rounded-3xl bg-[#1D1A17] border border-[rgba(246,241,234,0.10)] overflow-hidden">
              <div className="px-6 pt-7 pb-2 text-center">
                <p className="text-xs tracking-[0.2em] uppercase text-terracotta-soft mb-2">Enter</p>
                <h2 className="font-serif text-2xl text-cream">Your Journey Awaits</h2>
              </div>

              <div className="hidden lg:block px-6 pt-4">
                <Button
                  type="button"
                  data-testid="auth-continue-guest"
                  onClick={handleGuestMode}
                  className="w-full h-14 min-h-[56px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] text-base font-semibold"
                >
                  Continue as guest
                </Button>
                <p className="mt-2 text-center text-sm text-cream-muted">
                  No account needed. Progress stays on this device.
                </p>
              </div>

              <Tabs defaultValue="login" className="w-full">
                <div className="px-6 pt-4">
                  <TabsList className="grid w-full grid-cols-2 bg-[#25211D] border border-[rgba(246,241,234,0.10)] h-12 rounded-2xl">
                    <TabsTrigger
                      value="login"
                      className="rounded-xl data-[state=active]:bg-terracotta/20 data-[state=active]:text-cream text-cream-muted text-xs tracking-[0.16em] uppercase"
                    >
                      Sign In
                    </TabsTrigger>
                    <TabsTrigger
                      value="signup"
                      className="rounded-xl data-[state=active]:bg-terracotta/20 data-[state=active]:text-cream text-cream-muted text-xs tracking-[0.16em] uppercase"
                    >
                      Begin
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="login" className="m-0">
                  <form onSubmit={handleLogin} className="px-6 py-6 space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="login-email" className="text-xs tracking-[0.16em] uppercase text-cream-muted">Email</Label>
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="your@email.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        className="bg-[#25211D] border-[rgba(246,241,234,0.12)] text-cream placeholder:text-cream-muted/70 h-12 rounded-2xl focus-visible:ring-terracotta/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="login-password" className="text-xs tracking-[0.16em] uppercase text-cream-muted">Password</Label>
                      <Input
                        id="login-password"
                        type="password"
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        className="bg-[#25211D] border-[rgba(246,241,234,0.12)] text-cream placeholder:text-cream-muted/70 h-12 rounded-2xl focus-visible:ring-terracotta/40"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-12 min-h-[48px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] font-semibold"
                    >
                      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue"}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="signup" className="m-0">
                  <form onSubmit={handleSignup} className="px-6 py-6 space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="signup-name" className="text-xs tracking-[0.16em] uppercase text-cream-muted">Your Name</Label>
                      <Input
                        id="signup-name"
                        type="text"
                        placeholder="How shall we call you?"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        className="bg-[#25211D] border-[rgba(246,241,234,0.12)] text-cream placeholder:text-cream-muted/70 h-12 rounded-2xl focus-visible:ring-terracotta/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-email" className="text-xs tracking-[0.16em] uppercase text-cream-muted">Email</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        placeholder="your@email.com"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        required
                        className="bg-[#25211D] border-[rgba(246,241,234,0.12)] text-cream placeholder:text-cream-muted/70 h-12 rounded-2xl focus-visible:ring-terracotta/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-password" className="text-xs tracking-[0.16em] uppercase text-cream-muted">Password</Label>
                      <Input
                        id="signup-password"
                        type="password"
                        placeholder="At least 6 characters"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        required
                        minLength={6}
                        className="bg-[#25211D] border-[rgba(246,241,234,0.12)] text-cream placeholder:text-cream-muted/70 h-12 rounded-2xl focus-visible:ring-terracotta/40"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-12 min-h-[48px] bg-terracotta hover:bg-terracotta-soft text-[#1A1410] font-semibold"
                    >
                      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Begin Journey"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              <div className="px-6 pb-6">
                <p className="text-center text-sm text-cream-muted">
                  Sign in only if you want your journey saved.
                </p>
              </div>
            </div>

            <p className="mt-6 text-center text-xs tracking-[0.16em] uppercase text-cream-muted">
              Encrypted · Private · Yours
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};

export default Auth;
