import { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { BOROUGHS, NEIGHBORHOODS, BUSINESS_CATEGORIES } from "@/lib/constants";
import { slugify } from "@/lib/utils";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://mercatolist.com";

// Cache the generated sitemap for 6 hours. Crawlers don't need a fresh
// /sitemap.xml on every request, and re-running 3 full-table scans every
// time a bot hits this URL was a meaningful chunk of Neon traffic.
export const revalidate = 21600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${BASE_URL}/listings`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/advisors`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/accessibility`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  // Borough pages
  const boroughPages: MetadataRoute.Sitemap = BOROUGHS.map((b) => ({
    url: `${BASE_URL}/boroughs/${b.label.toLowerCase().replace(/\s+/g, "-")}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  // Neighborhood pages
  const neighborhoodPages: MetadataRoute.Sitemap = Object.values(NEIGHBORHOODS)
    .flat()
    .map((n) => ({
      url: `${BASE_URL}/neighborhoods/${slugify(n)}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));

  // Category pages
  const categoryPages: MetadataRoute.Sitemap = BUSINESS_CATEGORIES.map((c) => ({
    url: `${BASE_URL}/categories/${slugify(c)}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  // Dynamic pages from database — one combined user query instead of two,
  // and we split brokers vs everyone-else in JS to skip a round-trip.
  const [listings, blogPosts, allUsers] = await Promise.all([
    prisma.businessListing.findMany({
      where: { status: "ACTIVE", isGhostListing: false },
      select: { slug: true, updatedAt: true, borough: true, category: true, neighborhood: true },
    }),
    prisma.blogPost.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, updatedAt: true },
    }),
    // Only users with a real public presence: brokers (advisor pages) and
    // sellers with at least one active listing. Bare signup profiles are thin
    // near-empty pages that dilute crawl quality — keep them out.
    prisma.user.findMany({
      where: {
        role: { not: "ADMIN" },
        OR: [
          { role: "BROKER" },
          { listings: { some: { status: "ACTIVE", isGhostListing: false } } },
        ],
      },
      select: { id: true, role: true, updatedAt: true },
    }),
  ]);

  const brokers = allUsers.filter((u) => u.role === "BROKER");
  // Brokers already get /advisors/[id]; don't also list their /profile/[id]
  // (near-duplicate content at two URLs).
  const users = allUsers.filter((u) => u.role !== "BROKER");

  // Listing pages
  const listingPages: MetadataRoute.Sitemap = listings.map((l) => ({
    url: `${BASE_URL}/listings/${l.slug}`,
    lastModified: l.updatedAt,
    changeFrequency: "daily" as const,
    priority: 0.9,
  }));

  // Blog post pages
  const blogPages: MetadataRoute.Sitemap = blogPosts.map((p) => ({
    url: `${BASE_URL}/blog/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  // Broker profile pages
  const brokerPages: MetadataRoute.Sitemap = brokers.map((b) => ({
    url: `${BASE_URL}/advisors/${b.id}`,
    lastModified: b.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  // User profile pages
  const profilePages: MetadataRoute.Sitemap = users.map((u) => ({
    url: `${BASE_URL}/profile/${u.id}`,
    lastModified: u.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  // Borough + Category combo pages (only combos with listings)
  const boroughCategoryCombos = new Set<string>();
  const neighborhoodCategoryCombos = new Set<string>();

  for (const l of listings) {
    const boroughSlug = l.borough.toLowerCase().replace(/_/g, "-");
    const categorySlug = slugify(l.category);
    boroughCategoryCombos.add(`${boroughSlug}/${categorySlug}`);

    const neighborhoodSlug = slugify(l.neighborhood);
    neighborhoodCategoryCombos.add(`${neighborhoodSlug}/${categorySlug}`);
  }

  const comboPages: MetadataRoute.Sitemap = Array.from(boroughCategoryCombos).map((combo) => ({
    url: `${BASE_URL}/boroughs/${combo}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const neighborhoodComboPages: MetadataRoute.Sitemap = Array.from(neighborhoodCategoryCombos).map(
    (combo) => ({
      url: `${BASE_URL}/neighborhoods/${combo}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })
  );

  return [
    ...staticPages,
    ...boroughPages,
    ...neighborhoodPages,
    ...categoryPages,
    ...listingPages,
    ...blogPages,
    ...brokerPages,
    ...profilePages,
    ...comboPages,
    ...neighborhoodComboPages,
  ];
}
