import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";

// The public listing page (/listings/[slug]) is served from the cache. Every
// code path that changes what that page shows must call one of these so the
// cached copy is rebuilt straight away instead of waiting for the hourly
// fallback. Never throws — a failed purge must not fail the write that
// triggered it.

/** Rebuild the cached public page for one or more listing slugs. */
export function revalidateListingPage(
  ...slugs: Array<string | null | undefined>
): void {
  for (const slug of new Set(slugs)) {
    if (!slug) continue;
    try {
      revalidatePath(`/listings/${slug}`);
    } catch (error) {
      console.error(`[revalidate] listing page ${slug} failed:`, error);
    }
  }
}

/**
 * Same, when the caller only has the listing id. Soft-deleted listings don't
 * resolve here — delete paths already hold the row, so they pass its slug to
 * revalidateListingPage directly.
 */
export async function revalidateListingPageById(id: string): Promise<void> {
  try {
    const row = await prisma.businessListing.findUnique({
      where: { id },
      select: { slug: true },
    });
    revalidateListingEverywhere(row?.slug);
  } catch (error) {
    console.error(`[revalidate] listing ${id} lookup failed:`, error);
  }
}

/**
 * Slugs of every listing whose page shows this user (as lister or co-broker).
 * Read these BEFORE a change that detaches the user from their listings.
 */
export async function listingSlugsForUser(userId: string): Promise<string[]> {
  try {
    const rows = await prisma.businessListing.findMany({
      where: {
        OR: [{ listedById: userId }, { coBrokers: { some: { id: userId } } }],
      },
      select: { slug: true },
    });
    return rows.map((r) => r.slug);
  } catch (error) {
    console.error(`[revalidate] listings for user ${userId} failed:`, error);
    return [];
  }
}

/** Rebuild every listing page that shows this user's name, photo or phone. */
export async function revalidateListingPagesForUser(
  userId: string
): Promise<void> {
  revalidateListingPage(...(await listingSlugsForUser(userId)));
  revalidateProfilePages(userId);
  revalidateBrowsePages();
}

// ---------------------------------------------------------------------------
// Everything else that shows listings
// ---------------------------------------------------------------------------

/** Data-cache tag for the first page of /listings (see that page). */
export const LISTINGS_BROWSE_TAG = "listings-browse";

// Cached pages that list listings: the homepage, the SEO landing pages and the
// advisor / seller profiles. Dynamic routes are purged as a whole — each page
// is rebuilt the next time someone asks for it.
const BROWSE_ROUTES = [
  "/boroughs/[borough]",
  "/boroughs/[borough]/[category]",
  "/neighborhoods/[neighborhood]",
  "/neighborhoods/[neighborhood]/[category]",
  "/categories/[category]",
  "/advisors/[id]",
  "/profile/[id]",
];

/**
 * Rebuild every cached page that lists listings. Call after any change to a
 * listing the public can see (not for edits to a draft), and after a lister
 * changes their public name / photo / brokerage.
 */
export function revalidateBrowsePages(): void {
  try {
    revalidatePath("/");
    for (const route of BROWSE_ROUTES) revalidatePath(`/(public)${route}`, "page");
    revalidateTag(LISTINGS_BROWSE_TAG, { expire: 0 });
  } catch (error) {
    console.error("[revalidate] browse pages failed:", error);
  }
}

/** A public listing changed: rebuild its page and every page that lists it. */
export function revalidateListingEverywhere(
  ...slugs: Array<string | null | undefined>
): void {
  revalidateListingPage(...slugs);
  revalidateBrowsePages();
}

/** Rebuild one person's public profile (advisor page and seller page). */
export function revalidateProfilePages(
  ...userIds: Array<string | null | undefined>
): void {
  for (const id of new Set(userIds)) {
    if (!id) continue;
    try {
      revalidatePath(`/advisors/${id}`);
      revalidatePath(`/profile/${id}`);
    } catch (error) {
      console.error(`[revalidate] profile ${id} failed:`, error);
    }
  }
}
