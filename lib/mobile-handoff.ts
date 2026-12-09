// Shared by the app sign-in pieces: /mobile-signin (sets the cookie),
// lib/auth.ts (records it on the new session) and /api/mobile/auth/handoff.
// Kept free of server-only imports so the client page can use it.

/** Holds the PKCE challenge of the hand-off the app just started. */
export const MOBILE_HANDOFF_COOKIE = "ml_mobile_handoff";

/** How long after sign-in the hand-off may skip its confirmation page. */
export const MOBILE_HANDOFF_FRESH_MS = 2 * 60 * 1000;
