import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import {
  buildListingMetadata,
  getListingBySlug,
  ListingDetailView,
} from "./listing-detail";

// The public listing page is built once and served from the cache to every
// visitor — people and crawlers alike — instead of being re-rendered (with its
// database queries) on each request.
//
// Rules that keep that safe:
//  - Nothing here may read the session, cookies, headers or searchParams. Any
//    of those would silently turn the route back into per-request rendering.
//  - The listing is loaded with no viewer and no share token, so the cached
//    copy is always the scrubbed public version. Anything viewer-specific
//    (owner/admin view, draft previews, share links, collection navigation)
//    is served by ./preview instead — see the rewrites in next.config.ts.
//  - Freshness comes from lib/revalidate-listing.ts: every write that changes
//    a listing rebuilds its page immediately. `revalidate` below is only the
//    safety net (and keeps "days on market" and view counts from going stale).
export const revalidate = 3600;

// Build each listing's page on its first visit rather than at deploy time.
// (An explicit generateStaticParams is what opts a dynamic route into caching.)
export async function generateStaticParams() {
  return [];
}

interface ListingPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ListingPageProps): Promise<Metadata> {
  const { slug } = await params;
  return buildListingMetadata(slug);
}

export default async function ListingPage({ params }: ListingPageProps) {
  const { slug } = await params;

  // Deliberately no try/catch: if the database is unreachable this must throw
  // so the previously cached page keeps being served. Catching and calling
  // notFound() would cache a 404 for a live listing.
  const listing = await getListingBySlug(slug);

  if (!listing) {
    // Drafts, off-market and private (ghost) listings exist but aren't public.
    // Hand those to the per-request route, which checks who is asking.
    const exists = await prisma.businessListing.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (exists) redirect(`/listings/${slug}/preview`);
    notFound();
  }

  return <ListingDetailView listing={listing} slug={slug} />;
}
