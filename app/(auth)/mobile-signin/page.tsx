"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MOBILE_HANDOFF_COOKIE } from "@/lib/mobile-handoff";

// Entry point for "Continue with Google" in the iOS app. The app opens this
// page in the system sign-in sheet; it goes straight to Google (no stop on the
// website's own sign-in page) and, once signed in, on to the hand-off route
// that returns the person to the app.
//
// Google always shows its account chooser here, so someone whose browser is
// already signed in to a different MercatoList account can pick the right one.

const HANDOFF_PATH = "/api/mobile/auth/handoff";

// Remembered for this browser tab so that, if Google sign-in is refused and
// Auth.js lands the person on /login, signing in there with a password still
// continues to the hand-off (see the login page).
const MOBILE_HANDOFF_KEY = "ml_mobile_handoff";

function MobileSignInContent() {
  const searchParams = useSearchParams();
  const raw = searchParams.get("callbackUrl") ?? "";
  // Only ever continue to the hand-off route.
  const callbackUrl = raw.startsWith(`${HANDOFF_PATH}?`) ? raw : null;
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  const start = () => {
    if (!callbackUrl) return;
    setFailed(false);
    try {
      sessionStorage.setItem(MOBILE_HANDOFF_KEY, callbackUrl);
    } catch {
      // Storage unavailable: the fallback on /login just won't apply.
    }
    // Lets the server tell that the session about to be created came from
    // this hand-off, so the app isn't asked to confirm the account twice.
    const challenge = new URLSearchParams(callbackUrl.split("?")[1] ?? "").get("challenge");
    if (challenge && /^[A-Za-z0-9_-]{43}$/.test(challenge)) {
      document.cookie = `${MOBILE_HANDOFF_COOKIE}=${challenge}; Max-Age=600; Path=/; SameSite=Lax; Secure`;
    }
    signIn("google", { callbackUrl }, { prompt: "select_account" }).catch(() =>
      setFailed(true)
    );
  };

  useEffect(() => {
    if (!callbackUrl || started.current) return;
    started.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callbackUrl]);

  if (!callbackUrl) {
    return (
      <Message
        title="Open this from the MercatoList app"
        body="This page only works when you start signing in from the app."
      />
    );
  }

  if (failed) {
    return (
      <Message
        title="Couldn't sign in with Google"
        body="Something went wrong. Please try again."
      >
        <Button
          className="w-full h-11 bg-accent text-accent-foreground hover:bg-accent/90 font-semibold"
          onClick={start}
        >
          Try again
        </Button>
      </Message>
    );
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Taking you to Google…</p>
    </div>
  );
}

function Message({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-4 rounded-lg border bg-background p-6 text-center shadow-sm">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{body}</p>
        {children}
      </div>
    </div>
  );
}

export default function MobileSignInPage() {
  return (
    <Suspense fallback={null}>
      <MobileSignInContent />
    </Suspense>
  );
}
