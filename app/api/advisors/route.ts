import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CACHE_HEADERS } from "@/lib/public-cache";
import { maskPhone } from "@/lib/phone-mask";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20") || 20));
    const search = searchParams.get("search") || "";
    const borough = searchParams.get("borough") || "";
    const specialty = searchParams.get("specialty") || "";
    const sort = searchParams.get("sort") || "most_reviews";
    const skip = (page - 1) * limit;

    // Build where clause — still using role: "BROKER" internally
    const where: Record<string, unknown> = { role: "BROKER" };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { displayName: { contains: search, mode: "insensitive" } },
        { brokerageName: { contains: search, mode: "insensitive" } },
      ];
    }

    // Borough filter: filter advisors who serve the given borough
    if (borough) {
      where.boroughsServed = {
        has: borough,
      };
    }

    // Specialty filter: filter advisors who have the given specialty
    if (specialty) {
      where.specialties = {
        has: specialty,
      };
    }

    // The sort keys (review count, average rating, active listings) are
    // computed, so every matching advisor is loaded and ranked first and the
    // page is cut afterwards. Paginating in the query and sorting each page
    // separately would shuffle the order across pages.
    const advisors = await prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        phone: true,
        brokeragePhone: true,
        id: true,
        name: true,
        displayName: true,
        avatarUrl: true,
        brokerageName: true,
        boroughsServed: true,
        specialties: true,
        createdAt: true,
        listings: {
          where: { isGhostListing: false, status: "ACTIVE", deletedAt: null },
          select: { id: true },
        },
        receivedReviews: {
          select: { rating: true },
        },
      },
    });

    const total = advisors.length;

    // Map and compute stats
    let results = advisors.map((advisor) => {
      const reviews = advisor.receivedReviews;
      const avgRating =
        reviews.length > 0
          ? Math.round(
              (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) *
                10
            ) / 10
          : 0;

      return {
        id: advisor.id,
        name: advisor.displayName || advisor.name,
        avatarUrl: advisor.avatarUrl,
        phone: null, // signed-in users: /api/contact-phones
        hasPhone: !!(advisor.brokeragePhone || advisor.phone),
        phoneMasked: maskPhone(advisor.brokeragePhone || advisor.phone),
        brokerageName: advisor.brokerageName,
        brokeragePhone: null,
        boroughsServed: advisor.boroughsServed,
        specialties: advisor.specialties,
        activeListings: advisor.listings.length,
        reviewCount: reviews.length,
        avgRating,
        memberSince: advisor.createdAt,
      };
    });

    // Sort
    switch (sort) {
      case "most_reviews":
        results.sort((a, b) => b.reviewCount - a.reviewCount);
        break;
      case "highest_rated":
        results.sort((a, b) => b.avgRating - a.avgRating);
        break;
      case "most_listings":
        results.sort((a, b) => b.activeListings - a.activeListings);
        break;
      case "newest":
        results.sort(
          (a, b) =>
            new Date(b.memberSince).getTime() -
            new Date(a.memberSince).getTime()
        );
        break;
    }

    results = results.slice(skip, skip + limit);

    return NextResponse.json({
      success: true,
      data: results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }, { headers: PUBLIC_CACHE_HEADERS });
  } catch (error) {
    console.error("Error fetching advisors:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch advisors" },
      { status: 500 }
    );
  }
}
