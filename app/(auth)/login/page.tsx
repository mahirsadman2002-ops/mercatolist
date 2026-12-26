"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppleSignInButton } from "@/components/auth/AppleSignInButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";
import { safeInternalPath } from "@/lib/utils";

// Google SVG icon
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}


export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Sanitize to a same-origin path — never trust ?callbackUrl= for redirects
  // (open-redirect / phishing guard).
  const error = searchParams.get("error");
  const [callbackUrl, setCallbackUrl] = useState(() =>
    safeInternalPath(searchParams.get("callbackUrl"))
  );
  // Google sign-in started from the iOS app (/mobile-signin) and was refused:
  // Auth.js sends the person here without the callback, so pick the app
  // hand-off back up and let a password sign-in still finish in the app.
  useEffect(() => {
    if (!error) return;
    try {
      const handoff = sessionStorage.getItem("ml_mobile_handoff");
      if (handoff?.startsWith("/api/mobile/auth/handoff?")) {
        setCallbackUrl(safeInternalPath(handoff));
      }
    } catch {
      // Storage unavailable — keep the normal destination.
    }
  }, [error]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(
    error === "CredentialsSignin"
      ? "Invalid email or password"
      : error === "OAuthAccountNotLinked"
        ? "That email already has an account that signs in with a password. Sign in with your email and password below."
        : error
          ? "Sign-in didn't complete. Please try again."
          : null
  );

  const handleCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setFormError("Invalid email or password");
      } else {
        // A broker who never finished onboarding should resume setup instead
        // of landing on home. Everyone else goes to their callbackUrl.
        let destination = callbackUrl;
        try {
          const res = await fetch("/api/user/profile");
          if (res.ok) {
            const { data } = await res.json();
            if (
              data?.role === "BROKER" &&
              (!data.brokerageName || !data.brokeragePhone)
            ) {
              destination = "/register/advisor-details";
            }
          }
        } catch {
          // Non-fatal — fall back to callbackUrl.
        }
        // Full page navigation so the new session cookie is picked up by both
        // server components and the client useSession() cache. router.push +
        // refresh leaves useSession stale until its next periodic poll.
        window.location.assign(destination);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOAuthLogin = async (provider: string) => {
    setIsOAuthLoading(provider);
    try {
      await signIn(provider, { callbackUrl });
    } catch {
      toast.error("Something went wrong. Please try again.");
      setIsOAuthLoading(null);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <Link href="/" className="inline-block mx-auto">
            <span className="font-heading text-2xl font-bold tracking-tight">MercatoList</span>
          </Link>
          <CardTitle className="text-2xl font-bold">Sign in to MercatoList</CardTitle>
          <CardDescription>Welcome back! Enter your credentials to continue.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* OAuth buttons */}
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full h-11 gap-3 font-medium"
              onClick={() => handleOAuthLogin("google")}
              disabled={!!isOAuthLoading}
            >
              {isOAuthLoading === "google" ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <GoogleIcon className="h-5 w-5" />
              )}
              Continue with Google
            </Button>
            <AppleSignInButton
              label="Continue with Apple"
              loading={isOAuthLoading === "apple"}
              disabled={!!isOAuthLoading}
              onClick={() => handleOAuthLogin("apple")}
            />
          </div>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>

          {/* Email/Password form */}
          <form onSubmit={handleCredentialsLogin} className="space-y-4">
            {formError && (
              <div id="login-form-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
                {formError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                aria-describedby={formError ? "login-form-error" : undefined}
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  aria-describedby={formError ? "login-form-error" : undefined}
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full h-11 bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Sign In
            </Button>
          </form>

          {/* Footer links */}
          <div className="text-center space-y-2 text-sm">
            <p className="text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link href="/register" className="font-medium text-foreground hover:underline">
                Create one
              </Link>
            </p>
            <p className="text-muted-foreground">
              Are you an advisor?{" "}
              <Link href="/register/advisor" className="font-medium text-foreground hover:underline">
                Register here
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
