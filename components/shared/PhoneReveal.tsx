"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { Lock, Phone } from "lucide-react";
import { cn } from "@/lib/utils";

// Phone numbers of sellers, brokers and advisors are for signed-in users only.
// Public pages are cached for everyone and never contain them; this component
// shows "Show phone number" to signed-out visitors (→ the contact sign-up
// prompt, then back here) and loads the number from /api/contact-phones once
// the visitor is signed in.
//
// Advisor lists render many of these at once: requests made in the same tick
// are batched into one call, and results are kept for the page's lifetime.

type Entry = { phone: string | null; brokeragePhone: string | null };

const store = new Map<string, Entry | null>(); // key → entry (null = none)
const listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let pendingUsers = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const inFlight = new Set<string>();

function flushUsers() {
  flushTimer = null;
  const ids = [...pendingUsers];
  pendingUsers = new Set();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    fetch(`/api/contact-phones?users=${chunk.map(encodeURIComponent).join(",")}`)
      .then((r) => r.json())
      .then((j) => {
        for (const id of chunk) store.set(`u:${id}`, j?.data?.[id] ?? null);
      })
      .catch(() => chunk.forEach((id) => store.set(`u:${id}`, null)))
      .finally(() => {
        chunk.forEach((id) => inFlight.delete(`u:${id}`));
        notify();
      });
  }
}

function requestUser(id: string) {
  const key = `u:${id}`;
  if (store.has(key) || inFlight.has(key)) return;
  inFlight.add(key);
  pendingUsers.add(id);
  if (!flushTimer) flushTimer = setTimeout(flushUsers, 0);
}

function requestListing(listing: string, token?: string) {
  const key = `l:${listing}:${token ?? ""}`;
  if (store.has(key) || inFlight.has(key)) return;
  inFlight.add(key);
  const qs = new URLSearchParams({ listing, ...(token ? { token } : {}) });
  fetch(`/api/contact-phones?${qs}`)
    .then((r) => r.json())
    .then((j) => {
      const data: Record<string, Entry> = j?.data ?? {};
      store.set(key, null);
      for (const [id, e] of Object.entries(data)) store.set(`l:${listing}:${token ?? ""}:${id}`, e);
    })
    .catch(() => store.set(key, null))
    .finally(() => {
      inFlight.delete(key);
      notify();
    });
}

export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 11 && d.startsWith("1")) return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return phone;
}

export interface PhoneRevealProps {
  /** Whose number to show. */
  userId: string;
  /** Load through the listing (sellers, co-brokers; honors the listing's
   *  "show phone number" setting). Omit for advisors. */
  listing?: string;
  /** Ghost listing share token. */
  token?: string;
  /** Which number to prefer: listings use the personal one, advisor pages the
   *  brokerage line. */
  prefer?: "personal" | "brokerage";
  /** Where to come back to after signing up (defaults to this page). */
  callbackUrl?: string;
  className?: string;
  iconClassName?: string;
  /** False: render nothing for signed-out visitors (another spot on the
   *  page already offers "Show phone number"). */
  gate?: boolean;
  /** Whose number it is: picks the sign-up page's wording ("See the
   *  advisor's / seller's full phone number"). */
  who?: "seller" | "advisor";
  /** Partly hidden number from the server, e.g. "(347) •••-•••7", shown to
   *  signed-out visitors. */
  masked?: string | null;
  /** Lay the "sign up to see the full number" note under the number (block)
   *  or beside it (inline). */
  noteLayout?: "block" | "inline";
  /** False when the person has no number on file: renders nothing. */
  hasPhone?: boolean;
  /** Render as a plain "tel:" link (default) or just text. */
  link?: boolean;
  /** Rendered instead of the number, e.g. a "Call" label. */
  children?: (formatted: string, raw: string) => React.ReactNode;
}

export function PhoneReveal({
  userId,
  listing,
  token,
  prefer = "personal",
  callbackUrl,
  className,
  iconClassName = "size-3.5 shrink-0",
  link = true,
  hasPhone = true,
  gate = true,
  masked,
  who = "advisor",
  noteLayout = "block",
  children,
}: PhoneRevealProps) {
  const { status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const signedIn = status === "authenticated";
  useSyncExternalStore(subscribe, () => version, () => 0);

  useEffect(() => {
    if (!signedIn) return;
    if (listing) requestListing(listing, token);
    else requestUser(userId);
  }, [signedIn, listing, token, userId]);

  if (status === "loading" || !hasPhone) return null;

  if (!signedIn) {
    if (!gate) return null;
    const go = (e: React.MouseEvent) => {
      e.preventDefault();
      const back = callbackUrl ?? `${pathname}${window.location.search}`;
      router.push(`/signup-prompt?action=phone-${who}&callbackUrl=${encodeURIComponent(back)}`);
    };
    return (
      <a
        href={`/signup-prompt?action=phone-${who}`}
        onClick={go}
        rel="nofollow"
        className={cn(
          "group inline-flex gap-x-1.5 gap-y-0.5 text-left",
          noteLayout === "block" ? "flex-col items-start" : "flex-wrap items-center",
          className
        )}
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Lock className={iconClassName} />
          <span className="tracking-wide">{masked ?? "Show phone number"}</span>
        </span>
        <span className="text-xs font-medium text-accent group-hover:underline">
          Sign up free to see the full number
        </span>
      </a>
    );
  }

  const entry = listing
    ? store.get(`l:${listing}:${token ?? ""}:${userId}`)
    : store.get(`u:${userId}`);
  const raw =
    prefer === "brokerage"
      ? entry?.brokeragePhone || entry?.phone
      : entry?.phone || entry?.brokeragePhone;
  if (!raw) return null; // loading, or the person keeps their number private

  const formatted = formatPhone(raw);
  const content = children ? (
    children(formatted, raw)
  ) : (
    <>
      <Phone className={iconClassName} />
      <span>{formatted}</span>
    </>
  );
  return link ? (
    <a href={`tel:${raw}`} className={cn("inline-flex items-center gap-1.5 hover:underline", className)}>
      {content}
    </a>
  ) : (
    <span className={cn("inline-flex items-center gap-1.5", className)}>{content}</span>
  );
}
