"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

// Prompts iPhone/iPad visitors to get the app.
//  - Safari shows Apple's own Smart App Banner (the apple-itunes-app meta tag
//    in the root layout), so this component stays out of the way there.
//  - Other iOS browsers — Chrome, and the in-app browsers of Instagram,
//    TikTok, Facebook etc. where social traffic lands — have no Smart App
//    Banner, so they get this small dismissible card instead.
// Deliberately not a full-screen interstitial: Google demotes mobile pages
// that cover the content, and visitors hate them.

export const APP_STORE_URL = "https://apps.apple.com/us/app/mercatolist/id6834447929";
const DISMISS_KEY = "ml_app_banner_dismissed_at";
const DISMISS_DAYS = 14;

function shouldShow(): boolean {
  const ua = navigator.userAgent;
  const iOS =
    /iPhone|iPad|iPod/.test(ua) ||
    // iPadOS reports itself as a Mac with touch.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!iOS) return false;
  // Plain Safari already shows Apple's banner.
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview|LinkedInApp|Snapchat|Twitter/i.test(ua);
  if (!otherBrowser) return false;
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (at && Date.now() - at < DISMISS_DAYS * 864e5) return false;
  } catch {
    // Storage blocked: show it; dismissing just won't be remembered.
  }
  return true;
}

export function AppDownloadBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Let the page settle before sliding in.
    const t = setTimeout(() => setShow(shouldShow()), 2500);
    return () => clearTimeout(t);
  }, []);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Get the MercatoList app"
      className="fixed inset-x-3 bottom-3 z-[60] flex items-center gap-3 rounded-2xl border border-white/10 bg-primary p-3 pr-2 text-primary-foreground shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app-icon.png" alt="" className="h-11 w-11 shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight">MercatoList for iPhone</p>
        <p className="text-xs text-primary-foreground/70 leading-snug">
          Browse NYC businesses for sale on the go. Free.
        </p>
      </div>
      <a
        href={APP_STORE_URL}
        onClick={dismiss}
        className="shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
      >
        Get
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded-full p-1.5 text-primary-foreground/60 hover:text-primary-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
