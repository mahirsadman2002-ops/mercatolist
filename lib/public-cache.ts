// Edge (Vercel CDN) caching for public API responses that are identical for
// every caller — no session-dependent fields, no per-viewer access rules.
// The native app reads these on every screen; caching them makes repeat
// loads come from the CDN instead of running a function + database query.
//
// s-maxage is short so edits show up within about a minute; stale-while-
// revalidate serves the previous copy instantly while one request refreshes
// it. Browsers don't cache (max-age=0). Only ever attach this to SUCCESS
// responses of routes that never read the session.
export const PUBLIC_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600",
};
