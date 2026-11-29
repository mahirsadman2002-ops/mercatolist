import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@/lib/auth";
import {
  buildListingMetadata,
  getListingBySlug,
  ListingDetailView,
} from "../listing-detail";

// Per-request (never cached) rendering of a listing, for everything the cached
// public page at /listings/[slug] must not serve:
//  - owners and admins viewing a draft / off-market / private listing
//    (the public page redirects here when a listing isn't publicly visible)
//  - private share links            /listings/[slug]?token=…
//  - collection navigation          /listings/[slug]?collectionId=…
// The last two keep their normal URL — next.config.ts rewrites them here.

interface ListingPreviewPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: ListingPreviewPageProps): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : undefined;
  return buildListingMetadata(slug, token);
}

export default async function ListingPreviewPage({
  params,
  searchParams,
}: ListingPreviewPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : undefined;

  // Collection context from URL params
  const collectionId = typeof sp.collectionId === "string" ? sp.collectionId : undefined;
  const position = typeof sp.position === "string" ? parseInt(sp.position, 10) : undefined;
  const total = typeof sp.total === "string" ? parseInt(sp.total, 10) : undefined;

  let listing;
  try {
    // Resolve the viewer first so listing lookup can gate drafts / scrub PII.
    const session = await auth().catch(() => null);
    listing = await getListingBySlug(slug, token, session?.user);
  } catch (error) {
    console.error("Error loading listing:", error);
    notFound();
  }

  if (!listing) {
    notFound();
  }

  return (
    <ListingDetailView
      listing={listing}
      slug={slug}
      collectionId={collectionId}
      position={position}
      total={total}
    />
  );
}
