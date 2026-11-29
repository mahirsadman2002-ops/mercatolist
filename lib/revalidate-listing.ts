import { revalidatePath } from "next/cache";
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
    revalidateListingPage(row?.slug);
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
}
